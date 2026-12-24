import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  checkOrigin,
  jsonBody,
  boundedBody,
  fileBody,
  firstValue,
  errorResponse,
  appOrigin,
} from "./http";
import { AppError, demand } from "./errors";
test("HTTP mutations require exact configured origin", () => {
  process.env.APP_URL = "http://dojo.test:3000/path";
  assert.equal(appOrigin(), "http://dojo.test:3000");
  assert.doesNotThrow(() =>
    checkOrigin(
      new Request("http://dojo.test", {
        headers: { origin: "http://dojo.test:3000" },
      }),
    ),
  );
  for (const origin of ["", "http://evil.test", "https://dojo.test:3000"])
    assert.throws(
      () =>
        checkOrigin(new Request("http://dojo.test", { headers: { origin } })),
      { status: 403 },
    );
  delete process.env.APP_URL;
});
test("JSON transport rejects wrong media, malformed JSON, empty and oversized streams", async () => {
  const request = (body: string, type = "application/json") =>
    new Request("http://localhost", {
      method: "POST",
      headers: { "content-type": type },
      body,
    });
  assert.deepEqual(await jsonBody(request('{"ok":true}')), { ok: true });
  await assert.rejects(jsonBody(request("{")), { status: 400 });
  await assert.rejects(jsonBody(request("{}", "text/plain")), { status: 415 });
  await assert.rejects(boundedBody(request("12345"), 4), { status: 413 });
  await assert.rejects(boundedBody(new Request("http://localhost")), {
    status: 400,
  });
});
test("file transport returns the file and rejects every unusable form with 400", async () => {
  const multipart = "multipart/form-data; boundary=XX";
  const part = (disposition: string) =>
    `--XX\r\nContent-Disposition: form-data; ${disposition}\r\n\r\nhi\r\n--XX--\r\n`;
  const valid = part('name="file"; filename="a.txt"');
  const request = (body: string, type?: string) =>
    new Request("http://localhost", {
      method: "POST",
      headers: type ? { "content-type": type } : {},
      body: new TextEncoder().encode(body),
    });
  const file = await fileBody(request(valid, multipart), 1024);
  assert.equal(file.name, "a.txt");
  assert.equal(await file.text(), "hi");
  for (const [name, body, type] of [
    ["JSON", "{}", "application/json"],
    ["broken multipart", "garbage", multipart],
    ["truncated multipart", valid.slice(0, 60), multipart],
    ["multipart without boundary", valid, "multipart/form-data"],
    ["empty body without type", "", undefined],
    ["empty multipart body", "", multipart],
    ["form without file", part('name="other"'), multipart],
    ["text in the file field", part('name="file"'), multipart],
  ] as const)
    await assert.rejects(
      fileBody(request(body, type), 1024),
      { status: 400, message: "Оберіть файл" },
      name,
    );
  await assert.rejects(fileBody(request("12345", "application/json"), 4), {
    status: 413,
    message: "Завеликий запит",
  });
});
test("file transport does not hide server errors as invalid input", async (t) => {
  const unreadable = new Request("http://localhost", {
    method: "POST",
    body: "x",
  });
  t.mock.method(unreadable.body!, "getReader", () => ({
    read: async () => {
      throw new TypeError("aborted");
    },
  }));
  await assert.rejects(fileBody(unreadable, 1024), { message: "aborted" });
  t.mock.method(Request.prototype, "formData", async () => {
    throw new Error("disk failure");
  });
  await assert.rejects(
    fileBody(
      new Request("http://localhost", { method: "POST", body: "x" }),
      1024,
    ),
    { message: "disk failure" },
  );
});
test("a repeated query parameter resolves to its first value", () => {
  assert.equal(firstValue(["a", "b"]), "a");
  assert.equal(firstValue(["", "b"]), "");
  assert.equal(firstValue("a,b"), "a,b");
  assert.equal(firstValue(undefined), undefined);
});
test("public error responses expose validation but not internal details", async (t) => {
  assert.doesNotThrow(() => demand(true, 400, "bad"));
  assert.throws(() => demand(false, 403, "Denied"), { status: 403 });
  const app = errorResponse(new AppError(404, "Missing"));
  assert.equal(app.status, 404);
  assert.deepEqual(await app.json(), { error: "Missing" });
  const parsed = z.string().safeParse(42);
  assert.equal(errorResponse(parsed.error).status, 400);
  t.mock.method(console, "error", () => {});
  const internal = errorResponse(new Error("SECRET"));
  assert.equal(internal.status, 500);
  assert.ok(!JSON.stringify(await internal.json()).includes("SECRET"));
});

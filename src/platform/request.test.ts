import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "./request";
test("a failed fetch reports a Ukrainian network error, not the browser's text", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(request("/api/courses", { method: "POST" }), {
    message: "Помилка мережі",
  });
});
test("an HTTP error response is returned unchanged", async (t) => {
  const response = Response.json({ error: "Текст сервера" }, { status: 400 });
  const init = { method: "POST", body: "{}" };
  const mock = t.mock.method(globalThis, "fetch", async () => response);
  assert.equal(await request("/api/courses", init), response);
  assert.deepEqual(mock.mock.calls[0].arguments, ["/api/courses", init]);
});

import {
  test,
  expect,
  apiLogin,
  createCourse,
  origin,
} from "../support/helpers";
import { randomUUID } from "node:crypto";

test("an admin can delete another account and revoke its session", async ({
  request,
  playwright,
}) => {
  const headers = { Origin: origin };
  const student = await playwright.request.newContext({ baseURL: origin });
  try {
    const signup = await student.post("/api/auth/sign-up", {
      headers,
      data: {
        name: "Test Student",
        email: `delete-${randomUUID()}@dojo.test`,
        password: "Student-demo-2026!",
      },
    });
    expect(signup.status()).toBe(201);
    const path = "/api/users/" + (await signup.json()).user.id;
    expect((await request.delete(path, { headers })).status()).toBe(401);
    expect((await student.delete(path, { headers })).status()).toBe(403);

    const admin = await apiLogin(request);
    expect((await request.delete("/api/users/" + admin.id, { headers })).status()).toBe(409);
    expect((await request.delete(path)).status()).toBe(403);
    const deleted = await request.delete(path, { headers });
    expect(deleted.status()).toBe(200);
    expect(await deleted.json()).toEqual({ ok: true });
    expect((await student.delete(path, { headers })).status()).toBe(401);
    expect((await request.delete(path, { headers })).status()).toBe(404);
  } finally {
    await student.dispose();
  }
});

test("authentication, CSRF, malformed JSON and removed integrations", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/courses", {
        headers: { Origin: origin },
        data: { title: "No auth" },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/api/auth/sign-in", {
        headers: { Origin: "http://evil.test" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/auth/sign-in", {
        headers: { Origin: origin, "Content-Type": "application/json" },
        data: "{",
      })
    ).status(),
  ).toBe(400);
  for (const path of [
    "/api/webhooks/monobank",
    "/api/auth/providers",
    "/api/posts",
    "/api/radio",
  ])
    expect((await request.get(path)).status()).toBe(404);
  await apiLogin(request, "student");
  expect(
    (
      await request.post("/api/courses", {
        headers: { Origin: origin },
        data: { title: "Forbidden" },
      })
    ).status(),
  ).toBe(403);
});
test("HEAD matches GET on read routes and other methods still need Origin", async ({
  request,
  playwright,
}) => {
  const headers = { Origin: origin };
  await apiLogin(request);
  const courseId = await createCourse(request);
  const course = "/api/courses/" + courseId;
  const student = await playwright.request.newContext({ baseURL: origin });
  const anonymous = await playwright.request.newContext({ baseURL: origin });
  try {
    await apiLogin(student, "student");
    const chapter = await request.post(course + "/chapters", {
      headers,
      data: { title: "Lesson", published: true },
    });
    expect(chapter.status()).toBe(201);
    const chapterId = (await chapter.json()).id;
    const uploaded = await request.post(course + "/attachments", {
      headers,
      multipart: {
        file: {
          name: "notes.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Course attachment"),
        },
      },
    });
    expect(uploaded.status()).toBe(201);
    const fileId = (await uploaded.json()).id;
    const admin = "/api/admin/courses";
    // Expected statuses: anonymous, student who is not enrolled, admin.
    const routes: [string, number[]][] = [
      ["/api/health", [200, 200, 200]],
      ["/api/courses", [200, 200, 200]],
      [course, [200, 200, 200]],
      ["/api/courses/missing", [404, 404, 404]],
      [course + "/chapters/" + chapterId, [401, 403, 200]],
      [course + "/attachments/" + fileId, [401, 403, 200]],
      [admin, [401, 403, 200]],
      [admin + "/" + courseId, [401, 403, 200]],
      [admin + "/" + courseId + "/chapters/" + chapterId, [401, 403, 200]],
    ];
    for (const [path, statuses] of routes)
      for (const [index, client] of [anonymous, student, request].entries()) {
        const label = path + " as " + ["anonymous", "student", "admin"][index];
        const get = await client.get(path);
        expect(get.status(), "GET " + label).toBe(statuses[index]);
        for (const options of [{}, { headers }]) {
          const head = await client.head(path, options);
          expect(head.status(), "HEAD " + label).toBe(statuses[index]);
          expect((await head.body()).length, "HEAD " + label).toBe(0);
          for (const name of ["content-type", "content-disposition"])
            expect(head.headers()[name], "HEAD " + label).toBe(
              get.headers()[name],
            );
        }
      }
    for (const response of [
      await request.post("/api/courses", { data: { title: "No origin" } }),
      await request.patch(course, { data: { title: "No origin" } }),
      await request.delete(course),
    ]) {
      expect(response.status()).toBe(403);
      expect(await response.json()).toEqual({
        error: "Неприпустиме джерело запиту",
      });
    }
  } finally {
    await request.delete(course, { headers });
    await student.dispose();
    await anonymous.dispose();
  }
});
test("validation errors are in Ukrainian", async ({ request }) => {
  await apiLogin(request);
  const headers = { Origin: origin };
  const courseId = await createCourse(request, { published: false });
  const students = "/api/courses/" + courseId + "/students";
  for (const data of [{ email: "a@b" }, {}]) {
    const response = await request.post(students, { headers, data });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "Вкажіть коректний email" });
  }
  const untitled = await request.post("/api/courses", { headers, data: {} });
  expect(untitled.status()).toBe(400);
  expect(await untitled.json()).toEqual({ error: "Обов’язкове поле: title" });
  await request.delete("/api/courses/" + courseId, { headers, data: {} });
});
test("draft privacy, scoped chapter access, multipart attachments and deletion", async ({
  request,
  playwright,
}) => {
  await apiLogin(request);
  const courseId = await createCourse(request, { published: false });
  const anonymous = await playwright.request.newContext({ baseURL: origin });
  expect((await anonymous.get("/api/courses/" + courseId)).status()).toBe(404);
  const chapter = await request.post("/api/courses/" + courseId + "/chapters", {
    headers: { Origin: origin },
    data: { title: "Private lesson", published: true },
  });
  expect(chapter.status()).toBe(201);
  const chapterId = (await chapter.json()).id;
  await request.patch("/api/courses/" + courseId, {
    headers: { Origin: origin },
    data: { title: "Published", published: true },
  });
  const student = await playwright.request.newContext({ baseURL: origin });
  await apiLogin(student, "student");
  expect(
    (
      await student.get("/api/courses/" + courseId + "/chapters/" + chapterId)
    ).status(),
  ).toBe(403);
  expect(
    (
      await student.post("/api/courses/" + courseId + "/enroll", {
        headers: { Origin: origin },
        data: {},
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await student.get("/api/courses/" + courseId + "/chapters/" + chapterId)
    ).status(),
  ).toBe(200);
  const other = await createCourse(request);
  expect(
    (
      await request.patch("/api/courses/" + other + "/chapters/" + chapterId, {
        headers: { Origin: origin },
        data: { title: "Wrong owner" },
      })
    ).status(),
  ).toBe(404);
  const uploaded = await request.post(
    "/api/courses/" + courseId + "/attachments",
    {
      headers: { Origin: origin },
      multipart: {
        file: {
          name: "notes.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Course attachment"),
        },
      },
    },
  );
  expect(uploaded.status()).toBe(201);
  const fileId = (await uploaded.json()).id;
  const download = await student.get(
    "/api/courses/" + courseId + "/attachments/" + fileId,
  );
  expect(await download.text()).toBe("Course attachment");
  expect(download.headers()["content-disposition"]).toContain("attachment;");
  await request.delete("/api/courses/" + courseId + "/students", {
    headers: { Origin: origin },
    data: { email: "student@dojo.test" },
  });
  expect(
    (
      await student.get("/api/courses/" + courseId + "/attachments/" + fileId)
    ).status(),
  ).toBe(403);
  await request.delete("/api/courses/" + courseId, {
    headers: { Origin: origin },
    data: {},
  });
  expect((await request.get("/api/admin/courses/" + courseId)).status()).toBe(
    404,
  );
  await request.delete("/api/courses/" + other, {
    headers: { Origin: origin },
    data: {},
  });
  await student.dispose();
  await anonymous.dispose();
});

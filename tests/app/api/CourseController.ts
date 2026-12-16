import { expect, type APIRequestContext } from "@playwright/test";

// Captured student enrollment POST: empty JSON object, HTTP 200 and { ok: true }.
export class CourseController {
  constructor(
    private readonly request: APIRequestContext,
    private readonly origin: string,
  ) {}

  async enrollInCourse(courseId: string): Promise<void> {
    const response = await this.request.post(
      `/api/courses/${encodeURIComponent(courseId)}/enroll`,
      {
        headers: { Origin: this.origin },
        data: {},
        maxRedirects: 0,
      },
    );
    expect(response.status(), `Enrollment failed for ${courseId}`).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  }
}

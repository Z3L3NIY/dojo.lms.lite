import { expect, type APIRequestContext } from "@playwright/test";

// Captured homework submission POST: { content }, HTTP 200 and { ok: true }.
export class HomeworkController {
  constructor(
    private readonly request: APIRequestContext,
    private readonly origin: string,
  ) {}

  async submitHomework(
    courseId: string,
    chapterId: string,
    content: string,
  ): Promise<void> {
    const response = await this.request.post(
      `/api/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/homework`,
      {
        headers: { Origin: this.origin },
        data: { content },
        maxRedirects: 0,
      },
    );
    expect(response.status(), `Homework submission failed for ${chapterId}`).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  }
}

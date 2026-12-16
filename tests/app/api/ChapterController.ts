import { expect, type APIRequestContext } from "@playwright/test";

// Captured chapter progress POST: { done: true }, HTTP 200 and { ok: true }.
export class ChapterController {
  constructor(
    private readonly request: APIRequestContext,
    private readonly origin: string,
  ) {}

  async markChapterRead(
    courseId: string,
    chapterId: string,
    done = true,
  ): Promise<void> {
    const response = await this.request.post(
      `/api/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/progress`,
      {
        headers: { Origin: this.origin },
        data: { done },
        maxRedirects: 0,
      },
    );
    expect(response.status(), `Progress update failed for ${chapterId}`).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  }
}

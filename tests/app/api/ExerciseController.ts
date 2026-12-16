import { expect, type APIRequestContext } from "@playwright/test";
import type {
  CodeAttempt,
  ExerciseAttemptResult,
} from "./ExerciseController.types";

// The HAR captures quiz and JavaScript submissions to the same attempt endpoint.
// HTTP 200 means the attempt was recorded; the passed field describes its result.
export class ExerciseController {
  constructor(
    private readonly request: APIRequestContext,
    private readonly origin: string,
  ) {}

  async submitQuizAnswer(
    courseId: string,
    chapterId: string,
    exerciseId: string,
    answer: number,
  ): Promise<ExerciseAttemptResult> {
    return this.submitAttempt(courseId, chapterId, exerciseId, { answer });
  }

  async submitCodeAttempt(
    courseId: string,
    chapterId: string,
    exerciseId: string,
    attempt: CodeAttempt,
  ): Promise<ExerciseAttemptResult> {
    return this.submitAttempt(courseId, chapterId, exerciseId, attempt);
  }

  private async submitAttempt(
    courseId: string,
    chapterId: string,
    exerciseId: string,
    data: { answer: number } | CodeAttempt,
  ): Promise<ExerciseAttemptResult> {
    const response = await this.request.post(
      `/api/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/exercises/${encodeURIComponent(exerciseId)}/attempt`,
      {
        headers: { Origin: this.origin },
        data,
        maxRedirects: 0,
      },
    );
    expect(response.status(), `Exercise submission failed for ${exerciseId}`).toBe(200);
    const body = (await response.json()) as ExerciseAttemptResult;
    expect(typeof body.passed, "Exercise attempt result").toBe("boolean");
    return body;
  }
}

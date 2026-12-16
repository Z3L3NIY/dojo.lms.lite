import { test as base } from "@playwright/test";
import {
  UserController,
  CourseController,
  ChapterController,
  HomeworkController,
  ExerciseController,
} from "@api";

type ApiFixtures = {
  apiOrigin: string;
  userController: UserController;
  courseController: CourseController;
  chapterController: ChapterController;
  homeworkController: HomeworkController;
  exerciseController: ExerciseController;
};

// context.request shares session cookies with the page; Playwright owns its lifetime.
export const test = base.extend<ApiFixtures>({
  apiOrigin: async ({ baseURL }, provide) => {
    if (!baseURL) throw new Error("API controllers require a configured baseURL");
    await provide(new URL(baseURL).origin);
  },
  userController: async ({ context, apiOrigin }, provide) => {
    await provide(new UserController(context.request, apiOrigin));
  },
  courseController: async ({ context, apiOrigin }, provide) => {
    await provide(new CourseController(context.request, apiOrigin));
  },
  chapterController: async ({ context, apiOrigin }, provide) => {
    await provide(new ChapterController(context.request, apiOrigin));
  },
  homeworkController: async ({ context, apiOrigin }, provide) => {
    await provide(new HomeworkController(context.request, apiOrigin));
  },
  exerciseController: async ({ context, apiOrigin }, provide) => {
    await provide(new ExerciseController(context.request, apiOrigin));
  },
});

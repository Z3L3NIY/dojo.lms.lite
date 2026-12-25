import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  register,
  requireAdmin,
  sessionUser,
} from "../../src/modules/accounts/server";
import type { User } from "../../src/modules/accounts/types";
import {
  reorder,
  saveChapter,
  saveCourse,
  saveExercise,
} from "../../src/modules/course-authoring/server";
import {
  categories,
  courseDetail,
  listCourses,
} from "../../src/modules/course-catalog/server";
import {
  changeEnrollment,
  enroll,
  requireCourseAccess,
  roster,
} from "../../src/modules/course-roster/server";
import {
  courseSubmissions,
  reviewHomework,
  submitHomework,
} from "../../src/modules/homework/server";
import {
  courseProgress,
  markRead,
  player,
  studentCourses,
  submitExercise,
} from "../../src/modules/learning/server";
import { db, run } from "../../src/platform/db/server";

const directory = mkdtempSync(join(tmpdir(), "dojo-lite-learning-"));
process.env.DATABASE_PATH = join(directory, "test.sqlite");

let admin: User;
let student: User;
let classmate: User;
let courseId: string;

before(async () => {
  const password = "Integration-test-123";
  const session = await register({
    name: "Admin",
    email: "admin@example.test",
    password,
  });
  run("UPDATE users SET role = 'ADMIN' WHERE id = ?", session.user.id);
  admin = requireAdmin(sessionUser(session.token));
  const studentSession = await register({
    name: "Oksana",
    email: "oksana@example.test",
    password,
  });
  student = studentSession.user;
  const classmateSession = await register({
    name: "Bohdan",
    email: "bohdan@example.test",
    password,
  });
  classmate = classmateSession.user;
});

beforeEach(() => {
  courseId = addCourse("Основи QA");
});

afterEach(() => {
  // SQLite cascades the course deletion to each test's learning data.
  run("DELETE FROM courses");
});

after(() => {
  try {
    db().close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

function addCourse(
  title: string,
  options: { category?: string; description?: string; published?: boolean } = {},
) {
  return saveCourse(admin, null, { title, published: true, ...options }).id;
}

function addChapter(
  title: string,
  { course = courseId, published = true, homework = "" } = {},
) {
  return saveChapter(admin, course, null, { title, published, homework }).id;
}

const quiz = {
  title: "Контрольне запитання",
  kind: "QUIZ",
  prompt: "Оберіть відповідь",
  options: ["Ні", "Так"],
  answer: 1,
};

function addQuiz(chapterId: string, title = quiz.title) {
  return saveExercise(admin, courseId, chapterId, null, { ...quiz, title }).id;
}

describe("course catalog", () => {
  test("combines category filtering with search by title or description", () => {
    const byTitle = addCourse("Playwright для QA", { category: "QA" });
    const byDescription = addCourse("Автоматизація у браузері", {
      description: "Вправи з Playwright",
      category: "QA",
    });
    addCourse("Playwright для розробників", { category: "Development" });
    addCourse("Тест-дизайн", { category: "QA" });
    addCourse("Playwright у CI", { category: "QA", published: false });

    const matches = listCourses("Playwright", "QA").map(({ id }) => id);
    assert.deepEqual(matches.sort(), [byTitle, byDescription].sort());
  });

  test("ignores letter case in Ukrainian and Latin search", () => {
    const course = addCourse("Перші кроки: Її Ґанок", {
      description: "Вправи з JavaScript для Європи",
    });

    for (const query of [
      "Перші",
      "перші",
      "ПЕРШІ",
      "її ґанок",
      "ЄВРОПИ",
      "javascript",
      "JAVASCRIPT",
    ])
      assert.deepEqual(
        listCourses(query).map(({ id }) => id),
        [course],
        query,
      );
  });

  test("treats % and _ in search as normal characters", () => {
    const percent = addCourse("Покриття 100% коду");
    const underscore = addCourse("Змінні", { description: "Стиль snake_case" });
    const found = (query: string) => listCourses(query).map(({ id }) => id);

    assert.deepEqual(found("%"), [percent]);
    assert.deepEqual(found("_"), [underscore]);
    assert.deepEqual(found("100% КОДУ"), [percent]);
    assert.deepEqual(found("0%к"), []);
    assert.deepEqual(found("snake_case"), [underscore]);
    assert.deepEqual(found("s_ake"), []);
  });

  test("counts published chapters separately for each course", () => {
    const other = addCourse("Інший курс");
    addChapter("Опублікований розділ");
    addChapter("Чернетка розділу", { published: false });
    addChapter("Чернетка іншого курсу", { course: other, published: false });

    const chapterCounts = new Map(
      listCourses().map(({ id, chapter_count }) => [id, chapter_count]),
    );
    assert.deepEqual(chapterCounts, new Map([
      [courseId, 1],
      [other, 0],
    ]));
  });

  test("lists unique non-empty categories from published courses in alphabetical order", () => {
    addCourse("Автоматизація", { category: "QA" });
    addCourse("Тест-дизайн", { category: "QA" });
    addCourse("Робота з API", { category: "API" });
    addCourse("Чернетка", { category: "Draft", published: false });

    assert.deepEqual(categories(), [{ category: "API" }, { category: "QA" }]);
  });

  test("shows published chapters in the order saved by the author", () => {
    const first = addChapter("Перший розділ");
    const draft = addChapter("Чернетка розділу", { published: false });
    const second = addChapter("Другий розділ");
    reorder(admin, courseId, [second, draft, first]);

    assert.deepEqual(courseDetail(null, courseId).chapters, [
      { id: second, title: "Другий розділ" },
      { id: first, title: "Перший розділ" },
    ]);
  });

  test("reports enrollment for the current viewer only", () => {
    enroll(student, courseId);

    assert.equal(courseDetail(student, courseId).enrolled, true);
    assert.equal(courseDetail(classmate, courseId).enrolled, false);
    assert.equal(courseDetail(null, courseId).enrolled, false);
  });
});

describe("course roster", () => {
  test("keeps a single roster entry after repeated self-enrollment", () => {
    enroll(student, courseId);
    enroll(student, courseId);

    assert.deepEqual(roster(admin, courseId), [student]);
  });

  test("sorts enrolled students by name and scopes the roster to the course", () => {
    const other = addCourse("Інший курс");
    enroll(student, courseId);
    enroll(classmate, courseId);
    enroll(admin, other);

    assert.deepEqual(roster(admin, courseId), [classmate, student]);
  });

  test("removes access for one student on one course", () => {
    const other = addCourse("Інший курс");
    enroll(student, courseId);
    enroll(student, other);
    enroll(classmate, courseId);

    changeEnrollment(admin, courseId, student.email, true);

    assert.throws(() => requireCourseAccess(student, courseId), { status: 403 });
    assert.deepEqual(requireCourseAccess(student, other), student);
    assert.deepEqual(requireCourseAccess(classmate, courseId), classmate);
    assert.deepEqual(roster(admin, courseId), [classmate]);
  });

  test("activates a student's pre-enrollment when the draft course is published", () => {
    const title = "Налаштування CI";
    const draft = addCourse(title, { published: false });
    changeEnrollment(admin, draft, student.email.toUpperCase());

    assert.deepEqual(roster(admin, draft), [student]);
    assert.throws(() => requireCourseAccess(student, draft), { status: 404 });
    assert.deepEqual(studentCourses(student), []);

    saveCourse(admin, draft, { title, published: true });

    assert.deepEqual(requireCourseAccess(student, draft), student);
    assert.deepEqual(studentCourses(student).map(({ id }) => id), [draft]);
  });

  test("lets an admin participate and keeps their access after removal", () => {
    changeEnrollment(admin, courseId, admin.email);

    assert.deepEqual(roster(admin, courseId), [admin]);
    assert.deepEqual(studentCourses(admin).map(({ id }) => id), [courseId]);

    changeEnrollment(admin, courseId, admin.email, true);

    assert.deepEqual(roster(admin, courseId), []);
    assert.deepEqual(studentCourses(admin), []);
    assert.deepEqual(requireCourseAccess(admin, courseId), admin);
  });

  test("rejects roster changes by a student even after enrollment", () => {
    enroll(student, courseId);

    assert.throws(
      () => changeEnrollment(student, courseId, classmate.email),
      { status: 403 },
    );
    assert.deepEqual(roster(admin, courseId), [student]);
  });
});

describe("learning progress", () => {
  test("keeps quiz credit and saves the latest answer after a failed retry", () => {
    const chapter = addChapter("Тести для браузера");
    const exercise = addQuiz(chapter);
    enroll(student, courseId);
    markRead(student, courseId, chapter, true);

    const correct = submitExercise(student, courseId, chapter, exercise, { answer: 1 });
    const incorrect = submitExercise(student, courseId, chapter, exercise, { answer: 0 });
    assert.deepEqual(correct, { passed: true });
    assert.deepEqual(incorrect, { passed: false });

    const [saved] = player(student, courseId, chapter).exercises;
    assert.equal(saved.passed, 1);
    assert.equal(saved.saved_answer, "0");
    assert.equal(courseProgress(student, courseId).percent, 100);
  });

  test("stores reading progress and answers separately for two students", () => {
    const chapter = addChapter("Робота з формами");
    const exercise = addQuiz(chapter);
    enroll(student, courseId);
    enroll(classmate, courseId);

    markRead(student, courseId, chapter, true);
    submitExercise(student, courseId, chapter, exercise, { answer: 1 });
    submitExercise(classmate, courseId, chapter, exercise, { answer: 0 });

    const studentView = player(student, courseId, chapter);
    const classmateView = player(classmate, courseId, chapter);
    assert.equal(studentView.read, true);
    assert.equal(studentView.exercises[0].saved_answer, "1");
    assert.equal(classmateView.read, false);
    assert.equal(classmateView.exercises[0].saved_answer, "0");
    assert.equal(courseProgress(student, courseId).completed, 1);
    assert.equal(courseProgress(classmate, courseId).completed, 0);
  });

  test("rejects an answer submitted under a different chapter", () => {
    const chapter = addChapter("Локатори");
    const other = addChapter("Очікування");
    const exercise = addQuiz(chapter);
    enroll(student, courseId);

    assert.throws(
      () => submitExercise(student, courseId, other, exercise, { answer: 1 }),
      { status: 404 },
    );
    const [saved] = player(student, courseId, chapter).exercises;
    assert.equal(saved.passed, 0);
    assert.equal(saved.saved_answer, "");
  });

  test("calculates progress from published chapters and follows their saved order", () => {
    const draft = addChapter("Прихований розділ", { published: false });
    const first = addChapter("Перший розділ");
    const second = addChapter("Другий розділ");
    enroll(student, courseId);
    markRead(student, courseId, first, true);
    reorder(admin, courseId, [draft, second, first]);

    assert.deepEqual(courseProgress(student, courseId), {
      total: 2,
      completed: 1,
      percent: 50,
      continueChapter: second,
    });
  });

  test("continues from the first chapter where the student still has something to do", () => {
    enroll(student, courseId);
    const continueChapter = () =>
      courseProgress(student, courseId).continueChapter;
    assert.equal(continueChapter(), undefined);

    addChapter("Чернетка розділу", { published: false });
    const first = addChapter("Перший розділ");
    const second = addChapter("Другий розділ", { homework: "Опишіть кейс" });
    const third = addChapter("Третій розділ");
    const exercise = addQuiz(third);
    assert.equal(continueChapter(), first);

    markRead(student, courseId, first, true);
    assert.equal(continueChapter(), second);

    // Submitted homework is not enough while the chapter is unread.
    submitHomework(student, courseId, second, {
      content: "https://example.test/homework",
    });
    assert.equal(continueChapter(), second);

    // Read and awaiting review: nothing left to do here.
    markRead(student, courseId, second, true);
    assert.equal(continueChapter(), third);

    // Read, but the exercise is not passed yet.
    markRead(student, courseId, third, true);
    assert.equal(continueChapter(), third);

    // Only the homework review is left.
    submitExercise(student, courseId, third, exercise, { answer: 1 });
    assert.equal(continueChapter(), second);

    const fourth = addChapter("Четвертий розділ");
    assert.equal(continueChapter(), fourth);

    const [submission] = courseSubmissions(admin, courseId);
    reviewHomework(admin, courseId, submission.id, {
      status: "REVISION",
      feedback: "Додайте деталі",
    });
    assert.equal(continueChapter(), second);

    reviewHomework(admin, courseId, submission.id, {
      status: "ACCEPTED",
      feedback: "",
    });
    markRead(student, courseId, fourth, true);
    assert.equal(courseProgress(student, courseId).percent, 100);
    assert.equal(continueChapter(), first);
  });

  test("resets every student's attempts for an edited exercise and preserves other attempts", () => {
    const chapter = addChapter("Підсумок курсу");
    const edited = addQuiz(chapter, "Локатори");
    const unchanged = addQuiz(chapter, "Очікування");
    for (const learner of [student, classmate]) {
      enroll(learner, courseId);
      submitExercise(learner, courseId, chapter, edited, { answer: 1 });
      submitExercise(learner, courseId, chapter, unchanged, { answer: 1 });
    }

    saveExercise(admin, courseId, chapter, edited, {
      ...quiz,
      title: "Локатори",
      answer: 0,
    });

    for (const learner of [student, classmate]) {
      const attempts = player(learner, courseId, chapter).exercises.map(
        ({ id, passed, saved_answer }) => ({ id, passed, saved_answer }),
      );
      assert.deepEqual(attempts, [
        { id: edited, passed: 0, saved_answer: "" },
        { id: unchanged, passed: 1, saved_answer: "1" },
      ]);
    }
  });
});

describe("homework", () => {
  test("keeps a pending submission unchanged when it is sent again", () => {
    const chapter = addChapter("Робота з API", {
      homework: "Перевірте відповідь сервера",
    });
    enroll(student, courseId);
    submitHomework(student, courseId, chapter, { content: "Перший варіант" });
    // An old timestamp shows any write, even within the same millisecond.
    run("UPDATE submissions SET updated_at = 1");
    const original = courseSubmissions(admin, courseId);

    assert.throws(
      () => submitHomework(student, courseId, chapter, { content: "Другий варіант" }),
      { status: 409, message: "Робота вже очікує перевірки" },
    );
    // Field validation still comes before the status check.
    assert.throws(
      () => submitHomework(student, courseId, chapter, { content: " " }),
      { name: "ZodError" },
    );

    assert.equal(original.length, 1);
    assert.equal(original[0].content, "Перший варіант");
    assert.equal(original[0].status, "PENDING");
    assert.deepEqual(courseSubmissions(admin, courseId), original);
  });

  test("updates the submission in place when it is resubmitted after a revision", () => {
    const chapter = addChapter("Робота з API", {
      homework: "Перевірте відповідь сервера",
    });
    enroll(student, courseId);
    submitHomework(student, courseId, chapter, { content: "Перший варіант" });
    const [original] = courseSubmissions(admin, courseId);
    reviewHomework(admin, courseId, original.id, {
      status: "REVISION",
      feedback: "Додайте код відповіді",
    });

    submitHomework(student, courseId, chapter, { content: "  Другий варіант  " });

    assert.equal(courseSubmissions(admin, courseId).length, 1);
    assert.deepEqual(player(student, courseId, chapter).submission, {
      id: original.id,
      content: "Другий варіант",
      status: "PENDING",
      feedback: "",
    });
  });

  test("completes the chapter only for the student whose homework was accepted", () => {
    const chapter = addChapter("Тест-дизайн", { homework: "Складіть тест-кейси" });
    for (const learner of [student, classmate]) {
      enroll(learner, courseId);
      markRead(learner, courseId, chapter, true);
      submitHomework(learner, courseId, chapter, { content: "Готові тест-кейси" });
    }
    const submission = player(student, courseId, chapter).submission;
    assert.ok(submission);

    reviewHomework(admin, courseId, submission.id, { status: "ACCEPTED" });

    assert.equal(
      player(student, courseId, chapter).submission?.status,
      "ACCEPTED",
    );
    assert.equal(
      player(classmate, courseId, chapter).submission?.status,
      "PENDING",
    );
    assert.equal(courseProgress(student, courseId).percent, 100);
    assert.equal(courseProgress(classmate, courseId).percent, 0);
  });

  test("rejects a submission for a chapter with no assignment", () => {
    const chapter = addChapter("Вступ");
    enroll(student, courseId);

    assert.throws(
      () => submitHomework(student, courseId, chapter, { content: "Моя відповідь" }),
      { status: 400 },
    );
    assert.deepEqual(courseSubmissions(admin, courseId), []);
  });

  test("lists submissions with student and chapter details for the requested course", () => {
    const other = addCourse("Інший курс");
    const chapter = addChapter("Тестування API", {
      homework: "Опишіть перевірки",
    });
    const otherChapter = addChapter("Тестування UI", {
      course: other,
      homework: "Опишіть перевірки",
    });
    enroll(student, courseId);
    enroll(classmate, other);
    submitHomework(student, courseId, chapter, { content: "Перевірки API" });
    submitHomework(classmate, other, otherChapter, { content: "Перевірки UI" });

    const submissions = courseSubmissions(admin, courseId).map(
      ({ name, email, chapter_title, content }) => ({
        name,
        email,
        chapter_title,
        content,
      }),
    );
    assert.deepEqual(submissions, [
      {
        name: student.name,
        email: student.email,
        chapter_title: "Тестування API",
        content: "Перевірки API",
      },
    ]);
  });

  test("preserves the submission when a revision request omits feedback", () => {
    const chapter = addChapter("Граничні значення", { homework: "Додайте сценарії" });
    enroll(student, courseId);
    submitHomework(student, courseId, chapter, { content: "Мої сценарії" });
    const beforeReview = courseSubmissions(admin, courseId);

    assert.throws(
      () => reviewHomework(admin, courseId, beforeReview[0].id, { status: "REVISION" }),
      { name: "ZodError" },
    );
    assert.deepEqual(courseSubmissions(admin, courseId), beforeReview);
  });
});

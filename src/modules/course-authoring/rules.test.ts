import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { ZodSafeParseResult } from "zod";
import {
  courseSchema,
  chapterSchema,
  exerciseSchema,
  exactOrder,
  safeUrl,
} from "./rules";
test("courses are drafts by default and validate bounds", () => {
  assert.deepEqual(courseSchema.parse({ title: " Курс " }), {
    title: "Курс",
    description: "",
    category: "",
    published: false,
  });
  assert.equal(courseSchema.safeParse({ title: "A" }).success, false);
  assert.equal(
    courseSchema.safeParse({ title: "a".repeat(181) }).success,
    false,
  );
  assert.equal(chapterSchema.parse({ title: "Урок" }).published, false);
});
test("URL accepts HTTP(S) without credentials and rejects active protocols", () => {
  for (const value of [
    "",
    "http://example.test/video.mp4",
    "https://youtu.be/123",
  ])
    assert.equal(safeUrl.safeParse(value).success, true);
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,evil",
    "ftp://example.com",
    "https://user:pass@example.com",
    "bad",
  ])
    assert.equal(safeUrl.safeParse(value).success, false);
});
test("quiz requires valid options and an existing answer", () => {
  const quiz = {
    title: "Тест",
    kind: "QUIZ",
    prompt: "Оберіть",
    options: ["A", "B"],
    answer: 1,
  };
  assert.equal(exerciseSchema.safeParse(quiz).success, true);
  for (const patch of [
    { options: ["A"] },
    { answer: 2 },
    { options: ["", "B"] },
    { answer: -1 },
  ])
    assert.equal(
      exerciseSchema.safeParse({ ...quiz, ...patch }).success,
      false,
    );
});
test("coding requires at least one test, limits input and source length", () => {
  const code = {
    title: "Сума",
    kind: "CODE",
    prompt: "Напишіть solve",
    tests: [{ input: [2, 3], expected: 5 }],
  };
  assert.equal(exerciseSchema.safeParse(code).success, true);
  assert.equal(exerciseSchema.safeParse({ ...code, tests: [] }).success, false);
  assert.equal(
    exerciseSchema.safeParse({ ...code, starter: "x".repeat(20001) }).success,
    false,
  );
});
test("reorder is an exact permutation, including empty list", () => {
  assert.equal(exactOrder(["a", "b"], ["b", "a"]), true);
  assert.equal(exactOrder([], []), true);
  for (const ids of [["a"], ["a", "a"], ["a", "c"], ["a", "b", "c"]])
    assert.equal(exactOrder(["a", "b"], ids), false);
});

function assertInvalidField(
  result: ZodSafeParseResult<unknown>,
  ...path: PropertyKey[]
) {
  assert.ok(!result.success, "Expected the input to fail validation");
  assert.deepEqual(
    result.error.issues.map((issue) => issue.path),
    [path],
  );
}

describe("course validation", () => {
  const course = { title: "Основи тестування" };

  test("accepts a two-character title after trimming", () => {
    assert.equal(courseSchema.parse({ title: "  QA\t" }).title, "QA");
  });

  test("trims the title before checking its 180-character limit", () => {
    const title = "а".repeat(180);
    assert.equal(courseSchema.parse({ title: ` ${title} ` }).title, title);
  });

  test("rejects a whitespace-only title", () => {
    assertInvalidField(courseSchema.safeParse({ title: " \t\n" }), "title");
  });

  test("preserves a 10,000-character description including whitespace", () => {
    const description = ` ${"а".repeat(9_998)}\n`;
    assert.equal(
      courseSchema.parse({ ...course, description }).description,
      description,
    );
  });

  test("rejects a description longer than 10,000 characters", () => {
    assertInvalidField(
      courseSchema.safeParse({ ...course, description: "а".repeat(10_001) }),
      "description",
    );
  });

  test("trims the category before checking its 80-character limit", () => {
    const category = "а".repeat(80);
    const parsed = courseSchema.parse({ ...course, category: ` ${category} ` });
    assert.equal(parsed.category, category);
  });

  test("rejects a category longer than 80 characters", () => {
    assertInvalidField(
      courseSchema.safeParse({ ...course, category: "а".repeat(81) }),
      "category",
    );
  });

  test("keeps an explicit decision to publish the course", () => {
    assert.equal(
      courseSchema.parse({ ...course, published: true }).published,
      true,
    );
  });

  test("rejects a string in place of the publication flag", () => {
    assertInvalidField(
      courseSchema.safeParse({ ...course, published: "true" }),
      "published",
    );
  });
});

describe("chapter validation", () => {
  const chapter = { title: "Перший розділ" };

  test("defaults all optional content fields to empty strings", () => {
    const { notes, video_url, homework } = chapterSchema.parse(chapter);
    assert.deepEqual({ notes, video_url, homework }, {
      notes: "",
      video_url: "",
      homework: "",
    });
  });

  test("keeps the video link when publishing a chapter", () => {
    const video_url = "https://media.example.test/intro.mp4";
    const parsed = chapterSchema.parse({
      ...chapter,
      video_url,
      published: true,
    });
    assert.equal(parsed.video_url, video_url);
    assert.equal(parsed.published, true);
  });

  test("preserves 60,000 characters of notes including Markdown whitespace", () => {
    const notes = `# ${"а".repeat(59_996)}\n\n`;
    assert.equal(chapterSchema.parse({ ...chapter, notes }).notes, notes);
  });

  test("rejects notes longer than 60,000 characters", () => {
    assertInvalidField(
      chapterSchema.safeParse({ ...chapter, notes: "а".repeat(60_001) }),
      "notes",
    );
  });

  test("preserves a 10,000-character homework assignment including line breaks", () => {
    const homework = `\n${"а".repeat(9_998)}\n`;
    assert.equal(
      chapterSchema.parse({ ...chapter, homework }).homework,
      homework,
    );
  });

  test("stores a blank homework assignment as an empty string", () => {
    for (const homework of ["", "   ", "\r\n\t\n", "\u00a0"])
      assert.equal(chapterSchema.parse({ ...chapter, homework }).homework, "");
  });

  test("preserves leading and trailing spaces of a homework assignment", () => {
    const homework = "    const answer = 42;\n\nПоясніть код.  ";
    assert.equal(
      chapterSchema.parse({ ...chapter, homework }).homework,
      homework,
    );
  });

  test("rejects a homework assignment longer than 10,000 characters", () => {
    assertInvalidField(
      chapterSchema.safeParse({ ...chapter, homework: "а".repeat(10_001) }),
      "homework",
    );
  });

  test("reports a relative video path as an error on the video field", () => {
    assertInvalidField(
      chapterSchema.safeParse({ ...chapter, video_url: "/intro.mp4" }),
      "video_url",
    );
  });

  test("rejects a numeric publication flag", () => {
    assertInvalidField(
      chapterSchema.safeParse({ ...chapter, published: 1 }),
      "published",
    );
  });
});

describe("video URL validation", () => {
  const prefix = "https://media.example.test/";

  test("preserves a URL with a query and fragment", () => {
    const url = `${prefix}intro.mp4?quality=hd#t=30`;
    assert.equal(safeUrl.parse(url), url);
  });

  test("accepts a 2,000-character HTTPS URL", () => {
    const url = prefix.padEnd(2_000, "a");
    assert.equal(safeUrl.parse(url), url);
  });

  test("rejects an HTTPS URL longer than 2,000 characters", () => {
    assertInvalidField(safeUrl.safeParse(prefix.padEnd(2_001, "a")));
  });

  test("rejects a username without a password", () => {
    assertInvalidField(
      safeUrl.safeParse("https://viewer@media.example.test/intro.mp4"),
    );
  });

  test("rejects a password without a username", () => {
    assertInvalidField(
      safeUrl.safeParse("https://:password@media.example.test/intro.mp4"),
    );
  });

  test("rejects a URL object as input", () => {
    assertInvalidField(safeUrl.safeParse(new URL(prefix)));
  });
});

describe("quiz validation", () => {
  const quiz = {
    title: "Основи JavaScript",
    kind: "QUIZ",
    prompt: "Оберіть відповідь",
    options: ["const", "let"],
    answer: 1,
  };

  test("trims two options and defaults the answer to the first option", () => {
    const parsed = exerciseSchema.parse({
      ...quiz,
      options: [" const ", "\tlet\n"],
      answer: undefined,
    });
    assert.deepEqual(parsed.options, ["const", "let"]);
    assert.equal(parsed.answer, 0);
  });

  test("accepts the eighth option as the answer at index seven", () => {
    const options = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const parsed = exerciseSchema.parse({ ...quiz, options, answer: 7 });
    assert.deepEqual(parsed.options, options);
    assert.equal(parsed.answer, 7);
  });

  test("rejects a ninth option", () => {
    const options = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];
    const result = exerciseSchema.safeParse({ ...quiz, options });
    assertInvalidField(result, "options");
    assert.equal(
      result.error?.issues[0].message,
      "Додайте 2–8 варіантів і правильний номер відповіді",
    );
  });

  test("reports the index of an option that is empty after trimming", () => {
    assertInvalidField(
      exerciseSchema.safeParse({ ...quiz, options: ["const", " \t\n"] }),
      "options",
      1,
    );
  });

  test("accepts 1,000 characters in an option after trimming", () => {
    const option = "а".repeat(1_000);
    const parsed = exerciseSchema.parse({
      ...quiz,
      options: [` ${option} `, "let"],
    });
    assert.equal(parsed.options[0], option);
  });

  test("rejects an option longer than 1,000 characters", () => {
    assertInvalidField(
      exerciseSchema.safeParse({ ...quiz, options: ["const", "а".repeat(1_001)] }),
      "options",
      1,
    );
  });

  test("rejects a fractional answer index within the option range", () => {
    assertInvalidField(
      exerciseSchema.safeParse({ ...quiz, answer: 0.5 }),
      "answer",
    );
  });

  test("rejects a numeric string as an answer index", () => {
    assertInvalidField(
      exerciseSchema.safeParse({ ...quiz, answer: "1" }),
      "answer",
    );
  });

  test("accepts a one-character prompt", () => {
    assert.equal(exerciseSchema.parse({ ...quiz, prompt: "?" }).prompt, "?");
  });

  test("rejects an empty prompt", () => {
    assertInvalidField(exerciseSchema.safeParse({ ...quiz, prompt: "" }), "prompt");
  });
});

describe("coding exercise validation", () => {
  const code = {
    title: "Сума",
    kind: "CODE",
    prompt: "Додайте два числа",
  };
  const sumTest = { input: [2, 3], expected: 5 };

  test("defaults quiz fields and starter code when they are omitted", () => {
    const parsed = exerciseSchema.parse({ ...code, tests: [sumTest] });
    assert.deepEqual(parsed.options, []);
    assert.equal(parsed.answer, 0);
    assert.equal(parsed.starter, "");
  });

  test("accepts a test for solve with no arguments and a null result", () => {
    const tests = [{ input: [], expected: null }];
    assert.deepEqual(exerciseSchema.parse({ ...code, tests }).tests, tests);
  });

  test("preserves types and structure of JSON arguments and expected results", () => {
    const tests = [
      {
        input: ["2", 3, false, null, { tags: ["qa"] }],
        expected: { score: 0, flags: [false, null] },
      },
    ];
    assert.deepEqual(exerciseSchema.parse({ ...code, tests }).tests, tests);
  });

  test("rejects arguments supplied as a JSON string", () => {
    assertInvalidField(
      exerciseSchema.safeParse({
        ...code,
        tests: [{ ...sumTest, input: "[2,3]" }],
      }),
      "tests",
      0,
      "input",
    );
  });

  test("accepts ten arguments in one test case", () => {
    const tests = [{ input: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], expected: 55 }];
    assert.deepEqual(exerciseSchema.parse({ ...code, tests }).tests, tests);
  });

  test("rejects eleven arguments and points to the offending test case", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    assertInvalidField(
      exerciseSchema.safeParse({
        ...code,
        tests: [sumTest, { input, expected: 66 }],
      }),
      "tests",
      1,
      "input",
    );
  });

  test("accepts thirty test cases in their original order", () => {
    const tests = Array.from({ length: 30 }, (_, first) => ({
      input: [first, 1],
      expected: first + 1,
    }));
    assert.deepEqual(exerciseSchema.parse({ ...code, tests }).tests, tests);
  });

  test("rejects thirty-one test cases", () => {
    const tests = Array.from({ length: 31 }, () => sumTest);
    assertInvalidField(exerciseSchema.safeParse({ ...code, tests }), "tests");
  });

  test("preserves 20,000 characters of starter code including indentation", () => {
    const starter = `  //${"a".repeat(19_995)}\n`;
    assert.equal(
      exerciseSchema.parse({ ...code, tests: [sumTest], starter }).starter,
      starter,
    );
  });

  test("rejects starter code supplied as a number", () => {
    assertInvalidField(
      exerciseSchema.safeParse({ ...code, tests: [sumTest], starter: 0 }),
      "starter",
    );
  });

  test("rejects a coding exercise when its test list is omitted", () => {
    const result = exerciseSchema.safeParse(code);
    assert.ok(!result.success, "Expected the input to fail validation");
    assert.deepEqual(
      result.error.issues.map((issue) => issue.message),
      ["Додайте хоча б один тест для solve(...args)"],
    );
  });

  test("preserves a 10,000-character prompt including line breaks", () => {
    const prompt = `\n${"а".repeat(9_998)}\n`;
    assert.equal(
      exerciseSchema.parse({ ...code, tests: [sumTest], prompt }).prompt,
      prompt,
    );
  });
});

describe("content ordering", () => {
  test("accepts the original order for a single item", () => {
    assert.equal(exactOrder(["chapter-1"], ["chapter-1"]), true);
  });

  test("accepts moving the last of four items to the front", () => {
    assert.equal(
      exactOrder(["a", "b", "c", "d"], ["d", "a", "b", "c"]),
      true,
    );
  });

  test("treats IDs that differ only by letter case as distinct", () => {
    assert.equal(
      exactOrder(["chapter-a", "chapter-A"], ["chapter-A", "chapter-a"]),
      true,
    );
  });

  test("rejects an order containing an item from outside an empty collection", () => {
    assert.equal(exactOrder([], ["chapter-1"]), false);
  });

  test("preserves both input lists when checking a new order", () => {
    const existing = ["a", "b", "c"];
    const requested = ["b", "c", "a"];
    assert.equal(exactOrder(existing, requested), true);
    assert.deepEqual(existing, ["a", "b", "c"]);
    assert.deepEqual(requested, ["b", "c", "a"]);
  });
});

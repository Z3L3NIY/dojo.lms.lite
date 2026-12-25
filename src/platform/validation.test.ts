import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { errorResponse } from "./http";
const schema = z.object({
  title: z.string().min(1).max(5).optional(),
  code: z.string().min(2).optional(),
  answer: z.number().int().min(0).max(7).optional(),
  done: z.boolean().optional(),
  kind: z.enum(["QUIZ", "CODE"]).optional(),
  tests: z
    .array(z.object({ input: z.array(z.unknown()), expected: z.unknown() }))
    .max(2)
    .optional(),
  own: z.string().max(1, "Власний текст").optional(),
});
test("rules without their own message answer 400 in Ukrainian and name the field", async () => {
  for (const [input, error] of [
    [null, "Потрібен JSON-об’єкт"],
    [[], "Потрібен JSON-об’єкт"],
    [{ title: 1 }, "Потрібен текст: title"],
    [{ title: null }, "Потрібен текст: title"],
    [{ title: "" }, "Поле не може бути порожнім: title"],
    [{ title: "123456" }, "Не більше 5 символів: title"],
    [{ answer: "1" }, "Потрібне число: answer"],
    [{ answer: 0.5 }, "Потрібне ціле число: answer"],
    [{ answer: -1 }, "Число має бути не менше 0: answer"],
    [{ answer: 8 }, "Число має бути не більше 7: answer"],
    [{ done: "true" }, "Потрібне значення true або false: done"],
    [{ kind: "X" }, "Потрібне одне зі значень QUIZ, CODE: kind"],
    [{ tests: {} }, "Потрібен масив: tests"],
    [{ tests: [1, 2, 3] }, "Не більше 2 елементів: tests"],
    [{ tests: [1] }, "Потрібен JSON-об’єкт: tests.0"],
    [{ tests: [{ expected: 1 }] }, "Обов’язкове поле: tests.0.input"],
    [{ tests: [{ input: [] }] }, "Обов’язкове поле: tests.0.expected"],
    [{ code: "1" }, "Перевірте поле: code"],
    [{ own: "12" }, "Власний текст"],
  ] as const) {
    const response = errorResponse(schema.safeParse(input).error);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error });
  }
});
test("a missing field is reported as required for every type", async () => {
  for (const type of [z.string(), z.boolean(), z.array(z.string()), z.enum(["A", "B"])]) {
    const { error } = z.object({ field: type }).safeParse({});
    assert.deepEqual(await errorResponse(error).json(), {
      error: "Обов’язкове поле: field",
    });
  }
});

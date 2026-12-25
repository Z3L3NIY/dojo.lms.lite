import type { z } from "zod";
const types: Record<string, string> = {
  string: "Потрібен текст",
  number: "Потрібне число",
  int: "Потрібне ціле число",
  boolean: "Потрібне значення true або false",
  array: "Потрібен масив",
  object: "Потрібен JSON-об’єкт",
};
function describe(issue: z.core.$ZodRawIssue) {
  // A missing field fails as invalid_type or invalid_value, depending on the rule.
  if (issue.input === undefined) return "Обов’язкове поле";
  if (issue.code === "invalid_type") return types[issue.expected];
  if (issue.code === "invalid_value")
    return "Потрібне одне зі значень " + issue.values.join(", ");
  if (issue.code === "too_big") {
    if (issue.origin === "string") return `Не більше ${issue.maximum} символів`;
    if (issue.origin === "array") return `Не більше ${issue.maximum} елементів`;
    return `Число має бути не більше ${issue.maximum}`;
  }
  if (issue.code === "too_small") {
    if (issue.origin === "string" && issue.minimum === 1)
      return "Поле не може бути порожнім";
    if (issue.origin === "number" || issue.origin === "int")
      return `Число має бути не менше ${issue.minimum}`;
  }
}
// Used only for rules without their own message.
export function validationMessage(issue: z.core.$ZodRawIssue) {
  const text = describe(issue) ?? "Перевірте поле";
  return issue.path?.length ? `${text}: ${issue.path.join(".")}` : text;
}

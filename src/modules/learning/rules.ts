export function quizPassed(expected: number, submitted: unknown) {
  return Number.isInteger(submitted) && submitted === expected;
}
export function completionPercent(total: number, complete: number) {
  if (total <= 0) return 0;
  if (complete >= total) return 100;
  // 100 means completed, so 99.5 and above must not round up to it.
  return Math.min(99, Math.round((Math.max(0, complete) / total) * 100));
}
export function chapterComplete(
  read: boolean,
  pendingExercises: number,
  homeworkRequired: boolean,
  homeworkStatus?: string,
) {
  return (
    read &&
    pendingExercises === 0 &&
    (!homeworkRequired || homeworkStatus === "ACCEPTED")
  );
}

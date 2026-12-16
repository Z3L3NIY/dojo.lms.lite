export interface CodeAttempt {
  code: string;
  // Result of running the exercise tests, as reported by the browser runner.
  passed: boolean;
}

export interface ExerciseAttemptResult {
  passed: boolean;
}

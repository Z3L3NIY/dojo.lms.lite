---
name: coverage-gate
description: Set up c8 line and branch thresholds for domain rules, verify LCOV output and diagnose coverage failures in the tests job.
---

# Unit coverage

1. Inspect `coverage:unit` in `package.json` and `tests` in `.github/workflows/check.yml`. Use c8 with `--all`, `--src src/modules`, `--include "src/modules/*/rules.ts"`, TypeScript support, text and LCOV reporters. Verify an unimported rule file still contributes to the denominator.
2. Preserve the agreed aggregate minima of **98% lines** and **89% branches**. Run `npm run coverage:unit` and check both totals and `coverage/lcov.info`. Keep `--check-coverage` and propagate failure even when unit assertions pass. Do not lower thresholds to fit the current result.
3. Keep the LCOV upload as `unit-coverage` for seven days on non-cancelled runs, including failed thresholds. Keep integration tests eligible after a coverage failure. The artifact upload is diagnostic and cannot turn a failed gate green.
4. To test enforcement in a temporary copy, add untested branches within the measured scope. Confirm the tests pass, the threshold fails and the report identifies the gap. Restore and rerun.

For explicitly requested diff coverage, map changed executable lines from the merge base to the same revision's LCOV records. Use branch records for branch metrics. Distinguish an empty applicable diff from a missing report or base revision. Keep aggregate thresholds unless the policy changes.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

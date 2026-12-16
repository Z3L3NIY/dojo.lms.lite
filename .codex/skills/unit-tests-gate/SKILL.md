---
name: unit-tests-gate
description: Configure the Node.js unit suite for domain rules and verify that GitHub Actions executes it through the coverage step.
---

# Domain unit tests

1. Inspect `test:unit` in `package.json` and existing `src/modules/*/*.test.ts` and `src/platform/*.test.ts`. Keep the Node test runner, `tsx` and the `react-server` condition. Match the project's test discovery patterns.
2. When adding coverage for a rule, read its public contract and test both sides of a meaningful boundary through its public interface. Keep pure domain tests independent of the application server and persistent data.
3. Run `npm run test:unit` and confirm the named tests ran with nonzero discovery. In `.github/workflows/check.yml`, `tests` needs `build` and runs the suite via `npm run coverage:unit` after `npm ci --no-audit`. Avoid a second CI invocation of the same suite.
4. For a blocking test, change one boundary outcome in a disposable copy without changing the assertion. Check the expected and actual values, nonzero exit and recovery on the clean version.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

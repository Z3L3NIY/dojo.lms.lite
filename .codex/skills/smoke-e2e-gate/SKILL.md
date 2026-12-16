---
name: smoke-e2e-gate
description: Set up the real Playwright smoke, API and browser regression stages against the verified Linux archive after the demo test deployment.
---

# Smoke and regression on the release archive

1. Check `.github/workflows/check.yml`, `playwright.config.ts`, `scripts/e2e-server.mjs`, `tests/api` and `tests/e2e`. Keep `browser` after `demo_test_deploy`. Install locked dependencies with Node 22 and download `dojo-lms-lite-linux-x64` from the same run. Verify the tarball against `needs.demo_test_deploy.outputs.sha256` **before** extracting to `.next/standalone`. Do not rebuild in this job.
2. Install Chromium with `npx playwright install --with-deps chromium` on Ubuntu. Use the existing temporary SQLite seed, bounded health check and local standalone server. For local work prepare the standalone build first. Never reuse a live server or database.
3. Check test selection with the same filters and `--list`. Run `npm run test:smoke -- --output test-results/smoke` followed by `npm run test:e2e -- --grep-invert '@smoke|@accessibility' --output test-results/regression`. Confirm the first covers a critical user path and the second includes the API specs and remaining UI tests. Keep accessibility in its own final step.
4. Set separate `PLAYWRIGHT_HTML_OUTPUT_DIR` values under `playwright-report/` for each phase. Keep traces on failure and upload reports and results as `playwright-results` for seven days on non-cancelled runs. Record the failing test and observable result for regressions.
5. Check that real Playwright failures fail the workflow. The demo approval can proceed independently. Keep `browser` out of the pre-merge aggregate. Never substitute the two simulated test jobs for these results.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations.

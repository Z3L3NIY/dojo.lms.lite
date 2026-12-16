---
name: accessibility-gate
description: Configure axe-core scans of the course catalog and sign-in states in the post-merge Playwright job, including failure reports.
---

# Accessibility checks

1. Inspect `tests/e2e/accessibility.spec.ts` and `browser` in `.github/workflows/check.yml`. Keep the `@accessibility` tag separate from smoke and regression. Use the same standalone build and temporary SQLite setup as the other Playwright tests.
2. Wait for the relevant heading on the catalog and sign-in pages. Scan sign-in again after the invalid-credentials alert is visible. Preserve the Ukrainian UI. For added states, wait for a user-visible indication that the transition completed.
3. Run `@axe-core/playwright` with `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa`. Attach the URL, state, rule IDs, impacts and affected selectors before asserting. A scan error or any serious or critical violation must fail the step.
4. Run `npm run test:accessibility -- --output test-results/accessibility` after regression. Set `PLAYWRIGHT_HTML_OUTPUT_DIR` to `playwright-report/accessibility`. Verify that `playwright-results` captures the reports and failure traces even after a test failure. This step affects the release workflow result, independently of approval.
5. For a failure demonstration in an isolated copy, remove the only accessible name from a visible field without breaking navigation to the state. Confirm the expected axe rule and target in the report, restore the name and rerun.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations.

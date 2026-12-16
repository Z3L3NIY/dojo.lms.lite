---
name: api-integration-gate
description: Set up isolated SQLite integration tests in CI and verify real Playwright API coverage in the post-merge browser job.
---

# SQLite and HTTP integration tests

## Before merge

1. Read `tests/integration.test.ts`, `tests/integration/*.test.ts` and `test:integration`. Trace the operation through the module's public API to persistence. For example, repeated enrollment must leave exactly one roster entry. Test the response and stored state, including authorization or transactional effects where relevant.
2. Set `DATABASE_PATH` to a unique temporary SQLite file before importing database consumers. Use synthetic records, the project's schema and cleanup on failure. Never test against `data/dojo.sqlite`.
3. In `.github/workflows/check.yml`, run `npm run test:integration` after coverage in `tests`. Keep the install step ID and `if: ${{ !cancelled() && steps.install.outcome == 'success' }}` so both suites can report failures. Require a successful job in `quality_gates`.
4. Run the command and check the relevant assertions. To demonstrate failure, introduce a controlled persistence mismatch in an isolated copy, then restore and rerun.

## After the demo test deployment

Check that the regression filter in `browser` includes `tests/api/*.spec.ts`. Pass the expected specs to the smoke and E2E step. Use `npm run test:api` against the isolated Playwright server for focused diagnosis. Preserve independent request contexts for different users and verify observable side effects such as session revocation. For concurrent requests, assert the allowed outcomes and final state without assuming which request finishes first. The separate `demo_api_tests` job only prints simulated results.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

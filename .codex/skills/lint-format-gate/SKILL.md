---
name: lint-format-gate
description: Configure and verify Oxlint, TypeScript, Prettier, module boundaries and test ownership in the static_checks job.
---

# Static checks

Read `.github/workflows/check.yml`, `package.json`, `.oxlintrc.json`, `tsconfig.json` and both check scripts. Keep `static_checks` after `build`, using the locked npm dependencies. Run these commands in order and preserve nonzero exits.

1. `npm run lint` runs Oxlint with unused disable directives reported and zero warnings allowed, then TypeScript without emitting files.
2. `npm run format:check` checks the GitHub YAML files, accessibility spec and quality gates guide with Prettier. Preserve the intended file selection. CI checks must leave files unchanged.
3. `npm run check:boundaries` enforces the public module entries and infrastructure boundaries documented in `docs/architecture/module-boundaries-and-ownership.md`.
4. `npm run check:test-ownership` checks API and browser specs against `scripts/test-ownership.json`. Resolve missing ownership with the responsible team.

For a proof of failure use a temporary copy. Introduce a lint violation and a formatting difference separately in covered files, check the command and file reported, and verify the restored files pass. Keep `static_checks` in the aggregate.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

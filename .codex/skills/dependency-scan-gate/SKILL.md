---
name: dependency-scan-gate
description: Set up the npm lockfile audit and weekly Dependabot updates for npm and GitHub Actions.
---

# Dependency audit and updates

1. Match the root `package.json` to `package-lock.json` and the Node version in `.github/workflows/check.yml`. Use the configured registry and locked tree.
2. Keep `dependencies` after `build` and run `npm audit --audit-level=high` at the lockfile root. High and critical findings fail the gate. Preserve nonzero exits for registry, authentication and audit errors. Distinguish incomplete scans from findings.
3. Verify `.github/dependabot.yml` has root npm and GitHub Actions updates in the weekly `all-dependencies` group. Dependabot proposes updates separately after the config reaches the default branch.
4. Run the audit and report affected packages, versions, advisory links and severity or a precise registry error. Never apply automatic fixes as part of verifying the gate. For a threshold demonstration use an isolated lockfile fixture and confirm the clean lockfile still passes.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

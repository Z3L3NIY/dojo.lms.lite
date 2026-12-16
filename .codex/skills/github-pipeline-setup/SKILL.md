---
name: github-pipeline-setup
description: Set up GitHub CLI access and the Dojo LMS Lite GitHub Actions pipeline. Use for GitHub onboarding, end-to-end CI/CD setup or resuming a partial setup from check.yml. Run the repository's gate skills one at a time.
---

# GitHub pipeline setup

## Establish the scope once

1. Read `AGENTS.md`, `.github/workflows/check.yml`, `package.json` and `docs/testing/quality-gates.md`. Inspect the working tree and preserve user changes. Treat the current workflow as the source of truth for events, job IDs, dependencies, conditions and permissions. Reconcile any drift in the sequence below before editing.
2. Follow [GitHub access](references/github-access.md) once. Check for `gh` before installing it, then check the account and target repository before giving login or token instructions. Reuse working credentials. For local-only work skip remote setup. For an access-only request, finish after verification.
3. With read access, inspect `gh api repos/OWNER/REPO/actions/workflows/check.yml --jq .state`, the applicable rules for `main` and the `demo-release` environment. Use the verified host and repository throughout. Distinguish unpublished local changes from disabled Actions and insufficient permissions. Enable a disabled workflow only when authorized.
4. Work in one checkout and use one branch for any proposed changes. Keep a running record of the target, access, authorized operations, completed steps, evidence and blockers. Reuse this context across calls. A repeat run should leave working configuration intact.

## Execute the setup in order

For each numbered skill below, open the linked repository-local `SKILL.md` and execute its instructions now in the same session. Use the local path even if another installed skill has the same name. Finish and verify each step before the next call. Do not just print a plan. Use the existing implementation where it works and repair only gaps. If blocked, record the cause, continue independent checks and resume dependent steps after the cause is resolved. Handle publication and remote settings once. Pass the verified target and authorization to the manual approval skill for the environment step.

This order governs setup. Preserve parallel jobs in Actions. Keep `pull_request`, `merge_group`, pushes to `main` and `workflow_dispatch`, the existing concurrency policy and least-privilege job tokens.

1. [$type-build-gate](../type-build-gate/SKILL.md) sets up `build`, the only initial job.
2. [$unit-tests-gate](../unit-tests-gate/SKILL.md) verifies the unit suite used by `tests`.
3. [$coverage-gate](../coverage-gate/SKILL.md) runs that suite under coverage in `tests` and retains LCOV.
4. [$api-integration-gate](../api-integration-gate/SKILL.md) completes `tests` with SQLite integration checks. Carry its HTTP test selection into step 10.
5. [$lint-format-gate](../lint-format-gate/SKILL.md) configures `static_checks`, including types, module boundaries and test ownership.
6. [$dependency-scan-gate](../dependency-scan-gate/SKILL.md) configures `dependencies` and checks Dependabot.
7. [$secrets-scan-gate](../secrets-scan-gate/SKILL.md) configures `secrets` for the event's Git history.
8. [$sast-gate](../sast-gate/SKILL.md) configures the two Semgrep scans in `sast`.

### Connect CI to the release

Handle these jobs directly before step 9.

- Each of `tests`, `static_checks`, `dependencies`, `secrets` and `sast` needs only `build`. Keep `quality_gates` named **Quality gates**, with `always()`, empty permissions and all six job IDs in `needs`. Pass only when every result equals `success`. A failed, skipped or cancelled dependency must fail the aggregate.
- Keep `merged_pr` after a successful aggregate on a push to `refs/heads/main` only. With `pull-requests: read`, check the commit's associated PRs for a merged PR targeting `main` whose merge SHA equals `GITHUB_SHA`. Direct pushes without that match, PRs, merge groups and manual runs produce no release.
- Gate `release_build` on the merged output being `'true'`. Rebuild that SHA on Linux x64 with Node 22, run `npm run package:standalone`, archive the contents of `release/` and expose the SHA-256 output. Upload `dojo-lms-lite-linux-x64.tar.gz` as `dojo-lms-lite-linux-x64`. Preserve the final check for required reviewers on `demo-release` using `actions: read`. Complete step 12 before attempting a release.

### Set up the demo and real browser checks

9. [$post-deployment-gate](../post-deployment-gate/SKILL.md) in demo mode configures `demo_test_deploy` and its digest output. Keep `demo_api_tests` and `demo_e2e_tests` as non-blocking simulations with `continue-on-error: true`.
10. [$smoke-e2e-gate](../smoke-e2e-gate/SKILL.md) sets up `browser` on the verified archive, including real smoke, API and browser regression.
11. [$accessibility-gate](../accessibility-gate/SKILL.md) finishes `browser` with axe checks and verifies report collection.
12. [$manual-approval-gate](../manual-approval-gate/SKILL.md) checks `release_build` and configures `demo_deploy` with the protected `demo-release` environment.

The four jobs `browser`, `demo_api_tests`, `demo_e2e_tests` and `demo_deploy` each depend only on `demo_test_deploy`. Browser failures fail the workflow while approval remains independent. Keep deployment simulated. Leave CODEOWNERS and canary monitoring out of this sequence unless separately requested.

## Verify and finish

- Run the checks in `AGENTS.md` once for the final changes, reusing valid results for the same revision. Check workflow formatting, job dependencies, artifact names and digest propagation. Use isolated temporary SQLite databases throughout.
- Follow [publication and enforcement](references/activation.md) once for the whole change. Never merge a PR, approve a deployment or contact a VPS as part of setup.
- Report the target, changes, verified commands and results, remote evidence and any missing permissions or human decisions. Distinguish local verification, GitHub enforcement and a release actually observed. Resume from the first unresolved step without repeating successful setup.

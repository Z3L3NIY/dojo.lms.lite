---
name: sast-gate
description: Set up or troubleshoot blocking JavaScript and TypeScript static analysis for GitHub Actions. Use for Semgrep rules, Next.js coverage or an explicitly requested CodeQL setup.
---

# Static security analysis

## Verify the scanner and scope

Read the local `.github/workflows/check.yml`, `.github/semgrep.yml`, `.github/semgrep-nextjs.yml` and `docs/testing/quality-gates.md`. Use the repository's pinned Semgrep image and one blocking `sast` job after `build`. Retain one checkout and the image pull fallback. Keep the existing scope and narrow exceptions when changing rules.

1. Scan `src` with `.github/semgrep.yml` for dynamic evaluation and raw React HTML.
2. Download the React and TypeScript packs (`p/react`, `p/typescript`) over HTTPS to a temporary runner directory with bounded retries. Scan `src` and `next.config.ts` with both packs and `.github/semgrep-nextjs.yml`. The local rules cover request-derived redirects and local IP image optimization. Preserve `--no-rewrite-rule-ids`. Confirm the rule packs and expected target files were loaded.
3. Run both scans in network-disabled containers with read-only mounts. Keep `semgrep scan --strict --error --metrics=off --disable-version-check --disable-nosem`. Run the second scan on non-cancelled runs after a successful image pull even when the first scan fails. Fail on findings, rule download failures and scanner errors. Include `sast` in `quality_gates`.
4. Reproduce the commands from the project guide or workflow. For changed rules use inert synthetic matching and clean examples in an isolated copy. Confirm exit 0 on the clean target and exit 1 for a finding. Record rule ID, path and line, and distinguish operational errors from findings. Avoid committing downloaded rule packs.

## Other requested policies

Use diff-only scanning only for an explicit policy change with a verified event baseline. Keep a missing baseline from silently dropping coverage. For a requested CodeQL setup, first verify code scanning availability, the `javascript-typescript` query suite, fork permissions and SARIF publication. Scope `security-events: write` to the job that needs it. Verify the base and PR analysis results and the authorized **Require code scanning results** rule before reporting enforcement. The current Dojo workflow uses Semgrep.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

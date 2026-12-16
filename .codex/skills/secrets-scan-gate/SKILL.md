---
name: secrets-scan-gate
description: Configure the Gitleaks history scan in GitHub Actions with event-specific commit ranges and redacted diagnostics.
---

# Git history secret scan

1. In `.github/workflows/check.yml`, keep `secrets` after `build`, full history (`fetch-depth: 0`) and checkout credentials disabled. Inspect the pinned Gitleaks image, trusted default rules and single fingerprint exception for the historic synthetic SQLite fixture. Keep exceptions specific to verified false positives.
2. Select the base and head from the PR, merge group or push event. Verify the head commit. For a nonzero base, require a common ancestor and scan `BASE_SHA..HEAD_SHA`. For a missing or all-zero base, scan all history reachable from the head, including manual runs.
3. Preserve Git mode, `--diff-merges=first-parent`, `--ignore-gitleaks-allow` and `--redact=100`. Run the pinned container without network access on a read-only checkout. Keep the report in a temporary directory with cleanup on exit. Print only rule ID, file, line and commit. Propagate the scanner's exit status after reporting.
4. Verify with a disposable Git history and a synthetic test rule outside the history. Add a harmless marker, then remove it in a later commit. Confirm the intermediate commit is detected, the marker stays out of diagnostics and a separate clean range passes. For a real exposure, report the location privately and advise the owner to revoke the credential without reproducing it.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

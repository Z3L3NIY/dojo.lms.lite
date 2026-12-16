---
name: manual-approval-gate
description: Set up required reviewers for the demo-release GitHub Environment and verify that the approved demo uses the correct Linux artifact.
---

# Manual approval for the demo release

1. Inspect `release_build`, `demo_test_deploy` and `demo_deploy` in `.github/workflows/check.yml`. Read the existing environment with `gh api repos/OWNER/REPO/environments/demo-release --jq '.protection_rules[]? | select(.type == "required_reviewers") | .reviewers | length'`. Verify that at least one reviewer is configured. A missing or unreadable rule fails the final release build step before the test deployment.
2. If configuration is needed, check [feature availability](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) and the intended user or team. Ask for the reviewer only if unknown. With authorization, configure **Settings → Environments → demo-release → Required reviewers** via GitHub or the environment API. Preserve existing reviewers, branch restrictions, wait timer, self-review and bypass policies. Use the single-person demo exception only when requested. No environment secrets are needed.
3. Read back the rule and confirm the deployment job names exactly `demo-release`. It must wait for human review after `demo_test_deploy` succeeds. The real Playwright job runs independently. Keep the production simulation behind approval with empty permissions.
4. Prepare a reviewer summary with the merge SHA and artifact link from the run summary, the CI status and any available browser results. The tarball digest is a job output used by both consumers. Include it only if independently available. Suggest checking the affected flow with synthetic data and recording a decision in **Review deployments**. Leave the decision to the reviewer.
5. When evidence exists, confirm rejection prevents deployment steps and approval permits download, SHA-256 verification, temporary extraction and the `server.js` check. The restart and health response are simulated. Report pending review or unavailable evidence accurately. Never initiate a real rollout.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations.

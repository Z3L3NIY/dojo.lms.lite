---
name: post-deployment-gate
description: Set up the demo test deployment and verify release handoff in check.yml. For a real deployment request, check the deployed revision and service health.
---

# Post-deployment verification

## Dojo demo mode

1. In `.github/workflows/check.yml`, keep `demo_test_deploy` after successful `release_build` with empty permissions. Check that the simulation identifies the commit in the summary and forwards `needs.release_build.outputs.sha256` unchanged as `sha256`.
2. Check that `browser`, `demo_api_tests`, `demo_e2e_tests` and `demo_deploy` all need `demo_test_deploy`. Failure or cancellation of this stage must prevent the approval request. Keep both simulated test jobs non-blocking. The real browser suite and the approved demo consume the same release archive and digest.
3. Verify conditions in the workflow and, when available, the matching run. Label simulated results explicitly. No live server, health request, deployment credential or external service is needed.

## Real environment only when explicitly requested

Use a trusted deployment output for its ID, URL and expected revision. Wait for that deployment to complete with a finite timeout. Check HTTP status, response content and running revision against the expected SHA or digest. Fail on persistent errors or a stale version. If the service exposes no revision signal, identify that verification gap.

Run a safe Playwright smoke path against the same URL with isolated test data. Retain sanitized diagnostics and the deployment ID. When promotion depends on this gate, ensure the next stage waits for both checks. Demonstrate failure and recovery only in an approved test environment.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations.

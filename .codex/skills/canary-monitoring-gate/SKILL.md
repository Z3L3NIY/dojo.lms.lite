---
name: canary-monitoring-gate
description: Configure a separate canary rollout gate with Prometheus measurements, bounded pauses and rollback decisions when a staged deployment is requested.
---

# Canary monitoring

The Dojo demo does not shift traffic or collect live metrics. Use this optional skill for a requested staged rollout or an explicitly labeled simulation.

1. Identify the controller, traffic weights, pause and rollback operations, release IDs and stable and canary revisions. Verify that both versions receive traffic and have distinct Prometheus labels. Report missing capabilities before claiming live verification.
2. Compare request counts, error ratios and p95 latency over the same window. For classic histograms aggregate bucket rates by version and `le` before computing quantiles. Include an available business signal with a defined denominator and direction of degradation.
3. Derive absolute budgets and allowable differences from the team's objectives. Set warmup, observation window, minimum samples for each version and a deadline. Check freshness, empty series, zero denominators and invalid values before making a decision.

| Observation | Controller decision |
| --- | --- |
| Both samples sufficient and all budgets met | Allow one step for this release and revision. |
| Missing or stale data, insufficient traffic or monitoring outage | Hold the current weight, explain the cause and retry only until the deadline. |
| Confirmed degradation | Stop promotion and follow the authorized pause or rollback policy. Verify actual weights and revision. |

Bind the decision to the release ID and rollout step so retries cannot advance a different revision. Place the check before each weight increase. Include a dashboard link for the measured interval when available. Exercise all three outcomes in staging or a simulator, recording measurements, decision and resulting state. Label simulated evidence clearly.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations.

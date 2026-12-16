---
name: code-review-gate
description: Set up GitHub CODEOWNERS and mandatory code owner review when explicitly requested as a separate repository policy.
---

# Required code owner review

This is an optional repository rule outside the default `check.yml` pipeline.

1. Identify the base branch, critical paths and intended people or teams. Check the existing ownership policy and clarify any unknown owners. Verify each owner has write access. A team must be visible and have explicit write access.
2. Check the base branch for `.github/CODEOWNERS`, `CODEOWNERS`, then `docs/CODEOWNERS` in [GitHub's lookup order](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners). Edit the effective file. Preserve existing assignments when moving it. Paths are case-sensitive and the last matching pattern wins. Check representative files against the resulting owners.
3. With authorization, publish the change for review and enable **Require review from Code Owners** in the applicable ruleset or branch protection. Preserve approval counts, required checks and other restrictions. GitHub enforces this rule directly without a new workflow job.
4. After the file takes effect on the base branch, verify on an authorized test PR by a different author that the expected owner is requested and GitHub blocks merging for missing owner approval. Confirm that the owner's review clears that requirement. Report any pending evidence without merging the test PR.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations.

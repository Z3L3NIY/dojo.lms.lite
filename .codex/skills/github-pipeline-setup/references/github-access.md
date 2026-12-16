# GitHub access

Use this procedure once per target and session. A local-only task needs no CLI, login or token. When a gate calls this reference directly, return to that gate after the checks.

## Identify the target

Use Git remote names, the tracking branch and the requested base to distinguish a fork from its upstream. Extract just the host and owner/repository from the remote, stripping credentials, query strings and the trailing `.git`. Never print raw URLs that may contain credentials. Resolve ambiguity before contacting a host. Check the push target separately when it differs.

## Check before installing or signing in

1. Check `command -v gh` (PowerShell `Get-Command gh`) and `gh --version`. Reuse a working installation. If the executable is broken or outside PATH, diagnose that first. Only when absent, install GitHub CLI using the available package manager and the user's installation authority. Use `brew install gh` on macOS with Homebrew, `winget install --id GitHub.cli --exact` on Windows, or `sudo apt install gh` / `sudo dnf install gh` with a configured Linux package source. See [official installation options](https://github.com/cli/cli#installation) and [Linux package sources](https://github.com/cli/cli/blob/trunk/docs/install_linux.md) for other setups. Recheck the executable and version. An installation failure says nothing about credentials.
2. For github.com, run the read-only probe from the repository root, replacing `OWNER/REPO` with the verified target.

   ```sh
   node .codex/skills/github-pipeline-setup/scripts/check-github.mjs OWNER/REPO
   ```

   The probe checks the active account and calls the user and repository endpoints. For a verified Enterprise host, perform the same checks with `gh auth status --active --hostname HOST` (suppress both streams), `gh api --hostname HOST user --jq .login` and `gh api --hostname HOST repos/OWNER/REPO --jq .full_name`. Use the host's own credentials. Keep debug logging off.
3. Interpret the result before offering setup instructions.

   | Result | Next action |
   | --- | --- |
   | `repository-readable` with the expected account | Reuse access. Skip login and token instructions. Check only the endpoints needed for this task. |
   | `cli-missing` or `cli-error` | Return to step 1. |
   | `login-required` or HTTP 401 | Check for another authorized account or a stale environment override first. If no usable credential remains, use the sign-in section below. |
   | Unexpected account, repository mismatch, HTTP 403 or 404 | Check the target, account, organization approval, SSO, repository selection, role, rate limits and endpoint permissions. A missing resource may also return 404. Resolve the specific cause. |
   | Timeout, DNS/TLS failure, 5xx or unverified result | Restore connectivity or fix the CLI and retry the read. Keep access marked unverified until then. |

[Environment credentials](https://cli.github.com/manual/gh_help_environment) can override a valid stored login. Check presence without displaying values. For github.com the order is `GH_TOKEN`, `GITHUB_TOKEN`, then stored credentials. If an override fails, retry the same probe without those variables for that process only, for example with `env -u GH_TOKEN -u GITHUB_TOKEN node .codex/skills/github-pipeline-setup/scripts/check-github.mjs OWNER/REPO` on macOS or Linux. Reuse the intended working account without changing global defaults. Never infer missing access from a missing environment variable, failed network request or a disabled workflow.

## Sign in only for a confirmed access gap

Once you have confirmed there is no usable login, walk the user through creating a fine-grained token below. Mention [browser sign-in](https://cli.github.com/manual/gh_auth_login) with `gh auth login --hostname github.com --web` as an alternative. If they sign in successfully, skip token creation. If an operation alone is denied, first try to use an existing authorized credential. Explain only the missing permission when a credential needs adjustment. A token cannot grant the user a repository role they lack.

1. In personal **Settings → Developer settings → Personal access tokens → Fine-grained tokens**, choose [Generate new token](https://github.com/settings/personal-access-tokens/new). Set a descriptive name, short expiry, the correct **Resource owner** and **Only select repositories** for the target.
2. Grant only the repository permissions for the requested operations. Metadata read access is included.

   | Operation | Repository permission |
   | --- | --- |
   | Inspect workflows, runs, artifacts or `demo-release` | Actions read |
   | Read repository files through the API | Contents read |
   | Publish a branch over HTTPS with this credential | Contents write, plus Workflows write for workflow file changes |
   | Open or update a PR | Pull requests write |
   | Inspect classic branch protection | Administration read |
   | Change branch protection, a repository ruleset or [environment reviewers](https://docs.github.com/en/rest/deployments/environments#create-or-update-an-environment) | Administration write |
   | Enable a disabled workflow or dispatch a run when requested | Actions write |

3. Generate the token and complete any [organization approval](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) required. Have the user supply it privately as `GH_TOKEN` through a secret manager or hidden input in the process that runs the CLI. Ask only for a readiness signal. Keep values out of chat, command arguments, files, shell history, logs and Actions secrets. Never run `gh auth token` or use `--show-token`.
4. Repeat the probe and the specific read that failed. Repository metadata access alone cannot prove write access. Use the authorized operation itself and read back its result. Never make a trial push or settings change to test permissions.

If an external step remains blocked, identify that step and continue independent local work. For CI jobs keep the built-in `github.token` with job-specific permissions.

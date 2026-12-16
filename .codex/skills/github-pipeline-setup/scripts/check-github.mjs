import { spawnSync } from "node:child_process";

const target = process.argv[2];
if (
  process.argv.length !== 3 ||
  !/^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(target) ||
  [".", ".."].includes(target.split("/")[1])
) {
  console.error("Usage: node check-github.mjs OWNER/REPO (github.com)");
  process.exit(2);
}

// Keep credentials, API bodies and CLI diagnostics out of the agent transcript.
const env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_PAGER: "cat" };
delete env.GH_DEBUG;
function gh(...args) {
  return spawnSync("gh", args, {
    encoding: "utf8",
    env,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 20000,
  });
}

function stop(state) {
  console.log(state);
  process.exit(1);
}

const cli = gh("--version");
if (cli.error?.code === "ENOENT") stop("cli-missing");
if (cli.status !== 0) stop("cli-error");

const host = ["--hostname", "github.com"];
const auth = gh("auth", "status", "--active", ...host);

function query(path, field, stage) {
  const result = gh("api", ...host, "--method", "GET", path, "--jq", field);
  if (result.status === 0 && result.stdout.trim()) return result.stdout.trim();
  const code = result.stderr?.match(/\bHTTP (\d{3})\b/)?.[1];
  if (code) stop(`${stage}-http-${code}`);
  if (result.status === 4 && auth.status !== 0) stop("login-required");
  stop(`${stage}-unverified`);
}

// A successful API call also works with older clients lacking --active.
const login = query("user", ".login", "identity");
if (!/^[a-z0-9_-]+(?:\[bot\])?$/i.test(login)) stop("identity-unverified");
console.log(`account ${login}`);
const fullName = query(`repos/${target}`, ".full_name", "repository");
if (fullName.toLowerCase() !== target.toLowerCase())
  stop("repository-mismatch");
console.log(`repository-readable ${fullName}`);

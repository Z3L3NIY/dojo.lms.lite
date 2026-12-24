import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
const host = "127.0.0.1";
const port = 3106;
const prefix = "dojo-lite-e2e-";
const legacyMinAgeMs = 10 * 60 * 1000;

// Playwright stops this script on Windows with `taskkill /T /F`, so no exit
// handler runs and the temporary directory stays behind. Remove directories
// left by earlier runs first. A directory name holds the pid of the script
// that made it, and the directory holds the server's pid. A directory is
// removed only if nothing listens on the port and none of its processes is
// alive. Names from older versions carry no pid: those must also be older
// than legacyMinAgeMs. Files that are still open cannot be removed on
// Windows: such directories are skipped.
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}
function isPortFree() {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, host, () => probe.close(() => resolve(true)));
  });
}
function isStale(directory, name) {
  const scriptPid = /^dojo-lite-e2e-(\d+)-/.exec(name)?.[1];
  if (!scriptPid)
    return Date.now() - statSync(directory).mtimeMs > legacyMinAgeMs;
  let serverPid;
  try {
    serverPid = readFileSync(join(directory, "server.pid"), "utf8").trim();
  } catch {}
  return [scriptPid, serverPid]
    .filter(Boolean)
    .every((pid) => !isAlive(Number(pid)));
}
function removeLeftovers() {
  let removed = 0;
  for (const entry of readdirSync(tmpdir(), { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith(prefix)) continue;
    const directory = join(tmpdir(), entry.name);
    try {
      if (!isStale(directory, entry.name)) continue;
      rmSync(directory, { recursive: true });
      removed++;
    } catch {}
  }
  if (removed)
    console.log(`e2e-server: removed ${removed} old ${prefix}* dirs`);
}
if (await isPortFree()) removeLeftovers();
else console.warn(`e2e-server: ${host}:${port} is in use, old dirs kept`);

const directory = mkdtempSync(join(tmpdir(), `${prefix}${process.pid}-`));
const env = {
  ...process.env,
  DATABASE_PATH: join(directory, "test.sqlite"),
  APP_URL: "http://127.0.0.1:3106",
  SEED_ADMIN_EMAIL: "admin@dojo.test",
  SEED_ADMIN_PASSWORD: "Admin-demo-2026!",
  SEED_STUDENT_EMAIL: "student@dojo.test",
  SEED_STUDENT_PASSWORD: "Student-demo-2026!",
  NEXT_TELEMETRY_DISABLED: "1",
  NODE_OPTIONS: "--max-old-space-size=256",
};
const seed = spawnSync(
  process.execPath,
  ["--conditions=react-server", "--import", "tsx", "scripts/seed.ts"],
  { env, stdio: "inherit" },
);
if (seed.status !== 0) {
  rmSync(directory, { recursive: true, force: true });
  process.exit(seed.status || 1);
}
const child = spawn(process.execPath, [".next/standalone/server.js"], {
  env: { ...env, HOSTNAME: host, PORT: String(port) },
  stdio: "inherit",
});
if (child.pid) writeFileSync(join(directory, "server.pid"), String(child.pid));
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill("SIGTERM"));
child.on("exit", (code) => {
  rmSync(directory, { recursive: true, force: true });
  process.exit(code || 0);
});

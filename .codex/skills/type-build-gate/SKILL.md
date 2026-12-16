---
name: type-build-gate
description: Set up or verify the initial production build and TypeScript checks in the GitHub Actions workflow for Dojo LMS Lite.
---

# Production build and types

1. Trace `build` in `.github/workflows/check.yml` through `package.json`, `tsconfig.json`, `next.config.ts` and `scripts/prepare-standalone.mjs`. Check the installed Next.js documentation before changing Next.js code. Preserve project references and confirm the actual app sources are included.
2. Keep the first job independent on Ubuntu with Node 22 (project minimum 22.17), checkout with persisted credentials disabled, npm caching, `npm ci --no-audit` and `npm run build`. Check that the production build creates a fresh `.next/standalone/server.js` with static and public assets. The later Linux packaging job rebuilds the merged commit.
3. Confirm `tsc --noEmit` runs through `npm run lint` in `static_checks`. Use `npm run typecheck` to diagnose types separately. Keep both jobs in `quality_gates`.
4. For a failure demonstration, use an isolated copy. Try an incompatible type and a broken build import separately, record the failing command and location, then restore and verify the clean build. Never publish these fixtures by default.

When called by $github-pipeline-setup, return the result and any blocker to the master. For standalone GitHub work, use [access checks](../github-pipeline-setup/references/github-access.md) before remote operations and [activation](../github-pipeline-setup/references/activation.md) for authorized publication or enforcement.

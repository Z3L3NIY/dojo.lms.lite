# Dojo LMS Lite

Read docs/architecture/module-boundaries-and-ownership.md before changing code.
Modular monolith: app is transport; modules own business rules. Cross-module
imports use server/client/types/rules public entries. Keep Ukrainian UI and
brand-book tokens. Read installed Next.js docs before Next code changes.
Run npm run lint, npm run check:boundaries, npm run test:unit,
npm run test:integration, npm run build and npm run test:e2e.
Tests use isolated temporary SQLite databases, never data/dojo.sqlite.
Never add external auth/payments/email/analytics or a separate database server
without revisiting the 512 MB deployment requirement. Do not copy secrets
or student data from the parent dojo.lms repository.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

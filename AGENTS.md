# Flake Patrol

## Build and test

- Run `npm run typecheck`, `npm test`, and `npm run lint`.
- All three must pass before a task is called done.

## Code style

- Use ESM and erasable TypeScript only (no enums, namespaces, or parameter properties).
- Prefer small, pure functions and named exports; avoid default exports.
- Inject dependencies (spawn, clock, fetch) so durable and crash logic is unit-testable without real processes.

## Omega

- Use `@future-agi/omega-*` packages only; never install `@omega/*`.
- Reference recipes and docs live under `.ref/omega/` (read-only, never committed).
- Read the relevant recipe before using an Omega API; do not guess signatures.

## Cross-platform

- The crew runs on Windows; never rely on a POSIX shell.
- Spawn binaries with argument arrays.
- Run vitest as `node <target>/node_modules/vitest/vitest.mjs`.

## Durability rules

- Every state file write goes through the atomic write helper.
- Every long step is idempotent and journaled.
- Every side effect has an idempotency check.

## Secrets and commits

- Never commit secrets; `.env` is ignored.
- Commit messages: Conventional Commits, one line, imperative.

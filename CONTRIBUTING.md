# Contributing to fame-handler

Thanks for improving `fame-handler`.

## Local setup

Use Node.js 22.12.0 or newer and npm 11 or newer.

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run package:check
```

The project is ESM-only. Use `.js` extensions for local TypeScript imports so the emitted Node.js code stays valid.

## Expectations

- Keep GitHub access read-only and avoid implicit network calls from pure analysis helpers.
- Keep SDK file writes opt-in through `HistoryStore`; never persist or print tokens.
- Add focused tests for new behavior and keep the enforced 90% coverage gate green.
- Prefer typed, structured data to console output. The CLI should use stdout only for reports and stderr only for diagnostics.
- Do not commit `dist`, coverage output, local history files, or `node_modules`.

## Pull requests

Describe user-facing behavior, compatibility impact, and verification performed. Changes to public exports need README and migration-note updates. Dependency upgrades must keep npm's peer dependency resolution valid; do not suppress peer conflicts with `--force` or `--legacy-peer-deps`.

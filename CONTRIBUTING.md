# Contributing to Storyboard OS

Thank you for your interest in contributing to Storyboard OS. Participation in this project is governed by [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) and [`GOVERNANCE.md`](GOVERNANCE.md).

## Prerequisites

- **Node.js** `>=22.13.0` (Node 22, 24, and 26 LTS tested in CI; Node 24 is used for npm OIDC publishing)
- **pnpm** `11.4.0` (declared via `packageManager` in `package.json`)

## Development Setup

Install workspace dependencies cleanly from the lockfile:

```bash
pnpm install --frozen-lockfile
```

Build the workspace packages and run the full verification suite:

```bash
pnpm run verify
```

Individual checks (all enforced in CI on every pull request):

```bash
pnpm peers check                       # peer-dependency lockstep check
pnpm audit --prod --audit-level=high   # production dependency audit
pnpm run check:spdx                    # verify per-file SPDX + copyright headers
pnpm run build:packages                # build all 7 @storyboard-os/* packages
pnpm run pack:smoke                    # verify packed tarball contents
pnpm run check                         # TypeScript + Astro typechecking
COVERAGE_LEG=true pnpm -r test         # Vitest suites + V8 coverage thresholds
pnpm build                             # build all 3 Astro vertical apps
pnpm --filter site build               # build landing + handbook site
pnpm run check:site-dist               # verify site/dist artifacts
npx --yes @dogfood-lab/atlas@1.28.0 check
```

## Architecture & Boundaries

- **Core & shared packages** (`packages/storyboard-core`, `packages/storyboard-routing`, `packages/storyboard-storage`, `packages/storyboard-canvas`) contain generic, domain-neutral primitives. Zero domain vocabulary may leak into these packages.
- **Domain packages** (`packages/rpg-storyboard-domain`, `packages/marketing-storyboard-domain`, `packages/cinematic-storyboard-domain`) own domain-specific types, validation, readiness, templates, project mutators, and handoffs. They may import only from `@storyboard-os/core`.
- **Vertical apps** (`apps/rpg-storyboard`, `apps/marketing-storyboard`, `apps/cinematic-storyboard`) are independent Astro applications. Verticals must never import from one another.
- Structural boundaries are tracked in `atlas/boundaries.yaml` and verified in CI. If you add, remove, or rewire files across parts, regenerate and verify the Atlas map (`npx --yes @dogfood-lab/atlas@1.28.0 map && npx --yes @dogfood-lab/atlas@1.28.0 check`).

## Coding Standards (Automatically Enforced)

All contributions must conform to the following project coding standards, which are checked automatically by `pnpm run verify` and GitHub Actions CI:

- **Strict TypeScript:** All packages and apps compile with `strict: true` (`tsc --noEmit` / `astro check`) with zero errors.
- **Per-file licensing & copyright:** Every `.ts`, `.tsx`, and `.astro` file under `packages/`, `apps/`, and `site/src/` must carry `// SPDX-License-Identifier: MIT` and `// Copyright (c) 2026 mcp-tool-shop` headers (verified by `pnpm run check:spdx`; run `node .github/scripts/check-spdx.mjs --write` to stamp new files).
- **No-throw validation seawalls:** All runtime validators, storage readers, and Project Pack parsers must return structured results/warnings (`WriteResult`, `ReadWarning`, `ValidationResult`) on malformed input and never throw uncaught exceptions.
- **Plain-text rendering & zero egress:** All user-authored fields render strictly as plain text (never unescaped HTML), and all vertical `.astro` pages enforce strict CSP (`connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`).
- **Dual ESM/CJS tarballs:** Published `@storyboard-os/*` packages build clean ESM, CJS, and `.d.ts` artifacts via `tsup` and pass `pnpm run pack:smoke` and `shipcheck pack`.
- **Dependency hygiene:** Production dependencies must pass `pnpm peers check` and `pnpm audit --prod --audit-level=high` with zero unaddressed high/critical vulnerabilities.

## Mandatory Test & Coverage Policy

Tests are mandatory — pull requests without appropriate automated tests will not be merged:

- **New functionality:** Every pull request adding new features, APIs, routes, or storage/domain behavior **must** include automated Vitest unit or integration tests covering both the primary path and error/edge paths.
- **Bug fixes (regression test requirement):** At least **50% (target: 100%)** of bug-fix pull requests **must** include an automated regression test that reproduces the bug before the fix and passes after it. For security, parser, or data-persistence fixes, regression tests are strictly mandatory (100%).
- **Enforced coverage thresholds:** CI runs `COVERAGE_LEG=true pnpm -r test` and fails any PR that drops below:
  - **`branches >= 80%`** and **`statements >= 90%`** across all 7 `@storyboard-os/*` packages (`src/**/*.ts`)
  - **`branches >= 80%`** across all 3 vertical app libraries (`apps/*/src/lib/**/*.ts`)
  - Declarative Konva `<Stage>` React views (`**/*.tsx`) and static Astro page templates (`**/*.astro`) are excluded from headless Node V8 instrumentation and verified by `astro check` and production static builds.
- **Property-based fuzzing:** Invariant-heavy parsers, validators, nesting helpers, route builders, and Project Pack handlers must maintain `fast-check` fuzz suites (`*.fuzz.test.ts`).

## Developer Certificate of Origin (DCO)

Every commit contributed to Storyboard OS must include a **Developer Certificate of Origin (DCO 1.1)** sign-off line certifying that you have the right to submit the contribution under the project's MIT license (see [https://developercertificate.org/](https://developercertificate.org/)):

```text
Signed-off-by: Your Name <your.email@example.com>
```

Use Git's `-s` / `--signoff` flag to add this line automatically:

```bash
git commit -s -m "feat(storage): add quota recovery helper"
```

By signing off a commit, you certify the four clauses of DCO v1.1: (a) the contribution was created in whole or in part by you and you have the right to submit it under the MIT license; (b) it is based on previous work covered under an appropriate open-source license that permits submission; (c) it was provided directly to you by someone who certified (a), (b), or (c); and (d) you understand the contribution and sign-off are public and maintained indefinitely.

## Pull Request Requirements

1. **Discuss substantial changes first:** Open a GitHub Issue before implementing new verticals, breaking schema changes, or cross-package refactors (see [`ROADMAP.md`](ROADMAP.md) for active scope and explicit non-goals).
2. **Create a focused branch from `main`:** Keep commits atomic, clear, and DCO-signed (`git commit -s`).
3. **Add tests and update docs:** Include unit/regression tests per the test policy above, and update handbook/docs snapshots if user-facing behavior or counts change (`docs/snapshot-checklist.md`).
4. **Verify locally before pushing:** Ensure `pnpm run verify`, `COVERAGE_LEG=true pnpm -r test`, `pnpm --filter site build`, `pnpm run check:site-dist`, and `atlas check` all pass cleanly.
5. **Submit a pull request against `main`:** Summarize the change, link any related issue, and list verification performed. All required CI checks (`Test + Build`, Node LTS matrix, CodeQL) must pass before merge.

## Finding Small Tasks

New or casual contributors can browse self-contained starter issues labeled [`good first issue`](https://github.com/mcp-tool-shop-org/storyboard-os/labels/good%20first%20issue) on GitHub Issues — each issue specifies target file(s), acceptance criteria, and the exact verification command.

## Security Issues

Do **not** open a public issue for security vulnerabilities. Report them privately via [GitHub Security Advisories](https://github.com/mcp-tool-shop-org/storyboard-os/security/advisories/new) or as described in [`SECURITY.md`](SECURITY.md).

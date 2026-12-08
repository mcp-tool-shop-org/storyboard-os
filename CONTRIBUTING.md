# Contributing to Storyboard OS

Thank you for your interest in contributing to Storyboard OS.

## Prerequisites

- **Node.js** `>=22.13.0` (Node 22 and 24+ tested; Node 24 is used for npm OIDC publishing)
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

Individual checks:

```bash
pnpm audit --prod --audit-level=high   # production dependency audit
pnpm run build:packages                # build @storyboard-os/* packages
pnpm run pack:smoke                    # verify packed tarball contents
pnpm run check                         # TypeScript + Astro typechecking
pnpm test                              # Vitest unit & property-based suites
pnpm build                             # build all 3 Astro vertical apps
pnpm --filter site build               # build landing + handbook site
pnpm run check:site-dist               # verify site/dist artifacts
npx --yes @dogfood-lab/atlas@1.28.0 check
```

## Architecture & Boundaries

- **Core & shared packages** (`packages/storyboard-core`, `packages/storyboard-routing`, `packages/storyboard-canvas`) contain generic, domain-neutral primitives.
- **Domain packages** (`packages/rpg-storyboard-domain`, `packages/marketing-storyboard-domain`, `packages/cinematic-storyboard-domain`) own domain-specific types, validation, readiness, templates, and handoffs.
- **Vertical apps** (`apps/rpg-storyboard`, `apps/marketing-storyboard`, `apps/cinematic-storyboard`) are independent Astro applications. Verticals must never import from one another.
- Structural boundaries are tracked in `atlas/`. If you add, remove, or rewire files across parts, regenerate and verify the Atlas map (`npx --yes @dogfood-lab/atlas@1.28.0 make` / `check`).

## Testing & Fuzzing

- All runtime validators and parsers must return structured errors on malformed input and never throw.
- New features and bug fixes must include Vitest tests; invariant-heavy code (validators, nesting, routing, parsers) is covered by `fast-check` property-based fuzz suites (`*.fuzz.test.ts`).

## Pull Request Process

1. Open an issue or discuss substantial changes before implementing them.
2. Create a focused branch from `main` with clear, atomic commits.
3. Ensure `pnpm run verify`, `pnpm --filter site build`, `pnpm run check:site-dist`, and `atlas check` pass cleanly.
4. Submit a pull request against `main` describing the change and verification performed.

## Security Issues

Do **not** open a public issue for security vulnerabilities. Please report them privately via [GitHub Security Advisories](https://github.com/mcp-tool-shop-org/storyboard-os/security/advisories/new) or as described in [SECURITY.md](SECURITY.md).

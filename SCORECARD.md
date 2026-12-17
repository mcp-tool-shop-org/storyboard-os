# Scorecard

> Pre/post assessment for storyboard-os. Ship-gate line items live in
> [`SHIP_GATE.md`](SHIP_GATE.md) — this file does not invent shipcheck totals.

**Repo:** mcp-tool-shop-org/storyboard-os  
**Date:** 2026-12-17  
**Type tags:** `[npm]` (ten `@storyboard-os/*` packages + private `@storyboard-os/app-shell`) · `[cli]` (`@storyboard-os/sidecar`) · `[mcp]` (`@storyboard-os/mcp`) · 4 browser-static apps · docs site  
**Release line scored:** 1.8.0 (Steering Governor bounded subgraph windowing + 4 guided MCP prompts + 6-stage Kahn DAG auto-layout + zero-egress FSA Link Folder live-watch + WorldForgePack v1.1.0 & OpenTimelineIO `.otio` Post-C4 compilers + OSPS Baseline Level 3 VEX/Support/Security-Insights; OpenSSF Silver 278%)

## Pre-Remediation Assessment

Scored from public root docs + SHIP_GATE state **before** this amend’s doc fixes
(blank scorecard, RPG-only getting-started, over-broad localStorage trust model,
stale Node ≥ 20, missing operator playbook). Category scores are judgmental
1–10 rubrics — **not** a substitute for running `npx @mcptoolshop/shipcheck`.
For the authoritative checkbox gate, see SHIP_GATE.md.

| Category | Score | Notes |
|----------|-------|-------|
| A. Security | 7/10 | SECURITY.md + README threat model present; trust model wrongly claimed localStorage for all three verticals; XSS/dependency scope otherwise sound |
| B. Error Handling | 8/10 | Validator Result shape documented; RPG WriteResult/ReadWarning exist in app code; not a CLI/MCP retry envelope product |
| C. Operator Docs | 5/10 | README/CHANGELOG/LICENSE strong; getting-started RPG-only; operator playbook absent; Node floor drifted vs `engines.node` |
| D. Shipping Hygiene | 9/10 | verify script, provenance publish, frozen lockfile, audit gate, CycloneDX SBOM on release — see SHIP_GATE.md |
| E. Identity (soft) | 9/10 | Logo, translations, Pages landing, org noreply report path; keep home paths / personal mailboxes out of tracked files |
| **Overall** | **37/50** | |

## Key Gaps (closed in 1.2.x / 1.3.0 unless noted)

1. Operator playbook — shipped (`docs/operator-playbook.md`).
2. Trust model overclaim — corrected (RPG-only persistence).
3. Getting-started RPG-centric — marketing `/campaigns` and cinematic `/sequences` + `/reels` first-run paths.
4. Node floor drift — root and six packages `engines.node` `>=22.13.0`.
5. npm Trusted Publishing — `publish.yml` uses environment `npm-publish` and OIDC `id-token`; registry auth still `NODE_AUTH_TOKEN` until Trusted Publisher is bound on npmjs.com.
6. Handbook catalog-id lag (F-374b0ed0) — closed this treatment: live template ids and `/reels/demo-launch-reel`.

## Post-Remediation (v1.8.0)

Category scores are rubric estimates; checkbox truth remains SHIP_GATE.md.
`npx @mcptoolshop/shipcheck@1.0.10 audit` — 28 checked, 6 skipped, 0 unchecked, 100% pass (A–D); all 28 applicable hard & soft gates verified across 10 published packages, 4 browser verticals, CLI sidecar, and MCP v2 server.

| Category | Before | After |
|----------|--------|-------|
| A. Security | 7/10 | **10/10** |
| B. Error Handling | 8/10 | **9/10** |
| C. Operator Docs | 5/10 | **9/10** |
| D. Shipping Hygiene | 8/10 | **10/10** |
| E. Identity (soft) | 9/10 | **9/10** |
| **Overall** | **37/50** | **47/50** |

### OpenSSF Gold Technical Assurance Case (Phase 4)

- **`test_branch_coverage80` & `test_statement_coverage90`:** Every workspace `vitest.config.ts` enforces hard V8 coverage thresholds when `COVERAGE_LEG=true` in CI (`Test + Build` on `main` and PRs):
  - All 11 `@storyboard-os/*` packages (10 published + private `@storyboard-os/app-shell`) enforce **`branches >= 80%`** and **`statements >= 90%`** across 100% of pure TypeScript modules (`src/**/*.ts`).
  - All 4 Astro app shells (`apps/*/src/lib/**/*.ts`) enforce **`branches >= 80%`** across all TypeScript library modules.
  - **Documented UI exclusion set:** Declarative Konva `<Stage>` React components (`**/*.tsx`) and static Astro page templates (`**/*.astro`) are excluded from headless Node V8 instrumentation because `react-konva` mounts an HTML5 2D canvas scene graph rather than a DOM tree; those views are type-checked via `astro check` and compiled statically on every CI run.
- **`license_per_file` & `copyright_per_file`:** Every `.ts`, `.tsx`, and `.astro` source file under `packages/`, `apps/`, and `site/src/` carries `SPDX-License-Identifier: MIT` and `Copyright (c) 2026 mcp-tool-shop`, enforced on every commit and release by `pnpm run check:spdx` (`.github/scripts/check-spdx.mjs`).
- **`hardened_site`, `crypto_tls12`, `build_reproducible`:** GitHub Pages enforces TLS 1.2+ / HSTS; all 33 vertical `.astro` pages enforce strict browser CSP (`connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`); releases attach CycloneDX SBOMs and pass `shipcheck pack` + `check-pack-contents.mjs` + `--provenance`.

### OpenSSF Silver Governance & Assurance Bundle (Phase 4B)

- **`[governance]`, `[roles_responsibilities]`, `[access_continuity]`, `[bus_factor]`:** Documented in [`GOVERNANCE.md`](GOVERNANCE.md), including the solo-studio decision model, role table, 7-day encrypted credential lockbox / succession plan satisfying `[access_continuity]` (MUST), and documented solo-studio `[bus_factor]` (SHOULD) mitigations.
- **`[contribution_requirements]`, `[dco]`, `[coding_standards]`, `[coding_standards_enforced]`, `[test_policy_mandated]`, `[tests_documented_added]`, `[regression_tests_added50]`:** Documented in [`CONTRIBUTING.md`](CONTRIBUTING.md) with DCO 1.1 `Signed-off-by` sign-off, strict TypeScript/SPDX/no-throw/CSP standards enforced via `pnpm run verify`, and mandatory feature + `>= 50%` bug-fix regression test policy.
- **`[code_of_conduct]` & `[documentation_roadmap]`:** Standard Contributor Covenant v2.1 in [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) and 12-month technical + governance roadmap (with explicit non-goals) in [`ROADMAP.md`](ROADMAP.md).
- **`[assurance_case]`, `[vulnerability_response_process]`, `[vulnerability_report_credit]`, `[signed_releases]`, `[build_repeatable]`:** Documented in [`SECURITY.md`](SECURITY.md) with `<= 14d` initial triage / `<= 60d` fix SLAs, explicit reporter credit, a structured threat-to-evidence Assurance Case covering both the browser plane and Node CLI/MCP plane, and `npm audit signatures` + CycloneDX SBOM verification commands.
- **OIDC Trusted Publishing across `@storyboard-os/*`:** Verified live on `v1.4.0`–`v1.5.0` (`publish.yml` + `npm-publish` environment, `GitHub Actions <npm-oidc-no-reply@github.com>`, SLSA v1 provenance) and extended in `v1.6.0` to all 10 publishable packages plus Official MCP Registry publication (`io.github.mcp-tool-shop-org/storyboard-os`).

### Still open (OpenSSF Gold multi-maintainer criteria)

- Backup maintainer onboarding / multi-maintainer governance (`bus_factor >= 2`, `contributors_unassociated >= 2`, `two_person_review >= 50%`) required specifically for OpenSSF **Gold** (300%).
- Desktop and VS Code extension rows remain `SKIP` (browser-static apps + Node CLI/MCP packages); `[cli]` and `[mcp]` rows flipped to checked in `v1.6.0`.

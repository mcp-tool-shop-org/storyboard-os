# Roadmap

This document outlines the 12-month public roadmap for **Storyboard OS** following the `v1.4.0` release, alongside explicit product non-goals. Historical dogfood-swarm closeout items from `v1.1.0`–`v1.3.0` remain archived in [`docs/roadmap.md`](docs/roadmap.md).

---

## Shipped Baseline (`v1.5.0` — December 2026)

- **Multi-vertical persistence, shared app-shell & Post-C4 compile parity:** All three verticals (`rpg-storyboard`, `marketing-storyboard`, `cinematic-storyboard`) share the private Tier-1.5 `@storyboard-os/app-shell` (`ErrorBoundary`, `ViewControls`, `CorruptStoreRecovery`, `boardViewStorage`, VP-009 1280px drawer collapse, VP-014 `SO` + Handbook chrome), isolated IndexedDB stores (`rpg-sb`, `marketing-sb`, `cinematic-sb`), lossless `.storyboard.json` Project Packs, automated legend-vs-canvas color-parity tests, and schema-gated Post-C4 downstream compile adapters (Godot 4 `.tres`, OWASP-safe Marketing CSV/JSON, Unreal Sequencer Import Manifest JSON).
- **7 published `@storyboard-os/*` packages:** Published via GitHub Actions OIDC Trusted Publishing with SLSA v1 provenance, CycloneDX SBOMs, runtime `VERSION` exports (`check:versions`), symmetric `parseBoardRoute()`, canvas `boardKey` swap `autoFit`, and additive C2 badge extensions.
- **OpenSSF Best Practices Silver (274% — 100% Passing / 100% Silver / 74% Gold):** 1,524 tests across 80 files with enforced V8 coverage thresholds (`>= 80%` branches / `>= 90%` statements), per-file SPDX headers (`check:spdx`), `check:docs-commands`, root `AGENTS.md`, `pnpm audit --audit-level=moderate` (0 vulnerabilities), CodeQL, and `shipcheck`.

---

## Near-Term (Q1–Q2 2027 — `v1.6.x`)

Detailed cross-session architecture and 11-PR wave tracker: [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md).

- **Wave 1 (Track 6A) — Tier-0 graph primitives, 50-step Undo/Redo & cross-vertical `TopologyToolbar`:** Pure immutable graph mutation & Tarjan SCC / cycle-safe Kahn primitives in `@storyboard-os/core`, 50-step structural-sharing `useProjectHistory` + shared `TopologyToolbar` in `@storyboard-os/app-shell`, Marketing Pre-Launch Forward Projection (`MARKETING_DEPENDENCY_CYCLE`), and Cinematic active-sequence + undoable Reel sequence CRUD.
- **Wave 2 (Track 6B) — Fourth vertical (`@storyboard-os/screenplay-domain` + `apps/screenplay-storyboard`):** 8 screenplay frame types, 7 connection types, table-read readiness signals, 3 Gold templates, isolated `screenplay-sb` IndexedDB store, `/scenes/*` SSG routes, `formatVersion: 1` C4 handoff schema, and Post-C4 Fountain (`.fountain`) + Final Draft XML (`.fdx`) compile adapters.
- **Wave 3 (Track 6C) — Air-gapped Agent Sidecar CLI (`@storyboard-os/sidecar`), MCP v2 Server (`@storyboard-os/mcp`), and Contrastive `PatchReviewDrawer`:** Zero-egress browser collaboration across all 4 verticals using `.storyboard.json` Project Packs and Feature Pass C3 `.storyboard-patch.json` Contrastive Patch Proposals (`2..4` variants, human commit onto the Undo stack).

---

## Governance & OpenSSF Gold Track (2027)

- **OpenSSF Best Practices Silver (200%+ — Achieved at 274%):** Live on [Project 17826](https://www.bestpractices.dev/en/projects/17826).
- **OpenSSF Best Practices Gold (300%):** Maintain open `good first issue` starter tasks (`[small_tasks]`), onboard a second active maintainer (`bus_factor >= 2`), welcome unassociated external contributors (`contributors_unassociated >= 2`), enable two-person PR review (`two_person_review >= 50%`), and evaluate edge HTTP response headers for `hardened_site`.

---

## Explicit Non-Goals

Storyboard OS will **not** pursue the following, even in future releases:

- **No backend server, user accounts, or cloud sync:** All verticals remain static browser applications with zero runtime network egress (`connect-src 'none'`) and zero telemetry.
- **No AI auto-wiring of narrative graphs (C3 law):** The platform will never silently generate or rewire beats, branches, or connections without explicit author-committed action.
- **No engine-native authoring lock-in (C4 law):** Godot `.tres`, Unreal `.uasset`, or PM tools will never replace schema-validated JSON and `.storyboard.json` Project Packs as canonical formats.
- **No project-management or scheduling bloat:** Due dates, staff/crew assignments, sprint boards, budgets, and render-farm orchestration belong in dedicated PM tools, not inside storyboard frame semantics.
- **No cross-vertical coupling:** Domain packages and vertical apps remain strictly isolated; no vertical will ever import from another.

---

## How to Propose Roadmap Changes

Open a GitHub Issue describing the proposed capability, which vertical or package boundary it touches, and how it preserves the non-goals above. See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`GOVERNANCE.md`](GOVERNANCE.md).

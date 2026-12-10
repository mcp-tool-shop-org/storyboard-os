# Roadmap

This document outlines the 12-month public roadmap for **Storyboard OS** following the `v1.4.0` release, alongside explicit product non-goals. Historical dogfood-swarm closeout items from `v1.1.0`–`v1.3.0` remain archived in [`docs/roadmap.md`](docs/roadmap.md).

---

## Shipped Baseline (`v1.4.0` — December 2026)

- **Multi-vertical local-first persistence & portability parity:** All three verticals (`rpg-storyboard`, `marketing-storyboard`, `cinematic-storyboard`) ship isolated IndexedDB project stores (`rpg-sb`, `marketing-sb`, `cinematic-sb` via `@storyboard-os/storage`), lossless `.storyboard.json` Project Pack import/export enforcing the C4 authority boundary, inline spec editing, and live Markdown + JSON handoff regeneration alongside zero-storage static SSG reference routes.
- **7 published `@storyboard-os/*` packages:** All published via GitHub Actions OIDC Trusted Publishing with SLSA v1 provenance and CycloneDX SBOMs attached to GitHub Releases.
- **Hardened browser & supply-chain posture:** Strict per-page CSP (`connect-src 'none'`), plain-text rendering, 7-package `fast-check` fuzzing, enforced V8 coverage thresholds (`>= 80%` branches / `>= 90%` statements), per-file SPDX/copyright checks, CodeQL, Dependabot, and `shipcheck`.

---

## Near-Term (Q1–Q2 2027 — `v1.5.x`)

- **Shared vertical app-shell extraction (`@storyboard-os/app-shell`):** Consolidate duplicated UI chrome across the three vertical apps (`ErrorBoundary`, `ViewControls`, Blob download/Project Pack file-picker utilities, and responsive header/inspector breakpoints at 1280px) into an internal shared package while keeping domain vocabularies strictly isolated.
- **Design-token & visual parity completion:** Finish migrating remaining hardcoded status/muted hex colors in `apps/cinematic-storyboard` to `@storyboard-os/core` design tokens and add automated legend-vs-card color-parity tests across all three verticals.
- **View-state ergonomics & handbook versioning:** Persist non-critical per-board viewport preferences (zoom/pan/last-open project) under a guarded storage key, add responsive inspector collapse, and version handbook routes ahead of any future `v2.0` schema changes.

---

## Mid-Term (Q2–Q3 2027 — `v1.6.x`)

- **Fourth-vertical extensibility seams:** Expose additive extension hooks in `@storyboard-os/canvas` (`CanvasBadge` / `CanvasFrameStyle` custom categories), symmetric `parseBoardRoute()` in `@storyboard-os/routing`, and runtime `VERSION` exports across core packages so external teams can stand up a fourth vertical (for example, screenplay or UX flow storyboarding) without modifying core packages.
- **Reference downstream compile adapters (strictly post-C4):** Evaluate standalone, opt-in compile adapters that consume schema-validated Handoff JSON (`formatVersion: 1` RPG/Marketing or `formatVersion: 3` Cinematic) and emit downstream engine/tool formats (e.g., Godot `.tres`, Unreal Sequencer JSON). Adapters remain strictly downstream consumers — never the authoring source of truth.
- **Automated docs-command verification:** Add a lightweight CI check verifying that commands referenced in `README.md`, `CONTRIBUTING.md`, and the Handbook match live `package.json` scripts.

---

## Governance & OpenSSF Gold Track (2027)

- **OpenSSF Best Practices Silver (200%+):** Achieved via enforced coverage thresholds, per-file SPDX headers, `GOVERNANCE.md` (with 7-day emergency access continuity), `CONTRIBUTING.md` (with DCO 1.1 and mandatory test policy), `CODE_OF_CONDUCT.md`, `ROADMAP.md`, and the `SECURITY.md` Assurance Case.
- **OpenSSF Best Practices Gold (300%):** Onboard a second active maintainer (`bus_factor >= 2`), welcome unassociated external contributors (`contributors_unassociated >= 2`), and enable mandatory two-person pull request review (`two_person_review >= 50%`) as the contributor base grows.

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

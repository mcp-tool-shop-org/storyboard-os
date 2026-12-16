# Roadmap

This document outlines the 12-month public roadmap for **Storyboard OS** following the `v1.4.0` release, alongside explicit product non-goals. Historical dogfood-swarm closeout items from `v1.1.0`–`v1.3.0` remain archived in [`docs/roadmap.md`](docs/roadmap.md).

---

## Shipped Baseline (`v1.7.0` — December 2026)

- **Four shipped verticals with full topology CRUD & 50-step Undo/Redo:** `rpg-storyboard`, `marketing-storyboard`, `cinematic-storyboard`, and **`screenplay-storyboard`** (4 Astro 7 static apps, 107 built pages, 12 Gold templates, isolated per-vertical IndexedDB stores `rpg-sb` / `marketing-sb` / `cinematic-sb` / `screenplay-sb`, lossless `.storyboard.json` Project Packs, shared `TopologyToolbar`, 50-step structural-sharing `useProjectHistory`, Forward-DAG critical path + Tarjan SCC `MARKETING_DEPENDENCY_CYCLE`, and undoable Cinematic Reel sequence CRUD).
- **Post-C4 downstream compile adapters across all 4 verticals:** Godot 4 `.tres` (RPG), OWASP-safe task CSV/JSON (Marketing), Unreal Sequencer Import Manifest JSON (Cinematic), and Fountain 1.1 `.fountain` + Final Draft XML v5 `.fdx` (Screenplay).
- **Air-gapped Agent Sidecar CLI (`@storyboard-os/sidecar`), MCP v2 Server (`@storyboard-os/mcp`), Tool Compass `v2.6.0+` Gateway, and Contrastive `PatchReviewDrawer`:** Zero-dependency `storyboard-os` CLI (`WorkspaceSandbox`, 10 commands incl. `compass` × 4 verticals), stdio-only `@storyboard-os/mcp` (`@modelcontextprotocol/server@2.5.0` + `zod@4.6.7`, 9 C3-safe tools, zero pack-mutating tool, Official MCP Registry `server.json`, progressive `tool-compass` gateway & client snippet builders), and browser-side contrastive `.storyboard-patch.json` review (`PatchReviewDrawer` + progressive `FileSystemFileHandle` open/save) preserving strict `connect-src 'none'` CSP.
- **10 published `@storyboard-os/*` packages & OpenSSF Silver (278%):** 1,585 tests across 96 files (15/15 test workspaces passing enforced V8 coverage thresholds), 20 Atlas boundaries, per-file SPDX headers (`check:spdx`), `check:docs-commands` (7 byte-identical JSON Schema triplets), `pnpm audit --audit-level=moderate` (0 vulnerabilities), CodeQL, and all 6 `shipcheck@1.0.10` gates (including `[cli]` and `[mcp]`).

---

## Completed `v1.6.0` Waves (Archived in `docs/v1.6-execution-plan.md`)

- **Wave 1 (Track 6A — shipped in `v1.6.0`):** Tier-0 graph primitives & C3 patch proposal schema (`#80`), 50-step `useProjectHistory` + shared `TopologyToolbar` (`#81`), RPG & Marketing topology CRUD + Forward-DAG/Tarjan SCC (`#82`), Cinematic active-sequence + undoable Reel CRUD (`#83`).
- **Wave 2 (Track 6B — shipped in `v1.6.0`):** `@storyboard-os/screenplay-domain` (`#84`), Post-C4 Fountain 1.1 & Final Draft v5 compilers (`#85`), Astro 7 `apps/screenplay-storyboard` vertical (`#86`).
- **Wave 3 (Track 6C — shipped in `v1.6.0`):** `@storyboard-os/sidecar` CLI (`#87`), `@storyboard-os/mcp` v2 stdio server & `server.json` (`#88`), Browser `PatchReviewDrawer`, `PATCH_PROPOSAL_REQUIRES_REVIEW` seawall, and progressive FSA bridge (`#89`).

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

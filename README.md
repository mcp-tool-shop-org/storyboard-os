<p align="center">
  <a href="README.md">English</a> | <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/storyboard-os/readme.png" alt="Storyboard OS — Visual Stories. Structured. Implemented." width="550" />
</p>

<p align="center">
  <a href="https://github.com/mcp-tool-shop-org/storyboard-os/actions/workflows/ci.yml"><img src="https://github.com/mcp-tool-shop-org/storyboard-os/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://mcp-tool-shop-org.github.io/storyboard-os/"><img src="https://img.shields.io/badge/landing-Pages-0ea5e9.svg" alt="Landing page" /></a>
  <a href="https://www.npmjs.com/package/@storyboard-os/core"><img src="https://img.shields.io/npm/v/@storyboard-os/core.svg" alt="npm @storyboard-os/core" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/mcp-tool-shop-org/storyboard-os"><img src="https://api.scorecard.dev/projects/github.com/mcp-tool-shop-org/storyboard-os/badge" alt="OpenSSF Scorecard" /></a>
  <a href="https://www.bestpractices.dev/en/projects/17826"><img src="https://www.bestpractices.dev/projects/17826/badge" alt="OpenSSF Best Practices" /></a>
</p>


---

A visual story-structure authoring platform for implementable narrative — quests, campaigns, cinematics, screenplays, and the production logic that connects them — paired with an air-gapped CLI sidecar and stdio MCP v2 server.

**Four verticals, one platform:**

| Vertical | Domain |
|---|---|
| `rpg-storyboard` | RPG quest / game narrative — implementation-ready authoring + Godot `.tres` |
| `marketing-storyboard` | Campaign launch — Forward-DAG critical path, Tarjan SCC cycle detection, approval gates + CSV/JSON tasks |
| `cinematic-storyboard` | Trailer / cutscene / explainer — production storyboarding, undoable custom reels + Unreal Sequencer & OpenTimelineIO (`.otio`) JSON |
| `screenplay-storyboard` | Screenplay structure — Table-Read signals, dual dialogue, page eighths + Fountain 1.1 & Final Draft `.fdx` |

All four are products, not demos. None imports from the others.

---

## What Storyboard OS Is

A structured board for designing **implementable narrative**. Every frame on the canvas is a beat, shot, or scene with:
- Entry and exit conditions (or sluglines, camera language, customer states)
- State changes (flags, variables, world-state, setup/payoff arcs)
- Required assets for the production pass
- Test criteria with pass/fail checks
- Implementation checklist

The board visualizes production logic, not just story sequence. Connections carry domain meaning — choice branches, consequence arcs, approval gates, match cuts, setup/payoff links. Full topology CRUD (`TopologyToolbar`), 50-step Undo/Redo, and side-by-side contrastive patch review (`PatchReviewDrawer`) ship across all four verticals.

## What Storyboard OS Is Not

- A generic diagramming or whiteboard tool
- A session runner or GM aid
- A worldbuilding wiki or lore database
- A project-management or scheduling tool (no due dates, no owner assignment, no budgets)
- An AI auto-wiring tool (Feature Pass C3 forbids silent graph generation; agents propose 2–4 contrastive variants and the human commits onto the Undo stack)

If a reader could mistake this for any of those, the product has drifted.

---

## Authoring Capabilities (All 4 Verticals)

Across all four verticals, an author can build a complete project from start to compiled deliverable without leaving the browser:

| Capability | What you get |
|---|---|
| **Local-first projects** | Start from 12 Gold templates (three per vertical) and save edits locally in isolated per-vertical IndexedDB stores |
| **Full topology CRUD & Undo/Redo** | Shared `TopologyToolbar` to add, duplicate, wire, and cascade-delete frames/connections with 50-step `Ctrl+Z` / `Ctrl+Shift+Z` history and 750ms drag coalescing |
| **Inline spec & progress tracking** | Edit all domain spec fields inline; check off checklists and test criteria in `project.progress` without mutating spec strings |
| **Derived board signals** | RPG readiness (`STATE`/`SPEC`), Marketing Forward-DAG critical path + Tarjan SCC (`MARKETING_DEPENDENCY_CYCLE`), Cinematic production signals + undoable reels, Screenplay Table-Read signals (`P`) |
| **Lossless Project Packs** | Export/import `.storyboard.json` (`schemaVersion: 1`) with progressive Chromium File System Access API support (`Save Pack`) and strict C3/C4 import seawalls |
| **Portable C4 Handoffs & Post-C4 Compilers** | Regenerate live Markdown + schema-validated JSON (`formatVersion` 1 or 3), then compile strictly post-C4 to Godot 4, OWASP-safe CSV/JSON, Unreal Sequencer & OpenTimelineIO (`.otio`) JSON, Fountain 1.1, or Final Draft v5 |
| **Air-gapped CLI Sidecar & MCP v2** | Inspect, validate, signal-check, diff, compile, and propose 2–4 contrastive `.storyboard-patch.json` variants via `storyboard-os` or stdio-only `@storyboard-os/mcp`, then review and commit in browser `PatchReviewDrawer` |

---

## Packages

| Package | What it owns |
|---|---|
| `@storyboard-os/core` | Generic storyboard primitives: frames, connections, immutable Tier-0 graph CRUD, Tarjan SCC, cycle-safe Kahn ordering, Feature Pass C3 contrastive patch proposals, structural validation. Zero runtime deps. |
| `@storyboard-os/routing` | Symmetric URL construction and zero-throw route parsing (`parseBoardRoute` / `parseProjectRoute`). Zero runtime deps. |
| `@storyboard-os/storage` | Domain-agnostic IndexedDB project store with serialized async write queue, `localStorage` fallback/migration, corrupt-record quarantine, and `.storyboard.json` Project Packs guarded against handoffs (`HANDOFF_NOT_PROJECT_PACK`) and patch proposals (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Zero runtime deps. |
| `@storyboard-os/canvas` | Konva canvas renderer: frames, connections, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2 glance badges, ARIA listbox. Pure Konva + React peers. |
| `@storyboard-os/rpg-domain` | RPG game-authoring contract: 7 frame types, 3 templates, readiness model, topological handoff (`formatVersion: 1`), Post-C4 Godot `.tres` & World Forge `v1.1` spatial compilers, Tollhouse Ledger demo quest. |
| `@storyboard-os/marketing-domain` | Marketing campaign-implementation contract: 9 frame types, Pre-Launch Forward Projection + Tarjan SCC cycle detection, approval gates, measurement loops, `formatVersion: 1` handoff, Post-C4 OWASP-safe CSV/JSON task compilers. |
| `@storyboard-os/cinematic-domain` | Cinematic production contract: 9 shot types, structured camera language, VFX/audio/continuity signals, multi-sequence undoable reels, `formatVersion: 3` Production Brief, Post-C4 Unreal Sequencer & OpenTimelineIO (`.otio`) JSON compilers. |
| `@storyboard-os/screenplay-domain` | Screenplay structure contract: 8 frame types, 7 dramatic connection types, Table-Read signals, dual dialogue, script timing, 3 templates, `formatVersion: 1` handoff, Post-C4 Fountain 1.1 & Final Draft v5 (`.fdx`) compilers. |
| `@storyboard-os/sidecar` | Air-gapped Node `>=22.13` CLI (`storyboard-os`) with `WorkspaceSandbox` confinement, structured exit codes (`0` through `3`), and 10 commands across all four verticals (including `compass` gateway generation). Zero external npm deps. |
| `@storyboard-os/mcp` | Stdio-only MCP v2 server (`storyboard-os-mcp`, Official MCP Registry `io.github.mcp-tool-shop-org/storyboard-os`) exposing 10 C3-safe tools with 4-hint `ToolAnnotations`, 4 guided prompts, read-only resources, and zero pack-mutation tool in code. |

*(Internal workspace `packages/storyboard-app-shell` is `"private": true` and consolidates shared React chrome, 50-step `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer`, and progressive File System Access helpers for the four Astro apps.)*

## Apps

| App | What it is |
|---|---|
| `rpg-storyboard` | Astro 7 RPG quest-authoring vertical (`/projects`, `/templates`, `/storyboards/*`). |
| `marketing-storyboard` | Astro 7 campaign-implementation vertical (`/projects`, `/campaigns/*`). |
| `cinematic-storyboard` | Astro 7 cinematic production & custom reel vertical (`/projects`, `/sequences/*`, `/reels/*`). |
| `screenplay-storyboard` | Astro 7 screenplay structure, Table-Read & Fountain/FDX vertical (`/projects`, `/templates`, `/scenes/*`). |

---

## Architecture

Storyboard OS isolates two zero-egress planes across 20 Atlas-enforced boundaries:

```
Browser plane (static Astro 7 apps, strict connect-src 'none' CSP)
├── apps/rpg-storyboard        → rpg-domain, app-shell (private), canvas, routing, storage ('rpg-sb')
├── apps/marketing-storyboard  → marketing-domain, app-shell (private), canvas, routing, storage ('marketing-sb')
├── apps/cinematic-storyboard  → cinematic-domain, app-shell (private), canvas, routing, storage ('cinematic-sb')
└── apps/screenplay-storyboard → screenplay-domain, app-shell (private), canvas, routing, storage ('screenplay-sb')

Node local filesystem plane (zero network egress, WorkspaceSandbox)
├── @storyboard-os/sidecar     → core, storage, all 4 domain packages (0 external npm deps)
└── @storyboard-os/mcp         → sidecar, core, @modelcontextprotocol/server, zod (stdio-only v2)
```

Domain packages import `@storyboard-os/core` only and never import from each other. Browser ↔ CLI/MCP collaboration happens strictly via local `.storyboard.json` Project Packs and `.storyboard-patch.json` Contrastive Patch Proposals — never via localhost sockets.

See [`docs/architecture.md`](docs/architecture.md) for full detail.

---

## Quick Start

<!-- AUTOGEN-NOTE: Snapshot values (1624 tests, 107 pages) below are manually updated.
     Verify with: pnpm test (test count), pnpm build (page count).
     See docs/snapshot-checklist.md for every location that holds these snapshots. -->

```bash
pnpm install
pnpm dev              # starts rpg-storyboard at 127.0.0.1:4321
pnpm dev:marketing    # starts marketing-storyboard
pnpm dev:cinematic    # starts cinematic-storyboard
pnpm dev:screenplay   # starts screenplay-storyboard
pnpm test             # runs all package + app tests (1624 tests)
pnpm build            # builds all 4 apps (107 pages)
pnpm verify           # SPDX + docs + build + versions + pack + check + test + apps
```

**CLI Sidecar & MCP Server:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards

# Or generate a Tool Compass (v2.6+) progressive discovery gateway across creative studio servers
npx @storyboard-os/sidecar compass --workspace ./my-storyboards --out ./compass_config.json --allow-write --client claude
```

Requirements: Node ≥ 22.13, pnpm ≥ 11.

---

## Trust Model

Storyboard OS operates across **two strictly isolated local planes** with zero runtime network egress and zero telemetry:

- **Browser plane (`connect-src 'none'` CSP):** All four vertical apps are static HTML/JS sites enforcing strict browser `Content-Security-Policy` headers (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). Authored project data persists strictly in isolated per-vertical IndexedDB databases (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, with `localStorage` fallback). Static SSG reference routes never touch browser storage. Lossless `.storyboard.json` Project Pack and `.storyboard-patch.json` review flows use explicit user-initiated file pickers/downloads only.
- **Node local filesystem plane (`@storyboard-os/sidecar` & `@storyboard-os/mcp`):** Confined strictly to `--workspace` via `WorkspaceSandbox` (`fs.realpath` blocking path traversal, symlinks, `.git/`, `.env*`, `node_modules/`, and `>10 MiB` payloads). Read-only by default (`--allow-write` and `--allow-overwrite` are explicit opt-ins). `@storyboard-os/mcp` runs over stdio only (`openWorldHint: false`) and exposes **zero pack-mutating tool** in code (Feature Pass C3).
- **Data NOT touched:** No credentials, no payment info, no accounts, no cloud sync, no analytics, and no telemetry.

See [`SECURITY.md`](SECURITY.md) for the full Assurance Case, provenance verification, and vulnerability reporting.

---

## Status

<!-- AUTOGEN-NOTE: Snapshot values below (1624 tests, 107 pages, 10 published packages, 4 apps) are
     manually updated. Verify with:
       pnpm test                       # tests passing
       pnpm build                      # pages built (count from Astro output)
       ls packages/ | wc -l            # workspace dirs (10 published + 1 private app-shell)
       ls apps/ | wc -l                # app count
     See docs/snapshot-checklist.md for every doc location that holds these. -->

```
v1.8.1 — Single-flight IndexedDB Rapid-Undo write coalescing + Project Saltglass cross-vertical verification suites
1624/1624 tests passing
107/107 pages built
10 published packages · 4 apps
```

| Phase | Description | Status |
|---|---|---|
| 0A–0M | RPG authoring proof + monorepo extraction (core, domain, canvas, routing) | ✅ |
| 1A–1F | Branch/state visibility, readiness model, quest handoff, template gallery, viewport controls | ✅ |
| 2A–2F | RPG durable project authoring, inline beat edits, progress persistence, live project handoff | ✅ |
| M-0A–0D | Marketing vertical — campaign domain, launch readiness, critical path, approval gates, brief export | ✅ |
| C-0A–0D | Cinematic vertical — shot/camera/VFX/audio domain, production signals, production brief export | ✅ |
| H-1A | Core Hardening — generic connection types, domains own their vocabulary | ✅ |
| v1.2.0 | Health hardening — validator no-throw, store resilience, design tokens, ARIA listbox, Astro + audit gate | ✅ |
| v1.3.0–1.3.3 | 9 gold templates, cinematic SequencePlaylist, nest/collapse, JSON Schemas, OpenSSF Passing, `fast-check` fuzz suites, pnpm 11, strict `connect-src 'none'` CSP, `shipcheck` gates | ✅ |
| v1.4.0 | Multi-vertical persistence & portability — `@storyboard-os/storage` IndexedDB store + `.storyboard.json` Project Packs + Marketing & Cinematic `/projects` | ✅ |
| v1.5.0 | Private `@storyboard-os/app-shell` parity, symmetric routing parser, Post-C4 compile adapters (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON), OpenSSF Silver | ✅ |
| v1.6.0 | Tier-0 graph CRUD & 50-step Undo/Redo (`TopologyToolbar`), Marketing Forward-DAG + Tarjan SCC, undoable Cinematic reels, **Screenplay fourth vertical** (Table-Read + Fountain 1.1 & Final Draft `.fdx`), **@storyboard-os/sidecar** CLI, **@storyboard-os/mcp** v2 stdio server + Official MCP Registry `server.json`, and browser **PatchReviewDrawer** + progressive FSA bridge | ✅ |
| v1.7.0 | **Tool Compass `v2.6.0+` progressive MCP gateway** — `WorkspaceSandbox`-confined `storyboard-os compass` CLI (`creative-worlds` / `solo` / `full-creative` presets, Intel NPU `127.0.0.1:11491` profile, C3 read-only defaults) and `@storyboard-os/mcp` client snippet builders | ✅ |
| v1.8.0 | **Internal OS Steering Governor** — bounded `inspectSubgraph` (`storyboard_inspect_subgraph`), deterministic Kahn DAG + Tarjan SCC + AABB auto-layout on unpositioned `add_frame` C3 patches, 4 guided MCP prompts, persona/stance chips & multi-proposal queue in `PatchReviewDrawer`, zero-egress Chromium `"Link Folder"` live-watch (`connect-src 'none'` preserved), and `WorldForgePack v1.1.0` spatial bindings | ✅ |
| v1.8.1 | **Single-Flight IndexedDB Write Coalescing & Project Saltglass Verification** — zero-delay `createSingleFlightWriteQueue` (1-In-Flight + 1-Latest-Pending-Slot cutting Rapid-Undo IDB writes by 72.0%) plus end-to-end Saltglass storage, WCAG 2.1 AA / cyclic DAG / 50-step Undo, and 4-vertical Post-C4 MCP compile suites | ✅ |

---

## Demo & Published Catalogs (SSG)

| Vertical | Demo | Templates |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinematic | `/sequences/demo-launch-trailer` · reel `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| Screenplay | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## Docs

- [`docs/architecture.md`](docs/architecture.md) — package separation, two-plane isolation, dependency rules, project storage boundary
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — release & MCP Registry runbook, new vertical checklist, IndexedDB store recovery, CLI/MCP commands
- [`docs/product-brief.md`](docs/product-brief.md) — what Storyboard OS is, target user, drift warnings, acceptance gates
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — RPG game-authoring contract, readiness model, handoff export
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — Marketing campaign-implementation contract, launch readiness, critical path
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — Cinematic production storyboard, production signals, camera language
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — durable `v1.6.0` 11-PR architectural blueprint & tracker
- [`SECURITY.md`](SECURITY.md) — two-plane trust model, Assurance Case, provenance & SBOM verification
- [`CHANGELOG.md`](CHANGELOG.md) — release history
- [Landing page](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Handbook](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

---
title: Storyboard OS Handbook
description: Visual story-structure authoring platform for implementable game narrative.
sidebar:
  order: 0
---

Storyboard OS is a visual authoring platform for implementable structure. It turns design into implementation specs a team can build from — not just notes, but entry conditions, state changes, required assets, test criteria, and a checklist for the production pass.

Four verticals ship today:
- **rpg-storyboard** — RPG quest and scene authoring for video game designers
- **marketing-storyboard** — campaign implementation storyboard for marketing teams
- **cinematic-storyboard** — production storyboard for trailers, cutscenes, explainers, and game cinematics
- **screenplay-storyboard** — screenplay structure, Table-Read signals, dual dialogue, and Fountain / Final Draft `.fdx` export

Alongside the four browser apps, **@storyboard-os/sidecar** (CLI) and **@storyboard-os/mcp** (stdio MCP v2 server) enable air-gapped local tooling and Feature Pass C3 contrastive patch proposals without relaxing the browser's `connect-src 'none'` CSP.

## What makes it different

Most narrative tools capture story. Storyboard OS captures game-state. Every frame on the board carries:

- **Entry conditions** — what game flags must be true before this beat fires
- **State changes** — what the beat sets or modifies in the game world
- **Required assets** — art, audio, dialogue, animations needed to ship
- **Test criteria** — pass/fail checks that verify correct implementation
- **Implementation checklist** — ordered tasks for the dev or production pass

A frame without those fields is a story note. Storyboard OS makes the distinction visible: `SPEC` / `PARTIAL` / `DRAFT` badges show implementation depth at a glance without opening a single inspector. The card itself stays thin — type, title, one implementable line, readiness. Full spec lives in the inspector. See [Card vs inspector](./architecture/#card-vs-inspector).

## Four workflows

All four verticals share the same local-first architecture (`@storyboard-os/storage` + private `@storyboard-os/app-shell`): durable browser authoring backed by an isolated IndexedDB database (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`), shared `TopologyToolbar` with **50-step Undo/Redo**, browser `PatchReviewDrawer` for contrastive `.storyboard-patch.json` proposals, and lossless `.storyboard.json` Project Pack import/export, alongside zero-storage static SSG reference boards. No backend, no accounts, no server, and zero runtime network egress.

### rpg-storyboard

| Workflow | Entry point | Purpose |
|---|---|---|
| **Project boards** (durable) | `/projects`, `/projects/board` | Create from templates, edit beats inline, track progress, import/export `.storyboard.json` Project Packs (IndexedDB `rpg-sb`) |
| **Live project handoff** | `/projects/handoff` | Regenerate Markdown + JSON (`formatVersion: 1`) from live IndexedDB state with `[x]`/`[ ]` progress |
| **Template & demo previews** (read-only SSG) | `/templates`, `/storyboards/:id` | Browse gold templates and the Tollhouse Ledger demo quest without touching browser storage |

One-time non-destructive migration automatically upgrades legacy `localStorage['rpg-sb:projects']` data into IndexedDB `rpg-sb` while keeping the old key untouched for rollback safety.

### marketing-storyboard

| Workflow | Entry point | Purpose |
|---|---|---|
| **Project boards** (durable) | `/projects`, `/projects/board` | Author campaigns locally, edit beats inline, recalculate launch readiness/gates live, import/export `.storyboard.json` Project Packs (IndexedDB `marketing-sb`) |
| **Live campaign brief** | `/projects/handoff` | Regenerate Markdown (with `## Launch` summary + `[x]`/`[ ]` progress) + JSON (`formatVersion: 1`) from live IndexedDB state |
| **Campaign reference boards** (read-only SSG) | `/campaigns/:id`, `/campaigns/:id/handoff` | Explore authored demo and template campaigns with build-time briefs and zero browser storage |

The marketing board answers: Can this campaign ship, and what blocks it?

### cinematic-storyboard

| Workflow | Entry point | Purpose |
|---|---|---|
| **Project boards & custom reels** (durable) | `/projects`, `/projects/board` | Author multi-sequence projects (`storyboards[]`), assemble ordered custom reels (`reelSequenceIds`) in the **Reel** drawer, edit all 9 shot types inline, import/export `.storyboard.json` Project Packs (IndexedDB `cinematic-sb`) |
| **Live production brief** | `/projects/handoff` | Regenerate per-sequence Markdown (`[x]`/`[ ]` progress) + structured-camera JSON (`formatVersion: 3`) from live IndexedDB state |
| **Sequence & reel reference routes** (read-only SSG) | `/sequences/:id`, `/sequences/:id/handoff`, `/reels/demo-launch-reel` | Explore authored demo/template sequences and the shipped demo [playlist / reel](./cinematic-playlist/) with zero browser storage |

The cinematic board answers: What makes this sequence hard to shoot, animate, edit, or hand off? Even inside durable multi-sequence projects, sequences remain the authored unit and reels remain ordered playlists of sequence IDs.

### screenplay-storyboard

| Workflow | Entry point | Purpose |
|---|---|---|
| **Script boards** (durable) | `/projects`, `/projects/board` | Author scene/beat structure, edit sluglines & dual dialogue, run Table-Read Signals (`P`), review C3 patches, import/export `.storyboard.json` Project Packs (IndexedDB `screenplay-sb`) |
| **Live script handoff & compilers** | `/projects/handoff` | Regenerate Markdown + `formatVersion: 1` JSON + Post-C4 Fountain 1.1 (`.fountain`) & Final Draft v5 (`.fdx`) from live IndexedDB state |
| **Scene & template previews** (read-only SSG) | `/templates`, `/scenes/:id`, `/scenes/:id/handoff` | Explore the Harbour Ledger demo screenplay and three Gold templates with zero browser storage |

The screenplay board answers: Is this script structurally ready for a table read, and what breaks dramatic flow?

## The handoff & Project Packs

**Handoff →** opens that vertical's export page. Per-vertical first-run URLs: [Getting Started](./getting-started/).

### Live project exports (`/projects/handoff` — all four verticals)

On any durable project board across RPG, marketing, cinematic, or screenplay, **Handoff →** regenerates from live IndexedDB state:

- Project identity and template provenance
- Progress summary: checklist done/total, tests done/total (without mutating immutable spec strings)
- All beats/shots/scenes in topological order (Kahn's algorithm — upstream dependencies before downstream outcomes, cycle-safe)
- Edited content, derived readiness/launch/production/table-read signals, and `[x]` / `[ ]` completion overlays

Download as **Markdown** (developer/producer-readable), **JSON** (schema-validated: `formatVersion: 1` for RPG, marketing, and screenplay; `formatVersion: 3` structured camera for cinematic), or Post-C4 compiled outputs (Godot `.tres`, OWASP-safe Marketing CSV/JSON, Unreal Sequencer JSON, Fountain `.fountain`, Final Draft `.fdx`). Contract: [Handoff JSON contract](./handoff-json/).

### Static SSG reference briefs

Reference routes (`/storyboards/:id/handoff`, `/campaigns/:id/handoff`, `/sequences/:id/handoff`, `/scenes/:id/handoff`) export build-time Markdown and JSON directly from static authored demo/template boards with zero browser storage and no progress overlay.

### Lossless Project Packs (`.storyboard.json`) & C3 Patch Proposals

Every vertical's `/projects` list and board toolbar supports **Export Pack** / **Save Pack** (using progressive Chromium File System Access API when available) and **Import Pack** (`kind: "storyboard-project-pack"`, `schemaVersion: 1`). Project Packs strictly enforce C3 and C4 seawalls by rejecting downstream `formatVersion` handoff files (`HANDOFF_NOT_PROJECT_PACK`), raw `.storyboard-patch.json` proposals (`PATCH_PROPOSAL_REQUIRES_REVIEW`), and cross-vertical domain mismatches.

## Next steps

- [Getting Started](./getting-started/) — install and first-run paths for RPG, marketing, cinematic, and screenplay
- [Authoring Workflow](./usage/) — the RPG design loop from project creation to handoff
- [Marketing campaigns](./marketing-storyboard/) — launch readiness, Forward-DAG cycle detection, Launch Blockers, live briefs
- [Cinematic sequences](./cinematic-storyboard/) — production signals, multi-sequence authoring, custom reels, live briefs
- [Cinematic playlist](./cinematic-playlist/) — shipped SSG reel (`/reels/demo-launch-reel`) and custom reels under `/projects`
- [Screenplay structure](./screenplay-storyboard/) — Table-Read signals, dual dialogue, Fountain 1.1 & Final Draft `.fdx` export
- [Sidecar CLI & MCP Server](./sidecar-and-mcp/) — `@storyboard-os/sidecar`, `@storyboard-os/mcp`, and browser `PatchReviewDrawer`
- [Architecture](./architecture/) — 10-package map, two zero-egress planes, C2 card vs inspector, density cap, no-AI-auto-wire
- [Reference](./reference/) — frame types, connection types, readiness models, API
- [Handoff JSON contract](./handoff-json/) — `formatVersion`, C4 fields, `.storyboard-patch.json`, Post-C4 compile adapters
- [Operator playbook](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/operator-playbook.md) — new vertical checklist, 10-package release & MCP Registry runbook, breaking changes, per-vertical IndexedDB recovery

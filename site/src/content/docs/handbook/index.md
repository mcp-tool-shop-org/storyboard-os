---
title: Storyboard OS Handbook
description: Visual story-structure authoring platform for implementable game narrative.
sidebar:
  order: 0
---

Storyboard OS is a visual authoring platform for implementable structure. It turns design into implementation specs a team can build from — not just notes, but entry conditions, state changes, required assets, test criteria, and a checklist for the production pass.

Three verticals ship today:
- **rpg-storyboard** — RPG quest and scene authoring for video game designers
- **marketing-storyboard** — campaign implementation storyboard for marketing teams
- **cinematic-storyboard** — production storyboard for trailers, cutscenes, explainers, and game cinematics

## What makes it different

Most narrative tools capture story. Storyboard OS captures game-state. Every frame on the board carries:

- **Entry conditions** — what game flags must be true before this beat fires
- **State changes** — what the beat sets or modifies in the game world
- **Required assets** — art, audio, dialogue, animations needed to ship
- **Test criteria** — pass/fail checks that verify correct implementation
- **Implementation checklist** — ordered tasks for the dev or production pass

A frame without those fields is a story note. Storyboard OS makes the distinction visible: `SPEC` / `PARTIAL` / `DRAFT` badges show implementation depth at a glance without opening a single inspector. The card itself stays thin — type, title, one implementable line, readiness. Full spec lives in the inspector. See [Card vs inspector](./architecture/#card-vs-inspector).

## Three workflows

All three verticals share the same local-first architecture (`@storyboard-os/storage`): durable browser authoring backed by an isolated IndexedDB database (`rpg-sb`, `marketing-sb`, `cinematic-sb`) with lossless `.storyboard.json` Project Pack import/export, alongside zero-storage static SSG reference boards. No backend, no accounts, no server, and zero runtime network egress.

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

## The handoff & Project Packs

**Handoff →** opens that vertical's export page. Per-vertical first-run URLs: [Getting Started](./getting-started/).

### Live project exports (`/projects/handoff` — all three verticals)

On any durable project board across RPG, marketing, or cinematic, **Handoff →** regenerates from live IndexedDB state:

- Project identity and template provenance
- Progress summary: checklist done/total, tests done/total (without mutating immutable spec strings)
- All beats/shots in topological order (Kahn's algorithm — upstream dependencies before downstream outcomes)
- Edited content, derived readiness/launch/production signals, and `[x]` / `[ ]` completion overlays

Download as **Markdown** (developer/producer-readable) or **JSON** (schema-validated: `formatVersion: 1` for RPG and marketing, `formatVersion: 3` structured camera for cinematic). Contract: [Handoff JSON contract](./handoff-json/). Engine-native files are compile adapters, never the authoring source.

### Static SSG reference briefs

Reference routes (`/storyboards/:id/handoff`, `/campaigns/:id/handoff`, `/sequences/:id/handoff`) export build-time Markdown and JSON directly from static authored demo/template boards with zero browser storage and no progress overlay.

### Lossless Project Packs (`.storyboard.json`)

Every vertical's `/projects` list and board header also supports **Export Pack** / **Import Pack** for cross-browser backup and portability (`kind: "storyboard-project-pack"`, `schemaVersion: 1`). Project Packs preserve full editable state, board positions, and progress — and strictly enforce the C4 authority boundary by rejecting downstream `formatVersion` handoff files (`HANDOFF_NOT_PROJECT_PACK`) and cross-vertical domain mismatches.

## Next steps

- [Getting Started](./getting-started/) — install and first-run paths for RPG, marketing, and cinematic
- [Authoring Workflow](./usage/) — the RPG design loop from project creation to handoff
- [Marketing campaigns](./marketing-storyboard/) — launch readiness, inline editing, Project Packs, Launch Blockers, live briefs
- [Cinematic sequences](./cinematic-storyboard/) — production signals, multi-sequence authoring, custom reels, Project Packs, live briefs
- [Cinematic playlist](./cinematic-playlist/) — shipped SSG reel (`/reels/demo-launch-reel`) and custom reels under `/projects`
- [Architecture](./architecture/) — 7-package map, `@storyboard-os/storage`, card vs inspector, density cap, no-AI-auto-wire
- [Reference](./reference/) — frame types, connection types, readiness model, API
- [Handoff JSON contract](./handoff-json/) — `formatVersion`, C4 fields, Markdown vs JSON, Project Pack boundary, engine adapters
- [Operator playbook](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/operator-playbook.md) — fourth vertical, release/publish rerun, breaking changes, per-vertical IndexedDB store recovery

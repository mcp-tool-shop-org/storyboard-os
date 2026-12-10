---
title: Screenplay structure
description: Fourth vertical — scene cards, Table-Read Readiness signals, dual dialogue, and Post-C4 Fountain 1.1 & Final Draft v5 (.fdx) export.
sidebar:
  order: 6
---

A screenplay structure storyboard (`apps/screenplay-storyboard` + `@storyboard-os/screenplay-domain`). Every frame carries concrete dramatic and production spec: slugline, estimated page eighths, action lines, structured dialogue blocks (including dual dialogue), dramatic turn, conflict/stakes, and setup/payoff links.

The board answers one question cold: **Is this script structurally ready for a table read, and what breaks dramatic flow?**

Table-Read Readiness is derived purely from scene completeness and graph structure — never from manual status toggles or external scheduling.

## Frame types

Eight screenplay-native frame types:

| Type | Purpose |
|---|---|
| `cold_open` | Pre-title hook establishing tone, question, or world pressure |
| `act_break` | Structural pivot turning the dramatic question between acts |
| `sequence` | Multi-scene dramatic movement with a unified mini-objective |
| `scene` | Primary unit with slugline (`INT./EXT.`), action, dialogue, and page eighths |
| `beat` | Sub-scene dramatic shift, escalation, or decision moment |
| `dialogue_exchange` | Focused dramatic confrontation or dual-dialogue volley |
| `montage` | Compressed series of visual beats showing passage of time or parallel build |
| `set_piece` | High-stakes action or spectacle sequence driving act momentum |

## Connection types

Seven screenplay-owned connection types (replacing core defaults without cross-domain imports):

| Type | Meaning |
|---|---|
| `sequence` | Standard dramatic progression from one scene or beat to the next |
| `setup_payoff` | Planted visual, prop, line, or promise paying off later in the script |
| `flashback` | Non-linear cut back in story time |
| `parallel` | Intercut or simultaneous dramatic thread |
| `montage` | Rhythmic bridge inside a montage sequence |
| `callback` | Thematic or dialogue echo referencing an earlier beat |
| `act_turn` | Structural hinge locking one act into the next |

## Authoring loop (`/projects` & `/scenes`)

1. Start the app: `pnpm dev:screenplay`.
2. Open **`/projects`** to create a durable script project from one of three Gold templates:
   - `three_act_feature` — Three-Act Feature Spine
   - `tv_pilot_cold_open` — TV Pilot Cold Open + Act Structure
   - `short_film_character_study` — Tight Short-Film Character Study
3. Author on **`/projects/board`** (persisted in isolated IndexedDB `screenplay-sb` via `@storyboard-os/storage`):
   - Use **`TopologyToolbar`** to add, duplicate, wire, and cascade-delete scenes/beats with **50-step Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`).
   - Click any frame to edit slugline, page eighths (`1`–`80` eighths), action lines, dialogue blocks, dual-dialogue flags, dramatic turn, conflict, and checklist/test criteria in the Screenplay Inspector.
   - Press **`P`** (or click **Table Read**) to open the **Table-Read Signals** drawer:
     - **BLOCKED** on unearned payoffs or domain-blocked scenes
     - **AT RISK** on open setups without payoffs, 0-eighths scenes, wallpaper characters (present without speaking lines), or speeches exceeding 20 lines
     - Live total page-eighths count (`X Y/8 pages`), act rollups, and character dialogue distribution
   - Click **Review Patch** to compare `.storyboard-patch.json` contrastive alternatives side-by-side (`PatchReviewDrawer`) and commit onto the Undo stack, or **Save Pack** to export lossless `.storyboard.json` via progressive File System Access API.
4. Open **`/projects/handoff`** (or click **Handoff →**) to download:
   - **Markdown** Table-Read Brief with `[x]` / `[ ]` progress overlays
   - **Screenplay Handoff JSON** (`formatVersion: 1`, `$id: https://storyboard-os.dev/schemas/screenplay/screenplay-handoff.json`)
   - **Post-C4 Fountain 1.1 (`.fountain`)** — forced `.`, `!`, `@`, dual-dialogue `^`, linear-time `/*` and `[[` boneyard/note escaping, optional C4 boneyard metadata
   - **Post-C4 Final Draft XML v5 (`.fdx`)** — `Version="5"`, `<DualDialogue>`, `<ScriptNote>`, `<SceneProperties Length="X Y/8" />`, XML 1.0 illegal control-char & surrogate sanitization, zero `<!DOCTYPE>`

Static SSG reference routes (`/scenes/screenplay-01`, `/scenes/template-three_act_feature`, `/scenes/template-tv_pilot_cold_open`, `/scenes/template-short_film_character_study`, `/templates`) never touch browser storage.

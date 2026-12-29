---
title: Getting Started
description: Install, run, and open a first board in each vertical in under two minutes.
sidebar:
  order: 1
---

## Prerequisites

- Node.js ≥ 22.13
- pnpm ≥ 11

## Install

```bash
git clone https://github.com/mcp-tool-shop-org/storyboard-os
cd storyboard-os
pnpm install
```

## Run (pick a vertical)

| Vertical | Command | Default URL |
|---|---|---|
| **RPG** (durable projects + SSG demos) | `pnpm dev` | [http://127.0.0.1:4321](http://127.0.0.1:4321) |
| **Marketing** (durable projects + SSG demos) | `pnpm dev:marketing` | Astro prints the loopback URL on start |
| **Cinematic** (durable multi-sequence/reels + SSG demos) | `pnpm dev:cinematic` | Astro prints the loopback URL on start |
| **Screenplay** (durable scripts + Fountain/FDX + SSG demos) | `pnpm dev:screenplay` | Astro prints the loopback URL on start |

Only one `pnpm dev*` process is needed for the vertical you are trying. All four verticals persist authored projects locally in isolated IndexedDB stores (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`) with shared `TopologyToolbar` + 50-step Undo/Redo, browser `PatchReviewDrawer`, and lossless `.storyboard.json` Project Pack import/export, while reference demo/template routes remain zero-storage SSG boards.

## Verify the build

```bash
pnpm verify
```

<!-- AUTOGEN-NOTE: Snapshot values (1624 tests, 107 pages) below are manually updated.
     Verify with: pnpm test (test count), pnpm build (page count).
     See docs/snapshot-checklist.md for every doc location that holds these snapshots. -->

Runs all 1624 tests + builds all 107 pages across all four apps. This is the gate before any commit.

---

## First run — marketing (`/projects` & `/campaigns`)

1. Start the app: `pnpm dev:marketing`.
2. Open **`/projects`** to create an editable campaign from one of the three Gold templates (`product_launch`, `campaign_funnel`, `content_to_conversion`), drag beats, edit specs inline, check off checklist/test progress, export/import `.storyboard.json` Project Packs, and generate a live Campaign Brief at `/projects/handoff?id=...`.
3. For static SSG reference boards (zero browser storage): open **`/campaigns/campaign-01`**, `/campaigns/template-product_launch`, `/campaigns/template-campaign_funnel`, or `/campaigns/template-content_to_conversion`, and download build-time briefs at `/campaigns/campaign-01/handoff`. Full authoring loop: [Marketing campaigns](../marketing-storyboard/).

---

## First run — cinematic (`/projects`, `/sequences` & `/reels`)

1. Start the app: `pnpm dev:cinematic`.
2. Open **`/projects`** to create a multi-sequence project from one of the three Gold templates (`trailer_flow`, `cutscene_sequence`, `explainer_video`), add/reorder sequences in the **Custom Reel Playlist** drawer, edit structured camera/VFX/audio shot specs inline, export/import `.storyboard.json` Project Packs, and regenerate live `formatVersion` 3 production briefs at `/projects/handoff?id=...`.
3. For static SSG reference routes (zero browser storage): open **`/sequences/demo-launch-trailer`**, `/sequences/template-trailer-flow`, `/sequences/template-cutscene-sequence`, `/sequences/template-explainer-video`, or the shipped demo reel **`/reels/demo-launch-reel`**. Full authoring loop: [Cinematic sequences](../cinematic-storyboard/) and [Cinematic playlist](../cinematic-playlist/).

---

## First run — screenplay (`/projects` & `/scenes`)

1. Start the app: `pnpm dev:screenplay`.
2. Open **`/projects`** to create a script from one of the three Gold templates (`three_act_feature`, `tv_pilot_cold_open`, `short_film_character_study`), edit sluglines and dual dialogue inline, open the **Table-Read Signals** drawer (`P`), use `TopologyToolbar` + 50-step Undo/Redo, and compile live **Fountain 1.1 (`.fountain`)** or **Final Draft v5 (`.fdx`)** files at `/projects/handoff?id=...`.
3. For static SSG reference routes (zero browser storage): open **`/scenes/screenplay-01`** ("The Harbour Ledger"), `/scenes/template-three_act_feature`, `/scenes/template-tv_pilot_cold_open`, `/scenes/template-short_film_character_study`, or `/templates`. Full authoring loop: [Screenplay structure](../screenplay-storyboard/).

---

## Navigate the board

The Konva stage takes pointer gestures. The **board list** (top-left of the canvas, ARIA listbox) is the accessible equivalent of that stage — keyboard and screen-reader users operate the same selection path the mouse uses. `AccessibleFrameList` ships on all four apps (RPG, marketing, cinematic, screenplay). Connection rows join the **same** listbox when the board is wired; there is not a second surface.

| Action | Gesture / Key |
|---|---|
| Pan | Drag background |
| Zoom at cursor | Ctrl/Cmd + scroll |
| Pan (trackpad) | Two-finger scroll |
| Fit to screen | `F` |
| Reset to 100% | `0` |
| Zoom in/out | `+` / `-` |
| Undo / Redo (on `/projects/board`) | `Ctrl+Z` / `Ctrl+Shift+Z` (or `Ctrl+Y`) |
| Deselect | `Escape` |
| Move through frames and connections | `Arrow Up` / `Arrow Down` |
| Activate focused frame or connection | `Enter` or `Space` |

`Arrow Left` / `Arrow Right`, `Home`, and `End` also move within the list. Enter/Space selects and centers the frame (or selects the connection). Screen-reader names: frames as *title — type — badges*; connections as *label — from-title to to-title*. Pointer gestures are unchanged.

---

## First run — RPG (durable projects)

### 1. Open the template gallery

Navigate to `/templates`. Three production templates are listed, each with a beat-type sequence and design rationale.

Pick **Quest Flow** for a complete quest spine. It generates 8 frames with full implementation depth: entry conditions, state changes, required assets, test criteria, and a dev checklist on every frame.

### 2. Create the project

Click **New Project** on `/projects`. Select your template, give it a name. The board opens with all frames placed.

### 3. Read the board

The canvas shows game-state signal without opening anything:

- **STATE badge** (blue) — this frame modifies game flags or variables
- **SPEC badge** (green) — fully specified: designer notes, assets, tests, checklist present
- **PARTIAL badge** (orange) — some spec present but incomplete
- **DRAFT badge** (gray) — no spec depth yet; exists structurally only

### 4. Edit a beat

Click any frame, then **Edit Beat ✎**. The inline form exposes all spec fields:

- Title and summary
- Designer notes, player-visible text, author-only notes
- Entry conditions, exit conditions, state changes
- Involved characters and factions
- Possible outcomes, required assets, test criteria
- Implementation checklist

Hit **Save** — the panel closes, the board updates, and IndexedDB persists automatically via `@storyboard-os/storage` (all four verticals under `/projects`).

### 5. Navigate the board

Same table as [Navigate the board](#navigate-the-board) above — including Arrow Up/Down through the board list and Enter/Space to activate. Pointer gestures on the stage are unchanged.

### 6. Generate a handoff

Click **Handoff →** in the header. The handoff regenerates from live project state — edited content, readiness status, and `[x]` / `[ ]` completion on every checklist item and test criterion. Download as Markdown or JSON.

### Explore the demo quest

The Tollhouse Ledger demo is available at `/storyboards/quest-01` — a complete RPG quest with three-faction pressure, branching outcomes, and specific flag names throughout. Use it to understand what "full spec depth" looks like before building your own.

---

## Operator runbook

Release sequence, fourth-vertical checklist, publish rerun, and RPG store recovery live in [`docs/operator-playbook.md`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/operator-playbook.md).

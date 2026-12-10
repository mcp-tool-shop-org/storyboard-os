---
title: Handoff JSON contract
description: Portable Markdown + schema-validated JSON. formatVersion discriminators, C4 fields, engine-native adapters.
sidebar:
  order: 8
---

Feature Pass C4 locks **Markdown + schema-validated JSON** as the portable handoff. Godot `.tres`, Unreal `.uasset`, and world-forge packs are **compile adapters** — never the authoring source of truth.

This page is the on-disk contract. TypeScript call signatures live on [Reference](./reference/). Published schemas are copies of the Wave 1 domain files (not a second schema).

## Published schemas

| Artifact | `formatVersion` | Schema file | `$id` |
|---|---|---|---|
| RPG `QuestHandoff` | `1` (const) | [`docs/schemas/quest-handoff.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/quest-handoff.json) | `https://storyboard-os.dev/schemas/rpg/quest-handoff.json` |
| RPG `ProjectHandoff` | `1` (const) | [`docs/schemas/project-handoff.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/project-handoff.json) | `https://storyboard-os.dev/schemas/rpg/project-handoff.json` |
| Marketing `CampaignHandoff` | `1` (const) | [`docs/schemas/campaign-handoff.schema.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/campaign-handoff.schema.json) | package schema URI under `packages/marketing-storyboard-domain/schema/` |
| Cinematic `ProductionBrief` | `3` (const in the published file) | [`docs/schemas/production-brief.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/production-brief.json) | `https://github.com/mcp-tool-shop-org/storyboard-os/schemas/cinematic/production-brief.json` |

Pages also serves the same bytes from `/storyboard-os/schemas/` (copied into `site/public/schemas/`). Domain packages remain the authoring originals; if they disagree, the package file wins and this copy must be refreshed.

## `formatVersion` discriminators

`formatVersion` is the **handoff artifact** discriminator. It is independent of board `schemaVersion` / `BOARD_SCHEMA_VERSION` (those version the authored board or playlist, not the export).

| Value | Artifact | Importer rule |
|---|---|---|
| `1` | RPG quest + project handoff; marketing campaign handoff | Reject any other integer. RPG/marketing schemas pin `const: 1`. |
| `2` | Prior cinematic `ProductionBrief` | Connections array + optional `missingReasons` on shots. `camera` is `string \| null` (angle + movement joined). Reject v1 cinematic payloads. |
| `3` | Current cinematic `ProductionBrief` | Structured camera on `ProductionBriefShot`: `camera` is an object (shot size, optional lens/FOV, move) plus a free-text author note. **Switch on `formatVersion`**. Treat unknown versions as reject, not coerce. |

Always read `formatVersion` (and `$schema` when present) before walking beats. Do not infer the vertical from filename alone.

## C4 field set

Every portable beat/shot carries implementation depth. C4 names the shared spine; verticals add extras. Arrays are present even when empty.

| C4 field | RPG quest/project beat | Marketing campaign beat | Cinematic shot |
|---|---|---|---|
| `entryConditions` | required string[] | — (use `customerStateBefore`) | — (use `continuity`) |
| `stateChanges` | required string[] | — (use `customerStateAfter`) | — |
| `requiredAssets` | required string[] | required string[] | required string[] (`requiredAssets`) |
| `testCriteria` | required string[] | required string[] | required string[] |
| `implementationChecklist` | required string[] | required string[] | required string[] (`checklist` on the brief) |

Per-vertical extras (not optional for a complete beat, but not the C4 spine):

- **RPG:** `exitConditions`, characters/factions, outcomes, annotations, branches; project handoff adds `checklistProgress` / `testProgress`.
- **Marketing:** `proofPoints`, `approvalRequirements`, `launchDependencies`, `metrics`, plus campaign-level `launch` (critical path, gates, open loops).
- **Cinematic:** `camera`, `framing`, `duration`, `dialogue`, `actionNotes`, `continuity`, `vfx`, `audio`, `editNotes`, sequence-level `connections` + `readySummary`.

## Markdown vs JSON

| | Markdown | JSON |
|---|---|---|
| Audience | Developers, producers, tickets, wikis | Engines, importers, schema validators |
| Guarantee | Readable document; humanized labels (`SPEC`, shot types) | Machine-checkable shape; raw enums; `formatVersion` |
| Authority | Twin of the JSON, not a second source | **The** portable contract. Validate against the published schema. |
| What it is not | Not a schema. Not `.tres`. | Not the Konva graph. Not an engine resource. |

Across all three verticals, `/projects/handoff` regenerates live Markdown with `[x]` / `[ ]` progress overlays directly from each vertical's isolated IndexedDB store (`rpg-sb`, `marketing-sb`, `cinematic-sb`), while static SSG demo/template routes export build-time briefs with no progress overlay.

### Project Packs vs. Handoffs (C4 boundary)

Lossless **Project Packs** (`.storyboard.json`, `kind: "storyboard-project-pack"`, `schemaVersion: 1`) are the browser-to-browser authoring backup format handled by `@storyboard-os/storage`. They are strictly separate from one-way downstream **Handoff JSON** (`formatVersion: 1 | 3`): uploading a handoff JSON to **Import Pack** is rejected with `HANDOFF_NOT_PROJECT_PACK` rather than silently coerced.

## Engine-native is an adapter (Post-C4)

Godot `.tres`, Unreal Sequencer Import Manifest JSON, and Marketing task CSV/JSON bundles **compile strictly after** the C4 JSON schema gate (`gateRpgHandoff`, `gateCampaignHandoff`, `gateProductionBrief`). Every compile gate rejects `.storyboard.json` Project Packs and raw Storyboard graphs with `COMPILE_WRONG_ARTIFACT_KIND`, rejects wrong `formatVersion` discriminators (including legacy `formatVersion: 1 | 2` Cinematic briefs), and returns a structured `CompileResult<T>` with an explicit `CompileFidelityReport`.

| Vertical | Post-C4 Compile Gate | Downstream Adapter(s) |
|---|---|---|
| RPG (`formatVersion: 1`) | `gateRpgHandoff(raw, opts?)` | `compileRpgToGodotTres(raw, opts?)` (Godot 4 `format=3` `.tres`) |
| Marketing (`formatVersion: 1`) | `gateCampaignHandoff(raw, opts?)` | `compileCampaignToTasksJson(raw, opts?)`, `compileCampaignToCsv(raw, opts?)` (RFC 4180 + OWASP formula-neutralized CSV) |
| Cinematic (`formatVersion: 3`) | `gateProductionBrief(raw, opts?)` | `compileToUnrealSequencerJson(raw, opts?)` (integer-tick UE5 Sequencer Import Manifest JSON) |

Downstream artifacts are never the file the designer authors, never round-tripped back onto the board, and never stored in browser IndexedDB.

## Generators

| Vertical | JSON | Markdown |
|---|---|---|
| RPG template board | `generateHandoff(storyboard)` | `generateMarkdown(handoff)` |
| RPG project | `generateProjectHandoff(project)` | `generateProjectMarkdown(handoff)` |
| Marketing (SSG / live project) | `generateCampaignHandoff(board)` / `serializeProjectCampaignHandoffJson(project)` | `generateCampaignMarkdown(handoff)` / `generateProjectCampaignMarkdown(project)` |
| Cinematic (SSG / live sequence) | `generateProductionBrief(storyboard)` | `generateProductionMarkdown(brief)` / `generateCinematicProjectSequenceMarkdown(project, seqId)` |

First-run download URLs: [Getting Started](./getting-started/). Authoring loops: [RPG](./usage/), [Marketing](./marketing-storyboard/), [Cinematic](./cinematic-storyboard/).

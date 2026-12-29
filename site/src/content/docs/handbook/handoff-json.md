---
title: Handoff JSON contract
description: Portable Markdown + schema-validated JSON. formatVersion discriminators, C4 fields, C3 contrastive patches, and Post-C4 compile adapters.
sidebar:
  order: 10
---

Feature Pass C4 locks **Markdown + schema-validated JSON** as the portable handoff. Godot `.tres`, World Forge `v1.1.0` (`WorldForgePack`), Unreal Sequencer JSON, OpenTimelineIO (`.otio`), Marketing task CSV/JSON, Fountain 1.1 (`.fountain`), and Final Draft v5 (`.fdx`) are **Post-C4 compile adapters** — never the authoring source of truth.

This page is the on-disk contract. TypeScript call signatures live on [Reference](../reference/). Published schemas are verified byte-identical against package originals by `pnpm run check:docs-commands` (7 triplets).

## Published schemas

| Artifact | Discriminator | Schema file | `$id` |
|---|---|---|---|
| Core `Storyboard` | `schemaVersion: 1` | [`docs/schemas/storyboard.schema.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/storyboard.schema.json) | `https://storyboard-os.dev/schemas/core/storyboard.schema.json` |
| Core `StoryboardPatchProposal` (C3) | `kind: "storyboard-patch-proposal"`, `schemaVersion: 1` | [`docs/schemas/storyboard-patch.schema.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/storyboard-patch.schema.json) | `https://storyboard-os.dev/schemas/core/storyboard-patch.schema.json` |
| RPG `QuestHandoff` | `formatVersion: 1` | [`docs/schemas/quest-handoff.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/quest-handoff.json) | `https://storyboard-os.dev/schemas/rpg/quest-handoff.json` |
| RPG `ProjectHandoff` | `formatVersion: 1` | [`docs/schemas/project-handoff.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/project-handoff.json) | `https://storyboard-os.dev/schemas/rpg/project-handoff.json` |
| Marketing `CampaignHandoff` | `formatVersion: 1` | [`docs/schemas/campaign-handoff.schema.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/campaign-handoff.schema.json) | package schema URI under `packages/marketing-storyboard-domain/schema/` |
| Cinematic `ProductionBrief` | `formatVersion: 3` | [`docs/schemas/production-brief.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/production-brief.json) | `https://github.com/mcp-tool-shop-org/storyboard-os/schemas/cinematic/production-brief.json` |
| Screenplay `ScreenplayHandoff` | `formatVersion: 1` | [`docs/schemas/screenplay-handoff.json`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/schemas/screenplay-handoff.json) | `https://storyboard-os.dev/schemas/screenplay/screenplay-handoff.json` |

Pages also serves the same bytes from `/storyboard-os/schemas/` (copied into `site/public/schemas/`), and `@storyboard-os/mcp` exposes them read-only at `storyboard://schemas/{artifact}`. Domain packages remain the authoring originals.

## `formatVersion` discriminators

`formatVersion` is the **handoff artifact** discriminator. It is independent of board `schemaVersion` / `BOARD_SCHEMA_VERSION` (those version the authored board or Project Pack, not the export).

| Value | Artifact | Importer rule |
|---|---|---|
| `1` | RPG quest + project handoff; marketing campaign handoff; screenplay handoff | Reject any other integer. RPG, marketing, and screenplay schemas pin `const: 1`. |
| `2` | Prior cinematic `ProductionBrief` | Connections array + optional `missingReasons` on shots. `camera` is `string \| null`. Reject v1 cinematic payloads. |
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

Across all four verticals, `/projects/handoff` regenerates live Markdown with `[x]` / `[ ]` progress overlays directly from each vertical's isolated IndexedDB store (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`), while static SSG demo/template routes export build-time briefs with no progress overlay.

### Project Packs vs. Handoffs vs. Patch Proposals (C3 & C4 boundaries)

Lossless **Project Packs** (`.storyboard.json`, `kind: "storyboard-project-pack"`, `schemaVersion: 1`) are the browser-to-browser and browser-to-sidecar authoring format handled by `@storyboard-os/storage`. They are strictly separate from one-way downstream **Handoff JSON** (`formatVersion: 1 | 3`) and **Contrastive Patch Proposals** (`.storyboard-patch.json`, `kind: "storyboard-patch-proposal"`): uploading a handoff JSON to **Import Pack** is rejected with `HANDOFF_NOT_PROJECT_PACK`, and uploading a patch proposal is rejected with `PATCH_PROPOSAL_REQUIRES_REVIEW` (directing authors to open **Review Patch** on the project board).

## Engine-native is an adapter (Post-C4)

Godot `.tres`, World Forge `v1.1.0` (`WorldForgePack`), Unreal Sequencer Import Manifest JSON, OpenTimelineIO (`.otio`) JSON, Marketing task CSV/JSON, Fountain 1.1 (`.fountain`), and Final Draft XML v5 (`.fdx`) **compile strictly after** the C4 JSON schema gate (`gateRpgHandoff`, `gateCampaignHandoff`, `gateProductionBrief`, `gateScreenplayHandoff`). Every compile gate rejects `.storyboard.json` Project Packs, `.storyboard-patch.json` proposals, and raw Storyboard graphs with `COMPILE_WRONG_ARTIFACT_KIND`, rejects wrong `formatVersion` discriminators, and returns a structured `CompileResult<T>` with an explicit `CompileFidelityReport`.

| Vertical | Post-C4 Compile Gate | Downstream Adapter(s) |
|---|---|---|
| RPG (`formatVersion: 1`) | `gateRpgHandoff(raw, opts?)` | `compileRpgToGodotTres(raw, opts?)` (Godot 4 `format=3` `.tres`), `compileHandoffToWorldForgePack(handoff, opts?)` (`WorldForgePack v1.1.0` spatial zones, triggers, encounters, gates, `playerStart`, and frame traceability) |
| Marketing (`formatVersion: 1`) | `gateCampaignHandoff(raw, opts?)` | `compileCampaignToTasksJson(raw, opts?)`, `compileCampaignToCsv(raw, opts?)` (RFC 4180 + OWASP formula-neutralized CSV) |
| Cinematic (`formatVersion: 3`) | `gateProductionBrief(raw, opts?)` | `compileToUnrealSequencerJson(raw, opts?)` (integer-tick UE5 Sequencer Import Manifest JSON), `compileToOpenTimelineIoJson(raw, opts?)` (OpenTimelineIO `Timeline.1` `.otio` JSON with `RationalTime.1` frame timing) |
| Screenplay (`formatVersion: 1`) | `gateScreenplayHandoff(raw, opts?)` | `compileScreenplayToFountain(raw, opts?)` (Fountain 1.1 `.fountain`), `compileScreenplayToFdx(raw, opts?)` (Final Draft XML `Version="5"` `.fdx`) |

Downstream artifacts are never the file the designer authors, never round-tripped back onto the board, and never stored in browser IndexedDB.

## Generators

| Vertical | JSON | Markdown |
|---|---|---|
| RPG template board | `generateHandoff(storyboard)` | `generateMarkdown(handoff)` |
| RPG project | `generateProjectHandoff(project)` | `generateProjectMarkdown(handoff)` |
| Marketing (SSG / live project) | `generateCampaignHandoff(board)` / `serializeProjectCampaignHandoffJson(project)` | `generateCampaignMarkdown(handoff)` / `generateProjectCampaignMarkdown(project)` |
| Cinematic (SSG / live sequence) | `generateProductionBrief(storyboard)` | `generateProductionMarkdown(brief)` / `generateCinematicProjectSequenceMarkdown(project, seqId)` |
| Screenplay (SSG / live project) | `generateScreenplayHandoff(board)` / `serializeProjectScreenplayHandoffJson(project)` | `generateScreenplayMarkdown(handoff)` / `generateProjectScreenplayMarkdown(project)` |

First-run download URLs: [Getting Started](../getting-started/). Authoring loops: [RPG](../usage/), [Marketing](../marketing-storyboard/), [Cinematic](../cinematic-storyboard/), [Screenplay](../screenplay-storyboard/), [Sidecar CLI & MCP](../sidecar-and-mcp/).

---
title: Architecture
description: Package map for three verticals, C2 card vs inspector, density cap, and no-AI-auto-wire.
sidebar:
  order: 6
---

## Principle

Each package owns one concern and does not import from packages above it.

The split between **domain-neutral infrastructure** and **domain-specific authoring contract** is intentional and load-bearing. The platform can grow without each new vertical inheriting another domain's vocabulary. Each vertical can evolve without being trapped inside generic library code.

Three verticals have proven this architecture: RPG, marketing, and cinematic all shipped without modifying canvas, core, or routing. Core Hardening 1A then extracted generic connection types — domains now own their connection vocabularies without casts.

## Package map

```
apps/rpg-storyboard
  ├── @storyboard-os/rpg-domain
  │     └── @storyboard-os/core
  ├── @storyboard-os/app-shell (private Tier-1.5)
  ├── @storyboard-os/canvas
  ├── @storyboard-os/routing
  └── @storyboard-os/storage

apps/marketing-storyboard
  ├── @storyboard-os/marketing-domain
  │     └── @storyboard-os/core
  ├── @storyboard-os/app-shell (private Tier-1.5)
  ├── @storyboard-os/canvas
  ├── @storyboard-os/routing
  └── @storyboard-os/storage

apps/cinematic-storyboard
  ├── @storyboard-os/cinematic-domain
  │     └── @storyboard-os/core
  ├── @storyboard-os/app-shell (private Tier-1.5)
  ├── @storyboard-os/canvas
  ├── @storyboard-os/routing
  └── @storyboard-os/storage
```

## Dependency rules

| Package | May import from |
|---|---|
| `@storyboard-os/core` | Nothing |
| `@storyboard-os/canvas` | `react`, `react-konva`, `konva` |
| `@storyboard-os/routing` | Nothing |
| `@storyboard-os/storage` | Nothing |
| `@storyboard-os/rpg-domain` | `@storyboard-os/core` only |
| `@storyboard-os/marketing-domain` | `@storyboard-os/core` only |
| `@storyboard-os/cinematic-domain` | `@storyboard-os/core` only |
| `@storyboard-os/app-shell` *(private)* | `core`, `canvas`, `routing`, `storage`, `react`, `react-dom` |
| `apps/rpg-storyboard` | `rpg-domain`, `app-shell`, `canvas`, `routing`, `storage` |
| `apps/marketing-storyboard` | `marketing-domain`, `app-shell`, `canvas`, `routing`, `storage` |
| `apps/cinematic-storyboard` | `cinematic-domain`, `app-shell`, `canvas`, `routing`, `storage` |

The three domain packages do not import from each other. Cross-package imports in the wrong direction break the isolation and must not be added.

---

## Card vs inspector

Feature Pass C2 is product law, not a canvas-package suggestion. The Konva **card** is a glance surface. The **inspector** (and Edit Beat / beat pages) is the spec.

**On the card:** type badge, title, **one implementable line**, readiness (SPEC / PARTIAL / DRAFT / BLOCKED, plus vertical chips such as STATE, GATE, CAM, VFX). That is the entire on-card contract.

**In the inspector:** the rest — entry conditions, state changes, required assets, test criteria, checklists, designer notes, camera language, VFX lists, approval requirements, metrics, continuity, duration. Full field lists stay on [Reference](./reference/) and the per-vertical authoring pages. Do not put wiki prose on Konva cards.

`CanvasFrame` has no `content` field. Wrappers must not spread `content.*` onto the canvas; pass those fields to the app inspector.

### Density

Visible-frame count is a soft cap, measured in `@storyboard-os/core` (`DENSITY_SOFT_CAP` / `DENSITY_HARD_CAP`) and shown as a chrome chip on the canvas:

| Level | Visible frames | Meaning |
|---|---|---|
| `ok` | under 50 | Board is still path-findable |
| `warn` | ≥ 50 | Soft cap — nest/collapse of consequence fans is the intended response |
| `over` | ≥ 100 | Hard cap — the board is a hairball |

Caps are **node counts** (frames), not edges. The density chip is chrome-only — it does not hide edges. **Nest is shipped:** optional `parentFrameId` plus board-level `collapsedIds`. Default is show-all (no auto-collapse). Expand is opt-in. Do not treat “put more prose on the card” as the density fix.

---

## No AI auto-wire

Phase 0 already excludes AI-generated art or content. Feature Pass C3 extends that exclusion to **graph edits**.

- Do **not** auto-wire frames or connections. A later assist must not silently insert beats or edges.
- Any AI suggestion is **opt-in** and **contrastive** (show alternatives; do not apply a single rewrite as a fait accompli).
- The **author commits**. Suggestions that land on the board without an explicit accept are out of charter.

This page does not design an AI feature. It documents the constraint so Feature Pass cannot skip it. See also [product-brief exclusions](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/product-brief.md#phase-0-non-goals).

---

## `@storyboard-os/core`

Generic storyboard primitives. No domain vocabulary.

```ts
StoryboardFrame<TFrameType, TContent, TAnnotationType>
StoryboardConnection<TConnectionType>   // generic — domains own their connection vocabulary
Storyboard<TFrame, TConnection>         // generic over both frame and connection
StoryboardProject<TStoryboard>
StoryboardTemplateDefinition<TId, TStoryboard>
AnyStoryboardConnection                 // convenience alias: StoryboardConnection<string>
validateStoryboard()                    // structural rules only — accepts any connection type
```

Does not know: RPG, quest, scene, choice, encounter, consequence, stateChanges, requiredAssets, factions, or any domain concept.

**Connection vocabulary pattern:** Each domain defines its own connection type union:

```ts
// RPG uses core defaults: sequence | choice | consequence | optional | fallback
// Cinematic defines its own:
type CinematicConnectionType = 'sequence' | 'match_cut' | 'cutaway' | 'reaction' | ...;
type StoryboardConnection = CoreConnection<CinematicConnectionType>;
```

**Extension pattern:** Domain packages import and specialize the core generics:

```ts
// @storyboard-os/rpg-domain/schema.ts
export type StoryboardFrame = CoreFrame<
  StoryboardFrameType,
  FrameContent,
  FrameAnnotationType
>;
```

---

## `@storyboard-os/rpg-domain`

The RPG game-authoring contract. Everything an RPG designer needs, nothing a screenplay designer would.

Does not import from any app, `@storyboard-os/canvas`, or `@storyboard-os/routing`. Imports from `@storyboard-os/core` only.

**Key exports:** frame types, content schema, templates, validation, canvas signals, readiness model, handoff generation, project domain helpers. See the [Reference](./reference/) page for the full API.

### Project domain helpers — design rules

All `update*` and `set*` helpers are **pure and immutable**: they accept a project, return a new project, and bump `updatedAt`. They never mutate input.

**Progress / spec separation** is enforced by type: `implementationChecklist` and `testCriteria` are spec strings — their content is never modified by progress functions. Completion state lives in `project.progress.frames[frameId]` as `Record<string, boolean>` keyed by string index.

---

## `@storyboard-os/marketing-domain`

The marketing campaign-implementation contract. Answers: **Can this campaign ship, and what blocks it?**

Does not import from any app, `@storyboard-os/canvas`, `@storyboard-os/routing`, or `@storyboard-os/rpg-domain`. Imports from `@storyboard-os/core` only.

**Frame types:** audience, message, touchpoint, asset, approval, launch_event, conversion, follow_up, measurement

**Key exports:**
- Frame signals: `getMarketingFrameBadges()`, `getMarketingFrameSignal()`
- Beat status: `getCampaignBeatStatus()`, `getCampaignReadiness()`
- Launch readiness: `getCampaignLaunchReadiness()`, `getCampaignCriticalPath()`
- Approval gates: `getApprovalGateSignals()`
- Measurement loops: `getMeasurementLoopSignals()`
- Templates: product_launch, campaign_funnel, content_to_conversion — `createCampaignFromTemplate()`; SSG ids `template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` plus demo `campaign-01`
- Handoff: `generateCampaignHandoff(board)` → `CampaignHandoff`, then `generateCampaignMarkdown(handoff)`

### What the marketing domain is NOT

| Excluded | Why |
|---|---|
| Due dates | Execution scheduling belongs in PM tools |
| Owner assignment | People management is not frame semantics |
| Workflow stages | Status derives from spec completeness, not role-based gates |
| Content calendar | Calendar is presentation, not domain logic |

---

## `@storyboard-os/cinematic-domain`

The cinematic production storyboard contract. Answers: **What makes this sequence hard to shoot, animate, edit, or hand off?**

Does not import from any app, `@storyboard-os/canvas`, `@storyboard-os/routing`, or any other domain package. Imports from `@storyboard-os/core` only.

**Frame types:** sequence, shot, camera_move, action, dialogue, transition, vfx, audio, edit_beat

**Connection types (domain-owned):** sequence, match_cut, cutaway, reaction, transition, continuity, parallel_action, fallback

**Key exports:**
- Frame signals: `getCinematicFrameBadges()`, `getCinematicFrameSignal()`
- Beat status: `getCinematicBeatStatus()`
- Production signals: `getSequenceProductionSignals()` — continuity risk, VFX/audio burden, camera complexity, production health
- Templates: trailer_flow, cutscene_sequence, explainer_video
- Validation: `validateCinematicStoryboard()`
- Handoff: `generateProductionBrief()`, `generateProductionMarkdown()`, `generateCinematicProjectSequenceMarkdown()`
- Multi-sequence projects: `createCinematicProject()`, `addSequenceToCinematicProject()`, `reorderCinematicReel()`, `updateCinematicProjectShot()`

Sequences remain the authored unit. Under `/projects`, `CinematicStoryboardProject` holds independent `storyboards: Storyboard[]` plus an ordered custom reel (`reelSequenceIds: string[]`) persisted in IndexedDB `cinematic-sb` via `@storyboard-os/storage`, while `/sequences/*` and `/reels/demo-launch-reel` remain zero-storage static SSG routes. See [Cinematic playlist](./cinematic-playlist/).

### What the cinematic domain is NOT

| Excluded | Why |
|---|---|
| Scheduling / shot days | Production management belongs in PM tools |
| Cast / crew assignment | People are not frame semantics |
| Budget tracking | Finance is infrastructure, not domain logic |
| Final render pipeline | Render is execution, not authoring |

---

## `@storyboard-os/canvas`

Konva rendering. Frames, connections, selection, drag, type badges, connection labels. All visual config and viewport control comes from the app via props and a ref handle.

Does not import from `@storyboard-os/core`, `@storyboard-os/rpg-domain`, `@storyboard-os/marketing-domain`, `@storyboard-os/cinematic-domain`, or any app. It renders whatever config the app passes.

**Config injection:** The app provides `StoryboardCanvasConfig` with per-type styles:

```ts
const RPG_CANVAS_CONFIG: StoryboardCanvasConfig = {
  frameTypeStyles: {
    hook:   { bg: '#1a1500', accent: '#EAB308', label: 'HOOK' },
    choice: { bg: '#14092e', accent: '#8B5CF6', label: 'CHOICE' },
    // ...
  },
  connectionTypeStyles: {
    sequence:    { stroke: '#475569', strokeWidth: 1.5 },
    choice:      { stroke: '#8B5CF6', dash: [8, 4], strokeWidth: 2.5 },
  },
};
```

A second vertical passes its own config. The canvas renders it without knowing what the types mean. Config injection styles the type bar and connection strokes — it is not a license to dump spec fields onto the card. See [Card vs inspector](#card-vs-inspector).

**Viewport control:** The app holds an imperative `ViewportHandle` ref:

```ts
interface ViewportHandle {
  fitToFrames(): void;
  resetView(): void;
  zoomIn(): void;
  zoomOut(): void;
  centerOnFrame(frame: CanvasFrame): void;
  getScale(): number;
}
```

The canvas owns its own viewport state internally. The app drives it via this handle — not by passing zoom/pan props.

---

## `@storyboard-os/routing`

URL construction helpers. Zero dependencies.

```ts
const routes = createStoryboardRoutes({ storyboardBasePath: '/storyboards' });
routes.boardRoute('quest-01')           // → '/storyboards/quest-01'
routes.frameRoute('quest-01', 'hook-1') // → '/storyboards/quest-01/frames/hook-1'
routes.projectRoute('tollhouse-ledger') // → '/projects/tollhouse-ledger'
```

Apps pass their own base path. A second app with a different URL structure gets a different config.

---

## `@storyboard-os/storage`

Domain-agnostic local-first persistence and portability layer. Zero runtime dependencies.

- **`createProjectStore<TProject>(options)`** — isolated per-vertical IndexedDB store (`rpg-sb`, `marketing-sb`, `cinematic-sb`) with a synchronous in-memory cache + serialized FIFO async write queue, automatic `localStorage` fallback when IndexedDB is unavailable, one-time non-destructive `localStorage` migration, `NEWER_SCHEMA` soft-sanitize, corrupt-record quarantine, and `STORE_CORRUPT` write refusal.
- **`exportProjectPack()` / `parseProjectPack()`** — lossless `.storyboard.json` (`kind: "storyboard-project-pack"`, `schemaVersion: 1`) export/import seawall that rejects downstream `formatVersion` handoff files (`HANDOFF_NOT_PROJECT_PACK`) and cross-vertical packs (`domain` mismatch).

---

## `apps/rpg-storyboard` (and vertical project shells)

Each vertical app shell (`apps/rpg-storyboard`, `apps/marketing-storyboard`, `apps/cinematic-storyboard`) wires its own domain package, canvas config, inspector/editor, and isolated `@storyboard-os/storage` database without importing from any sibling vertical.

Key RPG components (mirrored by marketing and cinematic project shells):

- **`StoryboardCanvas.tsx`** — app adapter: wires RPG config, readiness, canvasRef, keyboard shortcuts, edit mode, progress, handoffHref
- **`ProjectBoard.tsx`** — hydrates project from IndexedDB (`rpg-sb`) by `?id=`; handles position, content, and progress updates via `persistAndNotify`
- **`BeatEditPanel`** — inline edit form for all spec fields; array fields as one-per-line textareas
- **`FrameInspector`** — reads RPG content fields, shows readiness status and missing spec reasons
- **`ProjectHandoffPage`** — client-only page; reads `?id=`, generates `ProjectHandoff`, renders and enables download

### Project storage boundary

Each app isolates browser persistence behind a single module (`projectStorage.ts`) backed by `@storyboard-os/storage`:

```ts
hydrateProjects()      // async IndexedDB hydration (with one-time localStorage migration)
saveProject(project)   // synchronous cache update + serialized IndexedDB write queue
getProject(id)         // read from hydrated store
listProjects()         // list all validated projects
deleteProject(id)      // remove from cache + IndexedDB
importProjectPack(raw) // validate schema + domain + C4 boundary before persisting
```

Domain migration and structural validation run inside the storage adapter on every load and import. Components never touch `indexedDB` or `localStorage` directly.

### `persistAndNotify` pattern

`ProjectBoard` maintains a `projectRef` alongside `project` state to avoid stale closures. All write callbacks go through one shared path:

```ts
const persistAndNotify = (updated: RpgStoryboardProject) => {
  projectRef.current = updated;         // keep ref current for next callback
  setProject(updated);                  // trigger re-render
  setSaveStatus('saving');              // optimistic status while async IDB write commits
  void saveProjectAsync(updated).then((res) => {
    setSaveStatus(res.ok ? 'saved' : 'error');
  });
};
```

---

## Adding a fourth vertical

Three verticals ship today. A fourth (e.g. `apps/screenplay-storyboard`) would:

1. Create `packages/screenplay-domain` — its own frame types, content fields, connection vocabulary, and templates built on `@storyboard-os/core` generics
2. Define its own connection type: `type ScreenplayConnectionType = 'sequence' | 'flashback' | 'montage' | ...`
3. Create an app that passes its own `StoryboardCanvasConfig` to `@storyboard-os/canvas`
4. Write its own frame inspector reading its domain content fields
5. Call `createStoryboardRoutes({ storyboardBasePath: '/scenes' })` from `@storyboard-os/routing`

It would not touch `@storyboard-os/rpg-domain`, `@storyboard-os/marketing-domain`, or `@storyboard-os/cinematic-domain`. The canvas viewport, connection selection, badge rendering, and frame drag all work without modification.

Three verticals have proven this pattern: zero infrastructure changes required for any new vertical.

Full operator checklist (workspace scripts, publish.yml, docs touchpoints, store recovery): [`docs/operator-playbook.md`](https://github.com/mcp-tool-shop-org/storyboard-os/blob/main/docs/operator-playbook.md).

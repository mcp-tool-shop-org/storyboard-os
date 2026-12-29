---
title: Reference
description: Frame types, connection types, readiness models, and full package API across all four verticals.
sidebar:
  order: 9
---

## Frame types

Seven types. Each names a specific function in a playable RPG quest or scene.

| Type | Function | Canvas color |
|---|---|---|
| `hook` | Entry point or open thread — quest opener or future-thread seed | Yellow `#EAB308` |
| `scene` | Narrative or location beat — the "where and what" | Blue `#3B82F6` |
| `choice` | Player decision point — branches the board, sets state flags | Purple `#8B5CF6` |
| `encounter` | Combat, puzzle, social conflict, or high-stakes obstacle — **quest-logic**, not a motion clip | Red `#EF4444` |
| `reveal` | Information, twist, clue, or game-state unlock delivered | Orange `#F97316` |
| `npc_beat` | Character interaction with dialogue branch logic | Green `#22C55E` |
| `consequence` | World-state outcome — what changes after a choice or event | Gray `#6B7280` |

**Encounter grain (Feature Pass C1):** `encounter` stays quest-logic — a high-stakes obstacle on the quest graph (combat, puzzle, or social conflict). It is **not** a first-class motion frame. Do **not** add a 4-beat combat frame type (anticipation / hit / follow-through / recovery) to the canvas vocabulary. `combatSpec` is an optional **later attachment** on an encounter if/when it ships (those four beats plus Resource-shaped fields live on the attachment, not as new frame types). This pass does not spec those attachment fields beyond that grain lock.

Godot `.tres` (and any other engine-native resource) is a **compile adapter** after the portable handoff JSON — never the authoring source of truth. See [Handoff JSON contract](../handoff-json/).

**Domain rules (enforced by `validateRpgStoryboard`):**
- `choice` and `consequence` frames must carry at least one `stateChanges` entry
- `reveal` frames must carry at least one `entryCondition` or `stateChange`
- No frame content may contain tabletop-drift terms

---

## Connection types

### RPG connections (core defaults)

These five types are the core default connection vocabulary, which the RPG domain consumes directly. Other verticals (marketing, cinematic, future fourth) override this set with their own connection grammar — they do not extend it; they replace it.

| Type | Meaning | Canvas style |
|---|---|---|
| `sequence` | Linear progression — beat A leads to beat B | Solid gray, 1.5px |
| `choice` | Player-driven branch — one of N paths opens | Dashed purple, 2.5px |
| `consequence` | Outcome arc — state change drives the next beat | Solid red, 2.5px |
| `optional` | Conditional or skippable path | Dashed dark, 1.5px |
| `fallback` | Alternate route if primary path is blocked | Dashed orange, 2px |

### Marketing connections

| Type | Meaning |
|---|---|
| `sequence` | Linear progression |
| `choice` | Audience segment path |
| `dependency` | Upstream deliverable required before this frame |
| `approval` | Gate requiring sign-off |
| `consequence` | Outcome arc |
| `optional` | Conditional path |

### Cinematic connections

| Type | Meaning |
|---|---|
| `sequence` | Linear shot progression |
| `match_cut` | Visual continuity cut between shots |
| `cutaway` | Insert shot away from main action |
| `reaction` | Response shot tied to previous action |
| `transition` | Explicit transition effect between shots |
| `continuity` | Continuity dependency between shots |
| `parallel_action` | Cross-cutting / simultaneous action |
| `fallback` | Alternate coverage if primary fails |

### Screenplay connections

| Type | Meaning |
|---|---|
| `sequence` | Standard dramatic progression |
| `setup_payoff` | Planted visual, prop, or line paying off later |
| `flashback` | Non-linear cut back in story time |
| `parallel` | Intercut or simultaneous dramatic thread |
| `montage` | Rhythmic bridge inside a montage sequence |
| `callback` | Thematic or dialogue echo |
| `act_turn` | Structural hinge locking one act into the next |

Domains own their connection vocabulary via `StoryboardConnection<TConnectionType>`. Core validates structural integrity (broken refs, duplicates) regardless of vocabulary.

---

## Implementation readiness

`getBeatStatus(frame)` in `@storyboard-os/rpg-domain` is the authoritative source of readiness. The app renders the result; the domain decides it.

| Level | Meaning |
|---|---|
| `ready` | At least 3 of the 4 spec fields completed (designerNotes, requiredAssets, testCriteria, implementationChecklist) — spec score ≥ 3 out of 4. No domain violations. |
| `partial` | Some spec present but incomplete — 1 or 2 of the 4 spec fields completed (spec score 1–2). |
| `draft` | Spec score is 0 **and** no domain blocker. Empty shells of non-domain-required types only (`hook`, `scene`, `encounter`, `npc_beat`). |
| `blocked` | Any `BLOCKING_REASONS` hit (missing type-required fields), **regardless of spec score** — an empty `choice`/`consequence`/`reveal` is `blocked`, not `draft`. |

### Missing spec reasons

```ts
type MissingSpecReason =
  | 'no_state_changes'            // blocking: choice/consequence/reveal domain rule
  | 'no_entry_or_state_change'    // blocking: reveal domain rule
  | 'no_designer_notes'           // spec gap
  | 'no_required_assets'          // spec gap
  | 'no_test_criteria'            // spec gap
  | 'no_implementation_checklist' // spec gap
  | 'no_stakes'                   // advisory
  | 'no_possible_outcomes';       // advisory
```

`BLOCKING_REASONS` (exported from `@storyboard-os/rpg-domain`) is the runtime set of blocking reasons. The app uses it to distinguish blockers (red ⚠) from spec gaps (gray –) in the inspector.

---

## `@storyboard-os/rpg-domain` API

### Canvas signals

```ts
getFrameSignal(frame)
// → { stateChangeSummary, branchConditionSummary, readiness, specCoverage }

getFrameBadges(frame)
// → FrameBadgeDescriptor[]  (STATE badge + SPEC/PARTIAL/DRAFT/BLOCKED readiness badge)

getChoiceBranchCount(frame, connections)
// → number
```

### Readiness

```ts
getBeatStatus(frame)
// → BeatStatusLevel: 'ready' | 'partial' | 'draft' | 'blocked'

getStoryboardReadiness(storyboard)
// → StoryboardReadinessSummary: { total, ready, partial, draft, blocked, byFrame }

BLOCKING_REASONS
// → ReadonlySet<MissingSpecReason>
```

### Templates

```ts
STORYBOARD_TEMPLATES
// → StoryboardTemplateDefinition[] — all three production templates

getStoryboardTemplate(id: StoryboardTemplateId)
// → StoryboardTemplateDefinition

createStoryboardFromTemplate(templateId)
// → Storyboard with all frames fully specified
```

### Project domain helpers

All functions are **pure and immutable** — they return a new project and never mutate input.

```ts
createProject(input: CreateProjectInput)
// → RpgStoryboardProject

updateFramePosition(project, frameId, position)
// → RpgStoryboardProject

updateFrameBasics(project, frameId, patch: FrameBasicsPatch)
// → RpgStoryboardProject  (title, summary only — never spec fields)

updateFrameContent(project, frameId, content: Partial<FrameContent>)
// → RpgStoryboardProject

setChecklistItemComplete(project, frameId, itemIndex, complete)
// → RpgStoryboardProject  (writes to progress, never to spec)

setTestCriterionComplete(project, frameId, itemIndex, complete)
// → RpgStoryboardProject  (writes to progress, never to spec)

getFrameProgress(project, frameId)
// → FrameProgress  (safe: returns empty record if no data yet)

getProjectProgress(project)
// → ProjectProgressSummary: { totalChecklist, doneChecklist, totalTests, doneTests }
```

### Handoff generation

**Template boards (quest handoff):**

```ts
generateHandoff(storyboard)
// → QuestHandoff: readiness summary + beats in topological order

generateMarkdown(handoff)
// → Markdown string for developer handoff document
```

**Project boards (project handoff):**

```ts
generateProjectHandoff(project)
// → ProjectHandoff: project identity + edited content + progress overlay

generateProjectMarkdown(handoff)
// → Markdown with [x]/[ ] per item, project header, progress summary
```

### Validation

```ts
validateRpgStoryboard(storyboard)
// → ValidationResult: { valid, errors[] }
// Runs core structural rules + RPG domain rules (stateChanges, entryConditions, tabletop-drift)
```

---

## `@storyboard-os/marketing-domain` API

### Frame signals

```ts
getMarketingFrameBadges(frame)
// → per-frame badges: STATE, GATE, SPEC

getMarketingFrameSignal(frame)
// → readiness + signal details per frame
```

### Beat status

```ts
getCampaignBeatStatus(frame)
// → BeatStatusLevel: 'ready' | 'partial' | 'draft' | 'blocked'

getCampaignReadiness(storyboard)
// → counts by level across campaign
```

### Launch readiness

```ts
getCampaignLaunchReadiness(storyboard)
// → LaunchReadinessSummary: level, critical path, blockers

getCampaignCriticalPath(storyboard)
// → longest path to launch_event (topological sort)

getApprovalGateSignals(storyboard)
// → per-approval: status, blocksLaunch, requirements

getMeasurementLoopSignals(storyboard)
// → per-measurement: hasMetrics, isLoop, connections
```

### Templates

```ts
MARKETING_TEMPLATES
// → product_launch | campaign_funnel | content_to_conversion
// SSG ids: template-product_launch | template-campaign_funnel | template-content_to_conversion

getMarketingTemplate(id)
createCampaignFromTemplate(templateId, input)
```

### Validation

```ts
validateMarketingStoryboard(storyboard)
// → ValidationResult: { valid, errors[] }
```

### Handoff

```ts
generateCampaignHandoff(board)
// → CampaignHandoff: campaign-scoped handoff for execution team

generateCampaignMarkdown(handoff)
// → Markdown for campaign brief (takes CampaignHandoff, not Storyboard)
```

---

## `@storyboard-os/cinematic-domain` API

### Frame signals

```ts
getCinematicFrameBadges(frame)
// → per-frame badges: CAM, VFX, SFX, SPEC/PARTIAL/DRAFT/BLOCKED

getCinematicFrameSignal(frame)
// → readiness + camera/VFX/audio/continuity indicators
```

### Beat status

```ts
getCinematicBeatStatus(frame)
// → BeatStatusLevel: 'ready' | 'partial' | 'draft' | 'blocked'

getSequenceReadiness(storyboard)
// → counts by level across sequence
```

### Production signals

```ts
getSequenceProductionSignals(storyboard)
// → ProductionSignals: health, continuity risk, VFX burden, audio burden,
//   camera complexity, duration rollup, blocked shots, pressure summary
```

### Templates

```ts
CINEMATIC_TEMPLATES
// → trailer_flow | cutscene_sequence | explainer_video

getCinematicTemplate(id)
createCinematicStoryboard(templateId)
```

### Validation

```ts
validateCinematicStoryboard(storyboard)
// → ValidationResult: { valid, errors[] }
```

### Handoff

```ts
generateProductionBrief(storyboard)
// → ProductionBrief: per-shot camera, assets, readiness

generateProductionMarkdown(brief)
// → Markdown for production brief
```

---

## `@storyboard-os/screenplay-domain` API

```ts
// Frame & Table-Read signals
getScreenplayFrameBadges(frame)
getScreenplayBeatStatus(frame)
getScreenplayTableReadSignals(storyboard)
// → TableReadSignals: health, totalPageEighths, actRollups, dialogueDistribution,
//   unearnedPayoffs, openSetups, zeroEighthsScenes, wallpaperCharacters, longSpeeches

// Templates & validation
SCREENPLAY_TEMPLATES // three_act_feature | tv_pilot_cold_open | short_film_character_study
createScreenplayFromTemplate(templateId)
validateScreenplayStoryboard(storyboard)

// C4 Handoff & Post-C4 Compilers
generateScreenplayHandoff(storyboard)
generateScreenplayMarkdown(handoff)
gateScreenplayHandoff(raw)
compileScreenplayToFountain(raw, opts?)
compileScreenplayToFdx(raw, opts?)
```

---

## `@storyboard-os/core` API

```ts
validateStoryboard(storyboard)
// → ValidationResult  (structural rules only — accepts any connection vocabulary)

// Tier-0 immutable graph primitives
addFrame(board, frame)
removeFrameCascade(board, frameId)       // LAST_FRAME_PROTECTED, prunes edges/collapsedIds
duplicateFrame(board, sourceId, opts)    // re-keyed annotations, zero auto-edges (C3)
addConnection(board, conn, opts?)        // optional forbidCycles
updateConnection(board, id, patch)
removeConnection(board, id)
setFrameParent(board, frameId, parentId) // strict 1-level nesting
findStronglyConnectedComponents(board)   // O(V+E) Tarjan SCC
topologicalOrderCycleSafe(board)         // deterministic Kahn tie/cycle breaking

// Feature Pass C3 Contrastive Patch Proposals
validatePatchProposalStructure(raw)      // 2..4 distinct variants + C2 card-length guards
applyPatchOperations(board, ops)         // immutable dry-run + canonicalBoardDigest
canonicalBoardDigest(board)
```

Generic types: `StoryboardFrame<TFrameType, TContent, TAnnotationType>`, `StoryboardConnection<TConnectionType>`, `Storyboard<TFrame, TConnection>`, `StoryboardProject<TStoryboard>`, `AnyStoryboardConnection`, `StoryboardTemplateDefinition<TId, TStoryboard>`, `StoryboardPatchProposal`

---

## `@storyboard-os/routing` API

```ts
const routes = createStoryboardRoutes({ storyboardBasePath: '/storyboards' });
routes.boardRoute(storyboardId)
routes.frameRoute(storyboardId, frameId)
routes.projectRoute(projectId)
```

---

## `@storyboard-os/canvas` API

```tsx
<StoryboardCanvas
  frames={CanvasFrame[]}
  connections={CanvasConnection[]}
  config={StoryboardCanvasConfig}
  ref={ViewportHandle}
  autoFit={boolean}
  onFrameClick={(id) => void}
  onConnectionClick={(id) => void}
  onFrameDragEnd={(id, position) => void}
/>
```

**Viewport handle:**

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

**Standalone viewport math** (pure functions, no React/Konva):

```ts
fitViewToFrames(frames, containerSize, padding)
centerOnFrame(frame, containerSize, currentScale)
zoomAtPoint(currentState, delta, point)
zoomFromCenter(currentState, delta, containerSize)
clampScale(scale)  // enforces [MIN_SCALE=0.1, MAX_SCALE=4]
```

---

## Keyboard shortcuts

The Konva stage takes pointer gestures (pan, zoom, drag). The **board list** (`AccessibleFrameList`, top-left ARIA listbox) is the accessible equivalent of that stage on all four apps. Connection rows live in the same listbox.

| Key | Action |
|---|---|
| `F` | Fit all frames to viewport |
| `0` | Reset view (scale 1, origin) |
| `+` / `=` | Zoom in |
| `-` | Zoom out |
| `Ctrl+Z` / `Cmd+Z` | Undo last board edit on `/projects/board` (50-step stack) |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo board edit on `/projects/board` |
| `Escape` | Deselect frame / connection |
| `Arrow Up` / `Arrow Down` | Move through frames and connections in the board list |
| `Enter` / `Space` | Activate the focused frame (select + center) or connection |
| `Arrow Left` / `Arrow Right` / `Home` / `End` | Also move within the board list |

Operator tables with pointer gestures: [Getting Started](../getting-started/#navigate-the-board), [Authoring Workflow](../usage/).

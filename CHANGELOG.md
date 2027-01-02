# Changelog

## [Unreleased]

## [1.9.2] - 2027-01-02

### Fixed, Performance & Accessibility
- **Cross-tab storage sync, MCP subgraph `updatedAt` & native AI RPG encounter export (`#119`, `#122`):** Included pack `updatedAt` timestamps in MCP subgraph inspection, wired cross-tab storage synchronization across all four vertical apps, emitted native AI RPG encounter types on export, and accelerated `autoLayout`.
- **Four-vertical board & Starlight WCAG 2.2 AA (`#115`, `#116`, `#118`, `#119`, `#120`, `#121`, `#123`):** Added keyboard and pointer alternatives to canvas dragging, handled `Escape` cleanly inside Cinematic and Screenplay edit fields, added Screenplay delete confirmation and modal Cinematic reel drawer semantics, gated canvas fan/read-only controls, raised over-density canvas badge contrast (`#FCA5A5`), and mounted a persistent Starlight Search live status region with mobile menu ARIA and focusable scroll regions.

## [1.9.1] - 2026-12-29

### Storage Cross-Tab Sync & Write Guards, Modal Drawer & Unified Vertical App UX Hooks, MCP/Sidecar Lifecycle & Contract Hardening (PRs #109–#113)

### Fixed

- **Pre-Hydration Write Guard, `BroadcastChannel` Cross-Tab Sync & Error Surface (`@storyboard-os/storage`, #109):** Added `idbCommitPreHydrationDeltas` and `idbReadProjectsByIds` so pre-hydration synchronous and asynchronous saves/deletes never wipe sibling IndexedDB records or mark an unhydrated cache as hydrated; added `BroadcastChannel` cross-tab delta synchronization (`onExternalChange`, `dispose`) and `getLastWriteError()` / `onPersistenceError()` listeners surfacing `QUOTA_EXCEEDED`, `WRITE_FAILED`, and `STORE_CORRUPT`.
- **Modal `PatchReviewDrawer`, Edit Panel Dirty Guards, Undo Revision Resync & Unified Shortcuts/Viewport Restore (`@storyboard-os/canvas`, `@storyboard-os/app-shell`, `apps/*`, #110, #112, #113):** Added declarative `initialViewState` and imperative `ViewportHandle.setView` in `@storyboard-os/canvas`; enforced `aria-modal="true"`, Escape/backdrop dismissal, Tab/Shift+Tab focus trap, and connected-opener focus restoration in `PatchReviewDrawer` (`isModalDialogOpen` blocking global undo and board shortcuts behind the drawer); added monotonic `useProjectHistory.revision` plus shared `useEditPanelSession`, `useRevisionResync`, `useBoardShortcuts`, and `usePersistedBoardView` hooks adopted across all four vertical apps (RPG, Marketing, Cinematic, Screenplay), fixing silent beat-edit discards, stale Undo form values, Marketing/Cinematic/Screenplay shortcut and viewport-restore drift, a `CinematicProjectBoard` history-reset render bug, and removing the unreferenced 628-line RPG `demo-project.json`.
- **MCP CLI Lifecycle, Protocol Error, Secret Redaction, Tool Annotations & Zero Double-Casts (`@storyboard-os/mcp`, `@storyboard-os/sidecar`, domain `compileGate.ts`, #111):** Wrapped `storyboard-os-mcp` `parseArgs` with clean stderr exit-`2` handling and `-V` support, wired idempotent stdio EOF / `transport.onclose` / `SIGINT` / `SIGTERM` teardown (`server.close()`), guarded `storyboard_list_templates`, added linear-time `O(n)` URL/header/token redaction to `toolFailure`, threw `ProtocolError(InvalidParams)` for unknown `storyboard://schemas/{artifact}` resources, corrected `readOnlyHint`/`destructiveHint` annotations and README tool/prompt parity, enforced strict `--traversal`/`--max-frames`/`--format` validation (`CLI_INVALID_OPTION`, exit `2`), and replaced all `as unknown as` double-casts in `commands.ts` and all four domain `compileGate.ts` modules with typed runtime guards.

## [1.9.0] - 2026-12-28

### Strict Handoff & Typed MCP Contracts, Per-Project IndexedDB v2, Memoized Canvas, & CI/Site Verification (PRs #102–#104)

### Added

- **Dedicated `ProjectCampaignHandoff` Schema & Typed MCP Contracts (`@storyboard-os/marketing-domain`, `@storyboard-os/core`, `@storyboard-os/sidecar`, `@storyboard-os/mcp`, #102):** Added strict JSON Schema 2020-12 `project-campaign-handoff.schema.json` (mirrored to `docs/schemas/` and `site/public/schemas/`), stamped its `$schema` URI in `generateProjectCampaignHandoff`, added `validateProjectCampaignHandoff` + compile-gate support, replaced generic passthrough MCP tool outputs with per-tool Zod v4 `outputSchema`s and discriminated 9-op `PatchOperationSchema` contracts across all 10 MCP tools, fixed ESM `getNodeRequire().resolve` in `storyboard-sidecar/src/schemas.ts`, and exposed opt-in `--allow-overwrite` in `server.json` and Tool Compass config.
- **CI, Site, DOM & Packed CLI/MCP Verification (`.github/`, `site/`, `@storyboard-os/app-shell`, #103):** Scoped audits to `pnpm audit --prod --audit-level=high`, added Dependabot security grouping and lockfile overrides (`postcss-selector-parser`, `domutils`), wired `astro check` and CodeQL-clean linear HTML verifier `site/scripts/verify-site.mjs` (fixing 35 handbook links and 6 type errors), renamed JSX-free app-shell hooks to `.ts` with mounted `happy-dom` + React Testing Library tests, and added `dist/cli.js` tarball + live CLI/MCP subprocess smoke gates.

### Performance

- **Per-Project IndexedDB v2 Storage & Memoized rAF Canvas (`@storyboard-os/storage`, `@storyboard-os/canvas`, `apps/*`, #104):** Checked project IDs before full structural validation, upgraded IndexedDB to v2 per-project records with lossless v1 migration and keyed single-flight write coalescing (`O(1)` steady-state saves across `N=5` vs `N=50`), wrapped `StoryboardCanvas`, `FrameCard`, and `AccessibleFrameList` in `React.memo`, indexed frame lookups via `Map`, and coalesced wheel viewport updates via `requestAnimationFrame` with deferred storage writes (`0` `FrameCard` re-renders across 120 pan/zoom ticks).

## [1.8.1] - 2026-12-17

### Single-Flight IndexedDB Rapid-Undo Write Coalescing & Project Saltglass Verification Suites

Tests: **1,610 → 1,624** across **103** files (15/15 test workspaces passing enforced V8 coverage thresholds). Packages: **10** published `@storyboard-os/*` packages (`1.8.1` synchronized) + Official MCP Registry `io.github.mcp-tool-shop-org/storyboard-os@1.8.1`. Dependabot alerts: **0**.

### Added

- **Single-Flight IndexedDB Rapid-Undo Write Coalescing (`@storyboard-os/storage`):**
  - Added zero-delay `createSingleFlightWriteQueue` (`packages/storyboard-storage/src/coalescedWriteQueue.ts`) implementing a **1-In-Flight + 1-Latest-Pending-Slot** state machine with zero `setTimeout` debounce lag and wired it into `createProjectStore` (`enqueueIdbWrite` + `flush()`).
  - Detaches `pendingSlot` strictly before `await commitToIdb(batch.envelope)` so mid-transaction mutations accumulate cleanly into the next batch without data loss, maps transient IndexedDB errors (`QUOTA_EXCEEDED` / `WRITE_FAILED`) into structured `WriteResult` values without terminating `drainLoop()`, and cuts a 25-step `8 ms` Rapid-Undo burst against `35 ms` IDB latency down to **7** IDB transactions (`[1, 5, 9, 14, 18, 22, 25]` — **72.0%** write reduction, `245 ms` drain vs. `875 ms` uncoalesced FIFO).
- **Phase 5 & Post-C4 Project Saltglass Verification Suites (`@storyboard-os/storage`, `@storyboard-os/app-shell`, `@storyboard-os/mcp`):**
  - `packages/storyboard-storage/src/coalesce.saltglass.test.ts`: Verifies the 25-step `8 ms` vs. `35 ms` Rapid-Undo cadence on both direct `createSingleFlightWriteQueue` and real `createProjectStore`, interleaved `saveProject` + `deleteProject`, `QUOTA_EXCEEDED` / `WRITE_FAILED` recovery, `STORE_CORRUPT` fail-closed protection, and `parseProjectPack` negative seawalls (`PATCH_PROPOSAL_REQUIRES_REVIEW`, `HANDOFF_NOT_PROJECT_PACK`, cross-vertical domain rejection).
  - `packages/storyboard-app-shell/src/saltglassPhase5.test.ts`: Verifies all 7 Project Saltglass WCAG 2.1 AA badge & pill swatches (including `#75757A` Zinc dead-zone escalation to `#ffffff` pure white at `>= 4.58:1`), 6-stage `autoLayoutFrames` + `hydrateVariantOperationsLayout` on a 10-frame cyclic graph with a 3-node Tarjan SCC loop (`8 px` grid snap, `0` pairwise AABB overlaps), and 3-variant RPG `preparePatchReview` + 50-step `useProjectHistory` Undo ring with stale `basePackDigest` replay detection.
  - `packages/storyboard-mcp/src/saltglassC4.test.ts`: Exercises `createStoryboardMcpServer` across all 4 Project Saltglass verticals (`COMPILE_WRONG_ARTIFACT_KIND` negative seawalls on packs and patch proposals, RPG Godot `format=3` `.tres` & `WorldForgePack v1.1.0` with `flag:sluice_unlocked=true`, Screenplay Fountain dual dialogue & Final Draft `Version="5"` `.fdx`, Cinematic `formatVersion: 3` Unreal Sequencer integer ticks & OpenTimelineIO `Timeline.1` @ 24 fps, and acyclic Marketing `tasks-json` + OWASP formula-injection-neutralized `tasks-csv`).

## [1.8.0] - 2026-12-17

### Internal OS Steering Governor, Zero-Egress Folder Live-Watch, WCAG 2.1 AA Contrast Polarity, OpenTimelineIO (`.otio`) & World Forge `v1.1.0` Spatial Bindings (PRs #94–#95)

Tests: **1,585 → 1,610** across **100** files (15/15 test workspaces passing enforced V8 coverage thresholds). Packages: **10** published `@storyboard-os/*` packages (`1.8.0` synchronized) + Official MCP Registry `io.github.mcp-tool-shop-org/storyboard-os@1.8.0`. Dependabot alerts: **0**.

### Added

- **Steering Governor Bounded Subgraph Windowing (`@storyboard-os/core`, `@storyboard-os/sidecar`, `@storyboard-os/mcp`):**
  - Added zero-dependency `inspectSubgraph(board, options)` (`causal_cone` split directed BFS + 1-hop branch siblings or `undirected` spatial mode, non-severing post-traversal `statusFilter`, deterministic role-priority truncation, full-board `canonicalBoardDigest` + memoization `subgraphDigest`, upstream entry conditions, and downstream state consumers).
  - Exposed via `storyboard-os inspect <pack> --focus <ids> --hops 1..3` and **10th MCP tool** `storyboard_inspect_subgraph` (`readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false`).
- **Deterministic 6-Stage DAG Auto-Layout & C3 Persona Metadata (`@storyboard-os/core`):**
  - Added `autoLayoutFrames`, `hydrateVariantOperationsLayout`, and `hydratePatchProposalLayout` (parent-cluster normalization, cycle-safe Tarjan SCC condensation, Kahn longest-path layering, 2-pass barycenter crossing reduction, incremental vs. full placement, and 8px-snapped AABB collision sweep) allowing `add_frame` operations in `storyboard_propose_patch` to omit `position` and `size`.
  - Extended `PatchVariant` (`storyboard-patch.schema.json` triplet) with optional `personaId` (`^[a-z0-9]+(?:[-_][a-z0-9]+)*$`) and `stanceLabel` (`1..40` single-line chars), plus `proposalId`.
- **4 Guided MCP Prompts & Companion Sidekick Compass Registration (`@storyboard-os/mcp`, `@storyboard-os/sidecar`):**
  - Registered `storyboard_audit_readiness`, `storyboard_unblock_gates`, `storyboard_branch_contrast`, and `storyboard_table_read_prep` on `@storyboard-os/mcp`.
  - Registered `dramaturg` (`@mcptoolshop/sensor-dramaturg`) in `CREATIVE_STUDIO_SERVER_IDS` and `creative-worlds` / `full-creative` Tool Compass presets.
- **Zero-Egress Chromium `"Link Folder"` Live-Watch & Multi-Proposal Queue (`@storyboard-os/app-shell` + all 4 vertical apps):**
  - Added `createWorkspaceFolderWatcher` and `useWorkspaceFolderWatch` (`UNLINKED | LINKING | WATCHING | PAUSED_HIDDEN | SAVING_BOARD | ERROR_BACKOFF | PERMISSION_PROMPT_REQUIRED`, single-flight `1500 ms` `setTimeout`, `visibilitychange` pause + `0ms` resume, post-close OS `(lastModified, size, digest)` `selfWriteLedger`, `2 MB` patch ceiling, `(lastModified DESC, createdAt DESC, filename ASC)` queue switcher, `consumedProposalIds`, and Undo digest-restore re-activation) while keeping `connect-src 'none'` CSP intact.
  - Upgraded `PatchReviewDrawer` with WCAG 2.1 AA `[personaId]` / `[stanceLabel]` chips and `1 of N pending` switcher, and `TopologyToolbar` with live folder watch & pending badge indicators across RPG, Marketing, Cinematic, and Screenplay boards.
- **Post-C4 OpenTimelineIO (`.otio`) & `WorldForgePack v1.1.0` Spatial Bindings (`#94`, `#95`):**
  - Added zero-dependency `compileToOpenTimelineIoJson` (`Timeline.1` / `Stack.1` / `Track.1` / `Clip.1` / `Marker.2` / `RationalTime.1`) in `@storyboard-os/cinematic-domain` (`--target otio`, closing `#77`), plus `#74` (`nest-density.fuzz.test.ts`) and `#76` (`launchReadiness.test.ts`).
  - Expanded `compileHandoffToWorldForgePack` (`schemaVersion: '1.1.0'`) in `@storyboard-os/rpg-domain` with `zones` (2.5D strata + `player_spawn` / `npc` / `merchant` / `item` / `enemy` placements), `triggers`, `encounters` (`engineFidelity` across AI RPG Engine, Unreal 5, Godot 4), `gates`, `playerStart`, `traceability`, and `advisories` while keeping v1.7.0 top-level fields 100% backward-compatible.
  - Enforced WCAG 2.1 AA badge contrast polarity (`pickBadgeTextColor` + `resolveBadgeColors` with `1.39%` dead-zone escalation), blocking `codecov.yml` (`85%` project / `80%` patch), SHA-pinned `codeql.yml`, CycloneDX SBOM CI dry-run, and `pa11y` `WCAG2AA` GitHub Pages verification (`#94`).

## [1.7.0] - 2026-12-13

### Tool Compass `v2.6.0+` Progressive MCP Gateway & Client Snippet Integration (PR #91 + Release)

Tests: **1,580 → 1,585** across 96 files (15/15 test workspaces passing enforced V8 coverage thresholds). Packages: **10** published `@storyboard-os/*` packages (`1.7.0` synchronized) + Official MCP Registry `io.github.mcp-tool-shop-org/storyboard-os@1.7.0`. Dependabot alerts: **0**.

### Added

- **`@storyboard-os/sidecar` & `@storyboard-os/mcp` — `tool-compass v2.6.0+` Progressive Gateway Integration (`#91`):**
  - Added zero-dependency `packages/storyboard-sidecar/src/compass.ts` (`STORYBOARD_COMPASS_BACKEND`, `CREATIVE_WORLDS_BACKENDS`, `FULL_CREATIVE_EXTRA_BACKENDS`, `buildStoryboardCompassConfig`, `buildClientMcpSnippet`) and re-exported the typed builders from both `@storyboard-os/sidecar` and `@storyboard-os/mcp`.
  - Added 10th CLI command `storyboard-os compass` (`--mode creative-worlds|solo|full-creative`, `--embedder ollama|npu|hash` including Intel AI Boost NPU `npu-serve` at `http://127.0.0.1:11491` with `bge-base-en-v1.5`, `--client claude-code|claude-desktop|cursor|vscode`, `--local`, `--mcp-allow-write`, `--out`).
  - Preserved all two-plane zero-egress and Feature Pass C3 invariants: every `--out` write is routed strictly through `WorkspaceSandbox` (`--workspace`, `--allow-write`, `--allow-overwrite`), and the generated `@storyboard-os/mcp` backend defaults to read-only unless `--mcp-allow-write` is explicitly passed.
  - Updated Starlight Handbook (`sidecar-and-mcp.md`, `getting-started.md`), package READMEs, `site-config.ts`, `docs/snapshot-checklist.md`, and 20-boundary `atlas/`.

## [1.6.0] - 2026-12-10

### Full Topology Authoring, Screenplay 4th Vertical, Air-Gapped Sidecar CLI & MCP v2 Server (Waves 1–4, PRs #80–#89 + Release)

Tests: **1,524 → 1,580** across 95 files (15/15 test workspaces passing enforced V8 coverage thresholds). Pages: **69 → 107** across **4** Astro 7 apps. Packages: **7 → 10** published `@storyboard-os/*` packages (+ private `@storyboard-os/app-shell`). Atlas boundaries: **16 → 20**. Dependabot alerts: **0**.

### Added

- **Wave 1 — Core Graph Primitives, 50-Step Undo/Redo & Cross-Vertical `TopologyToolbar` (`#80`–`#83`):**
  - `@storyboard-os/core`: 9 pure, immutable Tier-0 graph primitives (`addFrame`, `removeFrameCascade` with `LAST_FRAME_PROTECTED`, `duplicateFrame` with zero auto-edges per C3, `addConnection`, `updateConnection`, `removeConnection`, `setFrameParent`, `findStronglyConnectedComponents` Tarjan SCC, `topologicalOrderCycleSafe`) plus Feature Pass C3 Contrastive Patch Proposal schema (`storyboard-patch.schema.json` triplet, `validatePatchProposalStructure`, `applyPatchOperations`, `canonicalBoardDigest`, `C3_NON_CONTRASTIVE_PROPOSAL`, `C2_CARD_PROSE_VIOLATION`) and `graph.fuzz.test.ts`.
  - `@storyboard-os/canvas` & `@storyboard-os/app-shell`: mount/`boardKey`-locked `autoFit`, pure `findSpawnPosition`, 50-step structural-sharing `history.ts` + `useProjectHistory.tsx` (750ms drag coalescing, FIFO persistence ordering, editable-target keyboard guard), and shared `TopologyToolbar.tsx`.
  - `@storyboard-os/rpg-domain`, `@storyboard-os/marketing-domain`, `@storyboard-os/cinematic-domain` & vertical apps: full add/duplicate/delete frame & connection CRUD, Pre-Launch Forward Projection + Tarjan SCC `MARKETING_DEPENDENCY_CYCLE` (`criticalPath.fuzz.test.ts`), and undoable Cinematic Reel sequence CRUD (`LAST_SEQUENCE_PROTECTED`).
- **Wave 2 — Fourth Vertical: Screenplay (`@storyboard-os/screenplay-domain` + `apps/screenplay-storyboard`, `#84`–`#86`):**
  - New Tier-1 zero-dep domain package `@storyboard-os/screenplay-domain`: 8 frame types (`cold_open`, `act_break`, `sequence`, `scene`, `beat`, `dialogue_exchange`, `montage`, `set_piece`), 7 connection types (`sequence`, `setup_payoff`, `flashback`, `parallel`, `montage`, `callback`, `act_turn`), Table-Read Readiness signals, 3 Gold templates (`three_act_feature`, `tv_pilot_cold_open`, `short_film_character_study`) + `harbourLedgerDemoScreenplay`, `formatVersion: 1` `ScreenplayHandoff` schema triplet, and Post-C4 Fountain 1.1 (`.fountain`) + Final Draft XML v5 (`.fdx`) compile adapters (`compile.fuzz.test.ts`).
  - New Astro 7 vertical app `apps/screenplay-storyboard` (38 built pages): isolated IndexedDB `screenplay-sb`, `/scenes/*` read-only SSG routes, `/projects` durable authoring with `TopologyToolbar`, `P`-key Table-Read Signals drawer, dual-dialogue inspector, `.fountain`/`.fdx` downloads, and strict `connect-src 'none'` CSP.
- **Wave 3 — Air-Gapped Sidecar CLI, MCP v2 Server & Contrastive Browser Patch Review (`#87`–`#89`):**
  - `@storyboard-os/sidecar`: zero-dependency Node `>=22.13` CLI (`storyboard-os`), `WorkspaceSandbox` (`fs.realpath` confinement blocking traversal, symlinks, `.git/`, `.env*`, `node_modules/`, `>10 MiB`), structured `StoryboardCliError` + exit codes `0|1|2|3`, and 9 commands (`inspect`, `validate`, `signals`, `diff`, `handoff`, `compile`, `init`, `patch propose`, `patch apply`) across all 4 verticals (`confinement-and-c3.fuzz.test.ts`).
  - `@storyboard-os/mcp`: stdio-only MCP v2 server (`storyboard-os-mcp` on `@modelcontextprotocol/server@2.5.0` + `zod@4.6.7`) exposing 9 C3-safe tools (4-hint `ToolAnnotations`, `structuredContent`, zero pack-mutating tool in code), `storyboard://templates` & `storyboard://schemas/{artifact}` resources, Official MCP Registry `server.json` (`2025-12-11` schema), and `check-version-sync.mjs`.
  - `@storyboard-os/storage` & `@storyboard-os/app-shell` & all 4 apps: `PATCH_PROPOSAL_REQUIRES_REVIEW` import seawall, side-by-side contrastive `PatchReviewDrawer.tsx` (`basePackDigest` staleness warning, Cinematic `targetStoryboardId` verification, single-step `history.commit` so one `Ctrl+Z` reverts cleanly), and progressive `FileSystemFileHandle` open/save (`fsaBridge.ts`) preserving `connect-src 'none'` CSP.
- **Wave 4 — Docs, Governance, Translations & 10-Package Release Pipeline:**
  - Updated `SHIP_GATE.md` (flipped `[cli]` and `[mcp]` rows to checked), `SECURITY.md` (two-plane Assurance Case), `SCORECARD.md`, `AGENTS.md`, `ROADMAP.md`, `docs/operator-playbook.md`, `docs/architecture.md`, `docs/snapshot-checklist.md`, Starlight Handbook (added Screenplay & Sidecar/MCP guides), `site/src/site-config.ts`, `README.md` + 7 translated `README.*.md` locales, and `.github/workflows/publish.yml` (10 packages in topological tier order + Official MCP Registry OIDC publish via SHA256-pinned `mcp-publisher v1.8.23`).

## [1.5.0] - 2026-12-09

### App-Shell Consolidation, Platform Hardening & Post-C4 Compile Adapters (PRs 5.1–5.5)

Tests: **1,470 → 1,524** across 80 files (11/11 workspaces passing enforced V8 coverage thresholds). OpenSSF Best Practices: **Silver earned (274% — 100% Passing / 100% Silver / 74% Gold)**. Dependabot alerts: **0**.

### Added

- **Private `@storyboard-os/app-shell` (`packages/storyboard-app-shell`, `"private": true`, Tier 1.5):**
  - Consolidated duplicated React chrome (`ErrorBoundary`, `ViewControls`, `CorruptStoreRecovery`, `BrandMark` VP-014 `SO` + Handbook link, passive `topologyToolbarSlot`) and pure browser utilities (`createBoardViewStorage`, `triggerJsonDownload`, `formatRawStoreBackupFilename`, `colorParity`, `responsiveLayout` VP-009 `<=1280px` drawer mutual exclusion) while keeping the public npm SDK at exactly **7 published packages**.
  - Rewired all three vertical apps (`rpg-storyboard`, `marketing-storyboard`, `cinematic-storyboard`) onto `@storyboard-os/app-shell` and `@storyboard-os/routing`, deleting duplicated local `ErrorBoundary.tsx` / `ViewControls` / `triggerJsonDownload` copies, bringing `CorruptStoreRecovery` and `boardViewStorage` to Marketing and Cinematic, and locking single-source canvas configs with automated `colorParity.test.ts` suites.
- **Platform Extensibility & Canvas/Routing Hardening (`F-CI-204`, `F-CI-205`, `F-CI-206`, `F-CI-207`, `F-CI-209`):**
  - `@storyboard-os/routing`: symmetric zero-throw `parseBoardRoute()` and `parseProjectRoute()` (standalone and on `createStoryboardRoutes`) with `fast-check` round-trip and traversal fuzzing.
  - `@storyboard-os/canvas`: per-node `Konva.Group` drag reconciliation (no global `useStrictMode`), `boardKey` + `didBoardSwap()` in-place board-swap `autoFit`, and additive `CanvasBadge` / `CanvasFrameStyle` extensions under C2 (`<=12`-char card clamping + `ariaLabel` announcements).
  - Runtime `VERSION` exports across all 7 published `@storyboard-os/*` packages, verified automatically by `pnpm run check:versions`.
- **Schema-Gated Post-C4 Downstream Compile Adapters:**
  - `@storyboard-os/core`: domain-neutral `CompileGateErrorCode`, `CompileGateIssue`, `CompileFidelityReport`, `CompileResult<T>`, `parseCompileInput()`, and `detectWrongArtifactKind()` (`COMPILE_WRONG_ARTIFACT_KIND` rejecting `.storyboard.json` Project Packs and raw Storyboard graphs).
  - `@storyboard-os/rpg-domain`: no-throw `gateRpgHandoff()` and `compileRpgToGodotTres()` with hardened Godot 4 `.tres` escaping (`\r`, `\t`, NUL stripping).
  - `@storyboard-os/marketing-domain`: no-throw `gateCampaignHandoff()`, `compileCampaignToTasksJson()` (`MarketingTaskManifest`), and `compileCampaignToCsv()` (RFC 4180 CRLF CSV with OWASP Spreadsheet Formula Injection neutralization).
  - `@storyboard-os/cinematic-domain`: no-throw `gateProductionBrief()` (`formatVersion: 3` strict) and `compileToUnrealSequencerJson()` (`UnrealSequencerManifest` with contiguous integer frame/tick timing and fidelity notices).
  - Added secondary Post-C4 compile adapter download buttons to all three `/projects/handoff` pages strictly consuming the serialized C4 Handoff JSON.
- **Supply-Chain, Agent & Docs Governance:**
  - Upgraded transitive `css-what` to `8.1.0` via `pnpm-workspace.yaml` top-level `overrides:` (closing Dependabot alerts #87, #88, #89) and tightened CI/publish audits to `pnpm audit --audit-level=moderate`.
  - Added root `AGENTS.md` (clearing `site-theme front-door verify` with zero findings) and `.github/scripts/check-docs-commands.mjs` verifying documented `pnpm` commands, private-package install guards, and byte-identical JSON Schema triplets.
  - Published OpenSSF Silver governance bundle (`GOVERNANCE.md`, `CODE_OF_CONDUCT.md`, upgraded `CONTRIBUTING.md` with DCO 1.1 & test policy, `ROADMAP.md`, and `SECURITY.md` Assurance Case) and filed 4 `good first issue` tickets for OpenSSF Gold `[small_tasks]`.

## [1.4.0] - 2026-12-09

### Multi-Vertical Persistence & Portability Parity (Phases 3A–3D)

All three verticals (`rpg-storyboard`, `marketing-storyboard`, and `cinematic-storyboard`) now ship local-first IndexedDB authoring, lossless `.storyboard.json` Project Pack import/export, and live handoff regeneration — with zero changes to `@storyboard-os/core`, `@storyboard-os/canvas`, or `@storyboard-os/routing`. Tests: **1,432 → 1,470** across 72 files. Pages: **63 → 69**. Packages: **6 → 7**.

### Added

- **`@storyboard-os/storage` (new zero-dependency Tier-0 package, Phase 3A):**
  - Parameterized `createProjectStore<TProject>` backed by IndexedDB with synchronous in-memory cache + serialized FIFO async write queue, automatic `localStorage` fallback, one-time non-destructive `localStorage` migration (preserving legacy data for rollback), `NEWER_SCHEMA` soft-sanitize, corrupt-record quarantine, and `STORE_CORRUPT` write refusal.
  - Pure, no-throw **Project Pack** (`.storyboard.json`, `schemaVersion: 1`) serialization & import seawall enforcing the C4 authority boundary: rejects downstream `formatVersion` handoff JSONs (`formatVersion: 1` RPG/Marketing, `formatVersion: 3` Cinematic) with `HANDOFF_NOT_PROJECT_PACK` and rejects cross-domain packs.
  - Includes `fake-indexeddb` integration tests (`storage.test.ts`) and a `fast-check` property-based fuzz suite (`storage.fuzz.test.ts`).
- **RPG IndexedDB + Project Pack import/export (`apps/rpg-storyboard`, Phase 3A):**
  - Migrated `projectStorage.ts` to `@storyboard-os/storage` (`dbName: 'rpg-sb'`, one-time migration from `localStorage['rpg-sb:projects']`).
  - Wired async IndexedDB hydration + `'saving' → 'saved'` chip transitions across `ProjectBoard`, `CreateProjectForm`, `ProjectHandoffPage`, and `ProjectList`, plus **Import Pack** / **Export Pack** (`.storyboard.json`) with `validateStoryboard` + `validateRpgStoryboard` seawalls and rename-on-conflict safety.
- **Marketing browser authoring parity (`@storyboard-os/marketing-domain` + `apps/marketing-storyboard`, Phase 3B):**
  - Added pure immutable `updateFrameAnnotations`, `updateMarketingBeat`, and `serializeProjectCampaignHandoffJson` (`formatVersion: 1`), plus enriched `generateProjectCampaignMarkdown` with the `## Launch` readiness / critical-path summary alongside `[x]`/`[ ]` progress overlays.
  - Added IndexedDB-backed `/projects`, `/projects/board`, and `/projects/handoff` routes (`dbName: 'marketing-sb'`) with inline beat editing (`MarketingBeatEditPanel`), live readiness/critical-path/gate recalculation, and Project Pack import/export while keeping `/campaigns/*` as static SSG reference boards.
- **Cinematic multi-sequence & custom-reel authoring parity (`@storyboard-os/cinematic-domain` + `apps/cinematic-storyboard`, Phase 3C):**
  - Added `CinematicStoryboardProject` (`storyboards: Storyboard[]` + ordered `reelSequenceIds: string[]` + per-sequence `progress`) and pure immutable mutators for sequences, reel ordering, shot editing, progress reconciliation, and `[x]`/`[ ]` Markdown brief overlays while preserving `formatVersion: 3` structured-camera `ProductionBrief` schema parity.
  - Added IndexedDB-backed `/projects`, `/projects/board` (with **Custom Reel Playlist** drawer and inline **Edit Shot ✎** across all 9 shot types), and `/projects/handoff` (`dbName: 'cinematic-sb'`) while keeping `/sequences/*` and `/reels/demo-launch-reel` as static SSG reference routes.

### Docs & Security

- Updated `SECURITY.md`, `docs/architecture.md`, `docs/operator-playbook.md` §5, Astro Handbook pages, landing page (`site/src/site-config.ts`), `SHIP_GATE.md`, `SCORECARD.md`, and `README.md` (with 7 translated `README.*.md` locales) for 7 packages, isolated per-vertical IndexedDB stores, Project Pack recovery, 1,470 tests, and 69 app pages.

## [1.3.3] - 2026-12-09

### Security & Hardening

- **pnpm 11+ workspace config compliance** — migrated `shamefullyHoist: false`, `engineStrict: true`, and `strictPeerDependencies: true` from `.npmrc` into `pnpm-workspace.yaml`, removed redundant `onlyBuiltDependencies`, and left `.npmrc` strictly for registry/auth settings (eliminating `npm warn Unknown project config` warnings). Added `pnpm peers check` to CI and publish workflows.
- **Strict loopback dev/preview binding** — bound `astro dev` and `astro preview` explicitly to `127.0.0.1` across all three vertical apps and `site/`.
- **Tightened browser Content Security Policy** — hardened `<meta http-equiv="Content-Security-Policy">` on all 18 Astro pages across `rpg-storyboard`, `marketing-storyboard`, and `cinematic-storyboard` with `connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, and `form-action 'self'` to enforce the zero-egress trust model in the browser engine.

### CI & Release Hygiene

- **Node 22 / 24 / 26 LTS CI coverage** — moved primary `Test + Build` (Codecov) and GitHub Pages builds to Node 24 LTS and added a `Node LTS` compatibility matrix covering Node 22 (declared minimum) and Node 26 Active LTS ahead of Node 22 EoL (April 30, 2027).
- **Automated `@mcptoolshop/shipcheck` gates in CI & publish** — wired pinned `@mcptoolshop/shipcheck@1.0.10` (`audit`, `manifest`, `pack`, `secrets`, `security-docs`, `ci`) plus `@mcptoolshop/site-theme` `front-door verify` into `.github/workflows/ci.yml` and `.github/workflows/publish.yml` (with strict `--expect` tag verification on release).
- **Synchronized snapshots & translations** — aligned workspace manifests, landing page, handbook, `README.md`, and all 7 translated `README.*.md` files to **`v1.3.3`** and **1,432 passing tests** across 67 test files (63 pages, 6 packages, 3 apps).

## [1.3.2] - 2026-12-09

### Fixed

- **`@storyboard-os/canvas` display-text & fuzz hardening** — guarded non-string / non-coercible inputs (`{"toString": 0}`, null-prototype objects, symbols, malformed badge arrays) in `frameText` helpers (`frameTypeLabel`, `badgesWithText`, `accessibleFrameName`, `connectionVisibleLabel`, `accessibleConnectionName`) and removed unsafe `String(title ?? '')` coercion in `canvas.fuzz.test.ts`.
- **Publish workflow reliability (`.github/workflows/publish.yml`)** — added `.github/scripts/publish-package.sh` to handle transient npm `E409 Conflict` / CDN propagation lag by sleeping 15s and verifying `pnpm view` (with a clean single retry) without aborting remaining workspace packages, and made GitHub Release SBOM attachment draft-first & immutable-release safe (`Stage SBOM on GitHub release` before publish + `Seal GitHub release` after `Post-publish smoke verify`).

## [1.3.1] - 2026-12-08

### Security & Hardening

- **OpenSSF Scorecard & Best Practices readiness** — added `.github/workflows/scorecard.yml`, OpenSSF Best Practices Passing badge (`#17826`), expanded `CONTRIBUTING.md` and `SECURITY.md`, and hardened workflow permissions/SHA pins.
- **Supply-chain & dependency remediation** — resolved pnpm audit advisories and Dependabot alerts via `pnpm-workspace.yaml` overrides (`tar ^8.0.0`, `minimatch ^11.0.10`, `fast-uri ^3.1.9`, `devalue ^5.9.3`, `source-map-js ^1.2.2`, `cross-spawn ^7.1.2`, `brace-expansion ^2.1.7`, `glob ^14.0.6`, `ip-address ^10.7.4`, `esbuild ^0.28.1`) and updated `astro`/`vitest` floors.
- **Fuzzing & defensive input validation** — added `fast-check` fuzz suites across all six `@storyboard-os/*` packages, eliminated polynomial regex in `@storyboard-os/routing`, and guarded subnormal viewport division overflow and non-finite inputs across core, canvas, and domain packages.
- **CI & tooling** — added Codecov OIDC coverage/JUnit uploads, Atlas `1.28.0` repository map checks, and `workflow_dispatch` on CI.

## [1.3.0] — 2026-09-15

### Feature Pass (dogfood swarm `swarm-1789422023-bba8`)

Nine gold SPEC templates, JSON Schema handoffs, SSG catalogs, cinematic playlist, nest, and one-way engine adapters. Tests: **937 → 1413**. Pages: **54 → 63**.

### Added

- **Nine gold templates** with full spec depth (no scaffold copy): RPG `quest_flow` / `quest_branch` / `cutscene_beat`; marketing `product_launch` / `campaign_funnel` / `content_to_conversion`; cinematic `trailer_flow` / `cutscene_sequence` / `explainer_video`.
- **SSG catalogs** — marketing `campaign-01` plus `template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion`; cinematic `demo-launch-trailer` plus `template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video`.
- **Cinematic `SequencePlaylist`** — thin reel of authored sequence ids. Demo `/reels/demo-launch-reel`. Take is a label, not a persist fork. Not an RPG project clone.
- **Structured camera** on cinematic `ProductionBrief` (`formatVersion` **3**): `shotSize` / `lensMm` / `fovDeg` / `move`. `orbit` aliases `arc`. Not a 35° sprite-orbit vocabulary.
- **Nest** — optional `parentFrameId` + board-level `collapsedIds`; `visibleFrames`; canvas collapse chip. Default show-all. RPG choice fans; cinematic cutaway/reaction fans. Density warn 50 / refuse 100.
- **One-way adapters** — RPG `.tres` + world-forge pack; marketing assets CSV / events JSON / checklist MD; cinematic Sequencer/Godot compile DTOs. Schema-gated. No reverse import.
- **Published 2020-12 JSON Schemas** for storyboard, quest/project handoff, campaign handoff, production brief — copied into `docs/schemas/` and `site/public/schemas/`.
- **CycloneDX SBOM** on GitHub release (`@cyclonedx/cyclonedx-npm`); `publish.yml` `environment: npm-publish`; `check-site-dist.mjs` in CI and Pages.

### Docs

- Handbook catalog ids match the live SSG routes. Cinematic playlist page documents the shipped reel. Cinematic JSON is `formatVersion` 3. Nest is documented as shipped, not intended.
- Operator playbook, C1–C5 laws (card vs inspector, no AI auto-wire, encounter stays quest-logic).

### Security / Dependencies

- Apps pin **astro ^7.3.1**. The two SSR-only `auditConfig.ignoreGhsas` suppressions (`GHSA-2pvr-wf23-7pc7`, `GHSA-8hv8-536x-4wqp`) are removed from `pnpm-workspace.yaml`; `pnpm audit --prod --audit-level=high` runs unsuppressed in CI.
- Package `engines.node` aligned to `>=22.13.0`. The three Astro apps are `private: true` (not published).

## [1.2.1] — 2026-07-07

### Fixed — package publishing hygiene

Every published `@storyboard-os/*` tarball declared `files: ["dist", "README.md", "LICENSE"]`, but the files were incomplete at 1.2.0 (immutable on npm — hence this patch):

- **LICENSE** was referenced by all six packages but present in **none** — every tarball shipped without the MIT license it claimed. Added a `LICENSE` to each package.
- **README.md** was missing from `@storyboard-os/marketing-domain` and `@storyboard-os/cinematic-domain` (the two verticals scaffolded after rpg-domain). Wrote a full README for each, documenting frame types, the API surface, and the trust model.
- Added `keywords` + `author` to all six `package.json` for npm discoverability and attribution.

No code changes; `dist` output is identical to 1.2.0. Verified each tarball with `npm pack --dry-run` (README + LICENSE + dist present) and confirmed every `exports`/`main`/`types` entrypoint resolves.

## [1.2.0] — 2026-07-07

### Dogfood Swarm — Health Hardening Pass

A second parallel-agent swarm over the shipped v1.1.0: bug/security (Stage A) → dependency modernization (Wave A2) → proactive/humanization/visual (Stages B/C/D), each closed with an adversarial multi-lens verifier pass. Tests: **660 → 937 (+277)**. CI now typechecks packages *and* apps and gates a production dependency audit; `pnpm run verify` is green end to end.

### Fixed (HIGH)

**core / domains**
- `validateStoryboard` no longer throws on malformed input: `frame.title`/`frame.summary` are type-guarded before `.trim()` (a non-string threw `TypeError`, violating the validator's no-throw contract); null elements in the `frames`/`connections` arrays and non-string ids now yield structured errors instead of a throw (CR-001/002/003).
- Handoff completion no longer silently corrupts: implementation-checklist / test-criteria progress was keyed by array index while the app edits those arrays as free text, so a reorder/insert/delete re-attached "done" marks to the wrong item. Progress is now reconciled by item text on every content change (DM-001).
- `frame.content` is normalized across the readiness / signal / handoff layer in all three domains — a null-content frame from corrupt storage no longer crashes the board or export (DM-002/003).

**apps**
- The localStorage read path is resilient: `readAll` validates each record and *drops* an invalid one (leaving it in storage) with a `role="alert"` notice, instead of returning `[]` and making every project vanish; the predicate checks every field the render path dereferences (`createdAt`, connection elements) and the sort comparator is null-safe (AP-001/002/003, V2-001/002).
- The two localStorage-backed islands are wrapped in the existing `ErrorBoundary` at mount, so a render throw shows a fallback rather than a blank page (AP-001/004).
- The marketing Launch Blockers panel now lists **pending** approval gates — `status === 'pending'` was always false against `CampaignBeatStatusLevel`, so pending gates never appeared (AP-006).
- Five TypeScript errors that were shipping green (CI never typechecked) are fixed, including a wrong-argument-count call and a dead comparison (BC-001, AP-006).

**build / CI**
- CI now runs `astro check` (apps) **and** `tsc --noEmit` (packages) before tests — package + test-file type errors can no longer ship green (BC-001).
- pnpm settings moved from the `pnpm` field in `package.json` (ignored by pnpm ≥ 10) to `pnpm-workspace.yaml`, so the `fast-uri` security override stops silently eroding on lockfile regeneration; esbuild/sharp build allowlist restored (BC-004).

### Security / Dependencies

- Apps migrated from astro `^4` to **astro 5.18.1** (aligned with the marketing site), `@astrojs/react` 4, vitest 3 — clears the astro-4 advisory set; workflows run on pnpm 11 (`action-setup@v6`).
- Transitive security pins via `pnpm-workspace.yaml` `overrides`: `@ungap/structured-clone ^1.3.1` (CWE-502), `devalue ^5.8.1` (GHSA-77vg-94rm-hx3p), `vite ^6.4.3` (GHSA-fx2h-pf6j-xcff).
- CI enforces `pnpm audit --prod --audit-level=high`. Two astro advisories (host-header SSRF `GHSA-2pvr-wf23-7pc7`, slot-name XSS `GHSA-8hv8-536x-4wqp`) are documented-and-ignored via `auditConfig.ignoreGhsas`: both are SSR/server-island-only and structurally unreachable in static `astro build` output. Tracked for removal at astro 6 (roadmap §4).

### Added

- **Design-token layer** — `@storyboard-os/core` `tokens.ts` (`statusColors`, `statusLabels`, `surfaces`, WCAG-AA `textColors`, `typeScale`, `spacing`) + per-domain color consts (`marketingColors`, `cinematicColors`, `rpgColors`). Replaces ~230 hand-copied hex across 30 files with one source, fixing two wrong-legend bugs (marketing GATE was red in its legend but amber on the card; cinematic VFX was pink in the legend/inspector but purple on the card) and standardizing the "ready" label to SPEC (VP-001/002/003/004/005).
- **Keyboard + screen-reader access to the board** — a shared `AccessibleFrameList` (ARIA listbox, roving tabindex, Enter/Space → the same select + center-on-frame path) rendered inside the canvas package, inherited by all three apps with zero wiring; checklist items are real `role="checkbox"` controls (HU-001/002).
- **localStorage schema versioning** — stored projects are a versioned envelope `{ schemaVersion, projects }` with an ordered migration ladder and a "saved by a newer version" guard that returns records rather than dropping them (PR-001).
- Enum exhaustiveness guards (`never` compile check + runtime warn) on every readiness/status switch across the three domains (PR-003); handoff exports carry `formatVersion: 1` (PR-004); store dev diagnostics (PR-002).
- Canvas: real Konva text measurement for badge widths with wrap/overflow, shared `DEFAULT_FRAME_STYLE`/`DEFAULT_CONNECTION_STYLE`, auto-sized connection labels + midpoint hit target (VP-010/011/012); WCAG-AA contrast on load-bearing muted text; `<main>`/`<h1>` landmarks on board pages (HU-003/004/006).

### Changed

- **BREAKING (minor surface):** `getMarketingFrameBadges(frame)` dropped its unused second `connections` parameter. A 2-argument call now fails to typecheck; the value it produced is unchanged.

### Deferred

- Bounded Stage C/D visual polish (view-state persistence, app brand wordmark, responsive header breakpoints, full cinematic tokenization, a marketing color-parity test) is tracked in `docs/roadmap.md` §8 — none is a correctness gap.

## [1.1.0] — 2026-05-12

### Dogfood Swarm Hardening Pass

10-phase parallel-agent swarm covering Stage A (bug/security), Stage B (proactive health), Stage C (humanization), and Stage D (visual polish) across all 5 domains: `core-infra`, `verticals`, `apps`, `docs-site`, `ci-tooling`. Tests: 609 → 660 (+51).

### Fixed (HIGH)

**core-infra**
- `StoryboardCanvas` positions state now reconciles with the `frames` prop on change — prunes orphan positions, seeds new ids, preserves dragged positions (F-CI-001)
- `@storyboard-os/routing` route builders URL-encode every id segment via `encodeURIComponent` — fixes path-traversal vector (`boardRoute('../admin')`) and id-collision class (F-CI-002)
- `@storyboard-os/routing` ships its first test suite (16 tests for normalization, encoding, traversal vectors, collision class) and runtime `vitest` config (F-CI-003)
- `validateStoryboard` is hardened against null/undefined input, missing `frame.size` / `frame.position`, NaN/Infinity dimensions and positions, duplicate connection ids, self-loops, and duplicate edges. New error codes: `INVALID_STORYBOARD_SHAPE`, `MISSING_FRAME_SIZE`, `MISSING_FRAME_POSITION`, `INVALID_FRAME_DIMENSION`, `INVALID_FRAME_POSITION`, `DUPLICATE_CONNECTION_ID`, `SELF_LOOP_CONNECTION`, `DUPLICATE_CONNECTION_EDGE` (F-CI-004, F-CI-005, F-CI-006, F-CI-013, F-CI-201)
- `StoryboardValidationCode` exported as an open union (`KnownStoryboardValidationCode | (string & {})`) — known codes preserve autocomplete; verticals add their own prefixed codes (F-CI-203)
- `ConnectionLayer` skips rendering connections with non-finite coordinates and emits a single `console.warn` — protects the canvas from poisoning (F-CI-208)

**verticals**
- Cinematic `handoff.ts` now topologically sorts frames before emitting (parity with RPG/Marketing) — out-of-order frame arrays no longer produce out-of-order briefs (F-VR-001)
- Cinematic `validate.ts` returns the shared `StoryboardValidationError` shape (`{code, message, frameId?}`) instead of legacy `{frameId, reason}` — **BREAKING** for consumers of cinematic validation result (F-VR-003)
- Cinematic `BeatStatus` extended with `assetCount`, `shotCount`, `checklistCount`, `testCriteriaCount`, `hasDomainRequirements` (parity with RPG/Marketing); `CinematicReadinessSummary` adds `byFrame: Map` and `readyFraction` (F-VR-004)
- Cinematic level threshold lowered from `>= 4` to `>= 3` and `blocked` rule simplified — matches RPG/Marketing semantics. RPG level derivation also adjusted so empty type-required frames return `blocked` (F-VR-005, F-VR-206)
- Cinematic templates use a module-level monotonic counter for frame + connection ids — two invocations no longer collide (F-VR-006, F-VR-204)
- All cinematic templates set `templateId` on the returned Storyboard (F-VR-007)
- Cinematic `getCinematicBeatStatus` tolerates unknown frame types (defensive `?? []` lookup, returns `draft` with `hasDomainRequirements: false`) (F-VR-202)
- Marketing + RPG `validateStoryboard` guard a non-array `frames` field — return structured error instead of `TypeError` (F-VR-203)
- `getCinematicTemplate` returns `undefined` for unknown ids (parity with RPG/Marketing); `createCinematicStoryboard` retains throw behavior (F-VR-205)

**apps**
- React falsy-zero render bug eliminated across all `?.length || ?.length` conditionals in rpg and marketing apps (F-AP-001, F-AP-008)
- Unit-less `gap: 10` CSS replaced with `gap: 10px` in rpg + marketing handoff pages (F-AP-002, F-AP-003)
- Marketing campaign handoff humanizes blocker enum codes (`no_message_claim` → "Message claim missing") via local `BLOCKER_LABELS` map; restructures `.beat-blocker` inside `.beat-body` (F-AP-004)
- RPG handoff Top-Issues panel + ProjectHandoffPage humanize reason codes via `REASON_LABELS` / `REASON_SHORT_LABELS` (F-AP-101)
- Cinematic FrameInspector humanizes missing-reason codes via `REASON_LABELS` (F-AP-202)
- `projectStorage.writeAll` returns a structured `WriteResult` with `code: 'QUOTA_EXCEEDED' | 'WRITE_FAILED'`; save chip surfaces a red failure state with the error message instead of silently showing "Saved" (F-AP-201)
- React error boundaries wrap each app's canvas component — Konva mount failures show a graceful fallback with a link to the SSG handoff brief instead of a blank page (F-AP-203)

**docs-site**
- `SHIP_GATE.md` corrected: npm publication status now describes the actual `publish.yml` behavior (6 packages publish publicly, provenance now enabled). Duplicate SKIP rows deduped (F-DS-008, F-DS-101, F-DS-104)
- README + handbook test counts updated to 660. `site-config.ts` version badge now reads from root `package.json` dynamically — no future manual update needed (F-DS-102, F-DS-202)
- Handbook `reference.md` documents marketing + cinematic API surface (was rpg-only); RPG connections table notes that core defaults are replaced by verticals (F-DS-013, F-DS-014)
- `SECURITY.md` threat model generalized across all three verticals; new "Per-vertical considerations" subsection flags marketing PII risk (`audienceSegment`, free-text fields) and cinematic IP risk (`dialogue`, `visualDescription`) with operator practices (F-DS-015, F-DS-206)
- `docs/architecture.md` dependency table covers all 3 domain packages + 3 apps; canonical-grep section covers all 3 vertical vocabularies; "Adding a Fourth Vertical" guide includes the connection-type extensibility step (F-DS-010, F-DS-011, F-DS-012)
- 404 page restored (`disable404Route` removed from Starlight config) (F-DS-204)
- New `docs/snapshot-checklist.md` indexes every location holding a snapshot value (test counts, package counts, version badge) with grep + recompute commands (F-DS-201)

**ci-tooling**
- `ci.yml` and `publish.yml` use `pnpm run build:packages` instead of explicit per-package lists — cinematic-domain no longer drifts (F-CT-001, F-DS-009)
- `publish.yml` has workflow-level `permissions: { contents: read, id-token: write }`; every `pnpm publish` step ships `--provenance` (F-CT-002, F-CT-007)
- `publish.yml` is now atomic + re-runnable: each step queries npm before publishing and skips if the version already exists; a summary step prints the per-package status (F-CT-201)
- `publish.yml` validates the `tag` input against `^v[0-9]+\.[0-9]+\.[0-9]+(-.*)?$`, removes the unsafe `v1.0.0` default, and explicitly checks out the resolved tag (F-CT-202)
- `publish.yml` runs `pnpm run build:packages && pnpm test && pnpm build` as a trust-but-verify gate before any publish step (F-CT-203)
- `ci.yml` adds `permissions: { contents: read }`, expands `on.push.paths` to include root config files + `site/**`, sets `timeout-minutes` (F-CT-003, F-CT-005, F-CT-204, F-CT-205)
- Dependabot now tracks the `github-actions` ecosystem (F-CT-207)
- Tag-vs-version consistency check + post-publish smoke verify added to `publish.yml` (F-CT-212, F-CT-215)

### Added (Stage D — Visual Polish)
- `<noscript>` fallback on every canvas page in all 3 apps with a styled card linking to the JS-free handoff brief (F-AP-204)
- CSS-only canvas loading state (per-app accent: rpg purple, marketing green, cinematic cyan) hidden once Konva hydrates (F-AP-205)
- Content-Security-Policy meta tag on every static page across all 3 apps (F-AP-208)
- Universal `:focus-visible` outline for keyboard navigation

### Changed
- Total: 660 tests (was 609), 54 pages, 6 packages, 3 apps
- `StoryboardValidationCode` widened to an open union so verticals can extend with prefixed codes
- `@storyboard-os/cinematic-domain` validation result shape is now structurally compatible with RPG/Marketing — see Breaking notes below

### Breaking
- `@storyboard-os/cinematic-domain`: `CinematicValidationError` and `CinematicValidationResult` are removed; consumers must migrate to `StoryboardValidationError` / `StoryboardValidationResult` re-exported from `@storyboard-os/core`. Codes (`error.reason`) become `error.code` (machine-readable, uppercase snake_case) + `error.message` (human-readable). Frame-id moves from `error.frameId` (unchanged field name) to the same field.
- `@storyboard-os/cinematic-domain`: `CinematicBeatStatus` shape extended with non-optional fields (`assetCount`, `shotCount`, `checklistCount`, `testCriteriaCount`). Code that *constructs* `CinematicBeatStatus` literals (rather than calling `getCinematicBeatStatus`) requires an update; read-only consumers are unaffected.
- `@storyboard-os/cinematic-domain`: `getCinematicTemplate(id)` now returns `undefined` for unknown ids instead of throwing. Use `createCinematicStoryboard(id)` if you want the prior throw-on-unknown behavior.
- `@storyboard-os/core`: error code `INVALID_DIMENSIONS` renamed to `INVALID_FRAME_DIMENSION`. Consumers that switched on the old name need to update.

### Notes
- F-VR-002 (cinematic missing `project.ts`) deferred to a future release — current cinematic-storyboard app is template-only, no project-storage routes.
- README translations refreshed via TranslateGemma 12B (zero API cost).

---

## [1.0.3] — 2026-05-04

### Added

#### Core Hardening 1A — Generic Connection Types

Cinematic Phase 0 exposed a real pressure seam: core's `StoryboardConnectionType` was a fixed union that forced `as any` casts in domains with their own connection grammar. Core now supports domain-specific connection vocabularies as a first-class generic.

- `StoryboardConnection<TConnectionType>` — generic over connection type (default: core's 5-type union)
- `Storyboard<TFrame, TConnection>` — second generic param for domain-owned connection types
- `AnyStoryboardConnection` convenience alias for unspecialized use
- `validateStoryboard()` accepts any connection vocabulary — structural validation only
- Cinematic domain: `CoreConnection<CinematicConnectionType>` — no cast
- Marketing domain: `MarketingConnectionType` + `CoreConnection<MarketingConnectionType>` — no cast
- RPG domain unchanged — uses core defaults
- 6 new core tests proving custom vocabularies validate without casts

### Changed
- Total: 609 tests, 54 pages, 6 packages, 3 apps (was 603)
- Removed `as any` casts: cinematic validate, cinematic canvas, marketing demo-campaign

---

## [1.0.2] — 2026-05-04

### Added

#### Cinematic Phase 0 — Production Storyboard Vertical

Third vertical proving multi-domain architecture. Zero changes to canvas, core, or routing.

**C-0A — Domain Package (80 tests)**
- `@storyboard-os/cinematic-domain` — 9 frame types, camera language (angle/movement/framing), VFX/audio/continuity requirements, 7 cinematic connection types, 3 templates, frame signals, beat status, validation, handoff export, demo trailer sequence
- Frame types: sequence, shot, camera_move, action, dialogue, transition, vfx, audio, edit_beat
- Connection types: sequence, match_cut, cutaway, reaction, transition, continuity, parallel_action, fallback

**C-0B — App Vertical (9 pages)**
- `apps/cinematic-storyboard` — Astro sequence board with cinematic canvas config, frame inspector (camera/VFX/audio/continuity), connection panel with cinematic grammar, production brief handoff page

**C-0C — Production Signal Layer (12 tests)**
- `getSequenceProductionSignals()` — continuity risk, VFX burden, audio burden, camera complexity, duration rollup, blocked shots, production health (green/yellow/red), pressure summary
- App: ProductionSignalPanel with collapsible sections, HealthBadge in header, P keyboard shortcut

**C-0D — Closeout**
- Architecture docs updated with three-vertical proof
- `docs/cinematic-storyboard.md` — product overview with deliberate exclusions
- `docs/cinematic-phase-0-closeout.md` — phase closeout with acceptance gates
- README updated with all three verticals
- Landing page updated with cinematic vertical
- CHANGELOG updated

### Changed
- Total: 603 tests, 54 pages, 6 packages, 3 apps (was 511/45/5/2)

---

## [1.0.1] — 2026-05-04

### Added

#### Marketing Phase 0 — Campaign Implementation Storyboard

Second vertical proving multi-domain architecture. Zero changes to canvas, core, or routing.

**M-0A — Domain Package (124 tests)**
- `@storyboard-os/marketing-domain` — 9 frame types, full content schema, 3 templates, frame signals, beat status, validation, handoff export, demo campaign
- Frame types: audience, message, touchpoint, asset, approval, launch_event, conversion, follow_up, measurement

**M-0B — App Vertical (3 pages)**
- `apps/marketing-storyboard` — Astro campaign board with marketing canvas config, frame inspector, campaign brief handoff

**M-0C — Launch Readiness Signal Layer (19 tests)**
- `getCampaignLaunchReadiness()` — overall launch readiness with level, critical path, and blockers
- `getCampaignCriticalPath()` — longest path to launch_event via topological sort
- `getApprovalGateSignals()` — per-approval: status, blocks-launch flag, requirements presence
- `getMeasurementLoopSignals()` — per-measurement: metrics, incoming/outgoing connections, loop detection
- App: launch readiness badge in header, CRITICAL badge on critical-path frames, launch blockers panel

**M-0D — Closeout**
- Architecture docs updated with multi-vertical proof
- `docs/marketing-storyboard.md` — product overview
- `docs/marketing-phase-0-closeout.md` — phase closeout with acceptance gates
- README updated with both verticals

#### Infrastructure
- Starlight handbook: 5 pages (index, getting-started, authoring workflow, architecture, reference) with Pagefind search
- Translations: 35 README files across 7 languages (ja, zh, es, fr, hi, it, pt-BR) via TranslateGemma 12B
- Landing page: handbook CTA connected, version badge updated

### Fixed
- Landing page secondaryCta restored to `#features` (was accidentally overwritten with handbook link)
- Ollama model path updated from stale F:\AI-Models to E:\OpenWebUI\models

---

## Phase 2 — Durable Local Authoring

_Completed 2026-05-04_

Phase 2 turns rpg-storyboard from a read-only preview vertical into a durable local authoring workflow. Designers can create projects from templates, rearrange boards, edit beat specs, track implementation and test progress, and regenerate handoffs from saved project state.

### 2E — Project Handoff from Saved State · `aff6add`

Domain:
- `generateProjectHandoff(project)` — `ProjectHandoff` with project identity, edited beat content, readiness summary, and per-beat checklist/test-criterion completion state. Delegates beat ordering and spec extraction to `generateHandoff`, overlays progress from `getFrameProgress`.
- `generateProjectMarkdown(handoff)` — developer-readable Markdown with `[x]`/`[ ]` progress markers per item; includes project ID, template provenance, progress counts header.
- `ProjectHandoffBeat`, `ProjectHandoff` types — extend the quest handoff shape with project metadata and progress overlays.
- 18 new tests in `handoff.test.ts`: metadata, edited content propagation, progress without spec mutation, Markdown rendering.

App:
- `ProjectHandoffPage.tsx` — client-only React page for `/projects/handoff?id=`. Reads `?id=`, calls `getProject`, calls `generateProjectHandoff`, renders sticky topbar, hero, progress summary, readiness summary, beat cards with per-item completion visuals, and spec issues. Download buttons for Markdown and JSON.
- `/projects/handoff` Astro shell — static wrapper for the client-only page.
- `StoryboardCanvas.tsx` — replaced `showHandoff: boolean` with `handoffHref: string`. Template boards default to `/storyboards/${id}/handoff`; project boards pass `/projects/handoff?id=${project.id}`.
- `ProjectBoard.tsx` — passes `handoffHref` instead of `showHandoff`.

### 2D — Checklist / Progress Persistence · `7fdf39a`

Domain:
- `FrameProgress`, `ProjectProgress`, `ProjectProgressSummary` types — progress stored as `Record<string, boolean>` keyed by string index, entirely separate from spec content.
- `setChecklistItemComplete(project, frameId, index, complete)` — returns updated project without touching `implementationChecklist` spec strings.
- `setTestCriterionComplete(project, frameId, index, complete)` — same invariant for test criteria.
- `getFrameProgress(project, frameId)` — returns frame completion state (safe: returns empty record if no progress yet).
- `getProjectProgress(project)` — returns `ProjectProgressSummary` with `totalChecklist`, `doneChecklist`, `totalTests`, `doneTests` across all frames.
- `createProject` now initializes `progress: { frames: {} }`.
- 13 new tests in `project.test.ts`.

App:
- `projectStorage.ts` — `migrate(project)` backfills `progress: { frames: {} }` on projects saved before 2D. Called on every `readAll()`.
- `FrameInspector.tsx` — `ProgressChecklist` component renders interactive checkboxes per item; checked items show ✓ and strikethrough; header shows X/Y count.
- `StoryboardCanvas.tsx` — `ProgressCounts` component in header shows checklist and test completion counts. Passes `frameProgress`, `onChecklistChange`, `onTestCriterionChange` to inspector.
- `ProjectBoard.tsx` — `handleProgressChange` calls `setChecklistItemComplete` or `setTestCriterionComplete` → `persistAndNotify`.

### 2C — Editable Beat Content · `71bb708`

Domain:
- `FrameBasicsPatch` type — optional `title` and `summary` for non-destructive edits.
- `updateFrameBasics(project, frameId, patch)` — applies title/summary patch without touching content.
- `updateFrameContent(project, frameId, content)` — applies a `Partial<FrameContent>` patch (merge, not replace).
- 14 new tests in `project.test.ts`.

App:
- `BeatEditPanel.tsx` — inline edit form: one textarea per content field, array fields stored as one-per-line strings, `arrToLines`/`linesToArr` helpers, Save/Cancel buttons.
- `FrameInspector.tsx` — `onEditClick` prop; "Edit Beat ✎" button when provided; "Open Frame Page →" demotes to secondary style.
- `StoryboardCanvas.tsx` — `editingFrameId` state; shows `BeatEditPanel` when editing, `FrameInspector` otherwise; `onFrameContentChange` prop.
- `ProjectBoard.tsx` — `handleFrameContentChange` applies `updateFrameBasics` then `updateFrameContent` → `persistAndNotify`.

### 2B — Persistent Board Positions · `689563e`

- `updateFramePosition(project, frameId, position)` — pure domain helper; returns updated project with new `{x, y}`.
- `ProjectBoard.tsx` — `handlePositionChange` wired to `onFramePositionChange`; calls `updateFramePosition` → `persistAndNotify`.
- Save status chip ("Saved ✓", 2s auto-dismiss) in `StoryboardCanvas` header.
- `projectRef` pattern — mutable ref mirrors latest project; stale-closure-free callbacks.

### 2A — Project Creation from Templates · `d906417`

- `createProject(input)` — creates `RpgStoryboardProject` with `id`, `title`, `description`, `sourceTemplateId`, `storyboard` (from template), `progress: { frames: {} }`, `createdAt`/`updatedAt`.
- `RpgStoryboardProject`, `CreateProjectInput`, `FramePosition`, `FrameBasicsPatch`, `FrameProgress`, `ProjectProgress`, `ProjectProgressSummary` types.
- `projectStorage.ts` — `saveProject`, `getProject`, `listProjects`, `deleteProject` over `localStorage`, with `migrate()` for backward compat.
- `/projects` page — project list with "New Project" flow: template picker modal → `createProject` → `saveProject` → redirect to board.
- `/projects/board` page — `ProjectBoard.tsx` loads project by `?id=`, renders `StoryboardCanvas` with project storyboard.
- `/projects/handoff` page — client-only shell for handoff view (wired in 2E).

---

## Phase 1 — RPG Storyboard Spine

_Completed 2026-05-04_

Storyboard OS now has a reusable storyboard platform spine and one production-grade vertical: rpg-storyboard. The vertical supports RPG video game quest authoring through visual boards, game-state signal, readiness status, implementation handoff, domain templates, and usable board navigation.

### 1E — Board Operations · `170efed`

Canvas package:
- `viewport.ts` — pure math for zoom/pan/fit: `ViewState`, `fitViewToFrames`, `centerOnFrame`, `zoomAtPoint`, `zoomFromCenter`, `clampScale` (27 new tests)
- `StoryboardCanvas` — `forwardRef` exposing `ViewportHandle` (`fitToFrames`, `resetView`, `zoomIn`, `zoomOut`, `centerOnFrame`, `getScale`)
- `ResizeObserver`-based container sizing — canvas fills parent, no explicit `width`/`height` props
- Manual background-drag pan — `e.target !== stage` guard prevents conflict with frame-card dragging
- Ctrl/Cmd + scroll wheel → zoom at cursor; plain scroll → pan; `autoFit` prop
- Exports: `ViewState`, `ViewportHandle`, `DEFAULT_VIEW_STATE`

App:
- `ViewControls` — Fit / 1:1 / − / scale% / + overlay in canvas lower-right corner
- Keyboard shortcuts: `F` fit, `0` reset, `+`/`=` zoom in, `−` zoom out, `Escape` deselect
- `CANVAS_WIDTH`/`CANVAS_HEIGHT` removed — canvas fills its container

### 1D — Template Gallery · `a43a612`

- `/templates` gallery — three RPG template cards with beat-type sequences, production rationale, beat count, Preview Board / Preview Handoff CTAs
- Landing page (`/`) — entry cards for Tollhouse Ledger and Templates; product description
- `templatePreviews.ts` — stable template storyboard IDs shared across board, frame, and handoff routes
- `getStaticPaths()` expanded to include template preview storyboards (38 pages total, up from 10)

### 1C — Quest Handoff Export · `43ccc24`

- `generateHandoff(storyboard)` — `QuestHandoff` with beats in topological order (Kahn's algorithm, cycle-safe)
- `generateMarkdown(handoff)` — developer-readable Markdown with checkboxes, state changes, player text, spec-issues section
- `/storyboards/[id]/handoff` Astro page — SSG rendered, Markdown + JSON download buttons
- 39 new tests in `handoff.test.ts`

### 1B — Implementation Readiness · `1021cb9`

- `getBeatStatus(frame)` — `BeatStatusLevel` (`ready | partial | draft | blocked`), missing reasons, coverage counts
- `getStoryboardReadiness(storyboard)` — board-level counts and `readyFraction`
- `BLOCKING_REASONS` — `ReadonlySet<MissingSpecReason>` for domain violation classification
- Board header: readiness count chips (non-zero levels only)
- Frame inspector: status chip, coverage stats, blockers vs. spec gaps
- 55 new tests in `beatStatus.test.ts`

### 1A — Branch + State Visibility · `405c4ee`

- `getFrameSignal(frame)` — domain helper: `stateChangeSummary`, `branchConditionSummary`, readiness, spec flags
- `getFrameBadges(frame)` — `FrameBadgeDescriptor[]`: `STATE` (blue) and `SPEC`/`PARTIAL`/`DRAFT` badges
- `CanvasBadge` type added to `@storyboard-os/canvas` — rendered without RPG knowledge
- `strokeWidth` per connection type — heavier strokes for game-state branches
- Connection click-to-select + `ConnectionPanel`
- 36 new tests in `frameSignals.test.ts`

---

## Phase 0M — Monorepo Migration

_Completed before Phase 1_

Extracted the reusable platform layer into `@storyboard-os/*` packages. The RPG authoring proof stayed intact at every step.

Packages created: `@storyboard-os/core`, `@storyboard-os/rpg-domain`, `@storyboard-os/canvas`, `@storyboard-os/routing`.

138 tests passing · 10 pages built.

---

## Phase 0R — Repair and Re-Anchor

_Completed before 0M_

All 8 Tollhouse Ledger frames given specific flag names, asset lists, and test criteria. Templates rebuilt to generate game-state-aware boards with `requiredAssets`, `testCriteria`, `stateChanges` on every appropriate frame. Tabletop-drift terminology removed and blocked by validator.

69 tests passing.

---

## Phase 0A–0F — RPG Authoring Proof

_Initial build_

Canvas renders frames and connections. Beat pages carry implementation-spec content. Three templates pass structural validation. Tollhouse Ledger demo quest implemented (8 beats, two consequence branches).

45 tests passing · 10 pages built.

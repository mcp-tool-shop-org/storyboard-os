# @storyboard-os/storage

Domain-agnostic browser persistence for Storyboard OS verticals — IndexedDB with a serialized async write queue, synchronous in-memory cache, zero-data-loss `localStorage` migration, schema versioning, corrupt-record quarantine, and lossless **Project Pack** (`.storyboard.json`) import/export.

## Design Boundaries

- **Zero runtime dependencies.** No imports from `@storyboard-os/core`, `@storyboard-os/canvas`, `@storyboard-os/routing`, or any `*-domain` package.
- **Isolated per-vertical namespaces.** Each vertical configures its own `dbName` (`rpg-sb`, `marketing-sb`, `cinematic-sb`) and domain tag (`rpg`, `marketing`, `cinematic`).
- **C4 Authority Boundary (Project Pack vs. Handoff):**
  - **Project Pack (`.storyboard.json`)** carries `kind: "storyboard-project-pack"` and `schemaVersion` — the editable, lossless backup/restore envelope for an authored project (including progress state).
  - **Handoff JSON** carries `formatVersion` (`1` for RPG/Marketing, `3` for Cinematic) — a one-way, Kahn-sorted downstream deliverable. Passing a `formatVersion` handoff file to `parseProjectPack` is rejected with a structured `HANDOFF_NOT_PROJECT_PACK` `ReadWarning`.

## Key Exports

- `createProjectStore(options)` — parameterized store factory with `hydrate()`, `listProjects()`, `getProject()`, `saveProject()`, `saveProjectAsync()`, `deleteProject()`, `deleteProjectAsync()`, `flush()`, `getLastReadWarning()`, `getRawStoreBlob()`, `getRawStoreBlobAsync()`, `exportProjectPack()`, and `importProjectPack()`.
- `exportProjectPack`, `serializeProjectPackJson`, `parseProjectPack`, `isHandoffDocument`, `projectPackFilename` — pure, no-throw Project Pack serialization and validation seawall.
- `isValidStoredFrame`, `isValidStoredConnection`, `isValidSingleBoardProject`, `isValidMultiBoardProject`, `softSanitizeStoredFrame`, `softSanitizeSingleBoardProject`, `softSanitizeMultiBoardProject`, `isQuotaError` — reusable structural guards.

## Trust Model

Local-only browser persistence (`IndexedDB`, with automatic `localStorage` fallback when `IndexedDB` is unavailable and one-time non-destructive migration from a legacy `localStorage` key). Zero network calls, zero telemetry, zero server dependencies.

# Operator Playbook

> Single runbook for releasing, extending, and recovering Storyboard OS.
> Companion to the [handbook](../site/src/content/docs/handbook/index.md) and
> [architecture](../site/src/content/docs/handbook/architecture.md) pages.
> Closed roadmap §3 (F-DS-205) — 2026-09-14.

Four verticals ship today: **rpg-storyboard**, **marketing-storyboard**,
**cinematic-storyboard**, and **screenplay-storyboard**. All four persist
projects locally in isolated IndexedDB stores (`rpg-sb`, `marketing-sb`,
`cinematic-sb`, `screenplay-sb`) via `@storyboard-os/storage` with lossless
`.storyboard.json` Project Packs, shared `TopologyToolbar` + 50-step Undo/Redo,
and browser `PatchReviewDrawer` collaboration with `@storyboard-os/sidecar` and
`@storyboard-os/mcp` — while static SSG reference routes remain zero-storage.

---

## 1. Add a new vertical

Do not import from existing domain packages. Reuse `@storyboard-os/core`,
`@storyboard-os/canvas`, `@storyboard-os/routing`, `@storyboard-os/storage`,
and private `@storyboard-os/app-shell`. Worked pattern: marketing, cinematic,
and screenplay each shipped with zero cross-domain imports.

### Checklist

1. **Domain package** — `packages/<name>-storyboard-domain/`
   - Frame type union + content schema on `@storyboard-os/core` generics
   - Own connection vocabulary (`StoryboardConnection<YourConnectionType>`) —
     replace core defaults; do not extend RPG’s set
   - Templates, validation, beat/readiness signals, handoff generators
   - At least one demo board fixture
   - Unit tests; `package.json` `files` includes `dist`, `README.md`, `LICENSE`
2. **App shell** — `apps/<name>-storyboard/`
   - Astro SSG app; pass a vertical-specific `StoryboardCanvasConfig`
   - Frame inspector reading *this* domain’s content fields
   - Board + handoff routes (pick a base path: `/campaigns`, `/sequences`, …)
   - `createStoryboardRoutes({ storyboardBasePath: '…' })` from routing
   - ErrorBoundary + noscript fallback (copy an existing app’s pattern)
3. **Workspace wiring**
   - Add to `pnpm-workspace.yaml` / root scripts (`dev:<name>`, build chain)
   - Root `verify` must typecheck, test, and build the new app
4. **Docs / site**
   - Handbook index + getting-started first-run path
   - Architecture package map + dependency rules row
   - `site/src/site-config.ts` feature blurb if the landing claims three verticals
   - CHANGELOG entry; bump only if you publish packages
5. **Publish surface** (if the domain is public npm)
   - Add a `pnpm publish` step to `.github/workflows/publish.yml`
   - Keep `engines.node` at `>=22.13.0`

### Non-goals for a Phase-0 vertical

Durable `localStorage` projects are **not** required to prove a vertical.
RPG has them; marketing/cinematic Phase 0 shipped as static boards + handoff.
Cinematic grouping is a **playlist / reel** (ordered sequence ids, optional take
labels, SSG-loaded) — not an RPG-parity project store. Roadmap §1. Do not add
`/projects` or `projectStorage` to cinematic to "catch up."

---

## 2. Patch / minor release sequence

Order is load-bearing. Translations must land **before** tag and publish so the
GitHub release commit is not stuck with stale README locales.

1. Land product + English docs (README, CHANGELOG, handbook, SECURITY as needed).
2. Bump versions in root and every published `packages/*/package.json` together.
3. Run `pnpm verify` (packages build + typecheck + tests + app builds).
4. **Refresh translations** (polyglot pass) for `README.md` → `README.*.md`.
   Stage English + translated READMEs in the **same** release commit.
5. Commit with org noreply author. Do not put personal mailboxes, home paths,
   or live endpoints in tracked files.
6. Tag `vX.Y.Z` matching `packages/storyboard-core/package.json` version.
7. Push commit + tag; create the GitHub release (`gh release create` or UI).
8. Publish is triggered by `push` tag `v*` or `release: published` in
   `publish.yml` (ten `@storyboard-os/*` packages in topological tier order
   with `--provenance` OIDC Trusted Publishing, followed by post-publish npm
   propagation smoke verification and Official MCP Registry `mcp-publisher`
   publication of `packages/storyboard-mcp/server.json`). Confirm each package
   version appears on npm and in the MCP Registry.

### New-package npm bootstrap (before first OIDC tag)

When introducing brand-new `@storyboard-os/*` packages (as `v1.6.0` did for
`@storyboard-os/screenplay-domain`, `@storyboard-os/sidecar`, and
`@storyboard-os/mcp`), npm requires each package name to exist before OIDC
Trusted Publishing can be bound on npmjs.com:

1. Reserve each new name with a minimal `0.0.0` placeholder outside this repo
   (`npm publish --access public`).
2. On `https://www.npmjs.com/package/<name>/access`, configure Trusted
   Publishing pointing at org `mcp-tool-shop-org`, repo `storyboard-os`,
   workflow `publish.yml`, environment `npm-publish`.
3. Only **then** push the release tag `vX.Y.Z` so `publish.yml` publishes
   cleanly via OIDC with SLSA v1 provenance.

### Version policy quick reference

| Change | Bump | Notes |
|--------|------|--------|
| Bugfix, docs, packaging hygiene | patch | e.g. 1.2.1 LICENSE-in-tarball |
| Additive API / new vertical package | minor | no breaking type removals |
| Remove / rename exported types or error codes | major (or clearly documented breaking minor only when intentional) | see §4 |

---

## 3. Publish failure — rerun protocol

`publish.yml` is **atomic per package step** and **re-runnable**:

- Trigger: `release: published` **or** `workflow_dispatch` with required `tag`
  input (e.g. `v1.2.1`). No default tag — prevents accidental republish.
- Concurrency group serializes runs; `cancel-in-progress: false` so a mid-publish
  cancel cannot leave a partial set.
- Each package step checks `pnpm view @storyboard-os/<pkg>@$VERSION` and
  **skips** if that version already exists on npm.

### If a run fails halfway

1. Read the Actions log: note which package step failed and whether earlier
   packages already published.
2. Fix the underlying issue on a new commit if the tagged tree itself is wrong
   (wrong `files`, missing LICENSE, verify failure). You cannot mutate an
   immutable npm version — bump patch if the tarball content must change.
3. If the tag tree is good and the failure was transient (network, registry):
   re-run via **workflow_dispatch** with the same `tag`. Already-published
   packages skip; remaining packages publish.
4. Do not delete and recreate a GitHub release tag lightly — prefer dispatch
   rerun against the existing tag.

### Preflight the operator should confirm

- Tag matches core version (`v` + `packages/storyboard-core` version).
- `pnpm verify` was green on that commit.
- npm provenance / `id-token: write` permission still present on the workflow.

---

## 4. Breaking-change coordination

Use the cinematic-domain v1.1.0 changes as the worked example:

- Removed `CinematicValidationError` / `CinematicValidationResult` shape —
  consumers moved from `error.reason` to `error.code` + `error.message`.
- Extended `CinematicBeatStatus` with new non-optional fields — literal
  constructors broke; read-only callers were fine.
- `getCinematicTemplate(unknownId)` returned `undefined` instead of throw.
- Core renamed `INVALID_DIMENSIONS` → `INVALID_FRAME_DIMENSION`.

### Before merging a breaking surface

1. List every removed or renamed export in CHANGELOG under a **BREAKING** subhead.
2. Prefer additive evolution (`code` alongside deprecated `reason`) for one
   minor when external consumers exist; remove in the next major.
3. Grep apps + packages in-repo for call sites; fix in the same PR.
4. Update handbook Reference / vertical docs in the same commit as the API change.
5. Roadmap §7-style “consumer migration notes” if the change spans packages.
6. Tag messaging: say what breaks in the GitHub release body, not only in git history.

### Connection / frame-type extension (non-breaking when additive)

- Add a frame or connection **type string** inside one domain → minor, update
  that domain’s canvas config + validation + tests.
- Do **not** add domain vocabulary to `@storyboard-os/core`.
- Do **not** share connection enums across domains; each vertical owns its grammar.

---

## 5. Browser store recovery (IndexedDB, localStorage fallback & Project Packs)

**Applies to all four verticals** via `@storyboard-os/storage`:
- `apps/rpg-storyboard`: IndexedDB `rpg-sb` (one-time non-destructive migration from legacy `localStorage['rpg-sb:projects']`; legacy key retained + marked `rpg-sb:projects:migrated` for rollback)
- `apps/marketing-storyboard`: IndexedDB `marketing-sb` (fallback key `marketing-sb:projects`)
- `apps/cinematic-storyboard`: IndexedDB `cinematic-sb` (fallback key `cinematic-sb:projects`)
- `apps/screenplay-storyboard`: IndexedDB `screenplay-sb` (fallback key `screenplay-sb:projects`)

Envelope shape: `{ schemaVersion, projects[] }` (`CURRENT_SCHEMA_VERSION` = 1) stored under object store `'store'`, key `'envelope'`. Static SSG demo routes (`/storyboards/*`, `/campaigns/*`, `/sequences/*`, `/reels/*`, `/scenes/*`) never touch browser storage.

Public API: `hydrate`, `listProjects`, `getProject`, `saveProjectAsync`, `deleteProjectAsync`, `getLastReadWarning`, `importProjectPack`, `exportProjectPack`. Writes return `WriteResult`; reads and imports may emit a `ReadWarning`.

### QUOTA_EXCEEDED

**Symptom:** Save chip / create-project form shows a quota failure; `WriteResult`
`code: 'QUOTA_EXCEEDED'`.

**Cause:** Origin storage quota reached (IndexedDB permits hundreds of MB, while
`localStorage` fallback caps around ~5–10 MB), or private-mode restrictions.

**Recovery:**

1. Open `/projects`, export lossless Project Packs (`.storyboard.json`) for projects you want to archive, and delete projects you no longer need.
2. In DevTools → Application → IndexedDB → origin (or Local Storage when on fallback), inspect `rpg-sb` / `marketing-sb` / `cinematic-sb` or clear unused site data.
3. Retry save. In restricted private-browsing profiles that refuse all storage writes, use a standard browser profile and back up via Project Pack export.

### NEWER_SCHEMA

**Symptom:** Banner / `getLastReadWarning().code === 'NEWER_SCHEMA'` after
opening an older deploy against data written by a newer build.

**Behavior:** Records return best-effort; the raw store is **not** downgraded
or wiped. Soft-sanitization drops only crash-shaped frames/connections.

**Recovery:**

1. Prefer reopening the **newer** deploy that wrote the store.
2. Do not manually edit `schemaVersion` downward in DevTools.
3. If you must stay on the older build: export Project Packs from the newer build before making edits on an older build.

### Corrupt store / dropped records / handoff import warning

| Warning | Meaning | Recovery |
|---------|---------|----------|
| `STORE_UNREADABLE` | Root envelope unusable (not array, not `{ schemaVersion, projects }`). Storage left untouched and writes refused (`STORE_CORRUPT`). | Click **Download raw storage blob** on `/projects`, then clear the affected IndexedDB database (`rpg-sb`, `marketing-sb`, or `cinematic-sb`) in DevTools → Application → IndexedDB and re-import your `.storyboard.json` Project Packs. |
| `RECORDS_DROPPED` | Some records failed validation; omitted from the list but still in storage. | Note `dropped` count. Valid projects still load. Export each good project via **Export Pack** (`.storyboard.json`), clear the database, and re-import cleanly. |
| `HANDOFF_NOT_PROJECT_PACK` | User uploaded a downstream `formatVersion` Handoff JSON (`formatVersion: 1` RPG/Marketing/Screenplay or `formatVersion: 3` Cinematic) into the Project Pack importer. | Handoff briefs are one-way deliverables (C4). Use **Export Pack** / **Save Pack** (`.storyboard.json`, carrying `schemaVersion`) to transfer editable projects across browsers or pass packs to `@storyboard-os/sidecar`. |
| `PATCH_PROPOSAL_REQUIRES_REVIEW` | User uploaded a `.storyboard-patch.json` Contrastive Patch Proposal into the Project Pack importer. | Patch proposals cannot overwrite a project silently (Feature Pass C3). Open the project board and click **Review Patch** to compare Variant A/B/C side-by-side and commit one variant onto the 50-step Undo stack. |

**Dev signal:** `[projectStorage]` / `[marketingProjectStorage]` / `[cinematicProjectStorage]` / `[screenplayProjectStorage]` `console.warn` lines fire on drop / unreadable / migration / newer-schema.

### Safe operator habits

- Export lossless **Project Packs (`.storyboard.json`)** from `/projects` as your portable backup across machines and browsers (separate from downstream `formatVersion` handoff briefs).
- After a major browser clear or profile switch, re-import your `.storyboard.json` Project Packs on `/projects`.
- Never commit or paste raw storage dumps or exported Project Packs containing unpublished IP, CRM segments, or NDA scripts into public repos or issues (see `SECURITY.md`).

---

## 6. Day-to-day commands

```bash
pnpm install
pnpm dev              # RPG app
pnpm dev:marketing    # marketing app
pnpm dev:cinematic    # cinematic app
pnpm dev:screenplay   # screenplay app
pnpm verify           # ship gate: SPDX + docs-commands + build packages + versions + pack:smoke + check + test + build apps
```

### Local Sidecar CLI & MCP Server (`@storyboard-os/sidecar` & `@storyboard-os/mcp`)

```bash
# Inspect / validate / compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar validate ./pack.storyboard.json --json
npx @storyboard-os/sidecar signals ./pack.storyboard.json --json

# Write a compiled Fountain script or contrastive patch proposal (explicit --allow-write)
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fountain --out ./script.fountain --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards
```

Requirements: **Node ≥ 22.13**, pnpm ≥ 11. Workspace pin: `packageManager` `pnpm@11.4.0` (same pin as CI `publish.yml`).

First-run paths for each vertical: handbook
[Getting Started](../site/src/content/docs/handbook/getting-started.md) and
[Sidecar CLI & MCP Server](../site/src/content/docs/handbook/sidecar-and-mcp.md).

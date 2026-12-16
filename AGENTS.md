# AGENTS.md — Storyboard OS

Agent operating contract for `mcp-tool-shop-org/storyboard-os` (Node `>=22.13.0`, `pnpm@11.4.0`).

## Verification Gates

Run before opening or merging any pull request:

```bash
pnpm install --frozen-lockfile
pnpm run verify
pnpm --filter site build && pnpm run check:site-dist
npx --yes @dogfood-lab/atlas@1.28.0 check
```

Additional CI gates: `pnpm peers check`, `pnpm audit --audit-level=moderate`, `pnpm run check:versions`, `pnpm run check:docs-commands`, `COVERAGE_LEG=true pnpm -r test`, and `pnpm --filter site exec site-theme front-door verify --out ..`.

## Workspace Tiers & Isolation

Boundaries are enforced by `atlas/boundaries.yaml` (`atlas map && atlas check` whenever files are added or moved):

- **Tier 0 (zero runtime deps, published):** `packages/storyboard-core`, `packages/storyboard-routing`, `packages/storyboard-storage`. Never import domain, canvas, or app code.
- **Tier 1 (published):** `packages/storyboard-canvas` (`react`, `react-konva`, `konva` peers only); `packages/rpg-storyboard-domain`, `packages/marketing-storyboard-domain`, `packages/cinematic-storyboard-domain`, `packages/screenplay-storyboard-domain` (import `@storyboard-os/core` only; never import sibling domains).
- **Tier 1.5 (private internal workspace):** `packages/storyboard-app-shell` (`"private": true`; imports Tier-0 + `canvas` + `react` only; never published to npm, never imported by published packages).
- **Tier 2 — Browser plane (private static apps & docs):** `apps/rpg-storyboard`, `apps/marketing-storyboard`, `apps/cinematic-storyboard`, `apps/screenplay-storyboard`, `site`. Never import across verticals or from Node CLI/MCP packages.
- **Tier 2 — Node local filesystem plane (published):** `packages/storyboard-sidecar` (zero external npm deps, `WorkspaceSandbox`, `"types": ["node"]`), `packages/storyboard-mcp` (`@modelcontextprotocol/server` + `zod` stdio-only v2 server, `"types": ["node"]`). Never import `canvas`, `routing`, `app-shell`, `react`, or `konva`.

## Non-Negotiable Invariants

- **C2 (Card vs. Inspector):** Konva cards display only type badge, title, one implementable line, and readiness/signal chips. Full specs live in inspectors and edit panels. Patch proposals enforce title `<=80` and summary `<=140` single-line limits (`C2_CARD_PROSE_VIOLATION`).
- **C3 (No AI Auto-Wire):** Never silently generate or rewire frames or connections without an explicit author commit. `@storyboard-os/mcp` exposes zero pack-mutating tools; contrastive `.storyboard-patch.json` proposals (`2..4` distinct variants) are reviewed side-by-side and committed onto the 50-step Undo stack by a human in `PatchReviewDrawer`.
- **C4 (Pack vs. Handoff Seawall):** Lossless `.storyboard.json` Project Packs (`schemaVersion: 1`) are strictly separate from one-way downstream Handoff JSON (`formatVersion: 1 | 3`) and `.storyboard-patch.json` Contrastive Patch Proposals (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Engine-native formats (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON, Fountain `.fountain`, Final Draft `.fdx`) are downstream compile adapters only.
- **Zero Egress & Plain-Text Rendering:** Every vertical `.astro` page must preserve strict `<meta http-equiv="Content-Security-Policy">` (`connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`). Never render authored spec strings as raw HTML. Browser ↔ Sidecar/MCP collaboration uses local files only (progressive `FileSystemFileHandle` / `<input type="file">`).
- **No-Throw Seawalls:** Validators, parsers, and storage readers accept untrusted input and return structured results/warnings without throwing uncaught exceptions.
- **Licensing, Coverage & DCO:** Stamp new `.ts`/`.tsx`/`.astro` files via `node .github/scripts/check-spdx.mjs --write`, preserve `>=80%` branch / `>=90%` statement V8 coverage on package `.ts` modules (`>=80%` branches on app `src/lib/**/*.ts`), and sign commits with `git commit -s`.

## Reference Docs

- Architecture & dependency rules: [`docs/architecture.md`](docs/architecture.md)
- Release & store recovery runbook: [`docs/operator-playbook.md`](docs/operator-playbook.md)
- Contribution, DCO & test policy: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Security assurance case & provenance verification: [`SECURITY.md`](SECURITY.md)
- Governance & continuity: [`GOVERNANCE.md`](GOVERNANCE.md)
- Roadmap & non-goals: [`ROADMAP.md`](ROADMAP.md)

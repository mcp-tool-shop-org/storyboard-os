# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| `1.8.x` (current) | Yes |
| `1.0.x` – `1.7.x` | Security fixes ship on the latest `1.x` minor line |

## Reporting a Vulnerability

**Report privately:** Open a [GitHub Security Advisory](https://github.com/mcp-tool-shop-org/storyboard-os/security/advisories/new) via GitHub Private Vulnerability Reporting (sole supported intake channel).

Please include:
- Description of the vulnerability
- Steps to reproduce (or proof-of-concept payload / `.storyboard.json` file)
- Version(s) and package(s)/vertical(s) affected
- Potential impact

### Vulnerability Response Process & SLAs

| Action | Target / SLA |
|--------|--------------|
| Initial acknowledgement | **<= 48 hours** |
| Severity assessment & triage | **<= 7 days** |
| Initial substantive response & remediation plan | **<= 14 days** |
| Public fix release | **<= 30 days** target (**<= 60 days** maximum SLA for multi-package remediations) |
| Coordinated disclosure window | Up to 90 days from initial report |

### Reporter Credit

We publicly credit security researchers and reporters by name or handle in the GitHub Security Advisory, GitHub Release notes, and `CHANGELOG.md` once a fix is published — unless the reporter requests anonymity, in which case we keep their identity strictly confidential.

---

## Trust Model

Storyboard OS operates across **two strictly isolated local planes** with zero network egress and zero telemetry:

1. **Browser plane (`connect-src 'none'` CSP):** four static vertical apps — `rpg-storyboard`, `marketing-storyboard`, `cinematic-storyboard`, and `screenplay-storyboard`. No server, no accounts, no network calls after initial page load.
2. **Node local filesystem plane (`@storyboard-os/sidecar` & `@storyboard-os/mcp`):** local CLI (`storyboard-os`) and stdio-only MCP v2 server (`storyboard-os-mcp`) confined strictly to `--workspace` via `WorkspaceSandbox` (`fs.realpath` confinement), read-only by default (`--allow-write` opt-in), with **zero pack-mutating MCP tool** in code (Feature Pass C3). Browser ↔ CLI/MCP collaboration happens strictly through local `.storyboard.json` Project Packs and `.storyboard-patch.json` Contrastive Patch Proposals (progressive `FileSystemFileHandle` or `<input type="file">`), never through localhost sockets.

**Isolated per-vertical browser persistence (`@storyboard-os/storage`):**

| Vertical | Authoring store (`/projects`) | Static reference routes (zero storage) | Data in browser |
|----------|-------------------------------|----------------------------------------|-----------------|
| **rpg-storyboard** | IndexedDB `rpg-sb` (one-time non-destructive migration from `localStorage` key `rpg-sb:projects`) | `/storyboards/*`, `/templates` | Quest titles, beat specs, board positions, checklist/test progress, designer notes, player-visible text |
| **marketing-storyboard** | IndexedDB `marketing-sb` (fallback key `marketing-sb:projects`) | `/campaigns/*` | Campaign titles, beat specs, audience/channel/approval/metrics fields, board positions, checklist/test progress |
| **cinematic-storyboard** | IndexedDB `cinematic-sb` (fallback key `cinematic-sb:projects`) | `/sequences/*`, `/reels/demo-launch-reel` | Multi-sequence projects (`storyboards[]`), ordered custom reel playlist (`reelSequenceIds`), structured camera/VFX/audio/continuity shot specs, board positions, checklist/test progress |
| **screenplay-storyboard** | IndexedDB `screenplay-sb` (fallback key `screenplay-sb:projects`) | `/scenes/*`, `/templates` | Screenplay titles, sluglines, scene action, dialogue blocks (including dual dialogue), page eighths, setup/payoff links, board positions, checklist/test progress |

Each vertical stores projects in its own isolated IndexedDB database and validates its domain tag on Project Pack (`.storyboard.json`) import. Static SSG demo and template routes never read or write browser storage.

- **Data NOT touched (both planes):** No credentials, no authentication tokens, no payment information, no personal information beyond what an operator types into editable project fields or authors into local files. No project data is ever uploaded.
- **Network requests:** None at runtime in any browser vertical (`<meta http-equiv="Content-Security-Policy" ... connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'>` on all 33 `.astro` pages) and none in `@storyboard-os/sidecar` or `@storyboard-os/mcp` (stdio transport only, `openWorldHint: false`).
- **Permissions required:** Browser `IndexedDB` (with automatic `localStorage` fallback) to persist user-authored projects under `/projects`; optional user-initiated `showOpenFilePicker` / `showSaveFilePicker` / `showDirectoryPicker` (`Link Folder` single-flight `1500 ms` local live-watch with `2 MB` patch ceiling, post-close `selfWriteLedger`, and `visibilitychange` pause in Chromium secure contexts) or `<input type="file">` / Blob download for `.storyboard.json` and `.storyboard-patch.json` files. CLI and MCP processes access only files inside `--workspace` (read-only by default; writes require explicit `--allow-write`, overwrites require `--allow-overwrite`).
- **No telemetry:** Nothing is collected or transmitted by any vertical, CLI command, or MCP server tool.

---

## Security Assurance Case

The table below maps Storyboard OS's primary security claims and trust boundaries directly to implemented controls and continuous verification evidence (satisfying OpenSSF Best Practices **`[assurance_case]`**):

| Security Claim | Threat / Trust Boundary | Implemented Controls | Automated Verification Evidence |
|---|---|---|---|
| **Zero runtime network egress (both planes)** | Untrusted authored data exfiltrated via fetch/XHR/beacons, localhost bridges, or MCP network calls | Static HTML/JS output; zero telemetry SDKs; `<meta http-equiv="Content-Security-Policy">` (`connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`) on all 33 vertical `.astro` pages; stdio-only MCP v2 server (`openWorldHint: false`); GitHub Pages TLS 1.2+ / HSTS | `pnpm build` across all 4 apps (107 pages); `check:site-dist`; `packages/storyboard-mcp/src/server.test.ts`; CodeQL JS/TS analysis on every PR and `main` |
| **XSS & markup-injection resistance** | Malicious strings planted via browser storage, crafted `.storyboard.json` packs, or compiled `.fountain`/`.fdx`/`.csv`/`.tres` artifacts | Plain-text React/Konva rendering (zero raw HTML injection); OWASP Spreadsheet Formula Injection neutralization in Marketing CSV; XML 1.0 illegal control-char & surrogate stripping with zero `<!DOCTYPE>` in Final Draft `.fdx`; linear-time Fountain delimiter escaper; validation seawalls before hydration | 1,611 Vitest tests across 95+ files; `compile.fuzz.test.ts` + domain `*.fuzz.test.ts`; CodeQL JS/TS + Actions static analysis; enforced V8 coverage (`>= 80%` branches / `>= 90%` statements on all 11 packages; `>= 80%` branches on all 4 app libraries) |
| **C3 & C4 authority boundaries** | Silent AI board auto-wiring, confusion between one-way Handoff JSONs (`formatVersion: 1 \| 3`), Contrastive Patch Proposals (`.storyboard-patch.json`), and lossless Project Packs (`schemaVersion: 1`), or cross-vertical pack injection | `parseProjectPack()` rejects handoffs (`HANDOFF_NOT_PROJECT_PACK`), patch proposals (`PATCH_PROPOSAL_REQUIRES_REVIEW`), and domain mismatches; Post-C4 compile gates reject Project Packs (`COMPILE_WRONG_ARTIFACT_KIND`); `@storyboard-os/mcp` exposes zero pack-mutating tool in code; `PatchReviewDrawer` requires explicit human choice of `2..4` variants onto the 50-step Undo stack | `packages/storyboard-storage/src/storage.test.ts` + `storage.fuzz.test.ts`; `packages/storyboard-core/src/graph.fuzz.test.ts`; `packages/storyboard-app-shell/src/patchReview.test.ts`; `packages/storyboard-mcp/src/server.test.ts`; all 4 apps' `projectStorage.test.ts` |
| **Local CLI/MCP filesystem confinement** | Path traversal (`../`), symlink escape, NUL byte injection, accidental reads/writes to `.git/`, `.env*`, or `node_modules/`, oversized JSON DoS, or secret leakage in stderr logs | `WorkspaceSandbox` resolves canonical paths via `fs.realpath`, blocks traversal/symlink escapes and sensitive directories/files, enforces a 10 MiB payload cap, defaults read-only (`--allow-write` & `--allow-overwrite` opt-in), redacts token/key patterns on stderr, and masks stack traces unless `--debug` | `packages/storyboard-sidecar/src/sidecar.test.ts` + `confinement-and-c3.fuzz.test.ts` (`fast-check`); `packages/storyboard-mcp/src/server.test.ts` |
| **Parser crash, ReDoS & browser store resilience** | Crafted/truncated JSON, corrupt IndexedDB records, `QuotaExceededError`, or future schema versions crashing the UI or corrupting sibling projects | No-throw validators across all packages; linear-time sanitizers; corrupt-record quarantine; `STORE_CORRUPT` write refusal; `NEWER_SCHEMA` soft-sanitize; non-destructive one-time RPG `localStorage` migration | 10-package `fast-check` property-based fuzz suites; `fake-indexeddb` integration & failure-injection tests; CodeQL ReDoS queries |
| **Supply-chain & release integrity** | Compromised dependencies, unauthorized npm/MCP publish, tampered release tarballs, or untracked third-party code | Zero runtime dependencies in `@storyboard-os/core`, `routing`, `storage`, `sidecar`, and all 4 domain packages; SHA-pinned GitHub Actions; Dependabot; unsuppressed `pnpm audit --audit-level=moderate`; `pnpm peers check`; per-file SPDX headers (`pnpm run check:spdx`); `check-version-sync.mjs`; GitHub Actions OIDC Trusted Publishing with SLSA v1 provenance, CycloneDX SBOMs, and SHA256-verified `mcp-publisher` | CI (`ci.yml`) + release (`publish.yml`) running pinned `@mcptoolshop/shipcheck@1.0.10` (`audit`, `manifest`, `pack`, `secrets`, `security-docs`, `ci`), `pack:smoke`, `atlas check` (20 boundaries), `front-door verify`, and post-publish npm smoke verification |

---

## Verifying Releases, Provenance & SBOM

All 10 `@storyboard-os/*` packages (`v1.6.0+`) are published exclusively from `.github/workflows/publish.yml` via **GitHub Actions OIDC Trusted Publishing** with cryptographic **SLSA v1 provenance attestations**, an attached **CycloneDX SBOM** (`storyboard-os.cdx.json`) on every GitHub Release, and an OIDC-authenticated Official MCP Registry publication (`io.github.mcp-tool-shop-org/storyboard-os`).

### 1. Verify npm cryptographic provenance signatures

After installing any `@storyboard-os/*` package in a project, verify its Sigstore provenance attestation and registry signature:

```bash
npm audit signatures
```

Inspect a package's OIDC publisher identity and SLSA provenance predicate directly on npm:

```bash
npm view @storyboard-os/core@1.8.0 --json | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log({ _npmUser: d._npmUser, attestations: d.dist.attestations });"
```

Expected values: `_npmUser: "GitHub Actions <npm-oidc-no-reply@github.com>"` and `predicateType: "https://slsa.dev/provenance/v1"`.

### 2. Inspect the release CycloneDX SBOM

Download `storyboard-os.cdx.json` from the matching [GitHub Release](https://github.com/mcp-tool-shop-org/storyboard-os/releases) (or via GitHub CLI):

```bash
gh release download v1.8.0 --repo mcp-tool-shop-org/storyboard-os --pattern "storyboard-os.cdx.json"
```

### 3. Reproduce a release build from the signed git tag

```bash
git clone --branch v1.8.0 --depth 1 https://github.com/mcp-tool-shop-org/storyboard-os.git
cd storyboard-os
pnpm install --frozen-lockfile
pnpm run verify
```

### 4. Vulnerability Exploitability eXchange (VEX) Policy

Machine-readable OpenVEX v0.2.0 exploitability statements live at [`docs/vex/openvex.json`](docs/vex/openvex.json) (see also [`.github/security-insights.yml`](.github/security-insights.yml) and [`SUPPORT.md`](SUPPORT.md)). Whenever a transitive advisory is triaged as `not_affected` (for example, build-only devDependencies absent from the zero-dependency runtime tarballs), an OpenVEX statement with an explicit `justification` (`component_not_present` or `vulnerable_code_not_in_execute_path`) is recorded in `docs/vex/openvex.json`; affected runtime advisories ship a patched minor/patch release within the SLAs above.

---

## Scope

Attack surface across all four browser verticals and the local Node CLI/MCP plane:

- **XSS via authored content:** Spec fields (beat specs, campaign briefs, shot descriptions, screenplay dialogue, notes) are plain text. All spec content renders strictly as plain text in all four apps; imported `.storyboard.json` Project Packs and `.storyboard-patch.json` proposals pass through `@storyboard-os/storage` + `@storyboard-os/core` + domain validation seawalls before hydration.
- **C3 & C4 Authority Boundaries:** Project Pack imports (`.storyboard.json`, `schemaVersion: 1`) explicitly reject downstream `formatVersion` handoff artifacts (`HANDOFF_NOT_PROJECT_PACK`), Contrastive Patch Proposals (`PATCH_PROPOSAL_REQUIRES_REVIEW`), and cross-vertical packs (`domain` mismatch). `@storyboard-os/mcp` exposes no tool that mutates a Project Pack on disk.
- **Local CLI/MCP filesystem confinement:** `storyboard-os` (`@storyboard-os/sidecar`) and `storyboard-os-mcp` (`@storyboard-os/mcp`) run inside `WorkspaceSandbox`, rejecting escapes outside `--workspace`, symlink traversal, sensitive dotfiles/directories (`.git/`, `.env*`, `node_modules/`), and payloads over 10 MiB.
- **Dependency vulnerabilities:** Standard npm supply-chain risk across the 10 published `@storyboard-os/*` packages, private `@storyboard-os/app-shell`, and four Astro app shells. Dependabot, CodeQL, and unsuppressed `pnpm audit --audit-level=moderate` monitor every PR.
- **Browser store tampering & resilience:** Each vertical's isolated IndexedDB database (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`) validates records on read (`WriteResult` / `ReadWarning`), drops malformed records without wiping sibling projects, refuses writes to corrupt store roots (`STORE_CORRUPT`), handles `QuotaExceededError`, and preserves `NEWER_SCHEMA` stores without downgrading. RPG retains legacy `localStorage['rpg-sb:projects']` untouched on one-time IndexedDB migration for rollback safety. Recovery steps: [`docs/operator-playbook.md`](docs/operator-playbook.md) §5.

## Per-vertical considerations

The **content** operators put into spec fields (or commit as exported packs) differs by domain. The risks below are operator-side data-handling concerns, not application vulnerabilities — they apply if a user commits exported pack files, project JSON dumps, or handoff briefs to a public repository.

### Marketing vertical

The marketing schema accepts free-text fields that often carry information regulated or sensitive in real-world campaign work:

- `audienceSegment` — may contain CRM segment names, audience codes, internal targeting taxonomy, or vendor segment identifiers that reveal customer-list structure
- `customerStateBefore` / `customerStateAfter` — narrative descriptions may include identifying details about real customers, account types, or internal cohort definitions
- Campaign-brief free-text (messaging claims, channel notes, approval requirements, measurement metrics) may carry unannounced launch dates, embargoed messaging, pricing, or PII embedded in example copy

**Recommended operator practice for marketing:**
- Keep campaign storyboards in a **private** repository while a campaign is in flight
- `.gitignore` any exported project JSON or handoff Markdown that contains real audience descriptors or customer identifiers
- Treat downloaded campaign briefs as confidential; do not paste them into public issue trackers, support tickets, or shared chat channels without scrubbing
- Use anonymized placeholder names (`Segment A`, `Customer Persona 1`) rather than real CRM segment IDs in any storyboard that may be shared externally

### Cinematic vertical

The cinematic schema accepts free-text fields that often carry **copyrighted or production-confidential** content:

- `dialogue` — verbatim script excerpts, often the author's or studio's IP
- `visualDescription` / `framing` — shot-level descriptions of unreleased visual material
- `requiredAssets`, `vfxRequirements`, `audioRequirements`, `continuityRequirements` — production specifics that, if public, can reveal unannounced effects, brand collaborations, or plot points

**Recommended operator practice for cinematic:**
- Keep cinematic storyboards in a **private** repository for any pre-release production
- `.gitignore` exported sequence JSON and handoff Markdown that include scripted dialogue or shot descriptions
- Treat downloaded production briefs as confidential; do not share with vendors or contractors without an NDA in place and a copy of the brief stored only in a private channel
- Strip or rewrite dialogue and visual descriptions before showcasing a board in public talks, marketing material, or documentation contributed back upstream

### RPG vertical

The RPG schema generally carries game-design content rather than personal or copyrighted third-party material, so the risk profile is lower. Still:

- Quest names, beat summaries, and player-visible text are often the author's or studio's IP for an unreleased game — treat them with the same care you would treat any other unreleased game-design document
- If the project storyboard references licensed IP (e.g., a contracted licensed property), keep the repository private until release
- `.gitignore` exported `.storyboard.json` Project Packs or browser store dumps when they contain unpublished quest IP

### Screenplay vertical

The screenplay schema accepts free-text dramatic content (`slugline`, `actionLines`, `dialogueBlocks`, `subtext`, `setupPayoffNotes`) that often represents **copyrighted scripts, unproduced screenplays, or NDA-bound studio material**:

- Keep screenplay `.storyboard.json` Project Packs, `.storyboard-patch.json` proposals, and compiled `.fountain` / `.fdx` files in a **private** repository or encrypted local directory while in development
- `.gitignore` exported packs and script artifacts in shared repositories
- When running `@storyboard-os/sidecar` or `@storyboard-os/mcp`, point `--workspace` at an isolated project folder containing only the packs you intend to inspect — never at your home directory or a repository containing unrelated secrets

### All verticals

Across every vertical, the application **never uploads** anything — every concern above is about what an operator chooses to commit, share, or publish. Defaults are private: user-authored projects stay isolated in each vertical's browser IndexedDB store (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`); static SSG demo and template routes never touch browser storage; zero network egress. The recommendations here exist because exported handoff briefs, compiled scripts, and `.storyboard.json` Project Packs are easy to forget about once they leave the browser.

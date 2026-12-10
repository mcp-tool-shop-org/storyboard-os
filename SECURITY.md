# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| `1.4.x` (current) | Yes |
| `1.0.x` – `1.3.x` | Security fixes ship on the latest `1.x` minor line |

## Reporting a Vulnerability

**Preferred:** Open a private [GitHub Security Advisory](https://github.com/mcp-tool-shop-org/storyboard-os/security/advisories/new).

**Email:** **64996768+mcp-tool-shop@users.noreply.github.com**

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

Storyboard OS is a **local-only browser application** shipped as three verticals — `rpg-storyboard`, `marketing-storyboard`, and `cinematic-storyboard`. Shared posture: no server, no accounts, no network egress (enforced by browser `Content-Security-Policy: connect-src 'none'`), no telemetry.

**Isolated per-vertical browser persistence (`@storyboard-os/storage`):**

| Vertical | Authoring store (`/projects`) | Static reference routes (zero storage) | Data in browser |
|----------|-------------------------------|----------------------------------------|-----------------|
| **rpg-storyboard** | IndexedDB `rpg-sb` (one-time non-destructive migration from `localStorage` key `rpg-sb:projects`) | `/storyboards/*`, `/templates` | Quest titles, beat specs, board positions, checklist/test progress, designer notes, player-visible text |
| **marketing-storyboard** | IndexedDB `marketing-sb` (fallback key `marketing-sb:projects`) | `/campaigns/*` | Campaign titles, beat specs, audience/channel/approval/metrics fields, board positions, checklist/test progress |
| **cinematic-storyboard** | IndexedDB `cinematic-sb` (fallback key `cinematic-sb:projects`) | `/sequences/*`, `/reels/demo-launch-reel` | Multi-sequence projects (`storyboards[]`), ordered custom reel playlist (`reelSequenceIds`), structured camera/VFX/audio/continuity shot specs, board positions, checklist/test progress |

Each vertical stores projects in its own isolated IndexedDB database and validates its domain tag on Project Pack (`.storyboard.json`) import. Static SSG demo and template routes never read or write browser storage.

- **Data NOT touched (all verticals):** No credentials, no authentication tokens, no payment information, no personal information beyond what an operator types into editable project fields or authors into static demo content. No project data is ever uploaded.
- **Network requests:** None at runtime, in any vertical. Each app is served as static HTML/JS with `<meta http-equiv="Content-Security-Policy" ... connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'>`. After the initial page load, zero network calls are made.
- **Permissions required:** Browser `IndexedDB` (with automatic `localStorage` fallback when IndexedDB is unavailable) to persist user-authored projects under `/projects`. Static reference routes require no storage permissions. No camera, microphone, location, or background file-system access in any vertical (Project Pack import/export uses explicit user-initiated browser file pickers/downloads only).
- **No telemetry:** Nothing is collected or transmitted by any vertical. No analytics, no error reporting, no usage tracking.

---

## Security Assurance Case

The table below maps Storyboard OS's primary security claims and trust boundaries directly to implemented controls and continuous verification evidence (satisfying OpenSSF Best Practices **`[assurance_case]`**):

| Security Claim | Threat / Trust Boundary | Implemented Controls | Automated Verification Evidence |
|---|---|---|---|
| **Zero runtime network egress** | Untrusted authored data exfiltrated via fetch/XHR/beacons or third-party scripts | Static HTML/JS output; zero telemetry SDKs; `<meta http-equiv="Content-Security-Policy">` with `connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'` on all 24 vertical `.astro` pages; GitHub Pages TLS 1.2+ / HSTS | `pnpm build` across all 3 apps; static `check:site-dist` verification; CodeQL JS/TS analysis on every PR and `main` |
| **XSS resistance on authored & imported content** | Malicious strings planted via same-origin browser storage or crafted `.storyboard.json` Project Packs | All spec fields render strictly as React/Konva plain text (zero `dangerouslySetInnerHTML` / raw HTML injection); all Project Pack imports pass through `@storyboard-os/storage` + `@storyboard-os/core` + per-domain validation seawalls before hydration | 1,478 Vitest tests across 72 files; CodeQL JS/TS + Actions static analysis; enforced V8 coverage (`>= 80%` branches / `>= 90%` statements on all 7 packages; `>= 80%` branches on all 3 app libraries) |
| **C4 authority boundary integrity** | Confusion or silent coercion between one-way downstream handoff JSONs (`formatVersion: 1 \| 3`) and lossless Project Packs (`schemaVersion: 1`), or cross-vertical pack injection | `parseProjectPack()` validates `kind === "storyboard-project-pack"`, `schemaVersion === 1`, exact vertical `domain`, and explicitly rejects downstream `formatVersion` handoffs with structured `HANDOFF_NOT_PROJECT_PACK` `ReadWarning` | Dedicated Project Pack unit tests + `packages/storyboard-storage/src/storage.fuzz.test.ts` (`fast-check`) + all 3 apps' `projectStorage.test.ts` |
| **Parser crash, ReDoS & browser store resilience** | Crafted/truncated JSON, corrupt IndexedDB records, `QuotaExceededError`, or future schema versions crashing the UI or corrupting sibling projects | No-throw validators across all packages; polynomial-time filename sanitization; corrupt-record quarantine; `STORE_CORRUPT` write refusal; `NEWER_SCHEMA` soft-sanitize; non-destructive one-time RPG `localStorage` migration | 7-package `fast-check` property-based fuzz suites (`*.fuzz.test.ts`); `fake-indexeddb` integration & failure-injection tests (`storage.test.ts`); CodeQL ReDoS queries |
| **Supply-chain & release integrity** | Compromised dependencies, unauthorized npm publish, tampered release tarballs, or untracked third-party code | Zero runtime dependencies in `@storyboard-os/core`, `routing`, and `storage`; SHA-pinned GitHub Actions; Dependabot; unsuppressed `pnpm audit --prod --audit-level=high`; `pnpm peers check`; per-file SPDX headers (`pnpm run check:spdx`); passwordless GitHub Actions OIDC Trusted Publishing with SLSA v1 provenance and CycloneDX SBOMs | CI (`ci.yml`) + release (`publish.yml`) running pinned `@mcptoolshop/shipcheck@1.0.10` (`audit`, `manifest`, `pack`, `secrets`, `security-docs`, `ci`), `pack:smoke`, `atlas check`, and post-publish npm smoke verification |

---

## Verifying Releases, Provenance & SBOM

All 7 `@storyboard-os/*` packages (`v1.4.0+`) are published exclusively from `.github/workflows/publish.yml` via **GitHub Actions OIDC Trusted Publishing** with cryptographic **SLSA v1 provenance attestations** and an attached **CycloneDX SBOM** (`storyboard-os.cdx.json`) on every GitHub Release.

### 1. Verify npm cryptographic provenance signatures

After installing any `@storyboard-os/*` package in a project, verify its Sigstore provenance attestation and registry signature:

```bash
npm audit signatures
```

Inspect a package's OIDC publisher identity and SLSA provenance predicate directly on npm:

```bash
npm view @storyboard-os/core@1.4.0 --json | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log({ _npmUser: d._npmUser, attestations: d.dist.attestations });"
```

Expected values: `_npmUser: "GitHub Actions <npm-oidc-no-reply@github.com>"` and `predicateType: "https://slsa.dev/provenance/v1"`.

### 2. Inspect the release CycloneDX SBOM

Download `storyboard-os.cdx.json` from the matching [GitHub Release](https://github.com/mcp-tool-shop-org/storyboard-os/releases) (or via GitHub CLI):

```bash
gh release download v1.4.0 --repo mcp-tool-shop-org/storyboard-os --pattern "storyboard-os.cdx.json"
```

### 3. Reproduce a release build from the signed git tag

```bash
git clone --branch v1.4.0 --depth 1 https://github.com/mcp-tool-shop-org/storyboard-os.git
cd storyboard-os
pnpm install --frozen-lockfile
pnpm run verify
```

---

## Scope

Attack surface common to all three verticals:

- **XSS via authored content:** Spec fields (beat specs, campaign briefs, shot descriptions, dialogue, notes) are plain text. If rendered as HTML without sanitization, malicious content could execute. All spec content is rendered as text, not HTML, in all three apps. An attacker with script access on the same origin could plant hostile strings in IndexedDB / `localStorage` or upload a crafted `.storyboard.json` Project Pack; all inputs pass through `@storyboard-os/storage` + `@storyboard-os/core` validation seawalls and render strictly as plain text.
- **C4 Authority Boundary (Project Pack vs. Handoff):** Project Pack imports (`.storyboard.json`, `schemaVersion: 1`) explicitly reject downstream `formatVersion` handoff artifacts (`formatVersion: 1` RPG/Marketing, `formatVersion: 3` Cinematic) with a structured `HANDOFF_NOT_PROJECT_PACK` warning and reject cross-vertical packs (`domain` mismatch).
- **Dependency vulnerabilities:** Standard npm supply-chain risk across shared packages (`@storyboard-os/core`, `canvas`, `routing`, `storage`, `rpg-domain`, `marketing-domain`, `cinematic-domain`) and the three app shells. Dependabot, CodeQL, and unsuppressed `pnpm audit --prod --audit-level=high` monitor every PR.
- **Browser store tampering & resilience:** Each vertical's isolated IndexedDB database (`rpg-sb`, `marketing-sb`, `cinematic-sb`) validates records on read (`WriteResult` / `ReadWarning`), drops malformed records without wiping sibling projects, refuses writes to corrupt store roots (`STORE_CORRUPT`), handles `QuotaExceededError`, and preserves `NEWER_SCHEMA` stores without downgrading. RPG retains legacy `localStorage['rpg-sb:projects']` untouched on one-time IndexedDB migration for rollback safety. Recovery steps: [`docs/operator-playbook.md`](docs/operator-playbook.md) §5.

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

### All verticals

Across every vertical, the application **never uploads** anything — every concern above is about what an operator chooses to commit, share, or publish. Defaults are private: user-authored projects stay isolated in each vertical's browser IndexedDB store (`rpg-sb`, `marketing-sb`, `cinematic-sb`); static SSG demo and template routes never touch browser storage; zero network egress. The recommendations here exist because exported handoff briefs and `.storyboard.json` Project Packs are easy to forget about once they leave the browser.

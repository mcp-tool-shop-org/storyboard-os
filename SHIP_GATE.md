# Ship Gate

> No repo is "done" until every applicable line is checked.
> Copy this into your repo root. Check items off per-release.

**Tags:** `[all]` every repo · `[npm]` `[pypi]` `[vsix]` `[desktop]` `[container]` published artifacts · `[mcp]` MCP servers · `[cli]` CLI tools

---

## A. Security Baseline

- [x] `[all]` SECURITY.md exists (report email, supported versions, response timeline) (2026-05-04)
- [x] `[all]` README includes threat model paragraph (data touched, data NOT touched, permissions required) (2026-05-04)
- [x] `[all]` No secrets, tokens, or credentials in source or diagnostics output (2026-05-04)
- [x] `[all]` No telemetry by default — state it explicitly even if obvious (2026-05-04)

### Default safety posture

- [x] `[cli|mcp|desktop]` Read-only by default with explicit write opt-in: `@storyboard-os/sidecar` (`storyboard-os`) and `@storyboard-os/mcp` (`storyboard-os-mcp`) confine all paths to `--workspace` via `WorkspaceSandbox` (`fs.realpath` blocking `../`, symlink escapes, `.git/`, `.env*`, `node_modules/`, `>10 MiB`), require `--allow-write` for output writes, and require `--allow-overwrite` to replace existing files (2026-12-10)
- [x] `[mcp]` MCP safety posture: `@storyboard-os/mcp` runs stdio-only (zero network egress, `openWorldHint: false`), declares 4-hint `ToolAnnotations` + `outputSchema` (`structuredContent`) on all 9 tools, and exposes zero pack-mutating tool in code per Feature Pass C3 (2026-12-10)

## B. Error Handling

- [x] `[all]` Structured error contracts across both planes: domain validators return `{ code, message, frameId?, connectionId? }` (`@storyboard-os/core`), while `@storyboard-os/sidecar` and `@storyboard-os/mcp` return `StoryboardCliError` (`{ code, message, hint, cause?, retryable }`) with stack traces masked unless `--debug` (2026-12-10)
- [x] `[cli]` CLI exit codes & stream hygiene: `storyboard-os` exits `0` (ok), `1` (domain/validation/C3/C4 error), `2` (usage/sandbox/argument error), `3` (internal error); `--json` keeps stdout pure JSON and routes redacted logs to stderr (2026-12-10)
- [x] `[mcp]` MCP tool error envelopes: `@storyboard-os/mcp` catches all failures and returns structured `isError: true` payloads (`{ code, message, hint, retryable }`) without crashing the stdio server or leaking credentials (2026-12-10)
- [ ] `[desktop]` SKIP: not a desktop app — browser-static apps + Node CLI/MCP packages; browser errors surface as inline UI states rather than OS-level dialogs
- [ ] `[vscode]` SKIP: not a VS Code extension

## C. Operator Docs

- [x] `[all]` README is current: what it does, install, usage, supported platforms + runtime versions (2026-12-10)
- [x] `[all]` CHANGELOG.md (Keep a Changelog format) (2026-12-10)
- [x] `[all]` LICENSE file present and repo states support status (2026-12-10)
- [x] `[cli|mcp|desktop]` Operator docs for CLI & MCP: `packages/storyboard-sidecar/README.md`, `packages/storyboard-mcp/README.md`, `site/src/content/docs/handbook/sidecar-and-mcp.md`, and `docs/operator-playbook.md` document flags, confinement rules, exit codes, and `server.json` registry publishing (2026-12-10)
- [ ] `[complex]` SKIP: no background daemons — browser apps are static HTML/JS and `@storyboard-os/mcp` runs on-demand over stdio

## D. Shipping Hygiene

- [x] `[all]` `verify` script exists (test + build + smoke in one command) (2026-05-04)
- [x] `[all]` Version in manifest matches git tag — enforced in CI (`shipcheck manifest`) and release (`shipcheck manifest --expect`), plus `check-version-sync.mjs` locking `server.json` to `package.json` (2026-12-10)
- [x] `[all]` Dependency scanning runs in CI — `pnpm audit --audit-level=moderate` gates every run (ci.yml & publish.yml) with **no** `auditConfig.ignoreGhsas`; all 4 apps run Astro 7.4+ and Vitest 5.1+ with `pnpm peers check` and `strictPeerDependencies: true` in `pnpm-workspace.yaml` (checked 2026-12-10)
- [x] `[all]` Automated dependency update mechanism exists (2026-05-04)
- [x] `[npm]` Ten `@storyboard-os/*` packages publish to npm publicly via `.github/workflows/publish.yml` on release (`core`, `routing`, `storage`, `canvas`, `rpg-domain`, `marketing-domain`, `cinematic-domain`, `screenplay-domain`, `sidecar`, `mcp`) plus Official MCP Registry (`io.github.mcp-tool-shop-org/storyboard-os`) (2026-12-10)
- [x] `[npm]` `engines.node` is set in root and all 10 publishable `package.json` manifests (`>=22.13.0`, matching root engines) (checked 2026-12-10)
- [x] `[npm]` Lockfile committed (`pnpm-lock.yaml`); CI installs with `--frozen-lockfile` (2026-05-12)
- [x] `[npm]` README and LICENSE shipped inside each package tarball via `files` field (2026-05-12)
- [x] `[npm]` npm provenance — `publish.yml` passes `--provenance` on all ten `pnpm publish` steps; npm records the GitHub build attestation for every package (2026-12-10)
- [x] `[npm]` SBOM generation — CycloneDX JSON via `@cyclonedx/cyclonedx-npm` in `publish.yml`; `gh release upload` onto the triggering GitHub release (2026-09-15)
- [ ] `[vsix]` SKIP: not a VS Code extension
- [ ] `[desktop]` SKIP: not a desktop app

## E. Identity (soft gate — does not block ship)

- [x] `[all]` Logo in README header (2026-05-04)
- [x] `[all]` Translations (polyglot-mcp, 7 languages — ja, zh, es, fr, hi, it, pt-BR) (2026-05-04)
- [x] `[org]` Landing page (@mcptoolshop/site-theme) (2026-05-04) — https://mcp-tool-shop-org.github.io/storyboard-os/
- [x] `[all]` GitHub repo metadata: description, homepage, topics (2026-05-04)

---

## Gate Rules

**Hard gate (A–D):** Must pass before any version is tagged or published.
If a section doesn't apply, mark `SKIP:` with justification — don't leave it unchecked.

**Soft gate (E):** Should be done. Product ships without it, but isn't "whole."

**Checking off:**
```
- [x] `[all]` SECURITY.md exists (2026-02-27)
```

**Skipping:**
```
- [ ] `[pypi]` SKIP: not a Python project
```

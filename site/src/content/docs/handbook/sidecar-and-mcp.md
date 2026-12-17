---
title: Sidecar CLI & MCP Server
description: Air-gapped collaboration between local agents/scripts and the zero-egress browser apps via @storyboard-os/sidecar, @storyboard-os/mcp, and PatchReviewDrawer.
sidebar:
  order: 7
---

Storyboard OS keeps its browser apps strictly **zero-egress** (`Content-Security-Policy: connect-src 'none'`). Rather than opening localhost HTTP bridges or cloud endpoints, local automation and AI coding assistants work on the **Node local filesystem plane** (`@storyboard-os/sidecar` and `@storyboard-os/mcp`) and exchange files with the browser through `.storyboard.json` Project Packs and Feature Pass C3 `.storyboard-patch.json` Contrastive Patch Proposals.

## `@storyboard-os/sidecar` CLI (`storyboard-os`)

Zero external npm dependencies (Node `>=22.13` built-ins only). Every file path is confined to `--workspace` (default: current working directory) via `WorkspaceSandbox` (`fs.realpath` blocking `../`, symlink escapes, NUL bytes, `.git/`, `.env*`, `node_modules/`, and payloads over `10 MiB`).

### Read-only commands (safe by default)

```bash
# Inspect pack metadata, domain, frame/connection counts, and canonical digest
npx @storyboard-os/sidecar inspect ./quest.storyboard.json --json

# Slice a bounded 1..3-hop causal-cone subgraph around focus frames on large boards
npx @storyboard-os/sidecar inspect ./quest.storyboard.json --focus beat-choice-1 --hops 2 --json

# Run structural + domain validation across any of the 4 verticals
npx @storyboard-os/sidecar validate ./quest.storyboard.json --json

# Compute readiness, launch readiness, production signals, or table-read signals
npx @storyboard-os/sidecar signals ./script.storyboard.json --json

# Structural diff between two .storyboard.json packs
npx @storyboard-os/sidecar diff ./before.storyboard.json ./after.storyboard.json --json
```

### Opt-in write commands (`--allow-write` & `--allow-overwrite`)

Writes are refused unless `--allow-write` is explicitly passed; replacing an existing file additionally requires `--allow-overwrite`.

```bash
# Initialize a new .storyboard.json Project Pack from any of the 12 Gold templates
npx @storyboard-os/sidecar init --domain screenplay --template three_act_feature \
  --title "Harbour Ledger" --out ./harbour.storyboard.json --allow-write

# Emit portable C4 Handoff JSON or Markdown
npx @storyboard-os/sidecar handoff ./harbour.storyboard.json --format json \
  --out ./harbour.handoff.json --allow-write

# Compile Post-C4 artifacts (godot-tres | world-forge | marketing-csv | marketing-tasks | unreal-sequencer | otio | fountain | fdx)
npx @storyboard-os/sidecar compile ./harbour.storyboard.json --target fdx \
  --out ./harbour.fdx --allow-write

# Validate and emit a Feature Pass C3 .storyboard-patch.json (2..4 distinct variants)
npx @storyboard-os/sidecar patch propose ./harbour.storyboard.json \
  --variants ./candidates.json --out ./harbour.storyboard-patch.json --allow-write

# Explicit human CLI application of a single chosen variant (never exposed to MCP)
npx @storyboard-os/sidecar patch apply ./harbour.storyboard.json \
  --patch ./harbour.storyboard-patch.json --variant var-b \
  --out ./harbour.next.storyboard.json --allow-write
```

### Exit codes & stream hygiene

| Exit code | Meaning |
|---|---|
| `0` | Success (`--json` emits pure JSON on stdout; redacted diagnostics on stderr) |
| `1` | Domain, validation, C3 contrastive, or C4 schema error |
| `2` | Usage, CLI argument, or `WorkspaceSandbox` confinement error |
| `3` | Unexpected internal error (stack trace masked unless `--debug`) |

---

## `@storyboard-os/mcp` Server v2 (`storyboard-os-mcp`)

Built on `@modelcontextprotocol/server` + `zod` over **stdio transport only** (`openWorldHint: false`, zero network egress). Published to npm as `@storyboard-os/mcp` and registered in the Official MCP Registry as **`io.github.mcp-tool-shop-org/storyboard-os`**.

```bash
# Read-only mode (default) confined to ./my-storyboards
npx @storyboard-os/mcp --workspace ./my-storyboards

# Allow writing handoffs, compiled artifacts, new packs, and .storyboard-patch.json proposals
npx @storyboard-os/mcp --workspace ./my-storyboards --allow-write
```

### Tools & resources (Feature Pass C3 enforced in code)

Every tool declares `inputSchema`, `outputSchema` (`structuredContent`), and non-contradictory 4-hint `ToolAnnotations`:

- **Read-only tools (6):** `storyboard_inspect`, `storyboard_inspect_subgraph`, `storyboard_validate`, `storyboard_signals`, `storyboard_diff`, `storyboard_list_templates`
- **Export & proposal tools (4 — write only when `--allow-write` is enabled):** `storyboard_handoff`, `storyboard_compile` (incl. OpenTimelineIO `.otio` and World Forge `v1.1.0`), `storyboard_init_pack`, `storyboard_propose_patch` (auto-hydrates omitted `position`/`size` on `add_frame` via deterministic Kahn DAG + AABB collision sweep; supports `personaId` & `stanceLabel`)
- **Guided MCP prompts (4):** `storyboard_audit_readiness`, `storyboard_unblock_gates`, `storyboard_branch_contrast`, `storyboard_table_read_prep`
- **Read-only resources:** `storyboard://templates` and `storyboard://schemas/{artifact}`
- **Intentionally absent:** There is **no** pack-mutating `apply_patch` tool in `@storyboard-os/mcp`. An AI agent can inspect packs, run diagnostics, and propose 2–4 distinct structural alternatives as `.storyboard-patch.json` — only the human author commits a variant.

### Progressive discovery across creative studio servers (`tool-compass` v2.6+)

When working alongside sibling MCP servers — World Forge (`world`), Voice Soundboard (`voice`), Sensor Humor (`humor`), AI Jam Sessions (`jam`), and Ollama Intern (`intern`) — loading every server's full JSON schemas on every turn consumes large prompt budgets. Use `storyboard-os compass` to generate a [`@mcptoolshop/tool-compass`](https://github.com/mcp-tool-shop-org/tool-compass) (`v2.6.0+`) semantic + keyword gateway config (preserving `--workspace` confinement and read-only defaults unless `--mcp-allow-write` is passed):

```bash
# Write a 5-server creative-worlds gateway config + print your MCP client snippet
npx @storyboard-os/sidecar compass --workspace ./my-storyboards \
  --out ./compass_config.json --allow-write --client claude

# Wrap all 6 creative + audio servers using Intel NPU embeddings (zero GPU VRAM)
npx @storyboard-os/sidecar compass --mode full-creative --embedder npu \
  --mcp-allow-write --out ./compass_config.json --allow-write --client antigravity
```

---

## Browser round-trip (`PatchReviewDrawer` & File System Access)

1. Export or save your project from any vertical `/projects/board` using **Save Pack** — or click **Link Folder** (Chromium secure contexts via `showDirectoryPicker`) to watch a local directory single-flight every `1500 ms` (pausing automatically when the browser tab is hidden and preserving strict `connect-src 'none'` CSP with zero sockets).
2. Run `storyboard-os`, `@storyboard-os/mcp --workspace <folder>`, or `@mcptoolshop/sensor-dramaturg` to inspect bounded causal cones (`storyboard_inspect_subgraph`) and generate `.storyboard-patch.json` proposals with 2–4 contrastive variants.
3. Click **Review Patch** (which highlights pending queue counts when a folder is linked) to open **`PatchReviewDrawer`**:
   - Displays incoming proposals from the linked folder (`1 of N pending` queue switcher) or loads `.storyboard-patch.json` manually via `showOpenFilePicker` / `<input type="file">`.
   - Renders WCAG 2.1 AA `[personaId]` and `[stanceLabel]` badges above each variant alongside live re-simulated diffs and post-patch density.
   - Clicking **Accept & Commit to Undo Stack** commits the chosen variant as a **single** step on `useProjectHistory` so one `Ctrl+Z` reverts the entire patch cleanly.
4. Dropping a `.storyboard-patch.json` into **Import Pack** is explicitly blocked with `PATCH_PROPOSAL_REQUIRES_REVIEW` so proposals can never overwrite a project without side-by-side review.

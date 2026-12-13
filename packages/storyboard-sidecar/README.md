# @storyboard-os/sidecar

Zero-dependency local filesystem CLI sidecar (`storyboard-os`) for [Storyboard OS](https://mcp-tool-shop-org.github.io/storyboard-os/).

## Commands

- `storyboard-os inspect <packFile>` — inspect pack metadata, density, and canonical digest
- `storyboard-os validate <packFile>` — run domain validation across RPG, Marketing, Cinematic, or Screenplay packs
- `storyboard-os signals <packFile>` — compute domain readiness, launch/production, or table-read signals
- `storyboard-os diff <packA> <packB>` — compare structural & content changes between two packs
- `storyboard-os handoff <packFile>` — generate C4 Handoff JSON or Markdown brief
- `storyboard-os compile <handoffFile> --domain <d> --target <t>` — run Post-C4 engine/script compilers (`godot-tres`, `world-forge`, `tasks-json`, `tasks-csv`, `unreal-sequencer`, `godot-resources`, `fountain`, `fdx`)
- `storyboard-os init --domain <d> --template <t> --title <title> --out <file> --allow-write` — scaffold a new `.storyboard.json` Project Pack from any Gold template
- `storyboard-os patch propose <packFile> --variants <variants.json> [--out <patchFile> --allow-write]` — build & dry-run a Feature Pass C3 Contrastive Patch Proposal (`2..4` distinct variants)
- `storyboard-os patch apply <packFile> <patchFile> --variant <id> [--out <outPack> --allow-write]` — verify optimistic lock (`basePackDigest`) and apply a chosen variant
- `storyboard-os compass [--mode creative-worlds|solo|full-creative] [--embedder ollama|npu|openai-compatible|hash] [--client claude|antigravity|cursor|vscode] [--out <file.json> --allow-write]` — generate a [Tool Compass](https://github.com/mcp-tool-shop-org/tool-compass) (`v2.6.0+`) progressive MCP discovery gateway config & client snippet

## Security & Exit Codes

- **Workspace Confinement (`WorkspaceSandbox`):** All reads/writes are confined inside `--workspace` (default `cwd`) via `fs.realpathSync`, blocking traversal, symlink escapes, NUL bytes, `.git/`, `.env*`, `node_modules/`, and payloads `> 10 MiB`.
- **Read-Only by Default:** File writes require explicit `--allow-write`; overwriting existing files requires `--allow-overwrite`.
- **Exit Codes:** `0` success · `1` validation/C3/C4 error · `2` usage/sandbox/policy refusal · `3` unexpected runtime error.

## License

MIT

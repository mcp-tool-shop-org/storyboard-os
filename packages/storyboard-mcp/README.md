# @storyboard-os/mcp

Air-gapped local stdio MCP v2 server (`storyboard-os-mcp`) for [Storyboard OS](https://mcp-tool-shop-org.github.io/storyboard-os/).

## Safety & Invariants

- **Stdio-Only / Zero Network Egress:** Communicates strictly over stdio JSON-RPC (`StdioServerTransport`); opens zero HTTP/TCP sockets.
- **WorkspaceSandbox Confinement:** All file paths are confined inside `--workspace` (defaults to `cwd`) via `fs.realpathSync`.
- **Feature Pass C3 Enforcement in Code:** Exposes **zero** pack-mutation tool. Agents inspect, validate, analyze signals, export handoffs, compile Post-C4 artifacts, and generate **contrastive `.storyboard-patch.json` proposals (`2..4` distinct variants)** for explicit human review and single-click commit onto the browser Undo stack.
- **Read-Only by Default:** Passing `--allow-write` is required before any tool writes files inside `--workspace`.

## Tools (9)

- `storyboard_inspect`
- `storyboard_validate`
- `storyboard_signals`
- `storyboard_diff`
- `storyboard_handoff`
- `storyboard_compile`
- `storyboard_list_templates`
- `storyboard_init_pack`
- `storyboard_propose_patch`

## Resources

- `storyboard://templates` — catalog of all 12 Gold templates across RPG, Marketing, Cinematic, and Screenplay
- `storyboard://schemas/{artifact}` — canonical JSON Schemas (`storyboard`, `storyboard-patch`, `quest-handoff`, `project-handoff`, `campaign-handoff`, `production-brief`, `screenplay-handoff`)

## License

MIT

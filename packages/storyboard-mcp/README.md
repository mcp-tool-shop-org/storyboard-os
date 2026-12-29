# @storyboard-os/mcp

Air-gapped local stdio MCP v2 server (`storyboard-os-mcp`) for [Storyboard OS](https://mcp-tool-shop-org.github.io/storyboard-os/).

## Safety & Invariants

- **Stdio-Only / Zero Network Egress:** Communicates strictly over stdio JSON-RPC (`StdioServerTransport`); opens zero HTTP/TCP sockets.
- **WorkspaceSandbox Confinement:** All file paths are confined inside `--workspace` (defaults to `cwd`) via `fs.realpathSync`.
- **Feature Pass C3 Enforcement in Code:** Exposes **zero** pack-mutation tool. Agents inspect, validate, analyze signals, export handoffs, compile Post-C4 artifacts, and generate **contrastive `.storyboard-patch.json` proposals (`2..4` distinct variants)** for explicit human review and single-click commit onto the browser Undo stack.
- **Read-Only by Default:** Passing `--allow-write` is required before any tool writes files inside `--workspace`; passing `--allow-overwrite` (alongside `--allow-write`) is required to overwrite existing files.

## Tools (10)

- `storyboard_inspect`
- `storyboard_inspect_subgraph`
- `storyboard_validate`
- `storyboard_signals`
- `storyboard_diff`
- `storyboard_handoff`
- `storyboard_compile`
- `storyboard_list_templates`
- `storyboard_init_pack`
- `storyboard_propose_patch`

## Prompts (4)

- `storyboard_audit_readiness` — 3-step readiness, validation, and risk-signal audit for any Project Pack
- `storyboard_unblock_gates` — slice blocked beats/gates in a bounded causal cone and propose 2..4 contrastive C3 fixes
- `storyboard_branch_contrast` — slice around a choice/pivot node and pitch 2..4 persona-tagged C3 structural branches
- `storyboard_table_read_prep` — verify table-read/production readiness, export C4 Handoff JSON, and compile downstream scripts or cues

## Resources

- `storyboard://templates` — catalog of all 12 Gold templates across RPG, Marketing, Cinematic, and Screenplay
- `storyboard://schemas/{artifact}` — canonical JSON Schemas (`storyboard`, `storyboard-patch`, `quest-handoff`, `project-handoff`, `campaign-handoff`, `project-campaign-handoff`, `production-brief`, `screenplay-handoff`)

## Progressive Discovery (`tool-compass` v2.6+)

When pairing `@storyboard-os/mcp` with sibling creative, worldbuilding, voice, music, and local-LLM servers (`@world-forge/mcp`, `@mcptoolshop/voice-soundboard-mcp`, `@mcptoolshop/sensor-humor`, `@mcptoolshop/ai-jam-sessions`, `ollama-intern-mcp`), generate a [`@mcptoolshop/tool-compass`](https://github.com/mcp-tool-shop-org/tool-compass) (`v2.6.0+`) semantic gateway config via `@storyboard-os/sidecar`:

```bash
npx @storyboard-os/sidecar compass --workspace ./my-storyboards \
  --out ./compass_config.json --allow-write --client claude
```

## License

MIT

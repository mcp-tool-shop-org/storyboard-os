# @storyboard-os/screenplay-domain

Screenplay & script-breakdown domain contract for [Storyboard OS](https://mcp-tool-shop-org.github.io/storyboard-os/).

## What It Provides

- **8 Screenplay Frame Types:** `cold_open`, `act_break`, `sequence`, `scene`, `beat`, `dialogue_exchange`, `montage`, `set_piece`
- **7 Connection Types:** `sequence`, `setup_payoff`, `flashback`, `parallel`, `montage`, `callback`, `act_turn`
- **No-Throw Validation (`validateScreenplayStoryboard`):** slugline syntax, turn/conflict checks, dialogue exchange completeness, speaker roster checks, dual-dialogue pairing, and industry 1/8th-page validation
- **Table-Read Readiness Signals (`getScreenplayTableReadSignals`):** unearned payoffs, open setups, 0-eighths scenes, wallpaper characters, >20-line speeches, act rollups, and speaker dialogue distribution
- **3 Gold Templates + Flagship Demo:** `three_act_feature`, `tv_pilot_cold_open`, `short_film_character_study`, and `harbourLedgerDemoScreenplay`
- **C4 Screenplay Handoff (`formatVersion: 1`):** deterministic cycle-safe ordering, schema validation, JSON serialization, and Markdown table-read brief export
- **Immutable Project & Graph CRUD:** backed by `@storyboard-os/core` Tier-0 graph primitives

## License

MIT

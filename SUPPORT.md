# Support Policy

## Supported Release Line

| Release Line | Status | Node.js Floor | Browser Targets | Security & Bug Fixes |
|---|---|---|---|---|
| `1.8.x` (current `1.x` minor) | **Active** | `>= 22.13.0` | Evergreen Chromium, Firefox, Safari | Security advisories, regression fixes, and schema-compatible minor updates |
| `1.0.x` – `1.7.x` | **Superseded** | `>= 22.13.0` | Evergreen browsers | Upgrade to the latest `1.x` minor release (`.storyboard.json` `schemaVersion: 1` and C4 `formatVersion: 1 \| 3` remain backward-compatible) |

## Where to Get Help

- **Documentation & Handbook:** [https://mcp-tool-shop-org.github.io/storyboard-os/handbook/](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)
- **Operator Playbook & Recovery:** [`docs/operator-playbook.md`](docs/operator-playbook.md)
- **Bug Reports & Feature Requests:** [GitHub Issues](https://github.com/mcp-tool-shop-org/storyboard-os/issues)
- **Security Vulnerabilities (Private):** Never open a public issue for a security vulnerability. Submit a private report via [GitHub Private Vulnerability Reporting](https://github.com/mcp-tool-shop-org/storyboard-os/security/advisories/new) per [`SECURITY.md`](SECURITY.md).

## Support Scope & Response Targets

- **Security reports:** `<= 48 hours` acknowledgement, `<= 7 days` triage, `<= 30 days` target fix release (see [`SECURITY.md`](SECURITY.md)).
- **Reproducible crashes, data-loss bugs, or C3/C4 contract regressions:** Triaged on best-effort maintainer cadence against the latest `1.x` minor tag.
- **Custom downstream game-engine or NLE integrations:** Out of core support scope unless reproducible in the published Post-C4 compile adapters (`godot-tres`, `world-forge`, `marketing-csv`, `marketing-tasks`, `unreal-sequencer`, `otio`, `fountain`, `fdx`).

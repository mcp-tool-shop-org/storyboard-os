# Governance

Storyboard OS (`mcp-tool-shop-org/storyboard-os`) is an open-source visual story-structure authoring platform maintained by **MCP Tool Shop** (`mcp-tool-shop-org`). This document describes the project's governance model, roles and responsibilities, solo-maintainer bus-factor mitigations, and emergency access-continuity plan.

---

## Decision-Making Model

Storyboard OS operates under a transparent **Benevolent Maintainer (solo-studio) governance model**:

- **Day-to-day maintenance** (bug fixes, test additions, dependency updates, documentation, and non-breaking enhancements) is reviewed and merged by the Primary Maintainer via pull requests against `main` gated by required CI checks (`Test + Build`, Node 22/24/26 LTS matrix, CodeQL, `atlas check`, `check:spdx`, and `shipcheck`).
- **Architectural and schema changes** (new frame/connection vocabularies, breaking domain schema changes, new verticals, or changes to core invariants C2/C3/C4) are discussed publicly in GitHub Issues or pull requests before merging, documented in `CHANGELOG.md`, and governed by Semantic Versioning (`v1.x.y`).
- **Product laws that require explicit maintainer sign-off to amend:**
  - Zero domain vocabulary in `@storyboard-os/core`, `@storyboard-os/canvas`, `@storyboard-os/routing`, and `@storyboard-os/storage`.
  - Zero cross-vertical imports between `rpg-storyboard`, `marketing-storyboard`, and `cinematic-storyboard` (enforced by `atlas/boundaries.yaml`).
  - Zero runtime network egress (`connect-src 'none'` CSP across all vertical pages).
  - C4 authority boundary separating lossless `.storyboard.json` Project Packs from one-way downstream Handoff JSON exports.

---

## Roles and Responsibilities

| Role | Scope | Responsibilities |
|---|---|---|
| **Primary Maintainer** | Organization owner & lead author (`mcp-tool-shop-org`) | Architectural direction, PR review and merging, security triage and advisory publication under [`SECURITY.md`](SECURITY.md), release tagging, GitHub/npm stewardship, and Code of Conduct enforcement. |
| **Contributors** | External or internal PR/issue authors | Report bugs, propose features, submit pull requests complying with [`CONTRIBUTING.md`](CONTRIBUTING.md) (including DCO `Signed-off-by` sign-off and required tests), and uphold [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). |
| **Security Contact** | Private vulnerability handling (`64996768+mcp-tool-shop@users.noreply.github.com`) | Acknowledge security reports within 48 hours, provide initial triage within 14 days, coordinate fixes within 30–60 days, and publish advisories with reporter credit (unless anonymity is requested). |
| **Backup Custodian** | Designated continuity & succession holder | Holds offline emergency access instructions for continuity if the Primary Maintainer becomes unavailable (see **Access Continuity** below). |

---

## Access Continuity Plan (7-Day Emergency Recovery)

To satisfy OpenSSF Best Practices **`[access_continuity]`** for a solo-maintained open-source project without sharing live credentials unnecessarily:

1. **Encrypted Credential Lockbox:** Recovery credentials for the `mcp-tool-shop-org` GitHub organization, npm publisher account (2FA recovery codes), and signing/account recovery artifacts are stored in an offline, encrypted, hardware-backed credential lockbox managed outside the repository.
2. **Designated Backup Custodian & Legal Succession:** A designated trusted custodian (legal/estate representative) holds documented sealed instructions and access authority to unlock the lockbox if the Primary Maintainer is incapacitated or unreachable.
3. **7-Day Continuity SLA:** Within **7 calendar days** of confirmed Primary Maintainer unavailability, the custodian is authorized to either:
   - Grant temporary maintainer access to a vetted community/studio steward to triage critical issues, merge security fixes, rotate credentials, and publish patch releases following [`docs/operator-playbook.md`](docs/operator-playbook.md); or
   - Formally transfer or archive the repository with a public continuity notice in `README.md` and GitHub Releases.
4. **Passwordless CI Publishing:** All 7 `@storyboard-os/*` npm packages publish via **GitHub Actions OIDC Trusted Publishing** (`.github/workflows/publish.yml` bound to the `npm-publish` GitHub Environment) with SLSA v1 provenance and no long-lived `NPM_TOKEN` secret stored in the repository — minimizing credential rotation risk during any handover.

---

## Bus Factor & Path to Multi-Maintainer Governance

Storyboard OS is currently maintained by a single studio maintainer (`bus_factor = 1`), which OpenSSF Best Practices Silver classifies as a `SHOULD` criterion with documented justification. Operational risk is actively mitigated through:

- **Zero-dependency Tier-0 packages** (`@storyboard-os/core`, `@storyboard-os/routing`, `@storyboard-os/storage`) with minimal external maintenance burden.
- **Machine-enforced architecture and quality gates:** `atlas` structural boundary checks, 1,478 automated Vitest + `fast-check` fuzz tests with hard V8 coverage thresholds (`>= 80%` branches / `>= 90%` statements), per-file SPDX verification, CodeQL, Dependabot, and `shipcheck`.
- **Self-documenting release operations:** Full step-by-step release, recovery, and fourth-vertical onboarding runbooks in [`docs/operator-playbook.md`](docs/operator-playbook.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **Emergency continuity:** The 7-day credential lockbox and succession plan documented above.

### Onboarding Additional Maintainers (OpenSSF Gold Track)

Contributors who demonstrate sustained, high-quality contributions across multiple PRs (respecting domain boundaries, test/coverage standards, and security invariants) may be invited as co-maintainers with merge privileges. Reaching `>= 2` active maintainers with independent two-person review (`two_person_review`) and unassociated external contributors (`contributors_unassociated >= 2`) is tracked in [`ROADMAP.md`](ROADMAP.md) toward OpenSSF Best Practices **Gold**.

---

## Related Documents

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Contribution workflow, DCO sign-off, coding standards, and test policy
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) — Community standards and enforcement
- [`SECURITY.md`](SECURITY.md) — Vulnerability reporting, SLAs, Assurance Case, and provenance verification
- [`ROADMAP.md`](ROADMAP.md) — 12-month technical and governance roadmap
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — Release operations and store recovery runbook

<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.md">English</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/storyboard-os/readme.png" alt="Storyboard OS — Visual Stories. Structured. Implemented." width="550" />
</p>

<p align="center">
  <a href="https://github.com/mcp-tool-shop-org/storyboard-os/actions/workflows/ci.yml"><img src="https://github.com/mcp-tool-shop-org/storyboard-os/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://mcp-tool-shop-org.github.io/storyboard-os/"><img src="https://img.shields.io/badge/landing-Pages-0ea5e9.svg" alt="Landing page" /></a>
  <a href="https://www.npmjs.com/package/@storyboard-os/core"><img src="https://img.shields.io/npm/v/@storyboard-os/core.svg" alt="npm @storyboard-os/core" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/mcp-tool-shop-org/storyboard-os"><img src="https://api.scorecard.dev/projects/github.com/mcp-tool-shop-org/storyboard-os/badge" alt="OpenSSF Scorecard" /></a>
  <a href="https://www.bestpractices.dev/en/projects/17826"><img src="https://www.bestpractices.dev/projects/17826/badge" alt="OpenSSF Best Practices" /></a>
</p>


---

Une plateforme d’écriture visuelle pour la création de structures narratives implémentables — quêtes, campagnes, séquences cinématographiques, scénarios et la logique de production qui les relie — associée à un module CLI isolé et à un serveur MCP stdio v2.

**Quatre domaines d’application, une seule plateforme :**

| Domaine d’application | Type de contenu |
|---|---|
| `rpg-storyboard` | Quête/narration de jeu de rôle — création prête à l’implémentation + Godot `.tres` |
| `marketing-storyboard` | Lancement de campagne — chemin critique Forward-DAG, détection de cycles Tarjan SCC, étapes d’approbation + tâches CSV/JSON |
| `cinematic-storyboard` | Bande-annonce/séquence/vidéo explicative — storyboard de production, séquences personnalisées avec fonction d’annulation + Unreal Sequencer et OpenTimelineIO (`.otio`) JSON |
| `screenplay-storyboard` | Structure de scénario — signaux de lecture à voix haute, dialogues en double, divisions de page en huit parties + Fountain 1.1 et Final Draft `.fdx` |

Les quatre sont des produits, pas des démos. Aucun ne fait d’importation à partir des autres.

---

## Qu’est-ce que Storyboard OS ?

Un tableau structuré pour concevoir des **narrations implémentables**. Chaque élément sur le canevas est une scène, un plan ou une séquence avec :
- Conditions d’entrée et de sortie (ou indications de scène, langage de caméra, états du client)
- Modifications d’état (indicateurs, variables, état du monde, arcs de mise en place/résolution)
- Ressources requises pour la phase de production
- Critères de test avec vérifications de réussite/échec
- Liste de contrôle de l’implémentation

Le tableau visualise la logique de production, et pas seulement la séquence narrative. Les connexions véhiculent une signification propre au domaine — branches de choix, arcs de conséquences, étapes d’approbation, coupes de montage, liens de mise en place/résolution. CRUD complet de la topologie (`TopologyToolbar`), annulation/rétablissement en 50 étapes et comparaison côte à côte des correctifs (`PatchReviewDrawer`) sont disponibles dans les quatre domaines d’application.

## Ce que Storyboard OS n’est pas

- Un outil générique de création de diagrammes ou un tableau blanc
- Un outil d’exécution de session ou une aide pour le maître de jeu
- Une base de données de connaissances ou un wiki sur la création de mondes
- Un outil de gestion de projet ou de planification (pas de dates d’échéance, pas d’affectation de responsables, pas de budgets)
- Un outil d’automatisation par IA (la fonctionnalité Feature Pass C3 interdit la génération silencieuse de graphiques ; les agents proposent 2 à 4 variantes comparatives et l’utilisateur valide en les ajoutant à la pile d’annulation)

Si un utilisateur pouvait le confondre avec l’un de ces outils, cela signifierait que le produit s’est éloigné de son objectif.

---

## Fonctionnalités d’écriture (les 4 domaines d’application)

Dans les quatre domaines d’application, un auteur peut créer un projet complet, du début à la version compilée, sans quitter le navigateur :

| Fonctionnalité | Ce que vous obtenez |
|---|---|
| **Local-first projects** | Commencez avec 12 modèles Gold (trois par domaine d’application) et enregistrez les modifications localement dans des espaces de stockage isolés propres à chaque domaine IndexedDB |
| **CRUD complet de la topologie et annulation/rétablissement** | Partage de `TopologyToolbar` pour ajouter, dupliquer, connecter et supprimer en cascade des trames/connexions, avec un historique de 50 étapes `Ctrl+Z` / `Ctrl+Shift+Z` et une consolidation des mouvements de glissement de 750 ms. |
| **Spécifications et suivi de l’avancement en ligne** | Modifiez tous les champs de spécification du domaine en ligne ; cochez les cases de la liste de contrôle et les critères de test dans `project.progress` sans modifier les chaînes de spécification. |
| **Derived board signals** | Préparation pour les jeux de rôle (`STATE`/`SPEC`), chemin critique Forward-DAG pour le marketing + détection de cycles Tarjan SCC (`MARKETING_DEPENDENCY_CYCLE`), signaux de production cinématographique + séquences avec fonction d’annulation, signaux de lecture à voix haute pour les scénarios (`P`) |
| **Lossless Project Packs** | Exportation/importation `.storyboard.json` (`schemaVersion: 1`) avec prise en charge progressive de l’API Chromium File System Access (`Save Pack`) et mesures de sécurité strictes pour l’importation C3/C4 |
| **Transferts C4 portables et compilateurs Post-C4** | Régénérez du Markdown en direct + JSON validé par un schéma (`formatVersion` 1 ou 3), puis compilez strictement en post-C4 pour Godot 4, CSV/JSON OWASP-safe, Unreal Sequencer et OpenTimelineIO (`.otio`) JSON, Fountain 1.1 ou Final Draft v5 |
| **Module CLI isolé et serveur MCP v2** | Inspectez, validez, vérifiez les signaux, comparez, compilez et proposez 2 à 4 variantes comparatives `.storyboard-patch.json` via `storyboard-os` ou uniquement via stdio `@storyboard-os/mcp`, puis examinez et validez dans le navigateur `PatchReviewDrawer` |

---

## Packages

| Package | Ce qu’il contient |
|---|---|
| `@storyboard-os/core` | Primitives génériques de storyboard : éléments, connexions, CRUD de graphe immuable de niveau 0, Tarjan SCC, ordonnancement cycle-safe de Kahn, propositions de correctifs comparatives Feature Pass C3, validation structurelle. Aucune dépendance d’exécution. |
| `@storyboard-os/routing` | Construction d’URL symétrique et analyse d’itinéraire sans erreur (`parseBoardRoute` / `parseProjectRoute`). Aucune dépendance d’exécution. |
| `@storyboard-os/storage` | Stockage de projet agnostique du domaine IndexedDB avec file d’attente d’écriture asynchrone sérialisée, `localStorage` de secours/migration, mise en quarantaine des enregistrements corrompus et `.storyboard.json` Project Packs protégés contre les transferts (`HANDOFF_NOT_PROJECT_PACK`) et les propositions de correctifs (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Aucune dépendance d’exécution. |
| `@storyboard-os/canvas` | Moteur de rendu Konva : éléments, connexions, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2 badges d’aperçu, liste ARIA. Konva et React purs. |
| `@storyboard-os/rpg-domain` | Contrat d’écriture de jeux de rôle : 7 types d’éléments, 3 modèles, modèle de préparation, transfert topologique (`formatVersion: 1`), Post-C4 compilateurs spatiaux Godot `.tres` et World Forge `v1.1`, quête de démonstration Tollhouse Ledger. |
| `@storyboard-os/marketing-domain` | Contrat d’implémentation de campagne marketing : 9 types d’éléments, projection Forward-DAG pré-lancement + détection de cycles Tarjan SCC, étapes d’approbation, boucles de mesure, `formatVersion: 1` transfert, Post-C4 compilateurs de tâches CSV/JSON OWASP-safe. |
| `@storyboard-os/cinematic-domain` | Contrat de production cinématographique : 9 types de plans, langage de caméra structuré, signaux de VFX/audio/continuité, séquences avec fonction d’annulation, `formatVersion: 3` Production Brief, Post-C4 compilateurs Unreal Sequencer et OpenTimelineIO (`.otio`) JSON. |
| `@storyboard-os/screenplay-domain` | Contrat de structure de scénario : 8 types d’éléments, 7 types de connexions dramatiques, signaux de lecture à voix haute, dialogues en double, synchronisation du script, 3 modèles, `formatVersion: 1` transfert, Post-C4 compilateurs Fountain 1.1 et Final Draft v5 (`.fdx`). |
| `@storyboard-os/sidecar` | Module CLI Node `>=22.13` isolé (`storyboard-os`) avec `WorkspaceSandbox` confinement, codes de sortie structurés (`0` à `3`) et 10 commandes dans les quatre domaines d’application (y compris la génération de passerelle `compass`). Aucune dépendance npm externe. |
| `@storyboard-os/mcp` | Serveur MCP uniquement stdio v2 (`storyboard-os-mcp`, registre MCP officiel `io.github.mcp-tool-shop-org/storyboard-os`) exposant 10 outils C3-safe avec 4 indices `ToolAnnotations`, 4 invites guidées, ressources en lecture seule et aucun outil de modification de package dans le code. |

*(L’espace de travail interne `packages/storyboard-app-shell` est `"private": true` et consolide les éléments React partagés, les 50 étapes de `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer`, et les fonctions d’accès progressif au système de fichiers pour les quatre applications Astro.)*

## Applications

| Application | Définition |
|---|---|
| `rpg-storyboard` | Astro 7, module vertical pour la création de quêtes de RPG (`/projects`, `/templates`, `/storyboards/*`). |
| `marketing-storyboard` | Astro 7, module vertical pour la mise en œuvre de campagnes (`/projects`, `/campaigns/*`). |
| `cinematic-storyboard` | Astro 7, module vertical pour la production cinématographique et la création de séquences personnalisées (`/projects`, `/sequences/*`, `/reels/*`). |
| `screenplay-storyboard` | Astro 7, module vertical pour la structure du scénario, la lecture à voix haute et Fountain/FDX (`/projects`, `/templates`, `/scenes/*`). |

---

## Architecture

Storyboard OS isole deux plans sans sortie de données sur 20 limites imposées par Atlas :

```
Browser plane (static Astro 7 apps, strict connect-src 'none' CSP)
├── apps/rpg-storyboard        → rpg-domain, app-shell (private), canvas, routing, storage ('rpg-sb')
├── apps/marketing-storyboard  → marketing-domain, app-shell (private), canvas, routing, storage ('marketing-sb')
├── apps/cinematic-storyboard  → cinematic-domain, app-shell (private), canvas, routing, storage ('cinematic-sb')
└── apps/screenplay-storyboard → screenplay-domain, app-shell (private), canvas, routing, storage ('screenplay-sb')

Node local filesystem plane (zero network egress, WorkspaceSandbox)
├── @storyboard-os/sidecar     → core, storage, all 4 domain packages (0 external npm deps)
└── @storyboard-os/mcp         → sidecar, core, @modelcontextprotocol/server, zod (stdio-only v2)
```

Les paquets de domaine importent uniquement `@storyboard-os/core` et n’importent jamais les uns des autres. La collaboration entre le navigateur ↔ CLI/MCP se fait strictement via des paquets de projet locaux `.storyboard.json` et des propositions de correctifs contrastées `.storyboard-patch.json`, jamais via des sockets localhost.

Voir [`docs/architecture.md`](docs/architecture.md) pour plus de détails.

---

## Démarrage rapide

<!-- AUTOGEN-NOTE: Snapshot values (1611 tests, 107 pages) below are manually updated.
     Verify with: pnpm test (test count), pnpm build (page count).
     See docs/snapshot-checklist.md for every location that holds these snapshots. -->

```bash
pnpm install
pnpm dev              # starts rpg-storyboard at 127.0.0.1:4321
pnpm dev:marketing    # starts marketing-storyboard
pnpm dev:cinematic    # starts cinematic-storyboard
pnpm dev:screenplay   # starts screenplay-storyboard
pnpm test             # runs all package + app tests (1611 tests)
pnpm build            # builds all 4 apps (107 pages)
pnpm verify           # SPDX + docs + build + versions + pack + check + test + apps
```

**CLI Sidecar et serveur MCP :**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards

# Or generate a Tool Compass (v2.6+) progressive discovery gateway across creative studio servers
npx @storyboard-os/sidecar compass --workspace ./my-storyboards --out ./compass_config.json --allow-write --client claude
```

Prérequis : Node ≥ 22.13, pnpm ≥ 11.

---

## Modèle de confiance

Storyboard OS fonctionne sur **deux plans locaux strictement isolés** avec une absence totale de sortie de données réseau et de télémétrie :

- **Plan du navigateur (`connect-src 'none'` CSP) :** Les quatre applications verticales sont des sites HTML/JS statiques qui appliquent des en-têtes de navigateur `Content-Security-Policy` stricts (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). Les données du projet créé sont stockées strictement dans des bases de données IndexedDB isolées par vertical (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, avec une solution de repli `localStorage`). Les routes de référence SSG statiques n’accèdent jamais au stockage du navigateur. Les flux de paquets de projet `.storyboard.json` et de révision `.storyboard-patch.json` sans perte utilisent uniquement des sélecteurs/téléchargements de fichiers initiés par l’utilisateur.
- **Plan du système de fichiers local Node (`@storyboard-os/sidecar` et `@storyboard-os/mcp`) :** Strictement limité à `--workspace` via `WorkspaceSandbox` (`fs.realpath` bloquant le parcours de chemin, les liens symboliques, `.git/`, `.env*`, `node_modules/` et les charges utiles `>10 MiB`). En lecture seule par défaut (`--allow-write` et `--allow-overwrite` sont des options explicites). `@storyboard-os/mcp` s’exécute uniquement via stdio (`openWorldHint: false`) et n’expose **aucun outil de modification de paquet** dans le code (fonctionnalité de passage C3).
- **Données non affectées :** Aucun identifiant, aucune information de paiement, aucun compte, aucune synchronisation dans le cloud, aucune analyse et aucune télémétrie.

Voir [`SECURITY.md`](SECURITY.md) pour l’ensemble de l’étude d’assurance, la vérification de la provenance et le signalement des vulnérabilités.

---

## État

<!-- AUTOGEN-NOTE: Snapshot values below (1611 tests, 107 pages, 10 published packages, 4 apps) are
     manually updated. Verify with:
       pnpm test                       # tests passing
       pnpm build                      # pages built (count from Astro output)
       ls packages/ | wc -l            # workspace dirs (10 published + 1 private app-shell)
       ls apps/ | wc -l                # app count
     See docs/snapshot-checklist.md for every doc location that holds these. -->

```
v1.8.0 — Steering Governor (bounded subgraph windowing, DAG auto-layout, 4 guided MCP prompts, zero-egress FSA folder live-watch, World Forge v1.1 spatial bindings)
1611/1611 tests passing
107/107 pages built
10 published packages · 4 apps
```

| Phase | Description | État |
|---|---|---|
| 0A–0M | Preuve de concept pour la création de RPG + extraction du monorepos (noyau, domaine, canevas, routage) | ✅ |
| 1A–1F | Visibilité de la branche/de l’état, modèle de préparation, transfert de quête, galerie de modèles, commandes de la zone d’affichage | ✅ |
| 2A–2F | Création durable de projets RPG, modifications en ligne, persistance des progrès, transfert de projet en direct | ✅ |
| M-0A–0D | Module vertical marketing : domaine de campagne, préparation au lancement, chemin critique, étapes d’approbation, exportation du résumé | ✅ |
| C-0A–0D | Module vertical cinématographique : domaine de la séquence/caméra/VFX/audio, signaux de production, exportation du résumé de production | ✅ |
| H-1A | Renforcement du noyau : types de connexion génériques, les domaines gèrent leur propre vocabulaire | ✅ |
| v1.2.0 | Renforcement de la sécurité : validateur sans exception, résilience du stockage, jetons de conception, liste ARIA, Astro + porte d’audit | ✅ |
| v1.3.0–1.3.3 | 9 modèles d’or, SequencePlaylist cinématographique, imbrication/réduction, schémas JSON, OpenSSF Passing, `fast-check` suites de fuzz, pnpm 11, CSP strict `connect-src 'none'`, `shipcheck` portes | ✅ |
| v1.4.0 | Persistance et portabilité multi-verticales : `@storyboard-os/storage` IndexedDB stockage + `.storyboard.json` paquets de projet + marketing et `/projects` cinématographique | ✅ |
| v1.5.0 | Parité privée `@storyboard-os/app-shell`, analyseur de routage symétrique, Post-C4 adaptateurs de compilation (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON), OpenSSF Silver | ✅ |
| v1.6.0 | CRUD du graphique de niveau 0 et 50 étapes d’annulation/rétablissement (`TopologyToolbar`), DAG avant Marketing + SCC de Tarjan, séquences cinématographiques annulables, **quatrième module vertical du scénario** (lecture à voix haute + Fountain 1.1 et Final Draft `.fdx`), **@storyboard-os/sidecar** CLI, **@storyboard-os/mcp** v2 serveur stdio + registre MCP officiel `server.json`, et navigateur **PatchReviewDrawer** + pont FSA progressif | ✅ |
| v1.7.0 | **Boussole d’outils `v2.6.0+`, passerelle MCP progressive** : `WorkspaceSandbox` CLI confiné `storyboard-os compass` (`creative-worlds` / `solo` / `full-creative` préréglages, profil Intel NPU `127.0.0.1:11491`, C3 valeurs par défaut en lecture seule) et créateurs de fragments clients `@storyboard-os/mcp` | ✅ |
| v1.8.0 | **Gouverneur de direction OS interne** : `inspectSubgraph` limité (`storyboard_inspect_subgraph`), DAG déterministe de Kahn + SCC de Tarjan + disposition automatique AABB sur les correctifs `add_frame` C3 non positionnés, 4 invites MCP guidées, puces de personnalité/d’attitude et file d’attente multi-propositions dans `PatchReviewDrawer`, surveillance en direct de Chromium `"Link Folder"` sans sortie de données (`connect-src 'none'` préservé) et liaisons spatiales `WorldForgePack v1.1.0` | ✅ |

---

## Démonstrations et catalogues publiés (SSG)

| Domaine d’application | Démonstration | Modèles |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinématique | `/sequences/demo-launch-trailer` · séquence `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| Scénario | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## Documentation

- [`docs/architecture.md`](docs/architecture.md) : séparation des paquets, isolation à deux plans, règles de dépendance, limite de stockage du projet
- [`docs/operator-playbook.md`](docs/operator-playbook.md) : manuel de publication et de registre MCP, liste de contrôle du nouveau module vertical, récupération du stockage IndexedDB, commandes CLI/MCP
- [`docs/product-brief.md`](docs/product-brief.md) : en quoi consiste Storyboard OS, utilisateur cible, avertissements de dérive, étapes d’acceptation
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) : contrat de création de jeu RPG, modèle de préparation, exportation du transfert
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) : contrat de mise en œuvre de campagne marketing, préparation au lancement, chemin critique
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) : storyboard de production cinématographique, signaux de production, langage de la caméra
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) : plan architectural durable `v1.6.0` 11-PR et suivi
- [`SECURITY.md`](SECURITY.md) : modèle de confiance à deux plans, étude d’assurance, vérification de la provenance et de la liste des matériaux (SBOM)
- [`CHANGELOG.md`](CHANGELOG.md) : historique des versions
- [Page d’accueil](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Manuel](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

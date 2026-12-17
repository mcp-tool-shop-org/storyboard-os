<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.md">English</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

Una piattaforma di creazione di storie visive, per la realizzazione di narrazioni implementabili (missioni, campagne, sequenze cinematografiche, sceneggiature e la logica di produzione che le collega), abbinata a un componente CLI isolato dalla rete e a un server MCP v2 standard.

**Quattro aree di applicazione, una piattaforma:**

| Area di applicazione | Dominio |
|---|---|
| `rpg-storyboard` | Missione/narrazione di un gioco di ruolo (RPG) — creazione pronta per l'implementazione + Godot `.tres` |
| `marketing-storyboard` | Lancio di una campagna — percorso critico Forward-DAG, rilevamento di cicli Tarjan SCC, approvazioni + attività CSV/JSON |
| `cinematic-storyboard` | Trailer/scena/video esplicativo — storyboard di produzione, sequenze personalizzate modificabili, + Unreal Sequencer & OpenTimelineIO (`.otio`) JSON |
| `screenplay-storyboard` | Struttura della sceneggiatura — segnali per la lettura a tavolino, dialoghi doppi, suddivisione in ottavi di pagina + Fountain 1.1 & Final Draft `.fdx` |

Tutti e quattro sono prodotti, non demo. Nessuno importa dati dagli altri.

---

## Cos'è Storyboard OS

Una struttura organizzata per la progettazione di **narrazioni implementabili**. Ogni elemento sulla tela rappresenta un momento, una ripresa o una scena con:
- Condizioni di ingresso e uscita (o intestazioni, linguaggio della telecamera, stati del cliente)
- Modifiche di stato (flag, variabili, stato del mondo, archi di sviluppo/risoluzione)
- Risorse necessarie per la fase di produzione
- Criteri di test con verifiche di successo/fallimento
- Lista di controllo per l'implementazione

La struttura visualizza la logica di produzione, non solo la sequenza della storia. Le connessioni trasmettono significato specifico per il dominio: rami di scelta, archi di conseguenza, approvazioni, stacchi, collegamenti di sviluppo/risoluzione. CRUD completo della topologia (`TopologyToolbar`), 50 passaggi di Annulla/Ripeti e revisione comparativa affiancata (`PatchReviewDrawer`) sono disponibili in tutte e quattro le aree di applicazione.

## Cos'è che Storyboard OS non è

- Uno strumento generico per la creazione di diagrammi o una lavagna virtuale
- Uno strumento per gestire sessioni o un aiuto per il Game Master
- Un wiki per la creazione di mondi o un database di informazioni
- Uno strumento per la gestione di progetti o la pianificazione (nessuna data di scadenza, nessuna assegnazione di responsabilità, nessun budget)
- Uno strumento di cablaggio automatico basato sull'intelligenza artificiale (la funzione "Feature Pass" C3 vieta la generazione silenziosa di grafici; gli agenti propongono 2-4 varianti comparative e l'utente conferma l'operazione aggiungendola alla pila di Annulla)

Se un utente potesse confondere questo con uno di questi strumenti, il prodotto si sarebbe discostato dal suo scopo.

---

## Funzionalità di creazione (tutte e 4 le aree di applicazione)

In tutte e quattro le aree di applicazione, un autore può creare un progetto completo dall'inizio fino al prodotto finale compilato, senza uscire dal browser:

| Funzionalità | Cosa si ottiene |
|---|---|
| **Local-first projects** | Si parte da 12 modelli "Gold" (tre per area di applicazione) e si salvano le modifiche localmente in archivi isolati per ciascuna area IndexedDB |
| **CRUD completo della topologia e Annulla/Ripeti** | Condiviso `TopologyToolbar` per aggiungere, duplicare, collegare ed eliminare a cascata elementi/connessioni con una cronologia di 50 passaggi `Ctrl+Z` / `Ctrl+Shift+Z` e un tempo di coalescenza di trascinamento di 750 ms |
| **Specifiche e monitoraggio dei progressi in linea** | Modificare tutti i campi delle specifiche del dominio in linea; spuntare le liste di controllo e i criteri di test in `project.progress` senza modificare le stringhe delle specifiche |
| **Derived board signals** | Prontezza per RPG (`STATE`/`SPEC`), percorso critico Forward-DAG per il marketing + rilevamento di cicli Tarjan SCC (`MARKETING_DEPENDENCY_CYCLE`), segnali di produzione cinematografica + sequenze modificabili, segnali per la lettura a tavolino della sceneggiatura (`P`) |
| **Lossless Project Packs** | Esportazione/importazione `.storyboard.json` (`schemaVersion: 1`) con supporto progressivo per l'API Chromium File System Access (`Save Pack`) e rigide barriere di importazione C3/C4 |
| **Trasferimenti C4 portatili e compilatori Post-C4** | Rigenerare Markdown in diretta + JSON convalidato dallo schema (`formatVersion` 1 o 3), quindi compilare rigorosamente in post-C4 per Godot 4, CSV/JSON OWASP-safe, Unreal Sequencer & OpenTimelineIO (`.otio`) JSON, Fountain 1.1 o Final Draft v5 |
| **Componente CLI isolato dalla rete e MCP v2** | Ispezionare, convalidare, verificare i segnali, confrontare, compilare e proporre 2-4 varianti comparative `.storyboard-patch.json` tramite `storyboard-os` o solo tramite stdio `@storyboard-os/mcp`, quindi rivedere e confermare nel browser `PatchReviewDrawer` |

---

## Pacchetti

| Pacchetto | Cosa contiene |
|---|---|
| `@storyboard-os/core` | Primitivi di storyboard generici: elementi, connessioni, CRUD del grafico di livello 0 immutabile, Tarjan SCC, ordinamento Kahn sicuro per cicli, proposte di patch comparative di "Feature Pass" C3, convalida strutturale. Nessuna dipendenza in fase di esecuzione. |
| `@storyboard-os/routing` | Costruzione di URL simmetrica e analisi di percorsi senza errori (`parseBoardRoute` / `parseProjectRoute`). Nessuna dipendenza in fase di esecuzione. |
| `@storyboard-os/storage` | Archivio di progetti indipendente dal dominio IndexedDB, con coda di scrittura asincrona serializzata, `localStorage` meccanismo di fallback/migrazione, quarantena per record corrotti e `.storyboard.json` Project Packs protetti contro trasferimenti non autorizzati (`HANDOFF_NOT_PROJECT_PACK`) e proposte di patch (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Nessuna dipendenza in fase di esecuzione. |
| `@storyboard-os/canvas` | Renderer Konva canvas: elementi, connessioni, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2 badge di anteprima, casella di elenco ARIA. Solo Konva + componenti React. |
| `@storyboard-os/rpg-domain` | Contratto di creazione di giochi RPG: 7 tipi di elementi, 3 modelli, modello di prontezza, trasferimento topologico (`formatVersion: 1`), Post-C4 compilatori spaziali Godot `.tres` & World Forge `v1.1`, demo di missione di Tollhouse Ledger. |
| `@storyboard-os/marketing-domain` | Contratto di implementazione di campagne di marketing: 9 tipi di elementi, Pre-Launch Forward Projection + rilevamento di cicli Tarjan SCC, approvazioni, cicli di misurazione, `formatVersion: 1` trasferimento, Post-C4 compilatori di attività CSV/JSON OWASP-safe. |
| `@storyboard-os/cinematic-domain` | Contratto di produzione cinematografica: 9 tipi di riprese, linguaggio della telecamera strutturato, segnali VFX/audio/continuità, sequenze multiple modificabili, `formatVersion: 3` Production Brief, Post-C4 Unreal Sequencer & OpenTimelineIO (`.otio`) compilatori JSON. |
| `@storyboard-os/screenplay-domain` | Contratto di struttura della sceneggiatura: 8 tipi di elementi, 7 tipi di connessioni drammatiche, segnali per la lettura a tavolino, dialoghi doppi, tempistica della sceneggiatura, 3 modelli, `formatVersion: 1` trasferimento, Post-C4 compilatori Fountain 1.1 & Final Draft v5 (`.fdx`). |
| `@storyboard-os/sidecar` | Componente CLI Node `>=22.13` isolato dalla rete (`storyboard-os`) con `WorkspaceSandbox` isolamento, codici di uscita strutturati (`0` fino a `3`) e 10 comandi in tutte e quattro le aree di applicazione (incluso il gateway `compass`). Nessuna dipendenza esterna npm. |
| `@storyboard-os/mcp` | Server MCP v2 solo stdio (`storyboard-os-mcp`, Registro ufficiale MCP `io.github.mcp-tool-shop-org/storyboard-os`) che espone 10 strumenti C3-safe con 4 suggerimenti `ToolAnnotations`, 4 istruzioni guidate, risorse in sola lettura e nessuno strumento di modifica dei pacchetti nel codice. |

*(Lo spazio di lavoro interno `packages/storyboard-app-shell` è `"private": true` e consolida le risorse React condivise, il flusso di lavoro in 50 passaggi `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer` e gli strumenti di accesso progressivo al file system per le quattro app Astro.)*

## App

| App | Cos'è |
|---|---|
| `rpg-storyboard` | Astro 7, strumento per la creazione di quest RPG (`/projects`, `/templates`, `/storyboards/*`). |
| `marketing-storyboard` | Astro 7, strumento per l'implementazione di campagne (`/projects`, `/campaigns/*`). |
| `cinematic-storyboard` | Astro 7, strumento per la produzione di contenuti cinematografici e la creazione di reel personalizzati (`/projects`, `/sequences/*`, `/reels/*`). |
| `screenplay-storyboard` | Astro 7, strumento per la struttura della sceneggiatura, la lettura a voce alta e l'utilizzo del formato Fountain/FDX (`/projects`, `/templates`, `/scenes/*`). |

---

## Architettura

Storyboard OS isola due piani a zero emissione attraverso 20 confini applicati da Atlas:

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

I pacchetti di dominio importano solo `@storyboard-os/core` e non importano mai l'uno dall'altro. La collaborazione tra browser e CLI/MCP avviene esclusivamente tramite pacchetti di progetto locali `.storyboard.json` e proposte di patch contrastive `.storyboard-patch.json`, mai tramite socket localhost.

Per maggiori dettagli, vedere [`docs/architecture.md`](docs/architecture.md).

---

## Guida rapida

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

**CLI Sidecar e server MCP:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards

# Or generate a Tool Compass (v2.6+) progressive discovery gateway across creative studio servers
npx @storyboard-os/sidecar compass --workspace ./my-storyboards --out ./compass_config.json --allow-write --client claude
```

Requisiti: Node ≥ 22.13, pnpm ≥ 11.

---

## Modello di fiducia

Storyboard OS opera su **due piani locali strettamente isolati** con zero emissione di rete in fase di esecuzione e zero telemetria:

- **Piano browser (`connect-src 'none'` CSP):** Tutte e quattro le app verticali sono siti HTML/JS statici che applicano rigorose intestazioni del browser `Content-Security-Policy` (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). I dati del progetto creato vengono archiviati esclusivamente in database IndexedDB isolati per ciascuna verticale (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, con fallback `localStorage`). Le rotte di riferimento SSG statiche non accedono mai all'archiviazione del browser. I flussi di pacchetti di progetto `.storyboard.json` e di revisione `.storyboard-patch.json` senza perdita di dati utilizzano solo selettori/download di file espliciti avviati dall'utente.
- **Piano del file system locale Node (`@storyboard-os/sidecar` e `@storyboard-os/mcp`):** Limitato strettamente a `--workspace` tramite `WorkspaceSandbox` (`fs.realpath` blocca il percorso di attraversamento, i collegamenti simbolici, `.git/`, `.env*`, `node_modules/` e i payload `>10 MiB`). In sola lettura per impostazione predefinita (`--allow-write` e `--allow-overwrite` sono opzioni esplicite). `@storyboard-os/mcp` viene eseguito solo tramite stdio (`openWorldHint: false`) e non espone **nessuno strumento che modifica i pacchetti** nel codice (Feature Pass C3).
- **Dati non toccati:** Nessuna credenziale, nessuna informazione di pagamento, nessun account, nessuna sincronizzazione cloud, nessuna analisi e nessuna telemetria.

Per il caso completo di garanzia, la verifica della provenienza e la segnalazione delle vulnerabilità, vedere [`SECURITY.md`](SECURITY.md).

---

## Stato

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

| Fase | Descrizione | Stato |
|---|---|---|
| 0A–0M | Prova di creazione di RPG + estrazione del monorepo (core, dominio, canvas, routing) | ✅ |
| 1A–1F | Visibilità di ramo/stato, modello di prontezza, passaggio della quest, galleria di modelli, controlli della finestra di visualizzazione | ✅ |
| 2A–2F | Creazione di progetti RPG durevoli, modifiche in linea, persistenza dei progressi, passaggio di progetti in tempo reale | ✅ |
| M-0A–0D | Verticale di marketing: dominio della campagna, prontezza al lancio, percorso critico, gate di approvazione, esportazione del brief | ✅ |
| C-0A–0D | Verticale cinematografica: dominio di ripresa/camera/VFX/audio, segnali di produzione, esportazione del brief di produzione | ✅ |
| H-1A | Rafforzamento del core: tipi di connessione generici, i domini possiedono il proprio vocabolario | ✅ |
| v1.2.0 | Rafforzamento della salute: validatore senza eccezioni, resilienza dello store, token di progettazione, elenco ARIA, Astro + gate di controllo | ✅ |
| v1.3.0–1.3.3 | 9 modelli gold, cinematografico SequencePlaylist, nidificazione/collasso, schemi JSON, OpenSSF Passing, `fast-check` suite di fuzzing, pnpm 11, CSP rigoroso `connect-src 'none'`, `shipcheck` gate | ✅ |
| v1.4.0 | Persistenza e portabilità multi-verticale: `@storyboard-os/storage` IndexedDB store + `.storyboard.json` Project Packs + Marketing e Cinematic `/projects` | ✅ |
| v1.5.0 | Parità privata `@storyboard-os/app-shell`, parser di routing simmetrico, Post-C4 adattatori di compilazione (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON), OpenSSF Silver | ✅ |
| v1.6.0 | CRUD del grafico di livello 0 e annullamento/ripetizione in 50 passaggi (`TopologyToolbar`), Marketing Forward-DAG + Tarjan SCC, reel cinematografici annullabili, **quarta verticale della sceneggiatura** (lettura a voce alta + Fountain 1.1 e Final Draft `.fdx`), **@storyboard-os/sidecar** CLI, **@storyboard-os/mcp** v2 server stdio + registro MCP ufficiale `server.json` e browser **PatchReviewDrawer** + bridge FSA progressivo | ✅ |
| v1.7.0 | **Tool Compass `v2.6.0+` gateway MCP progressivo:** `WorkspaceSandbox`-confined `storyboard-os compass` CLI (`creative-worlds` / `solo` / `full-creative` preset, profilo Intel NPU `127.0.0.1:11491`, C3 impostazioni predefinite in sola lettura) e `@storyboard-os/mcp` builder di snippet client | ✅ |
| v1.8.0 | **Internal OS Steering Governor:** `inspectSubgraph` limitato (`storyboard_inspect_subgraph`), Kahn DAG deterministico + Tarjan SCC + layout AABB automatico su patch `add_frame` C3 non posizionate, 4 prompt MCP guidati, chip di personalità/posizione e coda multi-proposta in `PatchReviewDrawer`, Chromium `"Link Folder"` live-watch a zero emissione (`connect-src 'none'` preservato) e `WorldForgePack v1.1.0` binding spaziali | ✅ |

---

## Demo e cataloghi pubblicati (SSG)

| Area di applicazione | Demo | Modelli |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinematografica | `/sequences/demo-launch-trailer` · reel `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| Sceneggiatura | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## Documentazione

- [`docs/architecture.md`](docs/architecture.md) — separazione dei pacchetti, isolamento a due piani, regole di dipendenza, confine di archiviazione del progetto
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — procedura di rilascio e registro MCP, checklist per la nuova verticale, ripristino dello store IndexedDB, comandi CLI/MCP
- [`docs/product-brief.md`](docs/product-brief.md) — cos'è Storyboard OS, utente di destinazione, avvisi di deriva, gate di accettazione
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — contratto di creazione di giochi RPG, modello di prontezza, esportazione del passaggio
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — contratto di implementazione della campagna di marketing, prontezza al lancio, percorso critico
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — storyboard di produzione cinematografica, segnali di produzione, linguaggio della telecamera
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — blueprint architettonico durevole `v1.6.0` 11-PR e tracker
- [`SECURITY.md`](SECURITY.md) — modello di fiducia a due piani, caso di garanzia, verifica della provenienza e SBOM
- [`CHANGELOG.md`](CHANGELOG.md) — cronologia dei rilasci
- [Pagina di destinazione](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Manuale](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

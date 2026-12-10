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

Una piattaforma di creazione di storie visive per la realizzazione di narrazioni implementabili: missioni, campagne, sequenze cinematografiche, sceneggiature e la logica di produzione che le collega, abbinata a un componente CLI isolato dalla rete e a un server MCP v2 stdio.

**Quattro aree di applicazione, una piattaforma:**

| Area di applicazione | Dominio |
|---|---|
| `rpg-storyboard` | Missioni/narrazione di giochi di ruolo (RPG) — creazione pronta per l'implementazione + Godot `.tres` |
| `marketing-storyboard` | Lancio di una campagna — percorso critico Forward-DAG, rilevamento di cicli Tarjan SCC, approvazioni + attività CSV/JSON |
| `cinematic-storyboard` | Trailer/scena/video esplicativo — storyboard di produzione, sequenze personalizzate modificabili, + Unreal Sequencer JSON |
| `screenplay-storyboard` | Struttura della sceneggiatura — segnali di lettura a tavolino, dialoghi doppi, ottavi di pagina + Fountain 1.1 e Final Draft `.fdx` |

Tutti e quattro sono prodotti, non demo. Nessuno importa dati dagli altri.

---

## Cos'è Storyboard OS

Una struttura organizzata per la progettazione di **narrazioni implementabili**. Ogni elemento sulla tela rappresenta un momento, una ripresa o una scena con:
- Condizioni di ingresso e uscita (o indicazioni di scena, linguaggio della telecamera, stati del cliente)
- Modifiche di stato (flag, variabili, stato del mondo, archi di sviluppo/risoluzione)
- Risorse necessarie per la fase di produzione
- Criteri di test con verifiche di successo/fallimento
- Lista di controllo per l'implementazione

La struttura visualizza la logica di produzione, non solo la sequenza della storia. Le connessioni trasmettono significato specifico per il dominio: rami di scelta, archi di conseguenza, approvazioni, stacchi, collegamenti di sviluppo/risoluzione. CRUD completo della topologia (`TopologyToolbar`), 50 passaggi di Annulla/Ripeti e revisione comparativa affiancata (`PatchReviewDrawer`) sono disponibili in tutte e quattro le aree di applicazione.

## Cos'è che Storyboard OS non è

- Uno strumento generico per la creazione di diagrammi o una lavagna virtuale
- Uno strumento per gestire sessioni o assistere il Game Master
- Un wiki per la creazione di mondi o un database di informazioni
- Uno strumento per la gestione di progetti o la pianificazione (nessuna data di scadenza, nessuna assegnazione di responsabilità, nessun budget)
- Uno strumento di cablaggio automatico basato sull'intelligenza artificiale (la funzione Feature Pass C3 vieta la generazione silenziosa di grafici; gli agenti propongono 2-4 varianti comparative e l'utente conferma l'operazione nella cronologia Annulla)

Se un utente potesse confondere questo con uno di questi strumenti, il prodotto si sarebbe discostato dal suo scopo.

---

## Funzionalità di creazione (tutte e 4 le aree di applicazione)

In tutte e quattro le aree di applicazione, un autore può creare un progetto completo dall'inizio fino al prodotto finale compilato senza uscire dal browser:

| Funzionalità | Cosa si ottiene |
|---|---|
| **Local-first projects** | Inizia con 12 modelli Gold (tre per ogni area tematica) e salva le modifiche localmente in archivi isolati per ciascuna area tematica IndexedDB. |
| **CRUD completo della topologia e Annulla/Ripeti** | Condiviso `TopologyToolbar` per aggiungere, duplicare, collegare ed eliminare a cascata elementi/connessioni con una cronologia di 50 passaggi `Ctrl+Z` / `Ctrl+Shift+Z` e un tempo di coalescenza di trascinamento di 750 ms |
| **Specifiche e monitoraggio dei progressi in linea** | Modificare tutti i campi delle specifiche del dominio in linea; spuntare le caselle delle liste di controllo e dei criteri di test in `project.progress` senza modificare le stringhe delle specifiche |
| **Derived board signals** | Prontezza per RPG (`STATE`/`SPEC`), percorso critico Forward-DAG per il marketing + rilevamento di cicli Tarjan SCC (`MARKETING_DEPENDENCY_CYCLE`), segnali di produzione cinematografica + sequenze modificabili, segnali di lettura a tavolino per la sceneggiatura (`P`) |
| **Lossless Project Packs** | Esportazione/importazione `.storyboard.json` (`schemaVersion: 1`) con supporto progressivo per l'API Chromium File System Access (`Save Pack`) e rigide barriere di importazione C3/C4 |
| **Trasferimenti C4 portatili e compilatori Post-C4** | Rigenera Markdown in tempo reale + JSON convalidato tramite schema (`formatVersion` 1 o 3), quindi compila rigorosamente in post-C4 per Godot 4, CSV/JSON sicuro secondo gli standard OWASP, JSON per Unreal Sequencer, Fountain 1.1 o Final Draft v5. |
| **Componente CLI isolato dalla rete e MCP v2** | Ispezionare, convalidare, verificare i segnali, confrontare, compilare e proporre 2-4 varianti comparative `.storyboard-patch.json` tramite `storyboard-os` o solo stdio `@storyboard-os/mcp`, quindi rivedere e confermare nel browser `PatchReviewDrawer` |

---

## Pacchetti

| Pacchetto | Cosa contiene |
|---|---|
| `@storyboard-os/core` | Primitivi generici per storyboard: elementi, connessioni, CRUD del grafico di livello 0 immutabile, Tarjan SCC, ordinamento Kahn sicuro per cicli, proposte di patch comparative di Feature Pass C3, convalida strutturale. Nessuna dipendenza in fase di esecuzione. |
| `@storyboard-os/routing` | Costruzione di URL simmetrica e analisi di percorsi senza errori (`parseBoardRoute` / `parseProjectRoute`). Nessuna dipendenza in fase di esecuzione. |
| `@storyboard-os/storage` | Archivio di progetti indipendente dal dominio IndexedDB con coda di scrittura asincrona serializzata, fallback/migrazione `localStorage`, quarantena dei record corrotti e pacchetti di progetto `.storyboard.json` protetti contro trasferimenti (`HANDOFF_NOT_PROJECT_PACK`) e proposte di patch (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Nessuna dipendenza in fase di esecuzione. |
| `@storyboard-os/canvas` | Renderer Konva canvas: elementi, connessioni, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2 badge di anteprima, casella di elenco ARIA. Solo Konva + componenti React. |
| `@storyboard-os/rpg-domain` | Contratto per la creazione di giochi RPG: 7 tipi di elementi, 3 modelli, modello di prontezza, trasferimento topologico (`formatVersion: 1`), Post-C4 compilatore Godot `.tres`, demo di Tollhouse Ledger. |
| `@storyboard-os/marketing-domain` | Contratto per l'implementazione di campagne di marketing: 9 tipi di elementi, Pre-Launch Forward Projection + rilevamento di cicli Tarjan SCC, approvazioni, cicli di misurazione, `formatVersion: 1` trasferimento, Post-C4 compilatori di attività CSV/JSON OWASP-safe. |
| `@storyboard-os/cinematic-domain` | Contratto per la produzione cinematografica: 9 tipi di riprese, linguaggio della telecamera strutturato, segnali VFX/audio/continuità, sequenze multiple modificabili, `formatVersion: 3` Production Brief, Post-C4 compilatore Unreal Sequencer JSON. |
| `@storyboard-os/screenplay-domain` | Contratto sulla struttura della sceneggiatura: 8 tipi di fotogramma, 7 tipi di connessione drammatica, segnali per la lettura a voce alta, dialoghi doppi, tempistica della sceneggiatura, 3 modelli, `formatVersion: 1` passaggio di consegne, Post-C4 compilatori per Fountain 1.1 e Final Draft v5 (`.fdx`). |
| `@storyboard-os/sidecar` | CLI Node isolata `>=22.13` (`storyboard-os`) con `WorkspaceSandbox` restrizioni, codici di uscita strutturati (da `0` a `3`) e 9 comandi in tutte e quattro le aree tematiche. Nessuna dipendenza esterna da npm. |
| `@storyboard-os/mcp` | Server MCP v2 solo stdio (`storyboard-os-mcp`, Registro ufficiale MCP `io.github.mcp-tool-shop-org/storyboard-os`) che espone 9 strumenti C3-safe con 4 suggerimenti `ToolAnnotations`, risorse in sola lettura e nessun strumento di modifica dei pacchetti nel codice. |

*(Lo spazio di lavoro interno `packages/storyboard-app-shell` è `"private": true` e consolida i componenti React condivisi, 50 passaggi di `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer` e gli helper progressivi per il File System Access per le quattro app Astro.)*

## App

| App | Cos'è |
|---|---|
| `rpg-storyboard` | Astro 7, strumento per la creazione di quest per giochi di ruolo (`/projects`, `/templates`, `/storyboards/*`). |
| `marketing-storyboard` | Astro 7, strumento per l'implementazione di campagne (`/projects`, `/campaigns/*`). |
| `cinematic-storyboard` | Astro 7, strumento per la produzione di contenuti cinematografici e la creazione di reel personalizzati (`/projects`, `/sequences/*`, `/reels/*`). |
| `screenplay-storyboard` | Astro 7, strumento per la strutturazione di sceneggiature, la lettura a voce alta e l'utilizzo di Fountain/FDX (`/projects`, `/templates`, `/scenes/*`). |

---

## Architettura

Storyboard OS isola due piani a zero emissione di dati attraverso 20 confini applicati da Atlas:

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

I pacchetti di dominio importano solo `@storyboard-os/core` e non importano mai l'uno dall'altro. La collaborazione tra Browser e CLI/MCP avviene esclusivamente tramite pacchetti di progetto locali `.storyboard.json` e proposte di patch comparative `.storyboard-patch.json`, mai tramite socket localhost.

Per maggiori dettagli, consultare [`docs/architecture.md`](docs/architecture.md).

---

## Guida rapida

<!-- AUTOGEN-NOTE: Snapshot values (1580 tests, 107 pages) below are manually updated.
     Verify with: pnpm test (test count), pnpm build (page count).
     See docs/snapshot-checklist.md for every location that holds these snapshots. -->

```bash
pnpm install
pnpm dev              # starts rpg-storyboard at 127.0.0.1:4321
pnpm dev:marketing    # starts marketing-storyboard
pnpm dev:cinematic    # starts cinematic-storyboard
pnpm dev:screenplay   # starts screenplay-storyboard
pnpm test             # runs all package + app tests (1580 tests)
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
```

Requisiti: Node ≥ 22.13, pnpm ≥ 11.

---

## Modello di fiducia

Storyboard OS opera su **due piani locali strettamente isolati** con zero emissione di dati di rete in fase di esecuzione e zero telemetria:

- **Livello browser (`connect-src 'none'` CSP):** Tutte e quattro le applicazioni per area tematica sono siti HTML/JS statici che applicano rigorose intestazioni del browser `Content-Security-Policy` (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). I dati del progetto vengono salvati esclusivamente in database isolati per ciascuna area tematica IndexedDB (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, con fallback `localStorage`). Le rotte di riferimento SSG statiche non accedono mai all'archiviazione del browser. Il pacchetto di progetto lossless `.storyboard.json` e i flussi di revisione `.storyboard-patch.json` utilizzano esclusivamente selettori/download di file avviati dall'utente.
- **Livello del file system locale di Node (`@storyboard-os/sidecar` e `@storyboard-os/mcp`):** Rigorosamente limitato a `--workspace` tramite `WorkspaceSandbox` (`fs.realpath` che blocca l'attraversamento del percorso, i collegamenti simbolici, `.git/`, `.env*`, `node_modules/` e i payload `>10 MiB`). In modalità sola lettura per impostazione predefinita (`--allow-write` e `--allow-overwrite` sono opzioni esplicite). `@storyboard-os/mcp` viene eseguito solo tramite stdio (`openWorldHint: false`) e non espone **nessuno strumento che modifica il pacchetto** nel codice (Feature Pass C3).
- **Dati non toccati:** Nessuna credenziale, nessuna informazione di pagamento, nessun account, nessuna sincronizzazione cloud, nessuna analisi e nessuna telemetria.

Per il caso completo di garanzia, la verifica della provenienza e la segnalazione delle vulnerabilità, consultare [`SECURITY.md`](SECURITY.md).

---

## Stato

<!-- AUTOGEN-NOTE: Snapshot values below (1580 tests, 107 pages, 10 published packages, 4 apps) are
     manually updated. Verify with:
       pnpm test                       # tests passing
       pnpm build                      # pages built (count from Astro output)
       ls packages/ | wc -l            # workspace dirs (10 published + 1 private app-shell)
       ls apps/ | wc -l                # app count
     See docs/snapshot-checklist.md for every doc location that holds these. -->

```
v1.6.0 — Topology CRUD & 50-step Undo/Redo, Screenplay 4th vertical, Air-gapped Sidecar CLI & MCP v2
1580/1580 tests passing
107/107 pages built
10 published packages · 4 apps
```

| Fase | Descrizione | Stato |
|---|---|---|
| 0A–0M | Prova di creazione di quest per giochi di ruolo + estrazione del monorepo (core, dominio, canvas, routing) | ✅ |
| 1A–1F | Visibilità di ramo/stato, modello di prontezza, passaggio di quest, galleria di modelli, controlli della finestra di visualizzazione | ✅ |
| 2A–2F | Creazione di progetti di giochi di ruolo durevoli, modifiche inline, persistenza dei progressi, passaggio di progetti in tempo reale | ✅ |
| M-0A–0D | Verticale di marketing: dominio della campagna, prontezza al lancio, percorso critico, gate di approvazione, esportazione del brief | ✅ |
| C-0A–0D | Verticale cinematografico: dominio di riprese/telecamera/VFX/audio, segnali di produzione, esportazione del brief di produzione | ✅ |
| H-1A | Rafforzamento del core: tipi di connessione generici, i domini possiedono il proprio vocabolario | ✅ |
| v1.2.0 | Rafforzamento della salute: validatore senza eccezioni, resilienza dello store, token di progettazione, elenco ARIA, Astro + gate di controllo | ✅ |
| v1.3.0–1.3.3 | 9 modelli Gold, cinematografico SequencePlaylist, nidificazione/collasso, schemi JSON, OpenSSF Passing, `fast-check` suite di test, pnpm 11, CSP rigoroso `connect-src 'none'`, `shipcheck` gate. | ✅ |
| v1.4.0 | Persistenza e portabilità multi-verticale: `@storyboard-os/storage` IndexedDB store + `.storyboard.json` Project Packs + Marketing e Cinematic `/projects` | ✅ |
| v1.5.0 | Parità privata `@storyboard-os/app-shell`, parser di routing simmetrico, Post-C4 adattatori di compilazione (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON), OpenSSF Silver | ✅ |
| v1.6.0 | CRUD del grafico di livello 0 e 50 passaggi di Annulla/Ripeti (`TopologyToolbar`), Marketing Forward-DAG + Tarjan SCC, reel cinematografici annullabili, **quarta area tematica della sceneggiatura** (lettura a voce alta + Fountain 1.1 e Final Draft `.fdx`), CLI **@storyboard-os/sidecar**, server stdio **@storyboard-os/mcp** v2 + Registro MCP ufficiale `server.json` e bridge browser **PatchReviewDrawer** + FSA progressivo. | ✅ |

---

## Demo e cataloghi pubblicati (SSG)

| Area di applicazione | Demo | Modelli |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinematografico | `/sequences/demo-launch-trailer` · reel `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| Sceneggiatura | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## Documentazione

- [`docs/architecture.md`](docs/architecture.md) — separazione dei pacchetti, isolamento a due piani, regole di dipendenza, confine di archiviazione del progetto
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — procedura di rilascio e del Registro MCP, checklist per la nuova verticale, ripristino dello store IndexedDB, comandi CLI/MCP
- [`docs/product-brief.md`](docs/product-brief.md) — cos'è Storyboard OS, utente di riferimento, avvisi di deriva, gate di accettazione
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — contratto di creazione di giochi di ruolo, modello di prontezza, esportazione del passaggio
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — contratto di implementazione della campagna di marketing, prontezza al lancio, percorso critico
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — storyboard di produzione cinematografica, segnali di produzione, linguaggio della telecamera
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — progetto architettonico `v1.6.0` a 11 PR e tracker
- [`SECURITY.md`](SECURITY.md) — modello di fiducia a due piani, caso di garanzia, verifica della provenienza e SBOM
- [`CHANGELOG.md`](CHANGELOG.md) — cronologia dei rilasci
- [Pagina di destinazione](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Manuale](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

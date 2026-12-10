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

Una piattaforma per la creazione di storie visive, pensata per la narrazione interattiva: missioni, campagne, sequenze cinematografiche e la logica di produzione che le collega.

**Tre aree di applicazione, una piattaforma:**

| Area di applicazione | Dominio |
|---|---|
| `rpg-storyboard` | Missioni/narrazione di giochi di ruolo (RPG): strumento di creazione pronto per l'implementazione. |
| `marketing-storyboard` | Lancio di una campagna: preparazione al lancio + percorso critico. |
| `cinematic-storyboard` | Trailer/cutscene/video esplicativo: creazione di storyboard per la produzione. |

Tutti e tre sono prodotti, non demo. Nessuno importa dati dagli altri.

---

## Cos'è Storyboard OS

Una struttura organizzata per la progettazione di **narrazioni implementabili**. Ogni elemento sulla tela rappresenta una scena con:
- Condizioni di ingresso e uscita
- Modifiche di stato (flag, variabili, stato del mondo)
- Risorse necessarie per la fase di produzione
- Criteri di test con verifiche di successo/fallimento
- Lista di controllo per l'implementazione

La struttura visualizza il flusso dello stato del gioco, non solo la sequenza della storia. Le connessioni trasmettono significato: rami di scelta, archi di conseguenze, sequenze principali, percorsi alternativi. Un progettista può leggere la struttura e capire cosa fa effettivamente il gioco.

## Cos'è Storyboard OS e cosa non è

- Uno strumento generico per la creazione di diagrammi o una lavagna virtuale
- Uno strumento per gestire sessioni di gioco o assistere il Game Master
- Un wiki per la creazione di mondi o un database di informazioni
- Un editor che si limita a creare alberi di dialogo
- Un'app per la preparazione di campagne

Se un utente potesse confondere questo con uno di questi, il prodotto si sarebbe discostato dal suo scopo.

---

## Cosa fa rpg-storyboard (Fase 2)

Dopo la Fase 2, un progettista può creare un progetto completo dall'inizio alla consegna senza uscire dal browser:

| Funzionalità | Cosa offre |
|---|---|
| **Project creation** | Crea un progetto con un nome specifico a partire da un modello; le posizioni e le modifiche sulla struttura vengono salvate in localStorage |
| **Visual board** | Flusso delle missioni e logica dei rami dello stato del gioco affiancati su una tela Konva |
| **Beat editing** | Modifica il titolo, il riepilogo e tutti i campi delle specifiche di implementazione direttamente sulla struttura |
| **Progress tracking** | Spunta gli elementi della lista di controllo per l'implementazione e i criteri di test per ogni scena; lo stato viene salvato anche dopo il riavvio |
| **Game-state signal** | Badge per ogni scena (STATO, SPEC/PARZIALE/BOZZA) senza uscire dalla struttura |
| **Implementation readiness** | Ogni scena mostra lo stato PRONTO/PARZIALE/BOZZA/BLOCCATO + cosa manca |
| **Project handoff** | Rigenerato dallo stato attuale del progetto: include il contenuto modificato, i progressi per ogni scena e la cronologia |
| **Quest handoff** | Esportazione statica in formato Markdown + JSON per le anteprime dei modelli |
| **Templates** | Tre punti di partenza per la produzione di giochi di ruolo, con sequenze di tipi di scena e motivazioni |
| **Board operations** | Zoom, panoramica, adattamento alla struttura, ripristino, scorciatoie da tastiera: navigazione utilizzabile su laptop |

La struttura è una superficie di creazione. L'ispettore delle scene è una specifica di implementazione modificabile. La consegna è un documento generato dallo stato reale del progetto, non un'istantanea statica.

### Funzionalità della Fase 1 (ancora presenti)

La Fase 1 ha stabilito l'area di applicazione per l'anteprima in sola lettura: rendering sulla tela, segnale dello stato del gioco, modello di preparazione all'implementazione, esportazione per la consegna delle missioni, galleria di modelli e navigazione sulla struttura. Tutte le funzionalità della Fase 1 sono preservate ed estese dalla Fase 2.

---

## Pacchetti

| Pacchetto | Cosa contiene |
|---|---|
| `@storyboard-os/core` | Elementi di base per storyboard generici: scena, connessione (generica per tipo), annotazione, modello, validatore strutturale. I domini gestiscono i propri vocabolari di connessione. |
| `@storyboard-os/rpg-domain` | Contratto per la creazione di giochi di ruolo: tipi di scena, campi di contenuto, modelli, modello di preparazione, generatore per la consegna, demo della missione Tollhouse Ledger. |
| `@storyboard-os/marketing-domain` | Contratto per l'implementazione di campagne di marketing: tipi di scena (pubblico, messaggio, punto di contatto, risorsa, approvazione, evento di lancio, misurazione), modello di preparazione al lancio, percorso critico, fasi di approvazione, cicli di misurazione, esportazione del brief della campagna, demo della campagna. |
| `@storyboard-os/cinematic-domain` | Contratto per la produzione cinematografica: 9 tipi di scena, linguaggio della telecamera, requisiti per VFX/audio/continuità, segnali di produzione (stato, carico, complessità, scene bloccate), consegna del brief di produzione, 3 modelli, sequenza demo del trailer. |
| `@storyboard-os/canvas` | Renderer per la tela Konva: scene, connessioni, selezione, trascinamento, badge di tipo, etichette di connessione, zoom/pan della finestra di visualizzazione. Configurazione del dominio passata. |
| `@storyboard-os/routing` | Helper URL configurabili: generazione del percorso per la struttura e le scene. Nessuna dipendenza. |
| `@storyboard-os/storage` | Archivio di progetti indipendente dal dominio IndexedDB, con coda di scrittura asincrona serializzata, `localStorage` meccanismo di fallback/migrazione, quarantena per i record corrotti e importazione/esportazione di pacchetti di progetti senza perdita di dati `.storyboard.json` (protetta da C4 contro i trasferimenti `formatVersion`). Nessuna dipendenza. |

## App

| App | Cos'è |
|---|---|
| `rpg-storyboard` | Prodotto Astro per la creazione di giochi di ruolo. Contiene: configurazione della tela RPG, ispettore delle scene, pagine di consegna, galleria di modelli, configurazione del percorso, layout della pagina. |
| `marketing-storyboard` | Storyboard Astro per l'implementazione di campagne. Contiene: configurazione della tela di marketing, struttura della campagna, ispettore delle scene, badge di preparazione al lancio, enfasi sul percorso critico, pannello dei blocchi al lancio, consegna del brief della campagna. |
| `cinematic-storyboard` | Storyboard Astro per la produzione cinematografica. Contiene: configurazione della tela cinematografica, struttura delle sequenze, ispettore delle scene (telecamera/VFX/audio/continuità), pannello dei segnali di produzione (stato/carico/complessità), consegna del brief di produzione. |

---

## Architettura

I pacchetti formano una catena di dipendenze pulita:

```
apps/rpg-storyboard
  → @storyboard-os/rpg-domain       (RPG game-authoring contract)
  → @storyboard-os/canvas           (Konva renderer, domain-configurable)
  → @storyboard-os/routing          (URL helpers)
  → @storyboard-os/storage          (IndexedDB 'rpg-sb' + Project Pack)

apps/marketing-storyboard
  → @storyboard-os/marketing-domain  (marketing campaign-implementation contract)
  → @storyboard-os/canvas            (same canvas, different config)
  → @storyboard-os/storage           (IndexedDB 'marketing-sb' + Project Pack)

apps/cinematic-storyboard
  → @storyboard-os/cinematic-domain  (cinematic production contract)
  → @storyboard-os/canvas            (same canvas, different config)
  → @storyboard-os/storage           (IndexedDB 'cinematic-sb' + Project Pack)

@storyboard-os/rpg-domain
  → @storyboard-os/core              (generic primitives)

@storyboard-os/marketing-domain
  → @storyboard-os/core              (generic primitives)

@storyboard-os/cinematic-domain
  → @storyboard-os/core              (generic primitives)

@storyboard-os/canvas
  → (no platform deps — pure Konva + React)

@storyboard-os/routing
  → (no deps — pure string helpers)

@storyboard-os/storage
  → (no deps — IndexedDB + Project Pack seawall)

@storyboard-os/core
  → (no deps)
```

Una quarta area di applicazione creerebbe il proprio pacchetto di dominio e riutilizzerebbe `@storyboard-os/core`, `@storyboard-os/canvas`, `@storyboard-os/routing` e `@storyboard-os/storage` senza toccare alcun pacchetto di dominio esistente. Tre aree di applicazione hanno ora dimostrato questo modello: zero modifiche alla tela, al core o al routing.

Consulta [`docs/architecture.md`](docs/architecture.md) per i dettagli completi.

---

## Guida rapida

<!-- AUTOGEN-NOTE: Snapshot values (1524 tests, 69 pages) below are manually updated.
     Verify with: pnpm test (test count), pnpm -r build (page count).
     See docs/snapshot-checklist.md for every location that holds these snapshots. -->

```bash
pnpm install
pnpm dev        # starts rpg-storyboard at 127.0.0.1:4321
pnpm test       # runs all package + app tests (1524 tests)
pnpm build      # builds all 3 apps (69 pages)
pnpm verify     # typecheck + test + build in one command (ship gate)
```

Requisiti: Node ≥ 22.13, pnpm ≥ 11.

L'ambito dei test viene filtrato automaticamente per includere solo i pacchetti `@storyboard-os/*` e `rpg-storyboard`; non include i workspace secondari nella directory principale.

---

## Modello di fiducia

Storyboard OS è un'**applicazione per browser esclusivamente locale** (tre sezioni verticali) — nessun server, nessun account, nessuna comunicazione in rete (applicata dal browser `Content-Security-Policy: connect-src 'none'`).

- **Dati interessati:** dati del progetto creati (specifiche di scene/inquadrature, posizioni sulla lavagna, avanzamento della lista di controllo/test, ordinamento personalizzato delle sequenze) memorizzati localmente in database IndexedDB isolati per ciascuna sezione verticale tramite `@storyboard-os/storage` (`rpg-sb`, `marketing-sb`, `cinematic-sb`, con fallback automatico `localStorage`). Le rotte statiche SSG (Static Site Generation) per demo/modelli non accedono mai all'archiviazione del browser. L'importazione/esportazione di pacchetti di progetto lossless `.storyboard.json` viene eseguita esclusivamente sul lato client.
- **Dati NON interessati:** nessuna credenziale, nessuna informazione di pagamento, nessun dato personale oltre a ciò che l'operatore digita nei campi di specifica modificabili o inserisce nei contenuti demo statici.
- **Nessuna richiesta di rete in fase di esecuzione.** Ogni applicazione è un sito statico. Dopo il caricamento iniziale della pagina, non vengono effettuate chiamate di rete.
- **Nessun telemetria.** Non vengono raccolti o trasmessi dati.

Consultare [`SECURITY.md`](SECURITY.md) per il modello completo di fiducia e la segnalazione di vulnerabilità.

---

## Stato

<!-- AUTOGEN-NOTE: Snapshot values below (1524 tests, 69 pages, 7 packages, 3 apps) are
     manually updated. Verify with:
       pnpm test                       # tests passing
       pnpm -r build                   # pages built (count from Astro output)
       ls packages/ | wc -l            # package count (7 published + 1 private app-shell)
       ls apps/ | wc -l                # app count
     See docs/snapshot-checklist.md for every doc location that holds these. -->

```
v1.5.0 — Private app-shell parity, routing/canvas extensibility, Post-C4 compile adapters
1524/1524 tests passing
69/69 pages built
7 published packages · 3 apps
```

| Fase | Descrizione | Stato |
|---|---|---|
| 0A–0F | Prova di creazione di RPG: tela, pagine di scene, modelli, demo di quest | ✅ |
| 0R | Riparazione + ri-ancoraggio: ogni fotogramma contiene le specifiche dello stato del gioco | ✅ |
| 0M | Migrazione a monorepo: core, dominio, tela, routing estratti | ✅ |
| 1A | Visualizzazione di rami e stati sulla tela | ✅ |
| 1B | Prontezza all'implementazione per ogni scena | ✅ |
| 1C | Esportazione della quest | ✅ |
| 1D | Galleria di modelli | ✅ |
| 1E | Operazioni sulla lavagna: zoom, panoramica, adattamento, controlli della finestra | ✅ |
| 1F | Chiusura del rilascio: documentazione, registro delle modifiche, note sull'architettura | ✅ |
| 2A | Creazione di progetti da modelli: persistenza localStorage | ✅ |
| 2B | Posizioni della lavagna persistenti per progetto | ✅ |
| 2C | Contenuti delle scene modificabili: i campi delle specifiche vengono mantenuti anche dopo il ricaricamento | ✅ |
| 2D | Persistenza della lista di controllo/avanzamento: separata dal testo delle specifiche | ✅ |
| 2E | Passaggio del progetto: rigenerato dallo stato del progetto salvato | ✅ |
| 2F | Chiusura del rilascio: documentazione, registro delle modifiche, note sull'architettura | ✅ |
| M-0A | Pacchetto di dominio di marketing: schema, segnali, modelli, convalida, demo della campagna | ✅ |
| M-0B | Sezione verticale dell'app di marketing: lavagna della campagna Astro, ispettore dei fotogrammi, passaggio | ✅ |
| M-0C | Livello di segnalazione della prontezza al lancio: percorso critico, gate di approvazione, cicli di misurazione | ✅ |
| M-0D | Chiusura del marketing: documentazione, registro delle modifiche, prova dell'architettura | ✅ |
| C-0A | Pacchetto di dominio cinematografico: schema, linguaggio della telecamera, VFX/audio, modelli, convalida, demo | ✅ |
| C-0B | Sezione verticale dell'app cinematografica: lavagna della sequenza Astro, ispettore dei fotogrammi, breve descrizione della produzione | ✅ |
| C-0C | Livello di segnalazione della produzione: stato, carico di VFX/audio, complessità della telecamera, inquadrature bloccate | ✅ |
| C-0D | Chiusura cinematografica: documentazione, registro delle modifiche, prova dell'architettura | ✅ |
| H-1A | Rafforzamento del core: tipi di connessione generici, i domini possiedono il proprio vocabolario | ✅ |
| v1.2.0 | Rafforzamento della salute: validatore senza eccezioni, resilienza dello store + versioning dello schema localStorage, livello di design token, accesso alla tela tramite tastiera/lettore di schermo, Astro 5 + gate di controllo delle dipendenze CI | ✅ |
| v1.3.0 | Passaggio delle funzionalità: nove modelli d'oro + cataloghi SSG; cinematografico SequencePlaylist `/reels/demo-launch-reel`; nidificazione (`parentFrameId` + `collapsedIds`); adattatori di motore unidirezionali; passaggi JSON Schema | ✅ |
| v1.3.1–1.3.2 | Rafforzamento della sicurezza e fuzzing: OpenSSF Scorecard + badge di superamento delle migliori pratiche (`#17826`); `fast-check` suite di fuzzing su tutti e 6 i pacchetti; correzione delle dipendenze; affidabilità della pubblicazione con versioni immutabili | ✅ |
| v1.3.3 | Igiene della toolchain e del rilascio: migrazione a workspace pnpm 11+ (`strictPeerDependencies: true`); binding di sviluppo loopback `127.0.0.1`; `connect-src 'none'` CSP; matrice CI con Node 22/24/26; gate CI/rilascio automatizzati `shipcheck` + `front-door` | ✅ |
| v1.4.0 | Persistenza e portabilità multi-verticale: `@storyboard-os/storage` IndexedDB spazio di archiviazione + pacchetti di progetto `.storyboard.json` senza perdita di dati (protezione per il passaggio di consegne C4); marketing e contenuti video `/projects`: interfaccia CRUD per browser + reel personalizzati; 7 pacchetti · 3 app · 69 pagine. | ✅ |
| v1.5.0 | Consolidamento dell'app-shell e compilatori Post-C4: `@storyboard-os/app-shell` privato + deduplicazione di 3 app e parità di colori; `parseBoardRoute()` + tela `boardKey` / snap di trascinamento / badge C2 + runtime `VERSION`; adattatori di compilazione Godot `.tres`, OWASP-safe Marketing CSV/JSON e Unreal Sequencer JSON Post-C4; OpenSSF Best Practices Silver (274%) | ✅ |

---

## Demo

**The Tollhouse Ledger:** tre fazioni vogliono lo stesso registro nascosto. Il giocatore decide chi vince, chi perde e come sarà la regione in seguito. Otto scene con specifiche complete dello stato del gioco: nomi dei flag, requisiti degli asset, criteri di test di superamento/fallimento, liste di controllo dell'implementazione.

Ogni fotogramma nella demo può essere implementato come quest in un motore RPG senza documentazione aggiuntiva.

Route: `/storyboards/quest-01`

**Cataloghi pubblicati (SSG):**

| Area di applicazione | Demo | Modelli |
|---|---|---|
| RPG | `/storyboards/quest-01` | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinematografico | `/sequences/demo-launch-trailer` · sequenza `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |

---

## Documentazione

- [`docs/architecture.md`](docs/architecture.md) — separazione dei pacchetti, regole di dipendenza, modello della finestra della tela, limite di archiviazione del progetto, estensibilità
- [`docs/product-brief.md`](docs/product-brief.md) — cos'è rpg-storyboard, utente di destinazione, avvisi di deriva, gate di accettazione
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — contratto di creazione di giochi RPG, ciclo di creazione completo (Fase 2), modello di prontezza, esportazione del passaggio
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — contratto di implementazione della campagna di marketing, modello di prontezza al lancio, percorso critico, esclusioni
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — storyboard di produzione cinematografica, segnali di produzione, linguaggio della telecamera, esclusioni deliberate
- [`docs/cinematic-phase-0-closeout.md`](docs/cinematic-phase-0-closeout.md) — narrativa di base della Fase 0 cinematografica, gate di accettazione, prova
- [`docs/marketing-phase-0-closeout.md`](docs/marketing-phase-0-closeout.md) — narrativa di base della Fase 0 di marketing, gate di accettazione, prova
- [`docs/phase-2-closeout.md`](docs/phase-2-closeout.md) — narrativa di base della Fase 2, registro dell'integrità dell'architettura, esclusioni deliberate
- [`docs/phase-1-closeout.md`](docs/phase-1-closeout.md) — narrativa della Fase 1 e registro dell'integrità dell'architettura
- [`docs/phase-0-closeout.md`](docs/phase-0-closeout.md) — verdetto del dogfood della Fase 0 e backlog originale della Fase 1
- [`docs/monorepo-migration.md`](docs/monorepo-migration.md) — registro della migrazione 0M: cosa è stato spostato, perché e l'architettura risultante
- [`CHANGELOG.md`](CHANGELOG.md) — cronologia dei rilasci
- [Pagina di destinazione](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Manuale](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

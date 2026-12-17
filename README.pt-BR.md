<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.md">English</a>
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

Uma plataforma de criação visual de estruturas narrativas para narrativas implementáveis — missões, campanhas, sequências cinematográficas, roteiros e a lógica de produção que os conecta — combinada com um módulo CLI isolado e um servidor MCP stdio v2.

**Quatro áreas de atuação, uma plataforma:**

| Área de atuação | Domínio |
|---|---|
| `rpg-storyboard` | Missão/narrativa de RPG — criação pronta para implementação + Godot `.tres` |
| `marketing-storyboard` | Lançamento de campanha — caminho crítico Forward-DAG, detecção de ciclo Tarjan SCC, portões de aprovação + tarefas CSV/JSON |
| `cinematic-storyboard` | Trailer/cena/vídeo explicativo — storyboard de produção, sequências personalizadas com função de desfazer + Unreal Sequencer & OpenTimelineIO (`.otio`) JSON |
| `screenplay-storyboard` | Estrutura de roteiro — sinais de leitura em grupo, diálogo duplo, oitavos de página + Fountain 1.1 & Final Draft `.fdx` |

Todos os quatro são produtos, não demonstrações. Nenhum importa dados dos outros.

---

## O que é o Storyboard OS

Um painel estruturado para projetar **narrativas implementáveis**. Cada quadro na tela é um momento, cena ou plano com:
- Condições de entrada e saída (ou descritores de cena, linguagem de câmera, estados do cliente)
- Mudanças de estado (flags, variáveis, estado do mundo, arcos de preparação/resolução)
- Recursos necessários para a fase de produção
- Critérios de teste com verificações de aprovação/reprovação
- Lista de verificação de implementação

O painel visualiza a lógica de produção, não apenas a sequência da história. As conexões carregam significado do domínio — ramificações de escolha, arcos de consequência, portões de aprovação, cortes de correspondência, links de preparação/resolução. CRUD completo da topologia (`TopologyToolbar`), 50 etapas de desfazer/refazer e revisão comparativa lado a lado (`PatchReviewDrawer`) estão disponíveis em todas as quatro áreas de atuação.

## O que o Storyboard OS não é

- Uma ferramenta genérica de diagramação ou quadro branco
- Um executor de sessão ou auxiliar de mestre de jogo
- Uma wiki de construção de mundo ou banco de dados de informações
- Uma ferramenta de gerenciamento de projetos ou agendamento (sem datas de vencimento, sem atribuição de proprietários, sem orçamentos)
- Uma ferramenta de roteamento automático de IA (o Feature Pass C3 proíbe a geração silenciosa de gráficos; os agentes propõem 2 a 4 variantes comparativas e o usuário confirma na pilha de desfazer)

Se um usuário puder confundir isso com qualquer um desses itens, o produto terá se desviado de seu propósito.

---

## Capacidades de criação (todas as 4 áreas de atuação)

Em todas as quatro áreas de atuação, um criador pode construir um projeto completo do início ao produto final compilado sem sair do navegador:

| Capacidade | O que você obtém |
|---|---|
| **Local-first projects** | Comece com 12 modelos Gold (três por área de atuação) e salve as edições localmente em armazenamentos isolados por área de atuação IndexedDB |
| **CRUD completo da topologia e desfazer/refazer** | Compartilhado `TopologyToolbar` para adicionar, duplicar, conectar e excluir em cascata quadros/conexões com 50 etapas de `Ctrl+Z` / `Ctrl+Shift+Z` de histórico e 750 ms de coalescência de arrasto |
| **Especificação e rastreamento de progresso embutidos** | Edite todos os campos de especificação do domínio embutidos; marque as caixas de seleção e os critérios de teste em `project.progress` sem modificar as strings de especificação |
| **Derived board signals** | Prontidão para RPG (`STATE`/`SPEC`), caminho crítico Forward-DAG de marketing + detecção de ciclo Tarjan SCC (`MARKETING_DEPENDENCY_CYCLE`), sinais de produção cinematográfica + sequências com função de desfazer, sinais de leitura em grupo de roteiro (`P`) |
| **Lossless Project Packs** | Exportar/importar `.storyboard.json` (`schemaVersion: 1`) com suporte progressivo para a API Chromium File System Access (`Save Pack`) e barreiras de importação estritas C3/C4 |
| **Transferências portáteis C4 e compiladores Post-C4** | Regenere Markdown ao vivo + JSON validado por esquema (`formatVersion` 1 ou 3) e, em seguida, compile estritamente post-C4 para Godot 4, CSV/JSON OWASP seguro, Unreal Sequencer & OpenTimelineIO (`.otio`) JSON, Fountain 1.1 ou Final Draft v5 |
| **Módulo CLI isolado e MCP v2** | Inspecione, valide, verifique sinais, compare, compile e proponha 2 a 4 variantes comparativas `.storyboard-patch.json` por meio de `storyboard-os` ou stdio apenas `@storyboard-os/mcp`, depois revise e confirme no navegador `PatchReviewDrawer` |

---

## Pacotes

| Pacote | O que ele contém |
|---|---|
| `@storyboard-os/core` | Primitivas genéricas de storyboard: quadros, conexões, CRUD de gráfico de nível 0 imutável, Tarjan SCC, ordenação Kahn segura para ciclos, propostas de patch comparativas do Feature Pass C3, validação estrutural. Zero dependências de tempo de execução. |
| `@storyboard-os/routing` | Construção de URL simétrica e análise de rota sem erros (`parseBoardRoute` / `parseProjectRoute`). Zero dependências de tempo de execução. |
| `@storyboard-os/storage` | Armazenamento de projeto agnóstico de domínio IndexedDB com fila de gravação assíncrona serializada, fallback/migração `localStorage`, quarentena de registros corrompidos e pacotes de projeto `.storyboard.json` protegidos contra transferências (`HANDOFF_NOT_PROJECT_PACK`) e propostas de patch (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Zero dependências de tempo de execução. |
| `@storyboard-os/canvas` | Renderizador de tela Konva: quadros, conexões, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2, emblemas de visualização rápida, lista ARIA. Konva puro + pares React. |
| `@storyboard-os/rpg-domain` | Contrato de criação de jogos de RPG: 7 tipos de quadros, 3 modelos, modelo de prontidão, transferência topológica (`formatVersion: 1`), Post-C4 compiladores espaciais Godot `.tres` e World Forge `v1.1`, missão de demonstração Tollhouse Ledger. |
| `@storyboard-os/marketing-domain` | Contrato de implementação de campanha de marketing: 9 tipos de quadros, projeção pré-lançamento Forward + detecção de ciclo Tarjan SCC, portões de aprovação, loops de medição, `formatVersion: 1` transferência, Post-C4 compiladores de tarefas CSV/JSON OWASP seguros. |
| `@storyboard-os/cinematic-domain` | Contrato de produção cinematográfica: 9 tipos de planos, linguagem de câmera estruturada, sinais de VFX/áudio/continuidade, sequências com função de desfazer, `formatVersion: 3` Resumo da produção, Post-C4 compiladores Unreal Sequencer & OpenTimelineIO (`.otio`) JSON. |
| `@storyboard-os/screenplay-domain` | Contrato de estrutura de roteiro: 8 tipos de quadros, 7 tipos de conexão dramática, sinais de leitura em grupo, diálogo duplo, tempo do roteiro, 3 modelos, `formatVersion: 1` transferência, Post-C4 compiladores Fountain 1.1 & Final Draft v5 (`.fdx`). |
| `@storyboard-os/sidecar` | Módulo CLI Node `>=22.13` isolado (`storyboard-os`) com `WorkspaceSandbox` de contenção, códigos de saída estruturados (`0` a `3`) e 10 comandos em todas as quatro áreas de atuação (incluindo a geração de gateway `compass`). Zero dependências npm externas. |
| `@storyboard-os/mcp` | Servidor MCP stdio apenas v2 (`storyboard-os-mcp`, Registro oficial do MCP `io.github.mcp-tool-shop-org/storyboard-os`) expondo 10 ferramentas C3 seguras com 4 dicas `ToolAnnotations`, 4 prompts guiados, recursos somente leitura e nenhuma ferramenta de mutação de pacote no código. |

*(O espaço de trabalho interno `packages/storyboard-app-shell` é `"private": true` e consolida o React compartilhado, 50 etapas `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer` e auxiliares progressivos de acesso ao sistema de arquivos para os quatro aplicativos Astro.)*

## Aplicativos

| Aplicativo | O que é |
|---|---|
| `rpg-storyboard` | Astro 7 RPG, ferramenta vertical para criação de missões (`/projects`, `/templates`, `/storyboards/*`). |
| `marketing-storyboard` | Astro 7, ferramenta vertical para implementação de campanhas (`/projects`, `/campaigns/*`). |
| `cinematic-storyboard` | Astro 7, ferramenta vertical para produção cinematográfica e criação de vídeos personalizados (`/projects`, `/sequences/*`, `/reels/*`). |
| `screenplay-storyboard` | Astro 7, ferramenta vertical para estrutura de roteiro, leitura em grupo e Fountain/FDX (`/projects`, `/templates`, `/scenes/*`). |

---

## Arquitetura

O Storyboard OS isola dois planos de acesso zero em 20 limites aplicados pelo Atlas:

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

Os pacotes de domínio importam apenas `@storyboard-os/core` e nunca importam uns dos outros. A colaboração entre o navegador ↔ CLI/MCP ocorre estritamente por meio de pacotes de projeto locais `.storyboard.json` e propostas de patches contrastivas `.storyboard-patch.json` — nunca por meio de sockets localhost.

Consulte [`docs/architecture.md`](docs/architecture.md) para obter detalhes completos.

---

## Guia rápido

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

**CLI Sidecar e servidor MCP:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards

# Or generate a Tool Compass (v2.6+) progressive discovery gateway across creative studio servers
npx @storyboard-os/sidecar compass --workspace ./my-storyboards --out ./compass_config.json --allow-write --client claude
```

Requisitos: Node ≥ 22.13, pnpm ≥ 11.

---

## Modelo de confiança

O Storyboard OS opera em **dois planos locais estritamente isolados**, com saída de rede zero em tempo de execução e telemetria zero:

- **Plano do navegador (`connect-src 'none'` CSP):** Todos os quatro aplicativos verticais são sites HTML/JS estáticos que aplicam cabeçalhos estritos do navegador `Content-Security-Policy` (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). Os dados do projeto criado persistem estritamente em bancos de dados isolados por vertical IndexedDB (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, com `localStorage` como fallback). As rotas de referência SSG estáticas nunca acessam o armazenamento do navegador. Os fluxos de pacotes de projeto `.storyboard.json` e revisões `.storyboard-patch.json` sem perdas usam apenas seletores/downloads de arquivos iniciados pelo usuário.
- **Plano do sistema de arquivos local do Node (`@storyboard-os/sidecar` e `@storyboard-os/mcp`):** Restrito estritamente a `--workspace` por meio de `WorkspaceSandbox` (`fs.realpath` bloqueia a travessia de caminhos, links simbólicos, `.git/`, `.env*`, `node_modules/` e cargas úteis `>10 MiB`). Somente leitura por padrão (`--allow-write` e `--allow-overwrite` são opções explícitas). `@storyboard-os/mcp` é executado apenas por meio de stdio (`openWorldHint: false`) e não expõe **nenhuma ferramenta que modifique o pacote** no código (Feature Pass C3).
- **Dados NÃO acessados:** Nenhuma credencial, nenhuma informação de pagamento, nenhuma conta, nenhuma sincronização na nuvem, nenhuma análise e nenhuma telemetria.

Consulte [`SECURITY.md`](SECURITY.md) para obter o caso completo de garantia, verificação de proveniência e relatório de vulnerabilidades.

---

## Status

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

| Fase | Descrição | Status |
|---|---|---|
| 0A–0M | Prova de criação de RPG + extração de monorepos (core, domínio, canvas, roteamento) | ✅ |
| 1A–1F | Visibilidade de ramificação/estado, modelo de prontidão, transferência de missão, galeria de modelos, controles de viewport | ✅ |
| 2A–2F | Criação durável de projetos RPG, edições de ritmo embutidas, persistência de progresso, transferência de projeto ao vivo | ✅ |
| M-0A–0D | Vertical de marketing — domínio de campanha, prontidão para lançamento, caminho crítico, portões de aprovação, exportação de briefing | ✅ |
| C-0A–0D | Vertical cinematográfica — domínio de cena/câmera/VFX/áudio, sinais de produção, exportação de briefing de produção | ✅ |
| H-1A | Fortalecimento do core — tipos de conexão genéricos, os domínios possuem seu próprio vocabulário | ✅ |
| v1.2.0 | Fortalecimento da saúde — validador sem exceções, resiliência do armazenamento, tokens de design, lista suspensa ARIA, Astro + portão de auditoria | ✅ |
| v1.3.0–1.3.3 | 9 modelos ouro, cinematográfico SequencePlaylist, aninhamento/colapso, esquemas JSON, OpenSSF Passing, `fast-check` suítes de fuzz, pnpm 11, CSP estrito `connect-src 'none'`, `shipcheck` portões | ✅ |
| v1.4.0 | Persistência e portabilidade multi-vertical — `@storyboard-os/storage` IndexedDB store + `.storyboard.json` Project Packs + Marketing e Cinematic `/projects` | ✅ |
| v1.5.0 | Paridade privada `@storyboard-os/app-shell`, analisador de roteamento simétrico, Post-C4 adaptadores de compilação (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON), OpenSSF Silver | ✅ |
| v1.6.0 | CRUD de gráfico de nível 0 e 50 etapas de desfazer/refazer (`TopologyToolbar`), Marketing Forward-DAG + Tarjan SCC, cenas cinematográficas com desfazer, **quarta vertical de roteiro** (leitura em grupo + Fountain 1.1 e Final Draft `.fdx`), **@storyboard-os/sidecar** CLI, **@storyboard-os/mcp** v2 servidor stdio + Registro MCP oficial `server.json` e navegador **PatchReviewDrawer** + ponte FSA progressiva | ✅ |
| v1.7.0 | **Tool Compass `v2.6.0+`: gateway MCP progressivo** — `WorkspaceSandbox`: interface de linha de comando (CLI) restrita, com `storyboard-os compass`, `creative-worlds` / `solo` / `full-creative` predefinições, perfil Intel NPU `127.0.0.1:11491` e C3 valores predefinidos apenas para leitura, e `@storyboard-os/mcp`: ferramentas para criar fragmentos de código para o cliente. | ✅ |
| v1.8.0 | **Governador de direção do SO interno** — `inspectSubgraph` limitado (`storyboard_inspect_subgraph`), DAG determinístico de Kahn + Tarjan SCC + layout automático AABB em patches `add_frame` C3 não posicionados, 4 prompts MCP guiados, chips de persona/postura e fila de várias propostas em `PatchReviewDrawer`, observação ao vivo do Chromium `"Link Folder"` sem saída (`connect-src 'none'` preservado) e vinculações espaciais `WorldForgePack v1.1.0` | ✅ |

---

## Demonstrações e catálogos publicados (SSG)

| Área de atuação | Demonstração | Modelos |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinematográfico | `/sequences/demo-launch-trailer` · cena `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| Roteiro | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## Documentação

- [`docs/architecture.md`](docs/architecture.md) — separação de pacotes, isolamento de dois planos, regras de dependência, limite de armazenamento do projeto
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — execução e guia do Registro MCP, lista de verificação da nova vertical, recuperação do armazenamento IndexedDB, comandos CLI/MCP
- [`docs/product-brief.md`](docs/product-brief.md) — o que é o Storyboard OS, usuário-alvo, avisos de desvio, portões de aceitação
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — contrato de criação de jogos RPG, modelo de prontidão, exportação de transferência
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — contrato de implementação de campanha de marketing, prontidão para lançamento, caminho crítico
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — storyboard de produção cinematográfica, sinais de produção, linguagem da câmera
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — projeto arquitetônico durável `v1.6.0` de 11 PR e rastreador
- [`SECURITY.md`](SECURITY.md) — modelo de confiança de dois planos, caso de garantia, verificação de proveniência e SBOM
- [`CHANGELOG.md`](CHANGELOG.md) — histórico de lançamentos
- [Página de destino](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Manual](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

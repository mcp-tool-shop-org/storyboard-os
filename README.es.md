<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.md">English</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

Una plataforma de creación visual de estructuras narrativas para narrativas implementables (misiones, campañas, secuencias cinematográficas, guiones y la lógica de producción que los conecta), combinada con un entorno de línea de comandos aislado y un servidor MCP v2 stdio.

**Cuatro áreas de aplicación, una plataforma:**

| Área de aplicación | Dominio |
|---|---|
| `rpg-storyboard` | Misión/narrativa de juego de rol: creación lista para su implementación + Godot `.tres` |
| `marketing-storyboard` | Lanzamiento de campaña: ruta crítica Forward-DAG, detección de ciclos Tarjan SCC, puertas de aprobación + tareas CSV/JSON |
| `cinematic-storyboard` | Tráiler/secuencia/explicación: guion gráfico de producción, secuencias personalizadas con función de deshacer + Unreal Sequencer JSON |
| `screenplay-storyboard` | Estructura de guion: señales de lectura en voz alta, diálogo dual, divisiones de página + Fountain 1.1 y Final Draft `.fdx` |

Las cuatro son productos, no demostraciones. Ninguna importa datos de las otras.

---

## Qué es Storyboard OS

Un panel estructurado para diseñar narrativas implementables. Cada fotograma en el lienzo es un momento, una toma o una escena con:
- Condiciones de entrada y salida (o encabezados de escena, lenguaje de cámara, estados del cliente)
- Cambios de estado (indicadores, variables, estado del mundo, arcos de planteamiento/resolución)
- Activos requeridos para la fase de producción
- Criterios de prueba con comprobaciones de aprobación/rechazo
- Lista de verificación de implementación

El panel visualiza la lógica de producción, no solo la secuencia de la historia. Las conexiones transmiten significado del dominio: ramas de elección, arcos de consecuencia, puertas de aprobación, cortes coincidentes, enlaces de planteamiento/resolución. CRUD completo de la topología (`TopologyToolbar`), 50 pasos de Deshacer/Rehacer y revisión comparativa lado a lado (`PatchReviewDrawer`) se implementan en las cuatro áreas de aplicación.

## Qué no es Storyboard OS

- Una herramienta genérica de diagramación o pizarra
- Una herramienta de gestión de sesiones o ayuda para el director de juego
- Una wiki de construcción de mundos o base de datos de conocimientos
- Una herramienta de gestión de proyectos o programación (sin fechas de vencimiento, sin asignación de responsables, sin presupuestos)
- Una herramienta de cableado automático de IA (la función Feature Pass C3 prohíbe la generación silenciosa de gráficos; los agentes proponen de 2 a 4 variantes comparativas y el usuario las confirma en la pila de Deshacer)

Si un usuario pudiera confundir esto con cualquiera de esas opciones, el producto se habrá desviado de su propósito.

---

## Capacidades de creación (las 4 áreas de aplicación)

En las cuatro áreas de aplicación, un creador puede construir un proyecto completo desde el principio hasta el producto final compilado sin salir del navegador:

| Capacidad | Lo que obtienes |
|---|---|
| **Local-first projects** | Comience con 12 plantillas Gold (tres por categoría) y guarde las ediciones localmente en almacenes aislados por categoría IndexedDB. |
| **CRUD completo de la topología y Deshacer/Rehacer** | Compartido `TopologyToolbar` para agregar, duplicar, conectar y eliminar en cascada fotogramas/conexiones con un historial de 50 pasos `Ctrl+Z` / `Ctrl+Shift+Z` y una coalescencia de arrastre de 750 ms. |
| **Especificación y seguimiento del progreso en línea** | Edita todos los campos de especificación del dominio en línea; marca las casillas de las listas de verificación y los criterios de prueba en `project.progress` sin modificar las cadenas de especificación. |
| **Derived board signals** | Preparación para RPG (`STATE`/`SPEC`), ruta crítica de marketing Forward-DAG + detección de ciclos Tarjan SCC (`MARKETING_DEPENDENCY_CYCLE`), señales de producción cinematográfica + secuencias con función de deshacer, señales de lectura en voz alta del guion (`P`) |
| **Lossless Project Packs** | Exportar/importar `.storyboard.json` (`schemaVersion: 1`) con soporte progresivo para la API de acceso al sistema de archivos de Chromium (`Save Pack`) y estrictas barreras de importación C3/C4 |
| **Transferencias portátiles C4 y compiladores Post-C4** | Regenere Markdown en vivo + JSON validado con esquema (`formatVersion` 1 o 3), luego compile estrictamente post-C4 para Godot 4, CSV/JSON seguro según OWASP, JSON de Unreal Sequencer, Fountain 1.1 o Final Draft v5. |
| **Entorno de línea de comandos aislado y MCP v2** | Inspecciona, valida, comprueba las señales, compara, compila y propone de 2 a 4 variantes comparativas `.storyboard-patch.json` a través de `storyboard-os` o solo stdio `@storyboard-os/mcp`, luego revisa y confirma en el navegador `PatchReviewDrawer` |

---

## Paquetes

| Paquete | Lo que contiene |
|---|---|
| `@storyboard-os/core` | Primitivas genéricas de guion gráfico: fotogramas, conexiones, CRUD de gráficos de nivel 0 inmutables, Tarjan SCC, ordenamiento Kahn seguro para ciclos, propuestas de parches comparativas de Feature Pass C3, validación estructural. Cero dependencias en tiempo de ejecución. |
| `@storyboard-os/routing` | Construcción de URL simétrica y análisis de rutas sin errores (`parseBoardRoute` / `parseProjectRoute`). Cero dependencias en tiempo de ejecución. |
| `@storyboard-os/storage` | Almacén de proyectos independiente del dominio IndexedDB con cola de escritura asíncrona serializada, respaldo/migración `localStorage`, cuarentena de registros corruptos y paquetes de proyecto `.storyboard.json` protegidos contra transferencias (`HANDOFF_NOT_PROJECT_PACK`) y propuestas de parches (`PATCH_PROPOSAL_REQUIRES_REVIEW`). Cero dependencias en tiempo de ejecución. |
| `@storyboard-os/canvas` | Motor de renderizado de lienzo Konva: fotogramas, conexiones, `ViewportHandle`, `findSpawnPosition`, `boardKey` autoFit, C2 insignias de vistazo, lista desplegable ARIA. Konva y React puros. |
| `@storyboard-os/rpg-domain` | Contrato de creación de juegos de rol: 7 tipos de fotogramas, 3 plantillas, modelo de preparación, transferencia topológica (`formatVersion: 1`), Post-C4 compilador de Godot `.tres`, misión de demostración de Tollhouse Ledger. |
| `@storyboard-os/marketing-domain` | Contrato de implementación de campaña de marketing: 9 tipos de fotogramas, proyección previa al lanzamiento + detección de ciclos Tarjan SCC, puertas de aprobación, bucles de medición, `formatVersion: 1` transferencia, Post-C4 compiladores de tareas CSV/JSON seguros para OWASP. |
| `@storyboard-os/cinematic-domain` | Contrato de producción cinematográfica: 9 tipos de tomas, lenguaje de cámara estructurado, señales de VFX/audio/continuidad, secuencias con función de deshacer, `formatVersion: 3` resumen de producción, Post-C4 compilador de Unreal Sequencer JSON. |
| `@storyboard-os/screenplay-domain` | Contrato de estructura de guion: 8 tipos de fotogramas, 7 tipos de conexión dramática, señales de lectura en mesa, diálogo dual, sincronización del guion, 3 plantillas, `formatVersion: 1` transferencia, Post-C4 compiladores de Fountain 1.1 y Final Draft v5 (`.fdx`). |
| `@storyboard-os/sidecar` | CLI de Node desconectada `>=22.13` (`storyboard-os`) con `WorkspaceSandbox` confinamiento, códigos de salida estructurados (`0` a `3`) y 9 comandos en las cuatro categorías. Cero dependencias externas de npm. |
| `@storyboard-os/mcp` | Servidor MCP v2 solo stdio (`storyboard-os-mcp`, Registro oficial de MCP `io.github.mcp-tool-shop-org/storyboard-os`) que expone 9 herramientas seguras C3 con 4 sugerencias `ToolAnnotations`, recursos de solo lectura y ninguna herramienta de modificación de paquetes en el código. |

*(El espacio de trabajo interno `packages/storyboard-app-shell` es `"private": true` y consolida los elementos de interfaz de usuario compartidos de React, 50 pasos de `useProjectHistory`, `TopologyToolbar`, `PatchReviewDrawer` y los asistentes progresivos del sistema de archivos para las cuatro aplicaciones de Astro).*

## Aplicaciones

| Aplicación | ¿Qué es? |
|---|---|
| `rpg-storyboard` | Astro 7: entorno vertical para la creación de aventuras de rol (`/projects`, `/templates`, `/storyboards/*`). |
| `marketing-storyboard` | Astro 7: entorno vertical para la implementación de campañas (`/projects`, `/campaigns/*`). |
| `cinematic-storyboard` | Astro 7: entorno vertical para la producción cinematográfica y la creación de secuencias personalizadas (`/projects`, `/sequences/*`, `/reels/*`). |
| `screenplay-storyboard` | Astro 7: entorno vertical para la estructura del guion, la lectura en mesa y Fountain/FDX (`/projects`, `/templates`, `/scenes/*`). |

---

## Arquitectura

Storyboard OS aísla dos planos de cero salida a través de 20 límites aplicados por Atlas:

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

Los paquetes de dominio importan solo `@storyboard-os/core` y nunca importan entre sí. La colaboración entre el navegador ↔ CLI/MCP se realiza estrictamente a través de paquetes de proyecto locales `.storyboard.json` y propuestas de parches comparativas `.storyboard-patch.json`; nunca a través de sockets localhost.

Consulte [`docs/architecture.md`](docs/architecture.md) para obtener información detallada.

---

## Primeros pasos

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

**CLI Sidecar y servidor MCP:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards
```

Requisitos: Node ≥ 22.13, pnpm ≥ 11.

---

## Modelo de confianza

Storyboard OS opera en **dos planos locales estrictamente aislados** con cero salida de red en tiempo de ejecución y cero telemetría:

- **Plano del navegador (`connect-src 'none'` CSP):** Las cuatro aplicaciones de cada categoría son sitios HTML/JS estáticos que aplican estrictas cabeceras del navegador `Content-Security-Policy` (`connect-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). Los datos del proyecto se almacenan estrictamente en bases de datos aisladas por categoría IndexedDB (`rpg-sb`, `marketing-sb`, `cinematic-sb`, `screenplay-sb`, con `localStorage` de respaldo). Las rutas de referencia SSG estáticas nunca acceden al almacenamiento del navegador. El paquete de proyecto `.storyboard.json` sin pérdidas y los flujos de revisión `.storyboard-patch.json` utilizan únicamente selectores/descargas de archivos iniciados por el usuario.
- **Plano del sistema de archivos local de Node (`@storyboard-os/sidecar` y `@storyboard-os/mcp`):** Estrictamente confinado a `--workspace` a través de `WorkspaceSandbox` (`fs.realpath` bloquea el recorrido de rutas, enlaces simbólicos, `.git/`, `.env*`, `node_modules/` y cargas útiles `>10 MiB`). De solo lectura por defecto (`--allow-write` y `--allow-overwrite` son opciones explícitas). `@storyboard-os/mcp` se ejecuta solo a través de stdio (`openWorldHint: false`) y no expone ninguna herramienta que modifique el paquete en el código (Feature Pass C3).
- **Datos que NO se modifican:** Ninguna credencial, ninguna información de pago, ninguna cuenta, ninguna sincronización en la nube, ningún análisis y ninguna telemetría.

Consulte [`SECURITY.md`](SECURITY.md) para obtener el caso completo de garantía, la verificación de la procedencia y los informes de vulnerabilidades.

---

## Estado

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

| Fase | Descripción | Estado |
|---|---|---|
| 0A–0M | Prueba de creación de aventuras de rol + extracción del monorepositorio (núcleo, dominio, lienzo, enrutamiento) | ✅ |
| 1A–1F | Visibilidad de rama/estado, modelo de preparación, transferencia de aventuras, galería de plantillas, controles de ventana | ✅ |
| 2A–2F | Creación duradera de proyectos de aventuras de rol, edición de secuencias en línea, persistencia del progreso, transferencia de proyectos en vivo | ✅ |
| M-0A–0D | Entorno vertical de marketing: dominio de la campaña, preparación para el lanzamiento, ruta crítica, puertas de aprobación, exportación del resumen | ✅ |
| C-0A–0D | Entorno vertical cinematográfico: dominio de escenas/cámara/VFX/audio, señales de producción, exportación del resumen de producción | ✅ |
| H-1A | Endurecimiento del núcleo: tipos de conexión genéricos, los dominios son dueños de su vocabulario | ✅ |
| v1.2.0 | Endurecimiento de la salud: validador sin excepciones, resiliencia del almacenamiento, tokens de diseño, lista desplegable ARIA, Astro + puerta de auditoría | ✅ |
| v1.3.0–1.3.3 | 9 plantillas Gold, cinematografía SequencePlaylist, anidamiento/colapso, esquemas JSON, OpenSSF Passing, `fast-check` suites de pruebas, pnpm 11, CSP estricto `connect-src 'none'`, `shipcheck` puertas de enlace. | ✅ |
| v1.4.0 | Persistencia y portabilidad multi-vertical: `@storyboard-os/storage` IndexedDB almacenamiento + `.storyboard.json` paquetes de proyecto + marketing y cinematografía `/projects` | ✅ |
| v1.5.0 | Paridad privada `@storyboard-os/app-shell`, analizador de enrutamiento simétrico, Post-C4 adaptadores de compilación (Godot `.tres`, Marketing CSV/JSON, Unreal Sequencer JSON), OpenSSF Silver | ✅ |
| v1.6.0 | CRUD de gráfico de nivel 0 y 50 pasos de Deshacer/Rehacer (`TopologyToolbar`), Marketing Forward-DAG + Tarjan SCC, secuencias cinematográficas con función de deshacer, **cuarta categoría de guion** (lectura en mesa + Fountain 1.1 y Final Draft `.fdx`), CLI **@storyboard-os/sidecar**, servidor stdio **@storyboard-os/mcp** v2 + Registro oficial de MCP `server.json` y puente de navegador **PatchReviewDrawer** + FSA progresivo. | ✅ |

---

## Demos y catálogos publicados (SSG)

| Área de aplicación | Demo | Plantillas |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| Marketing | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| Cinematográfico | `/sequences/demo-launch-trailer` · secuencia `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| Guion | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## Documentación

- [`docs/architecture.md`](docs/architecture.md) — separación de paquetes, aislamiento de dos planos, reglas de dependencia, límite de almacenamiento del proyecto
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — manual de ejecución de la versión y del registro de MCP, nueva lista de verificación vertical, recuperación de la tienda IndexedDB, comandos CLI/MCP
- [`docs/product-brief.md`](docs/product-brief.md) — qué es Storyboard OS, usuario objetivo, advertencias sobre desviaciones, criterios de aceptación
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — contrato de creación de juegos de rol, modelo de preparación, exportación para la transferencia
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — contrato de implementación de la campaña de marketing, preparación para el lanzamiento, ruta crítica
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — guion gráfico de la producción cinematográfica, señales de producción, lenguaje de la cámara
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — plano arquitectónico y herramienta de seguimiento duraderos de `v1.6.0` 11-PR
- [`SECURITY.md`](SECURITY.md) — modelo de confianza de dos planos, caso de garantía, verificación de la procedencia y de la SBOM
- [`CHANGELOG.md`](CHANGELOG.md) — historial de versiones
- [Página de inicio](https://mcp-tool-shop-org.github.io/storyboard-os/) · [Manual](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

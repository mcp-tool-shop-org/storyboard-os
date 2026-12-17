<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.md">English</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

一个用于创建可实现叙事的视觉故事结构创作平台——包括任务、战役、过场动画、剧本以及连接它们的制作逻辑——该平台配有一个与外界隔离的命令行界面（CLI）侧边栏和一个标准输入/输出（stdio）消息传递控制协议（MCP）v2服务器。

**四大领域，一个平台：**

| 领域 | 领域 |
|---|---|
| `rpg-storyboard` | RPG 任务/游戏叙事——可直接用于实施的创作工具 + Godot `.tres` |
| `marketing-storyboard` | 战役启动——前向 DAG 关键路径、Tarjan SCC 循环检测、审批关卡 + CSV/JSON 任务 |
| `cinematic-storyboard` | 预告片/过场动画/解说视频——制作分镜、可撤销的自定义片段 + Unreal Sequencer & OpenTimelineIO (`.otio`) JSON |
| `screenplay-storyboard` | 剧本结构——剧本排练信号、双重对话、页面八等分 + Fountain 1.1 & Final Draft `.fdx` |

这四项都是产品，而不是演示。它们之间不会互相导入。

---

## 什么是 Storyboard OS

一个用于设计**可实现叙事**的结构化工作区。画布上的每个框架都是一个情节、镜头或场景，具有：
- 进入和退出条件（或场景标题、镜头语言、客户状态）
- 状态变化（标志、变量、世界状态、铺垫/回报弧线）
- 制作阶段所需的资源
- 带有通过/失败检查的测试标准
- 实施检查清单

该工作区可视化制作逻辑，而不仅仅是故事顺序。连接承载领域意义——选择分支、后果弧线、审批关卡、匹配剪辑、铺垫/回报链接。所有四个领域都支持完整的拓扑 CRUD（创建、读取、更新、删除）（`TopologyToolbar`）、50 步的撤销/重做功能，以及并排对比的补丁审查（`PatchReviewDrawer`）。

## Storyboard OS 不是什么

- 一个通用的绘图或白板工具
- 一个会话运行器或 GM 辅助工具
- 一个世界构建维基或背景资料数据库
- 一个项目管理或日程安排工具（没有截止日期、没有负责人分配、没有预算）
- 一个 AI 自动连接工具（功能通行证 C3 禁止静默生成图形；代理会提出 2-4 个对比变体，然后由人工提交到撤销堆栈）

如果读者可能会将此误认为是上述任何一种，则该产品就偏离了方向。

---

## 创作功能（所有 4 个领域）

在所有四个领域中，创作者都可以从头开始构建一个完整的项目，直到编译成可交付的成果，而无需离开浏览器：

| 功能 | 您将获得 |
|---|---|
| **Local-first projects** | 从 12 个黄金模板（每个领域三个）开始，并将编辑内容本地保存到隔离的每个领域的 IndexedDB 存储中 |
| **完整的拓扑 CRUD 和撤销/重做** | 共享 `TopologyToolbar`，用于添加、复制、连接和级联删除框架/连接，具有 50 步的 `Ctrl+Z` / `Ctrl+Shift+Z` 历史记录和 750 毫秒的拖动合并功能 |
| **内联规范和进度跟踪** | 内联编辑所有领域规范字段；在 `project.progress` 中勾选检查清单和测试标准，而无需更改规范字符串 |
| **Derived board signals** | RPG 准备就绪（`STATE`/`SPEC`）、营销前向 DAG 关键路径 + Tarjan SCC（`MARKETING_DEPENDENCY_CYCLE`）、电影制作信号 + 可撤销的片段、剧本排练信号（`P`） |
| **Lossless Project Packs** | 导出/导入 `.storyboard.json`（`schemaVersion: 1`），支持渐进式 Chromium 文件系统访问 API（`Save Pack`）和严格的 C3/C4 导入安全措施 |
| **可移植的 C4 交接和 Post-C4 编译器** | Regenerate live Markdown + schema-validated JSON (`formatVersion` 1 or 3), then compile strictly post-C4 to Godot 4, OWASP-safe CSV/JSON, Unreal Sequencer & OpenTimelineIO (`.otio`) JSON, Fountain 1.1, or Final Draft v5 |
| **与外界隔离的 CLI 侧边栏和 MCP v2** | 检查、验证、信号检查、差异比较、编译，并通过 `storyboard-os` 或仅通过标准输入/输出 `@storyboard-os/mcp` 提出 2-4 个对比的 `.storyboard-patch.json` 变体，然后在浏览器中审查和提交 `PatchReviewDrawer` |

---

## 软件包

| 软件包 | 它包含的内容 |
|---|---|
| `@storyboard-os/core` | 通用的故事板基本元素：框架、连接、不可变的 Tier-0 图形 CRUD、Tarjan SCC、循环安全的 Kahn 排序、功能通行证 C3 对比补丁提案、结构验证。零运行时依赖。 |
| `@storyboard-os/routing` | 对称的 URL 构造和零异常路由解析（`parseBoardRoute` / `parseProjectRoute`）。零运行时依赖。 |
| `@storyboard-os/storage` | 与领域无关的 IndexedDB 项目存储，具有序列化的异步写入队列、`localStorage` 备用/迁移、损坏记录隔离区，以及 `.storyboard.json` 项目包，防止交接（`HANDOFF_NOT_PROJECT_PACK`）和补丁提案（`PATCH_PROPOSAL_REQUIRES_REVIEW`）。零运行时依赖。 |
| `@storyboard-os/canvas` | Konva 画布渲染器：框架、连接、`ViewportHandle`、`findSpawnPosition`、`boardKey` autoFit、C2 快速查看徽章、ARIA 列表框。纯 Konva + React 对等组件。 |
| `@storyboard-os/rpg-domain` | RPG 游戏创作协议：7 种框架类型、3 个模板、准备就绪模型、拓扑交接（`formatVersion: 1`）、Post-C4 Godot `.tres` 和 World Forge `v1.1` 空间编译器、Tollhouse Ledger 演示任务。 |
| `@storyboard-os/marketing-domain` | 营销活动实施协议：9 种框架类型、预启动前向投影 + Tarjan SCC 循环检测、审批关卡、测量循环、`formatVersion: 1` 交接、Post-C4 OWASP 安全的 CSV/JSON 任务编译器。 |
| `@storyboard-os/cinematic-domain` | 电影制作协议：9 种镜头类型、结构化的镜头语言、VFX/音频/连续性信号、多序列可撤销片段、`formatVersion: 3` 制作简报、Post-C4 Unreal Sequencer & OpenTimelineIO（`.otio`）JSON 编译器。 |
| `@storyboard-os/screenplay-domain` | 剧本结构协议：8 种框架类型、7 种戏剧连接类型、剧本排练信号、双重对话、剧本时间，3 个模板、`formatVersion: 1` 交接、Post-C4 Fountain 1.1 & Final Draft v5（`.fdx`）编译器。 |
| `@storyboard-os/sidecar` | 与外界隔离的 Node `>=22.13` CLI（`storyboard-os`），具有 `WorkspaceSandbox` 隔离、结构化的退出代码（`0` 到 `3`）和 10 个跨所有四个领域的命令（包括 `compass` 网关生成）。零外部 npm 依赖。 |
| `@storyboard-os/mcp` | 仅通过标准输入/输出的 MCP v2 服务器（`storyboard-os-mcp`，官方 MCP 注册表 `io.github.mcp-tool-shop-org/storyboard-os`），提供 10 个 C3 安全的工具，具有 4 个提示 `ToolAnnotations`、4 个引导提示、只读资源，并且代码中没有可以更改包的工具。 |

*(内部工作区 `packages/storyboard-app-shell` 是 `"private": true`，它整合了共享的 React 组件、50 步 `useProjectHistory`、`TopologyToolbar`、`PatchReviewDrawer`，以及用于四个 Astro 应用程序的渐进式文件系统访问助手。)*

## 应用程序

| 应用 | 它是什么 |
|---|---|
| `rpg-storyboard` | Astro 7 RPG 任务创作垂直应用（`/projects`、`/templates`、`/storyboards/*`）。 |
| `marketing-storyboard` | Astro 7 战役实施垂直应用（`/projects`、`/campaigns/*`）。 |
| `cinematic-storyboard` | Astro 7 电影制作和自定义片段垂直应用（`/projects`、`/sequences/*`、`/reels/*`）。 |
| `screenplay-storyboard` | Astro 7 剧本结构、剧本排练和 Fountain/FDX 垂直应用（`/projects`、`/templates`、`/scenes/*`）。 |

---

## 架构

Storyboard OS 将两个零出口平面隔离在 20 个 Atlas 强制执行的边界中：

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

领域包仅导入 `@storyboard-os/core`，并且不会相互导入。浏览器 ↔ CLI/MCP 协作严格通过本地 `.storyboard.json` 项目包和 `.storyboard-patch.json` 对比补丁提案进行，绝不会通过 localhost 套接字进行。

有关完整详细信息，请参阅 [`docs/architecture.md`](docs/architecture.md)。

---

## 快速入门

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

**CLI Sidecar 和 MCP 服务器：**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards

# Or generate a Tool Compass (v2.6+) progressive discovery gateway across creative studio servers
npx @storyboard-os/sidecar compass --workspace ./my-storyboards --out ./compass_config.json --allow-write --client claude
```

要求：Node ≥ 22.13，pnpm ≥ 11。

---

## 信任模型

Storyboard OS 在 **两个严格隔离的本地平面** 上运行，具有零运行时网络出口和零遥测：

- **浏览器平面（`connect-src 'none'` CSP）：** 所有四个垂直应用程序都是静态 HTML/JS 站点，强制执行严格的浏览器 `Content-Security-Policy` 标头（`connect-src 'none'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`）。授权的项目数据严格保存在隔离的每个垂直 IndexedDB 数据库中（`rpg-sb`、`marketing-sb`、`cinematic-sb`、`screenplay-sb`，具有 `localStorage` 备用方案）。静态 SSG 引用路由绝不会触及浏览器存储。无损 `.storyboard.json` 项目包和 `.storyboard-patch.json` 审核流程仅使用明确的用户发起的文件选择器/下载。
- **Node 本地文件系统平面（`@storyboard-os/sidecar` 和 `@storyboard-os/mcp`）：** 严格限制在 `--workspace` 内，通过 `WorkspaceSandbox`（`fs.realpath` 阻止路径遍历、符号链接、`.git/`、`.env*`、`node_modules/` 和 `>10 MiB` 有效负载）。默认情况下为只读（`--allow-write` 和 `--allow-overwrite` 是明确的选择）。`@storyboard-os/mcp` 仅通过 stdio 运行（`openWorldHint: false`），并且在代码中不包含任何 **修改包的工具**（功能通道 C3）。
- **未触及的数据：** 没有凭据、没有付款信息、没有帐户、没有云同步、没有分析，也没有遥测。

有关完整的保证案例、来源验证和漏洞报告，请参阅 [`SECURITY.md`](SECURITY.md)。

---

## 状态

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

| 阶段 | 描述 | 状态 |
|---|---|---|
| 0A–0M | RPG 创作证明 + 单仓库提取（核心、领域、画布、路由） | ✅ |
| 1A–1F | 分支/状态可见性、就绪模型、任务交接、模板库、视口控件 | ✅ |
| 2A–2F | RPG 永久项目创作、内联节拍编辑、进度持久化、实时项目交接 | ✅ |
| M-0A–0D | 营销垂直应用——营销领域、发布准备、关键路径、审批关卡、简报导出 | ✅ |
| C-0A–0D | 电影垂直应用——镜头/相机/VFX/音频领域、制作信号、制作简报导出 | ✅ |
| H-1A | 核心强化——通用连接类型，领域拥有自己的词汇 | ✅ |
| v1.2.0 | 健康强化——验证器无抛出、存储弹性、设计令牌、ARIA 列表框、Astro + 审计关卡 | ✅ |
| v1.3.0–1.3.3 | 9 个黄金模板、电影 SequencePlaylist、嵌套/折叠、JSON 模式、OpenSSF 通过、`fast-check` 模糊测试套件、pnpm 11、严格 `connect-src 'none'` CSP、`shipcheck` 关卡 | ✅ |
| v1.4.0 | 多垂直持久性和可移植性——`@storyboard-os/storage` IndexedDB 存储 + `.storyboard.json` 项目包 + 营销和电影 `/projects` | ✅ |
| v1.5.0 | 私有 `@storyboard-os/app-shell` 奇偶校验、对称路由解析器、Post-C4 编译适配器（Godot `.tres`、营销 CSV/JSON、Unreal Sequencer JSON）、OpenSSF 银色 | ✅ |
| v1.6.0 | 0 级图表 CRUD 和 50 步撤销/重做（`TopologyToolbar`）、营销前向 DAG + Tarjan SCC、可撤销的电影片段、**剧本第四个垂直应用**（剧本排练 + Fountain 1.1 和 Final Draft `.fdx`）、**@storyboard-os/sidecar** CLI、**@storyboard-os/mcp** v2 stdio 服务器 + 官方 MCP 注册表 `server.json`，以及浏览器 **PatchReviewDrawer** + 渐进式 FSA 桥接 | ✅ |
| v1.7.0 | **工具总览 `v2.6.0+` 渐进式 MCP 网关**——`WorkspaceSandbox` 限制的 `storyboard-os compass` CLI（`creative-worlds` / `solo` / `full-creative` 预设、Intel NPU `127.0.0.1:11491` 配置文件、C3 默认只读）和 `@storyboard-os/mcp` 客户端片段生成器 | ✅ |
| v1.8.0 | **内部操作系统控制模块**——受限的`inspectSubgraph`（`storyboard_inspect_subgraph`），确定性的卡恩有向无环图（DAG）+塔扬强连通分量（SCC）+无定位的`add_frame` C3补丁上的自动 AABB 布局，4 个引导式 MCP 提示，角色/立场芯片以及位于`PatchReviewDrawer`中的多提案队列，零出口 Chromium `"Link Folder"` 实时监控（`connect-src 'none'`保留），以及`WorldForgePack v1.1.0`空间绑定。 | ✅ |

---

## 演示和已发布目录（SSG）

| 领域 | 演示 | 模板 |
|---|---|---|
| RPG | `/storyboards/quest-01`（《收费站账本》） | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| 营销 | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| 电影 | `/sequences/demo-launch-trailer` · 镜头 `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| 剧本 | `/scenes/screenplay-01`（《港口账本》） | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## 文档

- [`docs/architecture.md`](docs/architecture.md)——包分离、双平面隔离、依赖规则、项目存储边界
- [`docs/operator-playbook.md`](docs/operator-playbook.md)——发布和 MCP 注册表运行手册、新垂直应用检查清单、IndexedDB 存储恢复、CLI/MCP 命令
- [`docs/product-brief.md`](docs/product-brief.md)——Storyboard OS 是什么、目标用户、漂移警告、验收关卡
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md)——RPG 游戏创作合同、就绪模型、交接导出
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md)——营销活动实施合同、发布准备、关键路径
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md)——电影制作分镜，制作信号，相机语言
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md)——持久 `v1.6.0` 11-PR 架构蓝图和跟踪器
- [`SECURITY.md`](SECURITY.md)——双平面信任模型、保证案例、来源和 SBOM 验证
- [`CHANGELOG.md`](CHANGELOG.md)——发布历史
- [登录页面](https://mcp-tool-shop-org.github.io/storyboard-os/) · [手册](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

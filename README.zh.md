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

这是一个用于创作交互式叙事作品的视觉化故事结构搭建平台，可以用于设计任务、战役、过场动画，以及连接这些元素的制作逻辑。

**三大业务领域，统一平台：**

| 垂直的 | 领域；域名 |
|---|---|
| `rpg-storyboard` | 角色扮演游戏任务/游戏剧情——可直接用于实施的创作工具 |
| `marketing-storyboard` | 活动启动——启动准备情况 + 关键路径 |
| `cinematic-storyboard` | 预告片/过场动画/解说视频——制作分镜脚本 |

这三款产品都是正式版，而不是演示版。它们之间也没有互相导入或引用。

---

## 什么是故事板操作系统？

一个结构化的设计板，用于设计**可实现的叙事流程**。画布上的每个框架都代表一个环节，包含以下内容：
- 进入和退出条件
- 状态变化（标志、变量、世界状态）
- 制作阶段所需的资源
- 测试标准，包括通过/失败的检查
- 实现清单

该图表展示的是游戏状态的流程，而不仅仅是故事的顺序。连接线具有意义——它们代表着分支选择、结果走向、流程主线以及备选路径。设计师可以通过查看该图表，了解游戏实际运作的方式。

## 故事板操作系统并非以下这些

- 一种通用的流程图或白板工具
- 一种会话引导工具或游戏主持人辅助工具
- 一种世界观构建维基或背景资料数据库
- 一种仅用于编辑对话树的工具
- 一种战役准备应用程序

如果读者会将这款产品误认为是上述任何一种，那就说明这款产品已经偏离了最初的设计方向。

---

## RPG故事板（第二阶段）的作用是什么？

在完成第二阶段后，设计师可以在浏览器中完成整个项目，从开始到交付，无需切换其他软件：

| 能力；胜任能力 | 他们能得到什么。 |
|---|---|
| **Project creation** | 从模板创建一个命名项目；棋盘位置和编辑内容将保存在 localStorage 中。 |
| **Visual board** | 在 Konva 画布上，任务流程和游戏状态分支逻辑并排显示。 |
| **Beat editing** | 可以直接在板子上编辑任何节拍的标题、摘要以及所有实现规范字段。 |
| **Progress tracking** | 按照每个阶段的进度，逐项检查并完成实施清单中的各项内容和测试标准；确保状态在重新加载时得以保留。 |
| **Game-state signal** | 无需离开工作区，即可为每个帧添加徽章（状态、规范/部分/草稿）。 |
| **Implementation readiness** | 每个进度条显示“准备就绪/部分完成/草稿/已阻止”状态，并标明缺少的项目。 |
| **Project handoff** | 从实际项目状态中重新生成——包括已编辑的内容、每个节拍的进度以及来源信息。 |
| **Quest handoff** | 用于模板预览板的静态 Markdown + JSON 导出功能。 |
| **Templates** | 三种角色扮演游戏（RPG）的创作起点，包括节奏感强的场景设计及其背后的考量。 |
| **Board operations** | 缩放、平移、自动适应屏幕、重置、键盘快捷键——适用于笔记本电脑的导航功能。 |

该面板是一个内容创作界面。节拍检查器是一个可编辑的实现规范。交接文档是从实际项目状态生成的，而不是静态快照。

### 第一阶段的功能（目前仍然存在）

第一阶段确立了只读预览功能，包括：画布渲染、游戏状态信号、实现准备模型、任务交接导出、模板库和面板导航。第二阶段将保留并扩展第一阶段的所有功能。

---

## 包裹；套餐

| 包裹；套装；方案 | 它拥有什么。 |
|---|---|
| `@storyboard-os/core` | 通用的故事板基本元素：帧、连接（不区分类型）、注释、模板、结构验证器。各个领域拥有各自的连接词汇。 |
| `@storyboard-os/rpg-domain` | 角色扮演游戏创作合同：框架类型、内容字段、模板、准备模型、交付生成器、收费站账本演示任务。 |
| `@storyboard-os/marketing-domain` | 营销活动实施合同：框架类型（受众、信息、接触点、素材、审批、启动活动、衡量指标）、启动准备模型、关键路径、审批流程、衡量循环、活动简报导出、演示活动。 |
| `@storyboard-os/cinematic-domain` | 电影制作合同：包含 9 种镜头类型、摄影语言、视觉特效/音频/连续性要求、制作信号（包括进度、工作量、复杂程度、无法拍摄的镜头）、制作简报交接、3 种模板、演示预告片片段。 |
| `@storyboard-os/canvas` | Konva 画布渲染器：框架、连接、选择、拖动、类型标签、连接标签、缩放/平移视口。已传递领域配置。 |
| `@storyboard-os/routing` | 可配置的 URL 辅助函数：用于生成“board”（面板）和“frame”（框架）的路由。无需任何依赖。 |
| `@storyboard-os/storage` | 与领域无关的 IndexedDB 项目存储，具有序列化的异步写入队列、`localStorage` 备用/迁移机制、损坏记录隔离以及无损 `.storyboard.json` 项目包导入/导出功能（通过 C4 机制防止 `formatVersion` 导致的错误）。不依赖任何外部库。 |

## 应用程序

| 应用程序。 | 它是什么。 |
|---|---|
| `rpg-storyboard` | 一款用于创作角色扮演游戏（RPG）的游戏创作工具。它包含以下功能：RPG 场景配置、帧检查器、素材管理页面、模板库、流程设置、页面布局。 |
| `marketing-storyboard` | Astro 活动实施流程图。包含：营销画布配置、活动看板、框架检查器、发布准备状态指示、关键路径强调、发布障碍面板、活动简报交接。 |
| `cinematic-storyboard` | 《星际》电影制作的故事板。包含：电影画面配置、场景流程图、镜头检查器（用于检查相机、特效、音频和连续性）、制作信号面板（显示制作进度、工作量和复杂程度）以及制作简报交接。 |

---

## 架构

这些软件包构成了一个清晰的依赖关系链：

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

增加第四个垂直模块将创建它自己的领域包，并重复使用 `@storyboard-os/core`、`@storyboard-os/canvas`、`@storyboard-os/routing` 和 `@storyboard-os/storage`，而不会影响任何现有的领域包。目前，已有三个垂直模块证明了这种模式：对画布、核心或路由不进行任何更改。

请参阅[`docs/architecture.md`](docs/architecture.md)以获取完整信息。

---

## 快速入门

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

要求：Node 版本 ≥ 22.13，pnpm 版本 ≥ 11。

测试范围会自动筛选为 `@storyboard-os/*` 个软件包和 `rpg-storyboard` 个软件包——它不会选取父目录中的同级工作区。

---

## 信任模型

Storyboard OS 是一款**仅本地运行的浏览器应用程序**（三个垂直模块）——无需服务器、无需账户、无需网络连接（由浏览器 `Content-Security-Policy: connect-src 'none'` 强制执行）。

- **涉及的数据：** 已编写的项目数据（关卡/镜头规范、版面位置、检查清单/测试进度、自定义片段排序），通过 `@storyboard-os/storage` 以隔离的垂直模块 IndexedDB 数据库的形式存储在本地（`rpg-sb`、`marketing-sb`、`cinematic-sb`，并具有自动 `localStorage` 备用机制）。静态 SSG 演示/模板路由绝不会访问浏览器存储。无损 `.storyboard.json` 项目包导入/导出完全在客户端执行。
- **不涉及的数据：** 无凭据、无支付信息、除操作员在可编辑规范字段中输入或在静态演示内容中编写之外的任何个人数据。
- **运行时无网络请求。** 每个应用程序都是一个静态网站。初始页面加载后，不会进行任何网络调用。
- **无遥测数据。** 不收集或传输任何数据。

有关完整的信任模型和漏洞报告，请参阅 [`SECURITY.md`](SECURITY.md)。

---

## 状态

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

| 阶段 | 描述 | 状态 |
|---|---|---|
| 0A–0F | RPG 创作概念验证——画布、关卡页面、模板、演示任务 | ✅ |
| 0R | 修复 + 重新锚定——每个帧都包含游戏状态规范 | ✅ |
| 0M | 单仓库迁移——核心、领域、画布、路由已提取 | ✅ |
| 1A | 画布上的分支 + 状态可见性 | ✅ |
| 1B | 每个关卡的实施准备情况 | ✅ |
| 1C | 任务交付导出 | ✅ |
| 1D | 模板库 | ✅ |
| 1E | 版面操作——缩放、平移、适应、视口控制 | ✅ |
| 1F | 发布收尾——文档、变更日志、架构说明 | ✅ |
| 2A | 从模板创建项目——localStorage 持久化 | ✅ |
| 2B | 每个项目的持久版面位置 | ✅ |
| 2C | 可编辑的关卡内容——规范字段在重新加载后保持不变 | ✅ |
| 2D | 检查清单/进度持久化——与规范文本分离 | ✅ |
| 2E | 项目交付——从已保存的项目状态重新生成 | ✅ |
| 2F | 发布收尾——文档、变更日志、架构说明 | ✅ |
| M-0A | 营销领域包——模式、信号、模板、验证、演示活动 | ✅ |
| M-0B | 营销应用程序垂直模块——Astro 活动版面、帧检查器、交付 | ✅ |
| M-0C | 发布准备信号层——关键路径、审批关卡、衡量循环 | ✅ |
| M-0D | 营销收尾——文档、变更日志、架构概念验证 | ✅ |
| C-0A | 电影领域包——模式、摄像机语言、VFX/音频、模板、验证、演示 | ✅ |
| C-0B | 电影应用程序垂直模块——Astro 序列版面、帧检查器、制作简报 | ✅ |
| C-0C | 制作信号层——健康状况、VFX/音频负担、摄像机复杂性、受阻镜头 | ✅ |
| C-0D | 电影收尾——文档、变更日志、架构概念验证 | ✅ |
| H-1A | 核心强化——通用连接类型、领域拥有自己的词汇 | ✅ |
| v1.2.0 | 健康强化——验证器无异常、存储弹性 + localStorage 模式版本控制、设计令牌层、键盘/屏幕阅读器画布访问、Astro 5 + CI 依赖审计关卡 | ✅ |
| v1.3.0 | 功能通过——九个黄金模板 + SSG 目录；电影 SequencePlaylist `/reels/demo-launch-reel`；嵌套（`parentFrameId` + `collapsedIds`）；单向引擎适配器；JSON Schema 交付 | ✅ |
| v1.3.1–1.3.2 | 安全性和模糊测试强化——OpenSSF Scorecard + 最佳实践通过徽章（`#17826`）；所有 6 个包的 `fast-check` 模糊测试套件；依赖项修复；不可变发布发布可靠性 | ✅ |
| v1.3.3 | 工具链和发布规范——pnpm 11+ 工作区迁移（`strictPeerDependencies: true`）；loopback `127.0.0.1` 开发绑定；`connect-src 'none'` CSP；Node 22/24/26 CI 矩阵；自动 `shipcheck` + `front-door` CI/发布关卡 | ✅ |
| v1.4.0 | 多垂直模块持久化和可移植性——`@storyboard-os/storage` IndexedDB 存储 + 无损 `.storyboard.json` 项目包（C4 交付保护）；营销和电影 `/projects` 浏览器 CRUD + 自定义片段；7 个包 · 3 个应用程序 · 69 个页面 | ✅ |
| v1.5.0 | 应用程序外壳整合和 Post-C4 编译器——私有 `@storyboard-os/app-shell` + 3 个应用程序的去重和颜色一致性；`parseBoardRoute()` + 画布 `boardKey` / 拖放对齐 / C2 徽章 + 运行时 `VERSION`；Godot `.tres`、OWASP 安全的营销 CSV/JSON 以及 Unreal Sequencer JSON Post-C4 编译适配器；OpenSSF 最佳实践银奖（274%） | ✅ |

---

## 演示

**收费站账本**——三个派系都想要同一个隐藏的账本。玩家决定谁赢，谁输，以及该地区接下来会是什么样子。八个关卡，包含完整的游戏状态规范：旗帜名称、资源需求、通过/失败测试标准、实施检查清单。

演示中的每个帧都可以实现为 RPG 引擎中的一个任务，无需补充文档。

路由：`/storyboards/quest-01`

**已发布目录（SSG）：**

| 垂直的 | 演示 | 模板 |
|---|---|---|
| RPG | `/storyboards/quest-01` | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| 营销 | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| 电影 | `/sequences/demo-launch-trailer` · 片段 `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |

---

## 文档

- [`docs/architecture.md`](docs/architecture.md)——包分离、依赖规则、画布视口模型、项目存储边界、可扩展性
- [`docs/product-brief.md`](docs/product-brief.md)——RPG 故事板是什么、目标用户、漂移警告、验收关卡
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md)——RPG 游戏创作协议、完整的创作循环（阶段 2）、准备模型、交付导出
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md)——营销活动实施协议、发布准备模型、关键路径、排除项
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md)——电影制作故事板、制作信号、摄像机语言、明确的排除项
- [`docs/cinematic-phase-0-closeout.md`](docs/cinematic-phase-0-closeout.md)——电影阶段 0 故事主线、验收关卡、概念验证
- [`docs/marketing-phase-0-closeout.md`](docs/marketing-phase-0-closeout.md)——营销阶段 0 故事主线、验收关卡、概念验证
- [`docs/phase-2-closeout.md`](docs/phase-2-closeout.md)——阶段 2 故事主线、架构完整性记录、明确的排除项
- [`docs/phase-1-closeout.md`](docs/phase-1-closeout.md)——阶段 1 故事主线和架构完整性记录
- [`docs/phase-0-closeout.md`](docs/phase-0-closeout.md)——阶段 0 内部测试结果和原始阶段 1 待办事项列表
- [`docs/monorepo-migration.md`](docs/monorepo-migration.md)——0M 迁移日志：哪些内容已迁移、原因以及最终的架构
- [`CHANGELOG.md`](CHANGELOG.md)——发布历史
- [登录页面](https://mcp-tool-shop-org.github.io/storyboard-os/) · [手册](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

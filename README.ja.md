<p align="center">
  <a href="README.md">English</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

実装可能なナラティブ（クエスト、キャンペーン、シネマティック、脚本、およびそれらを接続する制作ロジック）を作成するための、視覚的なストーリー構造作成プラットフォーム。エアギャップされたCLIサイドカーとstdio MCP v2サーバーと組み合わせる。

**4つの分野、1つのプラットフォーム：**

| 分野 | ドメイン |
|---|---|
| `rpg-storyboard` | RPGクエスト/ゲームナラティブ - 実装可能な形式での作成 + Godot `.tres` |
| `marketing-storyboard` | キャンペーンの開始 - 順方向DAGクリティカルパス、Tarjan SCCサイクル検出、承認ゲート + CSV/JSONタスク |
| `cinematic-storyboard` | 予告編/カットシーン/説明 - 制作用ストーリーボード、取り消し可能なカスタムリール + Unreal Sequencer & OpenTimelineIO (`.otio`) JSON |
| `screenplay-storyboard` | 脚本の構造 - 朗読シグナル、二重の対話、1ページの8分の1の区切り + Fountain 1.1 & Final Draft `.fdx` |

これらすべては製品であり、デモではない。互いにインポートすることはない。

---

## Storyboard OSとは

**実装可能なナラティブ**を設計するための構造化されたボード。キャンバス上のすべてのフレームは、次の要素を持つビート、ショット、またはシーンである。
- 開始条件と終了条件（またはシーンの区切り、カメラの表現、顧客の状態）
- 状態の変化（フラグ、変数、ワールドの状態、セットアップ/ペイオフの展開）
- 制作段階に必要なアセット
- 合格/不合格のチェックを含むテスト基準
- 実装チェックリスト

このボードは、ストーリーのシーケンスだけでなく、制作ロジックも視覚化する。接続にはドメインの意味が含まれる - 選択肢の分岐、結果の展開、承認ゲート、マッチカット、セットアップ/ペイオフのリンク。完全なトポロジーのCRUD（作成、読み取り、更新、削除）（`TopologyToolbar`）、50ステップの元に戻す/やり直し機能、および並べて比較できるパッチレビュー（`PatchReviewDrawer`）が、すべての4つの分野で利用可能。

## Storyboard OSではないもの

- 汎用的な図面作成ツールまたはホワイトボードツール
- セッションランナーまたはGM（ゲームマスター）支援ツール
- ワールド構築のウィキまたは伝承データベース
- プロジェクト管理またはスケジュール管理ツール（期日、担当者の割り当て、予算はない）
- AIによる自動配線ツール（Feature Pass C3は、サイレントなグラフ生成を禁止する。エージェントは2〜4つの比較可能なバリアントを提案し、人間が元に戻すスタックにコミットする）

読者がこれを上記のいずれかと間違える可能性がある場合、製品は本来の目的から逸脱している。

---

## 作成機能（すべての4つの分野）

すべての4つの分野において、作成者は、ブラウザから離れることなく、開始からコンパイルされた成果物まで、完全なプロジェクトを作成できる。

| 機能 | 得られるもの |
|---|---|
| **Local-first projects** | 12個のゴールドテンプレート（各分野に3つ）から開始し、編集内容を各分野ごとに隔離されたIndexedDBストアにローカルに保存する。 |
| **完全なトポロジーのCRUDと元に戻す/やり直し機能** | 共有の`TopologyToolbar`を使用して、フレーム/接続を追加、複製、接続、カスケード削除し、50ステップの`Ctrl+Z`/`Ctrl+Shift+Z`履歴と750msのドラッグの統合を行う。 |
| **インラインの仕様と進捗状況の追跡** | すべてのドメイン仕様フィールドをインラインで編集し、チェックリストとテスト基準を`project.progress`でチェックし、仕様文字列を変更せずに済ませる。 |
| **Derived board signals** | RPGの準備完了（`STATE`/`SPEC`）、マーケティングの順方向DAGクリティカルパス + Tarjan SCC（`MARKETING_DEPENDENCY_CYCLE`）、シネマティックの制作シグナル + 取り消し可能なリール、脚本の朗読シグナル（`P`）。 |
| **Lossless Project Packs** | プログレッシブな Chromium ファイルシステムアクセス API（`Save Pack`）をサポートし、厳格なインポート時のセキュリティ対策（C3/C4）を施した、`.storyboard.json`（`schemaVersion: 1`）のインポート/エクスポート機能 |
| **ポータブルなC4ハンドオフとPost-C4コンパイラ** | ライブの Markdown とスキーマ検証済みの JSON（`formatVersion` 1 または 3）を再生成し、次に厳密に post-C4 を Godot 4、OWASP に準拠した CSV/JSON、Unreal Sequencer、および OpenTimelineIO（`.otio`）JSON、Fountain 1.1、または Final Draft v5 にコンパイルします。 |
| **エアギャップされたCLIサイドカーとMCP v2** | 検査、検証、シグナルチェック、差分表示、コンパイル、および2〜4つの比較可能な`.storyboard-patch.json`バリアントを`storyboard-os`またはstdioのみの`@storyboard-os/mcp`で提案し、次にブラウザの`PatchReviewDrawer`でレビューしてコミットする。 |

---

## パッケージ

| パッケージ | 所有するもの |
|---|---|
| `@storyboard-os/core` | 汎用的なストーリーボードプリミティブ：フレーム、接続、不変のTier-0グラフCRUD、Tarjan SCC、サイクルセーフなKahn順序、Feature Pass C3の比較パッチ提案、構造検証。実行時の依存関係はゼロ。 |
| `@storyboard-os/routing` | 対称的なURLの構築と、エラーを発生させないルート解析（`parseBoardRoute`/`parseProjectRoute`）。実行時の依存関係はゼロ。 |
| `@storyboard-os/storage` | ドメインに依存しないIndexedDBプロジェクトストア。シリアライズされた非同期書き込みキュー、`localStorage`のフォールバック/移行、破損したレコードの隔離、およびハンドオフ（`HANDOFF_NOT_PROJECT_PACK`）とパッチ提案（`PATCH_PROPOSAL_REQUIRES_REVIEW`）から保護された`.storyboard.json`のProject Packs。実行時の依存関係はゼロ。 |
| `@storyboard-os/canvas` | Konvaキャンバスレンダラー：フレーム、接続、`ViewportHandle`、`findSpawnPosition`、`boardKey`、autoFit、C2の概要バッジ、ARIAリストボックス。純粋なKonva + Reactのピア。 |
| `@storyboard-os/rpg-domain` | RPGゲーム作成の契約：7種類のフレーム、3つのテンプレート、準備完了モデル、トポロジカルハンドオフ（`formatVersion: 1`）、Post-C4のGodot `.tres` & World Forge `v1.1`空間コンパイラ、Tollhouse Ledgerデモクエスト。 |
| `@storyboard-os/marketing-domain` | マーケティングキャンペーンの実装契約：9種類のフレーム、プレローンチの順方向予測 + Tarjan SCCサイクル検出、承認ゲート、測定ループ、`formatVersion: 1`ハンドオフ、Post-C4OWASP対応のCSV/JSONタスクコンパイラ。 |
| `@storyboard-os/cinematic-domain` | シネマティック制作の契約：9種類のショットタイプ、構造化されたカメラの表現、VFX/オーディオ/連続性のシグナル、複数のシーケンスの取り消し可能なリール、`formatVersion: 3`の制作概要、Post-C4のUnreal Sequencer & OpenTimelineIO（`.otio`）JSONコンパイラ。 |
| `@storyboard-os/screenplay-domain` | 脚本構造の契約：8種類のフレーム、7種類のドラマチックな接続タイプ、朗読シグナル、二重の対話、スクリプトのタイミング、3つのテンプレート、`formatVersion: 1`ハンドオフ、Post-C4のFountain 1.1 & Final Draft v5（`.fdx`）コンパイラ。 |
| `@storyboard-os/sidecar` | エアギャップされたNode `>=22.13` CLI（`storyboard-os`）と、`WorkspaceSandbox`のコンテインメント、構造化された終了コード（`0`から`3`）、およびすべての4つの分野にわたる10個のコマンド（ゲートウェイ生成を含む`compass`）を備える。外部のnpm依存関係はゼロ。 |
| `@storyboard-os/mcp` | 標準入出力のみを使用するMCPサーバーv2（`storyboard-os-mcp`、公式MCPレジストリ`io.github.mcp-tool-shop-org/storyboard-os`）。4つのヒント`ToolAnnotations`、4つのガイダンス付きプロンプト、読み取り専用リソース、およびコード内のパケット改ざんを防止するツールを含む、10個のC3に対応した安全なツールを提供します。 |

*(内部ワークスペース `packages/storyboard-app-shell` は `"private": true` で、共有の React コンポーネント、50 ステップの `useProjectHistory`、`TopologyToolbar`、`PatchReviewDrawer`、および 4 つの Astro アプリ向けのプログレッシブなファイルシステムアクセスヘルパーを統合します)*

## アプリ

| アプリ | 概要 |
|---|---|
| `rpg-storyboard` | Astro 7 RPG クエスト作成ツール (`/projects`、`/templates`、`/storyboards/*`)。 |
| `marketing-storyboard` | Astro 7 キャンペーン実装ツール (`/projects`、`/campaigns/*`)。 |
| `cinematic-storyboard` | Astro 7 映画制作およびカスタムリールツール (`/projects`、`/sequences/*`、`/reels/*`)。 |
| `screenplay-storyboard` | Astro 7 脚本構造、テーブルリード、および Fountain/FDX ツール (`/projects`、`/templates`、`/scenes/*`)。 |

---

## アーキテクチャ

ストーリーボード OS は、20 個の Atlas で強化された境界を越えて、2 つのゼロエグレスプレーンを分離します。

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

ドメインパッケージは `@storyboard-os/core` のみをインポートし、互いにインポートすることはありません。ブラウザ ↔ CLI/MCP の連携は、ローカル `.storyboard.json` プロジェクトパックと `.storyboard-patch.json` 対照的なパッチ提案を介して厳密に行われ、ローカルホストソケットを介しては行われません。

詳細については、[`docs/architecture.md`](docs/architecture.md) を参照してください。

---

## クイックスタート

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

**CLI サイドカーと MCP サーバー:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards

# Or generate a Tool Compass (v2.6+) progressive discovery gateway across creative studio servers
npx @storyboard-os/sidecar compass --workspace ./my-storyboards --out ./compass_config.json --allow-write --client claude
```

要件: Node ≥ 22.13、pnpm ≥ 11。

---

## 信頼モデル

ストーリーボード OS は、ゼロランタイムネットワークエグレスとゼロテレメトリーを備えた、**厳密に分離された 2 つのローカルプレーン**上で動作します。

- **ブラウザプレーン (`connect-src 'none'` CSP):** 4 つの垂直アプリはすべて、厳密なブラウザ `Content-Security-Policy` ヘッダー (`connect-src 'none'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`) を適用した静的な HTML/JS サイトです。作成されたプロジェクトデータは、垂直方向に分離された IndexedDB データベース (`rpg-sb`、`marketing-sb`、`cinematic-sb`、`screenplay-sb`、および `localStorage` のフォールバック) に厳密に保存されます。静的な SSG 参照ルートは、ブラウザストレージにアクセスすることはありません。ロスレス `.storyboard.json` プロジェクトパックと `.storyboard-patch.json` レビューフローは、明示的なユーザーが開始するファイルピッカー/ダウンロードのみを使用します。
- **Node ローカルファイルシステムプレーン (`@storyboard-os/sidecar` および `@storyboard-os/mcp`):** 厳密に `--workspace` に制限され、`WorkspaceSandbox` (`fs.realpath` でパスのトラバーサル、シンボリックリンク、`.git/`、`.env*`、`node_modules/`、および `>10 MiB` ペイロードをブロック) を介します。デフォルトでは読み取り専用 (`--allow-write` および `--allow-overwrite` は明示的なオプトイン)。 `@storyboard-os/mcp` は stdio を介してのみ実行され (`openWorldHint: false`)、コード内に**パッケージを変更するツールは一切含まれません** (機能パス C3)。
- **アクセスされないデータ:** 認証情報、支払い情報、アカウント、クラウド同期、分析、およびテレメトリーは一切使用しません。

完全な保証ケース、プロベナンス検証、および脆弱性レポートについては、[`SECURITY.md`](SECURITY.md) を参照してください。

---

## ステータス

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

| フェーズ | 説明 | ステータス |
|---|---|---|
| 0A–0M | RPG 作成の検証 + モノリポジトリ抽出 (コア、ドメイン、キャンバス、ルーティング) | ✅ |
| 1A–1F | ブランチ/状態の可視化、準備モデル、クエストの引き継ぎ、テンプレートギャラリー、ビューポートコントロール | ✅ |
| 2A–2F | RPG の永続的なプロジェクト作成、インラインのビート編集、進行状況の保存、ライブプロジェクトの引き継ぎ | ✅ |
| M-0A–0D | マーケティングツール — キャンペーンドメイン、リリース準備、クリティカルパス、承認ゲート、概要のエクスポート | ✅ |
| C-0A–0D | 映画制作ツール — ショット/カメラ/VFX/オーディオドメイン、制作シグナル、制作概要のエクスポート | ✅ |
| H-1A | コアの強化 — ジェネリックな接続タイプ、ドメインは独自の語彙を持つ | ✅ |
| v1.2.0 | 健全性の強化 — バリデーターの例外スローなし、ストアの回復力、デザイン トークン、ARIA リストボックス、Astro + 監査ゲート | ✅ |
| v1.3.0–1.3.3 | 9 つのゴールドテンプレート、映画制作の SequencePlaylist、ネスト/折りたたみ、JSON スキーマ、OpenSSF Passing、`fast-check` ファズスイート、pnpm 11、厳密な `connect-src 'none'` CSP、`shipcheck` ゲート | ✅ |
| v1.4.0 | マルチバーティカルの永続性と移植性 — `@storyboard-os/storage` IndexedDB ストア + `.storyboard.json` プロジェクトパック + マーケティングおよび映画制作の `/projects` | ✅ |
| v1.5.0 | プライベート `@storyboard-os/app-shell` のパリティ、対称的なルーティングパーサー、Post-C4 コンパイルアダプター (Godot `.tres`、マーケティング CSV/JSON、Unreal Sequencer JSON)、OpenSSF シルバー | ✅ |
| v1.6.0 | ティア 0 のグラフ CRUD および 50 ステップの元に戻す/やり直す機能 (`TopologyToolbar`)、マーケティングのフォワード DAG + Tarjan SCC、元に戻せる映画リール、**脚本の第 4 の垂直ツール** (テーブルリード + Fountain 1.1 および Final Draft `.fdx`)、**@storyboard-os/sidecar** CLI、**@storyboard-os/mcp** v2 stdio サーバー + 公式 MCP レジストリ `server.json`、およびブラウザ **PatchReviewDrawer** + プログレッシブな FSA ブリッジ | ✅ |
| v1.7.0 | **ツールコンパス `v2.6.0+` プログレッシブ MCP ゲートウェイ** — `WorkspaceSandbox` に制限された `storyboard-os compass` CLI (`creative-worlds` / `solo` / `full-creative` プリセット、Intel NPU `127.0.0.1:11491` プロファイル、C3 読み取り専用のデフォルト) および `@storyboard-os/mcp` クライアントスニペットビルダー | ✅ |
| v1.8.0 | **内部OSのステアリングガバナー** — 境界が定められた`inspectSubgraph`（`storyboard_inspect_subgraph`）、決定的なカーンDAG、タルヤンのSCC、配置されていない`add_frame`C3パッチに対するAABBによる自動レイアウト、4つのガイダンス付きMCPプロンプト、ペルソナ/スタンスチップ、および`PatchReviewDrawer`内のマルチ提案キュー、ゼロエグレスのChromium`"Link Folder"`によるライブウォッチ（`connect-src 'none'`は保持）、および`WorldForgePack v1.1.0`空間バインディング | ✅ |

---

## デモと公開カタログ (SSG)

| 分野 | デモ | テンプレート |
|---|---|---|
| RPG | `/storyboards/quest-01` (*The Tollhouse Ledger*) | `/storyboards/template-quest-flow`, `template-quest-branch`, `template-cutscene-beat` |
| マーケティング | `/campaigns/campaign-01` | `/campaigns/template-product_launch`, `template-campaign_funnel`, `template-content_to_conversion` |
| 映画制作 | `/sequences/demo-launch-trailer` · リール `/reels/demo-launch-reel` | `/sequences/template-trailer-flow`, `template-cutscene-sequence`, `template-explainer-video` |
| 脚本 | `/scenes/screenplay-01` (*The Harbour Ledger*) | `/scenes/template-three_act_feature`, `template-tv_pilot_cold_open`, `template-short_film_character_study` |

---

## ドキュメント

- [`docs/architecture.md`](docs/architecture.md) — パッケージの分離、2 つのプレーンの分離、依存関係ルール、プロジェクトストレージの境界
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — リリースと MCP レジストリの実行手順、新しい垂直ツールのチェックリスト、IndexedDB ストアの回復、CLI/MCP コマンド
- [`docs/product-brief.md`](docs/product-brief.md) — ストーリーボード OS の概要、対象ユーザー、ドリフト警告、受け入れゲート
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — RPG ゲーム作成の契約、準備モデル、引き継ぎエクスポート
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — マーケティングキャンペーンの実装契約、リリース準備、クリティカルパス
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — 映画制作のストーリーボード、制作シグナル、カメラの言語
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — 永続的な `v1.6.0` 11-PR アーキテクチャのブループリントとトラッカー
- [`SECURITY.md`](SECURITY.md) — 2 つのプレーンの信頼モデル、保証ケース、プロベナンスと SBOM の検証
- [`CHANGELOG.md`](CHANGELOG.md) — リリース履歴
- [ランディングページ](https://mcp-tool-shop-org.github.io/storyboard-os/) · [ハンドブック](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

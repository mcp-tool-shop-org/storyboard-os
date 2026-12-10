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
| `cinematic-storyboard` | 予告編/カットシーン/説明 - 制作用ストーリーボード、取り消し可能なカスタムリール + Unreal Sequencer JSON |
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

このボードは、ストーリーの展開だけでなく、制作の論理を視覚化します。接続は、特定の意味を持ちます。例えば、選択肢のブランチ、結果の展開、承認の段階、場面転換、導入と結末の関連性などです。完全なトポロジーの CRUD（`TopologyToolbar`）、50段階の取り消し/やり直し機能、および並べて比較するパッチレビュー（`PatchReviewDrawer`）が、すべての主要な分野で利用可能です。

## Storyboard OSではないもの

- 汎用的な図面作成ツールまたはホワイトボードツール
- セッションランナーまたはGM（ゲームマスター）支援ツール
- ワールド構築のWikiまたはローアデータベース
- プロジェクト管理またはスケジュール管理ツール（期日、担当者の割り当て、予算はない）
- AIによる自動配線ツール（Feature Pass C3は、サイレントなグラフ生成を禁止する。エージェントは2〜4つの比較可能なバリアントを提案し、人間が元に戻すスタックにコミットする）

読者がこれを上記のいずれかと間違える可能性がある場合、製品は本来の目的から逸脱している。

---

## 作成機能（すべての4つの分野）

すべての4つの分野において、作成者は、ブラウザから離れることなく、開始からコンパイルされた成果物まで、完全なプロジェクトを作成できる。

| 機能 | 得られるもの |
|---|---|
| **Local-first projects** | 12個のゴールドテンプレート（各分野につき3つ）から始め、編集内容を各分野ごとに独立したIndexedDBストレージにローカルに保存します。 |
| **完全なトポロジーのCRUDと元に戻す/やり直し機能** | 共有の`TopologyToolbar`を使用して、フレーム/接続を追加、複製、接続、カスケード削除。50ステップの`Ctrl+Z`/`Ctrl+Shift+Z`履歴と750msのドラッグの統合。 |
| **インラインの仕様と進捗状況の追跡** | すべてのドメイン仕様フィールドをインラインで編集。チェックリストとテスト基準を`project.progress`でチェックし、仕様文字列を変更することなく確認する。 |
| **Derived board signals** | RPGの準備（`STATE`/`SPEC`）、マーケティングの順方向DAGクリティカルパス + Tarjan SCC（`MARKETING_DEPENDENCY_CYCLE`）、シネマティックの制作シグナル + 取り消し可能なリール、脚本の朗読シグナル（`P`）。 |
| **Lossless Project Packs** | プログレッシブな Chromium ファイルシステムアクセス API（`Save Pack`）をサポートし、厳格なインポート時のセキュリティ対策（C3/C4）を備えた、`.storyboard.json`（`schemaVersion: 1`）のインポート/エクスポート機能 |
| **ポータブルなC4ハンドオフとPost-C4コンパイラ** | ライブMarkdownとスキーマ検証済みのJSON（`formatVersion` 1または3）を再生成し、厳密にpost-C4をGodot 4、OWASPに準拠したCSV/JSON、Unreal Sequencer JSON、Fountain 1.1、またはFinal Draft v5にコンパイルします。 |
| **エアギャップされたCLIサイドカーとMCP v2** | 検査、検証、シグナルチェック、差分表示、コンパイル、および2〜4つの比較可能な`.storyboard-patch.json`バリアントを`storyboard-os`またはstdioのみの`@storyboard-os/mcp`で提案し、その後、ブラウザの`PatchReviewDrawer`でレビューしてコミットする。 |

---

## パッケージ

| パッケージ | 含まれるもの |
|---|---|
| `@storyboard-os/core` | 汎用的なストーリーボードプリミティブ：フレーム、接続、不変のTier-0グラフCRUD、Tarjan SCC、サイクルセーフなKahn順序付け、Feature Pass C3による比較可能なパッチの提案、構造的検証。実行時の依存関係はゼロ。 |
| `@storyboard-os/routing` | 対称的なURLの構築と、エラーを発生させないルート解析（`parseBoardRoute` / `parseProjectRoute`）。実行時の依存関係はゼロ。 |
| `@storyboard-os/storage` | ドメインに依存しないIndexedDBプロジェクトストア。シリアライズされた非同期書き込みキュー、`localStorage`によるフォールバック/移行、破損したレコードの隔離、およびハンドオフ（`HANDOFF_NOT_PROJECT_PACK`）とパッチの提案（`PATCH_PROPOSAL_REQUIRES_REVIEW`）から保護された`.storyboard.json`Project Packs。実行時の依存関係はゼロ。 |
| `@storyboard-os/canvas` | Konvaキャンバスレンダラー：フレーム、接続、`ViewportHandle`、`findSpawnPosition`、`boardKey`、autoFit、C2の概要バッジ、ARIAリストボックス。純粋なKonva + Reactのピア。 |
| `@storyboard-os/rpg-domain` | RPGゲーム作成契約：7種類のフレーム、3つのテンプレート、準備モデル、トポロジカルハンドオフ（`formatVersion: 1`）、Post-C4Godot `.tres`コンパイラ、Tollhouse Ledgerデモクエスト。 |
| `@storyboard-os/marketing-domain` | マーケティングキャンペーン実装契約：9種類のフレーム、プレローンチの順方向予測 + Tarjan SCCサイクル検出、承認ゲート、測定ループ、`formatVersion: 1`ハンドオフ、Post-C4OWASPに準拠したCSV/JSONタスクコンパイラ。 |
| `@storyboard-os/cinematic-domain` | シネマティック制作契約：9種類のショット、構造化されたカメラの表現、VFX/オーディオ/連続性のシグナル、複数のシーケンスの取り消し可能なリール、`formatVersion: 3`制作概要、Post-C4Unreal Sequencer JSONコンパイラ。 |
| `@storyboard-os/screenplay-domain` | 脚本構造の契約：8種類のフレームタイプ、7種類のドラマチックな接続タイプ、リーディングシグナル、二重の対話、脚本のタイミング、3つのテンプレート、`formatVersion: 1`ハンドオフ、Post-C4 Fountain 1.1とFinal Draft v5（`.fdx`）コンパイラ。 |
| `@storyboard-os/sidecar` | Air-gapped Node `>=22.13` CLI（`storyboard-os`）、`WorkspaceSandbox`によるコンテインメント、構造化された終了コード（`0`から`3`）、およびすべての4つの分野にわたる9つのコマンド。外部のnpm依存関係はゼロ。 |
| `@storyboard-os/mcp` | stdioのみのMCP v2サーバー（`storyboard-os-mcp`、Official MCP Registry `io.github.mcp-tool-shop-org/storyboard-os`）で、4つのヒント`ToolAnnotations`、読み取り専用リソース、およびコード内のパック変更ツールがない、9つのC3に準拠したツールを公開。 |

*(内部ワークスペース`packages/storyboard-app-shell`は`"private": true`であり、共有のReactクロム、50ステップの元に戻す/やり直し機能（`useProjectHistory`、`TopologyToolbar`、`PatchReviewDrawer`）、およびプログレッシブなFile System Accessヘルパーを4つのAstroアプリに統合する。)*

## アプリ

| アプリ | 概要 |
|---|---|
| `rpg-storyboard` | Astro 7 RPG クエスト作成機能 (`/projects`、`/templates`、`/storyboards/*`)。 |
| `marketing-storyboard` | Astro 7 キャンペーン実装機能 (`/projects`、`/campaigns/*`)。 |
| `cinematic-storyboard` | Astro 7 映画制作およびカスタムリール機能 (`/projects`、`/sequences/*`、`/reels/*`)。 |
| `screenplay-storyboard` | Astro 7 脚本構造、リーディング、Fountain/FDX 機能 (`/projects`、`/templates`、`/scenes/*`)。 |

---

## アーキテクチャ

Storyboard OS は、20 個の Atlas によって強制される境界を横断して、2 つのゼロ・エグレス・プレーンを分離します。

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

ドメインパッケージは `@storyboard-os/core` のみをインポートし、互いにインポートすることはありません。ブラウザと CLI/MCP の連携は、ローカルの `.storyboard.json` プロジェクトパックと `.storyboard-patch.json` 対照的パッチ提案を介してのみ厳密に行われ、localhost ソケットを介しては行われません。

詳細については、[`docs/architecture.md`](docs/architecture.md) を参照してください。

---

## クイックスタート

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

**CLI サイドカーと MCP サーバー:**

```bash
# Inspect, validate, or compile a local .storyboard.json pack (read-only by default)
npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json
npx @storyboard-os/sidecar compile ./script.storyboard.json --target fdx --out ./script.fdx --allow-write

# Launch the stdio-only MCP v2 server confined to a local project directory
npx @storyboard-os/mcp --workspace ./my-storyboards
```

要件: Node ≥ 22.13、pnpm ≥ 11。

---

## 信頼モデル

Storyboard OS は、ゼロ・ランタイム・ネットワーク・エグレスとゼロ・テレメトリーを備えた、**厳密に分離された 2 つのローカルプレーン**上で動作します。

- **ブラウザプレーン（`connect-src 'none'` CSP）：** 4つの分野すべてで、厳密なブラウザ`Content-Security-Policy`ヘッダー（`connect-src 'none'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`）を適用した静的なHTML/JSサイト。作成されたプロジェクトデータは、各分野ごとに独立したIndexedDBデータベース（`rpg-sb`、`marketing-sb`、`cinematic-sb`、`screenplay-sb`、および`localStorage`によるフォールバック）に厳密に保存されます。静的なSSG参照ルートは、ブラウザストレージにアクセスしません。ロスレスの`.storyboard.json`プロジェクトパックと`.storyboard-patch.json`レビューフローでは、明示的なユーザーが開始するファイルピッカー/ダウンロードのみを使用します。
- **Nodeローカルファイルシステムプレーン（`@storyboard-os/sidecar`および`@storyboard-os/mcp`）：** 厳密に`--workspace`に制限され、`WorkspaceSandbox`（`fs.realpath`によるパストラバーサル、シンボリックリンク、`.git/`、`.env*`、`node_modules/`、および`>10 MiB`ペイロードのブロック）を使用します。デフォルトでは読み取り専用（`--allow-write`および`--allow-overwrite`は明示的なオプトイン）。`@storyboard-os/mcp`はstdioのみで実行され（`openWorldHint: false`）、コード内に**パッケージを変更するツールは一切含みません**（Feature Pass C3）。
- **アクセスされないデータ：** 認証情報、支払い情報、アカウント、クラウド同期、分析、およびテレメトリは一切使用しません。

完全な保証ケース、プロベナンス検証、および脆弱性レポートについては、[`SECURITY.md`](SECURITY.md) を参照してください。

---

## ステータス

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

| フェーズ | 説明 | ステータス |
|---|---|---|
| 0A–0M | RPG 作成機能のプロトタイプ + モノリポジトリ抽出 (コア、ドメイン、キャンバス、ルーティング) | ✅ |
| 1A–1F | ブランチ/状態の可視化、準備モデル、クエストの引き継ぎ、テンプレートギャラリー、ビューポートコントロール | ✅ |
| 2A–2F | RPG の永続的なプロジェクト作成、インラインのビート編集、進行状況の保存、ライブプロジェクトの引き継ぎ | ✅ |
| M-0A–0D | マーケティング機能 — キャンペーンドメイン、リリース準備、クリティカルパス、承認ゲート、概要のエクスポート | ✅ |
| C-0A–0D | 映画制作機能 — ショット/カメラ/VFX/オーディオドメイン、制作シグナル、制作概要のエクスポート | ✅ |
| H-1A | コアの強化 — ジェネリックな接続タイプ、ドメインは独自の語彙を持つ | ✅ |
| v1.2.0 | 健全性の強化 — バリデーターの例外スローなし、ストアの回復力、デザイン・トークン、ARIA リストボックス、Astro + 監査ゲート | ✅ |
| v1.3.0–1.3.3 | 9つのゴールドテンプレート、映画のようなSequencePlaylist、ネスト/折りたたみ、JSONスキーマ、OpenSSF Passing、`fast-check`ファズスイート、pnpm 11、厳密な`connect-src 'none'` CSP、`shipcheck`ゲート | ✅ |
| v1.4.0 | マルチ垂直方向の永続性と移植性 — `@storyboard-os/storage` IndexedDB ストア + `.storyboard.json` プロジェクトパック + マーケティングおよび映画制作の `/projects` | ✅ |
| v1.5.0 | プライベート `@storyboard-os/app-shell` のパリティ、対称ルーティングパーサー、Post-C4 コンパイルアダプター (Godot `.tres`、マーケティング CSV/JSON、Unreal Sequencer JSON)、OpenSSF シルバー | ✅ |
| v1.6.0 | ティア0グラフCRUDと50ステップの元に戻す/やり直す（`TopologyToolbar`）、マーケティングForward-DAG + Tarjan SCC、元に戻せる映画のようなリール、**脚本の4番目の分野**（リーディング+Fountain 1.1とFinal Draft `.fdx`）、**@storyboard-os/sidecar** CLI、**@storyboard-os/mcp** v2 stdioサーバー+公式MCPレジストリ`server.json`、およびブラウザ**PatchReviewDrawer**+プログレッシブFSAブリッジ | ✅ |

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
- [`docs/operator-playbook.md`](docs/operator-playbook.md) — リリースと MCP レジストリの実行手順、新しい機能のチェックリスト、IndexedDB ストアの回復、CLI/MCP コマンド
- [`docs/product-brief.md`](docs/product-brief.md) — Storyboard OS とは何か、対象ユーザー、ドリフト警告、受け入れゲート
- [`docs/rpg-storyboard.md`](docs/rpg-storyboard.md) — RPG ゲーム作成の契約、準備モデル、引き継ぎエクスポート
- [`docs/marketing-storyboard.md`](docs/marketing-storyboard.md) — マーケティングキャンペーンの実装契約、リリース準備、クリティカルパス
- [`docs/cinematic-storyboard.md`](docs/cinematic-storyboard.md) — 映画制作のストーリーボード、制作シグナル、カメラの言語
- [`docs/v1.6-execution-plan.md`](docs/v1.6-execution-plan.md) — 永続的な `v1.6.0` 11-PR アーキテクチャのブループリントとトラッカー
- [`SECURITY.md`](SECURITY.md) — 2 つのプレーンの信頼モデル、保証ケース、プロベナンスと SBOM 検証
- [`CHANGELOG.md`](CHANGELOG.md) — リリース履歴
- [ランディングページ](https://mcp-tool-shop-org.github.io/storyboard-os/) · [ハンドブック](https://mcp-tool-shop-org.github.io/storyboard-os/handbook/)

---

<p align="center">Built by <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a></p>

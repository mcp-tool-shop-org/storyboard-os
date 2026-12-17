// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import type { SiteConfig } from '@mcptoolshop/site-theme';
// Pull version from root package.json so the hero badge auto-updates on bump.
// Vite resolves JSON imports at build time (resolveJsonModule: true in tsconfig).
import rootPkg from '../../package.json' with { type: 'json' };

export const config: SiteConfig = {
  title: 'Storyboard OS',
  description: 'Visual story-structure authoring platform across four verticals (RPG, marketing, cinematic, screenplay) with an air-gapped CLI sidecar and MCP v2 server.',
  // Empty: BaseLayout only accepts a string tile; global.css paints the board-icon.
  logoBadge: '',
  brandName: 'Storyboard OS',
  repoUrl: 'https://github.com/mcp-tool-shop-org/storyboard-os',
  packageUrl: 'https://www.npmjs.com/package/@storyboard-os/mcp',
  npmUrl: 'https://www.npmjs.com/package/@storyboard-os/mcp',
  footerText: 'MIT Licensed — built by <a href="https://mcp-tool-shop.github.io/" style="color:var(--color-muted);text-decoration:underline">MCP Tool Shop</a>',

  hero: {
    badge: `Open source · v${rootPkg.version}`,
    headline: 'Story structure that ships.',
    headlineAccent: 'Four verticals.',
    description: 'A visual authoring platform where every frame is an implementation spec. Four verticals — RPG quest authoring, marketing campaign implementation, cinematic production storyboarding, and screenplay structure — share one canvas, 50-step Undo/Redo, zero cross-domain imports, and an air-gapped CLI sidecar & MCP v2 server.',
    primaryCta: { href: '#platform', label: 'See the platform' },
    secondaryCta: { href: 'handbook/', label: 'Read the Handbook' },
    // AUTOGEN-NOTE: Snapshot values (1624 tests, 107 pages, 4 apps) below are
    // manually updated. To verify, run:
    //   pnpm test            # total tests
    //   pnpm build           # builds all 4 apps + counts pages
    //   ls apps/ | wc -l     # app count
    //   ls packages/ | wc -l # workspace package count (10 published + 1 private)
    // See docs/snapshot-checklist.md for every doc location that holds these snapshots.
    previews: [
      { label: 'Install', code: 'git clone https://github.com/mcp-tool-shop-org/storyboard-os\npnpm install && pnpm dev' },
      { label: 'Verify', code: 'pnpm verify  # 1624 tests · 107 pages · 4 apps' },
      { label: 'Packages', code: '@storyboard-os/core · routing · storage · canvas\n@storyboard-os/rpg-domain · marketing-domain\n@storyboard-os/cinematic-domain · screenplay-domain\n@storyboard-os/sidecar · mcp' },
    ],
  },

  sections: [
    {
      kind: 'features',
      id: 'platform',
      title: 'A platform, not a tool',
      subtitle: 'Ten focused npm packages across two zero-egress planes. Each owns one concern. Nothing leaks across the boundary.',
      features: [
        {
          title: '@storyboard-os/core',
          desc: 'Generic storyboard primitives with no domain vocabulary — immutable Tier-0 graph CRUD, Tarjan SCC, cycle-safe Kahn ordering, Feature Pass C3 Contrastive Patch Proposals, and structural validation.',
        },
        {
          title: '@storyboard-os/storage',
          desc: 'Zero-dependency IndexedDB project store with single-flight latest-state coalescing async write queue, localStorage fallback/migration, corrupt-record quarantine, and lossless .storyboard.json Project Packs guarded against handoffs and raw patch proposals.',
        },
        {
          title: '@storyboard-os/rpg-domain',
          desc: 'The RPG authoring contract: 7 frame types, 13 spec fields, 3 Gold templates, canvas signals, readiness model, topological handoff, and Post-C4 Godot 4 .tres & WorldForgePack v1.1.0 spatial compilers.',
        },
        {
          title: '@storyboard-os/marketing-domain',
          desc: 'The campaign-implementation contract: 9 frame types, Pre-Launch Forward Projection + Tarjan SCC cycle detection, approval gates, measurement loops, and Post-C4 OWASP-safe CSV/JSON task compilers.',
        },
        {
          title: '@storyboard-os/cinematic-domain',
          desc: 'The cinematic production contract: 9 shot types, structured camera language, VFX/audio/continuity signals, undoable custom reels, formatVersion 3 Production Brief, and Post-C4 Unreal Sequencer & OpenTimelineIO (.otio) JSON compilers.',
        },
        {
          title: '@storyboard-os/screenplay-domain',
          desc: 'The screenplay authoring contract: 8 frame types, 7 dramatic connection types, Table-Read Readiness signals, dialogue blocks with dual dialogue, 3 Gold templates, and Post-C4 Fountain 1.1 & Final Draft v5 (.fdx) compilers.',
        },
        {
          title: '@storyboard-os/canvas & @storyboard-os/routing',
          desc: 'Domain-agnostic Konva renderer (ViewportHandle, findSpawnPosition, C2 glance badges, ARIA listbox) plus zero-dep symmetric URL routing across all four verticals.',
        },
        {
          title: '@storyboard-os/sidecar & @storyboard-os/mcp',
          desc: 'Air-gapped Node CLI (0 external deps, WorkspaceSandbox, 10 commands × 4 verticals incl. Tool Compass gateway scaffolding) and Steering Governor MCP v2 server (10 C3-safe tools incl. storyboard_inspect_subgraph, 4 guided prompts, 6-stage Kahn DAG auto-layout, zero pack-mutation tool).',
        },
        // AUTOGEN-NOTE: "1624 tests" below is a manually updated snapshot.
        // Verify with: pnpm test  (see docs/snapshot-checklist.md)
        {
          title: '1624 tests, four verticals, zero cross-domain imports',
          desc: 'All four verticals ship local-first IndexedDB authoring, TopologyToolbar + 50-step Undo/Redo, browser PatchReviewDrawer, lossless Project Packs, and schema-gated Post-C4 compile adapters across 20 Atlas-enforced boundaries.',
        },
      ],
    },
    {
      kind: 'features',
      id: 'features',
      title: 'Four verticals, one platform',
      subtitle: 'rpg-storyboard for quest authoring. marketing-storyboard for campaign implementation. cinematic-storyboard for production storyboarding. screenplay-storyboard for script structure. All four run locally with isolated IndexedDB stores, TopologyToolbar + 50-step Undo/Redo, and strict connect-src none CSP.',
      features: [
        {
          title: 'Full graph topology CRUD & 50-step Undo/Redo',
          desc: 'Add, duplicate, and cascade-delete frames and connections directly on every vertical board with shared TopologyToolbar, 750ms drag coalescing, and Ctrl+Z / Ctrl+Shift+Z history.',
        },
        {
          title: 'Twelve gold templates across four verticals',
          desc: 'RPG (quest_flow, quest_branch, cutscene_beat), Marketing (product_launch, campaign_funnel, content_to_conversion), Cinematic (trailer_flow, cutscene_sequence, explainer_video), and Screenplay (three_act_feature, tv_pilot_cold_open, short_film_character_study).',
        },
        {
          title: 'Screenplay Table-Read signals & Fountain / FDX export',
          desc: 'Spot unearned setups, 0-eighths scenes, wallpaper characters, and >20-line speeches live in the Table-Read drawer, then compile formatVersion 1 handoffs into Fountain 1.1 (.fountain) or Final Draft v5 (.fdx).',
        },
        {
          title: 'Steering Governor CLI Sidecar & MCP v2 server',
          desc: 'Slice bounded 1–3-hop causal subgraphs (storyboard_inspect_subgraph), run 4 guided prompts, auto-layout unpositioned frames via 6-stage Kahn DAG + AABB sweeps, and pair with @mcptoolshop/sensor-dramaturg — confined to --workspace and read-only by default.',
        },
        {
          title: 'Feature Pass C3 Contrastive PatchReviewDrawer',
          desc: 'Watch a local folder zero-egress via Chromium Link Folder (single-flight 1500 ms, connect-src none preserved) or load .storyboard-patch.json manually, inspect persona/stance badges across 2–4 variants side-by-side, and commit in one Ctrl+Z-reversible step.',
        },
        {
          title: 'Schema-gated Post-C4 compile adapters',
          desc: 'Compile validated handoff JSON into Godot 4 .tres, WorldForgePack v1.1.0 spatial packs, OWASP-safe Marketing CSV/JSON, Unreal Sequencer & OpenTimelineIO (.otio) JSON, Fountain 1.1, and Final Draft .fdx while keeping .storyboard.json Project Packs lossless.',
        },
        {
          title: 'Launch readiness & Forward-DAG cycle detection (marketing)',
          desc: 'Pre-Launch Forward Projection and Tarjan SCC detect pre-launch dependency cycles (MARKETING_DEPENDENCY_CYCLE) while keeping closed post-launch measurement feedback loops valid.',
        },
        {
          title: 'Production signals & undoable custom reels (cinematic)',
          desc: 'Track continuity risk, VFX/audio burden, camera complexity, and duration rollups while renaming, duplicating, reordering, and deleting reel sequences with LAST_SEQUENCE_PROTECTED safety.',
        },
      ],
    },
    {
      kind: 'code-cards',
      id: 'usage',
      title: 'Quick start',
      cards: [
        {
          title: 'Clone and run',
          code: 'git clone https://github.com/mcp-tool-shop-org/storyboard-os\ncd storyboard-os\npnpm install\npnpm dev  # or dev:marketing | dev:cinematic | dev:screenplay',
        },
        {
          title: 'Use the CLI sidecar or MCP server',
          code: 'npx @storyboard-os/sidecar inspect ./pack.storyboard.json --json\nnpx @storyboard-os/sidecar compile ./script.storyboard.json --target fountain --out ./script.fountain --allow-write\nnpx @storyboard-os/mcp --workspace ./storyboards',
        },
        // AUTOGEN-NOTE: "1624 tests", "10 packages", "4 apps", "107 pages" below
        // are manually updated snapshots. Verify with:
        //   pnpm test; pnpm build; ls packages/ | wc -l; ls apps/ | wc -l
        // See docs/snapshot-checklist.md for every doc location that holds these.
        {
          title: 'Verify before ship',
          code: '# All 1624 tests + full build in one command\npnpm verify  # 10 packages · 4 apps · 107 pages',
        },
      ],
    },
  ],
};

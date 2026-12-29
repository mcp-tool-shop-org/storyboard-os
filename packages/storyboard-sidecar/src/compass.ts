// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / compass.ts ─────────────────────────────────────────
//
// Tool Compass (v2.6+) semantic MCP gateway & client snippet generator for
// Storyboard OS (`@storyboard-os/mcp`).
//
// Preserves Storyboard OS's two-plane zero-egress & Feature Pass C3 invariants:
//   - Zero network calls; pure in-memory config construction
//   - All `--out` file writes go exclusively through `WorkspaceSandbox`
//     (read-only by default; requires explicit `--allow-write`)
//   - `@storyboard-os/mcp` launches read-only by default unless
//     `mcpAllowWrite: true` (`--mcp-allow-write`) is explicitly opted in
//   - Exact schema parity with `tool-compass` v2.6.0 (`CompassConfig.from_dict`,
//     `embedding_provider`, `default_timeout`, `TOOL_COMPASS_CONFIG`, and
//     `tool-compass serve`)
//
// ─────────────────────────────────────────────────────────────────────────────

import { resolve } from 'node:path';
import { EXIT_CODES, StoryboardCliError } from './errors';
import type { SandboxWriteOptions, WorkspaceSandbox } from './sandbox';

export const COMPASS_MODES = ['creative-worlds', 'solo', 'full-creative'] as const;
export type CompassMode = (typeof COMPASS_MODES)[number];

export const COMPASS_EMBEDDERS = ['ollama', 'npu', 'openai-compatible', 'hash'] as const;
export type CompassEmbedder = (typeof COMPASS_EMBEDDERS)[number];

export const COMPASS_CLIENTS = ['claude', 'antigravity', 'cursor', 'vscode'] as const;
export type CompassClient = (typeof COMPASS_CLIENTS)[number];

export const COMPASS_RUNNERS = ['npx', 'uvx', 'python', 'docker'] as const;
export type CompassRunner = (typeof COMPASS_RUNNERS)[number];

export const CREATIVE_STUDIO_SERVER_IDS = [
  'storyboard',
  'dramaturg',
  'world',
  'voice',
  'humor',
  'jam',
  'intern',
] as const;
export type CreativeStudioServerId = (typeof CREATIVE_STUDIO_SERVER_IDS)[number];

/**
 * Curated domain keywords spanning all four Storyboard OS verticals (RPG,
 * Marketing, Cinematic, Screenplay), all 9 C3-safe MCP tools, and Post-C4
 * compilers (Godot .tres, World Forge, Marketing CSV/JSON, Unreal Sequencer,
 * Fountain 1.1, Final Draft .fdx).
 */
export const STORYBOARD_COMPASS_KEYWORDS: readonly string[] = [
  'storyboard',
  'narrative',
  'rpg',
  'quest',
  'marketing',
  'campaign',
  'cinematic',
  'shot-list',
  'reel',
  'screenplay',
  'script',
  'table-read',
  'fountain',
  'fdx',
  'final-draft',
  'godot',
  'tres',
  'unreal-sequencer',
  'world-forge',
  'handoff',
  'compile',
  'patch',
  'contrastive',
  'signals',
  'tarjan-scc',
  'critical-path',
  'validate',
  'diff',
  'templates',
];

export interface CompassStdioBackend {
  readonly type: 'stdio';
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly default_timeout: number;
  readonly description: string;
  readonly category: string;
  readonly keywords: readonly string[];
}

export interface CompassGatewayConfig {
  readonly embedding_provider: 'ollama' | 'openai-compatible' | 'hash';
  readonly ollama_url?: string;
  readonly embedding_base_url?: string;
  readonly embedding_model?: string;
  readonly embedding_query_prefix?: string;
  readonly embedding_document_prefix?: string;
  readonly default_top_k: number;
  readonly min_confidence: number;
  readonly hybrid_search: boolean;
  readonly progressive_disclosure: boolean;
  readonly compass_inline_schemas_top_n: number;
  readonly auto_sync: boolean;
  readonly backends: Readonly<Record<string, CompassStdioBackend>>;
}

export interface BuildStoryboardCompassConfigOptions {
  /** `creative-worlds` (storyboard + world + voice + humor + intern), `solo` (storyboard only), or `full-creative` (+ jam). Default: `creative-worlds`. */
  readonly mode?: CompassMode;
  /** Optional explicit server subset (`storyboard`, `world`, `voice`, `humor`, `jam`, `intern`). Overrides `mode` when provided. */
  readonly servers?: readonly string[];
  /** Embedding backend (`ollama`, `npu` on `127.0.0.1:11491`, `openai-compatible`, or `hash`). Default: `ollama`. */
  readonly embedder?: CompassEmbedder;
  /** Optional custom embedding endpoint URL. */
  readonly embedUrl?: string;
  /** Optional custom embedding model identifier. */
  readonly embedModel?: string;
  /** Top-N `compass()` matches that inline full JSON schemas automatically (`0..10`). Default: `2`. */
  readonly inlineSchemasTopN?: number;
  /** Workspace root passed to `@storyboard-os/mcp --workspace <dir>`. */
  readonly mcpWorkspace?: string;
  /** Append `--allow-write` to `@storyboard-os/mcp` args so agents can emit `.storyboard-patch.json` proposals & C4 handoffs. Default: `false` (read-only). */
  readonly mcpAllowWrite?: boolean;
  /** Append `--allow-overwrite` to `@storyboard-os/mcp` args so agents can overwrite existing files when `--allow-write` is enabled. Default: `false`. */
  readonly mcpAllowOverwrite?: boolean;
  /** Point `storyboard` backend at a local `storyboard-mcp/dist/cli.js` build instead of `npx @storyboard-os/mcp`. Default: `false`. */
  readonly local?: boolean;
  /** Explicit path to local `storyboard-mcp/dist/cli.js` when `local: true`. */
  readonly localServerPath?: string;
}

export interface BuildStoryboardCompassClientOptions {
  /** Target MCP client (`claude`, `antigravity`, `cursor`, or `vscode`). Default: `claude`. */
  readonly client?: CompassClient;
  /** Gateway launcher (`npx`, `uvx`, `python`, or `docker`). Default: `npx`. */
  readonly runner?: CompassRunner;
  /** Path to `compass_config.json` injected via `TOOL_COMPASS_CONFIG`. Default: `./compass_config.json`. */
  readonly configPath?: string;
  /** Server key registered in the client manifest. Default: `tool-compass`. */
  readonly serverName?: string;
}

export interface RunCompassCommandOptions extends BuildStoryboardCompassConfigOptions {
  readonly outPath?: string;
  readonly client?: CompassClient;
  readonly runner?: CompassRunner;
  readonly write: SandboxWriteOptions;
}

export interface CompassCommandResult {
  readonly mode: CompassMode;
  readonly servers: readonly CreativeStudioServerId[];
  readonly embedder: CompassEmbedder;
  readonly config: CompassGatewayConfig;
  readonly writtenPath?: string;
  readonly clientConfig?: Readonly<Record<string, unknown>>;
}

function invalidOptionError(message: string, hint: string): StoryboardCliError {
  return new StoryboardCliError({
    code: 'CLI_INVALID_OPTION',
    message,
    hint,
    exitCode: EXIT_CODES.USAGE_OR_POLICY,
  });
}

function buildBackendCatalog(opts: {
  local: boolean;
  localServerPath?: string;
  mcpWorkspace?: string;
  mcpAllowWrite: boolean;
  mcpAllowOverwrite: boolean;
}): Record<CreativeStudioServerId, CompassStdioBackend> {
  const sbTrailingArgs: string[] = [];
  if (opts.mcpWorkspace && opts.mcpWorkspace.trim().length > 0) {
    sbTrailingArgs.push('--workspace', opts.mcpWorkspace.trim());
  }
  if (opts.mcpAllowWrite) {
    sbTrailingArgs.push('--allow-write');
  }
  if (opts.mcpAllowOverwrite) {
    sbTrailingArgs.push('--allow-overwrite');
  }

  const sbCommand = opts.local ? 'node' : 'npx';
  const sbArgs = opts.local
    ? [opts.localServerPath ?? resolve('packages', 'storyboard-mcp', 'dist', 'cli.js'), ...sbTrailingArgs]
    : ['-y', '@storyboard-os/mcp', ...sbTrailingArgs];

  return {
    storyboard: {
      type: 'stdio',
      command: sbCommand,
      args: sbArgs,
      env: {},
      default_timeout: 30.0,
      category: 'creative',
      description:
        'Storyboard OS (10 C3-safe tools + 4 guided prompts across RPG, Marketing, Cinematic, and Screenplay verticals): inspect, bounded causal-cone subgraph inspection, validate, signals (readiness, Forward-DAG/Tarjan SCC, production, table-read), structural diff, 12 Gold templates, C4 Handoff export, Post-C4 compilation (Godot .tres, World Forge v1.1, CSV/JSON tasks, Unreal Sequencer, OpenTimelineIO .otio, Fountain 1.1, Final Draft .fdx), and contrastive 2..4-variant patch proposals with automatic DAG layout.',
      keywords: [...STORYBOARD_COMPASS_KEYWORDS],
    },
    dramaturg: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@mcptoolshop/sensor-dramaturg'],
      env: {},
      default_timeout: 45.0,
      category: 'creative',
      description:
        'Sensor Dramaturg (8 tools, 12 five-layer vertical personas): evidence-grounded subgraph critique, contrastive C3 variant pitching, inspector punch-ups, motif tracking, Taste Engine 4D canon drift checks, and Voice Soundboard ComedicVoiceDirective v2 table-reads over local Ollama.',
      keywords: ['dramaturg', 'story-doctor', 'critique', 'pitch', 'variants', 'punch-up', 'motif', 'canon', 'table-read', 'writers-room'],
    },
    world: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@world-forge/mcp'],
      env: {},
      default_timeout: 30.0,
      category: 'creative',
      description:
        'World Forge (7 pure in-memory tools): 2D/2.5D RPG world scaffolding, schema validation, inspection, Unreal pack migration/diffing, and deterministic AI RPG Engine, Godot 4, and UE5 export.',
      keywords: ['world', 'world-forge', 'worldbuilding', 'district', 'zone', 'godot', 'unreal', 'ai-rpg', 'map', 'spawn'],
    },
    voice: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@mcptoolshop/voice-soundboard-mcp'],
      env: {},
      default_timeout: 30.0,
      category: 'voice',
      description:
        'Voice Soundboard: low-latency neural TTS table-reads, character dialogue synthesis, expressive presets, and -18 LUFS loudness-normalized voice playback.',
      keywords: ['tts', 'voice', 'speech', 'speak', 'dialogue', 'soundboard', 'prosody', 'narrate'],
    },
    humor: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '@mcptoolshop/sensor-humor'],
      env: {},
      default_timeout: 30.0,
      category: 'creative',
      description:
        'Sensor Humor: character-first writers-room sidekick reactions, punch-up lines, mood direction, and utterance-adaptive voice prosody cues.',
      keywords: ['humor', 'comedy', 'joke', 'roast', 'sidekick', 'improv', 'banter', 'writers-room'],
    },
    jam: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', '-p', '@mcptoolshop/ai-jam-sessions', 'ai-jam-sessions-mcp'],
      env: {},
      default_timeout: 60.0,
      category: 'music',
      description:
        'AI Jam Sessions (56 tools): piano, guitar & vocal synthesis, 109 annotated MIDI songs, SVG piano rolls, CQT PNG spectrograms, and BS.1770-4 LUFS cue timing QA.',
      keywords: ['music', 'piano', 'guitar', 'midi', 'soundtrack', 'cue', 'spectrogram', 'lufs', 'singing'],
    },
    intern: {
      type: 'stdio',
      command: 'npx',
      args: ['-y', 'ollama-intern-mcp'],
      env: {},
      default_timeout: 60.0,
      category: 'ai',
      description:
        'Ollama Intern: 28 local-LLM delegation tools for bulk script breakdown, beat comparison, and drafting contrastive C3 patch variants.',
      keywords: ['ollama', 'intern', 'local-llm', 'summarize', 'batch', 'analyze', 'delegate', 'brief'],
    },
  };
}

/** Build a `tool-compass` v2.6+ gateway configuration object matching `CompassConfig.from_dict()`. */
export function buildStoryboardCompassConfig(
  options: BuildStoryboardCompassConfigOptions = {},
): CompassGatewayConfig {
  const mode = options.mode ?? 'creative-worlds';
  if (!(COMPASS_MODES as readonly string[]).includes(mode)) {
    throw invalidOptionError(
      `Unknown compass --mode "${String(mode)}".`,
      `Use one of: ${COMPASS_MODES.join(', ')}.`,
    );
  }

  const embedder = options.embedder ?? 'ollama';
  if (!(COMPASS_EMBEDDERS as readonly string[]).includes(embedder)) {
    throw invalidOptionError(
      `Unknown compass --embedder "${String(embedder)}".`,
      `Use one of: ${COMPASS_EMBEDDERS.join(', ')}.`,
    );
  }

  const inlineSchemasTopN = options.inlineSchemasTopN ?? 2;
  if (!Number.isInteger(inlineSchemasTopN) || inlineSchemasTopN < 0 || inlineSchemasTopN > 10) {
    throw invalidOptionError(
      `Invalid --inline-schemas "${String(inlineSchemasTopN)}".`,
      'Pass an integer between 0 and 10.',
    );
  }

  let selectedIds: CreativeStudioServerId[];
  if (options.servers !== undefined) {
    const cleaned = options.servers.map(s => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      throw invalidOptionError(
        '--servers must list at least one server ID.',
        `Available server IDs: ${CREATIVE_STUDIO_SERVER_IDS.join(', ')}.`,
      );
    }
    selectedIds = [];
    for (const raw of cleaned) {
      if (!(CREATIVE_STUDIO_SERVER_IDS as readonly string[]).includes(raw)) {
        throw invalidOptionError(
          `Unknown studio server "${raw}" in --servers.`,
          `Available server IDs: ${CREATIVE_STUDIO_SERVER_IDS.join(', ')}.`,
        );
      }
      const typed = raw as CreativeStudioServerId;
      if (!selectedIds.includes(typed)) selectedIds.push(typed);
    }
  } else if (mode === 'solo') {
    selectedIds = ['storyboard'];
  } else if (mode === 'creative-worlds') {
    selectedIds = ['storyboard', 'dramaturg', 'world', 'voice', 'humor', 'intern'];
  } else {
    selectedIds = [...CREATIVE_STUDIO_SERVER_IDS];
  }

  const catalog = buildBackendCatalog({
    local: Boolean(options.local),
    localServerPath: options.localServerPath,
    mcpWorkspace: options.mcpWorkspace,
    mcpAllowWrite: Boolean(options.mcpAllowWrite),
    mcpAllowOverwrite: Boolean(options.mcpAllowOverwrite),
  });

  const backends: Record<string, CompassStdioBackend> = {};
  for (const id of selectedIds) {
    backends[id] = catalog[id];
  }

  const base = {
    default_top_k: 6,
    min_confidence: 0.25,
    hybrid_search: true,
    progressive_disclosure: true,
    compass_inline_schemas_top_n: inlineSchemasTopN,
    auto_sync: true,
    backends,
  };

  if (embedder === 'ollama') {
    return {
      embedding_provider: 'ollama',
      ollama_url: options.embedUrl ?? 'http://localhost:11434',
      embedding_model: options.embedModel ?? 'nomic-embed-text',
      ...base,
    };
  }

  if (embedder === 'npu') {
    return {
      embedding_provider: 'ollama',
      ollama_url: options.embedUrl ?? 'http://127.0.0.1:11491',
      embedding_model: options.embedModel ?? 'bge-base-en-v1.5',
      embedding_query_prefix: '',
      embedding_document_prefix: '',
      ...base,
    };
  }

  if (embedder === 'openai-compatible') {
    return {
      embedding_provider: 'openai-compatible',
      embedding_base_url: options.embedUrl ?? 'http://127.0.0.1:1234',
      embedding_model: options.embedModel ?? 'text-embedding-3-small',
      ...base,
    };
  }

  return {
    embedding_provider: 'hash',
    ...base,
  };
}

/** Build an MCP client snippet (`mcpServers` or VS Code `mcp.servers`) pointing at `tool-compass serve`. */
export function buildStoryboardCompassClientConfig(
  options: BuildStoryboardCompassClientOptions = {},
): Record<string, unknown> {
  const client = options.client ?? 'claude';
  if (!(COMPASS_CLIENTS as readonly string[]).includes(client)) {
    throw invalidOptionError(
      `Unknown --client "${String(client)}".`,
      `Use one of: ${COMPASS_CLIENTS.join(', ')}.`,
    );
  }

  const runner = options.runner ?? 'npx';
  if (!(COMPASS_RUNNERS as readonly string[]).includes(runner)) {
    throw invalidOptionError(
      `Unknown --runner "${String(runner)}".`,
      `Use one of: ${COMPASS_RUNNERS.join(', ')}.`,
    );
  }

  const configPath = options.configPath ?? './compass_config.json';
  const serverName = options.serverName ?? 'tool-compass';

  let serverEntry: Record<string, unknown>;
  if (runner === 'npx') {
    serverEntry = {
      command: 'npx',
      args: ['-y', '@mcptoolshop/tool-compass', 'serve'],
      env: { TOOL_COMPASS_CONFIG: configPath },
    };
  } else if (runner === 'uvx') {
    serverEntry = {
      command: 'uvx',
      args: ['tool-compass', 'serve'],
      env: { TOOL_COMPASS_CONFIG: configPath },
    };
  } else if (runner === 'python') {
    serverEntry = {
      command: 'tool-compass',
      args: ['serve'],
      env: { TOOL_COMPASS_CONFIG: configPath },
    };
  } else {
    serverEntry = {
      command: 'docker',
      args: [
        'run',
        '--rm',
        '-i',
        '-v',
        `${configPath}:/app/compass_config.json:ro`,
        '-e',
        'TOOL_COMPASS_CONFIG=/app/compass_config.json',
        'ghcr.io/mcp-tool-shop-org/tool-compass:gateway',
      ],
    };
  }

  const serversBlock = { [serverName]: serverEntry };
  if (client === 'vscode') {
    return { mcp: { servers: serversBlock } };
  }
  return { mcpServers: serversBlock };
}

/**
 * Execute `storyboard-os compass`: construct the `tool-compass` v2.6+ gateway
 * config (and optional MCP client snippet) and optionally write it inside
 * `WorkspaceSandbox` (enforcing `--allow-write` and `--allow-overwrite`).
 */
export function runCompass(
  sandbox: WorkspaceSandbox,
  options: RunCompassCommandOptions,
): CompassCommandResult {
  const mode = options.mode ?? 'creative-worlds';
  const embedder = options.embedder ?? 'ollama';
  const config = buildStoryboardCompassConfig({
    ...options,
    mcpWorkspace: options.mcpWorkspace ?? sandbox.rootReal,
  });

  let writtenPath: string | undefined;
  if (options.outPath !== undefined) {
    writtenPath = sandbox.writeTextFile(
      options.outPath,
      `${JSON.stringify(config, null, 2)}\n`,
      options.write,
    );
  }

  const clientConfig = options.client
    ? buildStoryboardCompassClientConfig({
        client: options.client,
        runner: options.runner,
        configPath: writtenPath ?? './compass_config.json',
      })
    : undefined;

  return {
    mode,
    servers: Object.keys(config.backends) as CreativeStudioServerId[],
    embedder,
    config,
    ...(writtenPath ? { writtenPath } : {}),
    ...(clientConfig ? { clientConfig } : {}),
  };
}

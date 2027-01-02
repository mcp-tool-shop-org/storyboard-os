// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/mcp — server.ts ──────────────────────────────────────────
//
// Air-gapped stdio-only MCP v2 server (`io.github.mcp-tool-shop-org/storyboard-os`).
//
// Invariants enforced in code:
//   - Zero network egress (no HTTP/TCP listeners, `openWorldHint: false` on all 10 tools)
//   - WorkspaceSandbox realpath confinement inside `workspaceDir`
//   - Feature Pass C3: ZERO pack-mutation tool exists in the MCP tool registry;
//     agents propose contrastive 2..4-variant `.storyboard-patch.json` files
//     for explicit human review and commit onto the browser Undo stack
//   - Read-only by default unless launched with `allowWrite: true` (`--allow-write`)
//   - All 10 tools declare `inputSchema`, `outputSchema` (`structuredContent`), and
//     non-contradictory 4-hint `ToolAnnotations`, plus 4 guided Steering Governor prompts
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  ResourceTemplate,
} from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type {
  HydratablePatchOperation,
  SubgraphHopRadius,
  SubgraphTraversalMode,
} from '@storyboard-os/core';
import {
  SCHEMA_ARTIFACT_NAMES,
  WorkspaceSandbox,
  listAllTemplates,
  readCanonicalSchemaText,
  redactSecrets,
  runCompile,
  runDiff,
  runHandoff,
  runInit,
  runInspect,
  runInspectSubgraph,
  runPatchPropose,
  runSignals,
  runValidate,
  toCliError,
  type CompileTarget,
  type PatchVariantInput,
  type SidecarDomain,
} from '@storyboard-os/sidecar';
import { VERSION } from './version';
import {
  CompileTargetEnum,
  DomainEnum,
  PatchVariantInputSchema,
  TOOL_OUTPUT_SCHEMAS,
} from './output-schemas';

export const MCP_SERVER_NAME = 'io.github.mcp-tool-shop-org/storyboard-os';

export const MCP_TOOL_NAMES = [
  'storyboard_inspect',
  'storyboard_inspect_subgraph',
  'storyboard_validate',
  'storyboard_signals',
  'storyboard_diff',
  'storyboard_handoff',
  'storyboard_compile',
  'storyboard_list_templates',
  'storyboard_init_pack',
  'storyboard_propose_patch',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const MCP_PROMPT_NAMES = [
  'storyboard_audit_readiness',
  'storyboard_unblock_gates',
  'storyboard_branch_contrast',
  'storyboard_table_read_prep',
] as const;

export type McpPromptName = (typeof MCP_PROMPT_NAMES)[number];

export interface StoryboardMcpServerOptions {
  /** Root directory confining all file reads and optional writes. */
  readonly workspaceDir: string;
  /** Permit tools to write files inside `workspaceDir` (default: false — read-only). */
  readonly allowWrite?: boolean;
  /** Permit overwriting existing files when `allowWrite` is true (default: false). */
  readonly allowOverwrite?: boolean;
}

function toolSuccess<T extends Record<string, unknown>>(payload: T) {
  const structuredContent = { ok: true as const, ...payload };
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

function redactUnknown(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (typeof value === 'string') return redactSecrets(value);
  if (Array.isArray(value)) {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    return value.map(item => redactUnknown(item, seen));
  }
  if (value !== null && typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = redactUnknown(val, seen);
    }
    return out;
  }
  return value;
}

function toolFailure(err: unknown) {
  const cliErr = toCliError(err);
  const rawError = cliErr.toJSON(false);
  const sanitizedError = {
    ...rawError,
    message: redactSecrets(rawError.message),
    hint: redactSecrets(rawError.hint),
    ...(rawError.details !== undefined ? { details: redactUnknown(rawError.details) } : {}),
  };
  const structuredContent = {
    ok: false,
    error: sanitizedError,
  };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

/**
 * Create a configured Storyboard OS MCP v2 server instance bound to a
 * realpath-confined `WorkspaceSandbox`.
 */
export function createStoryboardMcpServer(options: StoryboardMcpServerOptions): McpServer {
  const sandbox = new WorkspaceSandbox(options.workspaceDir);
  const allowWrite = Boolean(options.allowWrite);
  const allowOverwrite = Boolean(options.allowOverwrite);

  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      version: VERSION,
    },
    {
      instructions:
        'Air-gapped Storyboard OS MCP server (10 C3-safe tools + 4 guided prompts). All file operations stay confined inside the configured workspace. On large boards (25+ frames), call storyboard_inspect_subgraph first to inspect a bounded causal cone before pitching edits. To suggest edits, ALWAYS use storyboard_propose_patch with 2 to 4 genuinely distinct contrastive variants (add_frame operations may omit position and size — the deterministic DAG layout governor hydrates collision-free coordinates automatically); never mutate .storyboard.json packs directly (Feature Pass C3).',
    },
  );

  // ── 1. storyboard_inspect ──────────────────────────────────────────────────
  server.registerTool(
    'storyboard_inspect',
    {
      title: 'Inspect Storyboard Project Pack',
      description: 'Inspect metadata, frame/connection counts, BoardDensity, and canonicalBoardDigest of a .storyboard.json Project Pack.',
      inputSchema: z.object({
        packPath: z.string().min(1).describe('Path to a .storyboard.json Project Pack inside the workspace.'),
        sequenceId: z.string().min(1).optional().describe('Optional sequence ID for Cinematic multi-sequence packs.'),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_inspect,
      annotations: {
        title: 'Inspect Storyboard Project Pack',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPath, sequenceId }) => {
      try {
        const res = runInspect(sandbox, packPath, sequenceId);
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 2. storyboard_inspect_subgraph (Steering Governor v1.8.0) ──────────────
  server.registerTool(
    'storyboard_inspect_subgraph',
    {
      title: 'Inspect Bounded Storyboard Subgraph (Causal Cone)',
      description:
        'Slice a bounded 1..3-hop causal cone (plus immediate branch siblings, upstream entry conditions, and downstream state consumers) around 1..20 focusFrameIds without flooding context. Emits full-board canonicalBoardDigest and pack updatedAt ready for storyboard_propose_patch.',
      inputSchema: z.object({
        packPath: z.string().min(1).describe('Path to a .storyboard.json Project Pack inside the workspace.'),
        focusFrameIds: z.array(z.string().min(1)).min(1).max(20).describe('1 to 20 focus frame IDs anchoring the subgraph cone.'),
        hopRadius: z.number().int().min(1).max(3).optional().describe('Hop radius (1..3, default: 1).'),
        upstreamHops: z.number().int().min(0).max(3).optional().describe('Override upstream reverse-BFS hop radius (0..3).'),
        downstreamHops: z.number().int().min(0).max(3).optional().describe('Override downstream forward-BFS hop radius (0..3).'),
        traversalMode: z.enum(['causal_cone', 'undirected']).optional().describe('Default: causal_cone.'),
        includeBranchSiblings: z.boolean().optional().describe('Include 1-hop sibling branches of direct parent choice nodes (default: true).'),
        statusFilter: z.array(z.string().min(1)).optional().describe('Optional status allowlist for non-focus frames (post-traversal, never path-severing).'),
        maxFrames: z.number().int().min(1).max(100).optional().describe('Maximum frames returned (default: 40, max: 100).'),
        sequenceId: z.string().min(1).optional().describe('Optional sequence ID for Cinematic multi-sequence packs.'),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_inspect_subgraph,
      annotations: {
        title: 'Inspect Bounded Storyboard Subgraph (Causal Cone)',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({
      packPath,
      focusFrameIds,
      hopRadius,
      upstreamHops,
      downstreamHops,
      traversalMode,
      includeBranchSiblings,
      statusFilter,
      maxFrames,
      sequenceId,
    }) => {
      try {
        const res = runInspectSubgraph(sandbox, packPath, {
          focusFrameIds,
          hopRadius: hopRadius as SubgraphHopRadius | undefined,
          upstreamHops: upstreamHops as 0 | SubgraphHopRadius | undefined,
          downstreamHops: downstreamHops as 0 | SubgraphHopRadius | undefined,
          traversalMode: traversalMode as SubgraphTraversalMode | undefined,
          includeBranchSiblings,
          statusFilter,
          maxFrames,
          sequenceId,
        });
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 3. storyboard_validate ─────────────────────────────────────────────────
  server.registerTool(
    'storyboard_validate',
    {
      title: 'Validate Storyboard Project Pack',
      description: 'Run domain-specific structural and contract validation across RPG, Marketing, Cinematic, or Screenplay packs.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        sequenceId: z.string().min(1).optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_validate,
      annotations: {
        title: 'Validate Storyboard Project Pack',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPath, sequenceId }) => {
      try {
        const res = runValidate(sandbox, packPath, sequenceId);
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 4. storyboard_signals ──────────────────────────────────────────────────
  server.registerTool(
    'storyboard_signals',
    {
      title: 'Compute Domain Readiness & Risk Signals',
      description: 'Compute RPG readiness, Marketing launch/approval/measurement/SCC signals, Cinematic production signals, or Screenplay table-read signals.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        sequenceId: z.string().min(1).optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_signals,
      annotations: {
        title: 'Compute Domain Readiness & Risk Signals',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPath, sequenceId }) => {
      try {
        const res = runSignals(sandbox, packPath, sequenceId);
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 5. storyboard_diff ─────────────────────────────────────────────────────
  server.registerTool(
    'storyboard_diff',
    {
      title: 'Diff Two Storyboard Project Packs',
      description: 'Compare added, removed, and modified frames, connections, and canonical digests between two packs.',
      inputSchema: z.object({
        packPathA: z.string().min(1),
        packPathB: z.string().min(1),
        sequenceId: z.string().min(1).optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_diff,
      annotations: {
        title: 'Diff Two Storyboard Project Packs',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPathA, packPathB, sequenceId }) => {
      try {
        const res = runDiff(sandbox, packPathA, packPathB, sequenceId);
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 6. storyboard_handoff ──────────────────────────────────────────────────
  server.registerTool(
    'storyboard_handoff',
    {
      title: 'Export C4 Handoff JSON or Markdown Brief',
      description: 'Generate a deterministic C4 Handoff JSON (formatVersion 1 or 3) or Markdown brief from a Project Pack. Writing to outPath requires --allow-write.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        format: z.enum(['json', 'markdown']).default('json'),
        sequenceId: z.string().min(1).optional(),
        outPath: z.string().min(1).optional(),
        overwrite: z.boolean().optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_handoff,
      annotations: {
        title: 'Export C4 Handoff JSON or Markdown Brief',
        readOnlyHint: !allowWrite,
        destructiveHint: allowWrite && allowOverwrite,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPath, format, sequenceId, outPath, overwrite }) => {
      try {
        const res = runHandoff(sandbox, packPath, {
          format,
          sequenceId,
          outPath,
          write: { allowWrite, allowOverwrite: Boolean(overwrite && allowOverwrite) },
        });
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 7. storyboard_compile ──────────────────────────────────────────────────
  server.registerTool(
    'storyboard_compile',
    {
      title: 'Post-C4 Engine & Script Compiler',
      description: 'Compile a schema-valid C4 Handoff JSON (never a Project Pack or Patch Proposal) into Godot .tres, World Forge v1.1, Marketing tasks/CSV, Unreal Sequencer, OpenTimelineIO (.otio), Fountain (.fountain), or Final Draft (.fdx).',
      inputSchema: z.object({
        handoffPath: z.string().min(1),
        domain: DomainEnum,
        target: CompileTargetEnum,
        strict: z.boolean().optional(),
        outPath: z.string().min(1).optional(),
        overwrite: z.boolean().optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_compile,
      annotations: {
        title: 'Post-C4 Engine & Script Compiler',
        readOnlyHint: !allowWrite,
        destructiveHint: allowWrite && allowOverwrite,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ handoffPath, domain, target, strict, outPath, overwrite }) => {
      try {
        const res = runCompile(sandbox, handoffPath, {
          domain: domain as SidecarDomain,
          target: target as CompileTarget,
          strict,
          outPath,
          write: { allowWrite, allowOverwrite: Boolean(overwrite && allowOverwrite) },
        });
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 8. storyboard_list_templates ───────────────────────────────────────────
  server.registerTool(
    'storyboard_list_templates',
    {
      title: 'List Gold Templates',
      description: 'List all 12 Gold templates across RPG, Marketing, Cinematic, and Screenplay verticals.',
      inputSchema: z.object({
        domain: DomainEnum.optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_list_templates,
      annotations: {
        title: 'List Gold Templates',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ domain }) => {
      try {
        const all = listAllTemplates();
        return toolSuccess(domain ? { domain, templates: all[domain] } : { templates: all });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 9. storyboard_init_pack ────────────────────────────────────────────────
  server.registerTool(
    'storyboard_init_pack',
    {
      title: 'Initialize New Project Pack from Gold Template',
      description: 'Create a brand-new .storyboard.json Project Pack from a Gold template inside the workspace. Requires server launch with --allow-write.',
      inputSchema: z.object({
        domain: DomainEnum,
        templateId: z.string().min(1),
        title: z.string().min(1),
        description: z.string().optional(),
        outPath: z.string().min(1),
        overwrite: z.boolean().optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_init_pack,
      annotations: {
        title: 'Initialize New Project Pack from Gold Template',
        readOnlyHint: false,
        destructiveHint: allowWrite && allowOverwrite,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ domain, templateId, title, description, outPath, overwrite }) => {
      try {
        const res = runInit(sandbox, {
          domain: domain as SidecarDomain,
          templateId,
          title,
          description,
          outPath,
          write: { allowWrite, allowOverwrite: Boolean(overwrite && allowOverwrite) },
        });
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 10. storyboard_propose_patch (Feature Pass C3 — ZERO direct mutation!) ─
  server.registerTool(
    'storyboard_propose_patch',
    {
      title: 'Propose Contrastive Storyboard Patch (Feature Pass C3)',
      description:
        'Dry-run simulate, auto-layout unpositioned add_frame nodes via deterministic Kahn DAG + AABB collision sweep, and generate a Feature Pass C3 .storyboard-patch.json Contrastive Patch Proposal (2..4 variants with optional personaId & stanceLabel) for human review. Never mutates the source Project Pack.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        variants: z.array(PatchVariantInputSchema).min(2).max(4),
        proposalId: z.string().min(1).max(80).optional(),
        authorNote: z.string().optional(),
        sequenceId: z.string().min(1).optional(),
        outPath: z.string().min(1).optional(),
        overwrite: z.boolean().optional(),
      }),
      outputSchema: TOOL_OUTPUT_SCHEMAS.storyboard_propose_patch,
      annotations: {
        title: 'Propose Contrastive Storyboard Patch (Feature Pass C3)',
        readOnlyHint: !allowWrite,
        destructiveHint: allowWrite && allowOverwrite,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPath, variants, proposalId, authorNote, sequenceId, outPath, overwrite }) => {
      try {
        const normalizedVariants: PatchVariantInput[] = variants.map(v => ({
          variantId: v.variantId,
          label: v.label,
          rationale: v.rationale,
          tradeOffs: v.tradeOffs,
          ...(v.personaId !== undefined ? { personaId: v.personaId } : {}),
          ...(v.stanceLabel !== undefined ? { stanceLabel: v.stanceLabel } : {}),
          operations: v.operations as unknown as readonly HydratablePatchOperation[],
        }));
        const res = runPatchPropose(sandbox, packPath, {
          variants: normalizedVariants,
          proposalId,
          authorNote,
          sequenceId,
          outPath,
          write: { allowWrite, allowOverwrite: Boolean(overwrite && allowOverwrite) },
        });
        return toolSuccess({ ...res });
      } catch (err) {
        return toolFailure(err);
      }
    },
  );

  // ── 4 Guided Steering Governor Prompts ─────────────────────────────────────

  server.registerPrompt(
    'storyboard_audit_readiness',
    {
      title: 'Audit Storyboard Readiness & Critical Path',
      description: 'Guided 3-step readiness, validation, and risk-signal audit for any Storyboard OS Project Pack.',
      argsSchema: {
        packPath: z.string().min(1).describe('Path to the .storyboard.json Project Pack.'),
        sequenceId: z.string().min(1).optional().describe('Optional sequence ID for Cinematic packs.'),
      },
    },
    ({ packPath, sequenceId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Audit the Storyboard OS Project Pack at "${packPath}"${sequenceId ? ` (sequenceId: "${sequenceId}")` : ''}:\n` +
              `1. Call \`storyboard_inspect\` to record domain, frameCount, density, and canonicalBoardDigest.\n` +
              `2. Call \`storyboard_validate\` and \`storyboard_signals\` to surface structural violations, blocked gates, SCC loops, or missing specs.\n` +
              `3. Summarize the top blockers with exact frame/connection IDs and recommend whether the board is ready for \`storyboard_handoff\` + \`storyboard_compile\`.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'storyboard_unblock_gates',
    {
      title: 'Unblock Storyboard Gates with Contrastive C3 Variants',
      description: 'Inspect blocked beats/gates in a bounded causal cone and propose 2..4 contrastive C3 fixes.',
      argsSchema: {
        packPath: z.string().min(1).describe('Path to the .storyboard.json Project Pack.'),
        focusFrameIds: z.string().optional().describe('Comma-separated blocked frame IDs (optional; discovered via storyboard_signals if omitted).'),
      },
    },
    ({ packPath, focusFrameIds }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Unblock domain gates in "${packPath}":\n` +
              `1. ${focusFrameIds ? `Start with focus frames [${focusFrameIds}].` : 'Call `storyboard_signals` to identify blocked or partial frame IDs.'}\n` +
              `2. Call \`storyboard_inspect_subgraph\` (hopRadius=2, traversalMode="causal_cone") around the blocked frame IDs to inspect upstream entry conditions and downstream state consumers.\n` +
              `3. Call \`storyboard_propose_patch\` with 2 to 4 genuinely distinct C3 structural alternatives (keep card titles <=80 chars and summaries <=140 chars single-line per C2; omit position/size on add_frame to let the auto-layout governor place nodes cleanly).`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'storyboard_branch_contrast',
    {
      title: 'Pitch Contrastive Narrative / Campaign Branches',
      description: 'Slice the causal cone around a choice/pivot node and pitch 2..4 persona-tagged C3 structural branches.',
      argsSchema: {
        packPath: z.string().min(1).describe('Path to the .storyboard.json Project Pack.'),
        focusFrameId: z.string().min(1).describe('Pivot or choice frame ID to branch from.'),
      },
    },
    ({ packPath, focusFrameId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Design contrastive structural branches from frame "${focusFrameId}" in "${packPath}":\n` +
              `1. Call \`storyboard_inspect_subgraph\` with focusFrameIds=["${focusFrameId}"], hopRadius=2, includeBranchSiblings=true.\n` +
              `2. If \`@mcptoolshop/sensor-dramaturg\` is connected, run \`dramaturg_critique_subgraph\` and \`dramaturg_pitch_variants\`; otherwise draft 2 to 4 contrastive variants tagged with \`personaId\` and \`stanceLabel\`.\n` +
              `3. Submit the variants to \`storyboard_propose_patch\` so the author can compare them side-by-side in the PatchReviewDrawer without mutating the pack directly.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'storyboard_table_read_prep',
    {
      title: 'Prepare Table-Read & Engine Compilation Pipeline',
      description: 'Verify table-read / production readiness, export C4 Handoff JSON, and compile downstream scripts or cues.',
      argsSchema: {
        packPath: z.string().min(1).describe('Path to the .storyboard.json Project Pack.'),
        sequenceId: z.string().min(1).optional().describe('Optional sequence ID for Cinematic packs.'),
      },
    },
    ({ packPath, sequenceId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Prepare "${packPath}"${sequenceId ? ` (sequence "${sequenceId}")` : ''} for table-read and Post-C4 compilation:\n` +
              `1. Call \`storyboard_signals\` and \`storyboard_validate\` to confirm zero blocking issues.\n` +
              `2. Export the C4 Handoff JSON via \`storyboard_handoff\` (never feed a Project Pack directly to compilers).\n` +
              `3. Compile the Handoff JSON via \`storyboard_compile\` (Fountain / Final Draft .fdx for Screenplay, OpenTimelineIO .otio / Unreal Sequencer for Cinematic, World Forge v1.1 / Godot .tres for RPG, or Tasks JSON/CSV for Marketing), and optionally pair with \`dramaturg_table_read\` + Voice Soundboard \`voice_dialogue\`.`,
          },
        },
      ],
    }),
  );

  // ── Read-Only MCP Resources ────────────────────────────────────────────────

  server.registerResource(
    'storyboard-templates',
    'storyboard://templates',
    {
      title: 'Storyboard OS Gold Templates',
      description: 'Catalog of all 12 Gold templates across RPG, Marketing, Cinematic, and Screenplay.',
      mimeType: 'application/json',
    },
    async uri => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(listAllTemplates(), null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    'storyboard-schemas',
    new ResourceTemplate('storyboard://schemas/{artifact}', {
      list: async () => ({
        resources: SCHEMA_ARTIFACT_NAMES.map(artifact => ({
          uri: `storyboard://schemas/${artifact}`,
          name: `${artifact}.json`,
          title: `Canonical JSON Schema: ${artifact}`,
          mimeType: 'application/schema+json',
        })),
      }),
    }),
    {
      title: 'Canonical Storyboard OS JSON Schemas',
      description: 'Canonical JSON Schema documents for Storyboard OS core packs, C3 patches, and C4 handoffs.',
      mimeType: 'application/schema+json',
    },
    async (uri, variables) => {
      const artifact = typeof variables.artifact === 'string' ? variables.artifact : '';
      const text = readCanonicalSchemaText(artifact);
      if (text === null) {
        throw new ProtocolError(
          ProtocolErrorCode.InvalidParams,
          `Unknown schema artifact "${artifact}". Available: ${SCHEMA_ARTIFACT_NAMES.join(', ')}.`,
          { uri: uri.href },
        );
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/schema+json',
            text,
          },
        ],
      };
    },
  );

  return server;
}

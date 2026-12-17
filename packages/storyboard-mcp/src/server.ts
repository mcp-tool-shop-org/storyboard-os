// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/mcp — server.ts ──────────────────────────────────────────
//
// Air-gapped stdio-only MCP v2 server (`io.github.mcp-tool-shop-org/storyboard-os`).
//
// Invariants enforced in code:
//   - Zero network egress (no HTTP/TCP listeners, `openWorldHint: false` on all 9 tools)
//   - WorkspaceSandbox realpath confinement inside `workspaceDir`
//   - Feature Pass C3: ZERO pack-mutation tool exists in the MCP tool registry;
//     agents propose contrastive 2..4-variant `.storyboard-patch.json` files
//     for explicit human review and commit onto the browser Undo stack
//   - Read-only by default unless launched with `allowWrite: true` (`--allow-write`)
//   - All 9 tools declare `inputSchema`, `outputSchema` (`structuredContent`), and
//     non-contradictory 4-hint `ToolAnnotations`
//
// ─────────────────────────────────────────────────────────────────────────────

import { McpServer, ResourceTemplate } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { PatchOperation } from '@storyboard-os/core';
import {
  SCHEMA_ARTIFACT_NAMES,
  WorkspaceSandbox,
  listAllTemplates,
  readCanonicalSchemaText,
  runCompile,
  runDiff,
  runHandoff,
  runInit,
  runInspect,
  runPatchPropose,
  runSignals,
  runValidate,
  toCliError,
  type CompileTarget,
  type PatchVariantInput,
  type SidecarDomain,
} from '@storyboard-os/sidecar';
import { VERSION } from './version';

export const MCP_SERVER_NAME = 'io.github.mcp-tool-shop-org/storyboard-os';

export const MCP_TOOL_NAMES = [
  'storyboard_inspect',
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

export interface StoryboardMcpServerOptions {
  /** Root directory confining all file reads and optional writes. */
  readonly workspaceDir: string;
  /** Permit tools to write files inside `workspaceDir` (default: false — read-only). */
  readonly allowWrite?: boolean;
  /** Permit overwriting existing files when `allowWrite` is true (default: false). */
  readonly allowOverwrite?: boolean;
}

const DomainEnum = z.enum(['rpg', 'marketing', 'cinematic', 'screenplay']);
const CompileTargetEnum = z.enum([
  'godot-tres',
  'world-forge',
  'tasks-json',
  'tasks-csv',
  'unreal-sequencer',
  'otio',
  'godot-resources',
  'fountain',
  'fdx',
]);

const PatchOperationSchema = z.object({
  op: z.enum([
    'add_frame',
    'remove_frame',
    'duplicate_frame',
    'update_frame_meta',
    'update_frame_content',
    'add_connection',
    'update_connection',
    'remove_connection',
    'set_frame_parent',
  ]),
}).passthrough();

const PatchVariantInputSchema = z.object({
  variantId: z.string().min(1),
  label: z.string().min(1),
  rationale: z.string().min(1),
  tradeOffs: z.string().min(1),
  operations: z.array(PatchOperationSchema).min(1),
});

const GenericRecordOutput = z.object({
  ok: z.boolean(),
}).passthrough();

function toolSuccess<T extends Record<string, unknown>>(payload: T) {
  const structuredContent = { ok: true, ...payload };
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

function toolFailure(err: unknown) {
  const cliErr = toCliError(err);
  const structuredContent = {
    ok: false,
    error: cliErr.toJSON(false),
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
        'Air-gapped Storyboard OS MCP server. All file operations stay confined inside the configured workspace. To suggest edits to a user project pack, ALWAYS use storyboard_propose_patch with 2 to 4 genuinely distinct contrastive variants; never mutate .storyboard.json packs directly (Feature Pass C3). When pairing Storyboard OS with sibling creative/voice/world servers, run `storyboard-os compass` to generate a Tool Compass (v2.6+) progressive discovery gateway config.',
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
      outputSchema: GenericRecordOutput,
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

  // ── 2. storyboard_validate ─────────────────────────────────────────────────
  server.registerTool(
    'storyboard_validate',
    {
      title: 'Validate Storyboard Project Pack',
      description: 'Run domain-specific structural and contract validation across RPG, Marketing, Cinematic, or Screenplay packs.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        sequenceId: z.string().min(1).optional(),
      }),
      outputSchema: GenericRecordOutput,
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

  // ── 3. storyboard_signals ──────────────────────────────────────────────────
  server.registerTool(
    'storyboard_signals',
    {
      title: 'Compute Domain Readiness & Risk Signals',
      description: 'Compute RPG readiness, Marketing launch/approval/measurement/SCC signals, Cinematic production signals, or Screenplay table-read signals.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        sequenceId: z.string().min(1).optional(),
      }),
      outputSchema: GenericRecordOutput,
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

  // ── 4. storyboard_diff ─────────────────────────────────────────────────────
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
      outputSchema: GenericRecordOutput,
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

  // ── 5. storyboard_handoff ──────────────────────────────────────────────────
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
      outputSchema: GenericRecordOutput,
      annotations: {
        title: 'Export C4 Handoff JSON or Markdown Brief',
        readOnlyHint: !allowWrite,
        destructiveHint: false,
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

  // ── 6. storyboard_compile ──────────────────────────────────────────────────
  server.registerTool(
    'storyboard_compile',
    {
      title: 'Post-C4 Engine & Script Compiler',
      description: 'Compile a schema-valid C4 Handoff JSON (never a Project Pack or Patch Proposal) into Godot .tres, World Forge, Marketing tasks/CSV, Unreal Sequencer, OpenTimelineIO (.otio), Fountain (.fountain), or Final Draft (.fdx).',
      inputSchema: z.object({
        handoffPath: z.string().min(1),
        domain: DomainEnum,
        target: CompileTargetEnum,
        strict: z.boolean().optional(),
        outPath: z.string().min(1).optional(),
        overwrite: z.boolean().optional(),
      }),
      outputSchema: GenericRecordOutput,
      annotations: {
        title: 'Post-C4 Engine & Script Compiler',
        readOnlyHint: !allowWrite,
        destructiveHint: false,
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

  // ── 7. storyboard_list_templates ───────────────────────────────────────────
  server.registerTool(
    'storyboard_list_templates',
    {
      title: 'List Gold Templates',
      description: 'List all 12 Gold templates across RPG, Marketing, Cinematic, and Screenplay verticals.',
      inputSchema: z.object({
        domain: DomainEnum.optional(),
      }),
      outputSchema: GenericRecordOutput,
      annotations: {
        title: 'List Gold Templates',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ domain }) => {
      const all = listAllTemplates();
      return toolSuccess(domain ? { domain, templates: all[domain] } : { templates: all });
    },
  );

  // ── 8. storyboard_init_pack ────────────────────────────────────────────────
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
      outputSchema: GenericRecordOutput,
      annotations: {
        title: 'Initialize New Project Pack from Gold Template',
        readOnlyHint: !allowWrite,
        destructiveHint: false,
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

  // ── 9. storyboard_propose_patch (Feature Pass C3 — ZERO direct mutation!) ──
  server.registerTool(
    'storyboard_propose_patch',
    {
      title: 'Propose Contrastive Storyboard Patch (Feature Pass C3)',
      description:
        'Dry-run simulate and generate a Feature Pass C3 .storyboard-patch.json Contrastive Patch Proposal with 2 to 4 distinct structural alternatives for human review. Never mutates the source Project Pack.',
      inputSchema: z.object({
        packPath: z.string().min(1),
        variants: z.array(PatchVariantInputSchema).min(2).max(4),
        authorNote: z.string().optional(),
        sequenceId: z.string().min(1).optional(),
        outPath: z.string().min(1).optional(),
        overwrite: z.boolean().optional(),
      }),
      outputSchema: GenericRecordOutput,
      annotations: {
        title: 'Propose Contrastive Storyboard Patch (Feature Pass C3)',
        readOnlyHint: !allowWrite,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ packPath, variants, authorNote, sequenceId, outPath, overwrite }) => {
      try {
        const normalizedVariants: PatchVariantInput[] = variants.map(v => ({
          variantId: v.variantId,
          label: v.label,
          rationale: v.rationale,
          tradeOffs: v.tradeOffs,
          operations: v.operations as unknown as readonly PatchOperation[],
        }));
        const res = runPatchPropose(sandbox, packPath, {
          variants: normalizedVariants,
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
        throw new Error(
          `Unknown schema artifact "${artifact}". Available: ${SCHEMA_ARTIFACT_NAMES.join(', ')}.`,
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

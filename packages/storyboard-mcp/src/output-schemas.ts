// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/mcp — output-schemas.ts ──────────────────────────────────
//
// Per-tool typed Zod v4 outputSchema definitions and strict discriminated-union
// patch input contracts for all 10 Storyboard OS MCP tools.
//
// Declared on `server.registerTool({ outputSchema })` so MCP hosts receive
// machine-readable JSON Schema contracts in `tools/list` (with zero top-level
// passthrough records) and validated `structuredContent` on every non-error call.
//
// ─────────────────────────────────────────────────────────────────────────────

import * as z from 'zod/v4';

export const DomainEnum = z.enum(['rpg', 'marketing', 'cinematic', 'screenplay']);

export const CompileTargetEnum = z.enum([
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

export const NonEmptyStringSchema = z.string().min(1).regex(/\S/);
export const PersonaIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
export const StanceLabelSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[^\r\n]+$/);

const CardTitleSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[^\r\n]*\S[^\r\n]*$/);
const CardSummarySchema = z
  .string()
  .max(140)
  .regex(/^[^\r\n]*$/);

const FramePointSchema = z
  .object({
    x: z.number(),
    y: z.number(),
  })
  .strict();

const FrameSizeSchema = z
  .object({
    width: z.number().min(40),
    height: z.number().min(40),
  })
  .strict();

const FrameAnnotationSchema = z
  .object({
    id: NonEmptyStringSchema,
    type: NonEmptyStringSchema,
    text: z.string(),
  })
  .strict();

const HydratableFrameSchema = z
  .object({
    id: NonEmptyStringSchema,
    type: NonEmptyStringSchema,
    title: CardTitleSchema,
    summary: CardSummarySchema,
    position: FramePointSchema.optional(),
    size: FrameSizeSchema.optional(),
    parentFrameId: NonEmptyStringSchema.optional(),
    parentSequenceId: NonEmptyStringSchema.optional(),
    content: z.record(z.string(), z.unknown()).optional(),
    annotations: z.array(FrameAnnotationSchema).optional(),
  })
  .strict();

const PatchConnectionSchema = z
  .object({
    id: NonEmptyStringSchema,
    fromFrameId: NonEmptyStringSchema,
    toFrameId: NonEmptyStringSchema,
    type: NonEmptyStringSchema,
    label: z.string().optional(),
  })
  .strict();

export const PatchOperationSchema = z.discriminatedUnion('op', [
  z
    .object({
      op: z.literal('add_frame'),
      frame: HydratableFrameSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal('remove_frame'),
      frameId: NonEmptyStringSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal('duplicate_frame'),
      sourceId: NonEmptyStringSchema,
      newId: NonEmptyStringSchema,
      dx: z.number().optional(),
      dy: z.number().optional(),
      titleSuffix: z.string().optional(),
    })
    .strict(),
  z
    .object({
      op: z.literal('update_frame_meta'),
      frameId: NonEmptyStringSchema,
      title: CardTitleSchema.optional(),
      summary: CardSummarySchema.optional(),
      position: FramePointSchema.optional(),
    })
    .strict(),
  z
    .object({
      op: z.literal('update_frame_content'),
      frameId: NonEmptyStringSchema,
      patch: z.record(z.string(), z.unknown()),
    })
    .strict(),
  z
    .object({
      op: z.literal('add_connection'),
      connection: PatchConnectionSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal('update_connection'),
      connectionId: NonEmptyStringSchema,
      fromFrameId: NonEmptyStringSchema.optional(),
      toFrameId: NonEmptyStringSchema.optional(),
      type: NonEmptyStringSchema.optional(),
      label: z.string().optional(),
    })
    .strict(),
  z
    .object({
      op: z.literal('remove_connection'),
      connectionId: NonEmptyStringSchema,
    })
    .strict(),
  z
    .object({
      op: z.literal('set_frame_parent'),
      childId: NonEmptyStringSchema,
      parentId: NonEmptyStringSchema.optional(),
    })
    .strict(),
]);

export const PatchVariantInputSchema = z
  .object({
    variantId: NonEmptyStringSchema,
    label: NonEmptyStringSchema,
    rationale: NonEmptyStringSchema,
    tradeOffs: NonEmptyStringSchema,
    personaId: PersonaIdSchema.optional(),
    stanceLabel: StanceLabelSchema.optional(),
    operations: z.array(PatchOperationSchema).min(1),
  })
  .strict();

// ─── Shared output sub-schemas ───────────────────────────────────────────────

const BoardDensitySchema = z.object({
  frameCount: z.number().int().nonnegative(),
  connectionCount: z.number().int().nonnegative(),
  edgeRatio: z.number().nonnegative(),
  level: z.enum(['ok', 'warn', 'over']),
});

const ValidationErrorItemSchema = z.object({
  code: z.string(),
  message: z.string(),
  frameId: z.string().optional(),
  connectionId: z.string().optional(),
});

const CompileFidelityReportSchema = z.object({
  lossless: z.boolean(),
  notices: z.array(
    z.object({
      kind: z.enum(['approximated', 'dropped']),
      code: z.string(),
      path: z.string(),
      message: z.string(),
    }),
  ),
});

const TemplateEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  frameCount: z.number().int().nonnegative(),
});

const SubgraphFrameObjectSchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  summary: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  size: z.object({ width: z.number(), height: z.number() }),
  content: z.unknown(),
  annotations: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      text: z.string(),
    }),
  ),
  parentFrameId: z.string().optional(),
});

const SubgraphConnectionObjectSchema = z.looseObject({
  id: z.string(),
  fromFrameId: z.string(),
  toFrameId: z.string(),
  type: z.string(),
  label: z.string().optional(),
});

const AnnotatedSubgraphFrameSchema = z.object({
  frame: SubgraphFrameObjectSchema,
  role: z.enum([
    'focus',
    'upstream',
    'downstream',
    'bidirectional_loop',
    'branch_sibling',
    'parent_container',
  ]),
  hopDistance: z.number().int().nonnegative(),
  upstreamDistance: z.number().int().nonnegative().nullable(),
  downstreamDistance: z.number().int().nonnegative().nullable(),
  matchesStatusFilter: z.boolean(),
});

const UpstreamEntryConditionSchema = z.object({
  sourceFrameId: z.string(),
  targetFrameId: z.string(),
  connectionId: z.string().optional(),
  kind: z.enum(['horizon_cut_edge', 'connection_guard', 'frame_gate']),
  stateKey: z.string().optional(),
  conditionSummary: z.string(),
  sourceInsideSubgraph: z.boolean(),
});

const DownstreamStateConsumerSchema = z.object({
  producerFrameId: z.string(),
  consumerFrameId: z.string(),
  connectionId: z.string().optional(),
  stateKey: z.string().optional(),
  consumerInsideSubgraph: z.boolean(),
  impactSummary: z.string(),
});

const PatchVariantSimulationSchema = z.object({
  valid: z.boolean(),
  resultBoardDigest: z.string().min(8),
  deltaFrames: z.number().int(),
  deltaConnections: z.number().int(),
  densityLevelAfter: z.enum(['ok', 'warn', 'over']),
});

const PatchVariantOutputSchema = z.object({
  variantId: z.string().min(1),
  label: z.string().min(1),
  rationale: z.string().min(1),
  tradeOffs: z.string().min(1),
  personaId: PersonaIdSchema.optional(),
  stanceLabel: StanceLabelSchema.optional(),
  operations: z.array(PatchOperationSchema).min(1),
  simulation: PatchVariantSimulationSchema.optional(),
});

const StoryboardPatchProposalOutputSchema = z.object({
  $schema: z.string().min(1).optional(),
  kind: z.literal('storyboard-patch-proposal'),
  schemaVersion: z.literal(1),
  proposalId: z.string().min(1).optional(),
  domain: z.string().min(1),
  projectId: z.string().min(1),
  targetStoryboardId: z.string().min(1).optional(),
  basePackDigest: z.string().min(8),
  baseUpdatedAt: z.string().min(1),
  createdAt: z.string().min(1),
  authorNote: z.string().optional(),
  variants: z.array(PatchVariantOutputSchema).min(2).max(4),
});

// ─── Per-tool output schemas (10 tools) ──────────────────────────────────────

export const storyboardInspectOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  schemaVersion: z.number().int(),
  projectId: z.string(),
  title: z.string(),
  storyboardId: z.string(),
  sequenceIds: z.array(z.string()).optional(),
  frameCount: z.number().int().nonnegative(),
  connectionCount: z.number().int().nonnegative(),
  density: BoardDensitySchema,
  digest: z.string().min(8),
  updatedAt: z.string(),
});

export const storyboardInspectSubgraphOutputSchema = z.object({
  ok: z.literal(true),
  projectId: z.string(),
  domainId: z.string(),
  canonicalBoardDigest: z.string().min(8),
  updatedAt: z.string(),
  subgraphDigest: z.string().min(8),
  focusFrameIds: z.array(z.string()),
  missingFocusFrameIds: z.array(z.string()),
  hopRadius: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  traversalMode: z.enum(['causal_cone', 'undirected']),
  frames: z.array(AnnotatedSubgraphFrameSchema),
  connections: z.array(SubgraphConnectionObjectSchema),
  upstreamEntryConditions: z.array(UpstreamEntryConditionSchema),
  downstreamStateConsumers: z.array(DownstreamStateConsumerSchema),
  truncated: z.boolean(),
  totalMatchedFrames: z.number().int().nonnegative(),
  omittedFrameIds: z.array(z.string()),
});

export const storyboardValidateOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  projectId: z.string(),
  storyboardId: z.string(),
  valid: z.boolean(),
  errorCount: z.number().int().nonnegative(),
  errors: z.array(ValidationErrorItemSchema),
});

export const storyboardSignalsOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  projectId: z.string(),
  storyboardId: z.string(),
  density: BoardDensitySchema,
  signals: z.record(z.string(), z.unknown()),
});

export const storyboardDiffOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  digestBefore: z.string().min(8),
  digestAfter: z.string().min(8),
  identical: z.boolean(),
  addedFrameIds: z.array(z.string()),
  removedFrameIds: z.array(z.string()),
  modifiedFrameIds: z.array(z.string()),
  addedConnectionIds: z.array(z.string()),
  removedConnectionIds: z.array(z.string()),
  modifiedConnectionIds: z.array(z.string()),
});

export const storyboardHandoffOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  format: z.enum(['json', 'markdown']),
  formatVersion: z.number().int().positive(),
  content: z.string(),
  handoff: z.record(z.string(), z.unknown()).optional(),
  writtenPath: z.string().optional(),
});

export const storyboardCompileOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  target: CompileTargetEnum,
  content: z.string(),
  fidelity: CompileFidelityReportSchema.optional(),
  writtenPath: z.string().optional(),
});

export const storyboardListTemplatesOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum.optional(),
  templates: z.union([
    z.array(TemplateEntrySchema),
    z.object({
      rpg: z.array(TemplateEntrySchema),
      marketing: z.array(TemplateEntrySchema),
      cinematic: z.array(TemplateEntrySchema),
      screenplay: z.array(TemplateEntrySchema),
    }),
  ]),
});

export const storyboardInitPackOutputSchema = z.object({
  ok: z.literal(true),
  domain: DomainEnum,
  templateId: z.string(),
  projectId: z.string(),
  title: z.string(),
  digest: z.string().min(8),
  writtenPath: z.string(),
});

export const storyboardProposePatchOutputSchema = z.object({
  ok: z.literal(true),
  proposal: StoryboardPatchProposalOutputSchema,
  writtenPath: z.string().optional(),
});

export const TOOL_OUTPUT_SCHEMAS = Object.freeze({
  storyboard_inspect: storyboardInspectOutputSchema,
  storyboard_inspect_subgraph: storyboardInspectSubgraphOutputSchema,
  storyboard_validate: storyboardValidateOutputSchema,
  storyboard_signals: storyboardSignalsOutputSchema,
  storyboard_diff: storyboardDiffOutputSchema,
  storyboard_handoff: storyboardHandoffOutputSchema,
  storyboard_compile: storyboardCompileOutputSchema,
  storyboard_list_templates: storyboardListTemplatesOutputSchema,
  storyboard_init_pack: storyboardInitPackOutputSchema,
  storyboard_propose_patch: storyboardProposePatchOutputSchema,
});

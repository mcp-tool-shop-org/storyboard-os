// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / commands.ts ────────────────────────────────────────
//
// Core programmatic implementation of all 9 Storyboard OS sidecar commands
// across RPG, Marketing, Cinematic, and Screenplay verticals:
//   1. inspect
//   2. validate
//   3. signals
//   4. diff
//   5. handoff
//   6. compile (Post-C4 strictly gated on Handoff JSON)
//   7. init
//   8. patch propose (Feature Pass C3: 2..4 distinct contrastive variants)
//   9. patch apply (optimistic lock via basePackDigest)
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  MAX_CONTRASTIVE_VARIANTS,
  MIN_CONTRASTIVE_VARIANTS,
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_ID,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  applyPatchOperations,
  canonicalBoardDigest,
  hydrateVariantOperationsLayout,
  inspectSubgraph,
  measureBoardDensity,
  validatePatchProposalStructure,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type BoardDensity,
  type HydratablePatchOperation,
  type InspectedSubgraph,
  type PatchOperation,
  type PatchVariant,
  type Storyboard,
  type StoryboardPatchProposal,
  type StoryboardValidationResult,
  type SubgraphHopRadius,
  type SubgraphTraversalMode,
} from '@storyboard-os/core';
import {
  PROJECT_PACK_KIND,
  exportProjectPack,
  isRecord,
  type ProjectPack,
} from '@storyboard-os/storage';
import {
  STORYBOARD_TEMPLATES as RPG_TEMPLATES,
  compileHandoffToWorldForgePack,
  compileRpgToGodotTres,
  createProject as createRpgProject,
  generateHandoff as generateRpgHandoff,
  generateMarkdown as generateRpgMarkdown,
  generateProjectHandoff as generateRpgProjectHandoff,
  generateProjectMarkdown as generateRpgProjectMarkdown,
  getBeatStatus,
  getStoryboardReadiness as getRpgReadiness,
  validateRpgStoryboard,
  type RpgStoryboardProject,
  type Storyboard as RpgStoryboard,
  type StoryboardFrame as RpgFrame,
  type StoryboardTemplateId as RpgTemplateId,
} from '@storyboard-os/rpg-domain';
import {
  MARKETING_TEMPLATES,
  compileCampaignToCsv,
  compileCampaignToTasksJson,
  createCampaignProject,
  generateCampaignHandoff,
  generateCampaignMarkdown,
  generateProjectCampaignHandoff,
  generateProjectCampaignMarkdown,
  getApprovalGateSignals,
  getCampaignLaunchReadiness,
  getMeasurementLoopSignals,
  validateMarketingStoryboard,
  type MarketingStoryboardProject,
  type MarketingTemplateId,
  type Storyboard as MarketingStoryboard,
} from '@storyboard-os/marketing-domain';
import {
  CINEMATIC_TEMPLATES,
  compileProductionBriefToGodotResources,
  compileToOpenTimelineIoJson,
  compileToUnrealSequencerJson,
  createCinematicProject,
  generateCinematicProjectSequenceMarkdown,
  generateProductionBrief,
  generateProductionMarkdown,
  getProjectSequence,
  getSequenceProductionSignals,
  validateCinematicStoryboard,
  type CinematicStoryboardProject,
  type CinematicTemplateId,
  type Storyboard as CinematicStoryboard,
} from '@storyboard-os/cinematic-domain';
import {
  SCREENPLAY_TEMPLATES,
  compileScreenplayToFdx,
  compileScreenplayToFountain,
  createScreenplayProject,
  generateProjectScreenplayHandoff,
  generateProjectScreenplayMarkdown,
  generateScreenplayHandoff,
  generateScreenplayMarkdown,
  getScreenplayReadiness,
  getScreenplayTableReadSignals,
  validateScreenplayStoryboard,
  type ScreenplayStoryboardProject,
  type ScreenplayTemplateId,
  type Storyboard as ScreenplayStoryboard,
} from '@storyboard-os/screenplay-domain';
import { EXIT_CODES, StoryboardCliError } from './errors';
import type { SandboxWriteOptions, WorkspaceSandbox } from './sandbox';

export const SIDECAR_DOMAINS = ['rpg', 'marketing', 'cinematic', 'screenplay'] as const;
export type SidecarDomain = (typeof SIDECAR_DOMAINS)[number];

export type CompileTarget =
  | 'godot-tres'
  | 'world-forge'
  | 'tasks-json'
  | 'tasks-csv'
  | 'unreal-sequencer'
  | 'otio'
  | 'godot-resources'
  | 'fountain'
  | 'fdx';

export interface LoadedPackContext {
  readonly domain: SidecarDomain;
  readonly pack: ProjectPack<Record<string, unknown> & { id: string; title: string; createdAt: string; updatedAt: string }>;
  readonly storyboard: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>;
  readonly sequenceId?: string;
}

export function assertDomain(raw: string | undefined): SidecarDomain {
  if (raw === 'rpg' || raw === 'marketing' || raw === 'cinematic' || raw === 'screenplay') {
    return raw;
  }
  throw new StoryboardCliError({
    code: 'CLI_UNKNOWN_DOMAIN',
    message: `Unknown domain "${String(raw ?? '')}".`,
    hint: `Expected one of: ${SIDECAR_DOMAINS.join(', ')}.`,
    exitCode: EXIT_CODES.USAGE_OR_POLICY,
  });
}

export function listAllTemplates(): Record<SidecarDomain, ReadonlyArray<{ id: string; name: string; description: string; frameCount: number }>> {
  return {
    rpg: RPG_TEMPLATES.map(t => ({ id: t.id, name: t.name, description: t.description, frameCount: t.frameCount })),
    marketing: MARKETING_TEMPLATES.map(t => ({ id: t.id, name: t.name, description: t.description, frameCount: t.frameCount })),
    cinematic: CINEMATIC_TEMPLATES.map(t => ({ id: t.id, name: t.name, description: t.rationale, frameCount: t.frameCount })),
    screenplay: SCREENPLAY_TEMPLATES.map(t => ({ id: t.id, name: t.name, description: t.description, frameCount: t.frameCount })),
  };
}

/** Extract the active Storyboard from a validated `.storyboard.json` Project Pack. */
export function extractPackContext(raw: unknown, sequenceId?: string): LoadedPackContext {
  if (!isRecord(raw) || raw.kind !== PROJECT_PACK_KIND) {
    throw new StoryboardCliError({
      code: 'CLI_INVALID_PROJECT_PACK',
      message: 'Input file is not a lossless .storyboard.json Project Pack (kind: "storyboard-project-pack").',
      hint: 'Export a Project Pack from the vertical app or create one with `storyboard-os init`.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
    });
  }
  const domain = assertDomain(typeof raw.domain === 'string' ? raw.domain : undefined);
  const project = raw.project;
  if (!isRecord(project) || typeof project.id !== 'string' || typeof project.title !== 'string') {
    throw new StoryboardCliError({
      code: 'CLI_INVALID_PROJECT_PACK',
      message: 'Project Pack is missing a valid project object with id and title.',
      hint: 'Verify the .storyboard.json file is not truncated or corrupted.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
    });
  }

  let storyboard: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> | undefined;
  let resolvedSeqId: string | undefined;

  if (domain === 'cinematic') {
    const seq = getProjectSequence(project as unknown as CinematicStoryboardProject, sequenceId);
    if (!seq) {
      throw new StoryboardCliError({
        code: 'CLI_SEQUENCE_NOT_FOUND',
        message: 'Cinematic project pack contains no sequences.',
        hint: 'Add at least one sequence before running sidecar commands.',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
      });
    }
    if (sequenceId && seq.id !== sequenceId) {
      throw new StoryboardCliError({
        code: 'CLI_SEQUENCE_NOT_FOUND',
        message: `Sequence "${sequenceId}" does not exist in this cinematic project.`,
        hint: 'Run `storyboard-os inspect` to list available sequence IDs.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }
    storyboard = seq as unknown as Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>;
    resolvedSeqId = seq.id;
  } else {
    const sb = project.storyboard;
    if (!isRecord(sb) || !Array.isArray(sb.frames) || !Array.isArray(sb.connections)) {
      throw new StoryboardCliError({
        code: 'CLI_INVALID_PROJECT_PACK',
        message: `Project Pack for domain "${domain}" is missing project.storyboard.frames/connections.`,
        hint: 'Ensure the pack was exported from a compatible Storyboard OS vertical.',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
      });
    }
    storyboard = sb as unknown as Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>;
  }

  return {
    domain,
    pack: raw as unknown as LoadedPackContext['pack'],
    storyboard,
    sequenceId: resolvedSeqId,
  };
}

function validateBoardForDomain(
  domain: SidecarDomain,
  storyboard: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
): StoryboardValidationResult {
  switch (domain) {
    case 'rpg':
      return validateRpgStoryboard(storyboard as unknown as RpgStoryboard);
    case 'marketing':
      return validateMarketingStoryboard(storyboard as unknown as MarketingStoryboard);
    case 'cinematic':
      return validateCinematicStoryboard(storyboard as unknown as CinematicStoryboard);
    case 'screenplay':
      return validateScreenplayStoryboard(storyboard as unknown as ScreenplayStoryboard);
  }
}

// ─── 1. inspect ───────────────────────────────────────────────────────────────

export interface InspectResult {
  readonly domain: SidecarDomain;
  readonly schemaVersion: number;
  readonly projectId: string;
  readonly title: string;
  readonly storyboardId: string;
  readonly sequenceIds?: readonly string[];
  readonly frameCount: number;
  readonly connectionCount: number;
  readonly density: BoardDensity;
  readonly digest: string;
  readonly updatedAt: string;
}

export function runInspect(sandbox: WorkspaceSandbox, packPath: string, sequenceId?: string): InspectResult {
  const raw = sandbox.readJsonFile(packPath);
  const ctx = extractPackContext(raw, sequenceId);
  const density = measureBoardDensity(ctx.storyboard);
  const sequenceIds =
    ctx.domain === 'cinematic'
      ? (ctx.pack.project as unknown as CinematicStoryboardProject).storyboards.map(s => s.id)
      : undefined;

  return {
    domain: ctx.domain,
    schemaVersion: ctx.pack.schemaVersion,
    projectId: ctx.pack.project.id,
    title: ctx.pack.project.title,
    storyboardId: ctx.storyboard.id,
    ...(sequenceIds ? { sequenceIds } : {}),
    frameCount: ctx.storyboard.frames.length,
    connectionCount: ctx.storyboard.connections.length,
    density,
    digest: canonicalBoardDigest(ctx.storyboard),
    updatedAt: ctx.pack.project.updatedAt,
  };
}

export interface RunInspectSubgraphOptions {
  readonly focusFrameIds: readonly string[];
  readonly hopRadius?: SubgraphHopRadius;
  readonly upstreamHops?: 0 | SubgraphHopRadius;
  readonly downstreamHops?: 0 | SubgraphHopRadius;
  readonly traversalMode?: SubgraphTraversalMode;
  readonly includeBranchSiblings?: boolean;
  readonly statusFilter?: readonly string[];
  readonly maxFrames?: number;
  readonly sequenceId?: string;
}

export function runInspectSubgraph(
  sandbox: WorkspaceSandbox,
  packPath: string,
  options: RunInspectSubgraphOptions,
): InspectedSubgraph<AnyStoryboardFrame, AnyStoryboardConnection> {
  if (!Array.isArray(options.focusFrameIds) || options.focusFrameIds.filter(id => id.trim().length > 0).length === 0) {
    throw new StoryboardCliError({
      code: 'CLI_MISSING_OPTION',
      message: 'Subgraph inspection requires at least one non-empty focusFrameId (--focus <id1,id2>).',
      hint: 'Pass 1 to 20 frame IDs via `focusFrameIds` or `--focus`.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
  const raw = sandbox.readJsonFile(packPath);
  const ctx = extractPackContext(raw, options.sequenceId);

  return inspectSubgraph(ctx.storyboard, {
    focusFrameIds: options.focusFrameIds,
    projectId: ctx.pack.project.id,
    domainId: ctx.domain,
    hopRadius: options.hopRadius,
    upstreamHops: options.upstreamHops,
    downstreamHops: options.downstreamHops,
    traversalMode: options.traversalMode,
    includeBranchSiblings: options.includeBranchSiblings,
    statusFilter: options.statusFilter,
    maxFrames: options.maxFrames,
    stateExtractor: {
      extractFrameStatus: frame => {
        if (ctx.domain === 'rpg') {
          return getBeatStatus(frame as unknown as RpgFrame).level;
        }
        const c = (frame.content ?? {}) as Record<string, unknown>;
        if (typeof c.status === 'string') return c.status;
        if (typeof c.approvalState === 'string') return c.approvalState;
        return undefined;
      },
    },
  });
}

// ─── 2. validate ──────────────────────────────────────────────────────────────

export interface ValidateResult {
  readonly domain: SidecarDomain;
  readonly projectId: string;
  readonly storyboardId: string;
  readonly valid: boolean;
  readonly errorCount: number;
  readonly errors: StoryboardValidationResult['errors'];
}

export function runValidate(sandbox: WorkspaceSandbox, packPath: string, sequenceId?: string): ValidateResult {
  const raw = sandbox.readJsonFile(packPath);
  const ctx = extractPackContext(raw, sequenceId);
  const val = validateBoardForDomain(ctx.domain, ctx.storyboard);
  return {
    domain: ctx.domain,
    projectId: ctx.pack.project.id,
    storyboardId: ctx.storyboard.id,
    valid: val.valid,
    errorCount: val.errors.length,
    errors: val.errors,
  };
}

// ─── 3. signals ───────────────────────────────────────────────────────────────

export interface SignalsResult {
  readonly domain: SidecarDomain;
  readonly projectId: string;
  readonly storyboardId: string;
  readonly density: BoardDensity;
  readonly signals: Record<string, unknown>;
}

export function runSignals(sandbox: WorkspaceSandbox, packPath: string, sequenceId?: string): SignalsResult {
  const raw = sandbox.readJsonFile(packPath);
  const ctx = extractPackContext(raw, sequenceId);
  const density = measureBoardDensity(ctx.storyboard);

  let signals: Record<string, unknown>;
  switch (ctx.domain) {
    case 'rpg':
      signals = {
        readiness: getRpgReadiness(ctx.storyboard as unknown as RpgStoryboard),
      };
      break;
    case 'marketing': {
      const sb = ctx.storyboard as unknown as MarketingStoryboard;
      signals = {
        launchReadiness: getCampaignLaunchReadiness(sb),
        approvalGates: getApprovalGateSignals(sb),
        measurementLoops: getMeasurementLoopSignals(sb),
      };
      break;
    }
    case 'cinematic':
      signals = {
        productionSignals: getSequenceProductionSignals(ctx.storyboard as unknown as CinematicStoryboard),
      };
      break;
    case 'screenplay': {
      const sb = ctx.storyboard as unknown as ScreenplayStoryboard;
      signals = {
        readiness: getScreenplayReadiness(sb),
        tableRead: getScreenplayTableReadSignals(sb),
      };
      break;
    }
  }

  return {
    domain: ctx.domain,
    projectId: ctx.pack.project.id,
    storyboardId: ctx.storyboard.id,
    density,
    signals,
  };
}

// ─── 4. diff ──────────────────────────────────────────────────────────────────

export interface DiffResult {
  readonly domain: SidecarDomain;
  readonly digestBefore: string;
  readonly digestAfter: string;
  readonly identical: boolean;
  readonly addedFrameIds: readonly string[];
  readonly removedFrameIds: readonly string[];
  readonly modifiedFrameIds: readonly string[];
  readonly addedConnectionIds: readonly string[];
  readonly removedConnectionIds: readonly string[];
  readonly modifiedConnectionIds: readonly string[];
}

export function runDiff(
  sandbox: WorkspaceSandbox,
  packPathA: string,
  packPathB: string,
  sequenceId?: string,
): DiffResult {
  const a = extractPackContext(sandbox.readJsonFile(packPathA), sequenceId);
  const b = extractPackContext(sandbox.readJsonFile(packPathB), sequenceId);

  if (a.domain !== b.domain) {
    throw new StoryboardCliError({
      code: 'CLI_DOMAIN_MISMATCH',
      message: `Cannot diff packs from different domains ("${a.domain}" vs "${b.domain}").`,
      hint: 'Pass two .storyboard.json packs from the same vertical domain.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }

  const framesA = new Map(a.storyboard.frames.map(f => [f.id, f]));
  const framesB = new Map(b.storyboard.frames.map(f => [f.id, f]));
  const addedFrameIds: string[] = [];
  const removedFrameIds: string[] = [];
  const modifiedFrameIds: string[] = [];

  for (const [id, fB] of framesB) {
    const fA = framesA.get(id);
    if (!fA) addedFrameIds.push(id);
    else if (JSON.stringify(fA) !== JSON.stringify(fB)) modifiedFrameIds.push(id);
  }
  for (const id of framesA.keys()) {
    if (!framesB.has(id)) removedFrameIds.push(id);
  }

  const connsA = new Map(a.storyboard.connections.map(c => [c.id, c]));
  const connsB = new Map(b.storyboard.connections.map(c => [c.id, c]));
  const addedConnectionIds: string[] = [];
  const removedConnectionIds: string[] = [];
  const modifiedConnectionIds: string[] = [];

  for (const [id, cB] of connsB) {
    const cA = connsA.get(id);
    if (!cA) addedConnectionIds.push(id);
    else if (JSON.stringify(cA) !== JSON.stringify(cB)) modifiedConnectionIds.push(id);
  }
  for (const id of connsA.keys()) {
    if (!connsB.has(id)) removedConnectionIds.push(id);
  }

  const digestBefore = canonicalBoardDigest(a.storyboard);
  const digestAfter = canonicalBoardDigest(b.storyboard);
  return {
    domain: a.domain,
    digestBefore,
    digestAfter,
    identical: digestBefore === digestAfter,
    addedFrameIds,
    removedFrameIds,
    modifiedFrameIds,
    addedConnectionIds,
    removedConnectionIds,
    modifiedConnectionIds,
  };
}

// ─── 5. handoff ───────────────────────────────────────────────────────────────

export interface HandoffCommandResult {
  readonly domain: SidecarDomain;
  readonly format: 'json' | 'markdown';
  readonly formatVersion: number;
  readonly content: string;
  readonly handoff?: unknown;
  readonly writtenPath?: string;
}

export function runHandoff(
  sandbox: WorkspaceSandbox,
  packPath: string,
  options?: {
    readonly format?: 'json' | 'markdown';
    readonly sequenceId?: string;
    readonly outPath?: string;
    readonly write?: SandboxWriteOptions;
  },
): HandoffCommandResult {
  const ctx = extractPackContext(sandbox.readJsonFile(packPath), options?.sequenceId);
  const format = options?.format ?? 'json';

  let handoffObj: unknown;
  let formatVersion = 1;
  let markdownText: string;

  switch (ctx.domain) {
    case 'rpg': {
      const proj = ctx.pack.project as unknown as RpgStoryboardProject;
      const rpgHandoff = generateRpgProjectHandoff(proj);
      handoffObj = rpgHandoff;
      markdownText = generateRpgProjectMarkdown(rpgHandoff);
      break;
    }
    case 'marketing': {
      const proj = ctx.pack.project as unknown as MarketingStoryboardProject;
      const mktHandoff = generateProjectCampaignHandoff(proj);
      handoffObj = mktHandoff;
      markdownText = generateProjectCampaignMarkdown(mktHandoff);
      break;
    }
    case 'cinematic': {
      const proj = ctx.pack.project as unknown as CinematicStoryboardProject;
      const seq = ctx.storyboard as unknown as CinematicStoryboard;
      handoffObj = generateProductionBrief(seq);
      formatVersion = 3;
      markdownText = generateCinematicProjectSequenceMarkdown(proj, seq.id);
      break;
    }
    case 'screenplay': {
      const proj = ctx.pack.project as unknown as ScreenplayStoryboardProject;
      handoffObj = generateProjectScreenplayHandoff(proj);
      markdownText = generateProjectScreenplayMarkdown(proj);
      break;
    }
  }

  // Fallback check if standalone markdown requested
  if (!markdownText) {
    if (ctx.domain === 'rpg') markdownText = generateRpgMarkdown(generateRpgHandoff(ctx.storyboard as unknown as RpgStoryboard));
    else if (ctx.domain === 'marketing') markdownText = generateCampaignMarkdown(generateCampaignHandoff(ctx.storyboard as unknown as MarketingStoryboard));
    else if (ctx.domain === 'cinematic') markdownText = generateProductionMarkdown(generateProductionBrief(ctx.storyboard as unknown as CinematicStoryboard));
    else markdownText = generateScreenplayMarkdown(generateScreenplayHandoff(ctx.storyboard as unknown as ScreenplayStoryboard));
  }

  const content = format === 'markdown' ? markdownText : JSON.stringify(handoffObj, null, 2);
  let writtenPath: string | undefined;
  if (options?.outPath) {
    writtenPath = sandbox.writeTextFile(
      options.outPath,
      content,
      options.write ?? { allowWrite: false },
    );
  }

  return {
    domain: ctx.domain,
    format,
    formatVersion,
    content,
    ...(format === 'json' ? { handoff: handoffObj } : {}),
    ...(writtenPath ? { writtenPath } : {}),
  };
}

// ─── 6. compile (Post-C4 strictly gated on Handoff JSON) ─────────────────────

export interface CompileCommandResult {
  readonly domain: SidecarDomain;
  readonly target: CompileTarget;
  readonly content: string;
  readonly fidelity?: unknown;
  readonly writtenPath?: string;
}

export function runCompile(
  sandbox: WorkspaceSandbox,
  handoffPath: string,
  options: {
    readonly domain: SidecarDomain;
    readonly target: CompileTarget;
    readonly strict?: boolean;
    readonly outPath?: string;
    readonly write?: SandboxWriteOptions;
  },
): CompileCommandResult {
  const raw = sandbox.readJsonFile(handoffPath);
  const { domain, target, strict } = options;

  // Enforce C4 seawall explicitly before dispatching to any compiler
  if (isRecord(raw) && (raw.kind === PROJECT_PACK_KIND || raw.kind === PATCH_PROPOSAL_KIND)) {
    throw new StoryboardCliError({
      code: 'COMPILE_WRONG_ARTIFACT_KIND',
      message: `Refusing to compile "${String(raw.kind)}". Compilers strictly require a downstream C4 Handoff JSON artifact.`,
      hint: 'Export Handoff JSON via `storyboard-os handoff <pack>` first, then run `storyboard-os compile`.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
    });
  }

  let content: string;
  let fidelity: unknown;

  if (domain === 'rpg' && target === 'godot-tres') {
    const res = compileRpgToGodotTres(raw, { strict });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'RPG Godot .tres compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify the QuestHandoff / ProjectHandoff JSON.',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = res.artifact;
    fidelity = res.fidelity;
  } else if (domain === 'rpg' && target === 'world-forge') {
    try {
      const pack = compileHandoffToWorldForgePack(raw);
      content = JSON.stringify(pack, null, 2);
    } catch (err) {
      throw new StoryboardCliError({
        code: 'COMPILE_SCHEMA_INVALID',
        message: err instanceof Error ? err.message : String(err),
        hint: 'Pass a schema-valid QuestHandoff JSON (formatVersion: 1).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
      });
    }
  } else if (domain === 'marketing' && target === 'tasks-json') {
    const res = compileCampaignToTasksJson(raw, { strict });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'Marketing tasks JSON compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify CampaignHandoff JSON (formatVersion: 1).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = JSON.stringify(res.artifact, null, 2);
    fidelity = res.fidelity;
  } else if (domain === 'marketing' && target === 'tasks-csv') {
    const res = compileCampaignToCsv(raw, { strict });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'Marketing CSV compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify CampaignHandoff JSON (formatVersion: 1).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = res.artifact;
    fidelity = res.fidelity;
  } else if (domain === 'cinematic' && target === 'unreal-sequencer') {
    const res = compileToUnrealSequencerJson(raw, { strict });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'Unreal Sequencer compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify ProductionBrief JSON (formatVersion: 3).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = JSON.stringify(res.artifact, null, 2);
    fidelity = res.fidelity;
  } else if (domain === 'cinematic' && target === 'otio') {
    const res = compileToOpenTimelineIoJson(raw, { strict });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'OpenTimelineIO (.otio) compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify ProductionBrief JSON (formatVersion: 3).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = JSON.stringify(res.artifact, null, 2);
    fidelity = res.fidelity;
  } else if (domain === 'cinematic' && target === 'godot-resources') {
    try {
      const list = compileProductionBriefToGodotResources(raw);
      content = JSON.stringify(list, null, 2);
    } catch (err) {
      throw new StoryboardCliError({
        code: 'COMPILE_SCHEMA_INVALID',
        message: err instanceof Error ? err.message : String(err),
        hint: 'Pass a schema-valid ProductionBrief JSON (formatVersion: 3).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
      });
    }
  } else if (domain === 'screenplay' && target === 'fountain') {
    const res = compileScreenplayToFountain(raw, { strict, includeC4Boneyard: true });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'Fountain compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify ScreenplayHandoff JSON (formatVersion: 1).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = res.artifact;
    fidelity = res.fidelity;
  } else if (domain === 'screenplay' && target === 'fdx') {
    const res = compileScreenplayToFdx(raw, { strict, includeScriptNotes: true });
    if (!res.ok) {
      throw new StoryboardCliError({
        code: res.issues[0]?.code ?? 'COMPILE_SCHEMA_INVALID',
        message: res.issues[0]?.message ?? 'Final Draft .fdx compilation failed.',
        hint: res.issues[0]?.hint ?? 'Verify ScreenplayHandoff JSON (formatVersion: 1).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: res.issues,
      });
    }
    content = res.artifact;
    fidelity = res.fidelity;
  } else {
    throw new StoryboardCliError({
      code: 'CLI_UNSUPPORTED_COMPILE_TARGET',
      message: `Target "${target}" is not supported for domain "${domain}".`,
      hint: 'Use: rpg(godot-tres|world-forge), marketing(tasks-json|tasks-csv), cinematic(unreal-sequencer|otio|godot-resources), screenplay(fountain|fdx).',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }

  let writtenPath: string | undefined;
  if (options.outPath) {
    writtenPath = sandbox.writeTextFile(
      options.outPath,
      content,
      options.write ?? { allowWrite: false },
    );
  }

  return {
    domain,
    target,
    content,
    ...(fidelity !== undefined ? { fidelity } : {}),
    ...(writtenPath ? { writtenPath } : {}),
  };
}

// ─── 7. init ──────────────────────────────────────────────────────────────────

export interface InitCommandResult {
  readonly domain: SidecarDomain;
  readonly templateId: string;
  readonly projectId: string;
  readonly title: string;
  readonly digest: string;
  readonly writtenPath: string;
}

export function runInit(
  sandbox: WorkspaceSandbox,
  options: {
    readonly domain: SidecarDomain;
    readonly templateId: string;
    readonly title: string;
    readonly description?: string;
    readonly outPath: string;
    readonly write: SandboxWriteOptions;
  },
): InitCommandResult {
  const { domain, templateId, title, description, outPath, write } = options;
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new StoryboardCliError({
      code: 'CLI_MISSING_TITLE',
      message: 'Project title must be non-empty.',
      hint: 'Pass --title "My Storyboard".',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }

  let project: { id: string; title: string; createdAt: string; updatedAt: string };
  let digest: string;

  try {
    if (domain === 'rpg') {
      const p = createRpgProject({ title: cleanTitle, description, templateId: templateId as RpgTemplateId });
      project = p;
      digest = canonicalBoardDigest(p.storyboard);
    } else if (domain === 'marketing') {
      const p = createCampaignProject({ title: cleanTitle, description, templateId: templateId as MarketingTemplateId });
      project = p;
      digest = canonicalBoardDigest(p.storyboard);
    } else if (domain === 'cinematic') {
      const p = createCinematicProject({ title: cleanTitle, description, templateId: templateId as CinematicTemplateId });
      project = p;
      digest = canonicalBoardDigest(p.storyboards[0]);
    } else {
      const p = createScreenplayProject({ title: cleanTitle, description, templateId: templateId as ScreenplayTemplateId });
      project = p;
      digest = canonicalBoardDigest(p.storyboard);
    }
  } catch (err) {
    throw new StoryboardCliError({
      code: 'CLI_UNKNOWN_TEMPLATE',
      message: err instanceof Error ? err.message : `Unknown template "${templateId}" for domain "${domain}".`,
      hint: `Valid templates for ${domain}: ${listAllTemplates()[domain].map(t => t.id).join(', ')}.`,
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }

  const pack = exportProjectPack(project, { domain, schemaVersion: 1 });
  const writtenPath = sandbox.writeTextFile(outPath, `${JSON.stringify(pack, null, 2)}\n`, write);
  return {
    domain,
    templateId,
    projectId: project.id,
    title: project.title,
    digest,
    writtenPath,
  };
}

// ─── 8. patch propose (Feature Pass C3) ───────────────────────────────────────

export interface PatchVariantInput {
  readonly variantId: string;
  readonly label: string;
  readonly rationale: string;
  readonly tradeOffs: string;
  readonly personaId?: string;
  readonly stanceLabel?: string;
  readonly operations: readonly (PatchOperation | HydratablePatchOperation)[];
}

export interface PatchProposeResult {
  readonly proposal: StoryboardPatchProposal;
  readonly writtenPath?: string;
}

export function runPatchPropose(
  sandbox: WorkspaceSandbox,
  packPath: string,
  options: {
    readonly variants: readonly PatchVariantInput[];
    readonly proposalId?: string;
    readonly authorNote?: string;
    readonly sequenceId?: string;
    readonly outPath?: string;
    readonly write?: SandboxWriteOptions;
  },
): PatchProposeResult {
  const ctx = extractPackContext(sandbox.readJsonFile(packPath), options.sequenceId);
  const basePackDigest = canonicalBoardDigest(ctx.storyboard);

  if (
    !Array.isArray(options.variants) ||
    options.variants.length < MIN_CONTRASTIVE_VARIANTS ||
    options.variants.length > MAX_CONTRASTIVE_VARIANTS
  ) {
    throw new StoryboardCliError({
      code: 'C3_NON_CONTRASTIVE_PROPOSAL',
      message: `Feature Pass C3 requires between ${MIN_CONTRASTIVE_VARIANTS} and ${MAX_CONTRASTIVE_VARIANTS} contrastive variants (received ${Array.isArray(options.variants) ? options.variants.length : 0}).`,
      hint: 'Supply 2 to 4 genuinely distinct structural alternatives with rationale and trade-offs.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
    });
  }

  const simulatedVariants: PatchVariant[] = [];
  const seenResultDigests = new Set<string>();

  for (let i = 0; i < options.variants.length; i++) {
    const v = options.variants[i];
    const hydratedOps = hydrateVariantOperationsLayout(
      ctx.storyboard,
      v.operations as readonly HydratablePatchOperation[],
    );
    const applied = applyPatchOperations(ctx.storyboard, hydratedOps);
    if (!applied.ok) {
      throw new StoryboardCliError({
        code: applied.issues[0]?.code ?? 'PATCH_OPERATION_FAILED',
        message: `Variant "${v.variantId}" simulation failed: ${applied.issues[0]?.message ?? 'invalid operation'}`,
        hint: 'Fix the patch operations or card prose length (C2: title <=80, summary <=140 single-line).',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        details: applied.issues,
      });
    }

    if (seenResultDigests.has(applied.digest)) {
      throw new StoryboardCliError({
        code: 'C3_IDENTICAL_VARIANT_OUTCOMES',
        message: `Variant "${v.variantId}" produces the exact same board digest (${applied.digest}) as another variant.`,
        hint: 'Feature Pass C3 requires every proposed variant to produce a genuinely distinct structural outcome.',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
      });
    }
    seenResultDigests.add(applied.digest);

    const domainVal = validateBoardForDomain(ctx.domain, applied.storyboard);
    const densityAfter = measureBoardDensity(applied.storyboard);

    simulatedVariants.push({
      variantId: v.variantId,
      label: v.label,
      rationale: v.rationale,
      tradeOffs: v.tradeOffs,
      ...(v.personaId !== undefined ? { personaId: v.personaId } : {}),
      ...(v.stanceLabel !== undefined ? { stanceLabel: v.stanceLabel } : {}),
      operations: hydratedOps,
      simulation: {
        valid: domainVal.valid,
        resultBoardDigest: applied.digest,
        deltaFrames: applied.storyboard.frames.length - ctx.storyboard.frames.length,
        deltaConnections: applied.storyboard.connections.length - ctx.storyboard.connections.length,
        densityLevelAfter: densityAfter.level,
      },
    });
  }

  const proposal: StoryboardPatchProposal = {
    $schema: PATCH_PROPOSAL_SCHEMA_ID,
    kind: PATCH_PROPOSAL_KIND,
    schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
    ...(options.proposalId !== undefined ? { proposalId: options.proposalId } : {}),
    domain: ctx.domain,
    projectId: ctx.pack.project.id,
    ...(ctx.sequenceId ? { targetStoryboardId: ctx.sequenceId } : {}),
    basePackDigest,
    baseUpdatedAt: ctx.pack.project.updatedAt,
    createdAt: new Date().toISOString(),
    ...(options.authorNote ? { authorNote: options.authorNote } : {}),
    variants: simulatedVariants,
  };

  const envelopeCheck = validatePatchProposalStructure(proposal);
  if (!envelopeCheck.ok) {
    throw new StoryboardCliError({
      code: envelopeCheck.issues[0]?.code ?? 'PATCH_INVALID_ENVELOPE',
      message: envelopeCheck.issues[0]?.message ?? 'Patch proposal envelope validation failed.',
      hint: 'Ensure all variants carry non-empty variantId, label, rationale, tradeOffs, and valid C2 operations.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
      details: envelopeCheck.issues,
    });
  }

  let writtenPath: string | undefined;
  if (options.outPath) {
    writtenPath = sandbox.writeTextFile(
      options.outPath,
      `${JSON.stringify(proposal, null, 2)}\n`,
      options.write ?? { allowWrite: false },
    );
  }

  return { proposal, ...(writtenPath ? { writtenPath } : {}) };
}

// ─── 9. patch apply ───────────────────────────────────────────────────────────

export interface PatchApplyResult {
  readonly domain: SidecarDomain;
  readonly variantId: string;
  readonly digestBefore: string;
  readonly digestAfter: string;
  readonly valid: boolean;
  readonly pack: ProjectPack<Record<string, unknown> & { id: string; title: string; createdAt: string; updatedAt: string }>;
  readonly writtenPath?: string;
}

export function runPatchApply(
  sandbox: WorkspaceSandbox,
  packPath: string,
  patchPath: string,
  options: {
    readonly variantId: string;
    readonly force?: boolean;
    readonly outPath?: string;
    readonly write?: SandboxWriteOptions;
  },
): PatchApplyResult {
  const rawPatch = sandbox.readJsonFile(patchPath);
  const checked = validatePatchProposalStructure(rawPatch);
  if (!checked.ok) {
    throw new StoryboardCliError({
      code: checked.issues[0]?.code ?? 'PATCH_INVALID_ENVELOPE',
      message: checked.issues[0]?.message ?? 'Invalid .storyboard-patch.json file.',
      hint: 'Regenerate the patch proposal with `storyboard-os patch propose`.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
      details: checked.issues,
    });
  }

  const proposal = checked.proposal;
  const ctx = extractPackContext(sandbox.readJsonFile(packPath), proposal.targetStoryboardId);
  if (proposal.domain !== ctx.domain) {
    throw new StoryboardCliError({
      code: 'CLI_DOMAIN_MISMATCH',
      message: `Patch domain "${proposal.domain}" does not match pack domain "${ctx.domain}".`,
      hint: 'Apply patch proposals only to packs from the same vertical domain.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
    });
  }

  const currentDigest = canonicalBoardDigest(ctx.storyboard);
  if (proposal.basePackDigest !== currentDigest && !options.force) {
    throw new StoryboardCliError({
      code: 'PATCH_STALE_BASE_DIGEST',
      message: `Pack digest (${currentDigest}) does not match proposal basePackDigest (${proposal.basePackDigest}).`,
      hint: 'Re-propose the patch against the latest pack, or pass --force to override optimistic locking.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
    });
  }

  const chosen = proposal.variants.find(v => v.variantId === options.variantId);
  if (!chosen) {
    throw new StoryboardCliError({
      code: 'PATCH_UNKNOWN_VARIANT',
      message: `Variant "${options.variantId}" does not exist in proposal.`,
      hint: `Available variants: ${proposal.variants.map(v => v.variantId).join(', ')}.`,
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }

  const applied = applyPatchOperations(ctx.storyboard, chosen.operations);
  if (!applied.ok) {
    throw new StoryboardCliError({
      code: applied.issues[0]?.code ?? 'PATCH_OPERATION_FAILED',
      message: applied.issues[0]?.message ?? 'Applying patch operations failed.',
      hint: 'Inspect the proposal operations against the current pack state.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
      details: applied.issues,
    });
  }

  const domainVal = validateBoardForDomain(ctx.domain, applied.storyboard);
  if (!domainVal.valid) {
    throw new StoryboardCliError({
      code: 'PATCH_RESULT_INVALID_BOARD',
      message: `Applying variant "${chosen.variantId}" produced an invalid ${ctx.domain} storyboard: ${domainVal.errors[0]?.message ?? ''}`,
      hint: 'Fix the proposed operations so the resulting board passes domain validation.',
      exitCode: EXIT_CODES.VALIDATION_ERROR,
      details: domainVal.errors,
    });
  }

  const now = new Date().toISOString();
  const nextProject =
    ctx.domain === 'cinematic'
      ? {
          ...ctx.pack.project,
          updatedAt: now,
          storyboards: (ctx.pack.project as unknown as CinematicStoryboardProject).storyboards.map(s =>
            s.id === ctx.storyboard.id ? applied.storyboard : s,
          ),
        }
      : {
          ...ctx.pack.project,
          updatedAt: now,
          storyboard: applied.storyboard,
        };

  const nextPack: PatchApplyResult['pack'] = {
    ...ctx.pack,
    exportedAt: now,
    project: nextProject,
  };

  let writtenPath: string | undefined;
  if (options.outPath) {
    writtenPath = sandbox.writeTextFile(
      options.outPath,
      `${JSON.stringify(nextPack, null, 2)}\n`,
      options.write ?? { allowWrite: false },
    );
  }

  return {
    domain: ctx.domain,
    variantId: chosen.variantId,
    digestBefore: currentDigest,
    digestAfter: applied.digest,
    valid: true,
    pack: nextPack,
    ...(writtenPath ? { writtenPath } : {}),
  };
}

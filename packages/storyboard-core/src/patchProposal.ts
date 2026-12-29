// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-core / patchProposal.ts ──────────────────────────────────────
//
// Feature Pass C3 Contrastive Patch Proposal envelope (`storyboard-patch-proposal`)
// and pure, zero-dependency dry-run operation applier.
//
// Enforces:
//   - C3 contrastive multiplicity: 2..4 distinct variants per proposal
//   - C2 card glance-surface rules: single-line title (<=80) & summary (<=140)
//   - Optimistic lock metadata (`basePackDigest`, `projectId`, `domain`)
//   - No-throw validation returning structured issues
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AnyStoryboardConnection,
  AnyStoryboardFrame,
  Storyboard,
} from './schema';
import {
  addConnection,
  addFrame,
  duplicateFrame,
  removeConnection,
  removeFrameCascade,
  setFrameParent,
  updateConnection,
} from './graph';
import {
  hydrateVariantOperationsLayout,
  type HydratablePatchOperation,
} from './autoLayout';

export const PATCH_PROPOSAL_KIND = 'storyboard-patch-proposal' as const;
export const PATCH_PROPOSAL_SCHEMA_VERSION = 1 as const;
export const PATCH_PROPOSAL_SCHEMA_ID =
  'https://storyboard-os.dev/schemas/core/storyboard-patch.schema.json';

export const MIN_CONTRASTIVE_VARIANTS = 2;
export const MAX_CONTRASTIVE_VARIANTS = 4;
export const C2_MAX_TITLE_CHARS = 80;
export const C2_MAX_SUMMARY_CHARS = 140;

export type PatchOperation =
  | { readonly op: 'add_frame'; readonly frame: AnyStoryboardFrame }
  | { readonly op: 'remove_frame'; readonly frameId: string }
  | {
      readonly op: 'duplicate_frame';
      readonly sourceId: string;
      readonly newId: string;
      readonly dx?: number;
      readonly dy?: number;
      readonly titleSuffix?: string;
    }
  | {
      readonly op: 'update_frame_meta';
      readonly frameId: string;
      readonly title?: string;
      readonly summary?: string;
      readonly position?: { readonly x: number; readonly y: number };
    }
  | {
      readonly op: 'update_frame_content';
      readonly frameId: string;
      readonly patch: Record<string, unknown>;
    }
  | { readonly op: 'add_connection'; readonly connection: AnyStoryboardConnection }
  | {
      readonly op: 'update_connection';
      readonly connectionId: string;
      readonly fromFrameId?: string;
      readonly toFrameId?: string;
      readonly type?: string;
      readonly label?: string;
    }
  | { readonly op: 'remove_connection'; readonly connectionId: string }
  | { readonly op: 'set_frame_parent'; readonly childId: string; readonly parentId?: string };

export interface PatchVariantSimulation {
  readonly valid: boolean;
  readonly resultBoardDigest: string;
  readonly deltaFrames: number;
  readonly deltaConnections: number;
  readonly densityLevelAfter: 'ok' | 'warn' | 'over';
}

export interface PatchVariant {
  readonly variantId: string;
  readonly label: string;
  readonly rationale: string;
  readonly tradeOffs: string;
  /** Optional creative persona identifier (e.g. `quest_architect`, `skeptical_cmo`). */
  readonly personaId?: string;
  /** Optional single-line contrastive stance badge (<= 40 chars). */
  readonly stanceLabel?: string;
  readonly operations: readonly PatchOperation[];
  readonly simulation?: PatchVariantSimulation;
}

export interface StoryboardPatchProposal {
  readonly $schema?: string;
  readonly kind: typeof PATCH_PROPOSAL_KIND;
  readonly schemaVersion: typeof PATCH_PROPOSAL_SCHEMA_VERSION;
  /** Optional stable proposal identifier used by FSA workspace live-watch queue deduplication. */
  readonly proposalId?: string;
  readonly domain: string;
  readonly projectId: string;
  readonly targetStoryboardId?: string;
  readonly basePackDigest: string;
  readonly baseUpdatedAt: string;
  readonly createdAt: string;
  readonly authorNote?: string;
  readonly variants: readonly PatchVariant[];
}

export type PatchProposalErrorCode =
  | 'PATCH_INVALID_JSON'
  | 'PATCH_INVALID_ENVELOPE'
  | 'C3_NON_CONTRASTIVE_PROPOSAL'
  | 'C3_DUPLICATE_VARIANT_ID'
  | 'C3_IDENTICAL_VARIANT_OUTCOMES'
  | 'C2_CARD_PROSE_VIOLATION'
  | 'PATCH_OPERATION_INVALID'
  | 'PATCH_OPERATION_FAILED';

export interface PatchProposalIssue {
  readonly code: PatchProposalErrorCode;
  readonly path: string;
  readonly message: string;
}

export type PatchProposalValidationResult =
  | { readonly ok: true; readonly proposal: StoryboardPatchProposal }
  | { readonly ok: false; readonly issues: readonly PatchProposalIssue[] };

export type ApplyPatchResult<TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>> =
  | { readonly ok: true; readonly storyboard: TBoard; readonly digest: string }
  | { readonly ok: false; readonly issues: readonly PatchProposalIssue[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isNonEmpty(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(v => stableStringify(v)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/**
 * Deterministic, zero-dependency canonical digest of a storyboard's structure
 * and content (two independent 32-bit FNV-1a lanes → 16-char hex), used to
 * prove contrastive patch variants produce distinct outcomes in any runtime.
 */
export function canonicalBoardDigest(
  sb: Pick<Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>, 'frames' | 'connections' | 'collapsedIds'>,
): string {
  const payload = stableStringify({
    frames: sb.frames,
    connections: sb.connections,
    collapsedIds: sb.collapsedIds ?? [],
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${a}${b}`;
}

/**
 * Validate Feature Pass C2 glance-surface rules on card title & summary.
 * Full spec prose belongs in `content.*` inspector fields, never on the Konva card.
 */
export function checkC2CardText(
  title: unknown,
  summary: unknown,
  basePath: string,
): PatchProposalIssue[] {
  const issues: PatchProposalIssue[] = [];
  if (title !== undefined) {
    if (typeof title !== 'string' || title.trim().length === 0) {
      issues.push({
        code: 'C2_CARD_PROSE_VIOLATION',
        path: `${basePath}/title`,
        message: 'Card title must be a non-empty single line.',
      });
    } else if (/[\r\n]/.test(title) || title.length > C2_MAX_TITLE_CHARS) {
      issues.push({
        code: 'C2_CARD_PROSE_VIOLATION',
        path: `${basePath}/title`,
        message: `Card title must be single-line and <=${C2_MAX_TITLE_CHARS} chars (Feature Pass C2).`,
      });
    }
  }
  if (summary !== undefined) {
    if (typeof summary !== 'string') {
      issues.push({
        code: 'C2_CARD_PROSE_VIOLATION',
        path: `${basePath}/summary`,
        message: 'Card summary must be a single-line string.',
      });
    } else if (/[\r\n]/.test(summary) || summary.length > C2_MAX_SUMMARY_CHARS) {
      issues.push({
        code: 'C2_CARD_PROSE_VIOLATION',
        path: `${basePath}/summary`,
        message: `Card summary must be single-line and <=${C2_MAX_SUMMARY_CHARS} chars; put detailed prose in content.* inspector fields (Feature Pass C2).`,
      });
    }
  }
  return issues;
}

const MIN_DIGEST_LENGTH = 8;
const MIN_FRAME_DIMENSION = 40;

const ALLOWED_ENVELOPE_KEYS = new Set([
  '$schema',
  'kind',
  'schemaVersion',
  'proposalId',
  'domain',
  'projectId',
  'targetStoryboardId',
  'basePackDigest',
  'baseUpdatedAt',
  'createdAt',
  'authorNote',
  'variants',
]);

const ALLOWED_VARIANT_KEYS = new Set([
  'variantId',
  'label',
  'rationale',
  'tradeOffs',
  'personaId',
  'stanceLabel',
  'operations',
  'simulation',
]);

const ALLOWED_SIMULATION_KEYS = new Set([
  'valid',
  'resultBoardDigest',
  'deltaFrames',
  'deltaConnections',
  'densityLevelAfter',
]);

const DENSITY_LEVELS = new Set(['ok', 'warn', 'over']);

const ALLOWED_FRAME_KEYS = new Set([
  'id',
  'type',
  'title',
  'summary',
  'position',
  'size',
  'parentFrameId',
  'parentSequenceId',
  'content',
  'annotations',
]);

const ALLOWED_POSITION_KEYS = new Set(['x', 'y']);
const ALLOWED_SIZE_KEYS = new Set(['width', 'height']);
const ALLOWED_ANNOTATION_KEYS = new Set(['id', 'type', 'text']);
const ALLOWED_CONNECTION_KEYS = new Set(['id', 'fromFrameId', 'toFrameId', 'type', 'label']);

function checkAllowedKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  basePath: string,
  code: PatchProposalErrorCode,
  issues: PatchProposalIssue[],
): void {
  for (const key of Object.keys(obj)) {
    if (obj[key] === undefined) continue;
    if (!allowed.has(key)) {
      issues.push({
        code,
        path: basePath === '/' ? `/${key}` : `${basePath}/${key}`,
        message: `Unknown property "${key}".`,
      });
    }
  }
}

function validatePositionField(pos: unknown, path: string, issues: PatchProposalIssue[]): void {
  if (!isRecord(pos)) {
    issues.push({ code: 'PATCH_OPERATION_INVALID', path, message: 'Position must be an object with finite x and y.' });
    return;
  }
  checkAllowedKeys(pos, ALLOWED_POSITION_KEYS, path, 'PATCH_OPERATION_INVALID', issues);
  if (typeof pos.x !== 'number' || !Number.isFinite(pos.x)) {
    issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${path}/x`, message: 'Position x must be a finite number.' });
  }
  if (typeof pos.y !== 'number' || !Number.isFinite(pos.y)) {
    issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${path}/y`, message: 'Position y must be a finite number.' });
  }
}

function validateSizeField(size: unknown, path: string, issues: PatchProposalIssue[]): void {
  if (!isRecord(size)) {
    issues.push({ code: 'PATCH_OPERATION_INVALID', path, message: 'Size must be an object with width and height >= 40.' });
    return;
  }
  checkAllowedKeys(size, ALLOWED_SIZE_KEYS, path, 'PATCH_OPERATION_INVALID', issues);
  if (typeof size.width !== 'number' || !Number.isFinite(size.width) || size.width < MIN_FRAME_DIMENSION) {
    issues.push({
      code: 'PATCH_OPERATION_INVALID',
      path: `${path}/width`,
      message: `Size width must be a finite number >= ${MIN_FRAME_DIMENSION}.`,
    });
  }
  if (typeof size.height !== 'number' || !Number.isFinite(size.height) || size.height < MIN_FRAME_DIMENSION) {
    issues.push({
      code: 'PATCH_OPERATION_INVALID',
      path: `${path}/height`,
      message: `Size height must be a finite number >= ${MIN_FRAME_DIMENSION}.`,
    });
  }
}

function validatePatchOperation(op: unknown, oPath: string, issues: PatchProposalIssue[]): void {
  if (!isRecord(op) || typeof op.op !== 'string') {
    issues.push({
      code: 'PATCH_OPERATION_INVALID',
      path: oPath,
      message: 'Unknown or malformed patch operation.',
    });
    return;
  }

  switch (op.op) {
    case 'add_frame': {
      checkAllowedKeys(op, new Set(['op', 'frame']), oPath, 'PATCH_OPERATION_INVALID', issues);
      const fPath = `${oPath}/frame`;
      if (!isRecord(op.frame)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: fPath, message: 'add_frame requires a frame object.' });
        return;
      }
      checkAllowedKeys(op.frame, ALLOWED_FRAME_KEYS, fPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.frame.id)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/id`, message: 'frame.id must be a non-empty string.' });
      }
      if (!isNonEmpty(op.frame.type)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/type`, message: 'frame.type must be a non-empty string.' });
      }
      if (op.frame.title === undefined) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/title`, message: 'frame.title is required.' });
      }
      if (op.frame.summary === undefined) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/summary`, message: 'frame.summary is required.' });
      }
      issues.push(...checkC2CardText(op.frame.title, op.frame.summary, fPath));
      if (op.frame.position !== undefined) {
        validatePositionField(op.frame.position, `${fPath}/position`, issues);
      }
      if (op.frame.size !== undefined) {
        validateSizeField(op.frame.size, `${fPath}/size`, issues);
      }
      if (op.frame.parentFrameId !== undefined && !isNonEmpty(op.frame.parentFrameId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/parentFrameId`, message: 'frame.parentFrameId must be a non-empty string.' });
      }
      if (op.frame.parentSequenceId !== undefined && !isNonEmpty(op.frame.parentSequenceId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/parentSequenceId`, message: 'frame.parentSequenceId must be a non-empty string.' });
      }
      if (op.frame.content !== undefined && !isRecord(op.frame.content)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/content`, message: 'frame.content must be an object.' });
      }
      if (op.frame.annotations !== undefined) {
        if (!Array.isArray(op.frame.annotations)) {
          issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${fPath}/annotations`, message: 'frame.annotations must be an array.' });
        } else {
          op.frame.annotations.forEach((ann, ai) => {
            const aPath = `${fPath}/annotations/${ai}`;
            if (!isRecord(ann)) {
              issues.push({ code: 'PATCH_OPERATION_INVALID', path: aPath, message: 'Annotation must be an object.' });
              return;
            }
            checkAllowedKeys(ann, ALLOWED_ANNOTATION_KEYS, aPath, 'PATCH_OPERATION_INVALID', issues);
            if (!isNonEmpty(ann.id)) {
              issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${aPath}/id`, message: 'Annotation id must be a non-empty string.' });
            }
            if (!isNonEmpty(ann.type)) {
              issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${aPath}/type`, message: 'Annotation type must be a non-empty string.' });
            }
            if (typeof ann.text !== 'string') {
              issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${aPath}/text`, message: 'Annotation text must be a string.' });
            }
          });
        }
      }
      return;
    }

    case 'remove_frame': {
      checkAllowedKeys(op, new Set(['op', 'frameId']), oPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.frameId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/frameId`, message: 'remove_frame requires a non-empty frameId.' });
      }
      return;
    }

    case 'duplicate_frame': {
      checkAllowedKeys(op, new Set(['op', 'sourceId', 'newId', 'dx', 'dy', 'titleSuffix']), oPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.sourceId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/sourceId`, message: 'duplicate_frame requires a non-empty sourceId.' });
      }
      if (!isNonEmpty(op.newId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/newId`, message: 'duplicate_frame requires a non-empty newId.' });
      }
      if (op.dx !== undefined && (typeof op.dx !== 'number' || !Number.isFinite(op.dx))) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/dx`, message: 'dx must be a finite number.' });
      }
      if (op.dy !== undefined && (typeof op.dy !== 'number' || !Number.isFinite(op.dy))) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/dy`, message: 'dy must be a finite number.' });
      }
      if (op.titleSuffix !== undefined && typeof op.titleSuffix !== 'string') {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/titleSuffix`, message: 'titleSuffix must be a string.' });
      }
      return;
    }

    case 'update_frame_meta': {
      checkAllowedKeys(op, new Set(['op', 'frameId', 'title', 'summary', 'position']), oPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.frameId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/frameId`, message: 'update_frame_meta requires a non-empty frameId.' });
      }
      issues.push(...checkC2CardText(op.title, op.summary, oPath));
      if (op.position !== undefined) {
        validatePositionField(op.position, `${oPath}/position`, issues);
      }
      return;
    }

    case 'update_frame_content': {
      checkAllowedKeys(op, new Set(['op', 'frameId', 'patch']), oPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.frameId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/frameId`, message: 'update_frame_content requires a non-empty frameId.' });
      }
      if (!isRecord(op.patch)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/patch`, message: 'update_frame_content requires a patch object.' });
      }
      return;
    }

    case 'add_connection': {
      checkAllowedKeys(op, new Set(['op', 'connection']), oPath, 'PATCH_OPERATION_INVALID', issues);
      const cPath = `${oPath}/connection`;
      if (!isRecord(op.connection)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: cPath, message: 'add_connection requires a connection object.' });
        return;
      }
      checkAllowedKeys(op.connection, ALLOWED_CONNECTION_KEYS, cPath, 'PATCH_OPERATION_INVALID', issues);
      for (const field of ['id', 'fromFrameId', 'toFrameId', 'type'] as const) {
        if (!isNonEmpty(op.connection[field])) {
          issues.push({
            code: 'PATCH_OPERATION_INVALID',
            path: `${cPath}/${field}`,
            message: `connection.${field} must be a non-empty string.`,
          });
        }
      }
      if (op.connection.label !== undefined && typeof op.connection.label !== 'string') {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${cPath}/label`, message: 'connection.label must be a string.' });
      }
      return;
    }

    case 'update_connection': {
      checkAllowedKeys(
        op,
        new Set(['op', 'connectionId', 'fromFrameId', 'toFrameId', 'type', 'label']),
        oPath,
        'PATCH_OPERATION_INVALID',
        issues,
      );
      if (!isNonEmpty(op.connectionId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/connectionId`, message: 'update_connection requires a non-empty connectionId.' });
      }
      for (const field of ['fromFrameId', 'toFrameId', 'type'] as const) {
        if (op[field] !== undefined && !isNonEmpty(op[field])) {
          issues.push({
            code: 'PATCH_OPERATION_INVALID',
            path: `${oPath}/${field}`,
            message: `${field} must be a non-empty string when present.`,
          });
        }
      }
      if (op.label !== undefined && typeof op.label !== 'string') {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/label`, message: 'label must be a string when present.' });
      }
      return;
    }

    case 'remove_connection': {
      checkAllowedKeys(op, new Set(['op', 'connectionId']), oPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.connectionId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/connectionId`, message: 'remove_connection requires a non-empty connectionId.' });
      }
      return;
    }

    case 'set_frame_parent': {
      checkAllowedKeys(op, new Set(['op', 'childId', 'parentId']), oPath, 'PATCH_OPERATION_INVALID', issues);
      if (!isNonEmpty(op.childId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/childId`, message: 'set_frame_parent requires a non-empty childId.' });
      }
      if (op.parentId !== undefined && !isNonEmpty(op.parentId)) {
        issues.push({ code: 'PATCH_OPERATION_INVALID', path: `${oPath}/parentId`, message: 'parentId must be a non-empty string when present.' });
      }
      return;
    }

    default:
      issues.push({
        code: 'PATCH_OPERATION_INVALID',
        path: oPath,
        message: 'Unknown or malformed patch operation.',
      });
  }
}

/**
 * Pure, no-throw structural + C2 + C3 envelope validation for a
 * `.storyboard-patch.json` Contrastive Patch Proposal.
 */
export function validatePatchProposalStructure(
  input: unknown,
): PatchProposalValidationResult {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch (err) {
      return {
        ok: false,
        issues: [
          {
            code: 'PATCH_INVALID_JSON',
            path: '/',
            message: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      };
    }
  }

  if (!isRecord(raw)) {
    return {
      ok: false,
      issues: [{ code: 'PATCH_INVALID_ENVELOPE', path: '/', message: 'Patch proposal must be a JSON object.' }],
    };
  }

  const issues: PatchProposalIssue[] = [];
  checkAllowedKeys(raw, ALLOWED_ENVELOPE_KEYS, '/', 'PATCH_INVALID_ENVELOPE', issues);

  if (raw.$schema !== undefined && !isNonEmpty(raw.$schema)) {
    issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: '/$schema', message: 'Field "$schema" must be a non-empty string when present.' });
  }
  if (raw.kind !== PATCH_PROPOSAL_KIND) {
    issues.push({
      code: 'PATCH_INVALID_ENVELOPE',
      path: '/kind',
      message: `Expected kind "${PATCH_PROPOSAL_KIND}", got ${JSON.stringify(raw.kind)}.`,
    });
  }
  if (raw.schemaVersion !== PATCH_PROPOSAL_SCHEMA_VERSION) {
    issues.push({
      code: 'PATCH_INVALID_ENVELOPE',
      path: '/schemaVersion',
      message: `Expected schemaVersion ${PATCH_PROPOSAL_SCHEMA_VERSION}, got ${JSON.stringify(raw.schemaVersion)}.`,
    });
  }
  for (const field of ['proposalId', 'targetStoryboardId'] as const) {
    if (raw[field] !== undefined && !isNonEmpty(raw[field])) {
      issues.push({
        code: 'PATCH_INVALID_ENVELOPE',
        path: `/${field}`,
        message: `Field "${field}" must be a non-empty string when present.`,
      });
    }
  }
  if (raw.authorNote !== undefined && typeof raw.authorNote !== 'string') {
    issues.push({
      code: 'PATCH_INVALID_ENVELOPE',
      path: '/authorNote',
      message: 'Field "authorNote" must be a string when present.',
    });
  }
  for (const field of ['domain', 'projectId', 'baseUpdatedAt', 'createdAt'] as const) {
    if (!isNonEmpty(raw[field])) {
      issues.push({
        code: 'PATCH_INVALID_ENVELOPE',
        path: `/${field}`,
        message: `Field "${field}" must be a non-empty string.`,
      });
    }
  }
  if (!isNonEmpty(raw.basePackDigest) || raw.basePackDigest.length < MIN_DIGEST_LENGTH) {
    issues.push({
      code: 'PATCH_INVALID_ENVELOPE',
      path: '/basePackDigest',
      message: `Field "basePackDigest" must be a string of at least ${MIN_DIGEST_LENGTH} characters.`,
    });
  }

  if (!Array.isArray(raw.variants)) {
    issues.push({
      code: 'C3_NON_CONTRASTIVE_PROPOSAL',
      path: '/variants',
      message: 'Patch proposal must include a variants array with 2 to 4 contrastive alternatives.',
    });
  } else {
    if (raw.variants.length < MIN_CONTRASTIVE_VARIANTS || raw.variants.length > MAX_CONTRASTIVE_VARIANTS) {
      issues.push({
        code: 'C3_NON_CONTRASTIVE_PROPOSAL',
        path: '/variants',
        message: `Feature Pass C3 requires between ${MIN_CONTRASTIVE_VARIANTS} and ${MAX_CONTRASTIVE_VARIANTS} contrastive variants (got ${raw.variants.length}).`,
      });
    }
    const seenVariantIds = new Set<string>();
    raw.variants.forEach((v, vi) => {
      const vPath = `/variants/${vi}`;
      if (!isRecord(v)) {
        issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: vPath, message: 'Variant must be an object.' });
        return;
      }
      checkAllowedKeys(v, ALLOWED_VARIANT_KEYS, vPath, 'PATCH_INVALID_ENVELOPE', issues);
      for (const f of ['variantId', 'label', 'rationale', 'tradeOffs'] as const) {
        if (!isNonEmpty(v[f])) {
          issues.push({
            code: 'PATCH_INVALID_ENVELOPE',
            path: `${vPath}/${f}`,
            message: `Variant "${f}" must be a non-empty string.`,
          });
        }
      }
      if (isNonEmpty(v.variantId)) {
        if (seenVariantIds.has(v.variantId)) {
          issues.push({
            code: 'C3_DUPLICATE_VARIANT_ID',
            path: `${vPath}/variantId`,
            message: `Duplicate variantId "${v.variantId}".`,
          });
        }
        seenVariantIds.add(v.variantId);
      }
      if (v.personaId !== undefined) {
        if (
          typeof v.personaId !== 'string' ||
          v.personaId.length === 0 ||
          v.personaId.length > 64 ||
          !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(v.personaId)
        ) {
          issues.push({
            code: 'PATCH_INVALID_ENVELOPE',
            path: `${vPath}/personaId`,
            message: 'Optional personaId must match ^[a-z0-9]+(?:[-_][a-z0-9]+)*$ (1..64 chars).',
          });
        }
      }
      if (v.stanceLabel !== undefined) {
        if (
          typeof v.stanceLabel !== 'string' ||
          v.stanceLabel.trim().length === 0 ||
          v.stanceLabel.length > 40 ||
          /[\r\n]/.test(v.stanceLabel)
        ) {
          issues.push({
            code: 'PATCH_INVALID_ENVELOPE',
            path: `${vPath}/stanceLabel`,
            message: 'Optional stanceLabel must be a non-empty single line <=40 chars.',
          });
        }
      }
      if (v.simulation !== undefined) {
        const sPath = `${vPath}/simulation`;
        if (!isRecord(v.simulation)) {
          issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: sPath, message: 'Variant simulation must be an object.' });
        } else {
          checkAllowedKeys(v.simulation, ALLOWED_SIMULATION_KEYS, sPath, 'PATCH_INVALID_ENVELOPE', issues);
          if (typeof v.simulation.valid !== 'boolean') {
            issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: `${sPath}/valid`, message: 'simulation.valid must be a boolean.' });
          }
          if (!isNonEmpty(v.simulation.resultBoardDigest) || v.simulation.resultBoardDigest.length < MIN_DIGEST_LENGTH) {
            issues.push({
              code: 'PATCH_INVALID_ENVELOPE',
              path: `${sPath}/resultBoardDigest`,
              message: `simulation.resultBoardDigest must be a string of at least ${MIN_DIGEST_LENGTH} characters.`,
            });
          }
          if (typeof v.simulation.deltaFrames !== 'number' || !Number.isInteger(v.simulation.deltaFrames)) {
            issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: `${sPath}/deltaFrames`, message: 'simulation.deltaFrames must be an integer.' });
          }
          if (typeof v.simulation.deltaConnections !== 'number' || !Number.isInteger(v.simulation.deltaConnections)) {
            issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: `${sPath}/deltaConnections`, message: 'simulation.deltaConnections must be an integer.' });
          }
          if (typeof v.simulation.densityLevelAfter !== 'string' || !DENSITY_LEVELS.has(v.simulation.densityLevelAfter)) {
            issues.push({ code: 'PATCH_INVALID_ENVELOPE', path: `${sPath}/densityLevelAfter`, message: 'simulation.densityLevelAfter must be ok | warn | over.' });
          }
        }
      }
      if (!Array.isArray(v.operations) || v.operations.length === 0) {
        issues.push({
          code: 'PATCH_OPERATION_INVALID',
          path: `${vPath}/operations`,
          message: 'Variant must contain at least one patch operation.',
        });
      } else {
        v.operations.forEach((op, oi) => {
          validatePatchOperation(op, `${vPath}/operations/${oi}`, issues);
        });
      }
    });
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return { ok: true, proposal: raw as unknown as StoryboardPatchProposal };
}

/**
 * Pure, immutable dry-run application of one variant's `operations[]` onto a
 * storyboard using Tier-0 graph primitives. Never mutates `sb`.
 */
export function applyPatchOperations<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(sb: TBoard, operations: readonly (PatchOperation | HydratablePatchOperation)[]): ApplyPatchResult<TBoard> {
  const needsHydration = operations.some(
    op =>
      op?.op === 'add_frame' &&
      (!op.frame?.position ||
        typeof op.frame.position.x !== 'number' ||
        typeof op.frame.position.y !== 'number' ||
        !op.frame?.size ||
        typeof op.frame.size.width !== 'number' ||
        typeof op.frame.size.height !== 'number'),
  );
  const resolvedOps: readonly PatchOperation[] = needsHydration
    ? hydrateVariantOperationsLayout(sb, operations as readonly HydratablePatchOperation[])
    : (operations as readonly PatchOperation[]);

  let current: TBoard = sb;
  const issues: PatchProposalIssue[] = [];

  for (let i = 0; i < resolvedOps.length; i++) {
    const op = resolvedOps[i];
    const path = `/operations/${i}`;
    switch (op.op) {
      case 'add_frame': {
        const c2 = checkC2CardText(op.frame?.title, op.frame?.summary, `${path}/frame`);
        if (c2.length > 0) return { ok: false, issues: c2 };
        const res = addFrame(current, op.frame as TFrame);
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
      case 'remove_frame': {
        const res = removeFrameCascade(current, op.frameId);
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
      case 'duplicate_frame': {
        const res = duplicateFrame(current, op.sourceId, op.newId, {
          dx: op.dx,
          dy: op.dy,
          titleSuffix: op.titleSuffix,
        });
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
      case 'update_frame_meta': {
        const c2 = checkC2CardText(op.title, op.summary, path);
        if (c2.length > 0) return { ok: false, issues: c2 };
        const idx = current.frames.findIndex(f => f.id === op.frameId);
        if (idx < 0) {
          return {
            ok: false,
            issues: [{ code: 'PATCH_OPERATION_FAILED', path, message: `UNKNOWN_FRAME_ID: "${op.frameId}" not found.` }],
          };
        }
        const f = current.frames[idx];
        const nextPos = op.position
          ? { x: op.position.x, y: op.position.y }
          : f.position;
        if (!Number.isFinite(nextPos.x) || !Number.isFinite(nextPos.y)) {
          return {
            ok: false,
            issues: [{ code: 'PATCH_OPERATION_FAILED', path, message: 'INVALID_FRAME_POSITION: non-finite coordinates.' }],
          };
        }
        const nextFrames = current.frames.slice();
        nextFrames[idx] = {
          ...f,
          ...(op.title !== undefined ? { title: op.title } : {}),
          ...(op.summary !== undefined ? { summary: op.summary } : {}),
          position: nextPos,
        };
        current = { ...current, frames: nextFrames };
        break;
      }
      case 'update_frame_content': {
        const idx = current.frames.findIndex(f => f.id === op.frameId);
        if (idx < 0) {
          return {
            ok: false,
            issues: [{ code: 'PATCH_OPERATION_FAILED', path, message: `UNKNOWN_FRAME_ID: "${op.frameId}" not found.` }],
          };
        }
        const f = current.frames[idx];
        const prevContent = isRecord(f.content) ? f.content : {};
        const nextFrames = current.frames.slice();
        nextFrames[idx] = {
          ...f,
          content: { ...prevContent, ...(isRecord(op.patch) ? op.patch : {}) },
        };
        current = { ...current, frames: nextFrames };
        break;
      }
      case 'add_connection': {
        const res = addConnection(current, op.connection as TConn);
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
      case 'update_connection': {
        const res = updateConnection(current, op.connectionId, {
          fromFrameId: op.fromFrameId,
          toFrameId: op.toFrameId,
          type: op.type,
          ...('label' in op ? { label: op.label } : {}),
        });
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
      case 'remove_connection': {
        const res = removeConnection(current, op.connectionId);
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
      case 'set_frame_parent': {
        const res = setFrameParent(current, op.childId, op.parentId);
        if (!res.ok) {
          issues.push({ code: 'PATCH_OPERATION_FAILED', path, message: `${res.code}: ${res.message}` });
          return { ok: false, issues };
        }
        current = res.storyboard;
        break;
      }
    }
  }

  return {
    ok: true,
    storyboard: current,
    digest: canonicalBoardDigest(current),
  };
}

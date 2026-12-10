// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — pack.ts ─────────────────────────────────────────
//
// Lossless Project Pack (.storyboard.json) serialization and C4-guarded import.
//
// Authority boundary (Handbook C4):
//   - Project Pack JSON carries `kind: "storyboard-project-pack"` and
//     `schemaVersion` — the editable authoring envelope (including `progress`).
//   - Handoff JSON carries `formatVersion` (1 for RPG/Marketing, 3 for
//     Cinematic) — a one-way, Kahn-sorted downstream deliverable.
//   Uploading a `formatVersion` handoff into the Project Pack importer returns
//   a structured `HANDOFF_NOT_PROJECT_PACK` ReadWarning without throwing.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  ProjectPack,
  ProjectPackImportResult,
  ProjectValidationResult,
  SoftSanitizeResult,
  StoredProjectBase,
} from './types';
import { isRecord } from './validate';

export const PROJECT_PACK_KIND = 'storyboard-project-pack' as const;

const HANDOFF_SCHEMA_MARKERS = [
  'quest-handoff',
  'project-handoff',
  'campaign-handoff',
  'production-brief',
  'screenplay-handoff',
];

/**
 * Build a safe `.storyboard.json` filename from a project title.
 * Uses a bounded linear character pass (no backtracking regexes) so hostile
 * inputs with repeated punctuation cannot trigger polynomial ReDoS.
 */
export function projectPackFilename(title: string, fallback = 'storyboard-project'): string {
  if (typeof title !== 'string') return `${fallback}.storyboard.json`;
  const lower = title.toLowerCase();
  let out = '';
  let lastDash = true; // suppresses leading dashes
  for (let i = 0; i < lower.length && out.length < 64; i++) {
    const code = lower.charCodeAt(i);
    const isAlphaNum = (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
    if (isAlphaNum) {
      out += lower[i];
      lastDash = false;
    } else if (!lastDash) {
      out += '-';
      lastDash = true;
    }
  }
  while (out.endsWith('-')) out = out.slice(0, -1);
  return `${out || fallback}.storyboard.json`;
}

/**
 * Detect whether a parsed JSON document is a downstream Handoff export
 * (`formatVersion: 1 | 3` or a published handoff `$schema`) rather than an
 * editable Project Pack.
 */
export function isHandoffDocument(value: unknown): { isHandoff: boolean; formatVersion?: string } {
  if (!isRecord(value)) return { isHandoff: false };
  if ('formatVersion' in value && value.formatVersion !== undefined && value.formatVersion !== null) {
    const fv = value.formatVersion;
    const label = typeof fv === 'number' || typeof fv === 'string' ? `${fv}` : 'unknown';
    return { isHandoff: true, formatVersion: label };
  }
  if (typeof value.$schema === 'string') {
    const lower = value.$schema.toLowerCase();
    if (HANDOFF_SCHEMA_MARKERS.some(m => lower.includes(m))) {
      return { isHandoff: true };
    }
  }
  return { isHandoff: false };
}

export interface ExportProjectPackOptions {
  domain: string;
  schemaVersion: number;
  exportedAt?: string;
}

/**
 * Wrap an authored project in the canonical lossless Project Pack envelope.
 */
export function exportProjectPack<TProject extends StoredProjectBase>(
  project: TProject,
  options: ExportProjectPackOptions,
): ProjectPack<TProject> {
  return {
    kind: PROJECT_PACK_KIND,
    domain: options.domain,
    schemaVersion: options.schemaVersion,
    exportedAt: options.exportedAt ?? new Date().toISOString(),
    project,
  };
}

/**
 * Serialize a Project Pack to formatted JSON (2-space indented).
 */
export function serializeProjectPackJson<TProject extends StoredProjectBase>(
  project: TProject,
  options: ExportProjectPackOptions,
): string {
  return JSON.stringify(exportProjectPack(project, options), null, 2);
}

export interface ParseProjectPackOptions<TProject extends StoredProjectBase> {
  domain: string;
  currentSchemaVersion: number;
  migrations?: Record<number, (projects: unknown[]) => unknown[]>;
  migrate?: (raw: unknown) => unknown;
  validate: (project: unknown) => ProjectValidationResult;
  softSanitizeNewer?: (raw: unknown) => SoftSanitizeResult<TProject> | null;
}

function applyMigrations(
  entry: unknown,
  fromVersion: number,
  currentSchemaVersion: number,
  migrations?: Record<number, (projects: unknown[]) => unknown[]>,
  migrate?: (raw: unknown) => unknown,
): unknown {
  let list: unknown[] = [entry];
  if (migrations && fromVersion < currentSchemaVersion) {
    for (let v = fromVersion; v < currentSchemaVersion; v++) {
      const step = migrations[v];
      if (step) list = step(list);
    }
  }
  let candidate = list[0];
  if (migrate) {
    candidate = migrate(candidate);
  }
  return candidate;
}

/**
 * Pure, no-throw Project Pack parser and validator.
 *
 * Checks in order:
 *   1. Parse JSON string (if string input).
 *   2. Reject downstream `formatVersion` handoff files with `HANDOFF_NOT_PROJECT_PACK`.
 *   3. Require `kind === 'storyboard-project-pack'` and a matching `domain`.
 *   4. Handle `NEWER_SCHEMA` via optional soft-sanitizer without dropping newer fields.
 *   5. Run migrations (for older `schemaVersion`), then full domain `validate()`.
 */
export function parseProjectPack<TProject extends StoredProjectBase>(
  input: string | unknown,
  options: ParseProjectPackOptions<TProject>,
): ProjectPackImportResult<TProject> {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    if (input.trim().length === 0) {
      return {
        ok: false,
        warning: {
          code: 'STORE_UNREADABLE',
          message: 'Project Pack file is empty.',
          dropped: 1,
        },
      };
    }
    try {
      parsed = JSON.parse(input);
    } catch {
      return {
        ok: false,
        warning: {
          code: 'STORE_UNREADABLE',
          message: 'Project Pack file is not valid JSON.',
          dropped: 1,
        },
      };
    }
  }

  // 1a. Feature Pass C3 boundary: reject Contrastive Patch Proposals at Pack import.
  if (isRecord(parsed) && parsed.kind === 'storyboard-patch-proposal') {
    return {
      ok: false,
      warning: {
        code: 'PATCH_PROPOSAL_REQUIRES_REVIEW',
        message:
          'This file is a .storyboard-patch.json Contrastive Patch Proposal, not a full Project Pack. ' +
          'Open the project board and use "Review Patch" to compare variants side-by-side and commit one onto the Undo stack.',
        dropped: 1,
      },
    };
  }

  // 1b. C4 authority boundary: reject downstream Handoff JSON explicitly.
  const handoffCheck = isHandoffDocument(parsed);
  if (handoffCheck.isHandoff) {
    const versionTag = handoffCheck.formatVersion ? ` (formatVersion: ${handoffCheck.formatVersion})` : '';
    return {
      ok: false,
      warning: {
        code: 'HANDOFF_NOT_PROJECT_PACK',
        message:
          `This file is a downstream Handoff export${versionTag}, not an editable Project Pack. ` +
          'Handoff briefs are one-way deliverables for developers and engines — ' +
          'use Export Project Pack (.storyboard.json) from /projects to transfer editable projects.',
        dropped: 1,
      },
    };
  }

  // 2. Validate Project Pack envelope shape.
  if (!isRecord(parsed) || parsed.kind !== PROJECT_PACK_KIND) {
    return {
      ok: false,
      warning: {
        code: 'STORE_UNREADABLE',
        message:
          'File is not a Storyboard OS Project Pack (expected kind "storyboard-project-pack").',
        dropped: 1,
      },
    };
  }

  if (typeof parsed.domain !== 'string' || parsed.domain.length === 0) {
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message: 'Project Pack is missing its vertical domain identifier.',
        dropped: 1,
      },
    };
  }

  if (parsed.domain !== options.domain) {
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message:
          `This Project Pack belongs to the "${parsed.domain}" vertical and cannot be imported into "${options.domain}".`,
        dropped: 1,
      },
    };
  }

  const schemaVersion = typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)
    ? parsed.schemaVersion
    : null;
  if (schemaVersion === null || schemaVersion < 0) {
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message: 'Project Pack has a missing or invalid schemaVersion.',
        dropped: 1,
      },
    };
  }

  if (!isRecord(parsed.project)) {
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message: 'Project Pack is missing its project payload.',
        dropped: 1,
      },
    };
  }

  // Also guard against a handoff object nested inside `project`.
  const nestedHandoff = isHandoffDocument(parsed.project);
  if (nestedHandoff.isHandoff) {
    return {
      ok: false,
      warning: {
        code: 'HANDOFF_NOT_PROJECT_PACK',
        message:
          'Project Pack payload contains a downstream Handoff artifact instead of an authored project.',
        dropped: 1,
      },
    };
  }

  // 3. Newer schema version — soft-sanitize best-effort if supported.
  if (schemaVersion > options.currentSchemaVersion) {
    if (options.softSanitizeNewer) {
      const sanitized = options.softSanitizeNewer(parsed.project);
      if (!sanitized) {
        return {
          ok: false,
          warning: {
            code: 'RECORDS_DROPPED',
            message: 'Project Pack was saved by a newer version and its project shell could not be read safely.',
            dropped: 1,
          },
        };
      }
      const strippedCount = sanitized.strippedFrameIds.length + sanitized.strippedConnectionIds.length;
      const stripNotice = strippedCount > 0
        ? ` Soft-sanitize removed ${sanitized.strippedFrameIds.length} frame(s) and ${sanitized.strippedConnectionIds.length} connection(s).`
        : '';
      return {
        ok: true,
        project: sanitized.project,
        warning: {
          code: 'NEWER_SCHEMA',
          message:
            `This Project Pack was exported by a newer schema version (v${schemaVersion}). ` +
            'It was imported best-effort; saving may drop newer fields.' +
            stripNotice,
          dropped: strippedCount,
          strippedFrameIds: sanitized.strippedFrameIds.length > 0 ? sanitized.strippedFrameIds : undefined,
          strippedConnectionIds: sanitized.strippedConnectionIds.length > 0 ? sanitized.strippedConnectionIds : undefined,
        },
      };
    }
    return {
      ok: false,
      warning: {
        code: 'NEWER_SCHEMA',
        message: `Project Pack requires schemaVersion ${schemaVersion}, which is newer than this build (v${options.currentSchemaVersion}).`,
        dropped: 1,
      },
    };
  }

  // 4. Migrate older schemaVersion up to current, then validate.
  let candidate: unknown;
  try {
    candidate = applyMigrations(
      parsed.project,
      schemaVersion,
      options.currentSchemaVersion,
      options.migrations,
      options.migrate,
    );
  } catch {
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message: 'Project Pack migration failed on malformed project data.',
        dropped: 1,
      },
    };
  }

  let validation: ProjectValidationResult;
  try {
    validation = options.validate(candidate);
  } catch {
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message: 'Project Pack failed validation.',
        dropped: 1,
      },
    };
  }

  if (!validation.valid) {
    const firstMsg = validation.errors[0]?.message;
    return {
      ok: false,
      warning: {
        code: 'RECORDS_DROPPED',
        message: firstMsg
          ? `Project Pack failed validation: ${firstMsg}`
          : 'Project Pack failed structural or domain validation.',
        dropped: 1,
      },
      errors: validation.errors,
    };
  }

  return {
    ok: true,
    project: candidate as TProject,
  };
}

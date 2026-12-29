// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-domain / compileGate.ts ──────────────────────────────────────
//
// Post-C4 schema gate for ScreenplayHandoff (`formatVersion: 1`).
// No-throw; enforces bidirectional C4 seawall rejecting Project Packs
// (`storyboard-project-pack`), Patch Proposals (`storyboard-patch-proposal`),
// and un-exported raw Storyboard graphs.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  PATCH_PROPOSAL_KIND,
  detectWrongArtifactKind,
  parseCompileInput,
  type CompileGateIssue,
  type CompileGateOptions,
  type CompileGateResult,
} from '@storyboard-os/core';
import {
  HANDOFF_FORMAT_VERSION,
  SCREENPLAY_HANDOFF_SCHEMA_ID,
  validateScreenplayHandoff,
  type ScreenplayHandoff,
} from './handoff';

export function isScreenplayHandoff(data: unknown): data is ScreenplayHandoff {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const rec = data as Record<string, unknown>;
  if (rec.formatVersion !== HANDOFF_FORMAT_VERSION) return false;
  if (typeof rec.storyboardId !== 'string' || typeof rec.title !== 'string' || typeof rec.generatedAt !== 'string') {
    return false;
  }
  if (typeof rec.readiness !== 'object' || rec.readiness === null || Array.isArray(rec.readiness)) return false;
  const tr = rec.tableRead;
  if (typeof tr !== 'object' || tr === null || Array.isArray(tr)) return false;
  if (!Array.isArray((tr as Record<string, unknown>).blockedFrameIds)) return false;
  return Array.isArray(rec.beats);
}

/**
 * Pure, no-throw Post-C4 compile gate for ScreenplayHandoff (`formatVersion: 1`).
 */
export function gateScreenplayHandoff(
  input: unknown,
  options?: CompileGateOptions,
): CompileGateResult<ScreenplayHandoff> {
  const parsed = parseCompileInput(input);
  if (!parsed.ok) {
    return { ok: false, issues: [parsed.issue] };
  }

  const data = parsed.data;
  if (data.kind === PATCH_PROPOSAL_KIND) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_WRONG_ARTIFACT_KIND',
          path: '/kind',
          message:
            'Received a .storyboard-patch.json Contrastive Patch Proposal instead of a downstream ScreenplayHandoff artifact.',
          hint: 'Review and commit a patch variant in the board first, then export ScreenplayHandoff JSON (formatVersion: 1) before compiling.',
          retryable: false,
        },
      ],
    };
  }

  const wrongKind = detectWrongArtifactKind(data);
  if (wrongKind) {
    return { ok: false, issues: [wrongKind] };
  }

  if (data.$schema !== undefined && data.$schema !== SCREENPLAY_HANDOFF_SCHEMA_ID) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_ID_MISMATCH',
          path: '/$schema',
          message: `Expected Screenplay handoff $schema (${SCREENPLAY_HANDOFF_SCHEMA_ID}), got "${String(data.$schema)}".`,
          hint: 'Export a ScreenplayHandoff (formatVersion: 1) before invoking Fountain or Final Draft compilers.',
          retryable: false,
        },
      ],
    };
  }

  if (data.formatVersion !== HANDOFF_FORMAT_VERSION) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_UNSUPPORTED_FORMAT_VERSION',
          path: '/formatVersion',
          message: `Expected Screenplay handoff formatVersion ${HANDOFF_FORMAT_VERSION}, got ${JSON.stringify(data.formatVersion)}.`,
          hint: 'Only formatVersion 1 ScreenplayHandoff payloads are supported by this compiler.',
          retryable: false,
        },
      ],
    };
  }

  const validation = validateScreenplayHandoff(data);
  if (!validation.valid) {
    const issues: CompileGateIssue[] = validation.errors.map(err => ({
      code: 'COMPILE_SCHEMA_INVALID',
      path: err.path || '/',
      message: err.message,
      hint: 'Ensure the ScreenplayHandoff matches screenplay-handoff.json before compiling.',
      retryable: false,
    }));
    return { ok: false, issues };
  }

  if (!isScreenplayHandoff(data)) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_INVALID',
          path: '/',
          message: 'Screenplay handoff failed structural verification.',
          hint: 'Ensure the ScreenplayHandoff matches screenplay-handoff.json before compiling.',
          retryable: false,
        },
      ],
    };
  }
  const handoff = data;
  if (options?.strict && handoff.tableRead.blockedFrameIds.length > 0) {
    return {
      ok: false,
      issues: handoff.tableRead.blockedFrameIds.map(id => ({
        code: 'COMPILE_BLOCKED_FRAMES',
        path: `/beats/${id}`,
        message: `Screenplay beat "${id}" is blocked.`,
        hint: 'Resolve all BLOCKED beats before running strict script compilation.',
        retryable: false,
      })),
    };
  }

  return { ok: true, handoff };
}

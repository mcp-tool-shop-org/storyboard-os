// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-domain / compileGate.ts ───────────────────────────────────────
//
// Post-C4 schema gate for Cinematic ProductionBrief (`formatVersion: 3`).
// Explicitly rejects `.storyboard.json` Project Packs, raw Storyboard graphs,
// legacy `formatVersion: 1 | 2` string-camera briefs, and foreign `$schema` URIs.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  detectWrongArtifactKind,
  parseCompileInput,
  type CompileGateIssue,
  type CompileGateOptions,
  type CompileGateResult,
} from '@storyboard-os/core';
import { HANDOFF_FORMAT_VERSION, type ProductionBrief } from './handoff';
import { PRODUCTION_BRIEF_SCHEMA_ID, validateProductionBrief } from './validateProductionBrief';

export function isProductionBrief(data: unknown): data is ProductionBrief {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const rec = data as Record<string, unknown>;
  if (rec.formatVersion !== HANDOFF_FORMAT_VERSION) return false;
  if (typeof rec.title !== 'string' || typeof rec.description !== 'string') return false;
  if (typeof rec.totalShots !== 'number' || typeof rec.totalDuration !== 'string') return false;
  if (!Array.isArray(rec.shots) || !Array.isArray(rec.connections)) return false;
  const rs = rec.readySummary;
  if (typeof rs !== 'object' || rs === null || Array.isArray(rs)) return false;
  const rsRec = rs as Record<string, unknown>;
  return (
    typeof rsRec.ready === 'number' &&
    typeof rsRec.partial === 'number' &&
    typeof rsRec.draft === 'number' &&
    typeof rsRec.blocked === 'number'
  );
}

/**
 * No-throw Post-C4 compile gate for Cinematic `ProductionBrief` (`formatVersion: 3`).
 */
export function gateProductionBrief(
  input: unknown,
  options?: CompileGateOptions,
): CompileGateResult<ProductionBrief> {
  const parsed = parseCompileInput(input);
  if (!parsed.ok) {
    return { ok: false, issues: [parsed.issue] };
  }

  const wrongKind = detectWrongArtifactKind(parsed.data);
  if (wrongKind) {
    return { ok: false, issues: [wrongKind] };
  }

  const data = parsed.data;
  if (data.$schema !== undefined && data.$schema !== PRODUCTION_BRIEF_SCHEMA_ID) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_ID_MISMATCH',
          path: '/$schema',
          message: `Expected Cinematic ProductionBrief $schema (${PRODUCTION_BRIEF_SCHEMA_ID}), got "${String(data.$schema)}".`,
          hint: 'Use the Cinematic Production Brief exporter (formatVersion: 3); RPG or Marketing handoffs cannot be compiled by Cinematic adapters.',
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
          message: `Expected Cinematic ProductionBrief formatVersion ${HANDOFF_FORMAT_VERSION}, got ${JSON.stringify(data.formatVersion)}.`,
          hint: 'Legacy formatVersion 1/2 string-camera briefs are rejected without coercion; re-export a formatVersion 3 ProductionBrief.',
          retryable: false,
        },
      ],
    };
  }

  const validation = validateProductionBrief(data);
  if (!validation.valid) {
    const issues: CompileGateIssue[] = validation.errors.map(err => ({
      code: 'COMPILE_SCHEMA_INVALID',
      path: err.instancePath || '/',
      message: err.message,
      hint: 'Fix the ProductionBrief so it satisfies docs/schemas/production-brief.json.',
      retryable: false,
    }));
    return { ok: false, issues };
  }

  if (!isProductionBrief(data)) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_INVALID',
          path: '/',
          message: 'ProductionBrief failed structural verification.',
          hint: 'Fix the ProductionBrief so it satisfies docs/schemas/production-brief.json.',
          retryable: false,
        },
      ],
    };
  }
  const brief = data;
  if (options?.strict && brief.readySummary.blocked > 0) {
    const blockedShots = brief.shots.filter(s => s.status === 'blocked');
    return {
      ok: false,
      issues:
        blockedShots.length > 0
          ? blockedShots.map(s => ({
              code: 'COMPILE_BLOCKED_FRAMES',
              path: `/shots/${s.frameId}`,
              message: `Shot "${s.title}" (${s.frameId}) has status "blocked".`,
              hint: 'Resolve all BLOCKED shot issues before running strict Sequencer compilation.',
              retryable: false,
            }))
          : [
              {
                code: 'COMPILE_BLOCKED_FRAMES',
                path: '/readySummary/blocked',
                message: `Sequence reports ${brief.readySummary.blocked} blocked shot(s).`,
                hint: 'Resolve all BLOCKED shot issues before running strict Sequencer compilation.',
                retryable: false,
              },
            ],
    };
  }

  return { ok: true, handoff: brief };
}

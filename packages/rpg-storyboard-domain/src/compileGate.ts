// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── rpg-domain / compileGate.ts ─────────────────────────────────────────────
//
// Shared schema gate for one-way compile adapters (.tres, world-forge pack).
// Adapters never parse engine-native files back onto the board.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  buildFidelityReport,
  detectWrongArtifactKind,
  parseCompileInput,
  type CompileFidelityNotice,
  type CompileGateIssue,
  type CompileGateOptions,
  type CompileGateResult,
  type CompileResult,
} from '@storyboard-os/core';
import { normalizeCombatSpec } from './combatSpec';
import { compileHandoffToTres } from './compileTres';
import type { ProjectHandoff, QuestHandoff } from './handoff';
import {
  PROJECT_HANDOFF_SCHEMA_ID,
  QUEST_HANDOFF_SCHEMA_ID,
  assertValidHandoff,
  assertValidProjectHandoff,
  validateHandoff,
  validateProjectHandoff,
} from './handoffValidate';

export type SchemaValidHandoff = QuestHandoff | ProjectHandoff;

export function isProjectHandoff(handoff: SchemaValidHandoff): handoff is ProjectHandoff {
  return handoff.$schema === PROJECT_HANDOFF_SCHEMA_ID;
}

export function isRpgSchemaValidHandoff(data: unknown): data is SchemaValidHandoff {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const rec = data as Record<string, unknown>;
  if (rec.formatVersion !== 1) return false;
  if (typeof rec.title !== 'string' || typeof rec.generatedAt !== 'string') return false;
  if (typeof rec.readiness !== 'object' || rec.readiness === null || Array.isArray(rec.readiness)) return false;
  if (!Array.isArray(rec.beats) || !Array.isArray(rec.blockedBeatIds) || !Array.isArray(rec.partialBeatIds)) {
    return false;
  }
  const isProject =
    typeof rec.projectId === 'string' &&
    typeof rec.storyboardId === 'string' &&
    typeof rec.progress === 'object' &&
    rec.progress !== null &&
    !Array.isArray(rec.progress);
  const isQuest = typeof rec.id === 'string';
  return isProject || isQuest;
}

/**
 * Fail closed unless `input` is schema-valid QuestHandoff or ProjectHandoff JSON.
 * Detects project envelopes by `$schema` so a project payload is not run
 * through the quest const check.
 */
export function requireSchemaValidHandoff(input: unknown): SchemaValidHandoff {
  let data: unknown;
  try {
    data = JSON.parse(JSON.stringify(input));
  } catch {
    assertValidHandoff(input);
    return input as QuestHandoff;
  }

  const schema =
    data && typeof data === 'object'
      ? (data as { $schema?: unknown }).$schema
      : undefined;

  if (schema === PROJECT_HANDOFF_SCHEMA_ID) {
    assertValidProjectHandoff(data);
    return data as ProjectHandoff;
  }

  if (schema === QUEST_HANDOFF_SCHEMA_ID || schema === undefined) {
    assertValidHandoff(data);
    return data as QuestHandoff;
  }

  // Unknown $schema — quest validator reports the const mismatch.
  assertValidHandoff(data);
  return data as QuestHandoff;
}

/**
 * No-throw Post-C4 compile gate for RPG QuestHandoff / ProjectHandoff (`formatVersion: 1`).
 * Rejects `.storyboard.json` Project Packs, raw Storyboard graphs, foreign `$schema` URIs,
 * wrong `formatVersion`, schema errors, and (when `strict: true`) blocked beats.
 */
export function gateRpgHandoff(
  input: unknown,
  options?: CompileGateOptions,
): CompileGateResult<SchemaValidHandoff> {
  const parsed = parseCompileInput(input);
  if (!parsed.ok) {
    return { ok: false, issues: [parsed.issue] };
  }

  const wrongKind = detectWrongArtifactKind(parsed.data);
  if (wrongKind) {
    return { ok: false, issues: [wrongKind] };
  }

  const data = parsed.data;
  const schema = data.$schema;
  if (
    schema !== undefined &&
    schema !== QUEST_HANDOFF_SCHEMA_ID &&
    schema !== PROJECT_HANDOFF_SCHEMA_ID
  ) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_ID_MISMATCH',
          path: '/$schema',
          message: `Expected RPG handoff $schema (${QUEST_HANDOFF_SCHEMA_ID} or ${PROJECT_HANDOFF_SCHEMA_ID}), got "${String(schema)}".`,
          hint: 'Use the RPG handoff exporter; Marketing or Cinematic handoffs cannot be compiled by RPG adapters.',
          retryable: false,
        },
      ],
    };
  }

  if (data.formatVersion !== 1) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_UNSUPPORTED_FORMAT_VERSION',
          path: '/formatVersion',
          message: `Expected RPG handoff formatVersion 1, got ${JSON.stringify(data.formatVersion)}.`,
          hint: 'Only formatVersion 1 RPG handoffs are supported by this compiler.',
          retryable: false,
        },
      ],
    };
  }

  const isProject = schema === PROJECT_HANDOFF_SCHEMA_ID || typeof data.projectId === 'string';
  const validation = isProject ? validateProjectHandoff(data) : validateHandoff(data);
  if (!validation.valid) {
    const issues: CompileGateIssue[] = validation.issues
      .filter(i => i.severity === 'envelope')
      .map(i => ({
        code: 'COMPILE_SCHEMA_INVALID',
        path: i.path || '/',
        message: i.message,
        hint: 'Fix the RPG handoff envelope so it matches docs/schemas/quest-handoff.json or project-handoff.json.',
        retryable: false,
      }));
    return {
      ok: false,
      issues:
        issues.length > 0
          ? issues
          : [
              {
                code: 'COMPILE_SCHEMA_INVALID',
                path: '/',
                message: 'RPG handoff failed schema validation.',
                hint: 'Regenerate the handoff JSON from a valid RPG storyboard.',
                retryable: false,
              },
            ],
    };
  }

  if (!isRpgSchemaValidHandoff(data)) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_INVALID',
          path: '/',
          message: 'RPG handoff failed structural verification.',
          hint: 'Regenerate the handoff JSON from a valid RPG storyboard.',
          retryable: false,
        },
      ],
    };
  }
  const handoff = data;
  if (options?.strict) {
    const blocked = handoff.beats.filter(b => b.status === 'blocked');
    if (blocked.length > 0) {
      return {
        ok: false,
        issues: blocked.map(b => ({
          code: 'COMPILE_BLOCKED_FRAMES',
          path: `/beats/${b.id}`,
          message: `Beat "${b.title}" (${b.id}) has status "blocked".`,
          hint: 'Resolve all BLOCKED domain violations before running strict compilation.',
          retryable: false,
        })),
      };
    }
  }

  return { ok: true, handoff };
}

/**
 * No-throw Post-C4 Godot 4 `.tres` compiler returning structured `CompileResult<string>`
 * with an explicit `CompileFidelityReport`.
 */
export function compileRpgToGodotTres(
  input: unknown,
  options?: CompileGateOptions,
): CompileResult<string> {
  const gated = gateRpgHandoff(input, options);
  if (!gated.ok) {
    return { ok: false, issues: gated.issues };
  }
  const artifact = compileHandoffToTres(gated.handoff);
  const combatCount = gated.handoff.beats.filter(
    b => b.type === 'encounter' && normalizeCombatSpec(b.combatSpec) !== undefined,
  ).length;
  const notices: CompileFidelityNotice[] = [];
  if (combatCount === 0) {
    notices.push({
      kind: 'dropped',
      code: 'NO_COMBAT_ENCOUNTERS',
      path: '/beats',
      message:
        'No encounter beats carried combatSpec payloads; emitted QuestCombatPack with empty encounters[].',
    });
  }
  return {
    ok: true,
    artifact,
    fidelity: buildFidelityReport(notices),
  };
}

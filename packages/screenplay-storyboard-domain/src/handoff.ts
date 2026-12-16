// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / handoff.ts ───────────────────────────────
//
// C4 Screenplay Handoff (`formatVersion: 1`) generator, validator, JSON
// serializer, and Markdown table-read brief renderer (DM-004 inline escaping).
//
// ─────────────────────────────────────────────────────────────────────────────

import { topologicalOrderCycleSafe } from '@storyboard-os/core';
import type {
  ScreenplayDialogueBlock,
  ScreenplayFrameContent,
  ScreenplayFrameType,
  Storyboard,
  StoryboardConnection,
  StoryboardFrame,
} from './schema';
import { getScreenplayBeatStatus, getScreenplayReadiness, type ScreenplayBeatStatusLevel } from './beatStatus';
import {
  BEAT_STATUS_LABELS,
  TABLE_READ_LEVEL_LABELS,
  formatPageEighths,
  humanizeAnnotationType,
  humanizeConnectionType,
  humanizeFrameType,
  humanizeMissingReason,
  type ScreenplayMissingReason,
} from './labels';
import {
  getScreenplayTableReadSignals,
  type ScreenplayActRollup,
  type ScreenplaySpeakerStats,
  type TableReadReadinessLevel,
} from './tableReadSignals';

export const HANDOFF_FORMAT_VERSION = 1 as const;
export const SCREENPLAY_HANDOFF_SCHEMA_ID =
  'https://storyboard-os.dev/schemas/screenplay/screenplay-handoff.json';

export interface ScreenplayHandoffBranch {
  readonly type: string;
  readonly targetFrameId: string;
  readonly targetTitle: string;
  readonly label?: string;
}

export interface ScreenplayHandoffAnnotation {
  readonly type: string;
  readonly text: string;
}

export interface ScreenplayHandoffBeat {
  readonly order: number;
  readonly frameId: string;
  readonly type: ScreenplayFrameType;
  readonly title: string;
  readonly summary: string;
  readonly status: ScreenplayBeatStatusLevel;
  readonly missing: ScreenplayMissingReason[];
  readonly slugline?: string;
  readonly act?: number;
  readonly pageEighths?: number;
  readonly sceneNumber?: string;
  readonly dramaticGoal?: string;
  readonly conflict?: string;
  readonly turn?: string;
  readonly actionLines: string[];
  readonly characters: string[];
  readonly dialogueBlocks: ScreenplayDialogueBlock[];
  readonly setupTag?: string;
  readonly payoffTags: string[];
  readonly transitionOut?: string;
  readonly implementationChecklist: string[];
  readonly testCriteria: string[];
  readonly annotations: ScreenplayHandoffAnnotation[];
  readonly outgoing: ScreenplayHandoffBranch[];
}

export interface ScreenplayHandoffReadiness {
  readonly total: number;
  readonly ready: number;
  readonly partial: number;
  readonly draft: number;
  readonly blocked: number;
  readonly readyFraction: number;
}

export interface ScreenplayHandoffTableRead {
  readonly level: TableReadReadinessLevel;
  readonly summary: string;
  readonly totalPageEighths: number;
  readonly formattedLength: string;
  readonly estimatedRuntimeMinutes: number;
  readonly actRollups: readonly ScreenplayActRollup[];
  readonly dialogueDistribution: readonly ScreenplaySpeakerStats[];
  readonly blockedFrameIds: readonly string[];
  readonly unearnedPayoffFrameIds: readonly string[];
  readonly openSetupFrameIds: readonly string[];
  readonly zeroEighthsSceneIds: readonly string[];
  readonly wallpaperCharacters: readonly string[];
  readonly longSpeechFrameIds: readonly string[];
}

export interface ScreenplayHandoff {
  readonly $schema: string;
  readonly formatVersion: typeof HANDOFF_FORMAT_VERSION;
  readonly storyboardId: string;
  readonly title: string;
  readonly description?: string;
  readonly generatedAt: string;
  readonly readiness: ScreenplayHandoffReadiness;
  readonly tableRead: ScreenplayHandoffTableRead;
  readonly beats: ScreenplayHandoffBeat[];
}

export interface ScreenplayHandoffValidationError {
  readonly path: string;
  readonly message: string;
}

export interface ScreenplayHandoffValidationResult {
  readonly valid: boolean;
  readonly errors: ScreenplayHandoffValidationError[];
}

/** Escape Markdown structural chars in inline user-authored text (DM-004). */
function escapeMarkdownInline(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\|/g, '\\|')
    .replace(/\*/g, '\\*')
    .replace(/_/g, '\\_')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/</g, '&lt;')
    .replace(/^([#>-])/gm, '\\$1');
}

function orderFramesCycleSafe(
  frames: readonly StoryboardFrame[],
  connections: readonly StoryboardConnection[],
): StoryboardFrame[] {
  const { orderedIds } = topologicalOrderCycleSafe({ frames: [...frames], connections: [...connections] });
  const map = new Map(frames.map(f => [f.id, f]));
  const out: StoryboardFrame[] = [];
  for (const id of orderedIds) {
    const f = map.get(id);
    if (f) out.push(f);
  }
  return out;
}

/** Generate a C4 Screenplay Handoff (`formatVersion: 1`) ordered deterministically by script flow. */
export function generateScreenplayHandoff(storyboard: Storyboard): ScreenplayHandoff {
  const sorted = orderFramesCycleSafe(storyboard.frames, storyboard.connections);
  const frameById = new Map(storyboard.frames.map(f => [f.id, f]));

  const beats: ScreenplayHandoffBeat[] = sorted.map((frame, index) => {
    const content = (frame.content ?? {}) as ScreenplayFrameContent;
    const status = getScreenplayBeatStatus(frame);
    const outgoing: ScreenplayHandoffBranch[] = storyboard.connections
      .filter(c => c.fromFrameId === frame.id)
      .map(c => ({
        type: c.type,
        targetFrameId: c.toFrameId,
        targetTitle: frameById.get(c.toFrameId)?.title ?? c.toFrameId,
        ...(c.label ? { label: c.label } : {}),
      }));

    const dialogueBlocks: ScreenplayDialogueBlock[] = Array.isArray(content.dialogueBlocks)
      ? content.dialogueBlocks.map(b => ({
          speaker: b.speaker,
          ...(b.parenthetical ? { parenthetical: b.parenthetical } : {}),
          lines: Array.isArray(b.lines) ? [...b.lines] : [],
          ...(b.dual ? { dual: true } : {}),
        }))
      : [];

    return {
      order: index + 1,
      frameId: frame.id,
      type: frame.type,
      title: frame.title,
      summary: frame.summary,
      status: status.level,
      missing: [...status.missing],
      ...(content.slugline ? { slugline: content.slugline } : {}),
      ...(content.act !== undefined ? { act: content.act } : {}),
      ...(content.pageEighths !== undefined ? { pageEighths: content.pageEighths } : {}),
      ...(content.sceneNumber ? { sceneNumber: content.sceneNumber } : {}),
      ...(content.dramaticGoal ? { dramaticGoal: content.dramaticGoal } : {}),
      ...(content.conflict ? { conflict: content.conflict } : {}),
      ...(content.turn ? { turn: content.turn } : {}),
      actionLines: Array.isArray(content.actionLines) ? [...content.actionLines] : [],
      characters: Array.isArray(content.characters) ? [...content.characters] : [],
      dialogueBlocks,
      ...(content.setupTag ? { setupTag: content.setupTag } : {}),
      payoffTags: Array.isArray(content.payoffTags) ? [...content.payoffTags] : [],
      ...(content.transitionOut ? { transitionOut: content.transitionOut } : {}),
      implementationChecklist: Array.isArray(content.implementationChecklist) ? [...content.implementationChecklist] : [],
      testCriteria: Array.isArray(content.testCriteria) ? [...content.testCriteria] : [],
      annotations: Array.isArray(frame.annotations)
        ? frame.annotations.map(a => ({ type: a.type, text: a.text }))
        : [],
      outgoing,
    };
  });

  const readiness = getScreenplayReadiness(storyboard);
  const tableRead = getScreenplayTableReadSignals(storyboard);

  return {
    $schema: SCREENPLAY_HANDOFF_SCHEMA_ID,
    formatVersion: HANDOFF_FORMAT_VERSION,
    storyboardId: storyboard.id,
    title: storyboard.title,
    ...(storyboard.description ? { description: storyboard.description } : {}),
    generatedAt: new Date().toISOString(),
    readiness,
    tableRead,
    beats,
  };
}

/** Pure, no-throw structural validation of a C4 ScreenplayHandoff JSON payload. */
export function validateScreenplayHandoff(raw: unknown): ScreenplayHandoffValidationResult {
  const errors: ScreenplayHandoffValidationError[] = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: [{ path: '/', message: 'Screenplay handoff must be a JSON object.' }] };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.formatVersion !== HANDOFF_FORMAT_VERSION) {
    errors.push({
      path: '/formatVersion',
      message: `Expected formatVersion ${HANDOFF_FORMAT_VERSION}, got ${JSON.stringify(obj.formatVersion)}.`,
    });
  }
  for (const field of ['storyboardId', 'title', 'generatedAt'] as const) {
    if (typeof obj[field] !== 'string' || (obj[field] as string).trim().length === 0) {
      errors.push({ path: `/${field}`, message: `Field "${field}" must be a non-empty string.` });
    }
  }
  if (!obj.readiness || typeof obj.readiness !== 'object') {
    errors.push({ path: '/readiness', message: 'Field "readiness" must be an object.' });
  }
  if (!obj.tableRead || typeof obj.tableRead !== 'object') {
    errors.push({ path: '/tableRead', message: 'Field "tableRead" must be an object.' });
  }
  if (!Array.isArray(obj.beats)) {
    errors.push({ path: '/beats', message: 'Field "beats" must be an array.' });
  } else {
    obj.beats.forEach((b, idx) => {
      if (!b || typeof b !== 'object' || Array.isArray(b)) {
        errors.push({ path: `/beats/${idx}`, message: 'Beat must be an object.' });
        return;
      }
      const beat = b as Record<string, unknown>;
      if (typeof beat.frameId !== 'string' || beat.frameId.trim().length === 0) {
        errors.push({ path: `/beats/${idx}/frameId`, message: 'Beat frameId must be a non-empty string.' });
      }
      if (typeof beat.title !== 'string' || beat.title.trim().length === 0) {
        errors.push({ path: `/beats/${idx}/title`, message: 'Beat title must be a non-empty string.' });
      }
      if (!Array.isArray(beat.dialogueBlocks)) {
        errors.push({ path: `/beats/${idx}/dialogueBlocks`, message: 'Beat dialogueBlocks must be an array.' });
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

export function serializeScreenplayHandoffJson(handoff: ScreenplayHandoff): string {
  return JSON.stringify(handoff, null, 2);
}

/** Render a human-readable Markdown Table-Read Brief from a C4 ScreenplayHandoff. */
export function generateScreenplayMarkdown(handoff: ScreenplayHandoff): string {
  const lines: string[] = [];
  lines.push(`# ${escapeMarkdownInline(handoff.title)} — Screenplay Table-Read Brief`);
  lines.push('');
  if (handoff.description) {
    lines.push(escapeMarkdownInline(handoff.description));
    lines.push('');
  }

  lines.push('## Table-Read Summary');
  lines.push('');
  lines.push(`- **Status:** ${TABLE_READ_LEVEL_LABELS[handoff.tableRead.level]} — ${escapeMarkdownInline(handoff.tableRead.summary)}`);
  lines.push(`- **Estimated Length:** ${handoff.tableRead.formattedLength} (~${handoff.tableRead.estimatedRuntimeMinutes} min)`);
  lines.push(`- **Beat Readiness:** ${handoff.readiness.ready}/${handoff.readiness.total} SPEC · ${handoff.readiness.partial} partial · ${handoff.readiness.draft} draft · ${handoff.readiness.blocked} blocked`);
  if (handoff.tableRead.actRollups.length > 0) {
    const acts = handoff.tableRead.actRollups
      .map(a => `${a.act === 0 ? 'Unassigned' : `Act ${a.act}`}: ${a.formattedPages}p (${a.frameCount} beats)`)
      .join(' · ');
    lines.push(`- **Acts:** ${acts}`);
  }
  if (handoff.tableRead.dialogueDistribution.length > 0) {
    const topSpeakers = handoff.tableRead.dialogueDistribution
      .slice(0, 6)
      .map(s => `${escapeMarkdownInline(s.speaker)} (${s.lineCount} lines / ${s.wordCount} words)`)
      .join(', ');
    lines.push(`- **Speaking Roster:** ${topSpeakers}`);
  }
  lines.push('');

  lines.push('## Ordered Scene & Beat Sheet');
  lines.push('');
  for (const beat of handoff.beats) {
    const eighthsTag = beat.pageEighths ? ` · ${formatPageEighths(beat.pageEighths)}p` : '';
    const actTag = beat.act ? ` · Act ${beat.act}` : '';
    lines.push(`### ${beat.order}. ${escapeMarkdownInline(beat.title)} (${humanizeFrameType(beat.type)}${actTag}${eighthsTag} · ${BEAT_STATUS_LABELS[beat.status]})`);
    lines.push('');
    if (beat.slugline) {
      lines.push(`**Slugline:** \`${escapeMarkdownInline(beat.slugline)}\``);
    }
    if (beat.dramaticGoal) lines.push(`- **Goal:** ${escapeMarkdownInline(beat.dramaticGoal)}`);
    if (beat.conflict) lines.push(`- **Conflict:** ${escapeMarkdownInline(beat.conflict)}`);
    if (beat.turn) lines.push(`- **Turn:** ${escapeMarkdownInline(beat.turn)}`);
    if (beat.characters.length > 0) {
      lines.push(`- **Characters:** ${beat.characters.map(escapeMarkdownInline).join(', ')}`);
    }
    if (beat.actionLines.length > 0) {
      lines.push('');
      lines.push('**Action:**');
      for (const a of beat.actionLines) {
        lines.push(`- ${escapeMarkdownInline(a)}`);
      }
    }
    if (beat.dialogueBlocks.length > 0) {
      lines.push('');
      lines.push('**Dialogue:**');
      for (const d of beat.dialogueBlocks) {
        const dualTag = d.dual ? ' [DUAL]' : '';
        const paren = d.parenthetical ? ` (${escapeMarkdownInline(d.parenthetical)})` : '';
        lines.push(`- **${escapeMarkdownInline(d.speaker)}${dualTag}**${paren}: ${d.lines.map(escapeMarkdownInline).join(' / ')}`);
      }
    }
    if (beat.outgoing.length > 0) {
      lines.push('');
      lines.push('**Links:**');
      for (const edge of beat.outgoing) {
        const lbl = edge.label ? ` — ${escapeMarkdownInline(edge.label)}` : '';
        lines.push(`- ${humanizeConnectionType(edge.type)} → ${escapeMarkdownInline(edge.targetTitle)}${lbl}`);
      }
    }
    if (beat.missing.length > 0) {
      lines.push('');
      lines.push(`**Open Items:** ${beat.missing.map(humanizeMissingReason).join('; ')}`);
    }
    if (beat.implementationChecklist.length > 0) {
      lines.push('');
      lines.push('**Checklist:**');
      for (const item of beat.implementationChecklist) {
        lines.push(`- [ ] ${escapeMarkdownInline(item)}`);
      }
    }
    if (beat.testCriteria.length > 0) {
      lines.push('');
      lines.push('**Test Criteria:**');
      for (const item of beat.testCriteria) {
        lines.push(`- [ ] ${escapeMarkdownInline(item)}`);
      }
    }
    if (beat.annotations.length > 0) {
      lines.push('');
      lines.push('**Notes:**');
      for (const ann of beat.annotations) {
        lines.push(`- *${humanizeAnnotationType(ann.type)}:* ${escapeMarkdownInline(ann.text)}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

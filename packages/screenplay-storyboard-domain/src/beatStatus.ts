// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / beatStatus.ts ────────────────────────────

import type { ScreenplayFrameContent, ScreenplayFrameType, Storyboard, StoryboardFrame } from './schema';
import type { ScreenplayMissingReason } from './labels';
import { isValidSlugline, normalizeSpeakerName } from './validate';

export type ScreenplayBeatStatusLevel = 'ready' | 'partial' | 'draft' | 'blocked';

export const BLOCKING_REASONS: ReadonlySet<ScreenplayMissingReason> = new Set([
  'missing_slugline',
  'invalid_slugline',
  'missing_conflict',
  'missing_turn',
  'missing_dialogue',
  'unlisted_speaker',
  'orphan_dual_dialogue',
]);

export interface ScreenplayBeatStatus {
  readonly level: ScreenplayBeatStatusLevel;
  readonly missing: ScreenplayMissingReason[];
  readonly readyFraction: number;
}

export interface ScreenplayReadinessSummary {
  readonly total: number;
  readonly ready: number;
  readonly partial: number;
  readonly draft: number;
  readonly blocked: number;
  readonly readyFraction: number;
}

const SLUGLINE_TYPES = new Set<ScreenplayFrameType>(['cold_open', 'scene', 'set_piece']);
const TURN_CONFLICT_TYPES = new Set<ScreenplayFrameType>(['scene', 'beat', 'act_break', 'set_piece']);

function hasText(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

export function getScreenplayBeatStatus(frame: StoryboardFrame): ScreenplayBeatStatus {
  const content = (frame?.content ?? {}) as ScreenplayFrameContent;
  const type = frame.type;
  const missing: ScreenplayMissingReason[] = [];

  if (SLUGLINE_TYPES.has(type)) {
    if (!hasText(content.slugline)) missing.push('missing_slugline');
    else if (!isValidSlugline(content.slugline)) missing.push('invalid_slugline');
  } else if (hasText(content.slugline) && !isValidSlugline(content.slugline)) {
    missing.push('invalid_slugline');
  }

  if (TURN_CONFLICT_TYPES.has(type)) {
    if (!hasText(content.conflict)) missing.push('missing_conflict');
    if (!hasText(content.turn)) missing.push('missing_turn');
  }

  const blocks = Array.isArray(content.dialogueBlocks) ? content.dialogueBlocks : [];
  if (type === 'dialogue_exchange') {
    const validBlocks = blocks.filter(
      b => b && hasText(b.speaker) && Array.isArray(b.lines) && b.lines.some(hasText),
    );
    if (validBlocks.length === 0) missing.push('missing_dialogue');
  }

  if (blocks.length > 0) {
    if (blocks[0]?.dual === true) missing.push('orphan_dual_dialogue');
    const roster = Array.isArray(content.characters)
      ? new Set(content.characters.filter(hasText).map(normalizeSpeakerName))
      : null;
    if (roster && roster.size > 0) {
      const unlisted = blocks.some(
        b => b && hasText(b.speaker) && !roster.has(normalizeSpeakerName(b.speaker)),
      );
      if (unlisted) missing.push('unlisted_speaker');
    }
  }

  // Non-blocking completeness checks
  if (!hasText(content.dramaticGoal)) missing.push('missing_dramatic_goal');
  if (typeof content.pageEighths !== 'number' || content.pageEighths < 1) {
    missing.push('missing_page_eighths');
  }
  if (!Array.isArray(content.implementationChecklist) || content.implementationChecklist.length === 0) {
    missing.push('missing_checklist');
  }
  if (!Array.isArray(content.testCriteria) || content.testCriteria.length === 0) {
    missing.push('missing_test_criteria');
  }

  const hasBlocker = missing.some(r => BLOCKING_REASONS.has(r));
  const totalChecks = 6;
  const completed = Math.max(0, totalChecks - missing.length);
  const readyFraction = Math.round((completed / totalChecks) * 100) / 100;

  let level: ScreenplayBeatStatusLevel;
  if (hasBlocker) {
    level = 'blocked';
  } else if (missing.length === 0) {
    level = 'ready';
  } else if (missing.length >= 3) {
    level = 'draft';
  } else {
    level = 'partial';
  }

  return { level, missing, readyFraction };
}

export function getScreenplayReadiness(storyboard: Storyboard): ScreenplayReadinessSummary {
  const frames = Array.isArray(storyboard?.frames) ? storyboard.frames : [];
  let ready = 0;
  let partial = 0;
  let draft = 0;
  let blocked = 0;

  for (const f of frames) {
    const status = getScreenplayBeatStatus(f);
    if (status.level === 'ready') ready += 1;
    else if (status.level === 'partial') partial += 1;
    else if (status.level === 'draft') draft += 1;
    else blocked += 1;
  }

  const total = frames.length;
  const readyFraction = total === 0 ? 0 : Math.round((ready / total) * 100) / 100;
  return { total, ready, partial, draft, blocked, readyFraction };
}

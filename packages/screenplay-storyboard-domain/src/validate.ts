// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / validate.ts ──────────────────────────────
//
// No-throw screenplay domain validator. Composes @storyboard-os/core structural
// validation with screenplay invariants:
//   - Slugline presence & valid INT./EXT./INT./EXT./EXT./INT./I/E. prefix
//   - Dramatic conflict & turn on scenes, beats, act breaks, and set pieces
//   - Non-empty dialogue blocks on dialogue_exchange frames
//   - Unlisted speaker detection against frame.content.characters
//   - Dual-dialogue pairing (no orphan dual block at index 0)
//   - Positive integer industry 1/8th-page estimates (1..240)
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  validateStoryboard,
  type StoryboardValidationError,
  type StoryboardValidationResult,
} from '@storyboard-os/core';
import type { ScreenplayFrameContent, ScreenplayFrameType, Storyboard } from './schema';

export type { StoryboardValidationError, StoryboardValidationResult };
export { validateStoryboard };

const SLUGLINE_PREFIXES = [
  'INT./EXT. ',
  'EXT./INT. ',
  'INT/EXT ',
  'EXT/INT ',
  'I/E. ',
  'I/E ',
  'INT. ',
  'EXT. ',
  'INT ',
  'EXT ',
] as const;

const SLUGLINE_REQUIRED_TYPES = new Set<ScreenplayFrameType>([
  'cold_open',
  'scene',
  'set_piece',
]);

const CONFLICT_TURN_REQUIRED_TYPES = new Set<ScreenplayFrameType>([
  'scene',
  'beat',
  'act_break',
  'set_piece',
]);

const MAX_PAGE_EIGHTHS = 240;

function hasText(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

/**
 * Strip parenthetical extensions like `(V.O.)`, `(O.S.)`, `(CONT'D)` from a
 * speaker cue using linear string scanning (no polynomial regex).
 */
export function normalizeSpeakerName(speaker: string): string {
  const trimmed = speaker.trim();
  const parenIdx = trimmed.indexOf('(');
  const base = parenIdx >= 0 ? trimmed.slice(0, parenIdx) : trimmed;
  return base.trim().toUpperCase();
}

/** Linear-time check that a slugline starts with a recognized scene-heading prefix. */
export function isValidSlugline(slugline: string): boolean {
  const upper = slugline.trim().toUpperCase();
  if (upper.length < 5) return false;
  for (const prefix of SLUGLINE_PREFIXES) {
    if (upper.startsWith(prefix) && upper.slice(prefix.length).trim().length > 0) {
      return true;
    }
  }
  return false;
}

/** Pure, no-throw validation for screenplay storyboards. */
export function validateScreenplayStoryboard(
  storyboard: Storyboard,
): StoryboardValidationResult {
  const base = validateStoryboard(storyboard);
  const errors: StoryboardValidationError[] = [...base.errors];

  if (!Array.isArray(storyboard?.frames)) {
    return { valid: errors.length === 0, errors };
  }

  for (const frame of storyboard.frames) {
    if (frame == null || typeof frame !== 'object' || Array.isArray(frame)) continue;

    const rawContent: unknown = frame.content;
    if (rawContent == null || typeof rawContent !== 'object' || Array.isArray(rawContent)) {
      const frameId = typeof frame.id === 'string' ? frame.id : undefined;
      errors.push({
        code: 'SCREENPLAY_MISSING_CONTENT',
        message: `Frame "${frameId ?? '(unknown id)'}" has null or non-object content.`,
        frameId,
      });
      continue;
    }

    const content = rawContent as ScreenplayFrameContent;
    const type = frame.type as ScreenplayFrameType;

    // 1. Slugline checks
    if (SLUGLINE_REQUIRED_TYPES.has(type)) {
      if (!hasText(content.slugline)) {
        errors.push({
          code: 'SCREENPLAY_MISSING_SLUGLINE',
          message: `${type} frame "${frame.id}" must define a scene slugline (e.g. INT. OFFICE - NIGHT).`,
          frameId: frame.id,
        });
      } else if (!isValidSlugline(content.slugline)) {
        errors.push({
          code: 'SCREENPLAY_INVALID_SLUGLINE',
          message: `Frame "${frame.id}" has invalid slugline "${content.slugline}" (expected INT., EXT., INT./EXT., or I/E. prefix).`,
          frameId: frame.id,
        });
      }
    } else if (hasText(content.slugline) && !isValidSlugline(content.slugline)) {
      errors.push({
        code: 'SCREENPLAY_INVALID_SLUGLINE',
        message: `Frame "${frame.id}" has invalid slugline "${content.slugline}".`,
        frameId: frame.id,
      });
    }

    // 2. Conflict & turn checks
    if (CONFLICT_TURN_REQUIRED_TYPES.has(type)) {
      if (!hasText(content.conflict) || !hasText(content.turn)) {
        errors.push({
          code: 'SCREENPLAY_MISSING_CONFLICT_OR_TURN',
          message: `${type} frame "${frame.id}" must specify both conflict and dramatic turn.`,
          frameId: frame.id,
        });
      }
    }

    // 3. Dialogue exchange completeness, unlisted speakers & dual dialogue pairing
    const blocks = Array.isArray(content.dialogueBlocks) ? content.dialogueBlocks : [];
    const nonEmptyBlocks = blocks.filter(
      b => b && hasText(b.speaker) && Array.isArray(b.lines) && b.lines.some(l => hasText(l)),
    );

    if (type === 'dialogue_exchange' && nonEmptyBlocks.length === 0) {
      errors.push({
        code: 'SCREENPLAY_EMPTY_DIALOGUE_EXCHANGE',
        message: `dialogue_exchange frame "${frame.id}" must include at least one dialogue block with spoken lines.`,
        frameId: frame.id,
      });
    }

    const roster = Array.isArray(content.characters)
      ? new Set(content.characters.filter(hasText).map(c => normalizeSpeakerName(c)))
      : null;

    blocks.forEach((block, idx) => {
      if (!block) return;
      if (block.dual === true && idx === 0) {
        errors.push({
          code: 'SCREENPLAY_ORPHAN_DUAL_DIALOGUE',
          message: `Frame "${frame.id}" marks dialogueBlocks[0] as dual without a preceding dialogue block.`,
          frameId: frame.id,
        });
      }
      if (roster && roster.size > 0 && hasText(block.speaker)) {
        const speakerNorm = normalizeSpeakerName(block.speaker);
        if (!roster.has(speakerNorm)) {
          errors.push({
            code: 'SCREENPLAY_UNLISTED_SPEAKER',
            message: `Frame "${frame.id}" dialogue speaker "${block.speaker}" is not listed in frame.content.characters.`,
            frameId: frame.id,
          });
        }
      }
    });

    // 4. Page eighths range check
    if (content.pageEighths !== undefined) {
      if (
        typeof content.pageEighths !== 'number' ||
        !Number.isInteger(content.pageEighths) ||
        content.pageEighths < 1 ||
        content.pageEighths > MAX_PAGE_EIGHTHS
      ) {
        errors.push({
          code: 'SCREENPLAY_INVALID_PAGE_EIGHTHS',
          message: `Frame "${frame.id}" pageEighths must be an integer between 1 and ${MAX_PAGE_EIGHTHS}.`,
          frameId: frame.id,
        });
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

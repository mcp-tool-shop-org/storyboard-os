// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-domain / compileFountain.ts ──────────────────────────────────
//
// Post-C4 Fountain 1.1 screenplay compiler.
// Compiles strictly from a schema-validated `ScreenplayHandoff` (formatVersion: 1):
//   - Title page key/value block
//   - Forced scene headings (`.`) when slugline lacks auto-heading prefix
//   - Forced action (`!`) when action text mimics Fountain syntax tokens
//   - Forced character cues (`@`) when speaker contains lowercase letters
//   - Dual dialogue (`^`) on paired blocks
//   - Safe boneyard (`/*` `*/`) and note (`[[` `]]`) delimiter escaping
//   - Optional structured `includeC4Boneyard` provenance metadata
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  CompileFidelityNotice,
  CompileGateOptions,
  CompileResult,
} from '@storyboard-os/core';
import { gateScreenplayHandoff } from './compileGate';
import { formatPageEighths } from './labels';

export interface FountainCompileOptions extends CompileGateOptions {
  /** Author credit for Title Page (optional). */
  readonly author?: string;
  /** Embed C4 Storyboard OS provenance metadata inside Fountain boneyards. Default: false. */
  readonly includeC4Boneyard?: boolean;
  /** Append `#sceneNumber#` markers onto scene headings when present. Default: true. */
  readonly includeSceneNumbers?: boolean;
  /** Emit `= synopsis` lines from beat summaries. Default: false. */
  readonly includeSynopsis?: boolean;
}

const AUTO_HEADING_PREFIXES = [
  'INT./EXT. ',
  'EXT./INT. ',
  'INT/EXT ',
  'EXT/INT ',
  'I/E. ',
  'I/E ',
  'INT. ',
  'EXT. ',
  'EST. ',
  'INT ',
  'EXT ',
  'EST ',
] as const;

// Neutralize Fountain boneyard (`/*` / `*/`) and note (`[[` / `]]`) delimiters cleanly
// using a single-pass O(N) scan so consecutive runs like `[[[` or `/*/*/` can never
// re-form a delimiter pair across replacement boundaries.
export function escapeFountainDelimiters(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let out = '';
  let prev = '';
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (
      (prev === '/' && ch === '*') ||
      (prev === '*' && ch === '/') ||
      (prev === '[' && ch === '[') ||
      (prev === ']' && ch === ']')
    ) {
      out += ' ';
    }
    out += ch;
    prev = ch;
  }
  return out;
}

function sanitizeSingleLine(text: string): string {
  return escapeFountainDelimiters(text).replace(/\n+/g, ' ').trim();
}

function isAutoSceneHeading(line: string): boolean {
  const upper = line.toUpperCase();
  for (const prefix of AUTO_HEADING_PREFIXES) {
    if (upper.startsWith(prefix)) return true;
  }
  return false;
}

function looksLikeFountainSyntaxTrap(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  const first = trimmed[0];
  if (first === '.' || first === '!' || first === '@' || first === '~' || first === '>' || first === '#' || first === '=') {
    return true;
  }
  if (isAutoSceneHeading(trimmed)) return true;
  // All-uppercase line could be misinterpreted as Character cue or Transition
  const hasLetter = /[A-Za-z]/.test(trimmed);
  if (hasLetter && trimmed === trimmed.toUpperCase()) return true;
  return false;
}

function formatSceneHeading(slugline: string, sceneNumber: string | undefined, includeSceneNumbers: boolean): string {
  const clean = sanitizeSingleLine(slugline).toUpperCase();
  const base = isAutoSceneHeading(clean) ? clean : `.${clean}`;
  if (includeSceneNumbers && sceneNumber && sceneNumber.trim().length > 0) {
    const cleanNum = sanitizeSingleLine(sceneNumber).replace(/#/g, '');
    if (cleanNum.length > 0) return `${base} #${cleanNum}#`;
  }
  return base;
}

function formatActionLine(raw: string): string {
  const clean = sanitizeSingleLine(raw);
  if (!clean) return '';
  return looksLikeFountainSyntaxTrap(clean) ? `!${clean}` : clean;
}

function stripOuterParens(raw: string): string {
  let start = 0;
  let end = raw.length;
  while (start < end && raw[start] === '(') start += 1;
  while (end > start && raw[end - 1] === ')') end -= 1;
  return raw.slice(start, end).trim();
}

function formatCharacterCue(speaker: string, isDual: boolean): string {
  const clean = sanitizeSingleLine(speaker);
  const needsForce = /[a-z]/.test(clean) || clean.startsWith('@');
  let start = 0;
  while (start < clean.length && clean[start] === '@') start += 1;
  const base = needsForce ? `@${clean.slice(start)}` : clean;
  return isDual ? `${base} ^` : base;
}

function formatTransition(raw: string): string {
  const clean = sanitizeSingleLine(raw).toUpperCase();
  if (clean.endsWith('TO:')) return clean;
  return `> ${clean}`;
}

/**
 * Compile a schema-valid C4 `ScreenplayHandoff` (`formatVersion: 1`) into a
 * Fountain 1.1 plain-text screenplay document. Never throws.
 */
export function compileScreenplayToFountain(
  input: unknown,
  options?: FountainCompileOptions,
): CompileResult<string> {
  const gate = gateScreenplayHandoff(input, options);
  if (!gate.ok) {
    return { ok: false, issues: gate.issues };
  }

  const handoff = gate.handoff;
  const includeBoneyard = options?.includeC4Boneyard ?? false;
  const includeSceneNumbers = options?.includeSceneNumbers ?? true;
  const includeSynopsis = options?.includeSynopsis ?? false;
  const notices: CompileFidelityNotice[] = [];

  const out: string[] = [];

  // Title page
  out.push(`Title: ${sanitizeSingleLine(handoff.title)}`);
  if (options?.author && options.author.trim().length > 0) {
    out.push('Credit: Written by');
    out.push(`Author: ${sanitizeSingleLine(options.author)}`);
  }
  if (handoff.description && handoff.description.trim().length > 0) {
    out.push(`Notes: ${sanitizeSingleLine(handoff.description)}`);
  }
  out.push(`Draft date: ${sanitizeSingleLine(handoff.generatedAt.slice(0, 10))}`);
  out.push('');

  if (includeBoneyard) {
    out.push('/*');
    out.push(`STORYBOARD-OS C4 HANDOFF: ${sanitizeSingleLine(handoff.storyboardId)}`);
    out.push(`LENGTH: ${sanitizeSingleLine(handoff.tableRead.formattedLength)} (~${handoff.tableRead.estimatedRuntimeMinutes} min)`);
    out.push('*/');
    out.push('');
  }

  let hasDroppedGraphEdges = false;
  let hasDroppedChecklist = false;

  for (const beat of handoff.beats) {
    if (beat.outgoing.length > 0) hasDroppedGraphEdges = true;
    if (beat.implementationChecklist.length > 0 || beat.testCriteria.length > 0) {
      hasDroppedChecklist = true;
    }

    if (includeBoneyard) {
      const eighthsNote = beat.pageEighths ? ` · ${formatPageEighths(beat.pageEighths)}p` : '';
      const actNote = beat.act ? ` · Act ${beat.act}` : '';
      out.push(`/* BEAT ${beat.order} [${sanitizeSingleLine(beat.frameId)}] ${sanitizeSingleLine(beat.type)}${actNote}${eighthsNote} */`);
    }

    // Scene heading (or forced section heading for non-slugline beats)
    if (beat.slugline && beat.slugline.trim().length > 0) {
      out.push(formatSceneHeading(beat.slugline, beat.sceneNumber, includeSceneNumbers));
    } else {
      out.push(`.${sanitizeSingleLine(beat.title).toUpperCase()}`);
      notices.push({
        kind: 'approximated',
        code: 'FOUNTAIN_FORCED_NON_SLUGLINE_HEADING',
        path: `/beats/${beat.frameId}`,
        message: `Beat "${beat.frameId}" had no slugline; emitted forced Fountain heading from title.`,
      });
    }

    if (includeSynopsis && beat.summary && beat.summary.trim().length > 0) {
      out.push(`= ${sanitizeSingleLine(beat.summary)}`);
    }

    out.push('');

    // Action paragraphs
    for (const rawAction of beat.actionLines) {
      const formatted = formatActionLine(rawAction);
      if (formatted) {
        out.push(formatted);
        out.push('');
      }
    }

    // Fallback action line from dramaticGoal if beat has neither action nor dialogue
    if (beat.actionLines.length === 0 && beat.dialogueBlocks.length === 0 && beat.dramaticGoal) {
      const goalAction = formatActionLine(beat.dramaticGoal);
      if (goalAction) {
        out.push(goalAction);
        out.push('');
      }
    }

    // Dialogue blocks (supporting dual dialogue `^`)
    beat.dialogueBlocks.forEach((block, idx) => {
      const cleanSpeaker = sanitizeSingleLine(block.speaker);
      const cleanLines = block.lines.map(sanitizeSingleLine).filter(Boolean);
      if (!cleanSpeaker || cleanLines.length === 0) return;

      const isDual = block.dual === true && idx > 0;
      out.push(formatCharacterCue(cleanSpeaker, isDual));
      if (block.parenthetical && block.parenthetical.trim().length > 0) {
        const cleanParen = stripOuterParens(sanitizeSingleLine(block.parenthetical));
        if (cleanParen) out.push(`(${cleanParen})`);
      }
      for (const line of cleanLines) {
        out.push(line);
      }
      out.push('');
    });

    if (beat.transitionOut && beat.transitionOut.trim().length > 0) {
      out.push(formatTransition(beat.transitionOut));
      out.push('');
    }
  }

  if (hasDroppedGraphEdges) {
    notices.push({
      kind: 'dropped',
      code: 'FOUNTAIN_GRAPH_EDGES_DROPPED',
      path: '/beats',
      message: 'Non-linear storyboard graph connections (setup/payoff, callback, parallel) cannot be encoded in flat Fountain 1.1.',
    });
  }
  if (hasDroppedChecklist) {
    notices.push({
      kind: 'dropped',
      code: 'FOUNTAIN_CHECKLIST_DROPPED',
      path: '/beats',
      message: 'Rewrite checklists and table-read test criteria are omitted from Fountain script text.',
    });
  }

  const artifact = `${out.join('\n').trimEnd()}\n`;
  return {
    ok: true,
    artifact,
    fidelity: {
      lossless: notices.length === 0,
      notices,
    },
  };
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / tableReadSignals.ts ──────────────────────
//
// Table-Read Readiness & Pacing Signal Layer:
//   - BLOCKED on unearned payoffs or blocked beats
//   - AT RISK on open setups, 0-eighths scenes, wallpaper characters,
//     >20-line speeches, or partial beats
//   - Act-by-act page-eighths rollups + total runtime estimate (1 min / page)
//   - Speaker dialogue line & word distribution
//
// ─────────────────────────────────────────────────────────────────────────────

import type { ScreenplayFrameContent, ScreenplayFrameType, Storyboard } from './schema';
import { getScreenplayBeatStatus } from './beatStatus';
import { formatPageEighths } from './labels';
import { normalizeSpeakerName } from './validate';

export type TableReadReadinessLevel = 'ready' | 'at_risk' | 'blocked' | 'draft';

export interface ScreenplayActRollup {
  readonly act: number;
  readonly frameCount: number;
  readonly pageEighths: number;
  readonly formattedPages: string;
}

export interface ScreenplaySpeakerStats {
  readonly speaker: string;
  readonly blockCount: number;
  readonly lineCount: number;
  readonly wordCount: number;
}

export interface ScreenplayTableReadSignals {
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

export const LONG_SPEECH_LINE_THRESHOLD = 20;
const SCENE_TIMING_TYPES = new Set<ScreenplayFrameType>(['cold_open', 'scene', 'set_piece']);

export function getScreenplayTableReadSignals(storyboard: Storyboard): ScreenplayTableReadSignals {
  const frames = Array.isArray(storyboard?.frames) ? storyboard.frames : [];
  const connections = Array.isArray(storyboard?.connections) ? storyboard.connections : [];

  if (frames.length === 0) {
    return {
      level: 'draft',
      summary: 'Screenplay has no beats — add scenes before running table-read checks',
      totalPageEighths: 0,
      formattedLength: '0/8 pages',
      estimatedRuntimeMinutes: 0,
      actRollups: [],
      dialogueDistribution: [],
      blockedFrameIds: [],
      unearnedPayoffFrameIds: [],
      openSetupFrameIds: [],
      zeroEighthsSceneIds: [],
      wallpaperCharacters: [],
      longSpeechFrameIds: [],
    };
  }

  const frameById = new Map(frames.map(f => [f.id, f]));
  const blockedFrameIds: string[] = [];
  const zeroEighthsSceneIds: string[] = [];
  const longSpeechFrameIds: string[] = [];
  let partialCount = 0;
  let draftCount = 0;
  let readyCount = 0;
  let totalPageEighths = 0;

  // Act rollup buckets
  const actMap = new Map<number, { frameCount: number; pageEighths: number }>();

  // Character appearances & dialogue distribution
  const characterAppearances = new Map<string, number>();
  const speakerStatsMap = new Map<string, { blockCount: number; lineCount: number; wordCount: number }>();

  // Setup/payoff tags
  const setupTagOwners = new Map<string, string[]>();
  const payoffTagConsumers = new Map<string, string[]>();

  for (const frame of frames) {
    const content = (frame.content ?? {}) as ScreenplayFrameContent;
    const status = getScreenplayBeatStatus(frame);

    if (status.level === 'blocked') blockedFrameIds.push(frame.id);
    else if (status.level === 'partial') partialCount += 1;
    else if (status.level === 'draft') draftCount += 1;
    else readyCount += 1;

    const eighths =
      typeof content.pageEighths === 'number' && Number.isFinite(content.pageEighths) && content.pageEighths > 0
        ? Math.round(content.pageEighths)
        : 0;
    totalPageEighths += eighths;

    if (SCENE_TIMING_TYPES.has(frame.type) && eighths === 0) {
      zeroEighthsSceneIds.push(frame.id);
    }

    const actNum = typeof content.act === 'number' ? content.act : 0;
    const actBucket = actMap.get(actNum) ?? { frameCount: 0, pageEighths: 0 };
    actBucket.frameCount += 1;
    actBucket.pageEighths += eighths;
    actMap.set(actNum, actBucket);

    // Characters & dialogue
    if (Array.isArray(content.characters)) {
      const uniqueOnFrame = new Set(
        content.characters.map(c => normalizeSpeakerName(c)).filter(Boolean),
      );
      for (const ch of uniqueOnFrame) {
        characterAppearances.set(ch, (characterAppearances.get(ch) ?? 0) + 1);
      }
    }

    let frameHasLongSpeech = false;
    if (Array.isArray(content.dialogueBlocks)) {
      for (const block of content.dialogueBlocks) {
        if (!block || typeof block.speaker !== 'string') continue;
        const speaker = normalizeSpeakerName(block.speaker);
        if (!speaker) continue;
        const lines = Array.isArray(block.lines)
          ? block.lines.filter(l => typeof l === 'string' && l.trim().length > 0)
          : [];
        if (lines.length > LONG_SPEECH_LINE_THRESHOLD) {
          frameHasLongSpeech = true;
        }
        const words = lines.reduce(
          (sum, line) => sum + line.trim().split(/\s+/).filter(Boolean).length,
          0,
        );
        const cur = speakerStatsMap.get(speaker) ?? { blockCount: 0, lineCount: 0, wordCount: 0 };
        cur.blockCount += 1;
        cur.lineCount += lines.length;
        cur.wordCount += words;
        speakerStatsMap.set(speaker, cur);
      }
    }
    if (frameHasLongSpeech) {
      longSpeechFrameIds.push(frame.id);
    }

    if (typeof content.setupTag === 'string' && content.setupTag.trim().length > 0) {
      const tag = content.setupTag.trim().toLowerCase();
      const owners = setupTagOwners.get(tag) ?? [];
      owners.push(frame.id);
      setupTagOwners.set(tag, owners);
    }
    if (Array.isArray(content.payoffTags)) {
      for (const rawTag of content.payoffTags) {
        if (typeof rawTag !== 'string' || rawTag.trim().length === 0) continue;
        const tag = rawTag.trim().toLowerCase();
        const consumers = payoffTagConsumers.get(tag) ?? [];
        consumers.push(frame.id);
        payoffTagConsumers.set(tag, consumers);
      }
    }
  }

  // Setup/Payoff cross-check via both tags and setup_payoff edges
  const blockedSet = new Set(blockedFrameIds);
  const setupEdgeSources = new Set<string>();
  const setupEdgeTargets = new Set<string>();
  const unearnedPayoffSet = new Set<string>();

  for (const conn of connections) {
    if (conn.type !== 'setup_payoff') continue;
    const src = frameById.get(conn.fromFrameId);
    const dst = frameById.get(conn.toFrameId);
    if (!src || !dst) continue;
    setupEdgeSources.add(src.id);
    setupEdgeTargets.add(dst.id);
    // If setup beat itself is blocked, the payoff beat is unearned.
    if (blockedSet.has(src.id)) {
      unearnedPayoffSet.add(dst.id);
    }
  }

  // Tag-based unearned payoffs (payoffTag without any matching setupTag or from a blocked setup)
  for (const [tag, consumerIds] of payoffTagConsumers.entries()) {
    const owners = setupTagOwners.get(tag) ?? [];
    if (owners.length === 0 || owners.every(id => blockedSet.has(id))) {
      for (const cid of consumerIds) unearnedPayoffSet.add(cid);
    }
  }

  // Tag-based open setups (setupTag declared without any payoffTag consumer OR outgoing setup_payoff edge)
  const openSetupSet = new Set<string>();
  for (const [tag, ownerIds] of setupTagOwners.entries()) {
    const consumers = payoffTagConsumers.get(tag) ?? [];
    if (consumers.length === 0) {
      for (const oid of ownerIds) {
        if (!setupEdgeSources.has(oid)) openSetupSet.add(oid);
      }
    }
  }

  // Wallpaper characters: appear in >=2 frames' rosters but have 0 spoken lines anywhere
  const wallpaperCharacters: string[] = [];
  for (const [name, appearances] of characterAppearances.entries()) {
    if (appearances >= 2 && (speakerStatsMap.get(name)?.lineCount ?? 0) === 0) {
      wallpaperCharacters.push(name);
    }
  }
  wallpaperCharacters.sort();

  const unearnedPayoffFrameIds = frames.map(f => f.id).filter(id => unearnedPayoffSet.has(id));
  const openSetupFrameIds = frames.map(f => f.id).filter(id => openSetupSet.has(id));

  const actRollups: ScreenplayActRollup[] = [...actMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([act, data]) => ({
      act,
      frameCount: data.frameCount,
      pageEighths: data.pageEighths,
      formattedPages: formatPageEighths(data.pageEighths),
    }));

  const dialogueDistribution: ScreenplaySpeakerStats[] = [...speakerStatsMap.entries()]
    .map(([speaker, stats]) => ({ speaker, ...stats }))
    .sort((a, b) => b.lineCount - a.lineCount || b.wordCount - a.wordCount || a.speaker.localeCompare(b.speaker));

  const formattedLength = `${formatPageEighths(totalPageEighths)} pages`;
  const estimatedRuntimeMinutes = Math.round((totalPageEighths / 8) * 10) / 10;

  let level: TableReadReadinessLevel;
  let summary: string;

  if (blockedFrameIds.length > 0 || unearnedPayoffFrameIds.length > 0) {
    level = 'blocked';
    const parts: string[] = [];
    if (blockedFrameIds.length > 0) {
      parts.push(`${blockedFrameIds.length} blocked ${blockedFrameIds.length === 1 ? 'beat' : 'beats'}`);
    }
    if (unearnedPayoffFrameIds.length > 0) {
      parts.push(`${unearnedPayoffFrameIds.length} unearned ${unearnedPayoffFrameIds.length === 1 ? 'payoff' : 'payoffs'}`);
    }
    summary = `Blocked — ${parts.join(', ')}`;
  } else if (
    openSetupFrameIds.length > 0 ||
    zeroEighthsSceneIds.length > 0 ||
    wallpaperCharacters.length > 0 ||
    longSpeechFrameIds.length > 0 ||
    partialCount > 0
  ) {
    level = 'at_risk';
    const risks: string[] = [];
    if (openSetupFrameIds.length > 0) risks.push(`${openSetupFrameIds.length} open setup${openSetupFrameIds.length === 1 ? '' : 's'}`);
    if (zeroEighthsSceneIds.length > 0) risks.push(`${zeroEighthsSceneIds.length} untimed scene${zeroEighthsSceneIds.length === 1 ? '' : 's'}`);
    if (wallpaperCharacters.length > 0) risks.push(`${wallpaperCharacters.length} wallpaper character${wallpaperCharacters.length === 1 ? '' : 's'}`);
    if (longSpeechFrameIds.length > 0) risks.push(`${longSpeechFrameIds.length} >20-line speech${longSpeechFrameIds.length === 1 ? '' : 'es'}`);
    if (partialCount > 0) risks.push(`${partialCount} partial beat${partialCount === 1 ? '' : 's'}`);
    summary = `At risk — ${risks.join(', ')}`;
  } else if (draftCount > frames.length / 2) {
    level = 'draft';
    summary = `Draft script — ${draftCount}/${frames.length} beats underspecified`;
  } else if (readyCount === frames.length) {
    level = 'ready';
    summary = `Table-read ready — ${formattedLength} (~${estimatedRuntimeMinutes} min)`;
  } else {
    level = 'ready';
    summary = `No table-read blockers — ${formattedLength}`;
  }

  return {
    level,
    summary,
    totalPageEighths,
    formattedLength,
    estimatedRuntimeMinutes,
    actRollups,
    dialogueDistribution,
    blockedFrameIds,
    unearnedPayoffFrameIds,
    openSetupFrameIds,
    zeroEighthsSceneIds,
    wallpaperCharacters,
    longSpeechFrameIds,
  };
}

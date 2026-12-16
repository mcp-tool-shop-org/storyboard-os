// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / frameSignals.ts ──────────────────────────
//
// C2 card glance surface helpers for Screenplay cards:
//   - Single-source `screenplayColors` derived from `@storyboard-os/core`
//   - One implementable card line (slugline or dramatic goal)
//   - Readiness, Act, and 1/8th-page badge chips
//
// ─────────────────────────────────────────────────────────────────────────────

import { statusColors } from '@storyboard-os/core';
import type { ScreenplayFrameContent, StoryboardFrame } from './schema';
import { getScreenplayBeatStatus, type ScreenplayBeatStatusLevel } from './beatStatus';
import { BEAT_STATUS_LABELS, formatPageEighths } from './labels';

export const screenplayColors = {
  ready:   statusColors.spec,
  partial: statusColors.partial,
  draft:   statusColors.draft,
  blocked: statusColors.blocked,
  accent:  statusColors.accent,
  state:   statusColors.state,
  amber:   '#F59E0B',
  teal:    '#14B8A6',
  rose:    '#F43F5E',
} as const;

export interface ScreenplayFrameBadge {
  readonly text: string;
  readonly color: string;
}

export interface ScreenplayFrameSignal {
  readonly status: ScreenplayBeatStatusLevel;
  readonly cardLine: string;
  readonly pageLabel: string | null;
  readonly actLabel: string | null;
  readonly speakerCount: number;
}

/** Single-line C2 card summary (preferring slugline, falling back to dramatic goal or summary). */
export function getScreenplayCardLine(frame: StoryboardFrame): string {
  const content = (frame?.content ?? {}) as ScreenplayFrameContent;
  const candidate =
    content.slugline?.trim() ||
    content.dramaticGoal?.trim() ||
    frame.summary?.trim() ||
    '';
  const firstLine = candidate.split(/\r?\n/)[0]?.trim() ?? '';
  return firstLine.length > 92 ? `${firstLine.slice(0, 89)}…` : firstLine;
}

export function getScreenplayFrameSignal(frame: StoryboardFrame): ScreenplayFrameSignal {
  const content = (frame?.content ?? {}) as ScreenplayFrameContent;
  const status = getScreenplayBeatStatus(frame).level;
  const pageLabel =
    typeof content.pageEighths === 'number' && content.pageEighths > 0
      ? `${formatPageEighths(content.pageEighths)}p`
      : null;
  const actLabel = typeof content.act === 'number' ? `ACT ${content.act}` : null;
  const speakerCount = Array.isArray(content.dialogueBlocks)
    ? new Set(content.dialogueBlocks.map(b => b.speaker.trim().toUpperCase()).filter(Boolean)).size
    : 0;

  return {
    status,
    cardLine: getScreenplayCardLine(frame),
    pageLabel,
    actLabel,
    speakerCount,
  };
}

export function getScreenplayFrameBadges(frame: StoryboardFrame): ScreenplayFrameBadge[] {
  const sig = getScreenplayFrameSignal(frame);
  const badges: ScreenplayFrameBadge[] = [
    { text: BEAT_STATUS_LABELS[sig.status], color: screenplayColors[sig.status] },
  ];
  if (sig.actLabel) {
    badges.push({ text: sig.actLabel, color: screenplayColors.state });
  }
  if (sig.pageLabel) {
    badges.push({ text: sig.pageLabel, color: screenplayColors.amber });
  }
  return badges;
}

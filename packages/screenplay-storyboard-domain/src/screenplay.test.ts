// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import {
  HANDOFF_FORMAT_VERSION,
  SCREENPLAY_HANDOFF_SCHEMA_ID,
  SCREENPLAY_TEMPLATES,
  VERSION,
  createScreenplayFromTemplate,
  formatPageEighths,
  generateScreenplayHandoff,
  generateScreenplayMarkdown,
  getScreenplayBeatStatus,
  getScreenplayCardLine,
  getScreenplayFrameBadges,
  getScreenplayFrameSignal,
  getScreenplayReadiness,
  getScreenplayTableReadSignals,
  getScreenplayTemplate,
  harbourLedgerDemoScreenplay,
  humanizeAnnotationType,
  humanizeConnectionType,
  humanizeFrameType,
  humanizeMissingReason,
  isValidSlugline,
  listPublishedScreenplays,
  normalizeSpeakerName,
  serializeScreenplayHandoffJson,
  validateScreenplayHandoff,
  validateScreenplayStoryboard,
  type Storyboard,
  type StoryboardFrame,
} from './index';

function makeFrame(overrides: Partial<StoryboardFrame> & { id: string }): StoryboardFrame {
  return {
    type: 'scene',
    title: overrides.id,
    summary: 'Beat summary',
    position: { x: 0, y: 0 },
    size: { width: 240, height: 148 },
    content: {
      slugline: 'INT. OFFICE - DAY',
      act: 1,
      pageEighths: 8,
      dramaticGoal: 'Win the argument',
      conflict: 'Boss refuses',
      turn: 'Clerk leaks the memo',
      characters: ['MARA'],
      dialogueBlocks: [{ speaker: 'MARA', lines: ['Look at the ledger.'] }],
      implementationChecklist: ['Confirm desk props'],
      testCriteria: ['Turn lands clearly'],
    },
    annotations: [],
    ...overrides,
  };
}

describe('@storyboard-os/screenplay-domain core contract', () => {
  it('exports runtime VERSION and validates flagship demo + all 3 Gold templates cleanly', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(SCREENPLAY_TEMPLATES).toHaveLength(3);
    expect(getScreenplayTemplate('three_act_feature')?.name).toContain('Three-Act');
    expect(() => createScreenplayFromTemplate('unknown' as never)).toThrow();

    const published = listPublishedScreenplays();
    expect(published).toHaveLength(4);
    expect(published[0].id).toBe(harbourLedgerDemoScreenplay.id);

    for (const board of published) {
      const val = validateScreenplayStoryboard(board);
      expect(val.valid, `${board.id}: ${val.errors.map(e => e.code).join(', ')}`).toBe(true);

      const tr = getScreenplayTableReadSignals(board);
      expect(tr.level).toBe('ready');
      expect(tr.totalPageEighths).toBeGreaterThan(0);
      expect(tr.actRollups.length).toBeGreaterThan(0);
      expect(tr.dialogueDistribution.length).toBeGreaterThan(0);

      const handoff = generateScreenplayHandoff(board);
      expect(handoff.formatVersion).toBe(HANDOFF_FORMAT_VERSION);
      expect(handoff.$schema).toBe(SCREENPLAY_HANDOFF_SCHEMA_ID);
      expect(validateScreenplayHandoff(handoff).valid).toBe(true);
      expect(validateScreenplayHandoff(JSON.parse(serializeScreenplayHandoffJson(handoff))).valid).toBe(true);

      const md = generateScreenplayMarkdown(handoff);
      expect(md).toContain('## Table-Read Summary');
      expect(md).toContain('## Ordered Scene & Beat Sheet');
    }
  });

  it('validates sluglines, speakers, dual dialogue, page eighths, and malformed inputs without throwing', () => {
    expect(isValidSlugline('INT. HARBOUR OFFICE - NIGHT')).toBe(true);
    expect(isValidSlugline('INT./EXT. FERRY - DAWN')).toBe(true);
    expect(isValidSlugline('I/E. BRIDGE - DAY')).toBe(true);
    expect(isValidSlugline('OFFICE')).toBe(false);
    expect(isValidSlugline('INT.')).toBe(false);
    expect(normalizeSpeakerName('Mara (V.O.)')).toBe('MARA');

    // Non-array frames or null content never throw
    expect(validateScreenplayStoryboard({ id: 'bad', title: 'Bad', frames: null as never, connections: [] }).valid).toBe(false);
    const nullContent: Storyboard = {
      id: 'nc',
      title: 'Null Content',
      frames: [{ ...makeFrame({ id: 'f0' }), content: null as never }],
      connections: [],
    };
    expect(validateScreenplayStoryboard(nullContent).errors.some(e => e.code === 'SCREENPLAY_MISSING_CONTENT')).toBe(true);

    const broken: Storyboard = {
      id: 'broken',
      title: 'Broken',
      frames: [
        makeFrame({ id: 's1', type: 'scene', content: { slugline: '', conflict: '', turn: '', pageEighths: 0 } }),
        makeFrame({ id: 's2', type: 'cold_open', content: { slugline: 'NOWHERE', pageEighths: 999 } }),
        makeFrame({ id: 'b1', type: 'beat', content: { slugline: 'BAD SLUG', conflict: 'x', turn: 'y' } }),
        makeFrame({ id: 'd1', type: 'dialogue_exchange', content: { dialogueBlocks: [] } }),
        makeFrame({
          id: 'd2',
          type: 'dialogue_exchange',
          content: {
            characters: ['MARA'],
            dialogueBlocks: [{ speaker: 'STRANGER', dual: true, lines: ['Hello'] }],
          },
        }),
      ],
      connections: [],
    };
    const res = validateScreenplayStoryboard(broken);
    expect(res.valid).toBe(false);
    const codes = new Set(res.errors.map(e => e.code));
    expect(codes.has('SCREENPLAY_MISSING_SLUGLINE')).toBe(true);
    expect(codes.has('SCREENPLAY_INVALID_SLUGLINE')).toBe(true);
    expect(codes.has('SCREENPLAY_MISSING_CONFLICT_OR_TURN')).toBe(true);
    expect(codes.has('SCREENPLAY_EMPTY_DIALOGUE_EXCHANGE')).toBe(true);
    expect(codes.has('SCREENPLAY_ORPHAN_DUAL_DIALOGUE')).toBe(true);
    expect(codes.has('SCREENPLAY_UNLISTED_SPEAKER')).toBe(true);
    expect(codes.has('SCREENPLAY_INVALID_PAGE_EIGHTHS')).toBe(true);
  });

  it('computes Table-Read signals for unearned payoffs, open setups, 0-eighths scenes, wallpaper characters, and >20-line speeches', () => {
    // Empty board -> draft
    expect(getScreenplayTableReadSignals({ id: 'e', title: 'Empty', frames: [], connections: [] }).level).toBe('draft');

    // Blocked by unearned payoff (payoffTag with missing setup) + blocked beat
    const unearnedBoard: Storyboard = {
      id: 'unearned',
      title: 'Unearned',
      frames: [
        makeFrame({ id: 'f1', type: 'scene', content: { slugline: 'INT. ROOM - DAY', conflict: 'x', turn: 'y', payoffTags: ['ghost-gun'], pageEighths: 8, dramaticGoal: 'g', implementationChecklist: ['c'], testCriteria: ['t'] } }),
        makeFrame({ id: 'f2', type: 'scene', content: { slugline: '', conflict: 'x', turn: 'y' } }),
      ],
      connections: [{ id: 'c1', fromFrameId: 'f2', toFrameId: 'f1', type: 'setup_payoff' }],
    };
    const blockedSig = getScreenplayTableReadSignals(unearnedBoard);
    expect(blockedSig.level).toBe('blocked');
    expect(blockedSig.unearnedPayoffFrameIds).toContain('f1');
    expect(blockedSig.blockedFrameIds).toContain('f2');

    // At-risk from open setup, 0-eighths scene, wallpaper character, and >20-line speech
    const longLines = Array.from({ length: 22 }, (_, i) => `Monologue line ${i + 1}.`);
    const riskyBoard: Storyboard = {
      id: 'risky',
      title: 'Risky',
      frames: [
        makeFrame({
          id: 'r1',
          type: 'scene',
          content: {
            slugline: 'INT. HALL - DAY',
            act: 1,
            dramaticGoal: 'Talk',
            conflict: 'Tension',
            turn: 'Reveal',
            setupTag: 'unpaid-prop',
            characters: ['MARA', 'SILENT GUARD'],
            dialogueBlocks: [{ speaker: 'MARA', lines: longLines }],
            implementationChecklist: ['a'],
            testCriteria: ['b'],
          },
        }),
        makeFrame({
          id: 'r2',
          type: 'scene',
          content: {
            slugline: 'EXT. COURTYARD - DAY',
            act: 2,
            pageEighths: 8,
            dramaticGoal: 'Walk',
            conflict: 'Rain',
            turn: 'Pivot',
            characters: ['MARA', 'SILENT GUARD'],
            dialogueBlocks: [{ speaker: 'MARA', lines: ['Short reply.'] }],
            implementationChecklist: ['a'],
            testCriteria: ['b'],
          },
        }),
      ],
      connections: [],
    };
    const riskSig = getScreenplayTableReadSignals(riskyBoard);
    expect(riskSig.level).toBe('at_risk');
    expect(riskSig.openSetupFrameIds).toContain('r1');
    expect(riskSig.zeroEighthsSceneIds).toContain('r1');
    expect(riskSig.wallpaperCharacters).toContain('SILENT GUARD');
    expect(riskSig.longSpeechFrameIds).toContain('r1');
  });

  it('formats page eighths, humanizes labels, computes C2 signals/badges, and validates malformed handoffs safely', () => {
    expect(formatPageEighths(0)).toBe('0/8');
    expect(formatPageEighths(5)).toBe('5/8');
    expect(formatPageEighths(8)).toBe('1');
    expect(formatPageEighths(12)).toBe('1 4/8');

    expect(humanizeFrameType('cold_open')).toBe('Cold Open');
    expect(humanizeFrameType('custom')).toBe('custom');
    expect(humanizeConnectionType('setup_payoff')).toBe('Setup → Payoff');
    expect(humanizeConnectionType('custom')).toBe('custom');
    expect(humanizeAnnotationType('writer_note')).toBe('Writer Note');
    expect(humanizeAnnotationType('custom')).toBe('custom');
    expect(humanizeMissingReason('missing_slugline')).toContain('slugline');

    const f = harbourLedgerDemoScreenplay.frames[0];
    expect(getScreenplayBeatStatus(f).level).toBe('ready');
    expect(getScreenplayReadiness(harbourLedgerDemoScreenplay).readyFraction).toBe(1);
    expect(getScreenplayFrameSignal(f).pageLabel).toBe('1 2/8p');
    expect(getScreenplayFrameBadges(f).length).toBeGreaterThanOrEqual(2);
    expect(getScreenplayCardLine({ ...f, content: { slugline: 'A'.repeat(120) } }).endsWith('…')).toBe(true);

    // Malformed handoff validation
    expect(validateScreenplayHandoff(null).valid).toBe(false);
    expect(validateScreenplayHandoff({ formatVersion: 99, beats: 'no' }).valid).toBe(false);
    expect(validateScreenplayHandoff({
      formatVersion: 1,
      storyboardId: 's1',
      title: 'T',
      generatedAt: '2026-01-01',
      readiness: {},
      tableRead: {},
      beats: [null, { frameId: '', title: '', dialogueBlocks: 'bad' }],
    }).valid).toBe(false);
  });

  it('covers draft/partial beat statuses, fallback card lines, and template createStoryboard()', () => {
    const created = SCREENPLAY_TEMPLATES[0].createStoryboard({ id: 'custom-1', title: 'Custom Feature' });
    expect(created.id).toBe('custom-1');
    expect(created.title).toBe('Custom Feature');

    // Draft & partial beat status levels + fallback card lines (no slugline, no act, no pageEighths)
    const draftBeat = makeFrame({
      id: 'draft-seq',
      type: 'sequence',
      summary: 'Fallback summary line',
      content: {},
    });
    expect(getScreenplayBeatStatus(draftBeat).level).toBe('draft');
    expect(getScreenplayCardLine(draftBeat)).toBe('Fallback summary line');
    expect(getScreenplayFrameSignal(draftBeat)).toMatchObject({ actLabel: null, pageLabel: null, speakerCount: 0 });
    expect(getScreenplayFrameBadges(draftBeat)).toHaveLength(1);

    const goalOnly = makeFrame({
      id: 'goal-only',
      type: 'montage',
      summary: '',
      content: { dramaticGoal: 'Push montage pace', pageEighths: 4, implementationChecklist: ['a'] },
    });
    expect(getScreenplayBeatStatus(goalOnly).level).toBe('partial');
    expect(getScreenplayCardLine(goalOnly)).toBe('Push montage pace');
    expect(getScreenplayCardLine({ ...goalOnly, content: {} })).toBe('');

    const invalidBeatSlug = makeFrame({
      id: 'bad-beat-slug',
      type: 'beat',
      content: { slugline: 'NOT A SLUG', conflict: 'x', turn: 'y' },
    });
    expect(getScreenplayBeatStatus(invalidBeatSlug).level).toBe('blocked');

    const draftBoard: Storyboard = {
      id: 'draft-board',
      title: 'Draft Script',
      frames: [draftBeat, { ...draftBeat, id: 'draft-2' }],
      connections: [],
    };
    expect(getScreenplayReadiness(draftBoard).draft).toBe(2);
    expect(getScreenplayTableReadSignals(draftBoard).level).toBe('draft');
    expect(getScreenplayReadiness({ id: 'empty', title: 'Empty', frames: [], connections: [] }).readyFraction).toBe(0);

    // Markdown generation with missing items, transitions, annotations, and dual dialogue
    const h = generateScreenplayHandoff({
      ...draftBoard,
      frames: [
        draftBeat,
        makeFrame({
          id: 'dual-f',
          type: 'dialogue_exchange',
          content: {
            slugline: 'INT. CABIN - NIGHT',
            act: 2,
            pageEighths: 8,
            dramaticGoal: 'Argue',
            characters: ['A', 'B'],
            dialogueBlocks: [
              { speaker: 'A', parenthetical: 'quietly', lines: ['Wait.'] },
              { speaker: 'B', dual: true, lines: ['No.'] },
            ],
            implementationChecklist: ['Rehearse'],
            testCriteria: ['Lands'],
          },
          annotations: [{ id: 'n1', type: 'actor_note', text: 'Overlap cleanly' }],
        }),
      ],
      connections: [{ id: 'c1', fromFrameId: 'draft-seq', toFrameId: 'dual-f', type: 'sequence' }],
    });
    const md = generateScreenplayMarkdown(h);
    expect(md).toContain('Open Items:');
    expect(md).toContain('[DUAL]');
    expect(md).toContain('Actor Note:');
  });
});

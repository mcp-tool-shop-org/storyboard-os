// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import type { StoryboardFrame } from './schema';
import {
  arrToLines,
  buildRpgBeatFormSnapshot,
  buildRpgBeatSavePayload,
  formatRpgAnnotations,
  linesToArr,
  parseRpgAnnotations,
  rpgBeatSnapshotsEqual,
  type RpgBeatFormSnapshot,
} from './beatEditForm';

function makeFrame(overrides?: Partial<StoryboardFrame>): StoryboardFrame {
  return {
    id: 'f-1',
    type: 'scene',
    title: 'Arrival at Gate',
    summary: 'Party reaches the tollhouse.',
    position: { x: 0, y: 0 },
    size: { width: 220, height: 140 },
    content: {
      designerNotes: 'Establish mood.',
      playerVisibleText: 'Rain slicks the cobbles.',
      stakes: 'Gate closes at dusk.',
      entryConditions: ['act == 1'],
      exitConditions: ['gate_passed == true'],
      stateChanges: ['visited_gate = true'],
      possibleOutcomes: ['Bribe guard', 'Sneak past'],
      involvedCharacters: ['Orvyn Kett'],
      involvedFactions: ['The Compact'],
      requiredAssets: ['gate_bg.png'],
      testCriteria: ['Gate dialogue opens'],
      implementationChecklist: ['Wire trigger volume'],
      authorOnlyNotes: ['Hidden key under barrel'],
    },
    annotations: [
      { id: 'ann-keep', type: 'timing', text: '5 minutes' },
      { id: 'ann-2', type: 'danger', text: 'Guard patrols closely' },
    ],
    ...overrides,
  };
}

describe('RPG beatEditForm helpers', () => {
  it('converts arrays to lines and back with trimming and blank filtering', () => {
    expect(arrToLines(undefined)).toBe('');
    expect(arrToLines(['a', 'b'])).toBe('a\nb');
    expect(linesToArr('  first \n\n  second  \n   ')).toEqual(['first', 'second']);
  });

  it('formats and parses annotations preserving existing IDs and defaulting unknown prefixes', () => {
    const existing = [
      { id: 'keep-0', type: 'timing' as const, text: 'Old' },
    ];
    expect(formatRpgAnnotations(existing)).toBe('timing: Old');

    const parsed = parseRpgAnnotations(
      'danger: Ambush ahead\nunknown_tag: Treat as raw line\nPlain designer note',
      existing,
    );
    expect(parsed).toEqual([
      { id: 'keep-0', type: 'danger', text: 'Ambush ahead' },
      { id: 'ann-1-designer_note', type: 'designer_note', text: 'unknown_tag: Treat as raw line' },
      { id: 'ann-2-designer_note', type: 'designer_note', text: 'Plain designer note' },
    ]);
  });

  it('builds snapshots safely for full frames, encounter combat specs, and null/missing fields', () => {
    const full = buildRpgBeatFormSnapshot(makeFrame());
    expect(full.title).toBe('Arrival at Gate');
    expect(full.annotationsText).toBe('timing: 5 minutes\ndanger: Guard patrols closely');
    expect(full.abilityAp).toBe('');

    const encounter = makeFrame({
      type: 'encounter',
      content: {
        combatSpec: {
          anticipation: 'Raise blade',
          hit: 'Heavy cleave',
          followThrough: 'Step through',
          recovery: 'Guard stance',
          ability: { id: 'res://abilities/cleave.tres', ap: 2 },
        },
      },
    });
    const encSnap = buildRpgBeatFormSnapshot(encounter);
    expect(encSnap.anticipation).toBe('Raise blade');
    expect(encSnap.hit).toBe('Heavy cleave');
    expect(encSnap.followThrough).toBe('Step through');
    expect(encSnap.recovery).toBe('Guard stance');
    expect(encSnap.abilityId).toBe('res://abilities/cleave.tres');
    expect(encSnap.abilityAp).toBe('2');

    const sparse = makeFrame({
      summary: undefined as unknown as string,
      content: null as unknown as StoryboardFrame['content'],
      annotations: undefined,
    });
    const sparseSnap = buildRpgBeatFormSnapshot(sparse);
    expect(sparseSnap.summary).toBe('');
    expect(sparseSnap.designerNotes).toBe('');
    expect(sparseSnap.annotationsText).toBe('');
  });

  it('detects equality and detects changes on every snapshot field', () => {
    const base = buildRpgBeatFormSnapshot(makeFrame());
    expect(rpgBeatSnapshotsEqual(base, { ...base })).toBe(true);

    const keys = Object.keys(base) as Array<keyof RpgBeatFormSnapshot>;
    for (const key of keys) {
      expect(rpgBeatSnapshotsEqual(base, { ...base, [key]: `${base[key]}_changed` })).toBe(false);
    }
  });

  it('builds save payloads for scene frames and encounter frames (with and without combatSpec)', () => {
    const scene = makeFrame();
    const unchanged = buildRpgBeatFormSnapshot(scene);
    const unchangedPayload = buildRpgBeatSavePayload(unchanged, scene);
    expect(unchangedPayload.basics).toEqual({});
    expect(unchangedPayload.content.combatSpec).toBeUndefined();

    const editedScene = buildRpgBeatSavePayload(
      {
        ...unchanged,
        title: '  New Gate Title ',
        summary: ' Updated summary ',
        designerNotes: '   ',
        playerVisibleText: '',
        stakes: '',
      },
      scene,
    );
    expect(editedScene.basics).toEqual({
      title: 'New Gate Title',
      summary: 'Updated summary',
    });
    expect(editedScene.content.designerNotes).toBeUndefined();
    expect(editedScene.content.playerVisibleText).toBeUndefined();
    expect(editedScene.content.stakes).toBeUndefined();

    const encounter = makeFrame({ type: 'encounter', content: {}, annotations: undefined });
    const encDraft = buildRpgBeatFormSnapshot(encounter);
    const emptyCombat = buildRpgBeatSavePayload(encDraft, encounter);
    expect(emptyCombat.content.combatSpec).toBeUndefined();

    const fullCombat = buildRpgBeatSavePayload(
      {
        ...encDraft,
        anticipation: 'Wind up',
        hit: 'Strike',
        followThrough: 'Arc',
        recovery: 'Reset',
        abilityId: 'res://abilities/strike.tres',
        abilityAp: '3',
      },
      encounter,
    );
    expect(fullCombat.content.combatSpec).toEqual({
      anticipation: 'Wind up',
      hit: 'Strike',
      followThrough: 'Arc',
      recovery: 'Reset',
      ability: { id: 'res://abilities/strike.tres', ap: 3 },
    });

    const nonFiniteAp = buildRpgBeatSavePayload(
      {
        ...encDraft,
        abilityId: 'res://abilities/free.tres',
        abilityAp: 'not-a-number',
      },
      encounter,
    );
    expect(nonFiniteAp.content.combatSpec).toEqual({
      ability: { id: 'res://abilities/free.tres' },
    });

    const missingSummaryFrame = makeFrame({ summary: undefined as unknown as string });
    const missingSummarySnap = buildRpgBeatFormSnapshot(missingSummaryFrame);
    expect(buildRpgBeatSavePayload(missingSummarySnap, missingSummaryFrame).basics).toEqual({});
  });
});

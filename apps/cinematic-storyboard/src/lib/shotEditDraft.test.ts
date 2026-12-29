// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, expect, it } from 'vitest';
import type { StoryboardFrame } from '@storyboard-os/cinematic-domain';
import {
  arrayToLines,
  buildCinematicShotSavePayload,
  isCinematicShotDraftDirty,
  linesToArray,
  parseOptionalNumber,
  snapshotCinematicShotDraft,
} from './shotEditDraft';

function makeFrame(overrides: Partial<StoryboardFrame> = {}): StoryboardFrame {
  return {
    id: 'shot-1',
    type: 'shot',
    title: 'Opening Establisher',
    summary: 'Wide skyline over rain-slick pier',
    position: { x: 0, y: 0 },
    size: { width: 220, height: 140 },
    content: {
      intent: 'Establish isolation',
      visualDescription: 'Rain sheets across harbor lights',
      shotSize: 'WS',
      move: 'dolly',
      lensMm: 35,
      fovDeg: 54,
      cameraAngle: 'Low angle',
      cameraMovement: 'Slow push-in',
      framing: 'Rule of thirds',
      durationEstimate: '4s',
      dialogue: ['CAPTAIN: Hold steady.'],
      actionNotes: ['Fog rolls across deck'],
      editNotes: 'L-cut audio from prior scene',
      continuityRequirements: ['Wet jacket matches shot-2'],
      requiredAssets: ['Harbor matte'],
      vfxRequirements: ['Rain particles'],
      audioRequirements: ['Foghorn bed'],
      implementationChecklist: ['Lock pre-vis'],
      testCriteria: ['Silhouette reads at 1080p'],
    },
    annotations: [],
    ...overrides,
  };
}

describe('shotEditDraft helpers', () => {
  it('parses lines, arrays, and optional positive numbers cleanly', () => {
    expect(linesToArray('  alpha \r\n\n beta \n  ')).toEqual(['alpha', 'beta']);
    expect(linesToArray('   ')).toEqual([]);
    expect(arrayToLines(['a', 'b'])).toBe('a\nb');
    expect(arrayToLines(undefined)).toBe('');
    expect(parseOptionalNumber('')).toBeUndefined();
    expect(parseOptionalNumber('   ')).toBeUndefined();
    expect(parseOptionalNumber('0')).toBeUndefined();
    expect(parseOptionalNumber('-12')).toBeUndefined();
    expect(parseOptionalNumber('abc')).toBeUndefined();
    expect(parseOptionalNumber('50')).toBe(50);
  });

  it('snapshots full and null/empty content frames and detects dirty state accurately', () => {
    const full = snapshotCinematicShotDraft(makeFrame());
    expect(full.title).toBe('Opening Establisher');
    expect(full.lensMm).toBe('35');
    expect(full.fovDeg).toBe('54');
    expect(full.dialogue).toBe('CAPTAIN: Hold steady.');
    expect(isCinematicShotDraftDirty(full, { ...full })).toBe(false);
    expect(isCinematicShotDraftDirty({ ...full, title: 'Revised' }, full)).toBe(true);
    expect(isCinematicShotDraftDirty({ ...full, testCriteria: 'New check' }, full)).toBe(true);

    const nullContentFrame = makeFrame({
      content: null as unknown as StoryboardFrame['content'],
    });
    const empty = snapshotCinematicShotDraft(nullContentFrame);
    expect(empty.intent).toBe('');
    expect(empty.lensMm).toBe('');
    expect(empty.fovDeg).toBe('');
    expect(empty.dialogue).toBe('');
  });

  it('builds a clean save payload and rejects blank titles', () => {
    const base = snapshotCinematicShotDraft(makeFrame());

    const invalid = buildCinematicShotSavePayload({ ...base, title: '   ' });
    expect(invalid).toEqual({ ok: false, error: 'Title is required.' });

    const valid = buildCinematicShotSavePayload({
      ...base,
      title: '  Harbor Reveal  ',
      summary: '  Summary trimmed  ',
      lensMm: '85',
      fovDeg: '24',
      dialogue: 'LINE 1\n\nLINE 2',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.basics).toEqual({ title: 'Harbor Reveal', summary: 'Summary trimmed' });
      expect(valid.content.lensMm).toBe(85);
      expect(valid.content.fovDeg).toBe(24);
      expect(valid.content.shotSize).toBe('WS');
      expect(valid.content.move).toBe('dolly');
      expect(valid.content.dialogue).toEqual(['LINE 1', 'LINE 2']);
    }

    const cleared = buildCinematicShotSavePayload({
      ...base,
      intent: ' ',
      visualDescription: '',
      shotSize: '',
      move: '',
      lensMm: '',
      fovDeg: '',
      cameraAngle: '',
      cameraMovement: '',
      framing: '',
      durationEstimate: '',
      editNotes: '',
    });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect(cleared.content.intent).toBeUndefined();
      expect(cleared.content.visualDescription).toBeUndefined();
      expect(cleared.content.shotSize).toBeUndefined();
      expect(cleared.content.move).toBeUndefined();
      expect(cleared.content.lensMm).toBeUndefined();
      expect(cleared.content.fovDeg).toBeUndefined();
      expect(cleared.content.cameraAngle).toBeUndefined();
      expect(cleared.content.cameraMovement).toBeUndefined();
      expect(cleared.content.framing).toBeUndefined();
      expect(cleared.content.durationEstimate).toBeUndefined();
      expect(cleared.content.editNotes).toBeUndefined();
    }
  });
});

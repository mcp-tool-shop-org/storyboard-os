// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-domain / handoff.test.ts ──────────────────────────────────────

import { describe, it, expect } from 'vitest';
import { generateProductionBrief, generateProductionMarkdown, formatProductionBriefCamera } from './handoff';
import { createCinematicStoryboard } from './templates';
import { storyboardOsLaunchTrailer } from './demo-sequence';
import type { Storyboard, StoryboardFrame, CinematicFrameContent } from './schema';

function makeFrame(
  id: string,
  type: string,
  content: Partial<CinematicFrameContent> = {},
): StoryboardFrame {
  return {
    id,
    type: type as any,
    title: `Frame ${id}`,
    summary: `Summary for ${id}`,
    position: { x: 0, y: 0 },
    size: { width: 220, height: 140 },
    content: content as CinematicFrameContent,
    annotations: [],
  };
}

describe('generateProductionBrief', () => {
  it('produces a brief from trailer template', () => {
    const sb = createCinematicStoryboard('trailer_flow');
    const brief = generateProductionBrief(sb);

    expect(brief.title).toBe('Trailer Flow');
    expect(brief.totalShots).toBe(6);
    expect(brief.shots).toHaveLength(6);
    expect(brief.readySummary.ready).toBe(6);
    expect(brief.readySummary.blocked).toBe(0);
  });

  it('stamps formatVersion: 3 for downstream importers (structured camera object)', () => {
    const brief = generateProductionBrief(createCinematicStoryboard('trailer_flow'));
    expect(brief.formatVersion).toBe(3);
    expect(brief.connections).toBeDefined();
  });

  it('computes total duration from frames', () => {
    const sb = createCinematicStoryboard('trailer_flow');
    const brief = generateProductionBrief(sb);
    // All trailer frames have durations, so total should not be "Unknown"
    expect(brief.totalDuration).not.toBe('Unknown');
    expect(brief.totalDuration).toContain('s');
  });

  it('shots contain structured camera language', () => {
    const sb = createCinematicStoryboard('cutscene_sequence');
    const brief = generateProductionBrief(sb);
    const establishShot = brief.shots[0];
    expect(establishShot.camera).not.toBeNull();
    expect(establishShot.camera?.shotSize).toBe('EWS');
    expect(establishShot.camera?.move).toBe('dolly');
    expect(establishShot.camera?.lensMm).toBe(27);
    expect(establishShot.camera?.notes).toContain('EWS');
  });

  it('stamps $schema on generated briefs', () => {
    const brief = generateProductionBrief(createCinematicStoryboard('trailer_flow'));
    expect(brief.$schema).toContain('production-brief.json');
  });

  it('shots contain required assets', () => {
    const sb = createCinematicStoryboard('explainer_video');
    const brief = generateProductionBrief(sb);
    const demoShot = brief.shots[2]; // Demonstration
    expect(demoShot.requiredAssets.length).toBeGreaterThan(0);
  });

  it('tracks readiness summary correctly', () => {
    const storyboard: Storyboard = {
      id: 'test',
      title: 'Test',
      frames: [
        makeFrame('s1', 'shot', {
          visualDescription: 'x', intent: 'x', cameraAngle: 'w', durationEstimate: '3s',
        }),
        makeFrame('s2', 'sequence', {}),
        makeFrame('s3', 'dialogue', { intent: 'x', durationEstimate: '3s' }),
      ],
      connections: [],
    };
    const brief = generateProductionBrief(storyboard);
    expect(brief.readySummary.ready).toBe(1);
    expect(brief.readySummary.draft).toBe(1);
    expect(brief.readySummary.blocked).toBe(1);
  });

  it('works with the demo launch trailer', () => {
    const brief = generateProductionBrief(storyboardOsLaunchTrailer);
    expect(brief.totalShots).toBe(8);
    expect(brief.title).toContain('Launch Trailer');
  });

  it('orders shots by graph topology, not array order', () => {
    // Frames are intentionally listed out of flow order: B comes before A in
    // the array but A → B in the connection graph. The production brief must
    // walk the graph in flow order so the resulting shot list reads as it
    // would in playback.
    const storyboard: Storyboard = {
      id: 'topo-test',
      title: 'Topology Test',
      frames: [
        makeFrame('B', 'shot', { visualDescription: 'second shot' }),
        makeFrame('A', 'shot', { visualDescription: 'first shot' }),
        makeFrame('C', 'shot', { visualDescription: 'third shot' }),
      ],
      connections: [
        { id: 'c1', fromFrameId: 'A', toFrameId: 'B', type: 'sequence' },
        { id: 'c2', fromFrameId: 'B', toFrameId: 'C', type: 'sequence' },
      ],
    };

    const brief = generateProductionBrief(storyboard);
    expect(brief.shots.map(s => s.frameId)).toEqual(['A', 'B', 'C']);
    expect(brief.shots[0].shotNumber).toBe(1);
    expect(brief.shots[1].shotNumber).toBe(2);
    expect(brief.shots[2].shotNumber).toBe(3);
  });

  it('appends cycle members at the end of the topological order', () => {
    // Cycle: A → B → A. Neither has in-degree 0; both must still appear in
    // the brief (no shot may be silently dropped). Cycle members are appended
    // in original array order after the BFS-reachable frames.
    const storyboard: Storyboard = {
      id: 'cycle-test',
      title: 'Cycle Test',
      frames: [
        makeFrame('A', 'shot', { visualDescription: 'a' }),
        makeFrame('B', 'shot', { visualDescription: 'b' }),
      ],
      connections: [
        { id: 'c1', fromFrameId: 'A', toFrameId: 'B', type: 'sequence' },
        { id: 'c2', fromFrameId: 'B', toFrameId: 'A', type: 'sequence' },
      ],
    };

    const brief = generateProductionBrief(storyboard);
    expect(brief.shots).toHaveLength(2);
    const ids = brief.shots.map(s => s.frameId).sort();
    expect(ids).toEqual(['A', 'B']);
  });
});

describe('generateProductionMarkdown', () => {
  it('produces markdown with title and shots', () => {
    const sb = createCinematicStoryboard('trailer_flow');
    const brief = generateProductionBrief(sb);
    const md = generateProductionMarkdown(brief);

    expect(md).toContain('# Trailer Flow — Production Brief');
    expect(md).toContain('## Shot 1:');
    expect(md).toContain('## Shot 6:');
    expect(md).toContain('**Total shots:** 6');
  });

  it('includes camera, VFX, and audio sections', () => {
    const sb = createCinematicStoryboard('cutscene_sequence');
    const brief = generateProductionBrief(sb);
    const md = generateProductionMarkdown(brief);

    expect(md).toContain('**Camera:**');
    expect(md).toMatch(/\*\*Camera:\*\* EWS · 27mm · FOV 67° · dolly/);
    expect(md).toContain('**Audio:**');
  });

  it('includes checklists as markdown checkboxes', () => {
    const sb = createCinematicStoryboard('trailer_flow');
    const brief = generateProductionBrief(sb);
    const md = generateProductionMarkdown(brief);

    expect(md).toContain('- [ ] ');
  });

  it('includes continuity section when present', () => {
    const sb = createCinematicStoryboard('cutscene_sequence');
    const brief = generateProductionBrief(sb);
    const md = generateProductionMarkdown(brief);

    expect(md).toContain('**Continuity:**');
  });

  it('emits Framing when framing is set without cameraAngle/cameraMovement', () => {
    const storyboard: Storyboard = {
      id: 'framing-only',
      title: 'Framing Only',
      frames: [
        makeFrame('f1', 'shot', {
          visualDescription: 'Subject centered',
          framing: 'Medium close-up, rule of thirds',
        }),
      ],
      connections: [],
    };
    const brief = generateProductionBrief(storyboard);
    expect(brief.shots[0].camera).toBeNull();
    expect(formatProductionBriefCamera(brief.shots[0].camera)).toBeNull();
    expect(brief.shots[0].framing).toBe('Medium close-up, rule of thirds');
    const md = generateProductionMarkdown(brief);
    expect(md).toContain('**Framing:** Medium close-up, rule of thirds');
    expect(md).not.toContain('**Camera:**');
  });
});

// ─── DM-004 — markdown escapes user text ──────────────────────────────────────

describe('DM-004 — markdown escapes user text', () => {
  const HOSTILE = '`code` <img src=x onerror=x> | pipe';

  function makeBoardWith(frames: StoryboardFrame[], description = ''): Storyboard {
    return { id: 'sb-1', title: 'Test Sequence', description, frames, connections: [] };
  }

  it('neutralizes backticks, raw HTML, and pipes in shot titles', () => {
    const frame = makeFrame('f1', 'sequence', {});
    frame.title = HOSTILE;
    const md = generateProductionMarkdown(generateProductionBrief(makeBoardWith([frame])));
    expect(md).not.toContain('<img');       // raw HTML inert
    expect(md).toContain('&lt;img');
    expect(md).not.toContain('`code`');     // backticks cannot open a code span
    expect(md).toContain('\\`code\\`');
    expect(md).toContain('\\|');            // pipes escaped
  });

  it('prevents heading hijack from a leading "# " in the description', () => {
    const frame = makeFrame('f1', 'sequence', {});
    const md = generateProductionMarkdown(
      generateProductionBrief(makeBoardWith([frame], '# Fake Heading')),
    );
    expect(md).not.toMatch(/^# Fake Heading/m);
    expect(md).toContain('\\# Fake Heading');
  });

  it('escapes the storyboard title in the document heading', () => {
    const frame = makeFrame('f1', 'sequence', {});
    const board = makeBoardWith([frame]);
    board.title = 'Trailer <script>alert(1)</script>';
    const md = generateProductionMarkdown(generateProductionBrief(board));
    expect(md).not.toContain('<script>');
    expect(md).toContain('&lt;script>');
  });

  it('escapes dialogue lines and visual descriptions', () => {
    const frame = makeFrame('f1', 'shot', {
      visualDescription: 'wide shot with `ticks`',
      dialogue: ['<img src=x onerror=x>'],
    });
    const md = generateProductionMarkdown(generateProductionBrief(makeBoardWith([frame])));
    expect(md).not.toContain('<img');
    expect(md).toContain('&lt;img');
    expect(md).not.toContain('`ticks`');
  });

  it('escapes emphasis and link/image syntax (* _ [] ())', () => {
    const frame = makeFrame('f1', 'shot', {
      visualDescription: 'see *bold* and _italic_ plus [click](http://x)',
    });
    frame.title = 'Shot *A* [B](url)';
    const md = generateProductionMarkdown(generateProductionBrief(makeBoardWith([frame])));
    expect(md).toContain('\\*bold\\*');
    expect(md).toContain('\\_italic\\_');
    expect(md).toContain('\\[click\\]\\(http://x\\)');
    expect(md).toContain('Shot \\*A\\* \\[B\\]\\(url\\)');
  });
});

describe('handoff humanization and Sequence Flow', () => {
  it('humanizes Type/Status in markdown and keeps enums in JSON', () => {
    const storyboard: Storyboard = {
      id: 'type-status',
      title: 'Type Status',
      frames: [
        makeFrame('s1', 'camera_move', {
          cameraMovement: 'Pan left',
          intent: 'Reveal',
          durationEstimate: '3s',
        }),
      ],
      connections: [],
    };
    const brief = generateProductionBrief(storyboard);
    expect(brief.shots[0].type).toBe('camera_move');
    expect(brief.shots[0].status).toBe('ready');
    const md = generateProductionMarkdown(brief);
    expect(md).toContain('**Type:** Camera Move');
    expect(md).toContain('**Status:** SPEC');
    expect(md).not.toContain('**Type:** camera_move');
    expect(md).not.toContain('**Status:** READY');
  });

  it('stamps connections on the brief and emits Sequence Flow in markdown', () => {
    const brief = generateProductionBrief(storyboardOsLaunchTrailer);
    expect(brief.connections.some(c => c.type === 'match_cut')).toBe(true);
    expect(brief.connections.some(c => c.type === 'parallel_action')).toBe(true);
    const match = brief.connections.find(c => c.id === 'dc-3');
    expect(match?.fromTitle).toBe('RPG Vertical Demo');
    expect(match?.toTitle).toBe('Marketing Vertical Demo');
    const md = generateProductionMarkdown(brief);
    expect(md).toContain('## Sequence Flow');
    expect(md).toContain('match cut');
    expect(md).toContain('Parallel Action');
    expect(md).not.toMatch(/\| match_cut \|/);
    expect(md).not.toMatch(/\| parallel_action \|/);
  });

  it('copies missingReasons onto blocked shots and humanizes them in markdown', () => {
    const blocked: Storyboard = {
      id: 'blocked',
      title: 'Blocked',
      frames: [makeFrame('s1', 'shot', { intent: 'Hook only' })],
      connections: [],
    };
    const brief = generateProductionBrief(blocked);
    expect(brief.shots[0].status).toBe('blocked');
    expect(brief.shots[0].missingReasons).toContain('no_visualDescription');
    const md = generateProductionMarkdown(brief);
    expect(md).toContain('Visual description missing');
    expect(md).not.toContain('no_visualDescription');

    const ready: Storyboard = {
      id: 'ready',
      title: 'Ready',
      frames: [
        makeFrame('s1', 'shot', {
          visualDescription: 'Wide',
          intent: 'Hook',
          cameraAngle: 'Wide',
          durationEstimate: '3s',
        }),
      ],
      connections: [],
    };
    const readyBrief = generateProductionBrief(ready);
    expect(readyBrief.shots[0].missingReasons).toBeUndefined();
    expect(generateProductionMarkdown(readyBrief)).not.toContain('**Missing:**');
  });
});

// ─── V3-001 — benign text round-trips unchanged (faithfulness) ────────────────
//
// The escaping tests above prove hostile input is neutralized. This guards the
// other direction: ordinary text with NO markdown-special characters must
// survive the render byte-for-byte — no stray backslashes, no &lt;, no mangling.

describe('V3-001 — benign text renders unchanged (no over-escaping)', () => {
  function makeBoardWith(frames: StoryboardFrame[], description = ''): Storyboard {
    return { id: 'sb-1', title: 'Test Sequence', description, frames, connections: [] };
  }

  it('preserves an ordinary title, visual, and checklist/asset items verbatim', () => {
    const frame = makeFrame('f1', 'shot', {
      intent: 'Establish the tollhouse at dusk.',
      visualDescription: 'A wide shot of the tollhouse.',
      requiredAssets: ['assets/tollhouse-exterior.png'],
      implementationChecklist: ['Block the establishing shot'],
      testCriteria: ['Framing matches the boards'],
    });
    frame.title = 'Shot Alpha';
    const md = generateProductionMarkdown(generateProductionBrief(makeBoardWith([frame])));

    expect(md).toContain('Shot Alpha');
    expect(md).toContain('Establish the tollhouse at dusk.');
    expect(md).toContain('A wide shot of the tollhouse.');
    expect(md).toContain('assets/tollhouse-exterior.png');
    expect(md).toContain('Block the establishing shot');
    expect(md).toContain('Framing matches the boards');
    // Humanized type/status labels (JSON keeps the enums). VP-005: ready → SPEC.
    expect(md).toContain('**Type:** Shot');
    expect(md).toContain('**Status:** SPEC');
    expect(md).not.toContain('**Status:** READY');
    // No collateral damage from escaping a string that needed none.
    expect(md).not.toContain('\\');
    expect(md).not.toContain('&lt;');
  });
});

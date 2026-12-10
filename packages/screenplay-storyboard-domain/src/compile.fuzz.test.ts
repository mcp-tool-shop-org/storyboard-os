// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { PATCH_PROPOSAL_KIND } from '@storyboard-os/core';
import {
  compileScreenplayToFdx,
  compileScreenplayToFountain,
  escapeFountainDelimiters,
  escapeXml,
  gateScreenplayHandoff,
  generateScreenplayHandoff,
  harbourLedgerDemoScreenplay,
  listPublishedScreenplays,
  sanitizeXml10Text,
  type ScreenplayHandoff,
} from './index';

describe('Post-C4 Screenplay compilers (.fountain & .fdx) + gate + fuzz suite', () => {
  it('enforces the bidirectional C4 compile gate (rejecting Project Packs, Patch Proposals, raw boards, wrong $schema/version, strict blocked beats)', () => {
    // Rejects invalid JSON
    expect(gateScreenplayHandoff('{broken')).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_INVALID_JSON' }],
    });

    // Rejects lossless .storyboard.json Project Pack
    expect(gateScreenplayHandoff({ kind: 'storyboard-project-pack', schemaVersion: 1, project: {} })).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_WRONG_ARTIFACT_KIND' }],
    });

    // Rejects Feature Pass C3 .storyboard-patch.json Patch Proposal
    expect(gateScreenplayHandoff({ kind: PATCH_PROPOSAL_KIND, schemaVersion: 1, variants: [] })).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_WRONG_ARTIFACT_KIND' }],
    });

    // Rejects raw un-exported Storyboard graph
    expect(gateScreenplayHandoff(harbourLedgerDemoScreenplay)).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_WRONG_ARTIFACT_KIND' }],
    });

    // Rejects wrong $schema & wrong formatVersion
    const valid = generateScreenplayHandoff(harbourLedgerDemoScreenplay);
    expect(gateScreenplayHandoff({ ...valid, $schema: 'https://storyboard-os.dev/schemas/rpg/quest-handoff.json' })).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_SCHEMA_ID_MISMATCH' }],
    });
    expect(gateScreenplayHandoff({ ...valid, formatVersion: 2 })).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_UNSUPPORTED_FORMAT_VERSION' }],
    });
    expect(gateScreenplayHandoff({ ...valid, beats: 'not-an-array' })).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_SCHEMA_INVALID' }],
    });

    // Strict mode blocks compilation when blockedFrameIds is non-empty
    const blockedHandoff: ScreenplayHandoff = {
      ...valid,
      tableRead: { ...valid.tableRead, blockedFrameIds: ['hl-cold-open'] },
    };
    expect(gateScreenplayHandoff(blockedHandoff, { strict: true })).toMatchObject({
      ok: false,
      issues: [{ code: 'COMPILE_BLOCKED_FRAMES' }],
    });
    expect(compileScreenplayToFountain(blockedHandoff, { strict: true }).ok).toBe(false);
    expect(compileScreenplayToFdx(blockedHandoff, { strict: true }).ok).toBe(false);
  });

  it('compiles flagship demo and all 3 Gold templates cleanly to Fountain 1.1 and Final Draft XML v5', () => {
    for (const board of listPublishedScreenplays()) {
      const handoff = generateScreenplayHandoff(board);

      const fnt = compileScreenplayToFountain(handoff, {
        author: 'Storyboard OS Writer',
        includeC4Boneyard: true,
        includeSynopsis: true,
      });
      expect(fnt.ok).toBe(true);
      if (!fnt.ok) continue;
      expect(fnt.artifact).toContain(`Title: ${board.title}`);
      expect(fnt.artifact).toContain('Author: Storyboard OS Writer');
      expect(fnt.artifact).toContain('STORYBOARD-OS C4 HANDOFF:');
      expect(fnt.fidelity.notices.length).toBeGreaterThan(0);

      const fdx = compileScreenplayToFdx(handoff);
      expect(fdx.ok).toBe(true);
      if (!fdx.ok) continue;
      expect(fdx.artifact).toContain('<FinalDraft DocumentType="Script" Template="No" Version="5">');
      expect(fdx.artifact).toContain('<SceneProperties Length=');
      expect(fdx.artifact).toContain('<ScriptNote>');
      expect(fdx.artifact).not.toContain('<!DOCTYPE');
    }

    // Verify dual dialogue (`^` in Fountain, `<DualDialogue>` in FDX) on Harbour Ledger
    const hl = generateScreenplayHandoff(harbourLedgerDemoScreenplay);
    const fntHl = compileScreenplayToFountain(hl);
    expect(fntHl.ok).toBe(true);
    if (fntHl.ok) {
      expect(fntHl.artifact).toContain('MARA ^');
      expect(fntHl.artifact).toContain('(without looking up)');
      expect(fntHl.artifact).toContain('SMASH CUT TO:');
      expect(fntHl.artifact).toContain('#1#');
    }

    const fdxHl = compileScreenplayToFdx(hl);
    expect(fdxHl.ok).toBe(true);
    if (fdxHl.ok) {
      expect(fdxHl.artifact).toContain('<DualDialogue>');
      expect(fdxHl.artifact).toContain('<Paragraph Type="Parenthetical">');
      expect(fdxHl.artifact).toContain('<Paragraph Type="Transition">');
    }
  });

  it('handles Fountain forced tokens (., !, @, >) and XML 1.0 control-char & lone-surrogate sanitization', () => {
    const base = generateScreenplayHandoff(harbourLedgerDemoScreenplay);
    const tricky: ScreenplayHandoff = {
      ...base,
      beats: [
        {
          ...base.beats[0],
          slugline: 'FLASHBACK: PIER 4', // needs forced `.`
          actionLines: [
            'ALL CAPS ACTION LINE', // needs forced `!`
            '.DOT LEADING ACTION', // needs forced `!`
            'Normal action with /* boneyard */ and [[note]] traps',
          ],
          dialogueBlocks: [
            { speaker: 'McClane', parenthetical: '(whispering)', lines: ['Watch the /* pipe */.'] },
            { speaker: '@iBot', dual: true, lines: ['Dual reply [[ok]].'] },
          ],
          transitionOut: 'FADE OUT.', // non-TO: -> forced `> FADE OUT.`
        },
        {
          ...base.beats[1],
          slugline: undefined, // synthesized heading + fallback goal action
          actionLines: [],
          dialogueBlocks: [],
          dramaticGoal: 'Fallback goal paragraph with \u0000\u0007\u001b\uD800\uDC00\uD800\uFFFE & <tags>',
        },
      ],
    };

    const fnt = compileScreenplayToFountain(tricky, { includeC4Boneyard: false });
    expect(fnt.ok).toBe(true);
    if (fnt.ok) {
      expect(fnt.artifact).toContain('.FLASHBACK: PIER 4');
      expect(fnt.artifact).toContain('!ALL CAPS ACTION LINE');
      expect(fnt.artifact).toContain('!.DOT LEADING ACTION');
      expect(fnt.artifact).toContain('@McClane');
      expect(fnt.artifact).toContain('@iBot ^');
      expect(fnt.artifact).toContain('> FADE OUT.');
      expect(fnt.artifact).not.toContain('/*');
      expect(fnt.artifact).not.toContain('*/');
      expect(fnt.artifact).not.toContain('[[');
      expect(fnt.artifact).not.toContain(']]');
    }

    const fdx = compileScreenplayToFdx(tricky);
    expect(fdx.ok).toBe(true);
    if (fdx.ok) {
      expect(fdx.artifact).toContain('&amp; &lt;tags&gt;');
      expect(fdx.artifact).not.toContain('\u0000');
      expect(fdx.artifact).not.toContain('\u0007');
      expect(fdx.artifact).not.toContain('\uFFFE');
      expect(fdx.fidelity.notices.some(n => n.code === 'FDX_XML10_CHARS_STRIPPED')).toBe(true);
    }

    // Valid surrogate pair (emoji) survives while lone high/low surrogates are stripped
    const pair = sanitizeXml10Text('ok\uD83D\uDE00bad\uD800\uDC00end\uDC00\uD800');
    expect(pair.text).toBe('ok\uD83D\uDE00bad\uD800\uDC00end');
    expect(pair.stripped).toBe(2);
    expect(escapeXml('<a&b>"\'').xml).toBe('&lt;a&amp;b&gt;&quot;&apos;');
    expect(escapeFountainDelimiters('a/*b*/c[[d]]')).toBe('a/ *b* /c[ [d] ]');
    expect(escapeFountainDelimiters('[[[note]]] /*/*/')).toBe('[ [ [note] ] ] / * / * /');
  });

  it('fuzz: arbitrary Unicode, control chars, XML injection, and Fountain syntax traps never throw or break output invariants', () => {
    const base = generateScreenplayHandoff(harbourLedgerDemoScreenplay);
    const trapFragments = [
      '/* boneyard */',
      '[[note]]',
      '<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>',
      ']]>',
      '<script>alert(1)</script>',
      '\u0000\u0008\u000b\u000c\u001f\uFFFE\uFFFF',
      '\uD800lone\uDC00',
      'INT. ',
      'CUT TO:',
      '@McCloud ^',
      '.FORCED',
    ];
    const nastyStringArb = fc.oneof(
      fc.string({ maxLength: 80 }),
      fc.constantFrom(...trapFragments),
      fc.tuple(fc.string({ maxLength: 30 }), fc.constantFrom(...trapFragments)).map(([a, b]) => `${a}${b}`),
    );

    fc.assert(
      fc.property(
        nastyStringArb,
        nastyStringArb,
        nastyStringArb,
        nastyStringArb,
        (title, slugline, action, line) => {
          const safeTitle = title.trim() ? title : 'Fallback Title';
          const mutated: ScreenplayHandoff = {
            ...base,
            title: safeTitle,
            beats: [
              {
                ...base.beats[0],
                title: safeTitle,
                slugline,
                actionLines: [action],
                dialogueBlocks: [{ speaker: 'MARA', lines: [line || 'Hello'] }],
              },
            ],
          };

          const fnt = compileScreenplayToFountain(mutated, { includeC4Boneyard: false });
          expect(fnt.ok).toBe(true);
          if (fnt.ok) {
            expect(fnt.artifact).not.toContain('/*');
            expect(fnt.artifact).not.toContain('*/');
            expect(fnt.artifact).not.toContain('[[');
            expect(fnt.artifact).not.toContain(']]');
          }

          const fdx = compileScreenplayToFdx(mutated);
          expect(fdx.ok).toBe(true);
          if (fdx.ok) {
            expect(fdx.artifact).not.toContain('<!DOCTYPE');
            expect(fdx.artifact.startsWith('<?xml version="1.0" encoding="UTF-8"')).toBe(true);
            expect(fdx.artifact.trimEnd().endsWith('</FinalDraft>')).toBe(true);
            // Zero illegal XML 1.0 control chars or lone surrogates remain
            expect(sanitizeXml10Text(fdx.artifact).stripped).toBe(0);
          }
        },
      ),
      { numRuns: 150 },
    );
  });
});

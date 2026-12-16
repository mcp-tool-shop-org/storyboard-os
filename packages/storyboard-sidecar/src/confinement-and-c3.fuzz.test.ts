// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import {
  EXIT_CODES,
  MAX_PAYLOAD_BYTES,
  StoryboardCliError,
  WorkspaceSandbox,
  runInit,
  runPatchPropose,
} from './index';

let workDir: string;
let outsideDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-sandbox-in-'));
  outsideDir = mkdtempSync(join(tmpdir(), 'sb-sandbox-out-'));
  writeFileSync(join(outsideDir, 'secret.json'), '{"secret":true}', 'utf8');
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
  rmSync(outsideDir, { recursive: true, force: true });
});

describe('WorkspaceSandbox confinement & Feature Pass C3/C2 fuzz suite', () => {
  it('blocks traversal, NUL bytes, .git/.env/node_modules, oversized >10MiB payloads, and symlink escapes', () => {
    const sandbox = new WorkspaceSandbox(workDir);

    // Protected segments
    mkdirSync(join(workDir, '.git'), { recursive: true });
    writeFileSync(join(workDir, '.git', 'config'), '[core]', 'utf8');
    mkdirSync(join(workDir, 'node_modules', 'pkg'), { recursive: true });
    writeFileSync(join(workDir, 'node_modules', 'pkg', 'a.json'), '{}', 'utf8');
    writeFileSync(join(workDir, '.env'), 'SECRET=1', 'utf8');
    writeFileSync(join(workDir, '.env.local'), 'SECRET=2', 'utf8');

    for (const blocked of [
      '../secret.json',
      '../../etc/passwd',
      'a\0b.json',
      '',
      '.git/config',
      '.env',
      '.env.local',
      'node_modules/pkg/a.json',
    ]) {
      expect(() => sandbox.resolveReadPath(blocked)).toThrow(StoryboardCliError);
      expect(() => sandbox.resolveWritePath(blocked, { allowWrite: true, allowOverwrite: true })).toThrow(
        StoryboardCliError,
      );
    }

    // Oversized > 10 MiB payload blocked on both read and write
    const huge = 'x'.repeat(MAX_PAYLOAD_BYTES + 128);
    writeFileSync(join(workDir, 'huge.json'), huge, 'utf8');
    expect(() => sandbox.resolveReadPath('huge.json')).toThrow(/exceeds/i);
    expect(() => sandbox.writeTextFile('huge-out.json', huge, { allowWrite: true })).toThrow(/exceeds/i);

    // Symlink escape blocked (if OS permits unprivileged symlinks; skip gracefully if EPERM on Windows)
    const linkPath = join(workDir, 'escape-link.json');
    let symlinkCreated = false;
    try {
      symlinkSync(join(outsideDir, 'secret.json'), linkPath);
      symlinkCreated = true;
    } catch {
      symlinkCreated = false;
    }
    if (symlinkCreated) {
      expect(() => sandbox.resolveReadPath('escape-link.json')).toThrow(/escapes/i);
      expect(() => sandbox.resolveWritePath('escape-link.json', { allowWrite: true, allowOverwrite: true })).toThrow(
        /escapes|symbolic link/i,
      );
    }

    // Invalid workspace root rejected cleanly
    expect(() => new WorkspaceSandbox(join(workDir, 'nonexistent-root'))).toThrow(StoryboardCliError);
  });

  it('fuzz: arbitrary path traversal and forbidden-segment mutations never escape WorkspaceSandbox', () => {
    const sandbox = new WorkspaceSandbox(workDir);
    const hostileArb = fc.oneof(
      fc.integer({ min: 1, max: 6 }).map(n => `${'../'.repeat(n)}secret.json`),
      fc.constantFrom('.git/HEAD', '.env', '.env.production', 'sub/.env.local', 'node_modules/x/index.js', 'bad\0path.json'),
      fc.string({ minLength: 1, maxLength: 20 }).map(s => `../${s}`),
    );

    fc.assert(
      fc.property(hostileArb, hostile => {
        let threw = false;
        try {
          sandbox.resolveWritePath(hostile, { allowWrite: true, allowOverwrite: true });
        } catch (err) {
          threw = err instanceof StoryboardCliError && err.exitCode === EXIT_CODES.USAGE_OR_POLICY;
        }
        expect(threw).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('fuzz: C3 contrastive multiplicity (2..4 distinct digests) and C2 card prose limits are strictly enforced', () => {
    const sandbox = new WorkspaceSandbox(workDir);
    runInit(sandbox, {
      domain: 'rpg',
      templateId: 'quest_flow',
      title: 'Fuzz Quest',
      outPath: 'quest.storyboard.json',
      write: { allowWrite: true },
    });
    const pack = sandbox.readJsonFile('quest.storyboard.json') as {
      project: { storyboard: { frames: Array<{ id: string }> } };
    };
    const f0 = pack.project.storyboard.frames[0].id;

    // Identical variant digests MUST fail C3_IDENTICAL_VARIANT_OUTCOMES
    expect(() =>
      runPatchPropose(sandbox, 'quest.storyboard.json', {
        variants: [
          {
            variantId: 'a',
            label: 'A',
            rationale: 'R',
            tradeOffs: 'T',
            operations: [{ op: 'update_frame_meta', frameId: f0, title: 'Same Title' }],
          },
          {
            variantId: 'b',
            label: 'B',
            rationale: 'R',
            tradeOffs: 'T',
            operations: [{ op: 'update_frame_meta', frameId: f0, title: 'Same Title' }],
          },
        ],
      }),
    ).toThrow(/same board digest/i);

    // Fuzz C2 card prose violations (multiline or >80-char titles, >140-char summaries)
    const badTitleArb = fc.oneof(
      fc.string({ minLength: 81, maxLength: 140 }),
      fc.tuple(fc.string({ minLength: 1, maxLength: 20 }), fc.string({ minLength: 1, maxLength: 20 })).map(([a, b]) => `${a}\n${b}`),
    );
    fc.assert(
      fc.property(badTitleArb, badTitle => {
        let caughtCode = '';
        try {
          runPatchPropose(sandbox, 'quest.storyboard.json', {
            variants: [
              {
                variantId: 'a',
                label: 'A',
                rationale: 'R',
                tradeOffs: 'T',
                operations: [{ op: 'update_frame_meta', frameId: f0, title: badTitle }],
              },
              {
                variantId: 'b',
                label: 'B',
                rationale: 'R',
                tradeOffs: 'T',
                operations: [{ op: 'update_frame_meta', frameId: f0, title: 'Valid B' }],
              },
            ],
          });
        } catch (err) {
          if (err instanceof StoryboardCliError) caughtCode = err.code;
        }
        expect(caughtCode).toBe('C2_CARD_PROSE_VIOLATION');
      }),
      { numRuns: 50 },
    );
  });
});

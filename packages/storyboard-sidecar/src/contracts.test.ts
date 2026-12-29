// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  EXIT_CODES,
  StoryboardCliError,
  WorkspaceSandbox,
  extractPackContext,
  redactSecrets,
  runCli,
  runInit,
} from './index';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '../../..');

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-sidecar-contracts-'));
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('@storyboard-os/sidecar option validation, cinematic pack guards, redaction, and cast hygiene', () => {
  it('rejects invalid --traversal, --max-frames, --hops, and handoff --format with CLI_INVALID_OPTION and exit code 2', () => {
    const sandbox = new WorkspaceSandbox(workDir);
    runInit(sandbox, {
      domain: 'rpg',
      templateId: 'quest_flow',
      title: 'Option Validation Quest',
      outPath: 'quest.storyboard.json',
      write: { allowWrite: true },
    });
    const pack = sandbox.readJsonFile('quest.storyboard.json') as {
      project: { storyboard: { frames: Array<{ id: string }> } };
    };
    const firstId = pack.project.storyboard.frames[0].id;

    // Invalid --traversal
    for (const badTraversal of ['bogus', 'directed', '']) {
      const res = runCli(
        ['inspect', 'quest.storyboard.json', '--focus', firstId, '--traversal', badTraversal, '--json'],
        workDir,
      );
      expect(res.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(res.stdout).error.code).toBe('CLI_INVALID_OPTION');
    }

    // Invalid --max-frames (both separate arg and --max-frames=<val> forms)
    for (const badMax of ['0', '-5', 'abc', '12abc', '', '999999999999999999999']) {
      const res = runCli(
        ['inspect', 'quest.storyboard.json', '--focus', firstId, '--max-frames', badMax, '--json'],
        workDir,
      );
      expect(res.exitCode, `max-frames "${badMax}"`).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(res.stdout).error.code, `max-frames "${badMax}"`).toBe('CLI_INVALID_OPTION');

      const eqRes = runCli(
        ['inspect', 'quest.storyboard.json', '--focus', firstId, `--max-frames=${badMax}`, '--json'],
        workDir,
      );
      expect(eqRes.exitCode, `max-frames=${badMax}`).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(eqRes.stdout).error.code, `max-frames=${badMax}`).toBe('CLI_INVALID_OPTION');
    }

    // Invalid --hops (including trailing garbage)
    for (const badHops of ['0', '4', '2abc', '']) {
      const res = runCli(
        ['inspect', 'quest.storyboard.json', '--focus', firstId, '--hops', badHops, '--json'],
        workDir,
      );
      expect(res.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(res.stdout).error.code).toBe('CLI_INVALID_OPTION');
    }

    // Valid --traversal & --max-frames succeed
    const okSub = runCli(
      ['inspect', 'quest.storyboard.json', '--focus', firstId, '--traversal', 'causal_cone', '--max-frames', '10', '--json'],
      workDir,
    );
    expect(okSub.exitCode).toBe(EXIT_CODES.OK);

    // Invalid handoff --format
    for (const badFormat of ['yaml', 'md', 'html', '']) {
      const res = runCli(['handoff', 'quest.storyboard.json', '--format', badFormat, '--json'], workDir);
      expect(res.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(res.stdout).error.code).toBe('CLI_INVALID_OPTION');
    }

    // Valid handoff --format values succeed
    expect(runCli(['handoff', 'quest.storyboard.json', '--format', 'json'], workDir).exitCode).toBe(EXIT_CODES.OK);
    expect(runCli(['handoff', 'quest.storyboard.json', '--format', 'markdown'], workDir).exitCode).toBe(EXIT_CODES.OK);
  });

  it('rejects malformed cinematic packs missing storyboards or reelSequenceIds with CLI_INVALID_PROJECT_PACK (never raw TypeError)', () => {
    const malformedPacks = [
      {
        name: 'missing-storyboards',
        payload: {
          kind: 'storyboard-project-pack',
          domain: 'cinematic',
          schemaVersion: 1,
          project: { id: 'c1', title: 'Missing Storyboards', createdAt: '2026-01-01', updatedAt: '2026-01-01', reelSequenceIds: [] },
        },
      },
      {
        name: 'missing-reelSequenceIds',
        payload: {
          kind: 'storyboard-project-pack',
          domain: 'cinematic',
          schemaVersion: 1,
          project: {
            id: 'c2',
            title: 'Missing ReelSequenceIds',
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
            storyboards: [{ id: 'seq-1', title: 'Seq 1', frames: [], connections: [] }],
          },
        },
      },
      {
        name: 'non-array-storyboards',
        payload: {
          kind: 'storyboard-project-pack',
          domain: 'cinematic',
          schemaVersion: 1,
          project: {
            id: 'c3',
            title: 'Bad Storyboards',
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
            storyboards: 'not-an-array',
            reelSequenceIds: [],
          },
        },
      },
      {
        name: 'non-array-reelSequenceIds',
        payload: {
          kind: 'storyboard-project-pack',
          domain: 'cinematic',
          schemaVersion: 1,
          project: {
            id: 'c4',
            title: 'Bad ReelSequenceIds',
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
            storyboards: [{ id: 'seq-1', title: 'Seq 1', frames: [], connections: [] }],
            reelSequenceIds: 'seq-1',
          },
        },
      },
      {
        name: 'malformed-sequence-item',
        payload: {
          kind: 'storyboard-project-pack',
          domain: 'cinematic',
          schemaVersion: 1,
          project: {
            id: 'c5',
            title: 'Bad Sequence Entry',
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
            storyboards: [{ id: 'seq-1' }],
            reelSequenceIds: ['seq-1'],
          },
        },
      },
    ];

    for (const tc of malformedPacks) {
      let caught: unknown;
      try {
        extractPackContext(tc.payload);
      } catch (err) {
        caught = err;
      }
      expect(caught, tc.name).toBeInstanceOf(StoryboardCliError);
      const cliErr = caught as StoryboardCliError;
      expect(cliErr.code, tc.name).toBe('CLI_INVALID_PROJECT_PACK');
      expect(cliErr.exitCode, tc.name).toBe(EXIT_CODES.VALIDATION_ERROR);

      const fileRel = `${tc.name}.storyboard.json`;
      writeFileSync(join(workDir, fileRel), JSON.stringify(tc.payload), 'utf8');
      const cliRes = runCli(['inspect', fileRel, '--json'], workDir);
      expect(cliRes.exitCode, tc.name).toBe(EXIT_CODES.VALIDATION_ERROR);
      expect(JSON.parse(cliRes.stdout).error.code, tc.name).toBe('CLI_INVALID_PROJECT_PACK');
    }
  });

  it('redacts URL credentials, auth headers, API key headers, Bearer tokens, and token prefixes linearly', () => {
    const input = [
      'url=https://admin:s3cr3tPass@db.example.org:5432/prod',
      'Authorization: Bearer abcdef1234567890==',
      'Authorization: Basic dXNlcjpwYXNz',
      'X-Api-Key: secret-api-key-value',
      'ghp_1234567890abcdef',
      'github_pat_11AABBCCDDEEFF001122',
      'npm_1234567890abcdef',
      'AIzaSyDummyKeyValue1234567890',
    ].join(' | ');

    const redacted = redactSecrets(input);
    for (const leaked of [
      'admin:s3cr3tPass',
      's3cr3tPass',
      'abcdef1234567890==',
      'dXNlcjpwYXNz',
      'secret-api-key-value',
      'ghp_1234567890abcdef',
      'github_pat_11AABBCCDDEEFF001122',
      'npm_1234567890abcdef',
      'AIzaSyDummyKeyValue1234567890',
    ]) {
      expect(redacted).not.toContain(leaked);
    }
    expect(redacted).toContain('https://[REDACTED]@db.example.org:5432/prod');
    expect(redacted).toContain('Authorization: [REDACTED]');
    expect(redacted).toContain('X-Api-Key: [REDACTED]');
    expect(redactSecrets('storyboard://schemas/production-brief')).toBe('storyboard://schemas/production-brief');
  });

  it('contains zero `as unknown as` double-casts in commands.ts and all 4 domain compileGate.ts files', () => {
    const targets = [
      'packages/storyboard-sidecar/src/commands.ts',
      'packages/rpg-storyboard-domain/src/compileGate.ts',
      'packages/marketing-storyboard-domain/src/compileGate.ts',
      'packages/cinematic-storyboard-domain/src/compileGate.ts',
      'packages/screenplay-storyboard-domain/src/compileGate.ts',
    ];

    for (const rel of targets) {
      const content = readFileSync(join(REPO_ROOT, rel), 'utf8');
      const matches = content.match(/\bas\s+unknown\s+as\b/g) ?? [];
      expect(matches, `${rel} must contain zero 'as unknown as' casts`).toHaveLength(0);
    }
  });
});

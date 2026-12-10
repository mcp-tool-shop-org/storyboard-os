// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import {
  buildFidelityReport,
  detectWrongArtifactKind,
  parseCompileInput,
} from './compileTypes';
import { VERSION } from './version';

describe('compileTypes (Post-C4 shared contract)', () => {
  it('parses valid JSON strings and plain objects, rejecting invalid JSON and non-objects', () => {
    expect(parseCompileInput('{"formatVersion":1}')).toEqual({
      ok: true,
      data: { formatVersion: 1 },
    });
    expect(parseCompileInput({ formatVersion: 3 })).toEqual({
      ok: true,
      data: { formatVersion: 3 },
    });

    const badJson = parseCompileInput('{unterminated');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.issue.code).toBe('COMPILE_INVALID_JSON');

    for (const bad of [null, 42, ['a'], '[]', 'null']) {
      const res = parseCompileInput(bad);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.issue.code).toBe('COMPILE_SCHEMA_INVALID');
    }
  });

  it('rejects .storyboard.json Project Packs and raw Storyboard graphs', () => {
    const packIssue = detectWrongArtifactKind({
      kind: 'storyboard-project-pack',
      schemaVersion: 1,
      domain: 'rpg',
    });
    expect(packIssue?.code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const rawBoardIssue = detectWrongArtifactKind({
      id: 'b1',
      frames: [],
      connections: [],
    });
    expect(rawBoardIssue?.code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    expect(detectWrongArtifactKind({ formatVersion: 1, beats: [] })).toBeNull();
  });

  it('derives lossless flag on CompileFidelityReport and exports VERSION', () => {
    expect(buildFidelityReport()).toEqual({ lossless: true, notices: [] });
    const approx = buildFidelityReport([
      { kind: 'approximated', code: 'TEST', path: '/a', message: 'approx' },
    ]);
    expect(approx.lossless).toBe(false);
    expect(approx.notices).toHaveLength(1);
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });
});

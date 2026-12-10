// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createCampaignFromTemplate } from './templates';
import { generateCampaignHandoff, generateProjectCampaignHandoff } from './handoff';
import { createCampaignProject } from './project';
import { gateCampaignHandoff } from './compileGate';
import {
  compileCampaignToCsv,
  compileCampaignToTasksJson,
  escapeCsvCell,
} from './compileCampaignTasks';
import { VERSION } from './version';

describe('Marketing Post-C4 compileGate & compileCampaignTasks', () => {
  it('compiles all 3 Gold templates and live ProjectCampaignHandoff to JSON and RFC 4180 CSV', () => {
    for (const tid of ['product_launch', 'campaign_funnel', 'content_to_conversion'] as const) {
      const board = createCampaignFromTemplate(tid, { id: `camp-${tid}`, title: `Campaign ${tid}` });
      const handoff = generateCampaignHandoff(board);
      const jsonRes = compileCampaignToTasksJson(handoff);
      expect(jsonRes.ok).toBe(true);
      if (jsonRes.ok) {
        expect(jsonRes.artifact.kind).toBe('marketing-task-manifest');
        expect(jsonRes.artifact.sourceFormatVersion).toBe(1);
        expect(jsonRes.artifact.tasks.length).toBeGreaterThan(0);
        expect(jsonRes.fidelity.lossless).toBe(true);
      }

      const csvRes = compileCampaignToCsv(JSON.stringify(handoff));
      expect(csvRes.ok).toBe(true);
      if (csvRes.ok) {
        expect(csvRes.artifact.endsWith('\r\n')).toBe(true);
        expect(csvRes.artifact.split('\r\n')[0]).toContain('"taskId","beatId"');
      }
    }

    const project = createCampaignProject({ title: 'Q4 Launch', templateId: 'product_launch' });
    const projHandoff = generateProjectCampaignHandoff(project);
    const projJson = compileCampaignToTasksJson(projHandoff);
    expect(projJson.ok).toBe(true);
    if (projJson.ok) {
      expect(projJson.artifact.campaignId).toBe(project.id);
      expect(projJson.artifact.campaignTitle).toBe('Q4 Launch');
    }
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('rejects Project Packs, raw boards, foreign $schema, wrong formatVersion, invalid shape, and strict blocked beats', () => {
    const packRes = gateCampaignHandoff({ kind: 'storyboard-project-pack', schemaVersion: 1, domain: 'marketing' });
    expect(packRes.ok).toBe(false);
    if (!packRes.ok) expect(packRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const rawBoard = createCampaignFromTemplate('product_launch', { id: 'raw-launch', title: 'Raw Launch' });
    const boardRes = gateCampaignHandoff(rawBoard);
    expect(boardRes.ok).toBe(false);
    if (!boardRes.ok) expect(boardRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const badJson = compileCampaignToCsv('{bad');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.issues[0].code).toBe('COMPILE_INVALID_JSON');

    const foreign = gateCampaignHandoff({
      $schema: 'https://storyboard-os.dev/schemas/rpg/quest-handoff.json',
      formatVersion: 1,
    });
    expect(foreign.ok).toBe(false);
    if (!foreign.ok) expect(foreign.issues[0].code).toBe('COMPILE_SCHEMA_ID_MISMATCH');

    const badVer = gateCampaignHandoff({ formatVersion: 3 });
    expect(badVer.ok).toBe(false);
    if (!badVer.ok) expect(badVer.issues[0].code).toBe('COMPILE_UNSUPPORTED_FORMAT_VERSION');

    const badShape = compileCampaignToTasksJson({ formatVersion: 1, id: '' });
    expect(badShape.ok).toBe(false);
    if (!badShape.ok) expect(badShape.issues[0].code).toBe('COMPILE_SCHEMA_INVALID');

    const blockedBoard = createCampaignFromTemplate('product_launch', { id: 'blocked-launch', title: 'Blocked Launch' });
    const baseHandoff = generateCampaignHandoff(blockedBoard);
    const blockedHandoff = {
      ...baseHandoff,
      blockedIds: [baseHandoff.beats[0].id],
    };
    const strictRes = gateCampaignHandoff(blockedHandoff, { strict: true });
    expect(strictRes.ok).toBe(false);
    if (!strictRes.ok) expect(strictRes.issues[0].code).toBe('COMPILE_BLOCKED_FRAMES');
  });

  it('neutralizes OWASP CSV formula injection hazards across arbitrary strings', () => {
    for (const hazard of ['=CMD()', '+1+1', '-2+3', '@SUM(A1)', '  =1+1', '\t=1', '\r=1', '\n+1']) {
      const escaped = escapeCsvCell(hazard);
      expect(escaped.startsWith('"\'')).toBe(true);
      expect(escaped.endsWith('"')).toBe(true);
    }
    expect(escapeCsvCell('normal "quoted" text')).toBe('"normal ""quoted"" text"');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(123)).toBe('"123"');

    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (s) => {
        const cell = escapeCsvCell(s);
        expect(cell.startsWith('"') && cell.endsWith('"')).toBe(true);
        const inner = cell.slice(1, -1);
        expect(inner).not.toContain('\0');
        expect(/^[=+\-@\t\r\n]/.test(inner)).toBe(false);
        expect(/^ +[=+\-@]/.test(inner)).toBe(false);
      }),
      { numRuns: 200 },
    );
  });
});

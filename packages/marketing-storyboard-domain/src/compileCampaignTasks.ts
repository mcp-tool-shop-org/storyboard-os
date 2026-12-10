// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-domain / compileCampaignTasks.ts ──────────────────────────────
//
// Post-C4 downstream compiler producing:
//   1. Deterministic MarketingTaskManifest JSON (`compileCampaignToTasksJson`)
//   2. OWASP formula-injection-neutralized RFC 4180 CRLF CSV (`compileCampaignToCsv`)
//
// Strictly downstream of `gateCampaignHandoff` (formatVersion: 1). Excludes
// due dates, owner assignments, and CRM fields per Marketing domain rules.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  buildFidelityReport,
  type CompileFidelityNotice,
  type CompileGateOptions,
  type CompileResult,
} from '@storyboard-os/core';
import {
  gateCampaignHandoff,
  isProjectCampaignHandoff,
  type MarketingCompilableHandoff,
} from './compileGate';

export type MarketingCompiledTaskKind =
  | 'checklist'
  | 'test_criterion'
  | 'approval_gate'
  | 'launch_event'
  | 'measurement_metric';

export interface MarketingCompiledTaskRow {
  readonly taskId: string;
  readonly beatId: string;
  readonly beatTitle: string;
  readonly beatType: string;
  readonly beatStatus: string;
  readonly kind: MarketingCompiledTaskKind;
  readonly description: string;
  readonly channel: string;
  readonly isOnCriticalPath: boolean;
  readonly blocksLaunch: boolean;
  readonly upstreamBeatIds: readonly string[];
  readonly downstreamBeatIds: readonly string[];
}

export interface MarketingTaskManifest {
  readonly kind: 'marketing-task-manifest';
  readonly manifestVersion: 1;
  readonly sourceFormatVersion: 1;
  readonly campaignId: string;
  readonly campaignTitle: string;
  readonly launchLevel: string;
  readonly tasks: readonly MarketingCompiledTaskRow[];
}

/**
 * Neutralize OWASP Spreadsheet Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`)
 * and emit RFC 4180 quoted CSV fields.
 */
export function escapeCsvCell(raw: unknown): string {
  const str = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
  const cleaned = str.replace(/\0/g, '');
  const trimmedLeading = cleaned.replace(/^ +/, '');
  const firstRaw = cleaned.charAt(0);
  const firstTrimmed = trimmedLeading.charAt(0);
  const isFormulaHazard =
    firstRaw === '=' ||
    firstRaw === '+' ||
    firstRaw === '-' ||
    firstRaw === '@' ||
    firstRaw === '\t' ||
    firstRaw === '\r' ||
    firstRaw === '\n' ||
    firstTrimmed === '=' ||
    firstTrimmed === '+' ||
    firstTrimmed === '-' ||
    firstTrimmed === '@';

  const safe = isFormulaHazard ? `'${cleaned}` : cleaned;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function buildManifest(handoff: MarketingCompilableHandoff): {
  manifest: MarketingTaskManifest;
  hasMultiEdgeFlattening: boolean;
} {
  const campaignId = isProjectCampaignHandoff(handoff) ? handoff.projectId : handoff.id;
  const campaignTitle = isProjectCampaignHandoff(handoff) ? handoff.projectTitle : handoff.title;
  const criticalSet = new Set(handoff.launch.criticalPathFrameIds);
  const blockedSet = new Set(handoff.blockedIds);

  const tasks: MarketingCompiledTaskRow[] = [];
  let hasMultiEdgeFlattening = false;

  for (const beat of handoff.beats) {
    const upstream = beat.incomingFromIds;
    const downstream = beat.outgoingBranches.map(b => b.toId);
    if (upstream.length > 1 || downstream.length > 1) {
      hasMultiEdgeFlattening = true;
    }

    const base = {
      beatId: beat.id,
      beatTitle: beat.title,
      beatType: beat.type,
      beatStatus: beat.status,
      channel: beat.channel ?? '',
      isOnCriticalPath: criticalSet.has(beat.id),
      blocksLaunch: blockedSet.has(beat.id) || beat.status === 'blocked',
      upstreamBeatIds: upstream,
      downstreamBeatIds: downstream,
    };

    beat.implementationChecklist.forEach((item, idx) => {
      tasks.push({ ...base, taskId: `${beat.id}:chk:${idx + 1}`, kind: 'checklist', description: item });
    });
    beat.testCriteria.forEach((item, idx) => {
      tasks.push({ ...base, taskId: `${beat.id}:tst:${idx + 1}`, kind: 'test_criterion', description: item });
    });
    beat.approvalRequirements.forEach((item, idx) => {
      tasks.push({ ...base, taskId: `${beat.id}:apv:${idx + 1}`, kind: 'approval_gate', description: item });
    });
    if (beat.type === 'launch_event') {
      tasks.push({
        ...base,
        taskId: `${beat.id}:launch`,
        kind: 'launch_event',
        description: beat.objective || beat.summary || beat.title,
      });
    }
    beat.metrics.forEach((item, idx) => {
      tasks.push({ ...base, taskId: `${beat.id}:met:${idx + 1}`, kind: 'measurement_metric', description: item });
    });
  }

  return {
    manifest: {
      kind: 'marketing-task-manifest',
      manifestVersion: 1,
      sourceFormatVersion: 1,
      campaignId,
      campaignTitle,
      launchLevel: handoff.launch.level,
      tasks,
    },
    hasMultiEdgeFlattening,
  };
}

/**
 * Compile a schema-valid Marketing Handoff (`formatVersion: 1`) into a
 * lossless `MarketingTaskManifest` JSON object.
 */
export function compileCampaignToTasksJson(
  input: unknown,
  options?: CompileGateOptions,
): CompileResult<MarketingTaskManifest> {
  const gated = gateCampaignHandoff(input, options);
  if (!gated.ok) {
    return { ok: false, issues: gated.issues };
  }
  const { manifest } = buildManifest(gated.handoff);
  return {
    ok: true,
    artifact: manifest,
    fidelity: buildFidelityReport(),
  };
}

const CSV_HEADERS = [
  'taskId',
  'beatId',
  'beatTitle',
  'beatType',
  'beatStatus',
  'kind',
  'description',
  'channel',
  'isOnCriticalPath',
  'blocksLaunch',
  'upstreamBeatIds',
  'downstreamBeatIds',
] as const;

/**
 * Compile a schema-valid Marketing Handoff (`formatVersion: 1`) into an
 * RFC 4180 CRLF CSV string with OWASP formula-injection neutralization.
 */
export function compileCampaignToCsv(
  input: unknown,
  options?: CompileGateOptions,
): CompileResult<string> {
  const gated = gateCampaignHandoff(input, options);
  if (!gated.ok) {
    return { ok: false, issues: gated.issues };
  }

  const { manifest, hasMultiEdgeFlattening } = buildManifest(gated.handoff);
  const rows: string[] = [CSV_HEADERS.map(h => escapeCsvCell(h)).join(',')];

  for (const t of manifest.tasks) {
    rows.push(
      [
        t.taskId,
        t.beatId,
        t.beatTitle,
        t.beatType,
        t.beatStatus,
        t.kind,
        t.description,
        t.channel,
        t.isOnCriticalPath ? 'true' : 'false',
        t.blocksLaunch ? 'true' : 'false',
        t.upstreamBeatIds.join(';'),
        t.downstreamBeatIds.join(';'),
      ]
        .map(v => escapeCsvCell(v))
        .join(','),
    );
  }

  const notices: CompileFidelityNotice[] = [];
  if (hasMultiEdgeFlattening) {
    notices.push({
      kind: 'approximated',
      code: 'GRAPH_EDGES_FLATTENED',
      path: '/beats',
      message:
        'Multi-edge incoming/outgoing campaign connections were flattened into semicolon-delimited CSV columns.',
    });
  }

  return {
    ok: true,
    artifact: `${rows.join('\r\n')}\r\n`,
    fidelity: buildFidelityReport(notices),
  };
}

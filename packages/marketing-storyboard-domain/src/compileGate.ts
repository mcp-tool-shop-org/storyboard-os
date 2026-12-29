// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-domain / compileGate.ts ───────────────────────────────────────
//
// Post-C4 schema gate for Marketing CampaignHandoff / ProjectCampaignHandoff
// (`formatVersion: 1`). Never throws; enforces bidirectional C4 boundary
// against `.storyboard.json` Project Packs and raw Storyboard graphs.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  detectWrongArtifactKind,
  parseCompileInput,
  type CompileGateIssue,
  type CompileGateOptions,
  type CompileGateResult,
} from '@storyboard-os/core';
import {
  CAMPAIGN_HANDOFF_SCHEMA_ID,
  HANDOFF_FORMAT_VERSION,
  PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID,
  validateCampaignHandoff,
  validateProjectCampaignHandoff,
  type CampaignHandoff,
  type ProjectCampaignHandoff,
} from './handoff';

export type MarketingCompilableHandoff = CampaignHandoff | ProjectCampaignHandoff;

export function isProjectCampaignHandoff(
  handoff: MarketingCompilableHandoff,
): handoff is ProjectCampaignHandoff {
  return 'projectId' in handoff && typeof handoff.projectId === 'string';
}

/**
 * No-throw Post-C4 compile gate for Marketing `CampaignHandoff` and
 * `ProjectCampaignHandoff` (`formatVersion: 1`).
 */
export function gateCampaignHandoff(
  input: unknown,
  options?: CompileGateOptions,
): CompileGateResult<MarketingCompilableHandoff> {
  const parsed = parseCompileInput(input);
  if (!parsed.ok) {
    return { ok: false, issues: [parsed.issue] };
  }

  const wrongKind = detectWrongArtifactKind(parsed.data);
  if (wrongKind) {
    return { ok: false, issues: [wrongKind] };
  }

  const data = parsed.data;
  if (
    data.$schema !== undefined &&
    data.$schema !== CAMPAIGN_HANDOFF_SCHEMA_ID &&
    data.$schema !== PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID
  ) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_SCHEMA_ID_MISMATCH',
          path: '/$schema',
          message: `Expected Marketing handoff $schema (${CAMPAIGN_HANDOFF_SCHEMA_ID} or ${PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID}), got "${String(data.$schema)}".`,
          hint: 'Use the Marketing campaign handoff exporter; RPG or Cinematic handoffs cannot be compiled by Marketing adapters.',
          retryable: false,
        },
      ],
    };
  }

  if (data.formatVersion !== HANDOFF_FORMAT_VERSION) {
    return {
      ok: false,
      issues: [
        {
          code: 'COMPILE_UNSUPPORTED_FORMAT_VERSION',
          path: '/formatVersion',
          message: `Expected Marketing handoff formatVersion ${HANDOFF_FORMAT_VERSION}, got ${JSON.stringify(data.formatVersion)}.`,
          hint: 'Only formatVersion 1 Marketing campaign handoffs are supported by this compiler.',
          retryable: false,
        },
      ],
    };
  }

  const isProject =
    data.$schema === PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID ||
    (typeof data.projectId === 'string' && typeof data.projectTitle === 'string');

  const validation = isProject
    ? validateProjectCampaignHandoff(
        // Preserve backwards compatibility for legacy ProjectCampaignHandoff exports carrying CAMPAIGN_HANDOFF_SCHEMA_ID.
        data.$schema === CAMPAIGN_HANDOFF_SCHEMA_ID || data.$schema === undefined
          ? { ...data, $schema: PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID }
          : data,
      )
    : validateCampaignHandoff(data);

  if (!validation.valid) {
    const expectedSchema = isProject
      ? 'project-campaign-handoff.schema.json'
      : 'campaign-handoff.schema.json';
    const issues: CompileGateIssue[] = validation.errors.map(err => ({
      code: 'COMPILE_SCHEMA_INVALID',
      path: err.path ? `/${err.path.replace(/\./g, '/')}` : '/',
      message: err.message,
      hint: `Fix the Marketing campaign handoff so it satisfies ${expectedSchema}.`,
      retryable: false,
    }));
    return { ok: false, issues };
  }

  const handoff = data as unknown as MarketingCompilableHandoff;
  if (options?.strict && handoff.blockedIds.length > 0) {
    return {
      ok: false,
      issues: handoff.blockedIds.map(id => ({
        code: 'COMPILE_BLOCKED_FRAMES',
        path: `/beats/${id}`,
        message: `Campaign beat "${id}" is blocked.`,
        hint: 'Resolve all BLOCKED launch blockers before running strict compilation.',
        retryable: false,
      })),
    };
  }

  return { ok: true, handoff };
}

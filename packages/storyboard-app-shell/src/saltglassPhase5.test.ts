// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / saltglassPhase5.test.ts ──────────────────────────
//
// Project Saltglass Phase 5 verification suite covering:
//   1. All 7 WCAG 2.1 AA badge & pill polarity swatches (including #75757A
//      Zinc dead-zone escalation to #ffffff pure white >= 4.58:1)
//   2. 6-stage `autoLayoutFrames` + `hydrateVariantOperationsLayout` on a
//      10-frame cyclic graph with a 3-node Tarjan SCC loop
//      (`mkt_approval_05 -> mkt_launch_06 -> mkt_measure_08 -> mkt_approval_05`)
//      and unpositioned AI-pitched frames (8 px grid snap, 0 AABB overlaps)
//   3. `preparePatchReview` + `useProjectHistory` 50-step Undo ring on 3
//      contrastive RPG Saltglass variants, single-step Undo digest rotation,
//      and immediate stale `basePackDigest` detection on un-updated replay.
// ─────────────────────────────────────────────────────────────────────────────

import { createRequire } from 'node:module';
import React from 'react';
import { describe, expect, it } from 'vitest';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  autoLayoutFrames,
  canonicalBoardDigest,
  hydrateVariantOperationsLayout,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type FrameRect,
  type MinimalLayoutConnection,
  type MinimalLayoutFrame,
  type Storyboard,
} from '@storyboard-os/core';
import {
  DEFAULT_UNDO_LIMIT,
  contrastRatio,
  pickBadgeTextColor,
  resolveBadgeColors,
  preparePatchReview,
  useProjectHistory,
  type ProjectHistoryControls,
} from './index';

const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

function rectsStrictlyOverlap(a: FrameRect, b: FrameRect): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

describe('Project Saltglass Phase 5 — WCAG 2.1 AA Badge & Pill Contrast Polarity', () => {
  it('resolves all 7 Saltglass swatches to WCAG 2.1 AA foreground polarity and escalates #75757A dead-zone to #ffffff', () => {
    const swatches: ReadonlyArray<{
      readonly label: string;
      readonly bgHex: string;
      readonly expectedFg: string;
      readonly minContrast: number;
    }> = [
      { label: 'RPG hook', bgHex: '#EAB308', expectedFg: '#09090b', minContrast: 10.3 },
      { label: 'RPG npc_beat', bgHex: '#22C55E', expectedFg: '#09090b', minContrast: 8.7 },
      { label: 'Persona Pill Teal', bgHex: '#0D9488', expectedFg: '#09090b', minContrast: 5.3 },
      { label: 'RPG encounter', bgHex: '#EF4444', expectedFg: '#09090b', minContrast: 5.2 },
      { label: 'RPG choice', bgHex: '#8B5CF6', expectedFg: '#09090b', minContrast: 4.69 },
      { label: 'RPG consequence', bgHex: '#6B7280', expectedFg: '#fafafa', minContrast: 4.6 },
      {
        label: 'Zinc Dead-Zone Neutral Stance Pill',
        bgHex: '#75757A',
        expectedFg: '#ffffff',
        minContrast: 4.58,
      },
    ];

    // Explicitly prove #75757A sits inside the Zinc token dead-zone where both #fafafa and #09090b fail 4.5:1
    const deadZoneVsLight = contrastRatio('#75757A', '#fafafa')!;
    const deadZoneVsDark = contrastRatio('#75757A', '#09090b')!;
    expect(deadZoneVsLight).toBeCloseTo(4.39, 2);
    expect(deadZoneVsLight).toBeLessThan(4.5);
    expect(deadZoneVsDark).toBeCloseTo(4.34, 2);
    expect(deadZoneVsDark).toBeLessThan(4.5);

    for (const s of swatches) {
      const picked = pickBadgeTextColor(s.bgHex);
      expect(picked, `${s.label} (${s.bgHex}) text color`).toBe(s.expectedFg);

      const ratio = contrastRatio(picked, s.bgHex)!;
      expect(ratio, `${s.label} (${s.bgHex}) contrast`).toBeGreaterThanOrEqual(s.minContrast);
      expect(ratio).toBeGreaterThanOrEqual(4.5);

      const resolved = resolveBadgeColors(s.bgHex, 'solid');
      expect(resolved).not.toBeNull();
      expect(resolved!.textColor).toBe(s.expectedFg);
      expect(resolved!.contrastRatio).toBeGreaterThanOrEqual(s.minContrast);
    }
  });
});

describe('Project Saltglass Phase 5 — 6-Stage Cyclic DAG Auto-Layout & Hydration', () => {
  it('terminates on a 10-frame cyclic graph with 3-node Tarjan SCC (mkt_approval_05 -> mkt_launch_06 -> mkt_measure_08 -> mkt_approval_05) + unpositioned AI frames with 8 px grid snap and 0 AABB overlaps', () => {
    const anchoredFrames: MinimalLayoutFrame[] = [
      { id: 'mkt_audience_01', position: { x: 80, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_message_02', position: { x: 448, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_touchpoint_03', position: { x: 816, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_asset_04', position: { x: 1184, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_approval_05', position: { x: 1552, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_launch_06', position: { x: 1920, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_followup_07', position: { x: 2288, y: 80 }, size: { width: 280, height: 168 } },
      { id: 'mkt_measure_08', position: { x: 2288, y: 312 }, size: { width: 280, height: 168 } },
    ];

    // Two unpositioned AI-pitched frames (omitted position/size) joining the 3-node SCC cycle
    const unpositionedAiFrames: MinimalLayoutFrame[] = [
      { id: 'mkt_ai_retarget_09', position: null, size: null },
      { id: 'mkt_ai_audit_10', parentFrameId: 'mkt_approval_05', position: undefined, size: undefined },
    ];

    const allFrames: MinimalLayoutFrame[] = [...anchoredFrames, ...unpositionedAiFrames];
    const cyclicConnections: MinimalLayoutConnection[] = [
      { id: 'c01', fromFrameId: 'mkt_audience_01', toFrameId: 'mkt_message_02' },
      { id: 'c02', fromFrameId: 'mkt_message_02', toFrameId: 'mkt_touchpoint_03' },
      { id: 'c03', fromFrameId: 'mkt_touchpoint_03', toFrameId: 'mkt_asset_04' },
      { id: 'c04', fromFrameId: 'mkt_asset_04', toFrameId: 'mkt_approval_05' },
      // 3-node Tarjan SCC feedback loop: mkt_approval_05 -> mkt_launch_06 -> mkt_measure_08 -> mkt_approval_05
      { id: 'c05_scc', fromFrameId: 'mkt_approval_05', toFrameId: 'mkt_launch_06' },
      { id: 'c06_scc', fromFrameId: 'mkt_launch_06', toFrameId: 'mkt_measure_08' },
      { id: 'c08_scc_back', fromFrameId: 'mkt_measure_08', toFrameId: 'mkt_approval_05' },
      { id: 'c07', fromFrameId: 'mkt_launch_06', toFrameId: 'mkt_followup_07' },
      { id: 'c09', fromFrameId: 'mkt_measure_08', toFrameId: 'mkt_ai_retarget_09' },
      { id: 'c10', fromFrameId: 'mkt_approval_05', toFrameId: 'mkt_ai_audit_10' },
    ];

    for (const mode of ['incremental', 'full'] as const) {
      const layout = autoLayoutFrames(allFrames, cyclicConnections, { mode, gridSnap: 8 });
      expect(layout.placements.size).toBe(10);
      // Tarjan SCC detects the 3-node cycle back-edge cleanly without hanging
      expect(layout.feedbackConnectionIds).toContain('c08_scc_back');

      const rects = [...layout.placements.entries()];
      for (const [frameId, rect] of rects) {
        expect(Number.isFinite(rect.x), `${mode}:${frameId}.x finite`).toBe(true);
        expect(Number.isFinite(rect.y), `${mode}:${frameId}.y finite`).toBe(true);
        expect(rect.x % 8, `${mode}:${frameId}.x 8px snapped (${rect.x})`).toBe(0);
        expect(rect.y % 8, `${mode}:${frameId}.y 8px snapped (${rect.y})`).toBe(0);
      }

      // 0 pairwise AABB bounding-box overlaps across all 45 frame pairs
      let overlapCount = 0;
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          if (rectsStrictlyOverlap(rects[i][1], rects[j][1])) {
            overlapCount += 1;
          }
        }
      }
      expect(overlapCount, `${mode} pairwise AABB overlaps`).toBe(0);
    }

    // Also verify Stage-6 `hydrateVariantOperationsLayout` on unpositioned `add_frame` patch ops
    const baseBoard: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> = {
      id: 'sb-saltglass-mkt',
      title: 'Saltglass Launch Loop',
      frames: anchoredFrames.map((f) => ({
        id: f.id,
        type: 'touchpoint',
        title: f.id,
        summary: 'Cyclic campaign beat',
        position: f.position!,
        size: f.size!,
        content: {},
        annotations: [],
      })),
      connections: cyclicConnections
        .filter((c) => !c.toFrameId.startsWith('mkt_ai_'))
        .map((c) => ({ ...c, type: 'funnel_step' })),
    };

    const hydratedOps = hydrateVariantOperationsLayout(baseBoard, [
      {
        op: 'add_frame',
        frame: {
          id: 'mkt_ai_retarget_09',
          type: 'follow_up',
          title: 'Retarget Cohort',
          summary: 'AI-pitched unpositioned follow-up beat',
        },
      },
      {
        op: 'add_frame',
        frame: {
          id: 'mkt_ai_audit_10',
          type: 'approval',
          title: 'Compliance Sign-Off',
          summary: 'AI-pitched child approval gate',
          parentFrameId: 'mkt_approval_05',
        },
      },
      {
        op: 'add_connection',
        connection: {
          id: 'c09',
          fromFrameId: 'mkt_measure_08',
          toFrameId: 'mkt_ai_retarget_09',
          type: 'feedback_loop',
        },
      },
    ]);

    const addedFrames = hydratedOps
      .filter((op): op is Extract<typeof op, { op: 'add_frame' }> => op.op === 'add_frame')
      .map((op) => op.frame);
    expect(addedFrames).toHaveLength(2);
    for (const af of addedFrames) {
      expect(af.position.x % 8).toBe(0);
      expect(af.position.y % 8).toBe(0);
      for (const existing of baseBoard.frames) {
        expect(
          rectsStrictlyOverlap(
            { ...af.position, ...af.size },
            { ...existing.position, ...existing.size },
          ),
        ).toBe(false);
      }
    }
  });
});

describe('Project Saltglass Phase 5 — Contrastive Patch Review + 50-Step useProjectHistory Undo Ring', () => {
  it('simulates 3 RPG Saltglass variants with persona/stance chips, commits var_c_exile_ransom as 1 Undo step rotating digest, and flags stale basePackDigest on replay', () => {
    const initialBoard: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> = {
      id: 'sb-saltglass-belfry',
      title: 'The Saltglass Sluice',
      frames: [
        {
          id: 'rpg_hook_01',
          type: 'hook',
          title: 'Flooded Sluice Gate',
          summary: 'Tidewater rises beneath the Saltglass belfry.',
          position: { x: 80, y: 80 },
          size: { width: 280, height: 168 },
          content: { stateChanges: ['flag:sluice_alert=true'] },
          annotations: [],
        },
        {
          id: 'rpg_choice_02',
          type: 'choice',
          title: 'Confront Warden Vayne',
          summary: 'Negotiate passage or force the sluice wheel.',
          position: { x: 448, y: 80 },
          size: { width: 280, height: 168 },
          content: {},
          annotations: [],
        },
      ],
      connections: [
        { id: 'c_hook_choice', fromFrameId: 'rpg_hook_01', toFrameId: 'rpg_choice_02', type: 'leads_to' },
      ],
    };

    const baseDigest = canonicalBoardDigest(initialBoard);
    const saltglassProposal = {
      kind: PATCH_PROPOSAL_KIND,
      schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
      proposalId: 'prop-saltglass-rpg-01',
      domain: 'rpg',
      projectId: 'proj-saltglass-rpg',
      basePackDigest: baseDigest,
      baseUpdatedAt: '2026-12-17T12:00:00.000Z',
      createdAt: '2026-12-17T12:05:00.000Z',
      variants: [
        {
          variantId: 'var_c_exile_ransom',
          label: 'Belfry Captivity & Exile Ransom',
          rationale: 'Replaces lethal TPK with fail-forward captivity in the flooded belfry.',
          tradeOffs: 'Adds ransom debt flag that gates Harbor merchant discounts.',
          personaId: 'quest-architect',
          stanceLabel: 'Fail-Forward Belfry Captivity',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'rpg_conseq_ransom',
                type: 'consequence',
                title: 'Belfry Ransom Ledger',
                summary: 'Warden locks party in upper belfry until smugglers post bail.',
                content: { stateChanges: ['flag:belfry_ransom_owed=true'] },
              },
            },
            {
              op: 'add_connection',
              connection: {
                id: 'c_choice_ransom',
                fromFrameId: 'rpg_choice_02',
                toFrameId: 'rpg_conseq_ransom',
                type: 'Failure',
              },
            },
          ],
        },
        {
          variantId: 'var_d_blood_tithe',
          label: 'Civic Blood Tithe Scapegoat',
          rationale: 'Frames the party for sabotaging the sluice levy before the Magistrate.',
          tradeOffs: 'Locks out Civic Watch alliance in Act 2.',
          personaId: 'grimdark-lorekeeper',
          stanceLabel: 'Civic Tithe Scapegoat',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'rpg_conseq_tithe',
                type: 'consequence',
                title: 'Magistrate Scapegoat Warrant',
                summary: 'Civic Watch posts blood-tithe bounty across Saltglass docks.',
                content: { stateChanges: ['flag:civic_warrant_active=true'] },
              },
            },
            {
              op: 'add_connection',
              connection: {
                id: 'c_choice_tithe',
                fromFrameId: 'rpg_choice_02',
                toFrameId: 'rpg_conseq_tithe',
                type: 'Branch',
              },
            },
          ],
        },
        {
          variantId: 'var_e_vayne_betrayal',
          label: 'Vayne Smuggler Extraction',
          rationale: 'Reveals Vayne secretly sells sluice access to night-tide smugglers.',
          tradeOffs: 'Requires trusting Vayne during the sluice ambush.',
          personaId: 'reactive-psychologist',
          stanceLabel: 'Vayne Smuggler Extraction',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'rpg_npc_vayne_turn',
                type: 'npc_beat',
                title: 'Vayne Secret Barge Signal',
                summary: 'Vayne flashes lantern code to smuggler skiff below the weir.',
                content: { stateChanges: ['flag:vayne_smuggler_pact=true'] },
              },
            },
            {
              op: 'add_connection',
              connection: {
                id: 'c_choice_vayne',
                fromFrameId: 'rpg_choice_02',
                toFrameId: 'rpg_npc_vayne_turn',
                type: 'Unlocks',
              },
            },
          ],
        },
      ],
    };

    // 1. Prepare contrastive review & verify all 3 variants + persona/stance metadata + distinct digests
    const review = preparePatchReview(JSON.stringify(saltglassProposal), initialBoard, 'rpg');
    expect(review.ok).toBe(true);
    if (!review.ok) return;
    expect(review.stale).toBe(false);
    expect(review.currentDigest).toBe(baseDigest);
    expect(review.variants).toHaveLength(3);

    expect(
      review.variants.map((v) => ({
        id: v.variant.variantId,
        persona: v.variant.personaId,
        stance: v.variant.stanceLabel,
        ok: v.ok,
      })),
    ).toEqual([
      {
        id: 'var_c_exile_ransom',
        persona: 'quest-architect',
        stance: 'Fail-Forward Belfry Captivity',
        ok: true,
      },
      {
        id: 'var_d_blood_tithe',
        persona: 'grimdark-lorekeeper',
        stance: 'Civic Tithe Scapegoat',
        ok: true,
      },
      {
        id: 'var_e_vayne_betrayal',
        persona: 'reactive-psychologist',
        stance: 'Vayne Smuggler Extraction',
        ok: true,
      },
    ]);

    const variantDigests = new Set(review.variants.map((v) => v.resultDigest));
    expect(variantDigests.size).toBe(3);
    expect(variantDigests.has(baseDigest)).toBe(false);

    // 2. Mount real `useProjectHistory` (50-step Undo ring) and commit `var_c_exile_ransom` as 1 Undo step
    interface RpgProjectShell {
      readonly id: string;
      readonly storyboard: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>;
    }

    const historyEvents: Array<{ source: 'commit' | 'undo' | 'redo'; digest: string }> = [];
    let controls!: ProjectHistoryControls<RpgProjectShell>;

    function HistoryHarness() {
      controls = useProjectHistory<RpgProjectShell>(
        { id: 'proj-saltglass-rpg', storyboard: initialBoard },
        {
          limit: DEFAULT_UNDO_LIMIT,
          bindKeyboardShortcuts: false,
          onChange: (proj, _scope, source) => {
            historyEvents.push({
              source,
              digest: canonicalBoardDigest(proj.storyboard),
            });
          },
        },
      );
      return React.createElement('output', null, controls.project.id);
    }

    expect(DEFAULT_UNDO_LIMIT).toBe(50);
    expect(renderToStaticMarkup(React.createElement(HistoryHarness))).toContain('proj-saltglass-rpg');
    expect(controls.canUndo).toBe(false);

    const chosen = review.variants.find((v) => v.variant.variantId === 'var_c_exile_ransom')!;
    const committedBoard = chosen.resultBoard!;
    const rotatedDigest = chosen.resultDigest!;
    expect(rotatedDigest).not.toBe(baseDigest);

    // Commit chosen variant as 1 atomic step on the 50-step Undo ring
    controls.commit({ id: 'proj-saltglass-rpg', storyboard: committedBoard });
    expect(controls.projectRef.current.storyboard.frames.map((f) => f.id)).toContain('rpg_conseq_ransom');
    expect(canonicalBoardDigest(controls.projectRef.current.storyboard)).toBe(rotatedDigest);
    expect(historyEvents).toEqual([{ source: 'commit', digest: rotatedDigest }]);

    // 3. Immediate replay of the un-updated patch against the rotated board MUST flag `stale: true`!
    const replayOnRotated = preparePatchReview(
      JSON.stringify(saltglassProposal),
      controls.projectRef.current.storyboard,
      'rpg',
    );
    expect(replayOnRotated.ok).toBe(true);
    if (replayOnRotated.ok) {
      expect(replayOnRotated.stale).toBe(true);
      expect(replayOnRotated.currentDigest).toBe(rotatedDigest);
    }

    // 4. Single Undo step restores exact pre-patch board & basePackDigest (and clears `stale`!)
    const undone = controls.undo();
    expect(undone).not.toBeNull();
    expect(canonicalBoardDigest(undone!.storyboard)).toBe(baseDigest);
    expect(historyEvents[1]).toEqual({ source: 'undo', digest: baseDigest });

    const afterUndoReview = preparePatchReview(
      JSON.stringify(saltglassProposal),
      controls.projectRef.current.storyboard,
      'rpg',
    );
    expect(afterUndoReview.ok).toBe(true);
    if (afterUndoReview.ok) {
      expect(afterUndoReview.stale).toBe(false);
    }
  });
});

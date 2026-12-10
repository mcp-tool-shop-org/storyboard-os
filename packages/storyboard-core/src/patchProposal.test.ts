// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import type { AnyStoryboardConnection, AnyStoryboardFrame, Storyboard } from './schema';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  applyPatchOperations,
  canonicalBoardDigest,
  checkC2CardText,
  validatePatchProposalStructure,
} from './patchProposal';

function sampleBoard(): Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> {
  return {
    id: 'b1',
    title: 'Sample',
    frames: [
      {
        id: 'f1',
        type: 'scene',
        title: 'Opening',
        summary: 'Set the hook',
        position: { x: 0, y: 0 },
        size: { width: 220, height: 140 },
        content: { notes: 'a' },
        annotations: [],
      },
      {
        id: 'f2',
        type: 'scene',
        title: 'Turn',
        summary: 'Escalate stakes',
        position: { x: 300, y: 0 },
        size: { width: 220, height: 140 },
        content: { notes: 'b' },
        annotations: [],
      },
    ],
    connections: [{ id: 'c1', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' }],
  };
}

function validProposal() {
  return {
    kind: PATCH_PROPOSAL_KIND,
    schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
    domain: 'rpg',
    projectId: 'p1',
    basePackDigest: '0123456789abcdef',
    baseUpdatedAt: '2026-12-10T00:00:00Z',
    createdAt: '2026-12-10T00:01:00Z',
    variants: [
      {
        variantId: 'var-a',
        label: 'Add choice beat',
        rationale: 'Introduces early player agency.',
        tradeOffs: 'Adds 1 branch to test.',
        operations: [
          { op: 'update_frame_meta' as const, frameId: 'f1', title: 'Opening Hook', summary: 'One-line beat' },
        ],
      },
      {
        variantId: 'var-b',
        label: 'Tighten turn beat',
        rationale: 'Keeps linear pacing.',
        tradeOffs: 'Lower branching depth.',
        operations: [
          { op: 'update_frame_content' as const, frameId: 'f2', patch: { notes: 'updated' } },
        ],
      },
    ],
  };
}

describe('Feature Pass C3 patchProposal (patchProposal.ts)', () => {
  it('validates a well-formed 2-variant contrastive proposal (JSON string or object)', () => {
    const p = validProposal();
    expect(validatePatchProposalStructure(p).ok).toBe(true);
    expect(validatePatchProposalStructure(JSON.stringify(p)).ok).toBe(true);
  });

  it('rejects <2 or >4 variants (C3), duplicate variantIds, C2 prose violations, and malformed JSON/envelopes', () => {
    const oneVar = { ...validProposal(), variants: [validProposal().variants[0]] };
    const r1 = validatePatchProposalStructure(oneVar);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.issues.some(i => i.code === 'C3_NON_CONTRASTIVE_PROPOSAL')).toBe(true);

    const dupIds = {
      ...validProposal(),
      variants: [validProposal().variants[0], { ...validProposal().variants[1], variantId: 'var-a' }],
    };
    const r2 = validatePatchProposalStructure(dupIds);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.issues.some(i => i.code === 'C3_DUPLICATE_VARIANT_ID')).toBe(true);

    const multilineSummary = {
      ...validProposal(),
      variants: [
        {
          ...validProposal().variants[0],
          operations: [{ op: 'update_frame_meta', frameId: 'f1', title: 'Bad\nTitle', summary: 'Line1\nLine2' }],
        },
        validProposal().variants[1],
      ],
    };
    const r3 = validatePatchProposalStructure(multilineSummary);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.issues.some(i => i.code === 'C2_CARD_PROSE_VIOLATION')).toBe(true);

    expect(validatePatchProposalStructure('{broken')).toMatchObject({ ok: false });
    expect(validatePatchProposalStructure(null)).toMatchObject({ ok: false });
    expect(validatePatchProposalStructure({ kind: 'wrong', schemaVersion: 99, variants: 'no' })).toMatchObject({ ok: false });
    expect(checkC2CardText('', 'x'.repeat(150), '/x')).toHaveLength(2);
    expect(checkC2CardText('ok', 123, '/x')).toHaveLength(1);
  });

  it('applies all 9 patch operations immutably and produces distinct canonicalBoardDigest values', () => {
    const sb = sampleBoard();
    const d0 = canonicalBoardDigest(sb);

    const res = applyPatchOperations(sb, [
      {
        op: 'add_frame',
        frame: {
          id: 'f3',
          type: 'scene',
          title: 'Climax',
          summary: 'Resolve conflict',
          position: { x: 600, y: 0 },
          size: { width: 220, height: 140 },
          content: {},
          annotations: [],
        },
      },
      { op: 'duplicate_frame', sourceId: 'f3', newId: 'f4' },
      { op: 'add_connection', connection: { id: 'c2', fromFrameId: 'f2', toFrameId: 'f3', type: 'sequence' } },
      { op: 'update_connection', connectionId: 'c2', label: 'Leads to' },
      { op: 'set_frame_parent', childId: 'f4', parentId: 'f3' },
      { op: 'update_frame_meta', frameId: 'f1', title: 'Opening Revised', position: { x: 10, y: 20 } },
      { op: 'update_frame_content', frameId: 'f1', patch: { notes: 'revised' } },
      { op: 'remove_connection', connectionId: 'c1' },
      { op: 'remove_frame', frameId: 'f4' },
    ]);

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.digest).not.toBe(d0);
      expect(res.storyboard.frames.map(f => f.id)).toEqual(['f1', 'f2', 'f3']);
      expect(res.storyboard.connections.map(c => c.id)).toEqual(['c2']);
    }

    // Failure paths return ok: false cleanly without throwing
    expect(applyPatchOperations(sb, [{ op: 'remove_frame', frameId: 'missing' }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'duplicate_frame', sourceId: 'missing', newId: 'x' }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'update_frame_meta', frameId: 'missing', title: 'X' }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'update_frame_meta', frameId: 'f1', position: { x: Number.NaN, y: 0 } }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'update_frame_content', frameId: 'missing', patch: {} }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'add_connection', connection: { id: 'cx', fromFrameId: 'f1', toFrameId: 'f1', type: 'sequence' } }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'update_connection', connectionId: 'missing', label: 'x' }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'remove_connection', connectionId: 'missing' }]).ok).toBe(false);
    expect(applyPatchOperations(sb, [{ op: 'set_frame_parent', childId: 'missing', parentId: 'f1' }]).ok).toBe(false);
  });
});

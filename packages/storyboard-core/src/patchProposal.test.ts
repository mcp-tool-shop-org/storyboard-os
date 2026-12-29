// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

  it('enforces strict parity between storyboard-patch.schema.json (oneOf 9 ops) and validatePatchProposalStructure', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const schemaPath = join(here, '../schema/storyboard-patch.schema.json');
    const docsMirrorPath = join(here, '../../../docs/schemas/storyboard-patch.schema.json');
    const raw = readFileSync(schemaPath, 'utf8');
    expect(readFileSync(docsMirrorPath, 'utf8')).toBe(raw);

    type SchemaNode = {
      $ref?: string;
      $defs?: Record<string, SchemaNode>;
      oneOf?: SchemaNode[];
      type?: string;
      const?: unknown;
      enum?: unknown[];
      minLength?: number;
      maxLength?: number;
      minimum?: number;
      minItems?: number;
      maxItems?: number;
      pattern?: string;
      required?: string[];
      properties?: Record<string, SchemaNode>;
      additionalProperties?: boolean;
      items?: SchemaNode;
    };

    const schema = JSON.parse(raw) as SchemaNode;

    function conforms(node: SchemaNode, data: unknown): boolean {
      if (node.$ref) {
        const target = schema.$defs?.[node.$ref.replace('#/$defs/', '')];
        if (!target) throw new Error(`Unresolved $ref: ${node.$ref}`);
        return conforms(target, data);
      }
      if (node.oneOf) {
        return node.oneOf.filter(branch => conforms(branch, data)).length === 1;
      }
      if (node.type) {
        const ok =
          (node.type === 'object' && data !== null && typeof data === 'object' && !Array.isArray(data)) ||
          (node.type === 'array' && Array.isArray(data)) ||
          (node.type === 'string' && typeof data === 'string') ||
          (node.type === 'number' && typeof data === 'number' && Number.isFinite(data)) ||
          (node.type === 'integer' && typeof data === 'number' && Number.isInteger(data)) ||
          (node.type === 'boolean' && typeof data === 'boolean');
        if (!ok) return false;
      }
      if (Object.hasOwn(node, 'const') && !Object.is(node.const, data)) return false;
      if (node.enum && !node.enum.includes(data)) return false;
      if (typeof data === 'string') {
        if (node.minLength !== undefined && data.length < node.minLength) return false;
        if (node.maxLength !== undefined && data.length > node.maxLength) return false;
        if (node.pattern !== undefined && !new RegExp(node.pattern).test(data)) return false;
      }
      if (typeof data === 'number' && node.minimum !== undefined && data < node.minimum) return false;
      if (Array.isArray(data)) {
        if (node.minItems !== undefined && data.length < node.minItems) return false;
        if (node.maxItems !== undefined && data.length > node.maxItems) return false;
        if (node.items && !data.every(item => conforms(node.items!, item))) return false;
      }
      if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
        const obj = data as Record<string, unknown>;
        for (const req of node.required ?? []) {
          if (!Object.hasOwn(obj, req) || obj[req] === undefined) return false;
        }
        const props = node.properties ?? {};
        for (const [k, v] of Object.entries(obj)) {
          if (v === undefined) continue;
          if (Object.hasOwn(props, k)) {
            if (!conforms(props[k], v)) return false;
          } else if (node.additionalProperties === false) {
            return false;
          }
        }
      }
      return true;
    }

    // All 9 valid operations (including unpositioned add_frame for auto-layout hydration)
    const allNineOpsProposal = {
      ...validProposal(),
      variants: [
        {
          ...validProposal().variants[0],
          personaId: 'quest_architect',
          stanceLabel: 'Branching Tension',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'f-auto',
                type: 'scene',
                title: 'Unpositioned Frame',
                summary: 'Hydrated by auto-layout.',
              },
            },
            { op: 'remove_frame', frameId: 'f2' },
            { op: 'duplicate_frame', sourceId: 'f1', newId: 'f1-dup', dx: 48, dy: 48, titleSuffix: ' (Copy)' },
            { op: 'update_frame_meta', frameId: 'f1', title: 'Updated', summary: 'Clean summary', position: { x: 80, y: 80 } },
            { op: 'update_frame_content', frameId: 'f1', patch: { notes: 'patched' } },
          ],
        },
        {
          ...validProposal().variants[1],
          operations: [
            { op: 'add_connection', connection: { id: 'c2', fromFrameId: 'f1', toFrameId: 'f2', type: 'choice', label: 'Take bridge' } },
            { op: 'update_connection', connectionId: 'c1', type: 'consequence', label: 'Aftermath' },
            { op: 'remove_connection', connectionId: 'c1' },
            { op: 'set_frame_parent', childId: 'f2', parentId: 'f1' },
          ],
        },
      ],
    };

    expect(conforms(schema, allNineOpsProposal)).toBe(true);
    expect(validatePatchProposalStructure(allNineOpsProposal).ok).toBe(true);

    // Negative parity cases rejected by BOTH JSON Schema and validatePatchProposalStructure
    const invalidCases: Array<[string, unknown]> = [
      ['short basePackDigest', { ...validProposal(), basePackDigest: 'short' }],
      ['unknown envelope property', { ...validProposal(), extraRoot: true }],
      [
        'unknown variant property',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], extraVar: 1 }, validProposal().variants[1]] },
      ],
      [
        'invalid personaId',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], personaId: 'Bad Persona!' }, validProposal().variants[1]] },
      ],
      [
        'multiline stanceLabel',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], stanceLabel: 'Line 1\nLine 2' }, validProposal().variants[1]] },
      ],
      [
        'add_frame missing frame',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'add_frame' }] }, validProposal().variants[1]] },
      ],
      [
        'add_frame unknown frame field',
        {
          ...validProposal(),
          variants: [
            {
              ...validProposal().variants[0],
              operations: [
                {
                  op: 'add_frame',
                  frame: { id: 'f3', type: 'scene', title: 'T', summary: 'S', rogueKey: 1 },
                },
              ],
            },
            validProposal().variants[1],
          ],
        },
      ],
      [
        'remove_frame missing frameId',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'remove_frame' }] }, validProposal().variants[1]] },
      ],
      [
        'duplicate_frame missing newId',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'duplicate_frame', sourceId: 'f1' }] }, validProposal().variants[1]] },
      ],
      [
        'update_frame_meta unknown field',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'update_frame_meta', frameId: 'f1', rogue: true }] }, validProposal().variants[1]] },
      ],
      [
        'update_frame_content missing patch',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'update_frame_content', frameId: 'f1' }] }, validProposal().variants[1]] },
      ],
      [
        'add_connection missing fromFrameId',
        {
          ...validProposal(),
          variants: [
            { ...validProposal().variants[0], operations: [{ op: 'add_connection', connection: { id: 'c2', toFrameId: 'f2', type: 'sequence' } }] },
            validProposal().variants[1],
          ],
        },
      ],
      [
        'update_connection missing connectionId',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'update_connection', label: 'X' }] }, validProposal().variants[1]] },
      ],
      [
        'remove_connection missing connectionId',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'remove_connection' }] }, validProposal().variants[1]] },
      ],
      [
        'set_frame_parent missing childId',
        { ...validProposal(), variants: [{ ...validProposal().variants[0], operations: [{ op: 'set_frame_parent', parentId: 'f1' }] }, validProposal().variants[1]] },
      ],
    ];

    for (const [label, payload] of invalidCases) {
      expect(conforms(schema, payload), `schema should reject: ${label}`).toBe(false);
      expect(validatePatchProposalStructure(payload).ok, `runtime validator should reject: ${label}`).toBe(false);
    }
  });
});

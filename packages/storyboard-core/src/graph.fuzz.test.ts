// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { AnyStoryboardConnection, AnyStoryboardFrame, Storyboard } from './schema';
import { validateStoryboard } from './validate';
import { collapseFan, expandFan } from './nest';
import {
  addConnection,
  addFrame,
  duplicateFrame,
  findStronglyConnectedComponents,
  removeConnection,
  removeFrameCascade,
  setFrameParent,
  topologicalOrderCycleSafe,
} from './graph';

describe('storyboard-core graph property-based fuzz suite', () => {
  it('arbitrary sequences of Tier-0 graph mutations always preserve validateStoryboard().valid === true', () => {
    const stepArb = fc.oneof(
      fc.record({ kind: fc.constant('add_frame' as const), idx: fc.integer({ min: 0, max: 12 }) }),
      fc.record({ kind: fc.constant('remove_frame' as const), idx: fc.integer({ min: 0, max: 12 }) }),
      fc.record({ kind: fc.constant('duplicate' as const), idx: fc.integer({ min: 0, max: 12 }) }),
      fc.record({
        kind: fc.constant('add_conn' as const),
        a: fc.integer({ min: 0, max: 12 }),
        b: fc.integer({ min: 0, max: 12 }),
        forbidCycles: fc.boolean(),
      }),
      fc.record({ kind: fc.constant('remove_conn' as const), idx: fc.integer({ min: 0, max: 12 }) }),
      fc.record({
        kind: fc.constant('set_parent' as const),
        child: fc.integer({ min: 0, max: 12 }),
        parent: fc.option(fc.integer({ min: 0, max: 12 }), { nil: undefined }),
      }),
      fc.record({ kind: fc.constant('toggle_collapse' as const), idx: fc.integer({ min: 0, max: 12 }), collapse: fc.boolean() }),
    );

    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 40 }), (steps) => {
        let seq = 1;
        let sb: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> = {
          id: 'fuzz-board',
          title: 'Fuzz Board',
          frames: [
            {
              id: 'f-0',
              type: 'scene',
              title: 'Root',
              summary: 'Opening frame',
              position: { x: 0, y: 0 },
              size: { width: 220, height: 140 },
              content: {},
              annotations: [],
            },
          ],
          connections: [],
        };

        for (const step of steps) {
          switch (step.kind) {
            case 'add_frame': {
              const id = `f-${seq++}`;
              const parent = sb.frames.length > 0 && step.idx % 3 === 0 ? sb.frames[step.idx % sb.frames.length].id : undefined;
              const newFrame: AnyStoryboardFrame = {
                id,
                type: 'scene',
                title: `Beat ${id}`,
                summary: 'Generated beat',
                position: { x: seq * 40, y: 0 },
                size: { width: 220, height: 140 },
                content: {},
                annotations: [],
                ...(parent ? { parentFrameId: parent } : {}),
              };
              const res = addFrame(sb, newFrame);
              if (res.ok) sb = res.storyboard;
              break;
            }
            case 'remove_frame': {
              const target = sb.frames[step.idx % sb.frames.length];
              const res = removeFrameCascade(sb, target.id);
              if (res.ok) sb = res.storyboard;
              break;
            }
            case 'duplicate': {
              const src = sb.frames[step.idx % sb.frames.length];
              const res = duplicateFrame(sb, src.id, `dup-${seq++}`);
              if (res.ok) sb = res.storyboard;
              break;
            }
            case 'add_conn': {
              const from = sb.frames[step.a % sb.frames.length];
              const to = sb.frames[step.b % sb.frames.length];
              const res = addConnection(
                sb,
                { id: `c-${seq++}`, fromFrameId: from.id, toFrameId: to.id, type: 'sequence' },
                { forbidCycles: step.forbidCycles },
              );
              if (res.ok) sb = res.storyboard;
              break;
            }
            case 'remove_conn': {
              if (sb.connections.length > 0) {
                const target = sb.connections[step.idx % sb.connections.length];
                const res = removeConnection(sb, target.id);
                if (res.ok) sb = res.storyboard;
              }
              break;
            }
            case 'set_parent': {
              const child = sb.frames[step.child % sb.frames.length];
              const parent = step.parent !== undefined ? sb.frames[step.parent % sb.frames.length].id : undefined;
              const res = setFrameParent(sb, child.id, parent);
              if (res.ok) sb = res.storyboard;
              break;
            }
            case 'toggle_collapse': {
              const target = sb.frames[step.idx % sb.frames.length];
              sb = step.collapse ? collapseFan(sb, target.id) : expandFan(sb, target.id);
              break;
            }
          }

          expect(validateStoryboard(sb).valid).toBe(true);
          const topo = topologicalOrderCycleSafe(sb);
          expect(topo.orderedIds).toHaveLength(sb.frames.length);
          expect(new Set(topo.orderedIds).size).toBe(sb.frames.length);

          const scc = findStronglyConnectedComponents(sb);
          expect(topo.hadCycles).toBe(scc.sccs.length > 0);
        }
      }),
      { numRuns: 120 },
    );
  });
});

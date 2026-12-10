// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — storage.fuzz.test.ts ────────────────────────────
//
// Property-based fuzz tests (fast-check) enforcing the no-throw seawall across
// Project Pack parsing, structural validators, soft-sanitizers, and IndexedDB
// store mutation sequences.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { IDBFactory } from 'fake-indexeddb';
import {
  createProjectStore,
  parseProjectPack,
  isHandoffDocument,
  isValidStoredFrame,
  isValidStoredConnection,
  isValidSingleBoardProject,
  isValidMultiBoardProject,
  softSanitizeSingleBoardProject,
  softSanitizeMultiBoardProject,
  projectPackFilename,
  type StoredProjectBase,
} from './index';

interface FuzzProject extends StoredProjectBase {
  storyboard: {
    id: string;
    title: string;
    frames: Array<{
      id: string;
      type: string;
      title: string;
      summary: string;
      position: { x: number; y: number };
      size: { width: number; height: number };
      content: Record<string, unknown>;
      annotations: unknown[];
    }>;
    connections: Array<{ id: string; fromFrameId: string; toFrameId: string; type: string }>;
  };
}

describe('@storyboard-os/storage — fast-check fuzz seawall', () => {
  it('parseProjectPack never throws on arbitrary JSON strings or values', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.anything()), (input) => {
        const res = parseProjectPack<FuzzProject>(input, {
          domain: 'rpg',
          currentSchemaVersion: 1,
          validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
          softSanitizeNewer: (v) => softSanitizeSingleBoardProject<FuzzProject>(v),
        });
        expect(typeof res.ok).toBe('boolean');
        if (!res.ok) {
          expect(typeof res.warning.code).toBe('string');
          expect(typeof res.warning.message).toBe('string');
        }
      }),
      { numRuns: 200 },
    );
  });

  it('any object carrying a finite formatVersion is always rejected as HANDOFF_NOT_PROJECT_PACK', () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.integer({ min: 1, max: 100 }), fc.string({ minLength: 1, maxLength: 12 })),
        fc.dictionary(fc.string({ minLength: 1, maxLength: 12 }), fc.jsonValue()),
        (fv, extra) => {
          const payload = { ...extra, formatVersion: fv };
          expect(isHandoffDocument(payload).isHandoff).toBe(true);
          const res = parseProjectPack<FuzzProject>(JSON.stringify(payload), {
            domain: 'rpg',
            currentSchemaVersion: 1,
            validate: () => ({ valid: true, errors: [] }),
          });
          expect(res.ok).toBe(false);
          if (!res.ok) {
            expect(res.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('structural validators and soft-sanitizers never throw on arbitrary values including hostile prototypes', () => {
    const hostile = [
      Object.assign(Object.create(null), { id: 'x', toString: 0 }),
      { id: 'x', type: 'scene', title: 'ok', content: {}, position: { x: NaN, y: 0 }, size: { width: 100, height: 100 } },
      { id: 'x', type: 'scene', title: 'ok', content: {}, position: { x: Infinity, y: 0 }, size: { width: 100, height: 100 } },
      { toString: 0, valueOf: 0 },
      Symbol('s'),
    ];
    for (const h of hostile) {
      expect(() => isValidStoredFrame(h)).not.toThrow();
      expect(() => isValidStoredConnection(h)).not.toThrow();
      expect(() => isValidSingleBoardProject(h)).not.toThrow();
      expect(() => isValidMultiBoardProject(h)).not.toThrow();
      expect(() => softSanitizeSingleBoardProject(h)).not.toThrow();
      expect(() => softSanitizeMultiBoardProject(h)).not.toThrow();
    }
    // NaN / Infinity positions must always be rejected.
    expect(isValidStoredFrame(hostile[1])).toBe(false);
    expect(isValidStoredFrame(hostile[2])).toBe(false);

    fc.assert(
      fc.property(fc.anything(), (value) => {
        expect(typeof isValidStoredFrame(value)).toBe('boolean');
        expect(typeof isValidStoredConnection(value)).toBe('boolean');
        expect(typeof isValidSingleBoardProject(value)).toBe('boolean');
        expect(typeof isValidMultiBoardProject(value)).toBe('boolean');
        softSanitizeSingleBoardProject(value);
        softSanitizeMultiBoardProject(value);
      }),
      { numRuns: 200 },
    );
  });

  it('projectPackFilename always emits a clean .storyboard.json filename', () => {
    fc.assert(
      fc.property(fc.string(), (title) => {
        const name = projectPackFilename(title);
        expect(name.endsWith('.storyboard.json')).toBe(true);
        expect(/^[a-z0-9-]+\.storyboard\.json$/.test(name)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('random save/delete sequences in fake-indexeddb converge with persisted IndexedDB state', async () => {
    const idArb = fc.constantFrom('p1', 'p2', 'p3', 'p4', 'p5');
    const opArb = fc.oneof(
      fc.record({ kind: fc.constant('save' as const), id: idArb, rev: fc.integer({ min: 1, max: 500 }) }),
      fc.record({ kind: fc.constant('delete' as const), id: idArb }),
    );

    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 1, maxLength: 25 }), async (ops) => {
        const idb = new IDBFactory();
        const store = createProjectStore<FuzzProject>({
          dbName: 'fuzz-sb',
          domain: 'rpg',
          currentSchemaVersion: 1,
          validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
          indexedDB: idb,
          storage: null,
        });
        await store.hydrate();

        const expected = new Map<string, string>();
        for (let i = 0; i < ops.length; i++) {
          const op = ops[i];
          if (op.kind === 'save') {
            const title = `Rev ${op.rev}-${i}`;
            expected.set(op.id, title);
            store.saveProject({
              id: op.id,
              title,
              createdAt: '2026-12-09T00:00:00.000Z',
              updatedAt: `2026-12-09T00:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}.000Z`,
              storyboard: { id: `sb-${op.id}`, title, frames: [], connections: [] },
            });
          } else {
            expected.delete(op.id);
            store.deleteProject(op.id);
          }
        }

        await store.flush();

        // Fresh reader must match expected map identically.
        const reader = createProjectStore<FuzzProject>({
          dbName: 'fuzz-sb',
          domain: 'rpg',
          currentSchemaVersion: 1,
          validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
          indexedDB: idb,
          storage: null,
        });
        const loaded = await reader.hydrate();
        expect(loaded).toHaveLength(expected.size);
        for (const [id, title] of expected.entries()) {
          expect(reader.getProject(id)?.title).toBe(title);
        }
      }),
      { numRuns: 30 },
    );
  });
});

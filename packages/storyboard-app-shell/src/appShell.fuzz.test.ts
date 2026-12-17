// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createBoardViewStorage } from './boardViewStorage';
import { contrastRatio, normalizeHex, pickBadgeTextColor, resolveBadgeColors } from './colorParity';
import { formatRawStoreBackupFilename } from './packFileIo';
import { resolveDrawerState, type BoardDrawerAction } from './responsiveLayout';

describe('storyboard-app-shell property-based fuzz tests', () => {
  it('VP-009 invariant: compact viewport never holds both inspector and auxiliary open after any action', () => {
    const actionArb: fc.Arbitrary<BoardDrawerAction> = fc.constantFrom(
      { type: 'open-inspector' },
      { type: 'close-inspector' },
      { type: 'open-auxiliary' },
      { type: 'close-auxiliary' },
      { type: 'toggle-auxiliary' },
      { type: 'escape' },
    );

    fc.assert(
      fc.property(fc.array(actionArb, { minLength: 1, maxLength: 30 }), (actions) => {
        let state = { inspectorOpen: false, auxiliaryOpen: false };
        for (const action of actions) {
          state = resolveDrawerState(state, action, true);
          expect(state.inspectorOpen && state.auxiliaryOpen).toBe(false);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('boardViewStorage never throws on arbitrary sessionStorage payloads', () => {
    const origSession = (globalThis as Record<string, unknown>).sessionStorage;
    const bag = new Map<string, string>();
    (globalThis as Record<string, unknown>).sessionStorage = {
      getItem: (k: string) => bag.get(k) ?? null,
      setItem: (k: string, v: string) => {
        bag.set(k, v);
      },
      removeItem: (k: string) => {
        bag.delete(k);
      },
    };
    try {
      const store = createBoardViewStorage('fuzz-sb');
      fc.assert(
        fc.property(fc.string({ minLength: 1, maxLength: 24 }), fc.string({ maxLength: 120 }), (id, raw) => {
          bag.set(`fuzz-sb:view:${id}`, raw);
          const loaded = store.load(id);
          if (loaded !== null) {
            expect(Number.isFinite(loaded.scale) && loaded.scale > 0).toBe(true);
            expect(Number.isFinite(loaded.x)).toBe(true);
            expect(Number.isFinite(loaded.y)).toBe(true);
          }
        }),
        { numRuns: 200 },
      );
    } finally {
      if (origSession === undefined) delete (globalThis as Record<string, unknown>).sessionStorage;
      else (globalThis as Record<string, unknown>).sessionStorage = origSession;
    }
  });

  it('color helpers and filename formatter never throw on arbitrary input', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), fc.string({ maxLength: 40 }), (a, b) => {
        const na = normalizeHex(a);
        if (na !== null) expect(na).toMatch(/^#[0-9A-F]{6}$/);
        const ratio = contrastRatio(a, b);
        if (ratio !== null) {
          expect(ratio).toBeGreaterThanOrEqual(1);
          expect(ratio).toBeLessThanOrEqual(21.0001);
        }
        const fname = formatRawStoreBackupFilename(a);
        expect(fname.endsWith('.json')).toBe(true);
        expect(fname.includes('/')).toBe(false);
        expect(fname.includes('\\')).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it('WCAG 2.1 AA badge polarity invariant: pickBadgeTextColor and resolveBadgeColors achieve >= 4.5:1 across all sRGB hexes', () => {
    const rgbArb = fc.tuple(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    );
    const variantArb = fc.constantFrom('solid' as const, 'translucent' as const, 'outline' as const);

    fc.assert(
      fc.property(rgbArb, rgbArb, variantArb, ([r, g, b], [sr, sg, sb], variant) => {
        const swatch = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
        const surface = `#${sr.toString(16).padStart(2, '0')}${sg.toString(16).padStart(2, '0')}${sb.toString(16).padStart(2, '0')}`;

        const text = pickBadgeTextColor(swatch);
        const directCr = contrastRatio(text, swatch)!;
        expect(directCr).toBeGreaterThanOrEqual(4.5);

        const resolved = resolveBadgeColors(swatch, variant, surface);
        expect(resolved).not.toBeNull();
        expect(resolved!.contrastRatio).toBeGreaterThanOrEqual(4.5);
      }),
      { numRuns: 400 },
    );
  });
});

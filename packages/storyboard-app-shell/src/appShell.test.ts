// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createBoardViewStorage } from './boardViewStorage';
import { formatRawStoreBackupFilename, triggerJsonDownload } from './packFileIo';
import {
  contrastRatio,
  normalizeHex,
  relativeLuminance,
  verifyLegendCanvasParity,
} from './colorParity';
import {
  DEFAULT_COMPACT_BREAKPOINT,
  isCompactViewport,
  resolveDrawerState,
} from './responsiveLayout';

class MemoryStorage {
  private map = new Map<string, string>();
  public throwOnSet = false;
  public throwOnGet = false;
  public throwOnRemove = false;
  getItem(k: string) {
    if (this.throwOnGet) throw new Error('denied');
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.throwOnSet) throw new Error('quota');
    this.map.set(k, v);
  }
  removeItem(k: string) {
    if (this.throwOnRemove) throw new Error('denied');
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

describe('createBoardViewStorage', () => {
  const mem = new MemoryStorage();
  const origSession = (globalThis as Record<string, unknown>).sessionStorage;

  beforeEach(() => {
    mem.clear();
    mem.throwOnGet = false;
    mem.throwOnSet = false;
    mem.throwOnRemove = false;
    (globalThis as Record<string, unknown>).sessionStorage = mem;
  });

  afterEach(() => {
    if (origSession === undefined) {
      delete (globalThis as Record<string, unknown>).sessionStorage;
    } else {
      (globalThis as Record<string, unknown>).sessionStorage = origSession;
    }
  });

  it('isolates verticals by namespace and round-trips finite views', () => {
    const rpg = createBoardViewStorage('rpg-sb');
    const mkt = createBoardViewStorage('marketing-sb');

    rpg.save('b1', { scale: 1.25, x: 40, y: -20 });
    expect(rpg.load('b1')).toEqual({ scale: 1.25, x: 40, y: -20 });
    expect(mkt.load('b1')).toBeNull();
    expect(mem.getItem('rpg-sb:view:b1')).toContain('1.25');

    rpg.clear('b1');
    expect(rpg.load('b1')).toBeNull();
  });

  it('ignores invalid views, empty board ids, corrupt JSON, and storage exceptions', () => {
    const store = createBoardViewStorage('cinematic-sb');
    store.save('', { scale: 1, x: 0, y: 0 });
    store.save('b1', { scale: 0, x: 0, y: 0 });
    store.save('b1', { scale: Number.NaN, x: 0, y: 0 });
    store.save('b1', { scale: 1, x: Number.POSITIVE_INFINITY, y: 0 });
    expect(store.load('b1')).toBeNull();
    expect(store.load('')).toBeNull();

    mem.setItem('cinematic-sb:view:b1', '{bad json');
    expect(store.load('b1')).toBeNull();
    mem.setItem('cinematic-sb:view:b1', 'null');
    expect(store.load('b1')).toBeNull();
    mem.setItem('cinematic-sb:view:b1', JSON.stringify({ scale: '1', x: 0, y: 0 }));
    expect(store.load('b1')).toBeNull();
    mem.setItem('cinematic-sb:view:b1', JSON.stringify({ scale: -2, x: 0, y: 0 }));
    expect(store.load('b1')).toBeNull();

    mem.throwOnSet = true;
    expect(() => store.save('b2', { scale: 1, x: 0, y: 0 })).not.toThrow();
    mem.throwOnGet = true;
    expect(store.load('b2')).toBeNull();
    mem.throwOnRemove = true;
    expect(() => store.clear('b2')).not.toThrow();
    store.clear('');
  });

  it('no-ops cleanly when sessionStorage is undefined', () => {
    delete (globalThis as Record<string, unknown>).sessionStorage;
    const store = createBoardViewStorage('rpg-sb');
    expect(store.load('b1')).toBeNull();
    expect(() => store.save('b1', { scale: 1, x: 0, y: 0 })).not.toThrow();
    expect(() => store.clear('b1')).not.toThrow();
  });
});

describe('packFileIo', () => {
  it('returns false without DOM and downloads + revokes URL with stubbed DOM', () => {
    expect(triggerJsonDownload('pack.storyboard.json', '{}')).toBe(false);

    const origDoc = (globalThis as Record<string, unknown>).document;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    let clicked = false;
    let revoked = '';
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({
        href: '',
        download: '',
        click() {
          clicked = true;
        },
      }),
    };
    URL.createObjectURL = () => 'blob:test-pack';
    URL.revokeObjectURL = (u: string) => {
      revoked = u;
    };
    try {
      expect(triggerJsonDownload('pack.storyboard.json', '{"ok":true}')).toBe(true);
      expect(clicked).toBe(true);
      expect(revoked).toBe('blob:test-pack');
    } finally {
      if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
      else (globalThis as Record<string, unknown>).document = origDoc;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it('formats deterministic raw store backup filenames safely', () => {
    expect(formatRawStoreBackupFilename('rpg-sb', new Date('2026-12-10T00:00:00Z'))).toBe(
      'rpg-sb-backup-2026-12-10.json',
    );
    expect(formatRawStoreBackupFilename('///', new Date('invalid'))).toBe('store-backup-backup.json');
  });
});

describe('colorParity', () => {
  it('normalizes 3-digit and 6-digit hex and computes WCAG contrast ratio', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex(' #0f172a ')).toBe('#0F172A');
    expect(normalizeHex('rgb(0,0,0)')).toBeNull();
    expect(normalizeHex(null)).toBeNull();

    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBe(1);
    expect(relativeLuminance('bad')).toBeNull();

    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#f1f5f9', '#0f172a')!).toBeGreaterThan(15);
    expect(contrastRatio('bad', '#000000')).toBeNull();
  });

  it('verifies legend-vs-canvas parity and reports mismatches cleanly', () => {
    const okConfig = {
      frameTypeStyles: {
        shot: { bg: '#0c1a2e', accent: '#3B82F6', label: 'SHOT' },
      },
      connectionTypeStyles: {
        sequence: { stroke: '#475569', strokeWidth: 1.5 },
        match_cut: { stroke: '#3B82F6', strokeWidth: 2 },
      },
    };
    expect(
      verifyLegendCanvasParity(okConfig, [
        { type: 'sequence', color: '#475569' },
        { type: 'match_cut', color: '#3b82f6' },
      ]),
    ).toEqual([]);

    const badConfig = {
      frameTypeStyles: {
        bad: { bg: 'nope', accent: 'nope2', label: 'BAD' },
      },
      connectionTypeStyles: {
        sequence: { stroke: '#475569', strokeWidth: 1.5 },
        broken: { stroke: 'not-hex', strokeWidth: 1 },
      },
    };
    const issues = verifyLegendCanvasParity(badConfig, [
      { type: 'sequence', color: '#EF4444' },
      { type: 'missing', color: '#ffffff' },
      { type: 'broken', color: '#ffffff' },
    ]);
    expect(issues.map(i => i.kind)).toEqual([
      'invalid-hex',
      'invalid-hex',
      'connection-color-mismatch',
      'missing-connection-style',
      'invalid-hex',
    ]);
  });
});

describe('responsiveLayout (VP-009)', () => {
  it('detects compact viewports at <=1280px and rejects non-positive/NaN widths', () => {
    expect(DEFAULT_COMPACT_BREAKPOINT).toBe(1280);
    expect(isCompactViewport(1280)).toBe(true);
    expect(isCompactViewport(1024)).toBe(true);
    expect(isCompactViewport(1281)).toBe(false);
    expect(isCompactViewport(0)).toBe(false);
    expect(isCompactViewport(Number.NaN)).toBe(false);
  });

  it('enforces single-drawer mutual exclusion at <=1280px and allows coexistence on wide screens', () => {
    const start = { inspectorOpen: false, auxiliaryOpen: true };
    expect(resolveDrawerState(start, { type: 'open-inspector' }, true)).toEqual({
      inspectorOpen: true,
      auxiliaryOpen: false,
    });
    expect(resolveDrawerState(start, { type: 'open-inspector' }, false)).toEqual({
      inspectorOpen: true,
      auxiliaryOpen: true,
    });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: false }, { type: 'toggle-auxiliary' }, true),
    ).toEqual({ inspectorOpen: false, auxiliaryOpen: true });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: true }, { type: 'toggle-auxiliary' }, true),
    ).toEqual({ inspectorOpen: true, auxiliaryOpen: false });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: false }, { type: 'open-auxiliary' }, true),
    ).toEqual({ inspectorOpen: false, auxiliaryOpen: true });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: false }, { type: 'open-auxiliary' }, false),
    ).toEqual({ inspectorOpen: true, auxiliaryOpen: true });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: true }, { type: 'close-inspector' }, true),
    ).toEqual({ inspectorOpen: false, auxiliaryOpen: true });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: true }, { type: 'close-auxiliary' }, true),
    ).toEqual({ inspectorOpen: true, auxiliaryOpen: false });
    expect(
      resolveDrawerState({ inspectorOpen: true, auxiliaryOpen: true }, { type: 'escape' }, true),
    ).toEqual({ inspectorOpen: false, auxiliaryOpen: false });
  });
});

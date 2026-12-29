// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import {
  loadBoardView,
  marketingBoardViewStorage,
  saveBoardView,
} from './boardViewStorage';

const backing = new Map<string, string>();

const fakeSessionStorage = {
  getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
  setItem: (k: string, v: string) => {
    backing.set(k, String(v));
  },
  removeItem: (k: string) => {
    backing.delete(k);
  },
  clear: () => {
    backing.clear();
  },
  key: (i: number) => [...backing.keys()][i] ?? null,
  get length() {
    return backing.size;
  },
};

(globalThis as Record<string, unknown>).sessionStorage = fakeSessionStorage;

beforeEach(() => {
  backing.clear();
});

afterAll(() => {
  delete (globalThis as Record<string, unknown>).sessionStorage;
});

describe('marketing boardViewStorage', () => {
  it('round-trips a finite view and supports clear via marketingBoardViewStorage', () => {
    saveBoardView('camp-1', { scale: 1.4, x: -80, y: 24 });
    expect(loadBoardView('camp-1')).toEqual({ scale: 1.4, x: -80, y: 24 });
    expect(backing.has('marketing-sb:view:camp-1')).toBe(true);

    marketingBoardViewStorage.clear('camp-1');
    expect(loadBoardView('camp-1')).toBeNull();
  });

  it('rejects non-finite views and keeps different boards isolated', () => {
    saveBoardView('bad', { scale: Number.NaN, x: 0, y: 0 });
    expect(loadBoardView('bad')).toBeNull();

    saveBoardView('a', { scale: 1.8, x: 10, y: -20 });
    saveBoardView('b', { scale: 0.75, x: -5, y: 12 });
    expect(loadBoardView('a')).toEqual({ scale: 1.8, x: 10, y: -20 });
    expect(loadBoardView('b')).toEqual({ scale: 0.75, x: -5, y: 12 });
  });
});

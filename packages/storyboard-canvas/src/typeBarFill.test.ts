// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import { typeBarLabelFill } from './typeBarFill';

const NAVY = '#0b1120';
const WHITE = '#ffffff';

describe('typeBarLabelFill', () => {
  it('uses navy on Quick Start yellow / green / orange bars (white fails AA-normal)', () => {
    expect(typeBarLabelFill('#EAB308', '#1a1500')).toBe(NAVY); // HOOK
    expect(typeBarLabelFill('#22C55E', '#0a1a0e')).toBe(NAVY); // CHARACTER BEAT / spec
    expect(typeBarLabelFill('#F97316', '#1a0e00')).toBe(NAVY); // REVEAL
  });

  it('uses navy on secondary slate (#94a3b8) — white fails AA-normal on that bar', () => {
    expect(typeBarLabelFill('#94a3b8', '#0e1018')).toBe(NAVY);
  });

  it('falls back to white when a color is not hex', () => {
    expect(typeBarLabelFill('rebeccapurple', '#0e1018')).toBe(WHITE);
  });

  it('escalates to pure #000000 inside the mid-luminance dead-zone where both #ffffff and #0b1120 fall below 4.5:1', () => {
    // Composited bar ~ #797979 (L ~ 0.191): white is ~4.36:1 (<4.5), navy #0b1120 is ~4.35:1 (<4.5), #000000 is ~4.82:1 (>=4.5)
    expect(typeBarLabelFill('#8b8b8b', '#101010')).toBe('#000000');
    // Dark accent bar uses white (>=4.5:1)
    expect(typeBarLabelFill('#1e293b', '#0e1018')).toBe(WHITE);
  });
});

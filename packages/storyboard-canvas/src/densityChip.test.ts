// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import {
  CANVAS_DENSITY_SOFT_CAP,
  CANVAS_DENSITY_HARD_CAP,
  DENSITY_CHIP_BACKGROUND,
  DENSITY_CHIP_COLORS,
  canvasDensityLevel,
  densityChipLabel,
} from './densityChip';

describe('canvasDensityLevel', () => {
  it('locks caps at 50 / 100', () => {
    expect(CANVAS_DENSITY_SOFT_CAP).toBe(50);
    expect(CANVAS_DENSITY_HARD_CAP).toBe(100);
  });

  it('is ok for empty and just-below-soft boards', () => {
    expect(canvasDensityLevel(0)).toBe('ok');
    expect(canvasDensityLevel(49)).toBe('ok');
  });

  it('warns at the soft cap and stays warn until the hard cap', () => {
    expect(canvasDensityLevel(50)).toBe('warn');
    expect(canvasDensityLevel(99)).toBe('warn');
  });

  it('is over at the hard cap', () => {
    expect(canvasDensityLevel(100)).toBe('over');
    expect(canvasDensityLevel(250)).toBe('over');
  });
});

describe('densityChipLabel', () => {
  it('names level plus visible counts', () => {
    expect(densityChipLabel('warn', 60, 12)).toBe(
      'Density warn · 60 frames · 12 edges',
    );
  });
});

function srgbChannel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb: readonly [number, number, number]): number {
  return (
    0.2126 * srgbChannel(rgb[0]) +
    0.7152 * srgbChannel(rgb[1]) +
    0.0722 * srgbChannel(rgb[2])
  );
}

function parseHex(hex: string): [number, number, number] {
  const n = hex.replace('#', '');
  return [
    parseInt(n.slice(0, 2), 16),
    parseInt(n.slice(2, 4), 16),
    parseInt(n.slice(4, 6), 16),
  ];
}

function contrastRatio(
  fg: readonly [number, number, number],
  bg: readonly [number, number, number],
): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function compositeRgbaOverHex(
  rgba: string,
  backdropHex: string,
): [number, number, number] {
  const match = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(
    rgba,
  );
  if (!match) throw new Error(`Unexpected rgba string: ${rgba}`);
  const fg: [number, number, number] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const alpha = Number(match[4]);
  const bg = parseHex(backdropHex);
  return [
    Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
    Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
    Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
  ];
}

describe('DENSITY_CHIP_COLORS contrast (WCAG 2.2 SC 1.4.3)', () => {
  it('clears 4.5:1 normal-text contrast for both warn and over levels on dark canvas surfaces', () => {
    expect(DENSITY_CHIP_COLORS.over.toUpperCase()).not.toBe('#DC2626');
    const backdrops = ['#0b1120', '#0f172a', '#1e293b', '#ffffff'];
    for (const level of ['warn', 'over'] as const) {
      const fg = parseHex(DENSITY_CHIP_COLORS[level]);
      for (const backdrop of backdrops) {
        const effectiveBg = compositeRgbaOverHex(DENSITY_CHIP_BACKGROUND, backdrop);
        expect(contrastRatio(fg, effectiveBg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

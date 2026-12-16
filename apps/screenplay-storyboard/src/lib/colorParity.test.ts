// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import { verifyLegendCanvasParity } from '@storyboard-os/app-shell';
import { screenplayColors } from '@storyboard-os/screenplay-domain';
import {
  SCREENPLAY_BADGE_LEGEND,
  SCREENPLAY_CANVAS_CONFIG,
  SCREENPLAY_LEGEND,
} from './screenplayCanvasConfig';

describe('screenplay canvas & legend color parity', () => {
  it('matches every legend connection swatch 1:1 with SCREENPLAY_CANVAS_CONFIG', () => {
    expect(verifyLegendCanvasParity(SCREENPLAY_CANVAS_CONFIG, SCREENPLAY_LEGEND)).toEqual([]);
  });

  it('aligns badge legend tokens with screenplayColors', () => {
    const byText = Object.fromEntries(SCREENPLAY_BADGE_LEGEND.map(b => [b.text, b.color]));
    expect(byText.SPEC).toBe(screenplayColors.ready);
    expect(byText.PARTIAL).toBe(screenplayColors.partial);
    expect(byText.BLOCKED).toBe(screenplayColors.blocked);
    expect(byText.ACT).toBe(screenplayColors.state);
    expect(byText['1/8p']).toBe(screenplayColors.amber);
  });
});

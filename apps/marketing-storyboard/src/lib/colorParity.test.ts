// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import { verifyLegendCanvasParity } from '@storyboard-os/app-shell';
import { marketingColors } from '@storyboard-os/marketing-domain';
import {
  MARKETING_BADGE_LEGEND,
  MARKETING_CANVAS_CONFIG,
  MARKETING_LEGEND,
} from './marketingCanvasConfig';

describe('marketing canvas & legend color parity', () => {
  it('matches every legend connection swatch 1:1 with MARKETING_CANVAS_CONFIG', () => {
    expect(verifyLegendCanvasParity(MARKETING_CANVAS_CONFIG, MARKETING_LEGEND)).toEqual([]);
  });

  it('reconciles GATE, CRITICAL, STATE, and SPEC legend swatches to marketingColors tokens', () => {
    const byText = Object.fromEntries(MARKETING_BADGE_LEGEND.map(b => [b.text, b.color]));
    expect(byText.GATE).toBe(marketingColors.gate);
    expect(byText.CRITICAL).toBe(marketingColors.critical);
    expect(byText.STATE).toBe(marketingColors.state);
    expect(byText.SPEC).toBe(marketingColors.ready);
  });
});

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import { contrastRatio, verifyLegendCanvasParity } from '@storyboard-os/app-shell';
import { statusColors, surfaces, textColors } from '@storyboard-os/core';
import { CINEMATIC_FRAME_TYPES, cinematicColors } from '@storyboard-os/cinematic-domain';
import {
  CINEMATIC_BADGE_LEGEND,
  CINEMATIC_CANVAS_CONFIG,
  CINEMATIC_CONNECTION_COLORS,
  CINEMATIC_LEGEND,
  CINEMATIC_STATUS_HEADER_COLORS,
} from './cinematicCanvasConfig';

describe('cinematic canvas, token & legend color parity', () => {
  it('covers all 9 domain frame types and all 8 connection types with zero parity mismatches', () => {
    for (const ft of CINEMATIC_FRAME_TYPES) {
      expect(CINEMATIC_CANVAS_CONFIG.frameTypeStyles[ft]).toBeDefined();
    }
    expect(Object.keys(CINEMATIC_CONNECTION_COLORS)).toHaveLength(8);
    expect(verifyLegendCanvasParity(CINEMATIC_CANVAS_CONFIG, CINEMATIC_LEGEND)).toEqual([]);
  });

  it('reconciles VFX, CAM, SFX, and readiness status colors to domain/core tokens', () => {
    expect(CINEMATIC_CANVAS_CONFIG.frameTypeStyles.vfx.accent).toBe(cinematicColors.vfx);
    const byText = Object.fromEntries(CINEMATIC_BADGE_LEGEND.map(b => [b.text, b.color]));
    expect(byText.VFX).toBe(cinematicColors.vfx);
    expect(byText.CAM).toBe(cinematicColors.camera);
    expect(byText.SFX).toBe(cinematicColors.sfx);
    expect(byText.SPEC).toBe(cinematicColors.ready);

    expect(CINEMATIC_STATUS_HEADER_COLORS.ready).toBe(statusColors.spec);
    expect(CINEMATIC_STATUS_HEADER_COLORS.partial).toBe(statusColors.partial);
    expect(CINEMATIC_STATUS_HEADER_COLORS.draft).toBe(statusColors.draft);
    expect(CINEMATIC_STATUS_HEADER_COLORS.blocked).toBe(statusColors.blocked);
  });

  it('maintains WCAG AA contrast (>=4.5:1) for secondary & heading header text on dark chrome', () => {
    expect(contrastRatio(textColors.secondary, surfaces.bgChrome)!).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(textColors.heading, surfaces.bgChrome)!).toBeGreaterThanOrEqual(4.5);
  });
});

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / colorParity.ts ───────────────────────────────────
//
// Pure color-normalization, WCAG contrast, and legend-vs-canvas parity helpers.
// Used by all vertical apps to lock Konva hex configs and DOM legends together
// so visual drift cannot silently return.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { StoryboardCanvasConfig } from '@storyboard-os/canvas';

export interface LegendConnectionEntry {
  readonly type: string;
  readonly color: string;
}

export interface ColorParityMismatch {
  readonly kind: 'missing-connection-style' | 'connection-color-mismatch' | 'invalid-hex';
  readonly key: string;
  readonly expected?: string;
  readonly actual?: string;
}

/** Normalize `#rgb` or `#rrggbb` to uppercase `#RRGGBB`, or `null` if invalid. */
export function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

function srgbChannelToLinear(byte: number): number {
  const c = byte / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG 2.1 relative luminance in `[0, 1]`, or `null` for invalid hex input. */
export function relativeLuminance(hex: string): number | null {
  const norm = normalizeHex(hex);
  if (!norm) return null;
  const r = Number.parseInt(norm.slice(1, 3), 16);
  const g = Number.parseInt(norm.slice(3, 5), 16);
  const b = Number.parseInt(norm.slice(5, 7), 16);
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

/** WCAG 2.1 contrast ratio in `[1, 21]`, or `null` if either hex is invalid. */
export function contrastRatio(hexA: string, hexB: string): number | null {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  if (lumA === null || lumB === null) return null;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Verify every legend connection swatch matches `config.connectionTypeStyles[type].stroke`
 * after hex normalization, and every frame/connection hex in `config` is valid.
 */
export function verifyLegendCanvasParity(
  config: StoryboardCanvasConfig,
  legend: ReadonlyArray<LegendConnectionEntry>,
): ColorParityMismatch[] {
  const mismatches: ColorParityMismatch[] = [];
  const connStyles = config.connectionTypeStyles ?? {};

  for (const [type, style] of Object.entries(config.frameTypeStyles)) {
    if (!normalizeHex(style.bg)) {
      mismatches.push({ kind: 'invalid-hex', key: `frame:${type}.bg`, actual: style.bg });
    }
    if (!normalizeHex(style.accent)) {
      mismatches.push({ kind: 'invalid-hex', key: `frame:${type}.accent`, actual: style.accent });
    }
  }

  for (const entry of legend) {
    const connStyle = connStyles[entry.type];
    if (!connStyle) {
      mismatches.push({
        kind: 'missing-connection-style',
        key: entry.type,
        actual: entry.color,
      });
      continue;
    }
    const expectedHex = normalizeHex(connStyle.stroke);
    const actualHex = normalizeHex(entry.color);
    if (!expectedHex || !actualHex) {
      mismatches.push({
        kind: 'invalid-hex',
        key: `connection:${entry.type}`,
        expected: connStyle.stroke,
        actual: entry.color,
      });
    } else if (expectedHex !== actualHex) {
      mismatches.push({
        kind: 'connection-color-mismatch',
        key: entry.type,
        expected: expectedHex,
        actual: actualHex,
      });
    }
  }

  return mismatches;
}

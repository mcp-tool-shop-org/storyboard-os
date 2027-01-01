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

export type BadgeTextPolarityColor = '#09090b' | '#fafafa' | '#000000' | '#ffffff';

export interface RgbaChannels {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

export type BadgeVisualVariant = 'solid' | 'translucent' | 'outline';

export interface ResolvedBadgeColors {
  readonly backgroundHex: string;
  readonly textColor: string;
  readonly contrastRatio: number;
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
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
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

const BADGE_DARK_TOKEN = '#09090b' as const;
const BADGE_LIGHT_TOKEN = '#fafafa' as const;
const WCAG_AA_NORMAL_RATIO = 4.5;

function ratioFromLuminance(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

const LUM_BADGE_DARK = relativeLuminance(BADGE_DARK_TOKEN)!;
const LUM_BADGE_LIGHT = relativeLuminance(BADGE_LIGHT_TOKEN)!;

/**
 * Pick WCAG 2.1 AA (`>= 4.5:1`) foreground text color for a filled badge background.
 *
 * Uses studio Zinc tokens (`#09090b` dark / `#fafafa` light) across 98.61% of sRGB,
 * escalating strictly inside the 1.39% mid-luminance dead-zone (`L in (0.17355, 0.18749)`)
 * to pure `#000000` or `#ffffff` so every sRGB hex achieves `>= 4.58:1`.
 */
export function pickBadgeTextColor(bgHex: string, minRatio = WCAG_AA_NORMAL_RATIO): BadgeTextPolarityColor {
  const lumBg = relativeLuminance(bgHex);
  if (lumBg === null) return BADGE_LIGHT_TOKEN;

  const crDark = ratioFromLuminance(lumBg, LUM_BADGE_DARK);
  const crLight = ratioFromLuminance(lumBg, LUM_BADGE_LIGHT);
  const preferred = crDark >= crLight ? BADGE_DARK_TOKEN : BADGE_LIGHT_TOKEN;
  const bestTokenRatio = Math.max(crDark, crLight);
  if (bestTokenRatio >= minRatio) {
    return preferred;
  }

  const crBlack = (lumBg + 0.05) / 0.05;
  const crWhite = 1.05 / (lumBg + 0.05);
  return crBlack >= crWhite ? '#000000' : '#ffffff';
}

/** Parse `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa` into `{ r, g, b, a }`, or `null` if invalid. */
export function parseHexRgba(raw: unknown): RgbaChannels | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return {
      r: Number.parseInt(trimmed[1] + trimmed[1], 16),
      g: Number.parseInt(trimmed[2] + trimmed[2], 16),
      b: Number.parseInt(trimmed[3] + trimmed[3], 16),
      a: 1,
    };
  }
  if (/^#[0-9a-fA-F]{4}$/.test(trimmed)) {
    return {
      r: Number.parseInt(trimmed[1] + trimmed[1], 16),
      g: Number.parseInt(trimmed[2] + trimmed[2], 16),
      b: Number.parseInt(trimmed[3] + trimmed[3], 16),
      a: Number.parseInt(trimmed[4] + trimmed[4], 16) / 255,
    };
  }
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return {
      r: Number.parseInt(trimmed.slice(1, 3), 16),
      g: Number.parseInt(trimmed.slice(3, 5), 16),
      b: Number.parseInt(trimmed.slice(5, 7), 16),
      a: 1,
    };
  }
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    return {
      r: Number.parseInt(trimmed.slice(1, 3), 16),
      g: Number.parseInt(trimmed.slice(3, 5), 16),
      b: Number.parseInt(trimmed.slice(5, 7), 16),
      a: Number.parseInt(trimmed.slice(7, 9), 16) / 255,
    };
  }
  return null;
}

function byteToHex(byte: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(byte)));
  return clamped.toString(16).padStart(2, '0').toUpperCase();
}

/** Alpha-composite `fgHex` (with optional extra opacity multiplier) over opaque `surfaceBgHex`. */
export function compositeOver(fgHex: string, surfaceBgHex: string, extraOpacity = 1): string | null {
  const fg = parseHexRgba(fgHex);
  const bg = parseHexRgba(surfaceBgHex);
  if (!fg || !bg) return null;
  const mult = Number.isFinite(extraOpacity) ? Math.max(0, Math.min(1, extraOpacity)) : 1;
  const alpha = Math.max(0, Math.min(1, fg.a * mult));
  const inv = 1 - alpha;
  const r = fg.r * alpha + bg.r * inv;
  const g = fg.g * alpha + bg.g * inv;
  const b = fg.b * alpha + bg.b * inv;
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
}

/**
 * Keep the original swatch on borders and fills. For text, allow for the
 * lightest panel plus the strongest tint used by the translucent chips.
 * Solid fills need pickBadgeTextColor instead.
 */
export function accentText(swatch: string): string {
  const panel = '#1e293b';
  const chip = compositeOver(swatch, panel, 0.2);
  if (!chip) return BADGE_LIGHT_TOKEN;
  // A dark swatch can darken the chip, leaving the bare panel harder to read.
  const readable = (ink: string) =>
    contrastRatio(ink, panel)! >= WCAG_AA_NORMAL_RATIO &&
    contrastRatio(ink, chip)! >= WCAG_AA_NORMAL_RATIO;
  if (readable(swatch)) return swatch;
  const tint = compositeOver('#ffffff', swatch, 0.55)!;
  return readable(tint) ? tint : BADGE_LIGHT_TOKEN;
}

/**
 * Resolve effective composited background hex, WCAG AA-compliant foreground text color,
 * and resulting contrast ratio for `solid`, `translucent` (~13% alpha), or `outline` badges.
 */
export function resolveBadgeColors(
  swatchHex: string,
  variant: BadgeVisualVariant = 'solid',
  surfaceBgHex = '#0C1220',
): ResolvedBadgeColors | null {
  const fg = parseHexRgba(swatchHex);
  const surfaceNorm = normalizeHex(surfaceBgHex);
  if (!fg || !surfaceNorm) return null;

  const opaqueSwatch = `#${byteToHex(fg.r)}${byteToHex(fg.g)}${byteToHex(fg.b)}`;
  const effectiveBg =
    variant === 'solid'
      ? compositeOver(swatchHex, surfaceNorm, 1)!
      : variant === 'translucent'
        ? compositeOver(opaqueSwatch, surfaceNorm, fg.a < 1 ? fg.a : 0x22 / 255)!
        : surfaceNorm;

  if (variant === 'solid') {
    const textColor = pickBadgeTextColor(effectiveBg);
    return {
      backgroundHex: effectiveBg,
      textColor,
      contrastRatio: contrastRatio(textColor, effectiveBg)!,
    };
  }

  const swatchRatio = contrastRatio(opaqueSwatch, effectiveBg)!;
  if (swatchRatio >= WCAG_AA_NORMAL_RATIO) {
    return {
      backgroundHex: effectiveBg,
      textColor: opaqueSwatch,
      contrastRatio: swatchRatio,
    };
  }

  const fallbackText = pickBadgeTextColor(effectiveBg);
  return {
    backgroundHex: effectiveBg,
    textColor: fallbackText,
    contrastRatio: contrastRatio(fallbackText, effectiveBg)!,
  };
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

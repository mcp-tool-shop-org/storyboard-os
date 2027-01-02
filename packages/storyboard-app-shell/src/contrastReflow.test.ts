// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / contrastReflow.test.ts ───────────────────────────
//
// Regression guard for WCAG 2.2 SC 1.4.11 (non-text control border contrast
// >= 3:1 on dark surfaces) and SC 1.4.10 (320px reflow without fixed-width
// side-panel overflow or narrow vw collapse).
//
// ─────────────────────────────────────────────────────────────────────────────

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { surfaces } from '@storyboard-os/core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../..');

function collectUiFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.astro') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectUiFiles(full, out);
    } else if (
      /\.(tsx|ts|astro|css)$/.test(entry) &&
      !entry.includes('.test.')
    ) {
      out.push(full);
    }
  }
  return out;
}

function srgbChannel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const n = hex.replace('#', '');
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return 0.2126 * srgbChannel(r) + 0.7152 * srgbChannel(g) + 0.0722 * srgbChannel(b);
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function compositeWhite(bgHex: string, alpha: number): string {
  const bn = bgHex.replace('#', '');
  const ch = (i: number) => {
    const b = parseInt(bn.slice(i, i + 2), 16);
    return Math.round(255 * alpha + b * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(0)}${ch(2)}${ch(4)}`;
}

describe('WCAG 2.2 SC 1.4.11 contrast & SC 1.4.10 reflow guards', () => {
  it('shared controlBorder tokens clear 3:1 on page, chrome, and elevated slate surfaces', () => {
    const darkSurfaces = [surfaces.bgPage, surfaces.bgChrome, '#1e293b'];
    for (const token of [surfaces.controlBorder, surfaces.controlBorderHover]) {
      const m = /^rgba\(255,\s*255,\s*255,\s*([0-9.]+)\)$/.exec(token);
      expect(m).not.toBeNull();
      const alpha = Number(m![1]);
      for (const bg of darkSurfaces) {
        expect(contrastRatio(compositeWhite(bg, alpha), bg)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('has zero low-alpha white border rules (< 0.40) across shell, canvas, and all four apps', () => {
    const roots = [
      join(REPO_ROOT, 'packages/storyboard-app-shell/src'),
      join(REPO_ROOT, 'packages/storyboard-canvas/src'),
      join(REPO_ROOT, 'apps'),
    ];
    const files = roots.flatMap(r => collectUiFiles(r));
    const lowAlphaBorderRe =
      /border(?:-(?:top|right|bottom|left|color)|Top|Right|Bottom|Left|Color)?\s*:\s*[^;,\r\n}]*rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*0?\.(?:[0-3]\d?)\s*\)/gi;

    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      if (lowAlphaBorderRe.test(text)) {
        offenders.push(file.slice(REPO_ROOT.length + 1));
      }
      lowAlphaBorderRe.lastIndex = 0;
    }
    expect(offenders).toEqual([]);
  });

  it('caps side panels for 320px reflow without narrow 40-44vw collapse or fixed 300-400px overflow', () => {
    const appFiles = collectUiFiles(join(REPO_ROOT, 'apps'));
    const narrowVwCapRe = /maxWidth\s*:\s*['"]4[0-4]vw['"]/;
    const uncappedPanelWidthRe = /\bwidth\s*:\s*(300|320|340|360|380|400)\s*,/;

    const offenders: string[] = [];
    for (const file of appFiles) {
      const text = readFileSync(file, 'utf8');
      if (narrowVwCapRe.test(text) || uncappedPanelWidthRe.test(text)) {
        offenders.push(file.slice(REPO_ROOT.length + 1));
      }
    }
    expect(offenders).toEqual([]);
  });
});

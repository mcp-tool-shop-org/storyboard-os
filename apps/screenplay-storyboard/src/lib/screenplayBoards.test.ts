// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  compileScreenplayToFdx,
  compileScreenplayToFountain,
  generateScreenplayHandoff,
  listPublishedScreenplays,
  validateScreenplayStoryboard,
} from '@storyboard-os/screenplay-domain';
import { sceneBoardHref, sceneFrameHref, sceneHandoffHref, screenplayRoutes } from './routes';

function walkAstroPages(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkAstroPages(full));
    else if (entry.endsWith('.astro')) out.push(full);
  }
  return out;
}

describe('screenplay-storyboard static boards, routing & strict zero-egress CSP', () => {
  it('generates clean /scenes/* routes and compiles every published screenplay to .fountain & .fdx', () => {
    expect(screenplayRoutes.boardRoute('screenplay-01')).toBe('/scenes/screenplay-01');
    const published = listPublishedScreenplays();
    expect(published).toHaveLength(4);

    for (const board of published) {
      expect(validateScreenplayStoryboard(board).valid).toBe(true);
      expect(sceneBoardHref(board.id)).toBe(`/scenes/${board.id}`);
      expect(sceneHandoffHref(board.id)).toBe(`/scenes/${board.id}/handoff`);
      expect(sceneFrameHref(board.id, board.frames[0].id)).toBe(
        `/scenes/${board.id}/frames/${board.frames[0].id}`,
      );

      const handoff = generateScreenplayHandoff(board);
      const fnt = compileScreenplayToFountain(handoff);
      const fdx = compileScreenplayToFdx(handoff);
      expect(fnt.ok).toBe(true);
      expect(fdx.ok).toBe(true);
    }
  });

  it('enforces strict connect-src none CSP on every .astro page', () => {
    const pagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'pages');
    const pages = walkAstroPages(pagesDir);
    expect(pages.length).toBeGreaterThanOrEqual(7);
    for (const file of pages) {
      const html = readFileSync(file, 'utf8');
      expect(html, `${file} missing CSP meta`).toContain('http-equiv="Content-Security-Policy"');
      expect(html, `${file} missing connect-src 'none'`).toContain("connect-src 'none'");
      expect(html, `${file} missing object-src 'none'`).toContain("object-src 'none'");
    }
  });
});

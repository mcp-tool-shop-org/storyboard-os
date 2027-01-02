// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'ScreenplayProjectList.tsx'),
  'utf8',
);

describe('ScreenplayProjectList delete safety and accessible labels', () => {
  it('requires window.confirm before calling deleteScreenplayProjectAsync', () => {
    const confirmIdx = SRC.indexOf('window.confirm(');
    const deleteIdx = SRC.indexOf('deleteScreenplayProjectAsync(');
    expect(confirmIdx).toBeGreaterThan(-1);
    expect(deleteIdx).toBeGreaterThan(confirmIdx);
    expect(SRC).toContain('if (!ok) return;');
  });

  it('stops event propagation on delete and clears stale feedback on success', () => {
    expect(SRC).toContain('e.preventDefault();');
    expect(SRC).toContain('e.stopPropagation();');
    expect(SRC).toContain('setFeedback(null);');
  });

  it('includes project-specific aria-labels on Export Pack and Delete buttons', () => {
    expect(SRC).toContain('aria-label={`Export Project Pack for ${proj.title}`}');
    expect(SRC).toContain('aria-label={`Delete project ${proj.title}`}');
  });

  it('subscribes to cross-tab onScreenplayExternalChange events and unsubscribes on unmount', () => {
    expect(SRC).toContain('onScreenplayExternalChange(');
    expect(SRC).toContain('unsubscribe();');
  });
});

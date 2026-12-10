// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createStoryboardRoutes } from './routes';
import { parseBoardRoute, parseProjectRoute } from './parseBoardRoute';

const trickySegmentArb = fc.oneof(
  fc.string({ minLength: 1, maxLength: 32 }),
  fc.constantFrom('.', '..', '...', 'a/b', 'a\\b', '%2e%2e', 'foo?bar#baz', 'v1.2.3'),
);

describe('storyboard-routing property-based fuzz tests', () => {
  it('encodes dot segments and arbitrary ids without path traversal or double trailing slashes', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('/storyboards', '/storyboards/', '/storyboards///', '/s', '/'),
        trickySegmentArb,
        trickySegmentArb,
        trickySegmentArb,
        (basePath, sbId, frameId, projId) => {
          const routes = createStoryboardRoutes({ storyboardBasePath: basePath });
          const boardUrl = routes.boardRoute(sbId);
          const frameUrl = routes.frameRoute(sbId, frameId);
          const projectUrl = routes.projectRoute(projId);

          for (const url of [boardUrl, frameUrl, projectUrl]) {
            const segments = url.split('/');
            expect(segments.includes('.')).toBe(false);
            expect(segments.includes('..')).toBe(false);
            expect(url.startsWith('/')).toBe(true);
            expect(url.startsWith('//')).toBe(false);
          }

          const boardSeg = boardUrl.split('/').at(-1)!;
          expect(decodeURIComponent(boardSeg)).toBe(sbId);
          const frameSeg = frameUrl.split('/').at(-1)!;
          expect(decodeURIComponent(frameSeg)).toBe(frameId);
          const projSeg = projectUrl.split('/').at(-1)!;
          expect(decodeURIComponent(projSeg)).toBe(projId);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('round-trips valid Unicode board/frame/project IDs symmetrically with query/hash/trailing-slash invariance', () => {
    const validIdArb = fc
      .string({ minLength: 1, maxLength: 48 })
      .filter((s) => {
        if (s.trim().length === 0 || s === '.' || s === '..') return false;
        if (s.includes('/') || s.includes('\\')) return false;
        for (let i = 0; i < s.length; i++) {
          const c = s.charCodeAt(i);
          if (c <= 0x1f || c === 0x7f) return false;
        }
        return true;
      });

    fc.assert(
      fc.property(
        fc.constantFrom('/storyboards', '/campaigns', '/sequences', '/scenes/'),
        fc.constantFrom('', '/storyboard-os'),
        validIdArb,
        validIdArb,
        fc.constantFrom('', '/', '?view=1', '#anchor', '/?a=b#c'),
        (basePath, siteBase, boardId, frameId, suffix) => {
          const routes = createStoryboardRoutes({
            storyboardBasePath: basePath,
            siteBasePath: siteBase || undefined,
          });
          const boardUrl = `${siteBase}${routes.boardRoute(boardId)}${suffix}`;
          const frameUrl = `${siteBase}${routes.frameRoute(boardId, frameId)}${suffix}`;
          const projectUrl = `${siteBase}${routes.projectRoute(boardId)}${suffix}`;

          expect(routes.parseBoardRoute(boardUrl)).toEqual({ boardId });
          expect(routes.parseBoardRoute(frameUrl)).toEqual({ boardId, frameId });
          expect(routes.parseProjectRoute(projectUrl)).toEqual({ projectId: boardId });
        },
      ),
      { numRuns: 200 },
    );
  });

  it('never throws on arbitrary untrusted inputs', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const b = parseBoardRoute(raw);
        const p = parseProjectRoute(raw);
        if (b !== null) {
          expect(b.boardId.trim().length).toBeGreaterThan(0);
          expect(b.boardId).not.toBe('.');
          expect(b.boardId).not.toBe('..');
          expect(b.boardId.includes('/')).toBe(false);
          expect(b.boardId.includes('\\')).toBe(false);
        }
        if (p !== null) {
          expect(p.projectId.trim().length).toBeGreaterThan(0);
          expect(p.projectId).not.toBe('.');
          expect(p.projectId).not.toBe('..');
        }
      }),
      { numRuns: 300 },
    );
  });
});

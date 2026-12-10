// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createStoryboardRoutes } from './routes';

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
});

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { defineConfig } from 'vitest/config';

// ci.yml sets COVERAGE_LEG to 'true' on the one leg whose reports go to
// Codecov. CI runs this suite through pnpm test, which runs Vitest in every
// package, so no flag on the workflow step reaches it; that leg collects
// coverage and writes JUnit results here, into this package. Every other run
// is unchanged.
const coverageLeg = process.env.COVERAGE_LEG === 'true';

export default defineConfig({
  test: {
    // viewport.ts has no DOM/browser deps — pure math, no jsdom needed
    include: ['src/**/*.test.ts'],
    ...(coverageLeg ? { reporters: ['default', 'junit'], outputFile: { junit: 'junit.xml' } } : {}),
    coverage: {
      enabled: coverageLeg,
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      // OpenSSF Gold assurance case: gate 100% of pure TypeScript modules
      // (.ts — viewport, layout, visibility, a11yNav, frameText) in headless
      // Node Vitest; declarative react-konva <Stage> JSX shells (.tsx) are
      // excluded from headless V8 instrumentation.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.tsx', 'src/**/*.test.ts'],
      thresholds: { branches: 80, statements: 90 },
    },
  },
});

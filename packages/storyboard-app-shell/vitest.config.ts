// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { defineConfig } from 'vitest/config';

const coverageLeg = process.env.COVERAGE_LEG === 'true';

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    ...(coverageLeg ? { reporters: ['default', 'junit'], outputFile: { junit: 'junit.xml' } } : {}),
    coverage: {
      enabled: coverageLeg,
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      // Gate both pure TypeScript shell logic (.ts, including hooks) and shared
      // React chrome components (.tsx) tested under happy-dom.
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/index.ts'],
      thresholds: { branches: 80, statements: 90 },
    },
  },
});

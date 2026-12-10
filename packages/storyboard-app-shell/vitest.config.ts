// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { defineConfig } from 'vitest/config';

const coverageLeg = process.env.COVERAGE_LEG === 'true';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    ...(coverageLeg ? { reporters: ['default', 'junit'], outputFile: { junit: 'junit.xml' } } : {}),
    coverage: {
      enabled: coverageLeg,
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      // Gate 100% of pure TypeScript shell logic (.ts) in headless Node Vitest;
      // thin React JSX chrome components (.tsx) are verified via tsc + astro builds.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.tsx', 'src/**/*.test.ts'],
      thresholds: { branches: 80, statements: 90 },
    },
  },
});

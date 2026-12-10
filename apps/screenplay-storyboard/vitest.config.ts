// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { defineConfig } from 'vitest/config';

const coverageLeg = process.env.COVERAGE_LEG === 'true';

export default defineConfig({
  test: {
    ...(coverageLeg ? { reporters: ['default', 'junit'], outputFile: { junit: 'junit.xml' } } : {}),
    coverage: {
      enabled: coverageLeg,
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      include: ['src/lib/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.tsx', 'src/**/*.astro', 'src/env.d.ts'],
      thresholds: { branches: 80 },
    },
  },
});

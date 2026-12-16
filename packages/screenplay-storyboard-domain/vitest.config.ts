// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const coverageLeg = process.env.COVERAGE_LEG === 'true';
const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@storyboard-os/core': resolve(here, '../storyboard-core/src/index.ts'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    ...(coverageLeg ? { reporters: ['default', 'junit'], outputFile: { junit: 'junit.xml' } } : {}),
    coverage: {
      enabled: coverageLeg,
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      thresholds: { branches: 80, statements: 90 },
    },
  },
});

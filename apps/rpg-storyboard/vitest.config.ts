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
    ...(coverageLeg ? { reporters: ['default', 'junit'], outputFile: { junit: 'junit.xml' } } : {}),
    coverage: {
      enabled: coverageLeg,
      provider: 'v8',
      reporter: ['text', 'lcovonly'],
      // OpenSSF Gold assurance case: enforce >=80% branch coverage on all app
      // TypeScript library modules (src/lib/**/*.ts); declarative React/Konva
      // .tsx components and Astro .astro shells are excluded from headless Node V8.
      include: ['src/lib/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.tsx', 'src/**/*.astro', 'src/env.d.ts'],
      thresholds: { branches: 80 },
    },
  },
});

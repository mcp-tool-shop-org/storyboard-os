// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / schemas.ts ─────────────────────────────────────────
//
// Canonical JSON Schema loader resolving each vertical's official package
// subpath export cleanly in both monorepo and installed-npm environments.
//
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

export const SCHEMA_ARTIFACT_MAP = {
  storyboard: '@storyboard-os/core/schema/storyboard.json',
  'storyboard-patch': '@storyboard-os/core/schema/storyboard-patch.json',
  'quest-handoff': '@storyboard-os/rpg-domain/schema/quest-handoff.json',
  'project-handoff': '@storyboard-os/rpg-domain/schema/project-handoff.json',
  'campaign-handoff': '@storyboard-os/marketing-domain/schema/campaign-handoff.json',
  'project-campaign-handoff': '@storyboard-os/marketing-domain/schema/project-campaign-handoff.json',
  'production-brief': '@storyboard-os/cinematic-domain/schema/production-brief.json',
  'screenplay-handoff': '@storyboard-os/screenplay-domain/schema/screenplay-handoff.json',
} as const;

export type SchemaArtifactName = keyof typeof SCHEMA_ARTIFACT_MAP;

export const SCHEMA_ARTIFACT_NAMES: readonly SchemaArtifactName[] = Object.keys(
  SCHEMA_ARTIFACT_MAP,
) as SchemaArtifactName[];

function getNodeRequire(): NodeRequire {
  if (typeof require === 'function' && typeof require.resolve === 'function') {
    return require;
  }
  return createRequire(import.meta.url);
}

/** Read a canonical JSON Schema document by artifact slug, or `null` if unknown. */
export function readCanonicalSchemaText(artifact: string): string | null {
  if (!Object.hasOwn(SCHEMA_ARTIFACT_MAP, artifact)) return null;
  const specifier = SCHEMA_ARTIFACT_MAP[artifact as SchemaArtifactName];
  const resolved = getNodeRequire().resolve(specifier);
  return readFileSync(resolved, 'utf8');
}

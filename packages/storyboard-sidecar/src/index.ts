// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/sidecar ──────────────────────────────────────────────────

export { VERSION } from './version';

export {
  EXIT_CODES,
  StoryboardCliError,
  toCliError,
} from './errors';
export type { ExitCode, SerializedCliError } from './errors';

export {
  redactSecrets,
  parseLogLevel,
  SidecarLogger,
} from './logger';
export type { LogLevel } from './logger';

export {
  MAX_PAYLOAD_BYTES,
  WorkspaceSandbox,
} from './sandbox';
export type { SandboxWriteOptions } from './sandbox';

export {
  SIDECAR_DOMAINS,
  assertDomain,
  listAllTemplates,
  extractPackContext,
  runInspect,
  runInspectSubgraph,
  runValidate,
  runSignals,
  runDiff,
  runHandoff,
  runCompile,
  runInit,
  runPatchPropose,
  runPatchApply,
} from './commands';
export type {
  SidecarDomain,
  SidecarProject,
  CompileTarget,
  RpgLoadedPackContext,
  MarketingLoadedPackContext,
  CinematicLoadedPackContext,
  ScreenplayLoadedPackContext,
  LoadedPackContext,
  InspectResult,
  InspectSubgraphResult,
  RunInspectSubgraphOptions,
  ValidateResult,
  SignalsResult,
  DiffResult,
  HandoffCommandResult,
  CompileCommandResult,
  InitCommandResult,
  PatchVariantInput,
  PatchProposeResult,
  PatchApplyResult,
} from './commands';

export { runCli } from './runner';
export type { CliRunResult } from './runner';

export {
  SCHEMA_ARTIFACT_MAP,
  SCHEMA_ARTIFACT_NAMES,
  readCanonicalSchemaText,
} from './schemas';
export type { SchemaArtifactName } from './schemas';

export {
  COMPASS_MODES,
  COMPASS_EMBEDDERS,
  COMPASS_CLIENTS,
  COMPASS_RUNNERS,
  CREATIVE_STUDIO_SERVER_IDS,
  STORYBOARD_COMPASS_KEYWORDS,
  buildStoryboardCompassConfig,
  buildStoryboardCompassClientConfig,
  runCompass,
} from './compass';
export type {
  CompassMode,
  CompassEmbedder,
  CompassClient,
  CompassRunner,
  CreativeStudioServerId,
  CompassStdioBackend,
  CompassGatewayConfig,
  BuildStoryboardCompassConfigOptions,
  BuildStoryboardCompassClientOptions,
  RunCompassCommandOptions,
  CompassCommandResult,
} from './compass';

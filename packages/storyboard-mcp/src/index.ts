// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/mcp ──────────────────────────────────────────────────────

export { VERSION } from './version';
export {
  MCP_SERVER_NAME,
  MCP_TOOL_NAMES,
  MCP_PROMPT_NAMES,
  createStoryboardMcpServer,
} from './server';
export type {
  McpToolName,
  McpPromptName,
  StoryboardMcpServerOptions,
} from './server';

export {
  PatchOperationSchema,
  PatchVariantInputSchema,
  PersonaIdSchema,
  StanceLabelSchema,
  TOOL_OUTPUT_SCHEMAS,
  storyboardInspectOutputSchema,
  storyboardInspectSubgraphOutputSchema,
  storyboardValidateOutputSchema,
  storyboardSignalsOutputSchema,
  storyboardDiffOutputSchema,
  storyboardHandoffOutputSchema,
  storyboardCompileOutputSchema,
  storyboardListTemplatesOutputSchema,
  storyboardInitPackOutputSchema,
  storyboardProposePatchOutputSchema,
} from './output-schemas';

export {
  COMPASS_MODES,
  COMPASS_EMBEDDERS,
  COMPASS_CLIENTS,
  COMPASS_RUNNERS,
  CREATIVE_STUDIO_SERVER_IDS,
  STORYBOARD_COMPASS_KEYWORDS,
  buildStoryboardCompassConfig,
  buildStoryboardCompassClientConfig,
} from '@storyboard-os/sidecar';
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
} from '@storyboard-os/sidecar';

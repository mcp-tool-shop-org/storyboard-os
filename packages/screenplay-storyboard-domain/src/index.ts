// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/screenplay-domain ────────────────────────────────────────

export { VERSION } from './version';

export {
  BOARD_SCHEMA_VERSION,
  SCREENPLAY_FRAME_TYPES,
  SCREENPLAY_CONNECTION_TYPES,
  SCREENPLAY_ANNOTATION_TYPES,
} from './schema';
export type {
  CreateStoryboardInput,
  ScreenplayFrameType,
  ScreenplayConnectionType,
  ScreenplayAnnotationType,
  ScreenplayTemplateId,
  ScreenplayActNumber,
  ScreenplayDialogueBlock,
  ScreenplayFrameContent,
  FrameAnnotation,
  StoryboardFrame,
  StoryboardConnection,
  Storyboard,
  StoryboardProject,
  StoryboardTemplateDefinition,
} from './schema';

export {
  FRAME_TYPE_LABELS,
  CONNECTION_TYPE_LABELS,
  ANNOTATION_TYPE_LABELS,
  BEAT_STATUS_LABELS,
  TABLE_READ_LEVEL_LABELS,
  MISSING_REASON_LABELS,
  formatPageEighths,
  humanizeFrameType,
  humanizeConnectionType,
  humanizeAnnotationType,
  humanizeMissingReason,
} from './labels';
export type { ScreenplayMissingReason } from './labels';

export {
  validateStoryboard,
  validateScreenplayStoryboard,
  isValidSlugline,
  normalizeSpeakerName,
} from './validate';
export type {
  StoryboardValidationError,
  StoryboardValidationResult,
} from './validate';

export {
  BLOCKING_REASONS,
  getScreenplayBeatStatus,
  getScreenplayReadiness,
} from './beatStatus';
export type {
  ScreenplayBeatStatusLevel,
  ScreenplayBeatStatus,
  ScreenplayReadinessSummary,
} from './beatStatus';

export {
  screenplayColors,
  getScreenplayCardLine,
  getScreenplayFrameSignal,
  getScreenplayFrameBadges,
} from './frameSignals';
export type {
  ScreenplayFrameBadge,
  ScreenplayFrameSignal,
} from './frameSignals';

export {
  LONG_SPEECH_LINE_THRESHOLD,
  getScreenplayTableReadSignals,
} from './tableReadSignals';
export type {
  TableReadReadinessLevel,
  ScreenplayActRollup,
  ScreenplaySpeakerStats,
  ScreenplayTableReadSignals,
} from './tableReadSignals';

export { harbourLedgerDemoScreenplay } from './demo-screenplay';

export {
  SCREENPLAY_TEMPLATES,
  PUBLISHED_TEMPLATE_SCREENPLAY_IDS,
  getScreenplayTemplate,
  createScreenplayFromTemplate,
  listPublishedScreenplays,
} from './templates';

export {
  HANDOFF_FORMAT_VERSION,
  SCREENPLAY_HANDOFF_SCHEMA_ID,
  generateScreenplayHandoff,
  validateScreenplayHandoff,
  serializeScreenplayHandoffJson,
  generateScreenplayMarkdown,
} from './handoff';
export type {
  ScreenplayHandoffBranch,
  ScreenplayHandoffAnnotation,
  ScreenplayHandoffBeat,
  ScreenplayHandoffReadiness,
  ScreenplayHandoffTableRead,
  ScreenplayHandoff,
  ScreenplayHandoffValidationError,
  ScreenplayHandoffValidationResult,
} from './handoff';

export {
  createScreenplayProject,
  updateScreenplayFramePosition,
  updateScreenplayBeat,
  getScreenplayFrameProgress,
  getScreenplayProjectProgress,
  setScreenplayChecklistComplete,
  setScreenplayTestCriterionComplete,
  defaultScreenplayFrameContent,
  addScreenplayFrame,
  duplicateScreenplayFrame,
  removeScreenplayFrame,
  addScreenplayConnection,
  updateScreenplayConnection,
  removeScreenplayConnection,
  generateProjectScreenplayHandoff,
  generateProjectScreenplayMarkdown,
} from './project';
export type {
  ScreenplayFrameProgress,
  ScreenplayProjectProgress,
  ScreenplayProgressSummary,
  ScreenplayStoryboardProject,
  CreateScreenplayProjectInput,
  ScreenplayFrameBasicsPatch,
  ScreenplayBeatPatch,
  ScreenplayTopologyFailReason,
  ScreenplayTopologyOk,
  ScreenplayTopologyFail,
  ScreenplayTopologyResult,
  AddScreenplayFrameInput,
  AddScreenplayConnectionInput,
  ScreenplayConnectionPatch,
} from './project';

export { gateScreenplayHandoff } from './compileGate';

export {
  escapeFountainDelimiters,
  compileScreenplayToFountain,
} from './compileFountain';
export type { FountainCompileOptions } from './compileFountain';

export {
  sanitizeXml10Text,
  escapeXml,
  compileScreenplayToFdx,
} from './compileFdx';
export type { FdxCompileOptions } from './compileFdx';

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/rpg-domain ────────────────────────────────────────────────
//
// RPG game-authoring domain contract.
// Re-exports everything the rpg-storyboard app and its tests need.
//
// ─────────────────────────────────────────────────────────────────────────────

export { VERSION } from './version';

export type {
  StoryboardFrameType,
  FrameAnnotationType,
  StoryboardTemplateId,
  FrameContent,
  CombatSpec,
  CombatAbilityRef,
  FrameAnnotation,
  StoryboardFrame,
  Storyboard,
  StoryboardProject,
  StoryboardTemplateDefinition,
  // Generic pass-throughs from @storyboard-os/core
  StoryboardConnectionType,
  StoryboardConnection,
  CreateStoryboardInput,
} from './schema';

export {
  normalizeCombatSpec,
  isEmptyCombatSpec,
} from './combatSpec';

export {
  listChoiceFans,
  visibleRpgBoard,
} from './choiceFans';

export type {
  ChoiceFan,
  RpgBoardView,
  RpgBoardViewOptions,
} from './choiceFans';

export { compileHandoffToTres } from './compileTres';

export {
  compileHandoffToWorldForgePack,
  resolveAiRpgEncounterFidelity,
  AI_RPG_NATIVE_ENCOUNTER_TYPES,
  WORLD_FORGE_PACK_FORMAT,
  WORLD_FORGE_PACK_VERSION,
  WORLD_FORGE_PACK_SCHEMA_VERSION,
} from './worldForge';

export type {
  WorldForgePack,
  WorldForgePackV1_1,
  WorldForgePackSource,
  WorldForgePackNode,
  WorldForgePackBranch,
  WorldForgePackCombat,
  AiRpgNativeEncounterType,
  AiRpgEncounterFidelity,
  WorldForgeEncounterType,
  WorldForgeTriggerKind,
  WorldForgeGateKind,
  WorldForgeEntityPlacement,
  WorldForgeZoneBinding,
  WorldForgeTriggerBinding,
  WorldForgeEncounterBinding,
  WorldForgeGateBinding,
  WorldForgePackAdvisory,
  WorldForgeFrameTrace,
} from './worldForge';

export {
  STORYBOARD_TEMPLATES,
  getStoryboardTemplate,
  createStoryboardFromTemplate,
} from './templates';

export {
  validateStoryboard,
  validateRpgStoryboard,
} from './validate';

export type {
  StoryboardValidationError,
  StoryboardValidationResult,
} from './validate';

export { tollhouseLedgerProject } from './demo-project';

export {
  getFrameSignal,
  getFrameBadges,
  getChoiceBranchCount,
  rpgColors,
} from './frameSignals';

export type {
  FrameReadiness,
  FrameSignal,
  FrameBadgeDescriptor,
} from './frameSignals';

export {
  getBeatStatus,
  getStoryboardReadiness,
  BLOCKING_REASONS,
} from './beatStatus';

export type {
  BeatStatusLevel,
  MissingSpecReason,
  BeatStatus,
  StoryboardReadinessSummary,
} from './beatStatus';

export {
  generateHandoff,
  generateMarkdown,
  generateProjectHandoff,
  generateProjectMarkdown,
  HANDOFF_FORMAT_VERSION,
} from './handoff';

export type {
  HandoffBranch,
  HandoffAnnotation,
  HandoffBeat,
  HandoffReadinessSummary,
  QuestHandoff,
  ProjectHandoffBeat,
  ProjectHandoff,
} from './handoff';

export {
  QUEST_HANDOFF_SCHEMA_ID,
  PROJECT_HANDOFF_SCHEMA_ID,
  validateHandoff,
  validateProjectHandoff,
  assertValidHandoff,
  assertValidProjectHandoff,
  serializeHandoffJson,
  serializeProjectHandoffJson,
  HandoffEnvelopeError,
  questHandoffSchemaDocument,
  projectHandoffSchemaDocument,
} from './handoffValidate';

export type {
  HandoffIssueSeverity,
  HandoffValidationIssue,
  HandoffValidationResult,
} from './handoffValidate';

export {
  createProject,
  updateFramePosition,
  updateFrameBasics,
  updateFrameContent,
  updateFrameAnnotations,
  setChecklistItemComplete,
  setTestCriterionComplete,
  getFrameProgress,
  getProjectProgress,
  addFrame,
  duplicateRpgFrame,
  removeFrame,
  addConnection,
  updateConnection,
  removeConnection,
  RPG_FRAME_TYPES,
  RPG_CONNECTION_TYPES,
} from './project';

export type {
  RpgStoryboardProject,
  CreateProjectInput,
  FramePosition,
  FrameBasicsPatch,
  FrameProgress,
  ProjectProgress,
  ProjectProgressSummary,
  TopologyFailReason,
  TopologyOk,
  TopologyFail,
  TopologyResult,
  AddFrameInput,
  AddConnectionInput,
  ConnectionPatch,
} from './project';

export {
  compileRpgToGodotTres,
  gateRpgHandoff,
  isProjectHandoff,
  requireSchemaValidHandoff,
} from './compileGate';
export type { SchemaValidHandoff } from './compileGate';

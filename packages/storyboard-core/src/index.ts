// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { VERSION } from './version';

export type {
  FrameAnnotation,
  StoryboardConnectionType,
  StoryboardConnection,
  AnyStoryboardConnection,
  StoryboardFrame,
  AnyStoryboardFrame,
  Storyboard,
  StoryboardProject,
  CreateStoryboardInput,
  StoryboardTemplateDefinition,
} from './schema';

export {
  DEFAULT_SCHEMA_VERSION,
  STORYBOARD_JSON_SCHEMA_ID,
} from './schema';

export {
  validateStoryboard,
} from './validate';

export type {
  KnownStoryboardValidationCode,
  StoryboardValidationCode,
  StoryboardValidationError,
  StoryboardValidationResult,
} from './validate';

export {
  DENSITY_SOFT_CAP,
  DENSITY_HARD_CAP,
  measureBoardDensity,
} from './density';

export {
  childIds,
  collapseFan,
  expandFan,
  visibleFrames,
} from './nest';

export type {
  NestableFrame,
} from './nest';

export type {
  BoardDensity,
  BoardDensityInput,
  BoardDensityLevel,
} from './density';

export {
  statusColors,
  statusLabels,
  surfaces,
  textColors,
  typeScale,
  spacing,
} from './tokens';

export type {
  StatusColorName,
  StatusLabelKey,
  SurfaceName,
  TextColorName,
} from './tokens';

export {
  parseCompileInput,
  detectWrongArtifactKind,
  buildFidelityReport,
} from './compileTypes';

export type {
  CompileGateErrorCode,
  CompileGateIssue,
  CompileFidelityNotice,
  CompileFidelityReport,
  CompileGateResult,
  CompileResult,
  CompileGateOptions,
} from './compileTypes';

export {
  addFrame,
  removeFrameCascade,
  duplicateFrame,
  addConnection,
  updateConnection,
  removeConnection,
  setFrameParent,
  findStronglyConnectedComponents,
  topologicalOrderCycleSafe,
} from './graph';

export type {
  GraphMutationErrorCode,
  GraphMutationOk,
  GraphMutationFail,
  GraphMutationResult,
  RemoveFrameCascadeMeta,
  DuplicateFrameOptions,
  GraphEdgeFilterOptions,
  AddConnectionOptions,
  UpdateConnectionPatch,
  StronglyConnectedComponentsResult,
  CycleSafeTopologicalOrderResult,
} from './graph';

export {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  PATCH_PROPOSAL_SCHEMA_ID,
  MIN_CONTRASTIVE_VARIANTS,
  MAX_CONTRASTIVE_VARIANTS,
  C2_MAX_TITLE_CHARS,
  C2_MAX_SUMMARY_CHARS,
  canonicalBoardDigest,
  checkC2CardText,
  validatePatchProposalStructure,
  applyPatchOperations,
} from './patchProposal';

export type {
  PatchOperation,
  PatchVariantSimulation,
  PatchVariant,
  StoryboardPatchProposal,
  PatchProposalErrorCode,
  PatchProposalIssue,
  PatchProposalValidationResult,
  ApplyPatchResult,
} from './patchProposal';

export { inspectSubgraph } from './inspectSubgraph';
export type {
  SubgraphHopRadius,
  SubgraphTraversalMode,
  SubgraphNodeRole,
  SubgraphStateExtractor,
  InspectSubgraphOptions,
  UpstreamEntryCondition,
  DownstreamStateConsumer,
  AnnotatedSubgraphFrame,
  InspectedSubgraph,
} from './inspectSubgraph';

export {
  autoLayoutFrames,
  hydrateVariantOperationsLayout,
  hydratePatchProposalLayout,
} from './autoLayout';
export type {
  FramePoint,
  FrameSize,
  FrameRect,
  MinimalLayoutFrame,
  MinimalLayoutConnection,
  AutoLayoutOptions,
  AutoLayoutResult,
  HydratableAddFrameDraft,
  HydratablePatchOperation,
  HydratablePatchVariant,
  HydratablePatchProposal,
} from './autoLayout';

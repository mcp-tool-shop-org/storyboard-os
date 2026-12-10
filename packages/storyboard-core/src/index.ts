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

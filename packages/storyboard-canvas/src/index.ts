// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { VERSION } from './version';

export { default as StoryboardCanvas } from './StoryboardCanvas';
export type {
  ViewportHandle,
  SetViewOptions,
  StoryboardCanvasProps,
} from './StoryboardCanvas';

export { default as FrameCard } from './FrameCard';
export { default as ConnectionLayer } from './ConnectionLayer';
export { default as AccessibleFrameList } from './AccessibleFrameList';

export type {
  CanvasFrameStyle,
  CanvasConnectionStyle,
  StoryboardCanvasConfig,
  CanvasFrame,
  CanvasConnection,
  CanvasBadge,
  KnownCanvasBadgeCategory,
  CanvasBadgeCategory,
  CanvasBadgeVariant,
  PositionMap,
} from './types';

export type { ViewState, FitViewResult } from './viewport';
export {
  DEFAULT_VIEW_STATE,
  MIN_SCALE,
  MAX_SCALE,
  MIN_READABLE_SCALE,
  fitViewToFrames,
  centerOnFrame,
  zoomAtPoint,
  zoomFromCenter,
  clampScale,
  clampViewState,
  sanitizeViewState,
} from './viewport';

// VP-011: single source of truth for the neutral fallback styles. App canvas
// configs should reference these instead of hand-copying the same literals into
// each `defaultFrameStyle` / `defaultConnectionStyle`.
export {
  DEFAULT_FRAME_STYLE,
  DEFAULT_CONNECTION_STYLE,
  TYPE_BAR_HEIGHT,
  READABLE_TYPE_PX,
} from './defaults';

export { applyCanvasVisibility, childIds, toIdSet } from './visibility';
export type {
  CanvasVisibility,
  CanvasVisibilityInput,
  IdCollection,
} from './visibility';

// HU-001: pure roving-tabindex navigation logic, exported for reuse/testing.
export { nextFrameIndex, isNavKey } from './a11yNav';
export type { NavKey } from './a11yNav';

// Position reconcile + autoFit + spawn placement guards (pure; safe to unit-test without Konva).
export { didBoardSwap, findSpawnPosition, reconcilePositions, shouldAutoFit } from './positions';
export type { AutoFitSwapState, PropPositionMap, ReconcilePositionsResult } from './positions';

// C2 card contract: one-line beat & badge text clamping/resolution.
export {
  cardBeatLine,
  clampBadgeText,
  MAX_BADGE_TEXT_LENGTH,
  resolveFrameBadges,
  accessibleConnectionName,
} from './frameText';
export type { FrameLookup } from './frameText';

export {
  DEFAULT_VIEW_SAVE_DELAY_MS,
  createRafViewStateNotifier,
  createDeferredViewSaver,
} from './viewSync';
export type {
  RafViewStateNotifier,
  RafViewStateNotifierOptions,
  DeferredViewSaver,
} from './viewSync';

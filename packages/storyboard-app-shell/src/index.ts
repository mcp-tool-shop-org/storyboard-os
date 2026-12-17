// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { createBoardViewStorage } from './boardViewStorage';
export type { BoardViewState, BoardViewStorage } from './boardViewStorage';

export { triggerJsonDownload, formatRawStoreBackupFilename } from './packFileIo';

export {
  normalizeHex,
  relativeLuminance,
  contrastRatio,
  pickBadgeTextColor,
  parseHexRgba,
  compositeOver,
  resolveBadgeColors,
  verifyLegendCanvasParity,
} from './colorParity';
export type {
  LegendConnectionEntry,
  ColorParityMismatch,
  BadgeTextPolarityColor,
  RgbaChannels,
  BadgeVisualVariant,
  ResolvedBadgeColors,
} from './colorParity';

export {
  DEFAULT_COMPACT_BREAKPOINT,
  isCompactViewport,
  resolveDrawerState,
} from './responsiveLayout';
export type { BoardDrawerState, BoardDrawerAction } from './responsiveLayout';

export { ErrorBoundary } from './ErrorBoundary';
export type { ErrorBoundaryProps } from './ErrorBoundary';

export { ViewControls } from './ViewControls';
export type { ViewControlsProps } from './ViewControls';

export { CorruptStoreRecovery } from './CorruptStoreRecovery';
export type { CorruptStoreRecoveryProps } from './CorruptStoreRecovery';

export { BrandMark, HANDBOOK_URL, useCompactViewport } from './BrandMark';
export type { BrandMarkProps } from './BrandMark';

export {
  DEFAULT_UNDO_LIMIT,
  DEFAULT_COALESCE_WINDOW_MS,
  createHistoryState,
  pushHistory,
  undoHistory,
  redoHistory,
  resetHistory,
  isEditableKeyboardTarget,
  matchHistoryShortcut,
} from './history';
export type {
  CommitOptions,
  HistoryEntry,
  HistoryState,
  HistoryShortcutEventLike,
} from './history';

export { useProjectHistory } from './useProjectHistory';
export type {
  UseProjectHistoryOptions,
  ProjectHistoryControls,
} from './useProjectHistory';

export { TopologyToolbar } from './TopologyToolbar';
export type {
  TopologyOption,
  TopologyBannerMessage,
  TopologyUndoControls,
  TopologyToolbarProps,
} from './TopologyToolbar';

export { preparePatchReview } from './patchReview';
export type {
  SimulatedPatchVariant,
  PatchReviewPreparationResult,
} from './patchReview';

export {
  isFileSystemAccessSupported,
  pickLocalJsonFileWithFsa,
  saveLocalJsonFile,
} from './fsaBridge';
export type {
  FileSystemWritableLike,
  FileSystemFileHandleLike,
  FsaWindowLike,
  PickLocalJsonResult,
  OpenLocalJsonResult,
  SaveLocalJsonResult,
} from './fsaBridge';

export { PatchReviewDrawer } from './PatchReviewDrawer';
export type { PatchReviewDrawerProps } from './PatchReviewDrawer';

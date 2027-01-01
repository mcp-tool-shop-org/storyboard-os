// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { createBoardViewStorage } from './boardViewStorage';
export type { BoardViewState, BoardViewStorage } from './boardViewStorage';

export { triggerJsonDownload, formatRawStoreBackupFilename } from './packFileIo';

export {
  normalizeHex,
  relativeLuminance,
  accentText,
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
  isModalDialogOpen,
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
  TopologyWorkspaceWatchControls,
  TopologyToolbarProps,
} from './TopologyToolbar';

export { preparePatchReview } from './patchReview';
export type {
  SimulatedPatchVariant,
  PatchReviewPreparationResult,
} from './patchReview';

export {
  WORKSPACE_WATCH_POLL_MS,
  MAX_PATCH_FILE_BYTES,
  isFileSystemAccessSupported,
  isDirectoryAccessSupported,
  pickLocalJsonFileWithFsa,
  pickWorkspaceDirectoryWithFsa,
  saveLocalJsonFile,
  createWorkspaceFolderWatcher,
} from './fsaBridge';
export type {
  FileSystemWritableLike,
  FileLikeSnapshot,
  FileSystemFileHandleLike,
  FsaPermissionState,
  FileSystemDirectoryHandleLike,
  FsaWindowLike,
  VisibilityDocumentLike,
  PickLocalJsonResult,
  OpenLocalJsonResult,
  SaveLocalJsonResult,
  PickWorkspaceDirectoryResult,
  WorkspaceWatchState,
  DiscoveredPatchProposal,
  WorkspaceWatchSnapshot,
  WorkspaceFolderWatcherOptions,
  WorkspaceFolderWatcher,
} from './fsaBridge';

export { useWorkspaceFolderWatch } from './useWorkspaceFolderWatch';
export type {
  UseWorkspaceFolderWatchOptions,
  WorkspaceWatchControls,
} from './useWorkspaceFolderWatch';

export { PatchReviewDrawer } from './PatchReviewDrawer';
export type { PatchReviewDrawerProps } from './PatchReviewDrawer';

export { useEditPanelSession, useRevisionResync } from './useEditPanelSession';
export type {
  PendingEditSessionAction,
  EditPanelSessionControls,
  UseRevisionResyncOptions,
  RevisionResyncControls,
} from './useEditPanelSession';

export { useBoardShortcuts } from './useBoardShortcuts';
export type { UseBoardShortcutsOptions } from './useBoardShortcuts';

export { usePersistedBoardView } from './usePersistedBoardView';
export type {
  UsePersistedBoardViewOptions,
  PersistedBoardViewControls,
} from './usePersistedBoardView';

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage ───────────────────────────────────────────────────
//
// Domain-agnostic browser persistence for Storyboard OS verticals.
// ─────────────────────────────────────────────────────────────────────────────

export { VERSION } from './version';

export { createProjectStore } from './store';

export { createSingleFlightWriteQueue } from './coalescedWriteQueue';
export type {
  SingleFlightWriteQueue,
  SingleFlightWriteQueueMetrics,
} from './coalescedWriteQueue';

export {
  PROJECT_PACK_KIND,
  projectPackFilename,
  isHandoffDocument,
  exportProjectPack,
  serializeProjectPackJson,
  parseProjectPack,
} from './pack';

export type {
  ExportProjectPackOptions,
  ParseProjectPackOptions,
} from './pack';

export {
  isRecord,
  isQuotaError,
  safeErrorMessage,
  isValidStoredFrame,
  isValidStoredConnection,
  isValidStoredBoard,
  isValidSingleBoardProject,
  isValidMultiBoardProject,
  softSanitizeStoredFrame,
  softSanitizeSingleBoardProject,
  softSanitizeMultiBoardProject,
} from './validate';

export {
  idbReadEnvelope,
  idbWriteEnvelope,
  idbReadMeta,
  idbWriteMeta,
  idbDeleteDatabase,
} from './idb';

export type {
  StoredProjectBase,
  WriteResult,
  ReadWarningCode,
  ReadWarning,
  ProjectValidationIssue,
  ProjectValidationResult,
  SoftSanitizeResult,
  StoreEnvelope,
  StoreMeta,
  ProjectPack,
  ProjectPackImportResult,
  ConflictStrategy,
  ImportProjectOptions,
  StoreImportResult,
  ProjectStoreOptions,
  ProjectStore,
} from './types';

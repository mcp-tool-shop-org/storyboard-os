// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / lib/projectStorage.ts ────────────────────────────
//
// Browser project store for Marketing campaigns backed by @storyboard-os/storage.
//
// Isolated namespace : IndexedDB database 'marketing-sb' (fallback key
//                      'marketing-sb:projects' when IndexedDB is unavailable)
// Portability        : Lossless Project Pack (.storyboard.json, schemaVersion: 1),
//                      rejecting downstream formatVersion: 1 handoff files
// Static SSG demos   : /campaigns/* never call this module
// ─────────────────────────────────────────────────────────────────────────────

import {
  validateStoryboard,
  type MarketingStoryboardProject,
} from '@storyboard-os/marketing-domain';
import {
  createProjectStore,
  isRecord,
  isValidSingleBoardProject,
  softSanitizeSingleBoardProject,
  parseProjectPack,
  projectPackFilename,
  type WriteResult,
  type ReadWarning,
  type ProjectPack,
  type ImportProjectOptions,
  type StoreImportResult,
  type ProjectValidationIssue,
} from '@storyboard-os/storage';

export type { WriteResult, ReadWarning, ProjectPack, ImportProjectOptions, StoreImportResult };

export const MARKETING_DB_NAME = 'marketing-sb';
export const CURRENT_SCHEMA_VERSION = 1;

function validateStoredMarketingProject(value: unknown) {
  return isValidSingleBoardProject(value)
    ? { valid: true, errors: [] }
    : {
        valid: false,
        errors: [{ code: 'INVALID_MARKETING_PROJECT', message: 'Stored marketing project shape is invalid.' }],
      };
}

function validateImportedMarketingProject(value: unknown): {
  valid: boolean;
  errors: ProjectValidationIssue[];
} {
  if (!isValidSingleBoardProject(value)) {
    return {
      valid: false,
      errors: [{ code: 'INVALID_MARKETING_PROJECT', message: 'Project Pack payload does not match marketing project structure.' }],
    };
  }
  const project = value as MarketingStoryboardProject;
  const structural = validateStoryboard(project.storyboard);
  const errors: ProjectValidationIssue[] = structural.errors.map((e) => ({
    code: e.code,
    message: e.message,
  }));
  return { valid: errors.length === 0, errors };
}

export const marketingProjectStore = createProjectStore<MarketingStoryboardProject>({
  dbName: MARKETING_DB_NAME,
  domain: 'marketing',
  currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  validate: validateStoredMarketingProject,
  softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<MarketingStoryboardProject>(raw),
  logPrefix: '[marketingProjectStorage]',
});

export function hydrateMarketingStore(): Promise<MarketingStoryboardProject[]> {
  return marketingProjectStore.hydrate();
}

export function flushMarketingStore(): Promise<void> {
  return marketingProjectStore.flush();
}

export function resetMarketingStoreCache(): void {
  marketingProjectStore.resetCache();
}

export function getLastMarketingReadWarning(): ReadWarning | null {
  return marketingProjectStore.getLastReadWarning();
}

export function listMarketingProjects(): MarketingStoryboardProject[] {
  return marketingProjectStore.listProjects();
}

export function getMarketingProject(id: string): MarketingStoryboardProject | undefined {
  return marketingProjectStore.getProject(id);
}

export function saveMarketingProjectAsync(project: MarketingStoryboardProject): Promise<WriteResult> {
  return marketingProjectStore.saveProjectAsync(project);
}

export function deleteMarketingProjectAsync(id: string): Promise<WriteResult> {
  return marketingProjectStore.deleteProjectAsync(id);
}

function triggerJsonDownload(raw: string, filename: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  try {
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export async function downloadRawMarketingStoreBlobAsync(
  filename = 'marketing-sb-projects-raw.json',
): Promise<boolean> {
  const raw = await marketingProjectStore.getRawStoreBlobAsync();
  if (raw === null || raw === '') return false;
  return triggerJsonDownload(raw, filename);
}

export function serializeMarketingProjectPack(project: MarketingStoryboardProject): string {
  return marketingProjectStore.serializeProjectPack(project);
}

export function downloadMarketingProjectPack(project: MarketingStoryboardProject): boolean {
  const json = serializeMarketingProjectPack(project);
  return triggerJsonDownload(json, projectPackFilename(project.title, `marketing-${project.id}`));
}

export async function importMarketingProjectPack(
  rawJson: string | unknown,
  options?: ImportProjectOptions,
): Promise<StoreImportResult<MarketingStoryboardProject>> {
  if (!marketingProjectStore.isHydrated()) {
    await marketingProjectStore.hydrate();
  }

  const parsed = parseProjectPack<MarketingStoryboardProject>(rawJson, {
    domain: 'marketing',
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
    validate: validateImportedMarketingProject,
    softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<MarketingStoryboardProject>(raw),
  });

  if (!parsed.ok) {
    return {
      ok: false,
      warning: parsed.warning,
      errors: parsed.errors,
    };
  }

  const normalized: MarketingStoryboardProject = {
    ...parsed.project,
    progress:
      isRecord(parsed.project.progress) && isRecord(parsed.project.progress.frames)
        ? parsed.project.progress
        : { frames: {} },
  };

  const strategy = options?.strategy ?? 'rename-on-conflict';
  const generateId =
    options?.generateId ??
    (() =>
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `mkt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

  let projectToSave = normalized;
  let renamed = false;

  if (marketingProjectStore.getProject(normalized.id) && strategy === 'rename-on-conflict') {
    let nextId = generateId();
    while (marketingProjectStore.getProject(nextId)) {
      nextId = generateId();
    }
    projectToSave = {
      ...normalized,
      id: nextId,
      title: `${normalized.title} (Imported)`,
      updatedAt: new Date().toISOString(),
    };
    renamed = true;
  }

  const writeResult = await marketingProjectStore.saveProjectAsync(projectToSave);
  if (!writeResult.ok) {
    return {
      ok: false,
      warning: {
        code: writeResult.code === 'STORE_CORRUPT' ? 'STORE_UNREADABLE' : 'RECORDS_DROPPED',
        message: writeResult.message,
        dropped: 1,
      },
      writeResult,
    };
  }

  return {
    ok: true,
    project: projectToSave,
    renamed,
    warning: parsed.warning,
    writeResult,
  };
}

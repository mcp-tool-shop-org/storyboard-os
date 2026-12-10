// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── projectStorage.ts ───────────────────────────────────────────────────────
//
// RPG browser project store backed by @storyboard-os/storage.
//
// Primary backend : IndexedDB database 'rpg-sb' (no ~5 MiB localStorage cap)
// Migration       : One-time non-destructive migration from legacy localStorage
//                   key 'rpg-sb:projects' (legacy entry retained for rollback)
// Fallback        : Automatic localStorage fallback when IndexedDB is absent
// Portability     : Lossless Project Pack (.storyboard.json, schemaVersion: 1),
//                   enforcing the C4 boundary against formatVersion handoffs
// ─────────────────────────────────────────────────────────────────────────────

import {
  validateStoryboard,
  validateRpgStoryboard,
  type RpgStoryboardProject,
} from '@storyboard-os/rpg-domain';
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

export const RPG_DB_NAME = 'rpg-sb';
export const RPG_LEGACY_STORAGE_KEY = 'rpg-sb:projects';

/**
 * The schema version this build reads and writes. Bump this AND add a matching
 * ladder step in `migrations` whenever the stored project shape changes in a
 * way that isn't backward-safe by presence alone.
 */
export const CURRENT_SCHEMA_VERSION = 1;

const rpgMigrations: Record<number, (projects: unknown[]) => unknown[]> = {
  // v0 → v1: pre-2D `progress` backfill (null-safe).
  0: (projects) =>
    projects.map((entry) => {
      if (!isRecord(entry)) return entry;
      const progress = entry.progress;
      if (!isRecord(progress) || !isRecord(progress.frames)) {
        return { ...entry, progress: { frames: {} } };
      }
      return entry;
    }),
};

function validateStoredRpgProject(value: unknown) {
  return isValidSingleBoardProject(value)
    ? { valid: true, errors: [] }
    : {
        valid: false,
        errors: [{ code: 'INVALID_RPG_PROJECT', message: 'Stored RPG project shape is invalid.' }],
      };
}

/**
 * Strict Project Pack validator: enforces generic structural invariants via
 * `@storyboard-os/core`'s `validateStoryboard` plus RPG non-null content check,
 * while letting in-progress draft beats survive backup/restore.
 */
function validateImportedRpgProject(value: unknown): {
  valid: boolean;
  errors: ProjectValidationIssue[];
} {
  if (!isValidSingleBoardProject(value)) {
    return {
      valid: false,
      errors: [{ code: 'INVALID_RPG_PROJECT', message: 'Project Pack payload does not match RPG project structure.' }],
    };
  }
  const project = value as RpgStoryboardProject;
  const structural = validateStoryboard(project.storyboard);
  const errors: ProjectValidationIssue[] = structural.errors.map((e) => ({
    code: e.code,
    message: e.message,
  }));

  const domainRes = validateRpgStoryboard(project.storyboard);
  for (const err of domainRes.errors) {
    if (err.code === 'RPG_MISSING_CONTENT') {
      errors.push({ code: err.code, message: err.message });
    }
  }

  return { valid: errors.length === 0, errors };
}

export const rpgProjectStore = createProjectStore<RpgStoryboardProject>({
  dbName: RPG_DB_NAME,
  domain: 'rpg',
  legacyLocalStorageKey: RPG_LEGACY_STORAGE_KEY,
  currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  migrations: rpgMigrations,
  validate: validateStoredRpgProject,
  softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<RpgStoryboardProject>(raw),
  logPrefix: '[projectStorage]',
});

// ─── Public API (sync-compatible + async IndexedDB) ──────────────────────────

export function hydrateProjectStore(): Promise<RpgStoryboardProject[]> {
  return rpgProjectStore.hydrate();
}

export function flushProjectStore(): Promise<void> {
  return rpgProjectStore.flush();
}

export function resetProjectStoreCache(): void {
  rpgProjectStore.resetCache();
}

export function getLastReadWarning(): ReadWarning | null {
  return rpgProjectStore.getLastReadWarning();
}

export function listProjects(): RpgStoryboardProject[] {
  return rpgProjectStore.listProjects();
}

export function getProject(id: string): RpgStoryboardProject | undefined {
  return rpgProjectStore.getProject(id);
}

export function saveProject(project: RpgStoryboardProject): WriteResult {
  return rpgProjectStore.saveProject(project);
}

export function saveProjectAsync(project: RpgStoryboardProject): Promise<WriteResult> {
  return rpgProjectStore.saveProjectAsync(project);
}

export function deleteProject(id: string): WriteResult {
  return rpgProjectStore.deleteProject(id);
}

export function deleteProjectAsync(id: string): Promise<WriteResult> {
  return rpgProjectStore.deleteProjectAsync(id);
}

export function getRawStoreBlob(): string | null {
  return rpgProjectStore.getRawStoreBlob();
}

export function getRawStoreBlobAsync(): Promise<string | null> {
  return rpgProjectStore.getRawStoreBlobAsync();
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

export function downloadRawStoreBlob(filename = 'rpg-sb-projects-raw.json'): boolean {
  const raw = getRawStoreBlob();
  if (raw === null || raw === '') return false;
  return triggerJsonDownload(raw, filename);
}

export async function downloadRawStoreBlobAsync(filename = 'rpg-sb-projects-raw.json'): Promise<boolean> {
  const raw = await getRawStoreBlobAsync();
  if (raw === null || raw === '') return false;
  return triggerJsonDownload(raw, filename);
}

// ─── Project Pack (.storyboard.json) export / import ─────────────────────────

export function exportRpgProjectPack(project: RpgStoryboardProject): ProjectPack<RpgStoryboardProject> {
  return rpgProjectStore.exportProjectPack(project);
}

export function serializeRpgProjectPack(project: RpgStoryboardProject): string {
  return rpgProjectStore.serializeProjectPack(project);
}

export function downloadRpgProjectPack(project: RpgStoryboardProject): boolean {
  const json = serializeRpgProjectPack(project);
  return triggerJsonDownload(json, projectPackFilename(project.title, `rpg-${project.id}`));
}

export async function importRpgProjectPack(
  rawJson: string | unknown,
  options?: ImportProjectOptions,
): Promise<StoreImportResult<RpgStoryboardProject>> {
  if (!rpgProjectStore.isHydrated()) {
    await rpgProjectStore.hydrate();
  }

  const parsed = parseProjectPack<RpgStoryboardProject>(rawJson, {
    domain: 'rpg',
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
    migrations: rpgMigrations,
    validate: validateImportedRpgProject,
    softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<RpgStoryboardProject>(raw),
  });

  if (!parsed.ok) {
    return {
      ok: false,
      warning: parsed.warning,
      errors: parsed.errors,
    };
  }

  // Ensure progress envelope is normalized on imported project.
  const normalizedProject: RpgStoryboardProject = {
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
        : `rpg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

  let projectToSave = normalizedProject;
  let renamed = false;

  if (rpgProjectStore.getProject(normalizedProject.id) && strategy === 'rename-on-conflict') {
    let nextId = generateId();
    while (rpgProjectStore.getProject(nextId)) {
      nextId = generateId();
    }
    projectToSave = {
      ...normalizedProject,
      id: nextId,
      title: `${normalizedProject.title} (Imported)`,
      updatedAt: new Date().toISOString(),
    };
    renamed = true;
  }

  const writeResult = await rpgProjectStore.saveProjectAsync(projectToSave);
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

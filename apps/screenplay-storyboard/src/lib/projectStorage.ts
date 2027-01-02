// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard / lib/projectStorage.ts ───────────────────────────
//
// Isolated IndexedDB persistence (`screenplay-sb`) backed by @storyboard-os/storage
// with C4 lossless `.storyboard.json` Project Pack import/export.
// Zero-storage SSG routes (`/scenes/*`) never import or touch this module.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  validateStoryboard,
  type ScreenplayStoryboardProject,
} from '@storyboard-os/screenplay-domain';
import { triggerJsonDownload } from '@storyboard-os/app-shell';
import {
  createProjectStore,
  isRecord,
  isValidSingleBoardProject,
  parseProjectPack,
  projectPackFilename,
  softSanitizeSingleBoardProject,
  type ExternalChangeEvent,
  type ImportProjectOptions,
  type ProjectPack,
  type ProjectValidationIssue,
  type ReadWarning,
  type StoreImportResult,
  type WriteResult,
} from '@storyboard-os/storage';

export type { ExternalChangeEvent, WriteResult, ReadWarning, ProjectPack, ImportProjectOptions, StoreImportResult };

export const SCREENPLAY_DB_NAME = 'screenplay-sb';
export const CURRENT_SCHEMA_VERSION = 1;

function validateStoredScreenplayProject(value: unknown) {
  return isValidSingleBoardProject(value)
    ? { valid: true, errors: [] }
    : {
        valid: false,
        errors: [{ code: 'INVALID_SCREENPLAY_PROJECT', message: 'Stored screenplay project shape is invalid.' }],
      };
}

function validateImportedScreenplayProject(value: unknown): {
  valid: boolean;
  errors: ProjectValidationIssue[];
} {
  if (!isValidSingleBoardProject(value)) {
    return {
      valid: false,
      errors: [{ code: 'INVALID_SCREENPLAY_PROJECT', message: 'Project Pack payload does not match screenplay project structure.' }],
    };
  }
  const project = value as ScreenplayStoryboardProject;
  const structural = validateStoryboard(project.storyboard);
  return {
    valid: structural.errors.length === 0,
    errors: structural.errors.map(e => ({ code: e.code, message: e.message })),
  };
}

export const screenplayProjectStore = createProjectStore<ScreenplayStoryboardProject>({
  dbName: SCREENPLAY_DB_NAME,
  domain: 'screenplay',
  currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  validate: validateStoredScreenplayProject,
  softSanitizeNewer: raw => softSanitizeSingleBoardProject<ScreenplayStoryboardProject>(raw),
  logPrefix: '[screenplayProjectStorage]',
});

export function hydrateScreenplayStore(): Promise<ScreenplayStoryboardProject[]> {
  return screenplayProjectStore.hydrate();
}

export function flushScreenplayStore(): Promise<void> {
  return screenplayProjectStore.flush();
}

export function resetScreenplayStoreCache(): void {
  screenplayProjectStore.resetCache();
}

export function onScreenplayExternalChange(
  listener: (event: ExternalChangeEvent<ScreenplayStoryboardProject>) => void,
): () => void {
  return screenplayProjectStore.onExternalChange(listener);
}

export function getLastScreenplayReadWarning(): ReadWarning | null {
  return screenplayProjectStore.getLastReadWarning();
}

export function listScreenplayProjects(): ScreenplayStoryboardProject[] {
  return screenplayProjectStore.listProjects();
}

export function getScreenplayProject(id: string): ScreenplayStoryboardProject | undefined {
  return screenplayProjectStore.getProject(id);
}

export function saveScreenplayProjectAsync(project: ScreenplayStoryboardProject): Promise<WriteResult> {
  return screenplayProjectStore.saveProjectAsync(project);
}

export function deleteScreenplayProjectAsync(id: string): Promise<WriteResult> {
  return screenplayProjectStore.deleteProjectAsync(id);
}

export async function downloadRawScreenplayStoreBlobAsync(
  filename = 'screenplay-sb-projects-raw.json',
): Promise<boolean> {
  const raw = await screenplayProjectStore.getRawStoreBlobAsync();
  if (raw === null || raw === '') return false;
  return triggerJsonDownload(filename, raw);
}

export function serializeScreenplayProjectPack(project: ScreenplayStoryboardProject): string {
  return screenplayProjectStore.serializeProjectPack(project);
}

export function downloadScreenplayProjectPack(project: ScreenplayStoryboardProject): boolean {
  const json = serializeScreenplayProjectPack(project);
  return triggerJsonDownload(projectPackFilename(project.title, `screenplay-${project.id}`), json);
}

export async function importScreenplayProjectPack(
  rawJson: string | unknown,
  options?: ImportProjectOptions,
): Promise<StoreImportResult<ScreenplayStoryboardProject>> {
  if (!screenplayProjectStore.isHydrated()) {
    await screenplayProjectStore.hydrate();
  }

  const parsed = parseProjectPack<ScreenplayStoryboardProject>(rawJson, {
    domain: 'screenplay',
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
    validate: validateImportedScreenplayProject,
    softSanitizeNewer: raw => softSanitizeSingleBoardProject<ScreenplayStoryboardProject>(raw),
  });

  if (!parsed.ok) {
    return {
      ok: false,
      warning: parsed.warning,
      errors: parsed.errors,
    };
  }

  const normalized: ScreenplayStoryboardProject = {
    ...parsed.project,
    progress:
      isRecord(parsed.project.progress) && isRecord(parsed.project.progress.frames)
        ? parsed.project.progress
        : { frames: {} },
  };

  const strategy = options?.strategy ?? 'rename-on-conflict';
  const generateId = options?.generateId ?? (() => crypto.randomUUID());

  let projectToSave = normalized;
  let renamed = false;

  if (screenplayProjectStore.getProject(normalized.id) && strategy === 'rename-on-conflict') {
    let nextId = generateId();
    while (screenplayProjectStore.getProject(nextId)) {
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

  const writeResult = await screenplayProjectStore.saveProjectAsync(projectToSave);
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

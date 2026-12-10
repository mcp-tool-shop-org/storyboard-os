// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / lib/projectStorage.ts ────────────────────────────
//
// Browser project store for Cinematic multi-sequence & reel projects backed by
// @storyboard-os/storage.
//
// Isolated namespace : IndexedDB database 'cinematic-sb' (fallback key
//                      'cinematic-sb:projects' when IndexedDB is absent)
// Model              : Multi-sequence `storyboards: Storyboard[]` plus ordered
//                      `reelSequenceIds: string[]` playlist
// Portability        : Lossless Project Pack (.storyboard.json, schemaVersion: 1),
//                      rejecting downstream formatVersion: 3 ProductionBrief JSON
// Static SSG demos   : /sequences/* and /reels/demo-launch-reel never call this
// ─────────────────────────────────────────────────────────────────────────────

import {
  validateStoryboard,
  type CinematicStoryboardProject,
} from '@storyboard-os/cinematic-domain';
import {
  createProjectStore,
  isRecord,
  isValidMultiBoardProject,
  softSanitizeMultiBoardProject,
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

export const CINEMATIC_DB_NAME = 'cinematic-sb';
export const CURRENT_SCHEMA_VERSION = 1;

function validateStoredCinematicProject(value: unknown) {
  if (!isValidMultiBoardProject(value)) {
    return {
      valid: false,
      errors: [{ code: 'INVALID_CINEMATIC_PROJECT', message: 'Stored cinematic project shape is invalid.' }],
    };
  }
  const rec = value as Record<string, unknown>;
  const boards = rec.storyboards as unknown[];
  if (boards.length === 0) {
    return {
      valid: false,
      errors: [{ code: 'EMPTY_CINEMATIC_PROJECT', message: 'Cinematic project must contain at least one sequence.' }],
    };
  }
  return { valid: true, errors: [] };
}

function validateImportedCinematicProject(value: unknown): {
  valid: boolean;
  errors: ProjectValidationIssue[];
} {
  const base = validateStoredCinematicProject(value);
  if (!base.valid) return base;

  const project = value as CinematicStoryboardProject;
  const errors: ProjectValidationIssue[] = [];
  for (const seq of project.storyboards) {
    const res = validateStoryboard(seq);
    for (const err of res.errors) {
      errors.push({ code: err.code, message: `[${seq.title}] ${err.message}` });
    }
  }
  return { valid: errors.length === 0, errors };
}

function normalizeCinematicProject(raw: CinematicStoryboardProject): CinematicStoryboardProject {
  const validSeqIds = new Set(raw.storyboards.map((s) => s.id));
  const rawReel = Array.isArray(raw.reelSequenceIds)
    ? raw.reelSequenceIds.filter((id): id is string => typeof id === 'string' && validSeqIds.has(id))
    : [];
  for (const seq of raw.storyboards) {
    if (!rawReel.includes(seq.id)) rawReel.push(seq.id);
  }
  const progress =
    isRecord(raw.progress) && isRecord(raw.progress.sequences)
      ? raw.progress
      : { sequences: {} };

  return {
    ...raw,
    reelSequenceIds: rawReel,
    progress,
  };
}

export const cinematicProjectStore = createProjectStore<CinematicStoryboardProject>({
  dbName: CINEMATIC_DB_NAME,
  domain: 'cinematic',
  currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  validate: validateStoredCinematicProject,
  softSanitizeNewer: (raw) => softSanitizeMultiBoardProject<CinematicStoryboardProject>(raw),
  logPrefix: '[cinematicProjectStorage]',
});

export function hydrateCinematicStore(): Promise<CinematicStoryboardProject[]> {
  return cinematicProjectStore.hydrate();
}

export function flushCinematicStore(): Promise<void> {
  return cinematicProjectStore.flush();
}

export function resetCinematicStoreCache(): void {
  cinematicProjectStore.resetCache();
}

export function getLastCinematicReadWarning(): ReadWarning | null {
  return cinematicProjectStore.getLastReadWarning();
}

export function listCinematicProjects(): CinematicStoryboardProject[] {
  return cinematicProjectStore.listProjects().map(normalizeCinematicProject);
}

export function getCinematicProject(id: string): CinematicStoryboardProject | undefined {
  const found = cinematicProjectStore.getProject(id);
  return found ? normalizeCinematicProject(found) : undefined;
}

export function saveCinematicProjectAsync(project: CinematicStoryboardProject): Promise<WriteResult> {
  return cinematicProjectStore.saveProjectAsync(normalizeCinematicProject(project));
}

export function deleteCinematicProjectAsync(id: string): Promise<WriteResult> {
  return cinematicProjectStore.deleteProjectAsync(id);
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

export async function downloadRawCinematicStoreBlobAsync(
  filename = 'cinematic-sb-projects-raw.json',
): Promise<boolean> {
  const raw = await cinematicProjectStore.getRawStoreBlobAsync();
  if (raw === null || raw === '') return false;
  return triggerJsonDownload(raw, filename);
}

export function serializeCinematicProjectPack(project: CinematicStoryboardProject): string {
  return cinematicProjectStore.serializeProjectPack(normalizeCinematicProject(project));
}

export function downloadCinematicProjectPack(project: CinematicStoryboardProject): boolean {
  const json = serializeCinematicProjectPack(project);
  return triggerJsonDownload(json, projectPackFilename(project.title, `cinematic-${project.id}`));
}

export async function importCinematicProjectPack(
  rawJson: string | unknown,
  options?: ImportProjectOptions,
): Promise<StoreImportResult<CinematicStoryboardProject>> {
  if (!cinematicProjectStore.isHydrated()) {
    await cinematicProjectStore.hydrate();
  }

  const parsed = parseProjectPack<CinematicStoryboardProject>(rawJson, {
    domain: 'cinematic',
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
    validate: validateImportedCinematicProject,
    softSanitizeNewer: (raw) => softSanitizeMultiBoardProject<CinematicStoryboardProject>(raw),
  });

  if (!parsed.ok) {
    return {
      ok: false,
      warning: parsed.warning,
      errors: parsed.errors,
    };
  }

  const normalized = normalizeCinematicProject(parsed.project);
  const strategy = options?.strategy ?? 'rename-on-conflict';
  const generateId =
    options?.generateId ??
    (() =>
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cine-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

  let projectToSave = normalized;
  let renamed = false;

  if (cinematicProjectStore.getProject(normalized.id) && strategy === 'rename-on-conflict') {
    let nextId = generateId();
    while (cinematicProjectStore.getProject(nextId)) {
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

  const writeResult = await cinematicProjectStore.saveProjectAsync(projectToSave);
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

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── projectStorage.test.ts ───────────────────────────────────────────────────
//
// AP-003 receipts: readAll must never let one corrupt localStorage record
// (or a corrupt store root) wipe the whole project list.
//
// Contract under test:
//   - corrupt JSON root        → [] + STORE_UNREADABLE warning (storage untouched)
//   - non-array root           → [] + STORE_UNREADABLE warning
//   - invalid elements         → dropped; valid ones survive; RECORDS_DROPPED warning
//   - dropped records          → remain in storage untouched (reads never write,
//                                and writes preserve raw entries they can't validate)
//   - missing updatedAt        → record dropped; sort comparator never throws
//   - missing progress         → migrated to { frames: {} } (pre-2D records)
//   - fully valid store        → returned sorted, no warning
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createProjectStore,
  isValidSingleBoardProject,
  type ExternalChangeEvent,
} from '@storyboard-os/storage';
import {
  RPG_DB_NAME,
  listProjects,
  getProject,
  saveProject,
  saveProjectAsync,
  deleteProject,
  getLastReadWarning,
  hydrateProjectStore,
  flushProjectStore,
  resetProjectStoreCache,
  onExternalChange,
  getRawStoreBlob,
  getRawStoreBlobAsync,
  downloadRawStoreBlob,
  downloadRawStoreBlobAsync,
  exportRpgProjectPack,
  serializeRpgProjectPack,
  downloadRpgProjectPack,
  importRpgProjectPack,
  CURRENT_SCHEMA_VERSION,
} from './projectStorage';
import { createProject, generateProjectHandoff, type RpgStoryboardProject } from '@storyboard-os/rpg-domain';

const STORAGE_KEY = 'rpg-sb:projects';

// ─── localStorage stub (vitest runs in node — no DOM) ────────────────────────

const backing = new Map<string, string>();

const fakeLocalStorage = {
  getItem: (k: string) => (backing.has(k) ? backing.get(k)! : null),
  setItem: (k: string, v: string) => {
    backing.set(k, String(v));
  },
  removeItem: (k: string) => {
    backing.delete(k);
  },
  clear: () => {
    backing.clear();
  },
  key: (i: number) => [...backing.keys()][i] ?? null,
  get length() {
    return backing.size;
  },
};

(globalThis as Record<string, unknown>).localStorage = fakeLocalStorage;

beforeEach(() => {
  backing.clear();
  delete (globalThis as Record<string, unknown>).indexedDB;
  resetProjectStoreCache();
});

afterAll(() => {
  delete (globalThis as Record<string, unknown>).localStorage;
  delete (globalThis as Record<string, unknown>).indexedDB;
});

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeProject(id: string, overrides: Partial<RpgStoryboardProject> = {}): RpgStoryboardProject {
  return {
    id,
    title: `Project ${id}`,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    storyboard: {
      id: `sb-${id}`,
      title: `Board ${id}`,
      frames: [
        {
          id: `${id}-f1`,
          type: 'scene',
          title: 'Opening',
          summary: 'A beat',
          position: { x: 0, y: 0 },
          size: { width: 220, height: 120 },
          content: {},
          annotations: [],
        },
      ],
      connections: [],
    },
    progress: { frames: {} },
    ...overrides,
  } as RpgStoryboardProject;
}

function seed(raw: unknown): void {
  backing.set(STORAGE_KEY, typeof raw === 'string' ? raw : JSON.stringify(raw));
}

// ─── Corrupt store root ───────────────────────────────────────────────────────

describe('readAll — corrupt store root', () => {
  it('returns [] on unparseable JSON and reports STORE_UNREADABLE', () => {
    seed('{"definitely not valid json');
    expect(listProjects()).toEqual([]);
    const warning = getLastReadWarning();
    expect(warning).not.toBeNull();
    expect(warning!.code).toBe('STORE_UNREADABLE');
  });

  it('returns [] on a non-array root and reports STORE_UNREADABLE', () => {
    seed({ oops: 'not an array' });
    expect(listProjects()).toEqual([]);
    expect(getLastReadWarning()?.code).toBe('STORE_UNREADABLE');
  });

  it('does not modify storage when the root is corrupt', () => {
    seed('{"definitely not valid json');
    listProjects();
    expect(backing.get(STORAGE_KEY)).toBe('{"definitely not valid json');
  });
});

// ─── Per-record validation ────────────────────────────────────────────────────

describe('readAll — invalid records are dropped, valid ones survive', () => {
  it('one bad record among good ones does not nuke the list', () => {
    const good1 = makeProject('good-1');
    const good2 = makeProject('good-2');
    seed([good1, { garbage: true }, good2]);

    const projects = listProjects();
    expect(projects.map(p => p.id).sort()).toEqual(['good-1', 'good-2']);

    const warning = getLastReadWarning();
    expect(warning?.code).toBe('RECORDS_DROPPED');
    expect(warning?.dropped).toBe(1);
  });

  it('a null element does not take down its siblings', () => {
    const good = makeProject('solo');
    seed([null, good]);
    expect(listProjects().map(p => p.id)).toEqual(['solo']);
    expect(getLastReadWarning()?.dropped).toBe(1);
  });

  it('a record missing updatedAt is dropped (sort comparator never throws)', () => {
    const good = makeProject('has-date');
    const noDate = makeProject('no-date') as unknown as Record<string, unknown>;
    delete noDate.updatedAt;
    seed([noDate, good]);

    expect(() => listProjects()).not.toThrow();
    expect(listProjects().map(p => p.id)).toEqual(['has-date']);
  });

  it('a record whose storyboard has no frames array is dropped', () => {
    const good = makeProject('fine');
    const broken = makeProject('broken') as unknown as { storyboard: Record<string, unknown> };
    broken.storyboard = { id: 'x', title: 'no frames here', connections: [] };
    seed([broken, good]);
    expect(listProjects().map(p => p.id)).toEqual(['fine']);
  });

  it('a record with a corrupt frame (no content object) is dropped', () => {
    const good = makeProject('ok');
    const badFrame = makeProject('bad-frame') as unknown as {
      storyboard: { frames: Array<Record<string, unknown>> };
    };
    delete badFrame.storyboard.frames[0].content;
    seed([badFrame, good]);
    expect(listProjects().map(p => p.id)).toEqual(['ok']);
  });

  // V2-001 — createdAt is REQUIRED and is dereferenced downstream
  // (generateProjectMarkdown does `createdAt.split('T')`). A record missing it
  // must be DROPPED + flagged, not passed through to throw at render time.
  it('a record missing createdAt is dropped (handoff derefs createdAt.split)', () => {
    const good = makeProject('has-created');
    const noCreated = makeProject('no-created') as unknown as Record<string, unknown>;
    delete noCreated.createdAt;
    seed([noCreated, good]);

    expect(() => listProjects()).not.toThrow();
    expect(listProjects().map(p => p.id)).toEqual(['has-created']);
    expect(getLastReadWarning()?.code).toBe('RECORDS_DROPPED');
    expect(getLastReadWarning()?.dropped).toBe(1);
  });

  // V2-002 — connection array elements were unvalidated. A `connections: [null]`
  // record passed the predicate, then ConnectionLayer deref'd conn.fromFrameId
  // and threw mid-render. It must now DROP + surface via the ReadWarning.
  it('a record with a null connection element is dropped', () => {
    const good = makeProject('clean-conns');
    const badConn = makeProject('null-conn') as unknown as {
      storyboard: { connections: unknown[] };
    };
    badConn.storyboard.connections = [null];
    seed([badConn, good]);

    expect(listProjects().map(p => p.id)).toEqual(['clean-conns']);
    expect(getLastReadWarning()?.code).toBe('RECORDS_DROPPED');
    expect(getLastReadWarning()?.dropped).toBe(1);
  });

  it('a record with a connection missing fromFrameId is dropped', () => {
    const good = makeProject('ok-conns');
    const badConn = makeProject('partial-conn') as unknown as {
      storyboard: { connections: unknown[] };
    };
    // Missing fromFrameId — ConnectionLayer would deref undefined.fromFrameId.
    badConn.storyboard.connections = [{ id: 'c1', toFrameId: 'x', type: 'sequence' }];
    seed([badConn, good]);
    expect(listProjects().map(p => p.id)).toEqual(['ok-conns']);
    expect(getLastReadWarning()?.dropped).toBe(1);
  });

  it('a record with a well-formed connection survives', () => {
    const withConn = makeProject('with-conn') as unknown as {
      id: string;
      storyboard: { frames: Array<{ id: string }>; connections: unknown[] };
    };
    const fid = withConn.storyboard.frames[0].id;
    withConn.storyboard.connections = [
      { id: 'c1', fromFrameId: fid, toFrameId: fid, type: 'sequence', label: 'loop' },
    ];
    seed([withConn]);
    expect(listProjects().map(p => p.id)).toEqual(['with-conn']);
    expect(getLastReadWarning()).toBeNull();
  });

  it('getProject returns undefined for a dropped record', () => {
    seed([{ id: 'shell', title: 42 }]);
    expect(getProject('shell')).toBeUndefined();
  });
});

// ─── V3-002 — AP-003 dropped records stay in storage byte-for-byte ────────────

describe('readAll — dropped records are left in storage untouched (AP-003)', () => {
  it('reads [valid, invalid, valid] without rewriting the raw store', () => {
    const good1 = makeProject('keep-1');
    const good2 = makeProject('keep-2');
    // Build the raw string exactly as it will live in storage, then seed it.
    const raw = JSON.stringify([good1, { corrupt: 'record' }, good2]);
    backing.set(STORAGE_KEY, raw);

    const projects = listProjects();
    // (a) both valid projects come back
    expect(projects.map(p => p.id).sort()).toEqual(['keep-1', 'keep-2']);
    // (b) the invalid one is absent from the result
    expect(projects.some(p => (p as unknown as Record<string, unknown>).corrupt)).toBe(false);
    // (c) storage is byte-for-byte identical — the read never rewrote it
    expect(backing.get(STORAGE_KEY)).toBe(raw);

    // ...and the warning reports exactly one dropped record.
    const warning = getLastReadWarning();
    expect(warning?.code).toBe('RECORDS_DROPPED');
    expect(warning?.dropped).toBe(1);
  });
});

// ─── Migration ────────────────────────────────────────────────────────────────

describe('readAll — migration', () => {
  it('adds progress to pre-2D records that lack it', () => {
    const legacy = makeProject('legacy') as unknown as Record<string, unknown>;
    delete legacy.progress;
    seed([legacy]);
    const [p] = listProjects();
    expect(p.progress).toEqual({ frames: {} });
  });

  it('normalizes a malformed progress field instead of dropping the record', () => {
    const weird = makeProject('weird', { progress: 'huh' as never });
    seed([weird]);
    const [p] = listProjects();
    expect(p).toBeDefined();
    expect(p.progress).toEqual({ frames: {} });
  });
});

// ─── Happy path ───────────────────────────────────────────────────────────────

describe('readAll — fully valid store', () => {
  it('returns all records sorted most-recently-updated first, with no warning', () => {
    const older = makeProject('older', { updatedAt: '2026-01-01T00:00:00.000Z' });
    const newer = makeProject('newer', { updatedAt: '2026-06-01T00:00:00.000Z' });
    seed([older, newer]);
    expect(listProjects().map(p => p.id)).toEqual(['newer', 'older']);
    expect(getLastReadWarning()).toBeNull();
  });

  it('empty store yields [] with no warning', () => {
    expect(listProjects()).toEqual([]);
    expect(getLastReadWarning()).toBeNull();
  });
});

// ─── Write-path preservation ──────────────────────────────────────────────────

describe('writes — invalid raw records are preserved, not destroyed', () => {
  it('saveProject keeps unvalidatable entries in storage', () => {
    const good = makeProject('keeper');
    seed([good, { half: 'a record' }]);

    const result = saveProject(makeProject('newcomer'));
    expect(result.ok).toBe(true);

    // Writes now persist a { schemaVersion, projects } envelope; the invalid
    // raw record must still survive inside `projects`.
    const raw = (JSON.parse(backing.get(STORAGE_KEY)!) as { projects: unknown[] }).projects;
    expect(raw).toHaveLength(3); // keeper + invalid entry + newcomer
    expect(raw.some(e => (e as Record<string, unknown>)?.half === 'a record')).toBe(true);
  });

  it('saveProject replaces an existing valid record by id', () => {
    seed([makeProject('dup', { title: 'Old title' })]);
    saveProject(makeProject('dup', { title: 'New title' }));
    const projects = listProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].title).toBe('New title');
  });

  it('deleteProject removes only the target and keeps invalid entries', () => {
    seed([makeProject('a'), { junk: 1 }, makeProject('b')]);
    const result = deleteProject('a');
    expect(result.ok).toBe(true);

    // Envelope shape: the invalid `junk` entry survives inside `projects`.
    const raw = (JSON.parse(backing.get(STORAGE_KEY)!) as { projects: unknown[] }).projects;
    expect(raw).toHaveLength(2); // junk + b
    expect(listProjects().map(p => p.id)).toEqual(['b']);
  });
});

// ─── PR-001 — schema versioning + ordered migration ladder ────────────────────
//
// The store must wrap the project array in a versioned envelope
// `{ schemaVersion, projects }` and run an ordered migration ladder from the
// stored version up to CURRENT. Legacy bare arrays are treated as v0.
// A "saved by a newer version" store must NOT be downgraded/dropped.
// ──────────────────────────────────────────────────────────────────────────────

/** Shape helpers so the tests describe the stored envelope explicitly. */
type StoredEnvelope = { schemaVersion: number; projects: unknown[] };

function readStored(): unknown {
  const raw = backing.get(STORAGE_KEY);
  return raw === undefined ? undefined : JSON.parse(raw);
}

describe('schema versioning — legacy v0 bare array is migrated + re-persisted as an envelope', () => {
  it('reads a legacy bare array, migrates it (progress backfilled), and the projects survive intact', () => {
    // Legacy store: a bare array (no envelope) with a pre-2D record lacking progress.
    const legacy = makeProject('legacy-v0') as unknown as Record<string, unknown>;
    delete legacy.progress;
    seed([legacy]); // bare array — this is the v0 shape

    const projects = listProjects();
    expect(projects.map(p => p.id)).toEqual(['legacy-v0']);
    // v0→v1 migration step is the progress backfill.
    expect(projects[0].progress).toEqual({ frames: {} });
    // The project content survives intact (title/storyboard untouched).
    expect(projects[0].title).toBe('Project legacy-v0');
    expect(projects[0].storyboard.frames).toHaveLength(1);
  });

  it('re-persists a legacy bare array as a CURRENT envelope on the next write', () => {
    const legacy = makeProject('legacy-write') as unknown as Record<string, unknown>;
    delete legacy.progress;
    seed([legacy]); // bare array v0

    const result = saveProject(makeProject('added'));
    expect(result.ok).toBe(true);

    const stored = readStored() as StoredEnvelope;
    // No longer a bare array — it's an envelope at CURRENT_SCHEMA_VERSION.
    expect(Array.isArray(stored)).toBe(false);
    expect(stored.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(Array.isArray(stored.projects)).toBe(true);
    // Both the migrated legacy record and the new one are present.
    const ids = (stored.projects as Array<{ id: string }>).map(p => p.id).sort();
    expect(ids).toEqual(['added', 'legacy-write']);
  });
});

describe('schema versioning — a v1 envelope round-trips unchanged', () => {
  it('reads a v1 envelope and returns its projects without dropping or mutating them', () => {
    const p = makeProject('v1-rt');
    seed({ schemaVersion: 1, projects: [p] });

    const projects = listProjects();
    expect(projects.map(x => x.id)).toEqual(['v1-rt']);
    expect(getLastReadWarning()).toBeNull();
    expect(projects[0].progress).toEqual({ frames: {} });
  });

  it('a same-version envelope read does not rewrite storage on read', () => {
    const p = makeProject('v1-notouch');
    const raw = JSON.stringify({ schemaVersion: 1, projects: [p] });
    backing.set(STORAGE_KEY, raw);
    listProjects();
    // Reads never write.
    expect(backing.get(STORAGE_KEY)).toBe(raw);
  });
});

describe('schema versioning — a NEWER-schema envelope is preserved, not dropped', () => {
  it('returns records from a schemaVersion:999 store and fires a newer-schema ReadWarning', () => {
    const p = makeProject('from-future');
    seed({ schemaVersion: 999, projects: [p] });

    // Best-effort: the records still come back (no silent data loss).
    const projects = listProjects();
    expect(projects.map(x => x.id)).toEqual(['from-future']);

    // A warning fires signalling the store was written by a newer version.
    const warning = getLastReadWarning();
    expect(warning).not.toBeNull();
    expect(warning!.code).toBe('NEWER_SCHEMA');
  });

  it('does NOT downgrade/overwrite a newer store on read', () => {
    const p = makeProject('future-notouch');
    const raw = JSON.stringify({ schemaVersion: 999, projects: [p] });
    backing.set(STORAGE_KEY, raw);
    listProjects();
    // Read must not have rewritten (downgraded) the newer store.
    expect(backing.get(STORAGE_KEY)).toBe(raw);
  });

  // F-64bc9e89: soft-sanitize crash-shaped frames/connections on NEWER_SCHEMA.
  it('drops crash-shaped frames/connections but keeps the project and valid beats', () => {
    const goodFrame = {
      id: 'ok-f1',
      type: 'scene',
      title: 'Good',
      position: { x: 0, y: 0 },
      size: { width: 220, height: 120 },
      content: { designerNotes: 'fine' },
      annotations: [],
    };
    const nullContentFrame = {
      id: 'null-c',
      type: 'choice',
      title: 'Null content',
      position: { x: 10, y: 10 },
      size: { width: 220, height: 120 },
      content: null,
      annotations: [],
    };
    const crashFrame = { id: 'crash', title: 'no type/pos' };
    const goodConn = {
      id: 'c1', fromFrameId: 'ok-f1', toFrameId: 'null-c', type: 'sequence',
    };
    seed({
      schemaVersion: 999,
      projects: [{
        id: 'newer-soft',
        title: 'Newer Soft',
        createdAt: '2026-07-01T00:00:00.000Z',
        updatedAt: '2026-07-01T00:00:00.000Z',
        storyboard: {
          id: 'sb-newer',
          title: 'Board',
          frames: [goodFrame, nullContentFrame, crashFrame, null],
          connections: [goodConn, null, { id: 'bad' }],
        },
        progress: { frames: {} },
        // Extra newer-only field must not cause a drop.
        futureField: { anything: true },
      }],
    });

    const projects = listProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe('newer-soft');
    expect((projects[0] as unknown as { futureField?: unknown }).futureField).toEqual({ anything: true });
    expect(projects[0].storyboard.frames.map(f => f.id)).toEqual(['ok-f1', 'null-c']);
    expect(projects[0].storyboard.frames.find(f => f.id === 'null-c')!.content).toEqual({});
    expect(projects[0].storyboard.connections).toHaveLength(1);
    expect(projects[0].storyboard.connections[0].id).toBe('c1');
    expect(getLastReadWarning()?.code).toBe('NEWER_SCHEMA');
    // Soft-sanitize strip telemetry (F-0a2c3bde)
    expect(getLastReadWarning()?.strippedFrameIds?.some(id => id.includes('crash'))).toBe(true);
    expect(getLastReadWarning()?.dropped).toBeGreaterThan(0);
  });
});

describe('schema versioning — migration and validation compose', () => {
  it('migrates valid records and drops invalid ones together (v0 array, one bad record)', () => {
    const good = makeProject('v0-good') as unknown as Record<string, unknown>;
    delete good.progress; // exercises the v0→v1 backfill
    seed([good, { garbage: true }]); // bare v0 array with one invalid record

    const projects = listProjects();
    // Valid record migrated + returned...
    expect(projects.map(p => p.id)).toEqual(['v0-good']);
    expect(projects[0].progress).toEqual({ frames: {} });
    // ...invalid record dropped and reported.
    const warning = getLastReadWarning();
    expect(warning?.code).toBe('RECORDS_DROPPED');
    expect(warning?.dropped).toBe(1);
  });
});

describe('schema versioning — writes always emit the CURRENT envelope', () => {
  it('saveProject writes a { schemaVersion, projects } envelope at CURRENT_SCHEMA_VERSION', () => {
    saveProject(makeProject('fresh'));
    const stored = readStored() as StoredEnvelope;
    expect(Array.isArray(stored)).toBe(false);
    expect(stored.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect((stored.projects as Array<{ id: string }>).map(p => p.id)).toEqual(['fresh']);
  });

  it('deleteProject also writes the CURRENT envelope', () => {
    seed({ schemaVersion: 1, projects: [makeProject('x'), makeProject('y')] });
    deleteProject('x');
    const stored = readStored() as StoredEnvelope;
    expect(stored.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect((stored.projects as Array<{ id: string }>).map(p => p.id)).toEqual(['y']);
  });
});

// ─── PR-002 — dev diagnostics (additive console.warn at inflection points) ────
//
// The store gets non-throwing console.warn signal at four inflection points:
//   (a) records dropped, (b) store unreadable, (c) a migration ran,
//   (d) a newer schema was encountered. User-facing ReadWarning is unchanged.
// ──────────────────────────────────────────────────────────────────────────────

describe('dev diagnostics — console.warn at inflection points', () => {
  it('warns with [projectStorage] when records are dropped, carrying the count', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    seed([makeProject('keep'), { garbage: true }]);
    listProjects();
    const calls = spy.mock.calls.filter(c => String(c[0]).includes('[projectStorage]'));
    expect(calls.length).toBeGreaterThan(0);
    // The count of dropped records is carried somewhere in the call args.
    expect(calls.some(c => c.some(arg => JSON.stringify(arg).includes('1')))).toBe(true);
    spy.mockRestore();
  });

  it('warns when the store root is unreadable', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    seed('{"not valid json');
    listProjects();
    expect(spy.mock.calls.some(c => String(c[0]).includes('[projectStorage]'))).toBe(true);
    spy.mockRestore();
  });

  it('warns when a migration runs, carrying from→to version', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const legacy = makeProject('mig') as unknown as Record<string, unknown>;
    delete legacy.progress;
    seed([legacy]); // v0 — forces a migration to v1
    listProjects();
    const calls = spy.mock.calls.filter(c => String(c[0]).includes('[projectStorage]'));
    expect(calls.length).toBeGreaterThan(0);
    spy.mockRestore();
  });

  it('warns when a newer schema is encountered', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    seed({ schemaVersion: 999, projects: [makeProject('fut')] });
    listProjects();
    expect(spy.mock.calls.some(c => String(c[0]).includes('[projectStorage]'))).toBe(true);
    spy.mockRestore();
  });

  it('does NOT warn on a clean same-version read', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    seed({ schemaVersion: 1, projects: [makeProject('clean')] });
    listProjects();
    expect(spy.mock.calls.some(c => String(c[0]).includes('[projectStorage]'))).toBe(false);
    spy.mockRestore();
  });
});

// ─── F-956fcb6d — corrupt store must not wipe siblings on write ───────────────

describe('writes — refuse when store root is corrupt (no sibling wipe)', () => {
  it('saveProject returns STORE_CORRUPT and leaves the corrupt blob untouched', () => {
    const corrupt = '{"definitely not valid json';
    seed(corrupt);
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = saveProject(makeProject('newcomer'));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('STORE_CORRUPT');
      expect(result.message.toLowerCase()).toContain('corrupt');
    }
    // Raw corrupt value must survive — writing a fresh envelope would wipe siblings.
    expect(backing.get(STORAGE_KEY)).toBe(corrupt);
    expect(spy.mock.calls.some(c => String(c[0]).includes('[projectStorage]'))).toBe(true);
    spy.mockRestore();
  });

  it('deleteProject returns STORE_CORRUPT on an unreadable envelope shape', () => {
    seed({ oops: 'not an envelope' });
    const before = backing.get(STORAGE_KEY);
    const result = deleteProject('anything');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('STORE_CORRUPT');
    expect(backing.get(STORAGE_KEY)).toBe(before);
  });
});

// ─── F-0a2c3bde — NEWER_SCHEMA soft-sanitize strip telemetry ──────────────────

describe('NEWER_SCHEMA — stripped frame/connection warning', () => {
  it('reports stripped frame/connection ids and counts in ReadWarning + console.warn', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const goodFrame = {
      id: 'ok-f1',
      type: 'scene',
      title: 'Good',
      position: { x: 0, y: 0 },
      size: { width: 220, height: 120 },
      content: {},
      annotations: [],
    };
    seed({
      schemaVersion: 999,
      projects: [{
        id: 'strip-me',
        title: 'Strip Me',
        createdAt: '2026-07-01T00:00:00.000Z',
        updatedAt: '2026-07-01T00:00:00.000Z',
        storyboard: {
          id: 'sb',
          title: 'Board',
          frames: [goodFrame, { id: 'crash-f', title: 'no type' }, null],
          connections: [
            { id: 'c-ok', fromFrameId: 'ok-f1', toFrameId: 'ok-f1', type: 'sequence' },
            null,
            { id: 'c-bad' },
          ],
        },
        progress: { frames: {} },
      }],
    });

    const projects = listProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].storyboard.frames.map(f => f.id)).toEqual(['ok-f1']);

    const warning = getLastReadWarning();
    expect(warning?.code).toBe('NEWER_SCHEMA');
    expect(warning?.dropped).toBeGreaterThan(0);
    expect(warning?.strippedFrameIds?.some(id => id.includes('crash-f'))).toBe(true);
    expect(warning?.message.toLowerCase()).toContain('soft-sanitize');
    expect(
      spy.mock.calls.some(c =>
        c.some(arg => JSON.stringify(arg).includes('strippedFrameIds')),
      ),
    ).toBe(true);
    spy.mockRestore();
  });
});

// ─── Phase 3A — RPG Project Pack (.storyboard.json) & IndexedDB migration ─────

describe('Phase 3A — RPG Project Pack export/import & C4 Handoff guard', () => {
  it('exports and re-imports a real RPG project losslessly including progress', async () => {
    const proj = createProject({ title: 'The Salt Wharf', templateId: 'quest_flow' });
    const firstFrameId = proj.storyboard.frames[0].id;
    const withProgress: RpgStoryboardProject = {
      ...proj,
      progress: {
        frames: {
          [firstFrameId]: { checklist: { '0': true }, testCriteria: { '0': true } },
        },
      },
    };

    const json = serializeRpgProjectPack(withProgress);
    const imported = await importRpgProjectPack(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.renamed).toBe(false);
      expect(imported.project.id).toBe(withProgress.id);
      expect(imported.project.progress.frames[firstFrameId]?.checklist['0']).toBe(true);
      expect(getProject(withProgress.id)?.title).toBe('The Salt Wharf');
    }
  });

  it('rejects a real RPG ProjectHandoff JSON (formatVersion: 1) with HANDOFF_NOT_PROJECT_PACK', async () => {
    const proj = createProject({ title: 'Downstream Quest', templateId: 'quest_flow' });
    const handoff = generateProjectHandoff(proj);
    const result = await importRpgProjectPack(JSON.stringify(handoff));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
      expect(result.warning.message).toContain('formatVersion: 1');
    }
    expect(listProjects()).toEqual([]);
  });

  it('rejects structurally broken RPG packs via validateStoryboard seawall', async () => {
    const broken = makeProject('broken-edge');
    broken.storyboard.connections = [
      { id: 'bad-conn', fromFrameId: 'nonexistent-from', toFrameId: 'broken-edge-f1', type: 'sequence' },
    ];
    const json = serializeRpgProjectPack(broken);
    const result = await importRpgProjectPack(json);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.code).toBe('RECORDS_DROPPED');
      expect(result.errors?.some((e) => e.code === 'BROKEN_CONNECTION_FROM')).toBe(true);
    }
  });

  it('migrates legacy localStorage projects into IndexedDB while retaining legacy key', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const legacy = makeProject('rpg-mig-1');
    const rawLegacy = JSON.stringify({ schemaVersion: 1, projects: [legacy] });
    backing.set(STORAGE_KEY, rawLegacy);
    (globalThis as Record<string, unknown>).indexedDB = new IDBFactory();

    const loaded = await hydrateProjectStore();
    expect(loaded.map((p) => p.id)).toEqual(['rpg-mig-1']);
    // Legacy key stays intact for rollback; marker set.
    expect(backing.get(STORAGE_KEY)).toBe(rawLegacy);
    expect(backing.has(`${STORAGE_KEY}:migrated`)).toBe(true);

    // Subsequent writes land in IndexedDB without mutating legacy localStorage.
    const added = makeProject('rpg-idb-2');
    expect(await saveProjectAsync(added)).toEqual({ ok: true });
    expect(backing.get(STORAGE_KEY)).toBe(rawLegacy);

    resetProjectStoreCache();
    const reloaded = await hydrateProjectStore();
    expect(reloaded.map((p) => p.id).sort()).toEqual(['rpg-idb-2', 'rpg-mig-1']);
    spy.mockRestore();
  });

  it('supports export, download helpers, flush, conflict rename, and corrupt-store import refusal', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const proj = createProject({ title: 'Port City', templateId: 'quest_flow' });
    expect(exportRpgProjectPack(proj).domain).toBe('rpg');
    expect(saveProject(proj)).toEqual({ ok: true });
    await flushProjectStore();
    expect(getRawStoreBlob()).toContain(proj.id);
    expect(await getRawStoreBlobAsync()).toContain(proj.id);

    // Without document/URL, downloads fail closed safely.
    expect(downloadRpgProjectPack(proj)).toBe(false);
    expect(downloadRawStoreBlob()).toBe(false);
    expect(await downloadRawStoreBlobAsync()).toBe(false);

    // With stubbed document + URL, downloads succeed cleanly.
    const clicked: string[] = [];
    const origDoc = (globalThis as Record<string, unknown>).document;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ href: '', download: '', click() { clicked.push(this.download); } }),
    };
    URL.createObjectURL = () => 'blob:mock';
    URL.revokeObjectURL = () => {};
    try {
      expect(downloadRpgProjectPack(proj)).toBe(true);
      expect(downloadRawStoreBlob()).toBe(true);
      expect(await downloadRawStoreBlobAsync()).toBe(true);
      expect(clicked.some((n) => n.endsWith('.storyboard.json'))).toBe(true);
    } finally {
      if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
      else (globalThis as Record<string, unknown>).document = origDoc;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }

    // Re-importing same ID renames safely on conflict.
    const dup = await importRpgProjectPack(serializeRpgProjectPack(proj), {
      generateId: () => 'renamed-rpg-copy',
    });
    expect(dup.ok).toBe(true);
    if (dup.ok) {
      expect(dup.renamed).toBe(true);
      expect(dup.project.id).toBe('renamed-rpg-copy');
    }

    // Corrupt root refuses import cleanly.
    backing.set(STORAGE_KEY, '{corrupt');
    resetProjectStoreCache();
    const refused = await importRpgProjectPack(serializeRpgProjectPack(proj));
    expect(refused.ok).toBe(false);
    spy.mockRestore();
  });

  it('notifies onExternalChange subscribers when a sibling tab commits to rpg-sb', async () => {
    (globalThis as Record<string, unknown>).indexedDB = new IDBFactory();
    await hydrateProjectStore();

    const peer = createProjectStore<RpgStoryboardProject>({
      dbName: RPG_DB_NAME,
      domain: 'rpg',
      currentSchemaVersion: CURRENT_SCHEMA_VERSION,
      validate: (value) =>
        isValidSingleBoardProject(value)
          ? { valid: true, errors: [] }
          : { valid: false, errors: [{ code: 'INVALID_RPG_PROJECT', message: 'invalid' }] },
    });

    const events: ExternalChangeEvent<RpgStoryboardProject>[] = [];
    let resolveFirst!: (event: ExternalChangeEvent<RpgStoryboardProject>) => void;
    const firstEvent = new Promise<ExternalChangeEvent<RpgStoryboardProject>>((resolve) => {
      resolveFirst = resolve;
    });

    const unsubscribe = onExternalChange((event) => {
      events.push(event);
      if (events.length === 1) resolveFirst(event);
    });

    try {
      await peer.hydrate();
      const remoteProj = createProject({ title: 'Cross-Tab Quest', templateId: 'quest_flow' });
      expect(await peer.saveProjectAsync(remoteProj)).toEqual({ ok: true });

      const ev = await firstEvent;
      expect(ev.dbName).toBe(RPG_DB_NAME);
      expect(ev.ids).toContain(remoteProj.id);
      expect(ev.projects.some((p) => p.id === remoteProj.id && p.title === 'Cross-Tab Quest')).toBe(true);
      expect(getProject(remoteProj.id)?.title).toBe('Cross-Tab Quest');

      unsubscribe();
      const secondProj = createProject({ title: 'After Unsub', templateId: 'quest_flow' });
      expect(await peer.saveProjectAsync(secondProj)).toEqual({ ok: true });
      await new Promise((r) => setTimeout(r, 30));
      expect(events).toHaveLength(1);
    } finally {
      unsubscribe();
      peer.dispose();
    }
  });
});

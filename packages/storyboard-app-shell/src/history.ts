// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / history.ts ───────────────────────────────────────
//
// Pure 50-step structural-sharing Undo/Redo ring buffer and keyboard focus
// guard. Because Storyboard OS domain mutators are immutable, storing snapshot
// references shares unchanged frame/connection objects automatically.
//
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_UNDO_LIMIT = 50;
export const DEFAULT_COALESCE_WINDOW_MS = 750;

export interface CommitOptions {
  readonly coalesceKey?: string;
  readonly coalesceWindowMs?: number;
}

export interface HistoryEntry<TProject, TScope = undefined> {
  readonly project: TProject;
  readonly scope: TScope;
}

export interface HistoryState<TProject, TScope = undefined> {
  readonly past: readonly HistoryEntry<TProject, TScope>[];
  readonly present: HistoryEntry<TProject, TScope>;
  readonly future: readonly HistoryEntry<TProject, TScope>[];
  readonly limit: number;
  readonly lastCoalesceKey: string | null;
  readonly lastCommitMs: number;
}

export function createHistoryState<TProject, TScope = undefined>(
  initial: TProject,
  initialScope: TScope = undefined as TScope,
  limit = DEFAULT_UNDO_LIMIT,
): HistoryState<TProject, TScope> {
  const safeLimit = Number.isInteger(limit) && limit >= 1 ? limit : DEFAULT_UNDO_LIMIT;
  return {
    past: [],
    present: { project: initial, scope: initialScope },
    future: [],
    limit: safeLimit,
    lastCoalesceKey: null,
    lastCommitMs: 0,
  };
}

/**
 * Push a new immutable project state onto the Undo ring.
 * - Drops oldest `past` entries beyond `state.limit` (default 50).
 * - Clears `future` (redo branch).
 * - When `coalesceKey` matches the prior commit within `coalesceWindowMs`
 *   (default 750ms), replaces `present` in place without growing `past`.
 */
export function pushHistory<TProject, TScope = undefined>(
  state: HistoryState<TProject, TScope>,
  nextProject: TProject,
  options?: CommitOptions,
  nextScope?: TScope,
  nowMs: number = Date.now(),
): HistoryState<TProject, TScope> {
  const resolvedScope = nextScope !== undefined ? nextScope : state.present.scope;
  const nextEntry: HistoryEntry<TProject, TScope> = {
    project: nextProject,
    scope: resolvedScope,
  };

  const key = options?.coalesceKey ?? null;
  const windowMs =
    typeof options?.coalesceWindowMs === 'number' && options.coalesceWindowMs >= 0
      ? options.coalesceWindowMs
      : DEFAULT_COALESCE_WINDOW_MS;

  const canCoalesce =
    key !== null &&
    state.lastCoalesceKey === key &&
    state.past.length > 0 &&
    nowMs - state.lastCommitMs <= windowMs;

  if (canCoalesce) {
    return {
      ...state,
      present: nextEntry,
      future: [],
      lastCoalesceKey: key,
      lastCommitMs: nowMs,
    };
  }

  const nextPast = [...state.past, state.present];
  const trimmedPast =
    nextPast.length > state.limit
      ? nextPast.slice(nextPast.length - state.limit)
      : nextPast;

  return {
    ...state,
    past: trimmedPast,
    present: nextEntry,
    future: [],
    lastCoalesceKey: key,
    lastCommitMs: nowMs,
  };
}

/** Step back one snapshot in `past`, pushing `present` onto `future`. */
export function undoHistory<TProject, TScope = undefined>(
  state: HistoryState<TProject, TScope>,
): { readonly state: HistoryState<TProject, TScope>; readonly changed: boolean } {
  if (state.past.length === 0) {
    return { state, changed: false };
  }
  const previous = state.past[state.past.length - 1];
  const nextPast = state.past.slice(0, -1);
  return {
    changed: true,
    state: {
      ...state,
      past: nextPast,
      present: previous,
      future: [state.present, ...state.future],
      lastCoalesceKey: null,
      lastCommitMs: 0,
    },
  };
}

/** Step forward one snapshot in `future`, pushing `present` back onto `past`. */
export function redoHistory<TProject, TScope = undefined>(
  state: HistoryState<TProject, TScope>,
): { readonly state: HistoryState<TProject, TScope>; readonly changed: boolean } {
  if (state.future.length === 0) {
    return { state, changed: false };
  }
  const [next, ...restFuture] = state.future;
  const nextPast = [...state.past, state.present];
  const trimmedPast =
    nextPast.length > state.limit
      ? nextPast.slice(nextPast.length - state.limit)
      : nextPast;
  return {
    changed: true,
    state: {
      ...state,
      past: trimmedPast,
      present: next,
      future: restFuture,
      lastCoalesceKey: null,
      lastCommitMs: 0,
    },
  };
}

/** Flush history and establish a fresh baseline (e.g. hydration, project switch, pack import). */
export function resetHistory<TProject, TScope = undefined>(
  initial: TProject,
  initialScope: TScope = undefined as TScope,
  limit = DEFAULT_UNDO_LIMIT,
): HistoryState<TProject, TScope> {
  return createHistoryState(initial, initialScope, limit);
}

/**
 * Return `true` when keyboard focus is inside a text-editable form control
 * (`input`, `textarea`, `select`, or `contenteditable`) so global Ctrl+Z/Cmd+Z
 * yields to native browser text undo.
 */
export function isEditableKeyboardTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable === true) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
  }
  if (typeof el.closest === 'function') {
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
      return true;
    }
  }
  return false;
}

export interface HistoryShortcutEventLike {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
  readonly target?: unknown;
}

/**
 * Pure keyboard shortcut matcher for Undo/Redo:
 * - Yields (`null`) when focus or event target is inside an editable form control
 * - `Ctrl+Z` / `Cmd+Z` -> `'undo'`
 * - `Ctrl+Shift+Z` / `Cmd+Shift+Z` / `Ctrl+Y` / `Cmd+Y` -> `'redo'`
 */
export function matchHistoryShortcut(
  event: HistoryShortcutEventLike,
  activeElement?: unknown,
): 'undo' | 'redo' | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  if (isEditableKeyboardTarget(event.target) || isEditableKeyboardTarget(activeElement)) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey) return 'undo';
  if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) return 'redo';
  return null;
}

/**
 * Return `true` when an active modal dialog (`[role="dialog"][aria-modal="true"]`)
 * is currently mounted in the document so global board shortcuts (Undo/Redo,
 * Fit/Zoom/Delete) do not fire behind an open modal overlay.
 */
export function isModalDialogOpen(
  doc: Pick<Document, 'querySelector'> | null | undefined =
    typeof document !== 'undefined' ? document : null,
): boolean {
  if (!doc || typeof doc.querySelector !== 'function') return false;
  return doc.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

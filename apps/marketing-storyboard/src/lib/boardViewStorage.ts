// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / lib/boardViewStorage.ts ──────────────────────────
//
// Per-board zoom/pan persistence in sessionStorage, backed by @storyboard-os/app-shell.
// Keeps the exact `marketing-sb:view:<boardId>` key prefix for reload compatibility.
// ─────────────────────────────────────────────────────────────────────────────

import { createBoardViewStorage, type BoardViewState } from '@storyboard-os/app-shell';

export type { BoardViewState };

export const marketingBoardViewStorage = createBoardViewStorage('marketing-sb');

/** Load a previously persisted view, or null when missing/invalid. */
export function loadBoardView(boardId: string): BoardViewState | null {
  return marketingBoardViewStorage.load(boardId);
}

/** Persist zoom/pan for this board. No-ops on invalid input or missing sessionStorage. */
export function saveBoardView(boardId: string, view: BoardViewState): void {
  marketingBoardViewStorage.save(boardId, view);
}

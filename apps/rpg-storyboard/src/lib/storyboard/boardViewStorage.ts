// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── boardViewStorage.ts ─────────────────────────────────────────────────────
//
// Per-board zoom/pan persistence in sessionStorage, backed by @storyboard-os/app-shell.
// Keeps the exact `rpg-sb:view:<boardId>` key prefix for reload compatibility.
// ─────────────────────────────────────────────────────────────────────────────

import { createBoardViewStorage, type BoardViewState } from '@storyboard-os/app-shell';

export type { BoardViewState };

export const rpgBoardViewStorage = createBoardViewStorage('rpg-sb');

/** Load a previously persisted view, or null when missing/invalid. */
export function loadBoardView(boardId: string): BoardViewState | null {
  return rpgBoardViewStorage.load(boardId);
}

/** Persist zoom/pan for this board. No-ops on invalid input or missing sessionStorage. */
export function saveBoardView(boardId: string, view: BoardViewState): void {
  rpgBoardViewStorage.save(boardId, view);
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / boardViewStorage.ts ──────────────────────────────
//
// Parameterized per-board zoom/pan persistence in sessionStorage. Survives
// reload/remount within the tab; cleared when the tab closes. Non-authoritative
// chrome state decoupled from C4 Storyboard and Project Pack schemas.
//
// ─────────────────────────────────────────────────────────────────────────────

export interface BoardViewState {
  scale: number;
  x: number;
  y: number;
}

export interface BoardViewStorage {
  load(boardId: string): BoardViewState | null;
  save(boardId: string, view: BoardViewState): void;
  clear(boardId: string): void;
}

function isFiniteView(v: BoardViewState): boolean {
  return (
    Number.isFinite(v.scale) &&
    v.scale > 0 &&
    Number.isFinite(v.x) &&
    Number.isFinite(v.y)
  );
}

/**
 * Create a namespaced `sessionStorage` view-state store for one vertical
 * (e.g., `createBoardViewStorage('rpg-sb')` → keys `rpg-sb:view:<boardId>`).
 */
export function createBoardViewStorage(namespace: string): BoardViewStorage {
  const prefix = `${namespace}:view:`;

  function keyFor(boardId: string): string {
    return `${prefix}${boardId}`;
  }

  return {
    load(boardId: string): BoardViewState | null {
      if (typeof sessionStorage === 'undefined' || !boardId) return null;
      try {
        const raw = sessionStorage.getItem(keyFor(boardId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<BoardViewState> | null;
        if (!parsed || typeof parsed !== 'object') return null;
        if (
          typeof parsed.scale !== 'number' ||
          typeof parsed.x !== 'number' ||
          typeof parsed.y !== 'number'
        ) {
          return null;
        }
        const view: BoardViewState = {
          scale: parsed.scale,
          x: parsed.x,
          y: parsed.y,
        };
        return isFiniteView(view) ? view : null;
      } catch {
        return null;
      }
    },

    save(boardId: string, view: BoardViewState): void {
      if (typeof sessionStorage === 'undefined' || !boardId) return;
      if (!isFiniteView(view)) return;
      try {
        sessionStorage.setItem(
          keyFor(boardId),
          JSON.stringify({ scale: view.scale, x: view.x, y: view.y }),
        );
      } catch {
        // Quota / private browsing mode — view persistence is best-effort.
      }
    },

    clear(boardId: string): void {
      if (typeof sessionStorage === 'undefined' || !boardId) return;
      try {
        sessionStorage.removeItem(keyFor(boardId));
      } catch {
        // Ignore restricted storage environments.
      }
    },
  };
}

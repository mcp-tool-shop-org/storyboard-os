// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / responsiveLayout.ts ──────────────────────────────
//
// VP-009: pure responsive drawer mutual-exclusion reducer for <=1280px laptop
// viewports so auxiliary panels (Launch Blockers, Production Signals, Reel)
// and the right Inspector never crowd the Konva canvas simultaneously.
//
// ─────────────────────────────────────────────────────────────────────────────

/** Viewport width threshold (px) below or equal to which single-drawer mode activates. */
export const DEFAULT_COMPACT_BREAKPOINT = 1280;

export interface BoardDrawerState {
  readonly inspectorOpen: boolean;
  readonly auxiliaryOpen: boolean;
}

export type BoardDrawerAction =
  | { readonly type: 'open-inspector' }
  | { readonly type: 'close-inspector' }
  | { readonly type: 'toggle-auxiliary' }
  | { readonly type: 'open-auxiliary' }
  | { readonly type: 'close-auxiliary' }
  | { readonly type: 'escape' };

/** True when `viewportWidth` is finite and `<= breakpoint` (default 1280px). */
export function isCompactViewport(
  viewportWidth: number,
  breakpoint = DEFAULT_COMPACT_BREAKPOINT,
): boolean {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return false;
  return viewportWidth <= breakpoint;
}

/**
 * Pure reducer enforcing VP-009 single-drawer mutual exclusion on compact
 * viewports (`<=1280px`) while allowing simultaneous auxiliary + Inspector
 * drawers on wide monitors (`>1280px`).
 */
export function resolveDrawerState(
  current: BoardDrawerState,
  action: BoardDrawerAction,
  compact: boolean,
): BoardDrawerState {
  switch (action.type) {
    case 'open-inspector':
      return {
        inspectorOpen: true,
        auxiliaryOpen: compact ? false : current.auxiliaryOpen,
      };
    case 'close-inspector':
      return {
        inspectorOpen: false,
        auxiliaryOpen: current.auxiliaryOpen,
      };
    case 'open-auxiliary':
      return {
        inspectorOpen: compact ? false : current.inspectorOpen,
        auxiliaryOpen: true,
      };
    case 'close-auxiliary':
      return {
        inspectorOpen: current.inspectorOpen,
        auxiliaryOpen: false,
      };
    case 'toggle-auxiliary': {
      const nextAux = !current.auxiliaryOpen;
      return {
        inspectorOpen: compact && nextAux ? false : current.inspectorOpen,
        auxiliaryOpen: nextAux,
      };
    }
    case 'escape':
      return {
        inspectorOpen: false,
        auxiliaryOpen: false,
      };
  }
}

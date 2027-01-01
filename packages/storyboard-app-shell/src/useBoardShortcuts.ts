// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / useBoardShortcuts.ts ─────────────────────────────
//
// Shared board-level keyboard shortcut hook for all four Storyboard OS
// verticals:
//   - `F`         → fit board to viewport
//   - `0`         → reset viewport to 100%
//   - `+` / `=`   → zoom in
//   - `-`         → zoom out
//   - `Escape`    → clear selection, cancel connect mode, run optional cleanup
//   - `Delete`    → remove selected frame/connection (blocked while editing)
//   - `extraShortcuts` → case-insensitive vertical bindings (e.g. `p`, `e`)
//
// Guards EVERY binding against editable keyboard targets (`e.target` AND
// `document.activeElement`), modifier keys (`ctrl`/`meta`/`alt`), and active
// modal dialogs (`isModalDialogOpen(document)`).
//
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react';
import type { ViewportHandle } from '@storyboard-os/canvas';
import { isEditableKeyboardTarget, isModalDialogOpen } from './history';

export interface UseBoardShortcutsOptions {
  readonly canvasRef: { readonly current: ViewportHandle | null };
  /** Disable all shortcuts when `true`. Default: false. */
  readonly disabled?: boolean;
  /** Clear active frame/connection selection on `Escape`. */
  readonly onClearSelection?: () => void;
  /** Cancel active connection-wiring mode on `Escape`. */
  readonly onCancelConnect?: () => void;
  /** Optional extra cleanup on `Escape` (e.g. closing an auxiliary drawer). */
  readonly onEscape?: (e: KeyboardEvent) => void;
  /**
   * Delete handler invoked on `Delete` when `isEditing` is false.
   * Return `false` if nothing was selected to delete (skips `preventDefault`).
   */
  readonly onDeleteSelected?: (e: KeyboardEvent) => boolean | void;
  /** Block `Delete` while an inline edit panel is active. Default: false. */
  readonly isEditing?: boolean;
  /** Vertical-specific single-key shortcuts matched case-insensitively (e.g. `p`, `e`). */
  readonly extraShortcuts?: Readonly<Record<string, (e: KeyboardEvent) => void>>;
}

function findExtraShortcut(
  extras: Readonly<Record<string, (e: KeyboardEvent) => void>> | undefined,
  lowerKey: string,
): ((e: KeyboardEvent) => void) | undefined {
  if (!extras) return undefined;
  if (Object.hasOwn(extras, lowerKey)) {
    return extras[lowerKey];
  }
  for (const [k, handler] of Object.entries(extras)) {
    if (k.toLowerCase() === lowerKey) {
      return handler;
    }
  }
  return undefined;
}

const SHORTCUT_KEY = 'storyboard-os.character-shortcuts';

export function useBoardShortcuts(options: UseBoardShortcutsOptions) {
  const [shortcutsEnabled, setEnabled] = useState(() => {
    try { return window.localStorage.getItem(SHORTCUT_KEY) !== 'off'; }
    catch { return true; }
  });
  function onShortcutsChange(enabled: boolean) {
    setEnabled(enabled);
    try { window.localStorage.setItem(SHORTCUT_KEY, enabled ? 'on' : 'off'); }
    catch { /* The preference still applies to this mounted board. */ }
  }
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const disabled = Boolean(options.disabled);

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;

    function handleKeyDown(e: KeyboardEvent) {
      const opts = optionsRef.current;
      if (opts.disabled || e.defaultPrevented || e.isComposing) return;
      if (!shortcutsEnabled && e.key.length === 1) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const doc = typeof document !== 'undefined' ? document : null;
      if (isModalDialogOpen(doc)) return;
      if (
        isEditableKeyboardTarget(e.target) ||
        isEditableKeyboardTarget(doc?.activeElement)
      ) {
        return;
      }

      const key = e.key;
      const lower = key.toLowerCase();

      switch (lower) {
        case 'f':
          e.preventDefault();
          opts.canvasRef.current?.fitToFrames();
          return;
        case '0':
          e.preventDefault();
          opts.canvasRef.current?.resetView();
          return;
        case '+':
        case '=':
          e.preventDefault();
          opts.canvasRef.current?.zoomIn();
          return;
        case '-':
          e.preventDefault();
          opts.canvasRef.current?.zoomOut();
          return;
        case 'escape':
          if (opts.onClearSelection || opts.onCancelConnect || opts.onEscape) {
            e.preventDefault();
          }
          opts.onClearSelection?.();
          opts.onCancelConnect?.();
          opts.onEscape?.(e);
          return;
        case 'delete':
          if (!opts.isEditing && opts.onDeleteSelected) {
            const handled = opts.onDeleteSelected(e);
            if (handled !== false) {
              e.preventDefault();
            }
          }
          return;
        default: {
          const extra = findExtraShortcut(opts.extraShortcuts, lower);
          if (extra) {
            extra(e);
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, shortcutsEnabled]);

  return { shortcutsEnabled, onShortcutsChange };
}

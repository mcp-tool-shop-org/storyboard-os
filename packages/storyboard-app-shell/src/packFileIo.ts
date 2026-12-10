// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / packFileIo.ts ────────────────────────────────────
//
// Shared browser Blob download helpers for Project Pack exports and raw store
// recovery dumps. Safe no-op (returns false) in headless/SSR environments.
//
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Trigger a browser download of UTF-8 JSON text as a local file.
 * Returns `false` cleanly when `document` or `URL.createObjectURL` is absent.
 */
export function triggerJsonDownload(filename: string, jsonText: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    return true;
  } finally {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}

function trimDashes(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s.charCodeAt(start) === 45) start++;
  while (end > start && s.charCodeAt(end - 1) === 45) end--;
  return s.slice(start, end);
}

/**
 * Format a deterministic date-stamped backup filename for raw store dumps,
 * e.g. `rpg-sb-backup-2026-12-10.json`.
 */
export function formatRawStoreBackupFilename(prefix: string, now: Date = new Date()): string {
  const safePrefix = trimDashes(prefix.replace(/[^a-zA-Z0-9_-]+/g, '-')) || 'store';
  const day = Number.isNaN(now.getTime()) ? 'backup' : now.toISOString().slice(0, 10);
  return `${safePrefix}-backup-${day}.json`;
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / fsaBridge.ts ─────────────────────────────────────
//
// Progressive File System Access API bridge for zero-egress collaboration with
// `@storyboard-os/sidecar` and `@storyboard-os/mcp` under strict
// `connect-src 'none'` CSP:
//   - Uses `showOpenFilePicker` / `showSaveFilePicker` in Chromium secure
//     contexts and retains an in-memory `FileSystemFileHandle` for smooth
//     round-trips without re-picking files.
//   - Gracefully falls back to standard Blob downloads (`triggerJsonDownload`)
//     on Firefox, Safari, and non-secure contexts.
//
// ─────────────────────────────────────────────────────────────────────────────

import { triggerJsonDownload } from './packFileIo';

export interface FileSystemWritableLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileSystemFileHandleLike {
  readonly name: string;
  getFile(): Promise<{ text(): Promise<string> }>;
  createWritable(): Promise<FileSystemWritableLike>;
}

export interface FsaWindowLike {
  readonly isSecureContext?: boolean;
  readonly showOpenFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike[]>;
  readonly showSaveFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike>;
}

export interface OpenLocalJsonResult {
  readonly ok: true;
  readonly text: string;
  readonly filename: string;
  readonly handle?: FileSystemFileHandleLike;
}

export interface SaveLocalJsonResult {
  readonly ok: boolean;
  readonly mode: 'fsa-handle' | 'fsa-picker' | 'blob-download' | 'cancelled' | 'unsupported';
  readonly handle?: FileSystemFileHandleLike;
  readonly message?: string;
}

function defaultWindow(): FsaWindowLike | undefined {
  return typeof window !== 'undefined' ? (window as unknown as FsaWindowLike) : undefined;
}

/** True when Chromium File System Access API pickers are available in a secure context. */
export function isFileSystemAccessSupported(win: FsaWindowLike | undefined = defaultWindow()): boolean {
  if (!win) return false;
  if (win.isSecureContext === false) return false;
  return typeof win.showOpenFilePicker === 'function' && typeof win.showSaveFilePicker === 'function';
}

/**
 * Open a local JSON file (`.storyboard-patch.json` or `.storyboard.json`) using
 * `showOpenFilePicker` when supported. Returns `null` when FSA is unavailable
 * or the user cancels so callers can fall back cleanly to `<input type="file">`.
 */
export async function pickLocalJsonFileWithFsa(options?: {
  readonly description?: string;
  readonly extensions?: readonly string[];
  readonly win?: FsaWindowLike;
}): Promise<OpenLocalJsonResult | null> {
  const win = options?.win ?? defaultWindow();
  if (!isFileSystemAccessSupported(win) || !win?.showOpenFilePicker) return null;

  try {
    const handles = await win.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: options?.description ?? 'Storyboard OS JSON',
          accept: {
            'application/json': [...(options?.extensions ?? ['.json'])],
          },
        },
      ],
    });
    const handle = handles[0];
    if (!handle) return null;
    const file = await handle.getFile();
    const text = await file.text();
    return { ok: true, text, filename: handle.name, handle };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return null;
    return null;
  }
}

/**
 * Save UTF-8 JSON to disk progressively:
 *   1. If an existing `handle` is supplied, writes in-place via `createWritable()`.
 *   2. Else if `showSaveFilePicker` is available, prompts once and returns the new `handle`.
 *   3. Otherwise falls back to `triggerJsonDownload(filename, jsonText)`.
 */
export async function saveLocalJsonFile(
  filename: string,
  jsonText: string,
  options?: {
    readonly existingHandle?: FileSystemFileHandleLike | null;
    readonly win?: FsaWindowLike;
  },
): Promise<SaveLocalJsonResult> {
  const existing = options?.existingHandle;
  if (existing) {
    try {
      const writable = await existing.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return { ok: true, mode: 'fsa-handle', handle: existing };
    } catch {
      // Fall through to picker or blob download if handle permission expired
    }
  }

  const win = options?.win ?? defaultWindow();
  if (isFileSystemAccessSupported(win) && win?.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: 'Storyboard OS Project Pack',
            accept: { 'application/json': ['.storyboard.json', '.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return { ok: true, mode: 'fsa-picker', handle };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, mode: 'cancelled', message: 'Save cancelled.' };
      }
    }
  }

  const downloaded = triggerJsonDownload(filename, jsonText);
  return {
    ok: downloaded,
    mode: downloaded ? 'blob-download' : 'unsupported',
  };
}

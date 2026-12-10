// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — validate.ts ─────────────────────────────────────
//
// Domain-agnostic structural guards and soft-sanitizers for stored projects.
// Zero domain vocabulary — inspects only generic frame/connection/board shapes.
// Never uses implicit String() coercion so hostile objects like `{ toString: 0 }`
// or null-prototype records cannot throw.
// ─────────────────────────────────────────────────────────────────────────────

import type { SoftSanitizeResult, StoredProjectBase } from './types';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Detect QuotaExceededError across Chromium, Firefox, and WebKit engines.
 */
export function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22
  );
}

/**
 * Safe error-message extractor that never throws on null-prototype objects or
 * hostile `{ toString: 0 }` values.
 */
export function safeErrorMessage(err: unknown): string {
  if (err instanceof Error && typeof err.message === 'string') return err.message;
  if (typeof err === 'string') return err;
  if (isRecord(err) && typeof err.message === 'string') return err.message;
  return 'Unknown storage error';
}

/**
 * Validate a single stored frame to the depth the canvas and inspectors
 * dereference: id, type, title, finite position/size, and object content.
 */
export function isValidStoredFrame(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.type !== 'string') return false;
  if (typeof value.title !== 'string') return false;
  if (!isRecord(value.content)) return false;
  if (!isRecord(value.position)) return false;
  if (typeof value.position.x !== 'number' || !Number.isFinite(value.position.x)) return false;
  if (typeof value.position.y !== 'number' || !Number.isFinite(value.position.y)) return false;
  if (!isRecord(value.size)) return false;
  if (typeof value.size.width !== 'number' || !Number.isFinite(value.size.width)) return false;
  if (typeof value.size.height !== 'number' || !Number.isFinite(value.size.height)) return false;
  return true;
}

/**
 * Validate a single stored connection to the depth ConnectionLayer dereferences.
 */
export function isValidStoredConnection(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string') return false;
  if (typeof value.fromFrameId !== 'string') return false;
  if (typeof value.toFrameId !== 'string') return false;
  if (typeof value.type !== 'string') return false;
  return true;
}

/**
 * Validate a generic storyboard container `{ frames[], connections[] }`.
 */
export function isValidStoredBoard(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!Array.isArray(value.frames)) return false;
  if (!Array.isArray(value.connections)) return false;
  if (!value.frames.every(isValidStoredFrame)) return false;
  if (!value.connections.every(isValidStoredConnection)) return false;
  return true;
}

/**
 * Validate a single-board project shape (`{ id, title, createdAt, updatedAt, storyboard }`),
 * used by RPG and Marketing verticals.
 */
export function isValidSingleBoardProject(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.title !== 'string') return false;
  if (typeof value.createdAt !== 'string') return false;
  if (typeof value.updatedAt !== 'string') return false;
  return isValidStoredBoard(value.storyboard);
}

/**
 * Validate a multi-board project shape (`{ id, title, createdAt, updatedAt, storyboards[] }`),
 * used by Cinematic sequence/reel projects.
 */
export function isValidMultiBoardProject(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.title !== 'string') return false;
  if (typeof value.createdAt !== 'string') return false;
  if (typeof value.updatedAt !== 'string') return false;
  if (!Array.isArray(value.storyboards)) return false;
  return value.storyboards.every(isValidStoredBoard);
}

/**
 * Soft frame check for NEWER_SCHEMA loads: drops only crash-shaped frames,
 * normalizing null/missing `content` to `{}` while preserving unknown fields.
 */
export function softSanitizeStoredFrame<TFrame = Record<string, unknown>>(value: unknown): TFrame | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.type !== 'string') return null;
  if (typeof value.title !== 'string') return null;
  if (!isRecord(value.position)) return null;
  if (typeof value.position.x !== 'number' || !Number.isFinite(value.position.x)) return null;
  if (typeof value.position.y !== 'number' || !Number.isFinite(value.position.y)) return null;
  if (!isRecord(value.size)) return null;
  if (typeof value.size.width !== 'number' || !Number.isFinite(value.size.width)) return null;
  if (typeof value.size.height !== 'number' || !Number.isFinite(value.size.height)) return null;
  if (value.content !== null && value.content !== undefined && !isRecord(value.content)) return null;
  return {
    ...value,
    content: isRecord(value.content) ? value.content : {},
  } as unknown as TFrame;
}

function softSanitizeBoard(sb: Record<string, unknown>): {
  board: Record<string, unknown>;
  strippedFrameIds: string[];
  strippedConnectionIds: string[];
} {
  const rawFrames = Array.isArray(sb.frames) ? sb.frames : [];
  const rawConns = Array.isArray(sb.connections) ? sb.connections : [];

  const strippedFrameIds: string[] = [];
  const frames: unknown[] = [];
  for (const raw of rawFrames) {
    const sanitized = softSanitizeStoredFrame(raw);
    if (sanitized) {
      frames.push(sanitized);
    } else {
      const id = isRecord(raw) && typeof raw.id === 'string' ? raw.id : '<no id>';
      strippedFrameIds.push(id);
    }
  }

  const strippedConnectionIds: string[] = [];
  const connections: unknown[] = [];
  for (const raw of rawConns) {
    if (isValidStoredConnection(raw)) {
      connections.push(raw);
    } else {
      const id = isRecord(raw) && typeof raw.id === 'string' ? raw.id : '<no id>';
      strippedConnectionIds.push(id);
    }
  }

  return {
    board: { ...sb, frames, connections },
    strippedFrameIds,
    strippedConnectionIds,
  };
}

/**
 * Soft-sanitize a NEWER_SCHEMA single-board project (`project.storyboard`).
 * Keeps extra newer fields; strips only crash-shaped frames/connections.
 */
export function softSanitizeSingleBoardProject<TProject extends StoredProjectBase>(
  value: unknown,
): SoftSanitizeResult<TProject> | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.title !== 'string') return null;
  if (!isRecord(value.storyboard)) return null;

  const { board, strippedFrameIds, strippedConnectionIds } = softSanitizeBoard(value.storyboard);
  return {
    project: {
      ...value,
      id: value.id,
      title: value.title,
      createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
      updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
      storyboard: board,
    } as unknown as TProject,
    strippedFrameIds,
    strippedConnectionIds,
  };
}

/**
 * Soft-sanitize a NEWER_SCHEMA multi-board project (`project.storyboards[]`).
 * Keeps extra newer fields; strips only crash-shaped frames/connections.
 */
export function softSanitizeMultiBoardProject<TProject extends StoredProjectBase>(
  value: unknown,
): SoftSanitizeResult<TProject> | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.title !== 'string') return null;
  if (!Array.isArray(value.storyboards)) return null;

  const strippedFrameIds: string[] = [];
  const strippedConnectionIds: string[] = [];
  const storyboards: unknown[] = [];

  for (const rawBoard of value.storyboards) {
    if (!isRecord(rawBoard)) continue;
    const res = softSanitizeBoard(rawBoard);
    storyboards.push(res.board);
    strippedFrameIds.push(...res.strippedFrameIds);
    strippedConnectionIds.push(...res.strippedConnectionIds);
  }

  return {
    project: {
      ...value,
      id: value.id,
      title: value.title,
      createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
      updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
      storyboards,
    } as unknown as TProject,
    strippedFrameIds,
    strippedConnectionIds,
  };
}

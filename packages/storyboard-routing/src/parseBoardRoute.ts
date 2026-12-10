// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-routing / parseBoardRoute.ts ─────────────────────────────────
//
// Zero-dependency, no-throw reverse route parser symmetric with
// `createStoryboardRoutes`. Guards against protocol-relative paths, backslash
// injection, interior empty segments, malformed percent-encoding, bare dot
// traversal segments, decoded path separators, and ASCII control bytes.
//
// ─────────────────────────────────────────────────────────────────────────────

const MAX_ROUTE_LENGTH = 2048;

export interface ParsedBoardRoute {
  readonly boardId: string;
  readonly frameId?: string;
}

export interface ParsedProjectRoute {
  readonly projectId: string;
}

export interface ParseBoardRouteOptions {
  /** Base path for storyboard and frame URLs, e.g. '/storyboards'. Default: '/storyboards'. */
  readonly storyboardBasePath?: string;
  /** Optional Astro deployment site base prefix stripped on segment boundaries, e.g. '/storyboard-os'. */
  readonly siteBasePath?: string;
}

export interface ParseProjectRouteOptions {
  /** Optional Astro deployment site base prefix stripped on segment boundaries, e.g. '/storyboard-os'. */
  readonly siteBasePath?: string;
}

function normalizeBasePrefix(raw: string | undefined): string {
  if (!raw) return '';
  let end = raw.length;
  while (end > 0 && raw[end - 1] === '/') {
    end -= 1;
  }
  const trimmed = raw.slice(0, end);
  if (!trimmed) return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function extractNormalizedPath(input: unknown): string | null {
  if (typeof input !== 'string' || input.length === 0 || input.length > MAX_ROUTE_LENGTH) {
    return null;
  }
  if (input.includes('\\')) return null;

  let pathname: string;
  if (input.startsWith('/')) {
    // Reject protocol-relative open redirects (`//evil.example/...`)
    if (input.startsWith('//')) return null;
    const hashIdx = input.indexOf('#');
    const withoutHash = hashIdx >= 0 ? input.slice(0, hashIdx) : input;
    const queryIdx = withoutHash.indexOf('?');
    pathname = queryIdx >= 0 ? withoutHash.slice(0, queryIdx) : withoutHash;
  } else if (/^https?:\/\//i.test(input)) {
    try {
      const parsed = new URL(input);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      pathname = parsed.pathname;
    } catch {
      return null;
    }
  } else {
    // Reject bare relative strings and non-http(s) schemes (javascript:, data:, etc.)
    return null;
  }

  if (pathname.includes('\\')) return null;

  // Strip at most one trailing slash so `//` at the tail is still rejected below.
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  // Reject any interior empty segment (`//`).
  if (pathname.includes('//')) return null;

  return pathname;
}

function stripBaseOnSegmentBoundary(pathname: string, base: string): string | null {
  if (!base) return pathname;
  if (pathname === base) return '/';
  if (pathname.startsWith(`${base}/`)) {
    return pathname.slice(base.length);
  }
  return null;
}

function hasAsciiControlByte(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function decodeSegmentStrict(raw: string): string | null {
  if (!raw) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (decoded.trim().length === 0) return null;
  if (decoded === '.' || decoded === '..') return null;
  if (decoded.includes('/') || decoded.includes('\\')) return null;
  if (hasAsciiControlByte(decoded)) return null;
  return decoded;
}

/**
 * Parse a board or frame URL produced by `boardRoute()` / `frameRoute()`.
 * Returns `null` on any invalid, malformed, or out-of-base input (never throws).
 */
export function parseBoardRoute(
  input: unknown,
  options?: ParseBoardRouteOptions,
): ParsedBoardRoute | null {
  const rawPath = extractNormalizedPath(input);
  if (rawPath === null) return null;

  const siteBase = normalizeBasePrefix(options?.siteBasePath);
  const afterSite = stripBaseOnSegmentBoundary(rawPath, siteBase);
  if (afterSite === null) return null;

  const boardBase = normalizeBasePrefix(options?.storyboardBasePath ?? '/storyboards');
  const afterBoardBase = stripBaseOnSegmentBoundary(afterSite, boardBase);
  if (afterBoardBase === null || afterBoardBase === '/') return null;

  // afterBoardBase starts with '/' and has no trailing slash or '//'.
  const segments = afterBoardBase.slice(1).split('/');
  if (segments.length === 1) {
    const boardId = decodeSegmentStrict(segments[0]);
    if (boardId === null) return null;
    return { boardId };
  }
  if (segments.length === 3 && segments[1] === 'frames') {
    const boardId = decodeSegmentStrict(segments[0]);
    const frameId = decodeSegmentStrict(segments[2]);
    if (boardId === null || frameId === null) return null;
    return { boardId, frameId };
  }
  return null;
}

/**
 * Parse a project URL produced by `projectRoute()`.
 * Returns `null` on any invalid, malformed, or out-of-base input (never throws).
 */
export function parseProjectRoute(
  input: unknown,
  options?: ParseProjectRouteOptions,
): ParsedProjectRoute | null {
  const rawPath = extractNormalizedPath(input);
  if (rawPath === null) return null;

  const siteBase = normalizeBasePrefix(options?.siteBasePath);
  const afterSite = stripBaseOnSegmentBoundary(rawPath, siteBase);
  if (afterSite === null) return null;

  const afterProjects = stripBaseOnSegmentBoundary(afterSite, '/projects');
  if (afterProjects === null || afterProjects === '/') return null;

  const segments = afterProjects.slice(1).split('/');
  if (segments.length !== 1) return null;
  const projectId = decodeSegmentStrict(segments[0]);
  if (projectId === null) return null;
  return { projectId };
}

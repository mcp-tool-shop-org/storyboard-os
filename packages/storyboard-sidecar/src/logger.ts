// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / logger.ts ──────────────────────────────────────────
//
// Structured stderr-only logger with log-level filtering (`silent | normal |
// verbose | debug`) and linear-time secret redaction so `--json` stdout always
// remains pure machine-readable JSON.
//
// ─────────────────────────────────────────────────────────────────────────────

export type LogLevel = 'silent' | 'normal' | 'verbose' | 'debug';

const LEVEL_RANK: Record<LogLevel, number> = {
  silent: 0,
  normal: 1,
  verbose: 2,
  debug: 3,
};

/** Redact obvious bearer tokens, API keys, auth headers, URL credentials, and credential assignments linearly. */
export function redactSecrets(text: string): string {
  return text
    .replace(/([a-z][a-z0-9+.-]*:\/\/)([^/\s:@?#]+):([^/\s@?#]+)@/gi, '$1[REDACTED]@')
    .replace(/\b(authorization)[ \t]*:[ \t]*(?:(?:bearer|basic|token)[ \t]+)?[^\r\n,;"'\s]+/gi, '$1: [REDACTED]')
    .replace(/\b(x-api-key)[ \t]*:[ \t]*[^\r\n,;"'\s]+/gi, '$1: [REDACTED]')
    .replace(/\bBearer[ \t]+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:(?:ghp|gho|ghu|ghs|ghr|github_pat|npm|sk)_[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,})\b/g, '[REDACTED_TOKEN]')
    .replace(/\b(password|passwd|secret|token|apikey|api_key)[ \t]*[:=][ \t]*[^\r\n,;"'\s]+/gi, '$1=[REDACTED]');
}

export function parseLogLevel(raw?: string): LogLevel {
  if (raw === 'silent' || raw === 'normal' || raw === 'verbose' || raw === 'debug') {
    return raw;
  }
  return 'normal';
}

export class SidecarLogger {
  readonly level: LogLevel;
  private readonly sink: (line: string) => void;

  constructor(level: LogLevel = 'normal', sink?: (line: string) => void) {
    this.level = level;
    this.sink = sink ?? (line => process.stderr.write(`${line}\n`));
  }

  private emit(minLevel: LogLevel, tag: string, message: string): void {
    if (LEVEL_RANK[this.level] < LEVEL_RANK[minLevel]) return;
    this.sink(`[storyboard-os:${tag}] ${redactSecrets(message)}`);
  }

  info(message: string): void {
    this.emit('normal', 'info', message);
  }

  verbose(message: string): void {
    this.emit('verbose', 'verbose', message);
  }

  debug(message: string): void {
    this.emit('debug', 'debug', message);
  }

  error(message: string): void {
    if (this.level === 'silent') return;
    this.sink(`[storyboard-os:error] ${redactSecrets(message)}`);
  }
}

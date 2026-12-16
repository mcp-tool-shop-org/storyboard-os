// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / errors.ts ──────────────────────────────────────────
//
// Structured CLI errors and deterministic exit codes (`0 | 1 | 2 | 3`).
//
// ─────────────────────────────────────────────────────────────────────────────

export const EXIT_CODES = {
  OK: 0,
  VALIDATION_ERROR: 1,
  USAGE_OR_POLICY: 2,
  RUNTIME_ERROR: 3,
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

export interface SerializedCliError {
  readonly code: string;
  readonly message: string;
  readonly hint: string;
  readonly retryable: boolean;
  readonly details?: unknown;
  readonly stack?: string;
}

export class StoryboardCliError extends Error {
  readonly code: string;
  readonly hint: string;
  readonly exitCode: ExitCode;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(options: {
    code: string;
    message: string;
    hint: string;
    exitCode: ExitCode;
    retryable?: boolean;
    cause?: unknown;
    details?: unknown;
  }) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'StoryboardCliError';
    this.code = options.code;
    this.hint = options.hint;
    this.exitCode = options.exitCode;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }

  toJSON(includeStack = false): SerializedCliError {
    return {
      code: this.code,
      message: this.message,
      hint: this.hint,
      retryable: this.retryable,
      ...(this.details !== undefined ? { details: this.details } : {}),
      ...(includeStack && this.stack ? { stack: this.stack } : {}),
    };
  }
}

export function toCliError(err: unknown): StoryboardCliError {
  if (err instanceof StoryboardCliError) return err;
  return new StoryboardCliError({
    code: 'CLI_UNEXPECTED_ERROR',
    message: err instanceof Error ? err.message : String(err),
    hint: 'Re-run with --debug for diagnostic details.',
    exitCode: EXIT_CODES.RUNTIME_ERROR,
    cause: err,
  });
}

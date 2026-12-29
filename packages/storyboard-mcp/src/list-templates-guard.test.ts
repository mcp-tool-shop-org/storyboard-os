// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';

const listAllTemplatesMock = vi.fn();

vi.mock('@storyboard-os/sidecar', async importOriginal => {
  const actual = await importOriginal<typeof import('@storyboard-os/sidecar')>();
  return {
    ...actual,
    listAllTemplates: () => listAllTemplatesMock(),
  };
});

import { StoryboardCliError, EXIT_CODES } from '@storyboard-os/sidecar';
import { createStoryboardMcpServer } from './server';

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-mcp-list-guard-'));
  listAllTemplatesMock.mockReset();
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('storyboard_list_templates error guard and nested details secret redaction', () => {
  it('routes thrown errors through toolFailure(err) and redacts secrets in message, hint, and details (including primitives and circular refs)', async () => {
    const circularObj: Record<string, unknown> = {
      token: 'ghp_1234567890abcdef',
      count: 42,
      active: false,
      nothing: null,
    };
    circularObj.self = circularObj;
    const circularArr: unknown[] = ['github_pat_11XYZ9876543210', 'npm_9876543210secret', 'AIzaSyTestRedactionKey1234567890'];
    circularArr.push(circularArr);

    listAllTemplatesMock.mockImplementation(() => {
      throw new StoryboardCliError({
        code: 'CLI_UNEXPECTED_ERROR',
        message: 'Catalog failure at https://svc:topsecret@registry.internal/templates with Bearer tok_9876543210abcdef',
        hint: 'Check Authorization: Basic dXNlcjpwYXNz and x-api-key: key_secret_12345678',
        exitCode: EXIT_CODES.RUNTIME_ERROR,
        details: {
          upstream: circularObj,
          nested: circularArr,
        },
      });
    });

    const server = createStoryboardMcpServer({ workspaceDir: workDir, allowWrite: false });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'guard-client', version: '1.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const res = await client.callTool({
        name: 'storyboard_list_templates',
        arguments: {},
      });

      expect(res.isError).toBe(true);
      const rawText = (res.content as Array<{ text?: string }>)[0]?.text ?? '';
      const payload = res.structuredContent as {
        ok: boolean;
        error: {
          code: string;
          message: string;
          hint: string;
          details: {
            upstream: { token: string; count: number; active: boolean; nothing: null; self: string };
            nested: unknown[];
          };
        };
      };
      expect(payload.ok).toBe(false);
      expect(payload.error.code).toBe('CLI_UNEXPECTED_ERROR');

      for (const secret of [
        'svc:topsecret',
        'tok_9876543210abcdef',
        'dXNlcjpwYXNz',
        'key_secret_12345678',
        'ghp_1234567890abcdef',
        'github_pat_11XYZ9876543210',
        'npm_9876543210secret',
        'AIzaSyTestRedactionKey1234567890',
      ]) {
        expect(rawText).not.toContain(secret);
      }

      expect(payload.error.message).toContain('https://[REDACTED]@registry.internal/templates');
      expect(payload.error.message).toContain('Bearer [REDACTED]');
      expect(payload.error.hint).toContain('Authorization: [REDACTED]');
      expect(payload.error.hint).toContain('x-api-key: [REDACTED]');
      expect(payload.error.details.upstream).toEqual({
        token: '[REDACTED_TOKEN]',
        count: 42,
        active: false,
        nothing: null,
        self: '[Circular]',
      });
      expect(payload.error.details.nested).toEqual([
        '[REDACTED_TOKEN]',
        '[REDACTED_TOKEN]',
        '[REDACTED_TOKEN]',
        '[Circular]',
      ]);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

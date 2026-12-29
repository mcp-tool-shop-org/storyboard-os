// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / runner.ts ──────────────────────────────────────────
//
// Zero-dependency CLI dispatcher using Node's built-in `node:util` `parseArgs`.
// Pure stdout/stderr capture interface so tests can exercise every subcommand,
// flag, exit code (`0 | 1 | 2 | 3`), and error mask in-process cleanly.
//
// ─────────────────────────────────────────────────────────────────────────────

import { parseArgs } from 'node:util';
import { VERSION } from './version';
import { EXIT_CODES, StoryboardCliError, toCliError, type ExitCode } from './errors';
import { SidecarLogger, parseLogLevel } from './logger';
import { WorkspaceSandbox } from './sandbox';
import {
  assertDomain,
  listAllTemplates,
  runCompile,
  runDiff,
  runHandoff,
  runInit,
  runInspect,
  runInspectSubgraph,
  runPatchApply,
  runPatchPropose,
  runSignals,
  runValidate,
  type CompileTarget,
  type PatchVariantInput,
} from './commands';
import type { SubgraphHopRadius, SubgraphTraversalMode } from '@storyboard-os/core';
import {
  runCompass,
  type CompassClient,
  type CompassEmbedder,
  type CompassMode,
  type CompassRunner,
} from './compass';

export interface CliRunResult {
  readonly exitCode: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
}

const HELP_TEXT = `storyboard-os v${VERSION} — Local Air-Gapped Storyboard OS Sidecar CLI

Usage:
  storyboard-os <command> [args] [options]

Commands:
  inspect <pack> [--focus <ids> --hops 1..3]    Inspect project pack metadata or a bounded causal-cone subgraph
  validate <pack>                               Run domain validation (exit 1 if invalid)
  signals <pack>                                Compute domain readiness / launch / production / table-read signals
  diff <packA> <packB>                          Compare frames, connections, and digests across two packs
  handoff <pack> [--format json|markdown]       Export C4 Handoff JSON or Markdown brief
  compile <handoff> --domain <d> --target <t>   Compile C4 Handoff JSON to engine/script output
  init --domain <d> --template <t> --title <s> --out <file> --allow-write
                                                Create a new .storyboard.json Project Pack from a Gold template
  patch propose <pack> --variants <file> [--out <patch> --allow-write]
                                                Simulate and create a C3 Contrastive Patch Proposal (2..4 variants)
  patch apply <pack> <patch> --variant <id> [--out <pack> --allow-write]
                                                Verify basePackDigest and apply a chosen variant
  compass [--mode creative-worlds|solo|full-creative] [--embedder ollama|npu|openai-compatible|hash]
          [--client claude|antigravity|cursor|vscode] [--out <file> --allow-write]
                                                Generate Tool Compass (v2.6+) progressive MCP gateway config

Global Options:
  --workspace <dir>         Confine all filesystem I/O inside <dir> (default: cwd)
  --json                    Emit pure machine-readable JSON on stdout
  --allow-write             Permit writing output files inside --workspace (read-only by default)
  --allow-overwrite         Permit replacing existing files when --allow-write is set
  --log-level <level>       silent | normal | verbose | debug (writes to stderr only)
  --debug                   Include stack traces on unexpected errors
  --seq <id>                Select sequence ID for Cinematic multi-sequence packs
  --strict                  Fail compilation if any beat is BLOCKED
  --force                   Override basePackDigest check on patch apply
  --version, -v             Print version and exit 0
  --help, -h                Print help and exit 0
`;

function requirePositional(positionals: readonly string[], idx: number, name: string): string {
  const val = positionals[idx];
  if (!val || val.trim().length === 0) {
    throw new StoryboardCliError({
      code: 'CLI_MISSING_ARGUMENT',
      message: `Missing required argument <${name}>.`,
      hint: 'Run `storyboard-os --help` for usage.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
  return val;
}

function requireOption(value: string | undefined, flag: string): string {
  if (!value || value.trim().length === 0) {
    throw new StoryboardCliError({
      code: 'CLI_MISSING_OPTION',
      message: `Missing required option ${flag}.`,
      hint: 'Run `storyboard-os --help` for usage.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
  return value;
}

export function runCli(argv: readonly string[], cwd: string = process.cwd()): CliRunResult {
  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  let jsonMode = argv.includes('--json');
  let debugMode = argv.includes('--debug');

  try {
    const parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
        json: { type: 'boolean', default: false },
        workspace: { type: 'string' },
        'allow-write': { type: 'boolean', default: false },
        'allow-overwrite': { type: 'boolean', default: false },
        'log-level': { type: 'string' },
        debug: { type: 'boolean', default: false },
        domain: { type: 'string' },
        template: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        target: { type: 'string' },
        format: { type: 'string' },
        seq: { type: 'string' },
        out: { type: 'string' },
        variants: { type: 'string' },
        variant: { type: 'string' },
        note: { type: 'string' },
        strict: { type: 'boolean', default: false },
        force: { type: 'boolean', default: false },
        mode: { type: 'string' },
        servers: { type: 'string' },
        embedder: { type: 'string' },
        'embed-url': { type: 'string' },
        'embed-model': { type: 'string' },
        'inline-schemas': { type: 'string' },
        'mcp-workspace': { type: 'string' },
        'mcp-allow-write': { type: 'boolean', default: false },
        'mcp-allow-overwrite': { type: 'boolean', default: false },
        local: { type: 'boolean', default: false },
        client: { type: 'string' },
        runner: { type: 'string' },
        focus: { type: 'string' },
        hops: { type: 'string' },
        status: { type: 'string' },
        traversal: { type: 'string' },
        'max-frames': { type: 'string' },
      },
    });

    const opts = parsed.values;
    jsonMode = Boolean(opts.json);
    debugMode = Boolean(opts.debug || opts['log-level'] === 'debug');
    const logLevel = parseLogLevel(opts['log-level'] ?? (debugMode ? 'debug' : 'normal'));
    const logger = new SidecarLogger(logLevel, line => stderrChunks.push(line));

    if (opts.version) {
      stdoutChunks.push(jsonMode ? JSON.stringify({ version: VERSION }) : VERSION);
      return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
    }

    const pos = parsed.positionals;
    if (opts.help || pos.length === 0) {
      stdoutChunks.push(
        jsonMode ? JSON.stringify({ version: VERSION, templates: listAllTemplates() }) : HELP_TEXT.trimEnd(),
      );
      return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
    }

    const sandbox = new WorkspaceSandbox(opts.workspace ?? cwd);
    const writeOpts = {
      allowWrite: Boolean(opts['allow-write']),
      allowOverwrite: Boolean(opts['allow-overwrite']),
    };

    const cmd = pos[0];
    logger.verbose(`Running command "${cmd}" in workspace ${sandbox.rootReal}`);

    switch (cmd) {
      case 'inspect': {
        const file = requirePositional(pos, 1, 'pack');
        let traversal: SubgraphTraversalMode = 'causal_cone';
        if (opts.traversal !== undefined) {
          if (opts.traversal !== 'causal_cone' && opts.traversal !== 'undirected') {
            throw new StoryboardCliError({
              code: 'CLI_INVALID_OPTION',
              message: `Invalid --traversal "${opts.traversal}".`,
              hint: 'Pass "causal_cone" or "undirected".',
              exitCode: EXIT_CODES.USAGE_OR_POLICY,
            });
          }
          traversal = opts.traversal;
        }
        let maxFrames: number | undefined;
        if (opts['max-frames'] !== undefined) {
          const rawMaxFrames = opts['max-frames'];
          if (!/^[1-9]\d*$/.test(rawMaxFrames) || !Number.isSafeInteger(Number(rawMaxFrames))) {
            throw new StoryboardCliError({
              code: 'CLI_INVALID_OPTION',
              message: `Invalid --max-frames "${rawMaxFrames}".`,
              hint: 'Pass a positive integer (e.g. --max-frames 40).',
              exitCode: EXIT_CODES.USAGE_OR_POLICY,
            });
          }
          maxFrames = Number(rawMaxFrames);
        }
        if (opts.focus && opts.focus.trim().length > 0) {
          if (opts.hops !== undefined && !/^[123]$/.test(opts.hops)) {
            throw new StoryboardCliError({
              code: 'CLI_INVALID_OPTION',
              message: `Invalid --hops "${String(opts.hops)}".`,
              hint: 'Pass 1, 2, or 3.',
              exitCode: EXIT_CODES.USAGE_OR_POLICY,
            });
          }
          const hopNum = opts.hops !== undefined ? Number(opts.hops) : 1;
          const sub = runInspectSubgraph(sandbox, file, {
            focusFrameIds: opts.focus.split(',').map(s => s.trim()).filter(Boolean),
            hopRadius: hopNum as SubgraphHopRadius,
            traversalMode: traversal,
            statusFilter: opts.status ? opts.status.split(',').map(s => s.trim()).filter(Boolean) : undefined,
            maxFrames,
            sequenceId: opts.seq,
          });
          stdoutChunks.push(
            jsonMode
              ? JSON.stringify(sub, null, 2)
              : `SUBGRAPH (${sub.domainId}): ${sub.frames.length}/${sub.totalMatchedFrames} frames, ${sub.connections.length} connections, boardDigest=${sub.canonicalBoardDigest}`,
          );
          return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
        }
        const res = runInspect(sandbox, file, opts.seq);
        stdoutChunks.push(
          jsonMode
            ? JSON.stringify(res, null, 2)
            : `${res.title} (${res.domain}) — ${res.frameCount} frames, ${res.connectionCount} connections, density=${res.density.level}, digest=${res.digest}`,
        );
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      case 'validate': {
        const file = requirePositional(pos, 1, 'pack');
        const res = runValidate(sandbox, file, opts.seq);
        stdoutChunks.push(
          jsonMode
            ? JSON.stringify(res, null, 2)
            : res.valid
              ? `VALID (${res.domain}): ${res.storyboardId} — 0 errors`
              : `INVALID (${res.domain}): ${res.errorCount} error(s)\n${res.errors.map(e => `  - [${e.code}] ${e.message}`).join('\n')}`,
        );
        return {
          exitCode: res.valid ? EXIT_CODES.OK : EXIT_CODES.VALIDATION_ERROR,
          stdout: `${stdoutChunks.join('\n')}\n`,
          stderr: stderrChunks.join('\n'),
        };
      }

      case 'signals': {
        const file = requirePositional(pos, 1, 'pack');
        const res = runSignals(sandbox, file, opts.seq);
        stdoutChunks.push(JSON.stringify(res, null, 2));
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      case 'diff': {
        const fileA = requirePositional(pos, 1, 'packA');
        const fileB = requirePositional(pos, 2, 'packB');
        const res = runDiff(sandbox, fileA, fileB, opts.seq);
        stdoutChunks.push(
          jsonMode
            ? JSON.stringify(res, null, 2)
            : res.identical
              ? `IDENTICAL (${res.digestBefore})`
              : `DIFF (${res.domain}): +${res.addedFrameIds.length}/-${res.removedFrameIds.length}/~${res.modifiedFrameIds.length} frames, +${res.addedConnectionIds.length}/-${res.removedConnectionIds.length}/~${res.modifiedConnectionIds.length} connections`,
        );
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      case 'handoff': {
        const file = requirePositional(pos, 1, 'pack');
        let fmt: 'json' | 'markdown' = 'json';
        if (opts.format !== undefined) {
          if (opts.format !== 'json' && opts.format !== 'markdown') {
            throw new StoryboardCliError({
              code: 'CLI_INVALID_OPTION',
              message: `Invalid --format "${opts.format}".`,
              hint: 'Pass "json" or "markdown".',
              exitCode: EXIT_CODES.USAGE_OR_POLICY,
            });
          }
          fmt = opts.format;
        }
        const res = runHandoff(sandbox, file, {
          format: fmt,
          sequenceId: opts.seq,
          outPath: opts.out,
          write: writeOpts,
        });
        stdoutChunks.push(
          jsonMode
            ? JSON.stringify({
                domain: res.domain,
                format: res.format,
                formatVersion: res.formatVersion,
                ...(res.writtenPath ? { writtenPath: res.writtenPath } : { content: res.content }),
              }, null, 2)
            : res.writtenPath
              ? `Wrote ${res.domain} handoff (${res.format}) to ${res.writtenPath}`
              : res.content,
        );
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      case 'compile': {
        const file = requirePositional(pos, 1, 'handoff');
        const domain = assertDomain(requireOption(opts.domain, '--domain'));
        const target = requireOption(opts.target, '--target') as CompileTarget;
        const res = runCompile(sandbox, file, {
          domain,
          target,
          strict: Boolean(opts.strict),
          outPath: opts.out,
          write: writeOpts,
        });
        stdoutChunks.push(
          jsonMode
            ? JSON.stringify({
                domain: res.domain,
                target: res.target,
                ...(res.fidelity !== undefined ? { fidelity: res.fidelity } : {}),
                ...(res.writtenPath ? { writtenPath: res.writtenPath } : { content: res.content }),
              }, null, 2)
            : res.writtenPath
              ? `Compiled ${res.domain} → ${res.target} at ${res.writtenPath}`
              : res.content,
        );
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      case 'init': {
        const domain = assertDomain(requireOption(opts.domain, '--domain'));
        const templateId = requireOption(opts.template, '--template');
        const title = requireOption(opts.title, '--title');
        const outPath = requireOption(opts.out, '--out');
        const res = runInit(sandbox, {
          domain,
          templateId,
          title,
          description: opts.description,
          outPath,
          write: writeOpts,
        });
        stdoutChunks.push(
          jsonMode
            ? JSON.stringify(res, null, 2)
            : `Initialized ${res.domain} project "${res.title}" (${res.templateId}) at ${res.writtenPath}`,
        );
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      case 'patch': {
        const sub = requirePositional(pos, 1, 'propose|apply');
        if (sub === 'propose') {
          const packFile = requirePositional(pos, 2, 'pack');
          const variantsFile = requireOption(opts.variants, '--variants');
          const rawVariants = sandbox.readJsonFile(variantsFile);
          const variants = Array.isArray(rawVariants)
            ? (rawVariants as PatchVariantInput[])
            : (rawVariants && typeof rawVariants === 'object' && Array.isArray((rawVariants as { variants?: unknown }).variants))
              ? ((rawVariants as { variants: PatchVariantInput[] }).variants)
              : [];
          const res = runPatchPropose(sandbox, packFile, {
            variants,
            authorNote: opts.note,
            sequenceId: opts.seq,
            outPath: opts.out,
            write: writeOpts,
          });
          stdoutChunks.push(
            jsonMode || !res.writtenPath
              ? JSON.stringify(res.writtenPath ? { writtenPath: res.writtenPath, proposal: res.proposal } : res.proposal, null, 2)
              : `Wrote C3 contrastive patch proposal (${res.proposal.variants.length} variants) to ${res.writtenPath}`,
          );
          return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
        }

        if (sub === 'apply') {
          const packFile = requirePositional(pos, 2, 'pack');
          const patchFile = requirePositional(pos, 3, 'patch');
          const variantId = requireOption(opts.variant, '--variant');
          const res = runPatchApply(sandbox, packFile, patchFile, {
            variantId,
            force: Boolean(opts.force),
            outPath: opts.out,
            write: writeOpts,
          });
          stdoutChunks.push(
            jsonMode
              ? JSON.stringify({
                  domain: res.domain,
                  variantId: res.variantId,
                  digestBefore: res.digestBefore,
                  digestAfter: res.digestAfter,
                  valid: res.valid,
                  ...(res.writtenPath ? { writtenPath: res.writtenPath } : { pack: res.pack }),
                }, null, 2)
              : res.writtenPath
                ? `Applied variant "${res.variantId}" (${res.digestBefore} → ${res.digestAfter}) to ${res.writtenPath}`
                : JSON.stringify(res.pack, null, 2),
          );
          return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
        }

        throw new StoryboardCliError({
          code: 'CLI_UNKNOWN_SUBCOMMAND',
          message: `Unknown patch subcommand "${sub}".`,
          hint: 'Use `storyboard-os patch propose` or `storyboard-os patch apply`.',
          exitCode: EXIT_CODES.USAGE_OR_POLICY,
        });
      }

      case 'compass': {
        let inlineSchemasTopN: number | undefined;
        if (opts['inline-schemas'] !== undefined) {
          if (!/^\d+$/.test(opts['inline-schemas'])) {
            throw new StoryboardCliError({
              code: 'CLI_INVALID_OPTION',
              message: `Invalid --inline-schemas "${opts['inline-schemas']}".`,
              hint: 'Pass an integer between 0 and 10.',
              exitCode: EXIT_CODES.USAGE_OR_POLICY,
            });
          }
          inlineSchemasTopN = Number.parseInt(opts['inline-schemas'], 10);
        }
        const res = runCompass(sandbox, {
          mode: opts.mode as CompassMode | undefined,
          servers: opts.servers !== undefined ? opts.servers.split(',') : undefined,
          embedder: opts.embedder as CompassEmbedder | undefined,
          embedUrl: opts['embed-url'],
          embedModel: opts['embed-model'],
          inlineSchemasTopN,
          mcpWorkspace: opts['mcp-workspace'],
          mcpAllowWrite: Boolean(opts['mcp-allow-write']),
          mcpAllowOverwrite: Boolean(opts['mcp-allow-overwrite']),
          local: Boolean(opts.local),
          outPath: opts.out,
          client: opts.client as CompassClient | undefined,
          runner: opts.runner as CompassRunner | undefined,
          write: writeOpts,
        });
        if (jsonMode) {
          stdoutChunks.push(JSON.stringify(res, null, 2));
        } else if (res.clientConfig) {
          stdoutChunks.push(JSON.stringify(res.clientConfig, null, 2));
        } else if (res.writtenPath) {
          stdoutChunks.push(
            `Wrote Tool Compass config (${res.servers.join(', ')}) to ${res.writtenPath}`,
          );
        } else {
          stdoutChunks.push(JSON.stringify(res.config, null, 2));
        }
        return { exitCode: EXIT_CODES.OK, stdout: `${stdoutChunks.join('\n')}\n`, stderr: stderrChunks.join('\n') };
      }

      default:
        throw new StoryboardCliError({
          code: 'CLI_UNKNOWN_COMMAND',
          message: `Unknown command "${cmd}".`,
          hint: 'Run `storyboard-os --help` to see all 10 commands.',
          exitCode: EXIT_CODES.USAGE_OR_POLICY,
        });
    }
  } catch (err) {
    // Convert node:util parseArgs TypeError (unknown option) cleanly into exit code 2
    const cliErr =
      err instanceof TypeError && err.message.toLowerCase().includes('option')
        ? new StoryboardCliError({
            code: 'CLI_INVALID_OPTION',
            message: err.message,
            hint: 'Run `storyboard-os --help` for valid options.',
            exitCode: EXIT_CODES.USAGE_OR_POLICY,
            cause: err,
          })
        : toCliError(err);

    const payload = cliErr.toJSON(debugMode);
    if (jsonMode) {
      stdoutChunks.push(JSON.stringify({ ok: false, error: payload }, null, 2));
    } else {
      stderrChunks.push(`Error [${payload.code}]: ${payload.message}`);
      stderrChunks.push(`Hint: ${payload.hint}`);
      if (debugMode && payload.stack) stderrChunks.push(payload.stack);
    }

    return {
      exitCode: cliErr.exitCode,
      stdout: stdoutChunks.length > 0 ? `${stdoutChunks.join('\n')}\n` : '',
      stderr: stderrChunks.length > 0 ? `${stderrChunks.join('\n')}\n` : '',
    };
  }
}

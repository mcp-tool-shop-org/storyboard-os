// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import {
  EXIT_CODES,
  SidecarLogger,
  VERSION,
  WorkspaceSandbox,
  parseLogLevel,
  readCanonicalSchemaText,
  redactSecrets,
  runCli,
  runCompile,
  runInit,
  runInspect,
  runPatchApply,
  runPatchPropose,
} from './index';

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-sidecar-test-'));
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('@storyboard-os/sidecar CLI (all 9 commands × 4 verticals)', () => {
  it('supports --version, --help, secret redaction, and logger levels cleanly', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(runCli(['--version'], workDir)).toMatchObject({ exitCode: 0, stdout: `${VERSION}\n` });
    expect(runCli(['--version', '--json'], workDir).exitCode).toBe(0);
    expect(runCli(['--help'], workDir).stdout).toContain('storyboard-os');
    expect(runCli(['--help', '--json'], workDir).exitCode).toBe(0);

    expect(parseLogLevel('verbose')).toBe('verbose');
    expect(parseLogLevel('bogus')).toBe('normal');

    const lines: string[] = [];
    const logger = new SidecarLogger('debug', l => lines.push(l));
    logger.info('Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig');
    logger.verbose('ghp_1234567890abcdef');
    logger.debug('password=supersecret token=abc1234567');
    logger.error('npm_secretToken999');
    expect(lines.join('\n')).not.toContain('eyJhbGci');
    expect(lines.join('\n')).not.toContain('ghp_123456');
    expect(lines.join('\n')).not.toContain('supersecret');
    expect(lines.join('\n')).not.toContain('npm_secret');
    expect(redactSecrets('clean text')).toBe('clean text');

    const silentLines: string[] = [];
    const silent = new SidecarLogger('silent', l => silentLines.push(l));
    silent.info('ignored');
    silent.error('ignored');
    expect(silentLines).toEqual([]);
  });

  it('runs init → inspect → validate → signals → handoff → compile across all 4 verticals', () => {
    const cases: Array<{
      domain: 'rpg' | 'marketing' | 'cinematic' | 'screenplay';
      template: string;
      targets: string[];
    }> = [
      { domain: 'rpg', template: 'quest_flow', targets: ['godot-tres', 'world-forge'] },
      { domain: 'marketing', template: 'product_launch', targets: ['tasks-json', 'tasks-csv'] },
      { domain: 'cinematic', template: 'trailer_flow', targets: ['unreal-sequencer', 'otio', 'godot-resources'] },
      { domain: 'screenplay', template: 'three_act_feature', targets: ['fountain', 'fdx'] },
    ];

    for (const c of cases) {
      const packRel = `${c.domain}.storyboard.json`;
      const handoffRel = `${c.domain}.handoff.json`;
      const mdRel = `${c.domain}.brief.md`;

      // Read-only by default refuses init write (exit code 2)
      const refused = runCli(
        ['init', '--domain', c.domain, '--template', c.template, '--title', `Test ${c.domain}`, '--out', packRel, '--json'],
        workDir,
      );
      expect(refused.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(refused.stdout).error.code).toBe('CLI_WRITE_DISABLED');

      // Explicit --allow-write succeeds
      const initRes = runCli(
        ['init', '--domain', c.domain, '--template', c.template, '--title', `Test ${c.domain}`, '--out', packRel, '--allow-write', '--json'],
        workDir,
      );
      expect(initRes.exitCode).toBe(0);

      // Overwrite without --allow-overwrite is refused (exit code 2)
      const overwriteRefused = runCli(
        ['init', '--domain', c.domain, '--template', c.template, '--title', `Test ${c.domain}`, '--out', packRel, '--allow-write', '--json'],
        workDir,
      );
      expect(overwriteRefused.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
      expect(JSON.parse(overwriteRefused.stdout).error.code).toBe('CLI_OVERWRITE_REFUSED');

      // inspect, validate, signals
      const insp = runCli(['inspect', packRel, '--json'], workDir);
      expect(insp.exitCode).toBe(0);
      expect(JSON.parse(insp.stdout).domain).toBe(c.domain);
      expect(runCli(['inspect', packRel], workDir).exitCode).toBe(0);

      const val = runCli(['validate', packRel, '--json'], workDir);
      expect(val.exitCode).toBe(0);
      expect(JSON.parse(val.stdout).valid).toBe(true);
      expect(runCli(['validate', packRel], workDir).exitCode).toBe(0);

      const sig = runCli(['signals', packRel, '--json'], workDir);
      expect(sig.exitCode).toBe(0);
      expect(JSON.parse(sig.stdout).domain).toBe(c.domain);

      // handoff JSON + Markdown
      const hoJson = runCli(['handoff', packRel, '--out', handoffRel, '--allow-write', '--json'], workDir);
      expect(hoJson.exitCode).toBe(0);
      const hoMd = runCli(['handoff', packRel, '--format', 'markdown', '--out', mdRel, '--allow-write'], workDir);
      expect(hoMd.exitCode).toBe(0);

      // Compiling the Project Pack directly MUST fail with COMPILE_WRONG_ARTIFACT_KIND (C4)
      const c4Fail = runCli(['compile', packRel, '--domain', c.domain, '--target', c.targets[0], '--json'], workDir);
      expect(c4Fail.exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
      expect(JSON.parse(c4Fail.stdout).error.code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

      // Compiling the exported C4 Handoff JSON succeeds for every target!
      for (const target of c.targets) {
        const outFile = `${c.domain}.${target}.out`;
        const comp = runCli(
          ['compile', handoffRel, '--domain', c.domain, '--target', target, '--out', outFile, '--allow-write', '--json'],
          workDir,
        );
        expect(comp.exitCode).toBe(0);
        expect(JSON.parse(comp.stdout).target).toBe(target);
      }
    }
  });

  it('runs diff, patch propose (C3 2..4 contrastive variants), and patch apply with basePackDigest optimistic lock', () => {
    const sandbox = new WorkspaceSandbox(workDir);
    runInit(sandbox, {
      domain: 'screenplay',
      templateId: 'short_film_character_study',
      title: 'Two Notes',
      outPath: 'v1.storyboard.json',
      write: { allowWrite: true },
    });

    const inspect1 = runInspect(sandbox, 'v1.storyboard.json');
    const packRaw = sandbox.readJsonFile('v1.storyboard.json') as {
      project: { storyboard: { frames: Array<{ id: string }> } };
    };
    const firstId = packRaw.project.storyboard.frames[0].id;

    // Write valid 2-variant contrastive specification
    const variantsSpec = [
      {
        variantId: 'var-a',
        label: 'Sharper Opening Title',
        rationale: 'Makes opening beat immediately actionable.',
        tradeOffs: 'Slightly shorter title.',
        operations: [{ op: 'update_frame_meta', frameId: firstId, title: 'Opening: Flat Middle C' }],
      },
      {
        variantId: 'var-b',
        label: 'Add Opening Beat Copy',
        rationale: 'Adds an extra visual beat right after opening.',
        tradeOffs: 'Increases total page count.',
        operations: [{ op: 'duplicate_frame', sourceId: firstId, newId: 'scn-extra-opening' }],
      },
    ];
    writeFileSync(join(workDir, 'variants.json'), JSON.stringify(variantsSpec), 'utf8');

    const proposed = runCli(
      ['patch', 'propose', 'v1.storyboard.json', '--variants', 'variants.json', '--out', 'proposal.storyboard-patch.json', '--allow-write', '--json'],
      workDir,
    );
    expect(proposed.exitCode).toBe(0);
    const propJson = JSON.parse(proposed.stdout);
    expect(propJson.proposal.basePackDigest).toBe(inspect1.digest);
    expect(propJson.proposal.variants).toHaveLength(2);
    expect(propJson.proposal.variants[0].simulation.resultBoardDigest).not.toBe(
      propJson.proposal.variants[1].simulation.resultBoardDigest,
    );

    // Apply var-b → v2.storyboard.json
    const applied = runCli(
      ['patch', 'apply', 'v1.storyboard.json', 'proposal.storyboard-patch.json', '--variant', 'var-b', '--out', 'v2.storyboard.json', '--allow-write', '--json'],
      workDir,
    );
    expect(applied.exitCode).toBe(0);
    const applyJson = JSON.parse(applied.stdout);
    expect(applyJson.digestBefore).toBe(inspect1.digest);
    expect(applyJson.digestAfter).not.toBe(inspect1.digest);

    // diff v1 vs v2 detects the newly added duplicated frame
    const diffRes = runCli(['diff', 'v1.storyboard.json', 'v2.storyboard.json', '--json'], workDir);
    expect(diffRes.exitCode).toBe(0);
    const diffJson = JSON.parse(diffRes.stdout);
    expect(diffJson.identical).toBe(false);
    expect(diffJson.addedFrameIds).toEqual(['scn-extra-opening']);
    expect(runCli(['diff', 'v1.storyboard.json', 'v1.storyboard.json'], workDir).stdout).toContain('IDENTICAL');

    // Optimistic lock refuses applying stale proposal against v2 unless --force is passed
    const stale = runCli(
      ['patch', 'apply', 'v2.storyboard.json', 'proposal.storyboard-patch.json', '--variant', 'var-a', '--json'],
      workDir,
    );
    expect(stale.exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    expect(JSON.parse(stale.stdout).error.code).toBe('PATCH_STALE_BASE_DIGEST');

    const forced = runPatchApply(sandbox, 'v2.storyboard.json', 'proposal.storyboard-patch.json', {
      variantId: 'var-a',
      force: true,
    });
    expect(forced.valid).toBe(true);
  });

  it('handles unknown commands, invalid options, missing args, invalid boards, and cinematic sequence errors with deterministic exit codes', () => {
    expect(runCli(['bogus'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['--not-a-real-flag'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['inspect'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['patch', 'bogus'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['init', '--domain', 'bad', '--template', 'x', '--title', 't', '--out', 'a.json', '--allow-write'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['init', '--domain', 'rpg', '--template', 'nonexistent', '--title', 't', '--out', 'a.json', '--allow-write'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);

    // Invalid JSON file -> exit code 1
    writeFileSync(join(workDir, 'broken.json'), '{not json', 'utf8');
    expect(runCli(['inspect', 'broken.json', '--json'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);

    // Unsupported compile target -> exit code 2
    const sandbox = new WorkspaceSandbox(workDir);
    writeFileSync(join(workDir, 'dummy.json'), JSON.stringify({ formatVersion: 1 }), 'utf8');
    expect(() =>
      runCompile(sandbox, 'dummy.json', { domain: 'rpg', target: 'fountain' }),
    ).toThrow(/not supported/);
    expect(() =>
      runCompile(sandbox, 'dummy.json', { domain: 'cinematic', target: 'otio' }),
    ).toThrow(/formatVersion/);

    // Invalid domain board returns exit code 1 from validate
    runInit(sandbox, {
      domain: 'screenplay',
      templateId: 'tv_pilot_cold_open',
      title: 'Broken Script',
      outPath: 'bad-script.storyboard.json',
      write: { allowWrite: true },
    });
    const pack = sandbox.readJsonFile('bad-script.storyboard.json') as {
      project: { storyboard: { frames: Array<{ content: { slugline?: string } }> } };
    };
    pack.project.storyboard.frames[0].content.slugline = ''; // breaks SCREENPLAY_MISSING_SLUGLINE
    writeFileSync(join(workDir, 'bad-script.storyboard.json'), JSON.stringify(pack), 'utf8');
    const badVal = runCli(['validate', 'bad-script.storyboard.json'], workDir);
    expect(badVal.exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    expect(badVal.stdout).toContain('INVALID');

    // Cinematic missing sequence id -> exit code 2
    runInit(sandbox, {
      domain: 'cinematic',
      templateId: 'trailer_flow',
      title: 'Reel',
      outPath: 'cine.storyboard.json',
      write: { allowWrite: true },
    });
    expect(runCli(['inspect', 'cine.storyboard.json', '--seq', 'does-not-exist'], workDir).exitCode).toBe(
      EXIT_CODES.USAGE_OR_POLICY,
    );

    // Patch propose with C3 / C2 errors throws structured errors
    expect(() =>
      runPatchPropose(sandbox, 'cine.storyboard.json', {
        variants: [],
      }),
    ).toThrow(/contrastive/i);

    // Directory instead of file rejected cleanly
    mkdirSync(join(workDir, 'subdir'));
    expect(runCli(['inspect', 'subdir'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
  });

  it('covers error branches across extractPackContext, diff, compile targets, patch apply, and non-JSON CLI formatting', () => {
    const sandbox = new WorkspaceSandbox(workDir);

    // Non-pack / corrupt pack shapes
    writeFileSync(join(workDir, 'not-pack.json'), JSON.stringify({ hello: 1 }), 'utf8');
    expect(runCli(['inspect', 'not-pack.json'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    writeFileSync(join(workDir, 'no-proj.json'), JSON.stringify({ kind: 'storyboard-project-pack', domain: 'rpg', schemaVersion: 1, project: {} }), 'utf8');
    expect(runCli(['inspect', 'no-proj.json'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    writeFileSync(join(workDir, 'no-sb.json'), JSON.stringify({ kind: 'storyboard-project-pack', domain: 'rpg', schemaVersion: 1, project: { id: 'p', title: 't', createdAt: 'a', updatedAt: 'b' } }), 'utf8');
    expect(runCli(['inspect', 'no-sb.json'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    writeFileSync(join(workDir, 'empty-cine.json'), JSON.stringify({ kind: 'storyboard-project-pack', domain: 'cinematic', schemaVersion: 1, project: { id: 'p', title: 't', createdAt: 'a', updatedAt: 'b', storyboards: [], reelSequenceIds: [] } }), 'utf8');
    expect(runCli(['inspect', 'empty-cine.json'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);

    // Init error paths + missing option + debug stack trace
    expect(runCli(['init', '--domain', 'rpg', '--template', 'quest_flow', '--title', '   ', '--out', 'x.json', '--allow-write'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['init', '--domain', 'rpg', '--debug'], workDir).stderr).toContain('Error [CLI_MISSING_OPTION]');

    // Cross-domain diff + modified/removed frames & connections diff
    runInit(sandbox, { domain: 'rpg', templateId: 'quest_flow', title: 'RPG A', outPath: 'rpg-a.json', write: { allowWrite: true } });
    runInit(sandbox, { domain: 'marketing', templateId: 'product_launch', title: 'MKT', outPath: 'mkt.json', write: { allowWrite: true } });
    expect(runCli(['diff', 'rpg-a.json', 'mkt.json'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);

    const rpgPack = sandbox.readJsonFile('rpg-a.json') as {
      project: { storyboard: { frames: Array<{ id: string; title: string }>; connections: Array<{ id: string; fromFrameId: string; toFrameId: string; type: string; label?: string }> } };
    };
    const rpgModified = JSON.parse(JSON.stringify(rpgPack)) as typeof rpgPack;
    rpgModified.project.storyboard.frames[0].title = 'Modified Hook';
    rpgModified.project.storyboard.frames.pop();
    rpgModified.project.storyboard.connections[0].label = 'Changed label';
    rpgModified.project.storyboard.connections.pop();
    rpgModified.project.storyboard.connections.push({
      id: 'c-new',
      fromFrameId: rpgModified.project.storyboard.frames[0].id,
      toFrameId: rpgModified.project.storyboard.frames[2].id,
      type: 'optional',
    });
    writeFileSync(join(workDir, 'rpg-b.json'), JSON.stringify(rpgModified), 'utf8');
    const diffTxt = runCli(['diff', 'rpg-a.json', 'rpg-b.json'], workDir);
    expect(diffTxt.exitCode).toBe(0);
    expect(diffTxt.stdout).toContain('DIFF (rpg)');

    // Handoff to stdout (json & markdown) + compile to stdout + invalid handoff failures for all 8 targets
    expect(runCli(['handoff', 'rpg-a.json'], workDir).exitCode).toBe(0);
    expect(runCli(['handoff', 'rpg-a.json', '--format', 'markdown'], workDir).exitCode).toBe(0);
    const badHandoff = 'bad-handoff.json';
    writeFileSync(join(workDir, badHandoff), JSON.stringify({ formatVersion: 1, bad: true }), 'utf8');
    for (const [domain, target] of [
      ['rpg', 'godot-tres'],
      ['rpg', 'world-forge'],
      ['marketing', 'tasks-json'],
      ['marketing', 'tasks-csv'],
      ['cinematic', 'unreal-sequencer'],
      ['cinematic', 'godot-resources'],
      ['screenplay', 'fountain'],
      ['screenplay', 'fdx'],
    ] as const) {
      expect(runCli(['compile', badHandoff, '--domain', domain, '--target', target], workDir).exitCode).toBe(
        EXIT_CODES.VALIDATION_ERROR,
      );
    }

    // Valid handoff compile directly to stdout (no --out)
    runCli(['handoff', 'rpg-a.json', '--out', 'rpg-ho.json', '--allow-write'], workDir);
    expect(runCli(['compile', 'rpg-ho.json', '--domain', 'rpg', '--target', 'godot-tres'], workDir).stdout).toContain('[gd_resource');

    // Cinematic patch propose (wrapped { variants: [...] }) + plain text output + patch apply onto cinematic pack
    runInit(sandbox, { domain: 'cinematic', templateId: 'trailer_flow', title: 'Cine', outPath: 'cine-p.json', write: { allowWrite: true } });
    const cinePack = sandbox.readJsonFile('cine-p.json') as {
      project: { storyboards: Array<{ frames: Array<{ id: string }> }> };
    };
    const shot0 = cinePack.project.storyboards[0].frames[0].id;
    writeFileSync(
      join(workDir, 'cine-vars.json'),
      JSON.stringify({
        variants: [
          {
            variantId: 'opt-1',
            label: 'Tighten Shot 1',
            rationale: 'Crisper beat.',
            tradeOffs: 'Shorter title.',
            operations: [{ op: 'update_frame_meta', frameId: shot0, title: 'Shot 1 Tight' }],
          },
          {
            variantId: 'opt-2',
            label: 'Duplicate Shot 1',
            rationale: 'Add breathing room.',
            tradeOffs: 'Adds 1 shot.',
            operations: [{ op: 'duplicate_frame', sourceId: shot0, newId: 'shot-dup-1' }],
          },
        ],
      }),
      'utf8',
    );

    // Propose to stdout + propose to file (plain text)
    expect(runCli(['patch', 'propose', 'cine-p.json', '--variants', 'cine-vars.json'], workDir).exitCode).toBe(0);
    const propPlain = runCli(
      ['patch', 'propose', 'cine-p.json', '--variants', 'cine-vars.json', '--note', 'Review me', '--out', 'cine.patch.json', '--allow-write'],
      workDir,
    );
    expect(propPlain.exitCode).toBe(0);
    expect(propPlain.stdout).toContain('Wrote C3 contrastive patch proposal');

    // Patch apply: plain text with --out + stdout dry-run + error paths (unknown variant, domain mismatch, bad patch, invalid board result)
    const applyPlain = runCli(
      ['patch', 'apply', 'cine-p.json', 'cine.patch.json', '--variant', 'opt-1', '--out', 'cine-p2.json', '--allow-write'],
      workDir,
    );
    expect(applyPlain.exitCode).toBe(0);
    expect(applyPlain.stdout).toContain('Applied variant');
    expect(runCli(['patch', 'apply', 'cine-p.json', 'cine.patch.json', '--variant', 'opt-1'], workDir).exitCode).toBe(0);
    expect(runCli(['patch', 'apply', 'cine-p.json', 'cine.patch.json', '--variant', 'nope'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(runCli(['patch', 'apply', 'rpg-a.json', 'cine.patch.json', '--variant', 'opt-1'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    expect(runCli(['patch', 'apply', 'cine-p.json', 'not-pack.json', '--variant', 'opt-1'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);

    // Patch proposal with invalid resulting board (clears required shot field) rejected on apply
    writeFileSync(
      join(workDir, 'bad-result-vars.json'),
      JSON.stringify([
        {
          variantId: 'break-board',
          label: 'Clear visualDescription',
          rationale: 'Test invalid board catch.',
          tradeOffs: 'Breaks validation.',
          operations: [{ op: 'update_frame_content', frameId: shot0, patch: { visualDescription: '' } }],
        },
        {
          variantId: 'safe-alt',
          label: 'Safe Alt',
          rationale: 'Keeps valid.',
          tradeOffs: 'None.',
          operations: [{ op: 'update_frame_meta', frameId: shot0, title: 'Valid Alt' }],
        },
      ]),
      'utf8',
    );
    runCli(['patch', 'propose', 'cine-p.json', '--variants', 'bad-result-vars.json', '--out', 'bad-res.patch.json', '--allow-write'], workDir);
    const badResApply = runCli(['patch', 'apply', 'cine-p.json', 'bad-res.patch.json', '--variant', 'break-board', '--json'], workDir);
    expect(badResApply.exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);
    expect(JSON.parse(badResApply.stdout).error.code).toBe('PATCH_RESULT_INVALID_BOARD');

    // Invalid envelope in propose (missing label)
    writeFileSync(
      join(workDir, 'bad-env-vars.json'),
      JSON.stringify([
        { variantId: 'a', label: '', rationale: 'r', tradeOffs: 't', operations: [{ op: 'update_frame_meta', frameId: shot0, title: 'A' }] },
        { variantId: 'b', label: 'B', rationale: 'r', tradeOffs: 't', operations: [{ op: 'update_frame_meta', frameId: shot0, title: 'B' }] },
      ]),
      'utf8',
    );
    expect(runCli(['patch', 'propose', 'cine-p.json', '--variants', 'bad-env-vars.json'], workDir).exitCode).toBe(EXIT_CODES.VALIDATION_ERROR);

    // Subgraph inspection via CLI (`--focus`, `--hops`, `--status`, `--traversal`) + unpositioned `add_frame` hydration in `patch propose`
    const rpgFirstId = rpgPack.project.storyboard.frames[0].id;
    const subPlain = runCli(['inspect', 'rpg-a.json', '--focus', rpgFirstId, '--hops', '2'], workDir);
    expect(subPlain.exitCode).toBe(EXIT_CODES.OK);
    expect(subPlain.stdout).toContain('SUBGRAPH (rpg)');

    const subJson = runCli(
      ['inspect', 'rpg-a.json', '--focus', rpgFirstId, '--hops', '1', '--status', 'ready,partial,draft,blocked', '--traversal', 'undirected', '--max-frames', '5', '--json'],
      workDir,
    );
    expect(subJson.exitCode).toBe(EXIT_CODES.OK);
    expect(JSON.parse(subJson.stdout).focusFrameIds).toEqual([rpgFirstId]);
    expect(runCli(['inspect', 'rpg-a.json', '--focus', rpgFirstId, '--hops', '9'], workDir).exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);

    // Unpositioned add_frame + personaId / stanceLabel in patch propose
    writeFileSync(
      join(workDir, 'auto-layout-vars.json'),
      JSON.stringify([
        {
          variantId: 'dramaturg-a',
          label: 'Insert Tavern Rumor Beat',
          rationale: 'Anchors player motivation early.',
          tradeOffs: 'Adds 1 optional beat.',
          personaId: 'quest-architect',
          stanceLabel: 'Motivation Hook',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'beat-rumor-hook',
                type: 'npc_beat',
                title: 'Tavern Rumor',
                summary: 'Innkeeper warns of vanished courier.',
              },
            },
            {
              op: 'add_connection',
              connection: {
                id: 'c-hook-rumor',
                fromFrameId: rpgFirstId,
                toFrameId: 'beat-rumor-hook',
                type: 'optional',
              },
            },
          ],
        },
        {
          variantId: 'dramaturg-b',
          label: 'Insert Grimdark Ambush',
          rationale: 'Raises immediate survival stakes.',
          tradeOffs: 'Higher early difficulty.',
          personaId: 'grimdark-lorekeeper',
          stanceLabel: 'Lethal Escalation',
          operations: [
            {
              op: 'add_frame',
              frame: {
                id: 'beat-ambush',
                type: 'encounter',
                title: 'Roadside Ambush',
                summary: 'Scavengers block the bridge.',
              },
            },
          ],
        },
      ]),
      'utf8',
    );
    const autoProp = runCli(
      ['patch', 'propose', 'rpg-a.json', '--variants', 'auto-layout-vars.json', '--json'],
      workDir,
    );
    expect(autoProp.exitCode).toBe(EXIT_CODES.OK);
    const parsedAutoProp = JSON.parse(autoProp.stdout);
    expect(parsedAutoProp.variants[0].personaId).toBe('quest-architect');
    expect(parsedAutoProp.variants[0].operations[0].frame.position.x).toBeTypeOf('number');
  });

  it('resolves project-campaign-handoff canonical schema and matches CLI marketing handoff $schema (77732d7a)', () => {
    const schemaText = readCanonicalSchemaText('project-campaign-handoff');
    expect(schemaText).not.toBeNull();
    const schema = JSON.parse(schemaText!) as {
      $schema: string;
      $id: string;
      required: string[];
      additionalProperties: boolean;
    };
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(
      expect.arrayContaining(['$schema', 'formatVersion', 'projectId', 'projectTitle', 'progress', 'beats']),
    );

    const init = runCli(
      ['init', '--domain', 'marketing', '--template', 'product_launch', '--title', 'Launch 2026', '--out', 'mkt.storyboard.json', '--allow-write', '--json'],
      workDir,
    );
    expect(init.exitCode).toBe(EXIT_CODES.OK);

    const ho = runCli(['handoff', 'mkt.storyboard.json'], workDir);
    expect(ho.exitCode).toBe(EXIT_CODES.OK);
    const handoffObj = JSON.parse(ho.stdout) as { $schema: string; projectId: string; beats: Array<Record<string, unknown>> };
    expect(handoffObj.$schema).toBe(schema.$id);
    expect(handoffObj.projectId).toBeTruthy();
    expect(handoffObj.beats[0]).toHaveProperty('checklistProgress');
    expect(handoffObj.beats[0]).toHaveProperty('testCriteriaProgress');
  });
});

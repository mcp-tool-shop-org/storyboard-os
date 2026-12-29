// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-domain / handoff.test.ts ──────────────────────────────────────

import { describe, it, expect } from 'vitest';
import { statusLabels } from '@storyboard-os/core';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    generateCampaignHandoff,
    generateCampaignMarkdown,
    generateProjectCampaignHandoff,
    generateProjectCampaignMarkdown,
    validateCampaignHandoff,
    validateProjectCampaignHandoff,
    CAMPAIGN_HANDOFF_SCHEMA_ID,
    PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID,
    HANDOFF_FORMAT_VERSION,
} from './handoff';
import { gateCampaignHandoff } from './compileGate';
import { LAUNCH_READINESS_LABELS } from './launchReadiness';
import { MARKETING_TEMPLATES, createCampaignFromTemplate } from './templates';
import { launchRpgStoryboardCampaign } from './demo-campaign';
import { createCampaignProject, setChecklistItemComplete, updateFrameContent } from './project';
import type { Storyboard, StoryboardFrame, MarketingFrameContent } from './schema';

function makeFrame(
    id: string,
    type: string,
    content: Partial<MarketingFrameContent> = {},
): StoryboardFrame {
    return {
        id,
        type: type as any,
        title: `Frame ${id}`,
        summary: `Summary for ${id}`,
        position: { x: 0, y: 0 },
        size: { width: 260, height: 160 },
        content: content as MarketingFrameContent,
        annotations: [],
    };
}

describe('generateCampaignHandoff', () => {
    it('returns handoff with correct metadata', () => {
        const storyboard: Storyboard = {
            id: 'test-sb',
            title: 'Test Campaign',
            description: 'A test',
            frames: [makeFrame('f1', 'audience', { objective: 'test' })],
            connections: [],
        };
        const handoff = generateCampaignHandoff(storyboard);
        expect(handoff.id).toBe('test-sb');
        expect(handoff.title).toBe('Test Campaign');
        expect(handoff.generatedAt).toBeDefined();
    });

    it('stamps formatVersion: 1 for downstream importers (PR-004)', () => {
        const storyboard: Storyboard = {
            id: 'v', title: 'V', frames: [makeFrame('f1', 'audience')], connections: [],
        };
        expect(generateCampaignHandoff(storyboard).formatVersion).toBe(1);
    });

    it('stamps $schema and a launch object (F-359ea7ff, F-ed056938)', () => {
        const storyboard: Storyboard = {
            id: 'v', title: 'V', frames: [makeFrame('f1', 'audience')], connections: [],
        };
        const handoff = generateCampaignHandoff(storyboard);
        expect(handoff.$schema).toBe(CAMPAIGN_HANDOFF_SCHEMA_ID);
        expect(handoff.launch.level).toBeTruthy();
        expect(typeof handoff.launch.summary).toBe('string');
        expect(Array.isArray(handoff.launch.criticalPathFrameIds)).toBe(true);
        expect(Array.isArray(handoff.launch.approvalGateFrameIds)).toBe(true);
        expect(Array.isArray(handoff.launch.missingMeasurementFrameIds)).toBe(true);
        expect(Array.isArray(handoff.launch.openLoopFrameIds)).toBe(true);
        expect(validateCampaignHandoff(handoff).valid).toBe(true);
    });

    it('returns beats in topological order', () => {
        const storyboard: Storyboard = {
            id: 'test',
            title: 'Test',
            frames: [
                makeFrame('c', 'measurement'),
                makeFrame('a', 'audience'),
                makeFrame('b', 'message', { messageClaim: 'claim' }),
            ],
            connections: [
                { id: 'conn-1', fromFrameId: 'a', toFrameId: 'b', type: 'sequence' },
                { id: 'conn-2', fromFrameId: 'b', toFrameId: 'c', type: 'sequence' },
            ],
        };
        const handoff = generateCampaignHandoff(storyboard);
        const order = handoff.beats.map(b => b.id);
        expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
        expect(order.indexOf('b')).toBeLessThan(order.indexOf('c'));
    });

    it('reports blocked frames', () => {
        const storyboard: Storyboard = {
            id: 'test',
            title: 'Test',
            frames: [
                makeFrame('conv', 'conversion', {}), // missing conversionGoal
            ],
            connections: [],
        };
        const handoff = generateCampaignHandoff(storyboard);
        expect(handoff.blockedIds).toContain('conv');
    });

    it('reports outgoing branches', () => {
        const storyboard: Storyboard = {
            id: 'test',
            title: 'Test',
            frames: [
                makeFrame('a', 'audience'),
                makeFrame('b', 'message', { messageClaim: 'x' }),
            ],
            connections: [
                { id: 'c1', fromFrameId: 'a', toFrameId: 'b', type: 'sequence' },
            ],
        };
        const handoff = generateCampaignHandoff(storyboard);
        const beatA = handoff.beats.find(b => b.id === 'a')!;
        expect(beatA.outgoingBranches).toHaveLength(1);
        expect(beatA.outgoingBranches[0].toId).toBe('b');
    });

    it('reports incoming connections', () => {
        const storyboard: Storyboard = {
            id: 'test',
            title: 'Test',
            frames: [
                makeFrame('a', 'audience'),
                makeFrame('b', 'message', { messageClaim: 'x' }),
            ],
            connections: [
                { id: 'c1', fromFrameId: 'a', toFrameId: 'b', type: 'sequence' },
            ],
        };
        const handoff = generateCampaignHandoff(storyboard);
        const beatB = handoff.beats.find(b => b.id === 'b')!;
        expect(beatB.incomingFromIds).toContain('a');
    });

    it('works on the demo campaign', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        expect(handoff.beats.length).toBe(8);
        expect(handoff.title).toContain('rpg-storyboard');
    });

    it('copies frame.annotations onto CampaignHandoffBeat (F-2cdce1c8)', () => {
        const frame = makeFrame('gate', 'approval', { approvalRequirements: ['Legal sign-off'] });
        frame.annotations = [
            { id: 'ann-1', type: 'legal_constraint', text: 'Do not claim production-ready.' },
        ];
        const beat = generateCampaignHandoff({
            id: 'ann', title: 'Ann', frames: [frame], connections: [],
        }).beats[0];
        expect(beat.annotations).toEqual([
            { type: 'legal_constraint', text: 'Do not claim production-ready.' },
        ]);
    });

    it('copies conversionEvent and measurementEvents onto the beat (F-684f138c)', () => {
        const frame = makeFrame('conv', 'conversion', {
            conversionGoal: 'Signup',
            conversionEvent: { id: 'signup_complete', name: 'Signup complete' },
            metrics: ['Weekly trials'],
            measurementEvents: [
                { id: 'weekly_trials', name: 'Weekly trials', source: 'product' },
            ],
        });
        const beat = generateCampaignHandoff({
            id: 'ev', title: 'Ev', frames: [frame], connections: [],
        }).beats[0];
        expect(beat.conversionEvent).toEqual({ id: 'signup_complete', name: 'Signup complete' });
        expect(beat.measurementEvents).toEqual([
            { id: 'weekly_trials', name: 'Weekly trials', source: 'product' },
        ]);
    });

    it('seeds demo approval/launch_event constraints and conversion ids', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        const approval = handoff.beats.find(b => b.id === 'launch-approval')!;
        expect(approval.annotations).toEqual([
            expect.objectContaining({
                type: 'legal_constraint',
                text: expect.stringContaining('production-ready'),
            }),
        ]);
        const launch = handoff.beats.find(b => b.id === 'launch-announcement')!;
        expect(launch.annotations.some(a => a.type === 'brand_guideline')).toBe(true);
        const conversion = handoff.beats.find(b => b.id === 'launch-conversion')!;
        expect(conversion.conversionEvent?.id).toBe('github_star_or_clone');
        const measurement = handoff.beats.find(b => b.id === 'launch-measurement')!;
        expect(measurement.measurementEvents?.some(e => e.id === 'npm_installs')).toBe(true);
    });
});

describe('generateCampaignMarkdown', () => {
    it('renders markdown with title and readiness table', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        const md = generateCampaignMarkdown(handoff);
        expect(md).toContain('# Campaign Implementation Brief');
        expect(md).toContain('## Readiness');
        expect(md).toContain(`| ${statusLabels.ready} |`);
        expect(md).toContain(`| ${statusLabels.partial} |`);
        expect(md).toContain(`| ${statusLabels.draft} |`);
        expect(md).toContain(`| ${statusLabels.blocked} |`);
        expect(md).not.toContain('| Ready |');
    });

    it('renders a Launch section matching the board badge (F-ed056938)', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        const md = generateCampaignMarkdown(handoff);
        expect(md).toContain('## Launch');
        expect(md).toContain(`**${LAUNCH_READINESS_LABELS[handoff.launch.level]}** — ${handoff.launch.summary}`);
        expect(md).toContain('Critical path:');
        expect(md).toContain('Approval gates:');
        expect(md).toContain('Missing measurement:');
        expect(md).toContain('Open loops:');
    });

    it('includes beat sections', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        const md = generateCampaignMarkdown(handoff);
        expect(md).toContain('## Campaign Beats');
        expect(md).toContain('### RPG Game Designers & Writers');
    });

    it('includes implementation checklist items', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        const md = generateCampaignMarkdown(handoff);
        expect(md).toContain('- [ ]');
    });

    it('emits proof points, objections handled, and owner notes when present (F-8cbc4229)', () => {
        const storyboard: Storyboard = {
            id: 'pp',
            title: 'Proof Campaign',
            frames: [
                makeFrame('msg', 'message', {
                    messageClaim: 'Ships fast',
                    proofPoints: ['Benchmarked against X'],
                    objectionsHandled: ['Too expensive → ROI calculator'],
                    ownerNotes: 'Do not promise enterprise SLA yet',
                }),
            ],
            connections: [],
        };
        const beat = generateCampaignHandoff(storyboard).beats[0];
        expect(beat.proofPoints).toEqual(['Benchmarked against X']);
        expect(beat.objectionsHandled).toEqual(['Too expensive → ROI calculator']);
        expect(beat.ownerNotes).toBe('Do not promise enterprise SLA yet');

        const md = generateCampaignMarkdown(generateCampaignHandoff(storyboard));
        expect(md).toContain('**Proof Points:**');
        expect(md).toContain('- Benchmarked against X');
        expect(md).toContain('**Objections Handled:**');
        expect(md).toContain('- Too expensive → ROI calculator');
        expect(md).toContain('**Owner Notes:**');
        expect(md).toContain('Do not promise enterprise SLA yet');
    });

    it('emits Constraints and structured outcome events (F-2cdce1c8, F-684f138c)', () => {
        const frame = makeFrame('gate', 'approval', {
            approvalRequirements: ['Legal'],
            conversionGoal: 'Signup',
            conversionEvent: { id: 'signup_complete', name: 'Signup complete' },
            metrics: ['Weekly trials'],
            measurementEvents: [
                { id: 'weekly_trials', name: 'Weekly trials', source: 'product' },
            ],
        });
        frame.annotations = [
            { id: 'ann-1', type: 'legal_constraint', text: 'Substantiate every claim.' },
        ];
        const md = generateCampaignMarkdown(generateCampaignHandoff({
            id: 'c', title: 'C', frames: [frame], connections: [],
        }));
        expect(md).toContain('**Constraints:**');
        expect(md).toContain('**Legal Constraint:**');
        expect(md).toContain('Substantiate every claim.');
        expect(md).toContain('**Conversion Event:**');
        expect(md).toContain('signup\\_complete');
        expect(md).toContain('**Measurement Events:**');
        expect(md).toContain('weekly\\_trials');
        expect(md).toContain('(product)');
        expect(md).not.toContain('legal_constraint');
    });

    it('lists only true launch blockers under ### Blocked Beats (F-1157926f)', () => {
        const storyboard: Storyboard = {
            id: 'blk',
            title: 'Blocked Campaign',
            frames: [
                makeFrame('conv', 'conversion', {
                    // blocked: no conversionGoal; also ordinary gaps + advisory
                    objective: undefined,
                    proofPoints: undefined,
                    launchDependencies: undefined,
                }),
            ],
            connections: [],
        };
        const md = generateCampaignMarkdown(generateCampaignHandoff(storyboard));
        expect(md).toContain('### Blocked Beats');
        expect(md).toMatch(/### Blocked Beats[\s\S]*?Conversion goal not defined/);
        expect(md).not.toMatch(/### Blocked Beats[\s\S]*?no_conversion_goal/);
        // Ordinary incompleteness / advisory must not appear under Blocked Beats.
        const blockedSection = md.slice(
            md.indexOf('### Blocked Beats'),
            md.indexOf('### Spec Gaps') >= 0 ? md.indexOf('### Spec Gaps') : md.indexOf('## Campaign Beats'),
        );
        expect(blockedSection).not.toContain('no_objective');
        expect(blockedSection).not.toContain('Objective not defined');
        expect(blockedSection).not.toContain('no_proof_points');
        expect(blockedSection).not.toContain('no_launch_dependencies');
        expect(md).toContain('### Spec Gaps');
        expect(md).toMatch(/### Spec Gaps[\s\S]*?Objective not defined/);
        expect(md).not.toContain('no_objective');
        expect(md).not.toContain('no_conversion_goal');
    });

    it('lists spec gaps for every beat that has them, not only blockedIds (F-5c0c80f1)', () => {
        const storyboard: Storyboard = {
            id: 'gaps',
            title: 'Gaps Campaign',
            frames: [
                makeFrame('aud', 'audience', {
                    objective: 'Reach them',
                    // no audienceSegment / states / tests / checklist → spec gaps, not blocked
                }),
            ],
            connections: [],
        };
        const md = generateCampaignMarkdown(generateCampaignHandoff(storyboard));
        expect(md).not.toContain('### Blocked Beats');
        expect(md).toContain('### Spec Gaps');
        expect(md).toContain('Audience segment not specified');
        expect(md).not.toContain('no_audience_segment');
        expect(md).toContain('**Type:** Audience');
        expect(md).not.toContain('**Type:** audience');
    });

    it('humanizes type, status, and next-step connection types (F-5c0c80f1)', () => {
        const storyboard: Storyboard = {
            id: 'human',
            title: 'Human Campaign',
            frames: [
                makeFrame('msg', 'message', { messageClaim: 'Ships' }),
                makeFrame('conv', 'conversion', { conversionGoal: 'Signup' }),
            ],
            connections: [
                { id: 'c1', fromFrameId: 'msg', toFrameId: 'conv', type: 'sequence' },
            ],
        };
        const md = generateCampaignMarkdown(generateCampaignHandoff(storyboard));
        expect(md).toContain('**Type:** Message');
        expect(md).toContain('**Type:** Conversion');
        expect(md).not.toContain('**Status:** ready');
        expect(md).not.toContain('**Status:** blocked');
        expect(md).toMatch(/\*\*Status:\*\* (SPEC|PARTIAL|DRAFT|BLOCKED)/);
        expect(md).toContain('(campaign flow)');
        expect(md).not.toContain('(sequence)');
    });
});

describe('generateProjectCampaignHandoff', () => {
    it('includes project metadata', () => {
        const project = createCampaignProject({ title: 'My Campaign', templateId: 'product_launch' });
        const handoff = generateProjectCampaignHandoff(project);
        expect(handoff.projectId).toBe(project.id);
        expect(handoff.projectTitle).toBe('My Campaign');
        expect(handoff.sourceTemplateId).toBe('product_launch');
    });

    it('stamps formatVersion: 1 for downstream importers (PR-004)', () => {
        const project = createCampaignProject({ title: 'V', templateId: 'product_launch' });
        expect(generateProjectCampaignHandoff(project).formatVersion).toBe(1);
    });

    it('includes progress summary', () => {
        let project = createCampaignProject({ title: 'X', templateId: 'product_launch' });
        const frameId = project.storyboard.frames[0].id;
        project = setChecklistItemComplete(project, frameId, 0, true);
        const handoff = generateProjectCampaignHandoff(project);
        expect(handoff.progress.doneChecklist).toBe(1);
    });

    it('includes per-beat progress', () => {
        let project = createCampaignProject({ title: 'X', templateId: 'product_launch' });
        const frameId = project.storyboard.frames[0].id;
        project = setChecklistItemComplete(project, frameId, 0, true);
        const handoff = generateProjectCampaignHandoff(project);
        const beat = handoff.beats.find(b => b.id === frameId)!;
        expect(beat.checklistProgress['0']).toBe(true);
    });
});

describe('generateProjectCampaignMarkdown', () => {
    it('renders markdown with progress markers', () => {
        let project = createCampaignProject({ title: 'X', templateId: 'product_launch' });
        const frameId = project.storyboard.frames[0].id;
        project = setChecklistItemComplete(project, frameId, 0, true);
        const handoff = generateProjectCampaignHandoff(project);
        const md = generateProjectCampaignMarkdown(handoff);
        expect(md).toContain('[x]');
        expect(md).toContain('[ ]');
        expect(md).toContain('## Progress');
    });
});

// ─── DM-001 (e) — project markdown after checklist reorder ────────────────────

describe('generateProjectCampaignMarkdown — progress follows item text (DM-001)', () => {
    it('renders [x] on the correct item text after a checklist reorder', () => {
        let project = createCampaignProject({ title: 'Reorder Campaign', templateId: 'product_launch' });
        const fid = project.storyboard.frames[0].id;
        project = updateFrameContent(project, fid, {
            implementationChecklist: ['first task', 'second task'],
        });
        project = setChecklistItemComplete(project, fid, 1, true); // 'second task' done
        project = updateFrameContent(project, fid, {
            implementationChecklist: ['second task', 'first task'], // reorder
        });
        const md = generateProjectCampaignMarkdown(generateProjectCampaignHandoff(project));
        expect(md).toContain('- [x] second task');
        expect(md).toContain('- [ ] first task');
        expect(md).not.toContain('- [x] first task');
    });
});

// ─── DM-004 — markdown escapes user text ──────────────────────────────────────

describe('DM-004 — markdown escapes user text', () => {
    const HOSTILE = '`code` <img src=x onerror=x> | pipe';

    function makeBoardWith(frame: StoryboardFrame): Storyboard {
        return { id: 'test-sb', title: 'Test Campaign', frames: [frame], connections: [] };
    }

    it('neutralizes backticks, raw HTML, and pipes in frame titles', () => {
        const frame = makeFrame('f1', 'audience', {});
        frame.title = HOSTILE;
        const md = generateCampaignMarkdown(generateCampaignHandoff(makeBoardWith(frame)));
        expect(md).not.toContain('<img');       // raw HTML inert
        expect(md).toContain('&lt;img');
        expect(md).not.toContain('`code`');     // backticks cannot open a code span
        expect(md).toContain('\\`code\\`');
        expect(md).toContain('\\|');            // pipes escaped
    });

    it('prevents heading hijack from a leading "# " in summaries', () => {
        const frame = makeFrame('f1', 'audience', {});
        frame.summary = '# Fake Heading';
        const md = generateCampaignMarkdown(generateCampaignHandoff(makeBoardWith(frame)));
        expect(md).not.toMatch(/^# Fake Heading/m);
        expect(md).toContain('\\# Fake Heading');
    });

    it('escapes the campaign title in the document heading', () => {
        const frame = makeFrame('f1', 'audience', {});
        const board = makeBoardWith(frame);
        board.title = 'Campaign <script>alert(1)</script>';
        const md = generateCampaignMarkdown(generateCampaignHandoff(board));
        expect(md).not.toContain('<script>');
        expect(md).toContain('&lt;script>');
    });

    it('escapes checklist items and message claims', () => {
        const frame = makeFrame('f1', 'message', {
            messageClaim: 'claim with `ticks` | and pipe',
            implementationChecklist: ['<img src=x onerror=x>'],
        });
        const md = generateCampaignMarkdown(generateCampaignHandoff(makeBoardWith(frame)));
        expect(md).not.toContain('<img');
        expect(md).toContain('&lt;img');
        expect(md).not.toContain('`ticks`');
    });

    it('escapes emphasis and link/image syntax (* _ [] ()) (F-a9199745)', () => {
        const frame = makeFrame('f1', 'message', {
            messageClaim: 'see *bold* and _italic_ plus [click](http://x)',
        });
        // Title containing *](http://x) must stay inert in the brief.
        frame.title = 'Beat*](http://x)';
        const md = generateCampaignMarkdown(generateCampaignHandoff(makeBoardWith(frame)));
        expect(md).toContain('\\*bold\\*');
        expect(md).toContain('\\_italic\\_');
        expect(md).toContain('\\[click\\]\\(http://x\\)');
        expect(md).toContain('Beat\\*\\]\\(http://x\\)');
        expect(md).not.toContain('*](http://x)');
    });

    it('escapes user text in the project markdown too', () => {
        let project = createCampaignProject({ title: 'T', templateId: 'product_launch' });
        const fid = project.storyboard.frames[0].id;
        project = updateFrameContent(project, fid, {
            implementationChecklist: ['<img src=x onerror=x>'],
        });
        const md = generateProjectCampaignMarkdown(generateProjectCampaignHandoff(project));
        expect(md).not.toContain('<img');
        expect(md).toContain('&lt;img');
    });
});

// ─── V3-001 — benign text round-trips unchanged (faithfulness) ────────────────
//
// The escaping tests above prove hostile input is neutralized. This guards the
// other direction: ordinary text with NO markdown-special characters must
// survive the render byte-for-byte — no stray backslashes, no &lt;, no mangling.

describe('validateCampaignHandoff (F-359ea7ff)', () => {
    const schemaPath = join(dirname(fileURLToPath(import.meta.url)), '../schema/campaign-handoff.schema.json');

    it('publishes a 2020-12 schema whose $id matches CAMPAIGN_HANDOFF_SCHEMA_ID', () => {
        const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as {
            $schema: string;
            $id: string;
            properties: { formatVersion: { const: number } };
        };
        expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
        expect(schema.$id).toBe(CAMPAIGN_HANDOFF_SCHEMA_ID);
        expect(schema.properties.formatVersion.const).toBe(HANDOFF_FORMAT_VERSION);
    });

    it('accepts generated handoffs for the demo and every template', () => {
        expect(validateCampaignHandoff(generateCampaignHandoff(launchRpgStoryboardCampaign)).valid).toBe(true);
        for (const template of MARKETING_TEMPLATES) {
            const board = createCampaignFromTemplate(template.id, { id: `gold-${template.id}`, title: template.name });
            const result = validateCampaignHandoff(generateCampaignHandoff(board));
            expect(result.valid).toBe(true);
        }
    });

    it('rejects a payload missing $schema and launch', () => {
        const handoff = generateCampaignHandoff(launchRpgStoryboardCampaign);
        const { $schema: _s, launch: _l, ...stripped } = handoff;
        const result = validateCampaignHandoff(stripped);
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.path === '$schema')).toBe(true);
        expect(result.errors.some(e => e.path === 'launch')).toBe(true);
    });
});

describe('validateProjectCampaignHandoff & project-campaign-handoff.schema.json (77732d7a)', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const projectSchemaPath = join(here, '../schema/project-campaign-handoff.schema.json');
    const docsMirrorPath = join(here, '../../../docs/schemas/project-campaign-handoff.schema.json');

    type SchemaNode = {
        $ref?: string;
        $defs?: Record<string, SchemaNode>;
        type?: string;
        const?: unknown;
        enum?: unknown[];
        minLength?: number;
        minimum?: number;
        required?: string[];
        properties?: Record<string, SchemaNode>;
        additionalProperties?: boolean | SchemaNode;
        items?: SchemaNode;
    };

    function checkSchema(node: SchemaNode, data: unknown, root: SchemaNode, path = '/'): string[] {
        if (node.$ref) {
            const name = node.$ref.replace('#/$defs/', '');
            const target = root.$defs?.[name];
            if (!target) return [`${path}: unresolved $ref ${node.$ref}`];
            return checkSchema(target, data, root, path);
        }
        const errs: string[] = [];
        if (node.type) {
            const ok =
                (node.type === 'object' && data !== null && typeof data === 'object' && !Array.isArray(data)) ||
                (node.type === 'array' && Array.isArray(data)) ||
                (node.type === 'string' && typeof data === 'string') ||
                (node.type === 'number' && typeof data === 'number' && Number.isFinite(data)) ||
                (node.type === 'integer' && typeof data === 'number' && Number.isInteger(data)) ||
                (node.type === 'boolean' && typeof data === 'boolean');
            if (!ok) return [`${path}: expected ${node.type}`];
        }
        if (Object.hasOwn(node, 'const') && !Object.is(node.const, data)) {
            errs.push(`${path}: must equal ${JSON.stringify(node.const)}`);
        }
        if (node.enum && !node.enum.includes(data)) {
            errs.push(`${path}: must be one of ${node.enum.join(', ')}`);
        }
        if (typeof data === 'string' && node.minLength !== undefined && data.length < node.minLength) {
            errs.push(`${path}: minLength ${node.minLength}`);
        }
        if (typeof data === 'number' && node.minimum !== undefined && data < node.minimum) {
            errs.push(`${path}: minimum ${node.minimum}`);
        }
        if (Array.isArray(data) && node.items) {
            data.forEach((item, i) => errs.push(...checkSchema(node.items!, item, root, `${path}/${i}`)));
        }
        if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
            const obj = data as Record<string, unknown>;
            for (const req of node.required ?? []) {
                if (!Object.hasOwn(obj, req) || obj[req] === undefined) {
                    errs.push(`${path}: missing required key "${req}"`);
                }
            }
            const props = node.properties ?? {};
            for (const [k, v] of Object.entries(obj)) {
                if (v === undefined) continue;
                if (Object.hasOwn(props, k)) {
                    errs.push(...checkSchema(props[k], v, root, `${path}${path === '/' ? '' : '/'}${k}`));
                } else if (node.additionalProperties === false) {
                    errs.push(`${path}: unexpected key "${k}"`);
                } else if (node.additionalProperties && typeof node.additionalProperties === 'object') {
                    errs.push(...checkSchema(node.additionalProperties, v, root, `${path}${path === '/' ? '' : '/'}${k}`));
                }
            }
        }
        return errs;
    }

    it('publishes a 2020-12 schema matching PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID and docs/schemas mirror', () => {
        const raw = readFileSync(projectSchemaPath, 'utf8');
        expect(readFileSync(docsMirrorPath, 'utf8')).toBe(raw);
        const schema = JSON.parse(raw) as {
            $schema: string;
            $id: string;
            additionalProperties: boolean;
            properties: { $schema: { const: string }; formatVersion: { const: number } };
        };
        expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
        expect(schema.$id).toBe(PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID);
        expect(schema.additionalProperties).toBe(false);
        expect(schema.properties.$schema.const).toBe(PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID);
        expect(schema.properties.formatVersion.const).toBe(HANDOFF_FORMAT_VERSION);
    });

    it('validates generated ProjectCampaignHandoff across every template and template-less projects against runtime, compile gate, and JSON Schema 2020-12', () => {
        const schema = JSON.parse(readFileSync(projectSchemaPath, 'utf8')) as SchemaNode;
        for (const template of MARKETING_TEMPLATES) {
            let project = createCampaignProject({ title: `Proj ${template.name}`, templateId: template.id });
            project = setChecklistItemComplete(project, project.storyboard.frames[0].id, 0, true);
            const handoff = generateProjectCampaignHandoff(project);
            const serialized = JSON.parse(JSON.stringify(handoff)) as Record<string, unknown>;

            expect(handoff.$schema).toBe(PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID);
            expect(validateProjectCampaignHandoff(serialized).valid).toBe(true);
            expect(gateCampaignHandoff(serialized).ok).toBe(true);
            expect(checkSchema(schema, serialized, schema)).toEqual([]);
            // Board-level validator stays strict and continues rejecting project payloads
            expect(validateCampaignHandoff(serialized).valid).toBe(false);
        }

        // Template-less project omits sourceTemplateId cleanly
        const templateLess = createCampaignProject({ title: 'Custom', templateId: 'product_launch' });
        const withoutTpl = { ...templateLess, sourceTemplateId: undefined };
        const handoff = generateProjectCampaignHandoff(withoutTpl);
        const serialized = JSON.parse(JSON.stringify(handoff)) as Record<string, unknown>;
        expect('sourceTemplateId' in serialized).toBe(false);
        expect(validateProjectCampaignHandoff(serialized).valid).toBe(true);
        expect(checkSchema(schema, serialized, schema)).toEqual([]);
    });

    it('rejects malformed ProjectCampaignHandoff payloads (missing keys, unexpected properties, invalid progress maps) and preserves legacy compile-gate compatibility', () => {
        const schema = JSON.parse(readFileSync(projectSchemaPath, 'utf8')) as SchemaNode;
        const project = createCampaignProject({ title: 'Strict Test', templateId: 'product_launch' });
        const valid = JSON.parse(JSON.stringify(generateProjectCampaignHandoff(project))) as Record<string, unknown>;

        // Unexpected root property
        const withExtraRoot = { ...valid, unexpectedKey: true };
        expect(validateProjectCampaignHandoff(withExtraRoot).valid).toBe(false);
        expect(checkSchema(schema, withExtraRoot, schema).length).toBeGreaterThan(0);

        // Missing progress and invalid beat checklistProgress value
        const { progress: _p, ...missingProgress } = valid;
        expect(validateProjectCampaignHandoff(missingProgress).valid).toBe(false);
        expect(checkSchema(schema, missingProgress, schema).length).toBeGreaterThan(0);

        const badBeat = {
            ...valid,
            beats: [
                {
                    ...(valid.beats as Record<string, unknown>[])[0],
                    checklistProgress: { '0': 'yes' },
                    unexpectedBeatProp: 1,
                },
            ],
        };
        const badBeatRes = validateProjectCampaignHandoff(badBeat);
        expect(badBeatRes.valid).toBe(false);
        expect(badBeatRes.errors.some(e => e.path.includes('checklistProgress'))).toBe(true);
        expect(badBeatRes.errors.some(e => e.path.includes('unexpectedBeatProp'))).toBe(true);
        expect(checkSchema(schema, badBeat, schema).length).toBeGreaterThan(0);

        // Legacy ProjectCampaignHandoff stamped with CAMPAIGN_HANDOFF_SCHEMA_ID still compiles via gateCampaignHandoff
        const legacy = { ...valid, $schema: CAMPAIGN_HANDOFF_SCHEMA_ID };
        expect(validateProjectCampaignHandoff(legacy).valid).toBe(false);
        expect(gateCampaignHandoff(legacy).ok).toBe(true);
    });
});

describe('V3-001 — benign text renders unchanged (no over-escaping)', () => {
    function makeBoardWith(frame: StoryboardFrame): Storyboard {
        return { id: 'test-sb', title: 'Test Campaign', frames: [frame], connections: [] };
    }

    it('preserves an ordinary title, message, and checklist/asset items verbatim', () => {
        const frame = makeFrame('f1', 'message', {
            messageClaim: 'Ships in minutes, not weeks.',
            requiredAssets: ['assets/hero-banner.png'],
            implementationChecklist: ['Draft the launch email'],
            testCriteria: ['CTA fires the signup event'],
        });
        frame.title = 'Campaign Alpha';
        frame.summary = 'Announce the launch to warm leads.';
        const md = generateCampaignMarkdown(generateCampaignHandoff(makeBoardWith(frame)));

        expect(md).toContain('Campaign Alpha');
        expect(md).toContain('Announce the launch to warm leads.');
        expect(md).toContain('Ships in minutes, not weeks.');
        expect(md).toContain('assets/hero-banner.png');
        expect(md).toContain('Draft the launch email');
        expect(md).toContain('CTA fires the signup event');
        // Enum-derived type label is humanized and not escaped.
        expect(md).toContain('**Type:** Message');
        // No collateral damage from escaping a string that needed none.
        expect(md).not.toContain('\\');
        expect(md).not.toContain('&lt;');
    });

    it('preserves benign checklist text verbatim in the project markdown', () => {
        let project = createCampaignProject({ title: 'Campaign Alpha', templateId: 'product_launch' });
        const fid = project.storyboard.frames[0].id;
        project = updateFrameContent(project, fid, {
            implementationChecklist: ['Draft the launch email'],
            requiredAssets: ['assets/hero-banner.png'],
        });
        const md = generateProjectCampaignMarkdown(generateProjectCampaignHandoff(project));
        expect(md).toContain('Campaign Alpha');
        expect(md).toContain('- [ ] Draft the launch email');
        // The benign item is not mangled with an escape backslash.
        expect(md).not.toContain('\\Draft');
    });
});

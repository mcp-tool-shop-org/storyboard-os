// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard-domain / validate.ts ───────────────────────────────
//
// Marketing domain validation. Runs the generic structural check from
// @storyboard-os/core and adds marketing-specific invariants:
//
//   • conversion frames must have a conversionGoal
//   • asset frames must have at least one requiredAssets entry
//   • approval frames must have at least one approvalRequirements entry
//   • measurement frames must have at least one metrics entry
//   • touchpoint frames must have a channel
//   • message frames must have a messageClaim
//   • no frame content may contain generic-planner drift terminology
//
// ─────────────────────────────────────────────────────────────────────────────

import {
    findStronglyConnectedComponents,
    validateStoryboard,
    type StoryboardValidationError,
    type StoryboardValidationResult,
} from '@storyboard-os/core';
import type { Storyboard, MarketingFrameContent } from './schema';
import { isForwardCampaignEdge } from './launchReadiness';

export type { StoryboardValidationError, StoryboardValidationResult };
export { validateStoryboard };

// ─── Planner drift guard ──────────────────────────────────────────────────────

const PLANNER_DRIFT_TERMS = [
    'content calendar',
    'editorial calendar',
    'social schedule',
    'posting schedule',
    'upload schedule',
] as const;

function hasText(value: unknown): boolean {
    return typeof value === 'string' && value.trim().length > 0;
}

function hasItems(value: unknown): boolean {
    return Array.isArray(value) && value.length > 0;
}

// ─── Marketing domain validator ───────────────────────────────────────────────

export function validateMarketingStoryboard(
    storyboard: Storyboard,
): StoryboardValidationResult {
    const base = validateStoryboard(storyboard);
    const errors: StoryboardValidationError[] = [...base.errors];

    // Domain-specific structural validation depends on `storyboard.frames` being
    // a proper array. If the structural validator already rejected the shape,
    // skip the domain pass to avoid a TypeError. Mirrors the cinematic guard.
    if (!Array.isArray(storyboard?.frames)) {
        return { valid: errors.length === 0, errors };
    }

    for (const frame of storyboard.frames) {
        // Null/non-object frame elements are already reported by the structural
        // validator (INVALID_STORYBOARD_SHAPE) — skip them here.
        if (frame == null || typeof frame !== 'object' || Array.isArray(frame)) continue;

        // Null / missing / non-object content: structured error, never a throw (DM-003).
        const rawContent: unknown = frame.content;
        if (rawContent == null || typeof rawContent !== 'object' || Array.isArray(rawContent)) {
            const frameId = typeof frame.id === 'string' ? frame.id : undefined;
            errors.push({
                code: 'MARKETING_MISSING_CONTENT',
                message: `Frame "${frameId ?? '(unknown id)'}" has null or non-object content.`,
                frameId,
            });
            continue;
        }

        const content = rawContent as MarketingFrameContent;
        const contentStr = JSON.stringify(content).toLowerCase();

        // conversion frames must carry a conversionGoal.
        if (frame.type === 'conversion') {
            if (!hasText(content.conversionGoal)) {
                errors.push({
                    code: 'MARKETING_MISSING_CONVERSION_GOAL',
                    message: `Frame "${frame.id}" (type: conversion) must have a conversionGoal.`,
                    frameId: frame.id,
                });
            }
        }

        // asset frames must have requiredAssets.
        if (frame.type === 'asset') {
            if (!hasItems(content.requiredAssets)) {
                errors.push({
                    code: 'MARKETING_MISSING_REQUIRED_ASSETS',
                    message: `Frame "${frame.id}" (type: asset) must have at least one requiredAssets entry.`,
                    frameId: frame.id,
                });
            }
        }

        // approval frames must have approvalRequirements.
        if (frame.type === 'approval') {
            if (!hasItems(content.approvalRequirements)) {
                errors.push({
                    code: 'MARKETING_MISSING_APPROVAL_REQUIREMENTS',
                    message: `Frame "${frame.id}" (type: approval) must have at least one approvalRequirements entry.`,
                    frameId: frame.id,
                });
            }
        }

        // measurement frames must have metrics.
        if (frame.type === 'measurement') {
            if (!hasItems(content.metrics)) {
                errors.push({
                    code: 'MARKETING_MISSING_METRICS',
                    message: `Frame "${frame.id}" (type: measurement) must have at least one metrics entry.`,
                    frameId: frame.id,
                });
            }
        }

        // touchpoint frames must have a channel.
        if (frame.type === 'touchpoint') {
            if (!hasText(content.channel)) {
                errors.push({
                    code: 'MARKETING_MISSING_CHANNEL',
                    message: `Frame "${frame.id}" (type: touchpoint) must specify a channel.`,
                    frameId: frame.id,
                });
            }
        }

        // message frames must have a messageClaim.
        if (frame.type === 'message') {
            if (!hasText(content.messageClaim)) {
                errors.push({
                    code: 'MARKETING_MISSING_MESSAGE_CLAIM',
                    message: `Frame "${frame.id}" (type: message) must have a messageClaim.`,
                    frameId: frame.id,
                });
            }
        }

        // Guard against planner-drift terminology.
        for (const term of PLANNER_DRIFT_TERMS) {
            if (contentStr.includes(term)) {
                errors.push({
                    code: 'MARKETING_PLANNER_DRIFT',
                    message: `Frame "${frame.id}" contains planner-drift term: "${term}".`,
                    frameId: frame.id,
                });
            }
        }
    }

    // Pre-Launch Forward Projection SCC check:
    // Closed post-launch measurement feedback loops remain valid, while pre-launch
    // dependency cycles emit MARKETING_DEPENDENCY_CYCLE.
    if (Array.isArray(storyboard.connections) && storyboard.connections.length > 0) {
        const scc = findStronglyConnectedComponents(storyboard, {
            edgeFilter: isForwardCampaignEdge,
        });
        for (const cycle of scc.sccs) {
            errors.push({
                code: 'MARKETING_DEPENDENCY_CYCLE',
                message: `Pre-launch dependency cycle detected across beats: ${cycle.join(' → ')}.`,
                frameId: cycle[0],
            });
        }
    }

    return { valid: errors.length === 0, errors };
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-domain / compileUnrealSequencer.ts ────────────────────────────
//
// Post-C4 downstream compiler producing a deterministic Unreal Sequencer Import
// Manifest JSON from schema-valid Cinematic `ProductionBrief` (`formatVersion: 3`).
//
// Consumed by Unreal Engine 5 Python/Editor LevelSequence import scripts.
// Integer frame & tick math guarantees contiguous `endTickExclusive[i] === startTick[i+1]`
// with zero floating-point drift, and never fabricates missing focal lengths.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  buildFidelityReport,
  type CompileFidelityNotice,
  type CompileGateOptions,
  type CompileResult,
} from '@storyboard-os/core';
import { gateProductionBrief } from './compileGate';
import { parseDurationSeconds } from './productionSignals';

export interface UnrealSequencerCompileOptions extends CompileGateOptions {
  /** Integer display rate in frames per second (default: 24). */
  readonly fps?: number;
  /** Fallback shot length in seconds when a shot's duration is unparsed/missing (default: 3). */
  readonly fallbackShotSeconds?: number;
}

export interface UnrealSequencerCameraCut {
  readonly shotNumber: number;
  readonly frameId: string;
  readonly title: string;
  readonly shotType: string;
  readonly status: string;
  readonly startFrame: number;
  readonly endFrameExclusive: number;
  readonly startTick: number;
  readonly endTickExclusive: number;
  readonly durationSource: 'parsed' | 'defaulted';
  readonly camera: {
    readonly shotSize: string | null;
    readonly focalLengthMm: number | null;
    readonly fieldOfViewDeg: number | null;
    readonly move: string | null;
    readonly notes: string | null;
  };
  readonly requiredAssets: readonly string[];
}

export interface UnrealSequencerMarker {
  readonly frame: number;
  readonly tick: number;
  readonly shotFrameId: string;
  readonly category: 'continuity' | 'vfx' | 'audio' | 'dialogue';
  readonly text: string;
}

export interface UnrealSequencerManifest {
  readonly kind: 'unreal-sequencer-manifest';
  readonly manifestVersion: 1;
  readonly sourceFormatVersion: 3;
  readonly title: string;
  readonly description: string;
  readonly fps: number;
  readonly tickResolution: number;
  readonly totalFrames: number;
  readonly totalTicks: number;
  readonly cameraCuts: readonly UnrealSequencerCameraCut[];
  readonly markers: readonly UnrealSequencerMarker[];
  readonly connections: ReadonlyArray<{
    readonly id: string;
    readonly fromFrameId: string;
    readonly toFrameId: string;
    readonly type: string;
  }>;
}

const DEFAULT_FPS = 24;
const DEFAULT_FALLBACK_SECONDS = 3;
const TICK_RESOLUTION = 24000;

/**
 * Compile a schema-valid Cinematic `ProductionBrief` (`formatVersion: 3`) into
 * a deterministic Unreal Sequencer Import Manifest JSON object.
 */
export function compileToUnrealSequencerJson(
  input: unknown,
  options?: UnrealSequencerCompileOptions,
): CompileResult<UnrealSequencerManifest> {
  const gated = gateProductionBrief(input, options);
  if (!gated.ok) {
    return { ok: false, issues: gated.issues };
  }

  const brief = gated.handoff;
  const fps =
    typeof options?.fps === 'number' && Number.isInteger(options.fps) && options.fps > 0 && options.fps <= 240
      ? options.fps
      : DEFAULT_FPS;
  const fallbackSec =
    typeof options?.fallbackShotSeconds === 'number' &&
    Number.isFinite(options.fallbackShotSeconds) &&
    options.fallbackShotSeconds > 0
      ? options.fallbackShotSeconds
      : DEFAULT_FALLBACK_SECONDS;

  const ticksPerFrame = Math.round(TICK_RESOLUTION / fps);
  const effectiveTickResolution = ticksPerFrame * fps;
  const fallbackFrames = Math.max(1, Math.round(fallbackSec * fps));

  const notices: CompileFidelityNotice[] = [];
  const cameraCuts: UnrealSequencerCameraCut[] = [];
  const markers: UnrealSequencerMarker[] = [];

  let cursorFrame = 0;

  for (const shot of brief.shots) {
    const parsedSec = parseDurationSeconds(shot.duration ?? undefined);
    let shotFrames: number;
    let durationSource: 'parsed' | 'defaulted';
    if (parsedSec !== null && parsedSec > 0) {
      shotFrames = Math.max(1, Math.round(parsedSec * fps));
      durationSource = 'parsed';
    } else {
      shotFrames = fallbackFrames;
      durationSource = 'defaulted';
      notices.push({
        kind: 'approximated',
        code: 'DURATION_UNPARSED_DEFAULTED',
        path: `/shots/${shot.frameId}/duration`,
        message: `Shot "${shot.title}" had unparsed/missing duration; defaulted to ${fallbackFrames} frames (${fallbackSec}s @ ${fps}fps).`,
      });
    }

    const startFrame = cursorFrame;
    const endFrameExclusive = startFrame + shotFrames;
    const startTick = startFrame * ticksPerFrame;
    const endTickExclusive = endFrameExclusive * ticksPerFrame;
    cursorFrame = endFrameExclusive;

    const cam = shot.camera;
    const focalLengthMm = typeof cam?.lensMm === 'number' ? cam.lensMm : null;
    const fieldOfViewDeg = typeof cam?.fovDeg === 'number' ? cam.fovDeg : null;

    if (cam && focalLengthMm === null && fieldOfViewDeg === null) {
      notices.push({
        kind: 'approximated',
        code: 'OPTICS_PARTIAL_NO_COERCE',
        path: `/shots/${shot.frameId}/camera`,
        message: `Shot "${shot.title}" specifies camera framing/move without lensMm or fovDeg; emitted null optics rather than fabricating a focal length.`,
      });
    }

    cameraCuts.push({
      shotNumber: shot.shotNumber,
      frameId: shot.frameId,
      title: shot.title,
      shotType: shot.type,
      status: shot.status,
      startFrame,
      endFrameExclusive,
      startTick,
      endTickExclusive,
      durationSource,
      camera: {
        shotSize: cam?.shotSize ?? null,
        focalLengthMm,
        fieldOfViewDeg,
        move: cam?.move ?? null,
        notes: cam?.notes ?? null,
      },
      requiredAssets: shot.requiredAssets,
    });

    for (const c of shot.continuity) {
      markers.push({ frame: startFrame, tick: startTick, shotFrameId: shot.frameId, category: 'continuity', text: c });
    }
    for (const v of shot.vfx) {
      markers.push({ frame: startFrame, tick: startTick, shotFrameId: shot.frameId, category: 'vfx', text: v });
    }
    for (const a of shot.audio) {
      markers.push({ frame: startFrame, tick: startTick, shotFrameId: shot.frameId, category: 'audio', text: a });
    }
    for (const d of shot.dialogue) {
      markers.push({ frame: startFrame, tick: startTick, shotFrameId: shot.frameId, category: 'dialogue', text: d });
    }
  }

  return {
    ok: true,
    artifact: {
      kind: 'unreal-sequencer-manifest',
      manifestVersion: 1,
      sourceFormatVersion: 3,
      title: brief.title,
      description: brief.description,
      fps,
      tickResolution: effectiveTickResolution,
      totalFrames: cursorFrame,
      totalTicks: cursorFrame * ticksPerFrame,
      cameraCuts,
      markers,
      connections: brief.connections.map(c => ({
        id: c.id,
        fromFrameId: c.fromFrameId,
        toFrameId: c.toFrameId,
        type: c.type,
      })),
    },
    fidelity: buildFidelityReport(notices),
  };
}

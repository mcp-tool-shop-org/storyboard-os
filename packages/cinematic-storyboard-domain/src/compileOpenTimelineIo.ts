// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-domain / compileOpenTimelineIo.ts ─────────────────────────────
//
// Post-C4 downstream compiler producing an OpenTimelineIO (`.otio` JSON,
// `Timeline.1` / `Track.1` / `Clip.1` / `Marker.2`) editorial interchange
// artifact from a schema-valid Cinematic `ProductionBrief` (`formatVersion: 3`).
//
// Consumed by DaVinci Resolve, Premiere Pro, OpenRV, Nuke Studio, and Python
// `opentimelineio` pipelines. Strictly enforces integer `RationalTime` frames
// (`endFrameExclusive[i] === startFrame[i+1]`), zero new runtime dependencies,
// and explicit `CompileFidelityReport` notices without fabricating optics or
// media files.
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

export interface OpenTimelineIoCompileOptions extends CompileGateOptions {
  /** Integer timeline frame rate in frames per second (default: 24). */
  readonly fps?: number;
  /** Fallback shot duration in seconds when `duration` is missing/unparsed (default: 3). */
  readonly fallbackShotSeconds?: number;
}

export interface OtioRationalTime {
  readonly OTIO_SCHEMA: 'RationalTime.1';
  readonly rate: number;
  readonly value: number;
}

export interface OtioTimeRange {
  readonly OTIO_SCHEMA: 'TimeRange.1';
  readonly duration: OtioRationalTime;
  readonly start_time: OtioRationalTime;
}

export type OtioMarkerColor = 'RED' | 'ORANGE' | 'YELLOW' | 'GREEN' | 'CYAN' | 'BLUE' | 'PURPLE' | 'WHITE';

export interface OtioMarker {
  readonly OTIO_SCHEMA: 'Marker.2';
  readonly name: string;
  readonly color: OtioMarkerColor;
  readonly marked_range: OtioTimeRange;
  readonly comment: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface OtioExternalReference {
  readonly OTIO_SCHEMA: 'ExternalReference.1';
  readonly name: string;
  readonly target_url: string;
  readonly available_range: OtioTimeRange;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface OtioMissingReference {
  readonly OTIO_SCHEMA: 'MissingReference.1';
  readonly name: string;
  readonly available_range: OtioTimeRange;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export type OtioMediaReference = OtioExternalReference | OtioMissingReference;

export interface OtioClip {
  readonly OTIO_SCHEMA: 'Clip.1';
  readonly name: string;
  readonly source_range: OtioTimeRange;
  readonly media_reference: OtioMediaReference;
  readonly markers: readonly OtioMarker[];
  readonly effects: readonly never[];
  readonly enabled: true;
  readonly metadata: {
    readonly 'storyboard-os': {
      readonly shotNumber: number;
      readonly frameId: string;
      readonly shotType: string;
      readonly status: string;
      readonly durationSource: 'parsed' | 'defaulted';
      readonly visualDescription: string | null;
      readonly intent: string | null;
      readonly camera: {
        readonly shotSize: string | null;
        readonly focalLengthMm: number | null;
        readonly fieldOfViewDeg: number | null;
        readonly move: string | null;
        readonly notes: string | null;
      };
      readonly requiredAssets: readonly string[];
    };
  };
}

export interface OtioTrack {
  readonly OTIO_SCHEMA: 'Track.1';
  readonly name: string;
  readonly kind: 'Video' | 'Audio';
  readonly children: readonly OtioClip[];
  readonly markers: readonly OtioMarker[];
  readonly effects: readonly never[];
  readonly enabled: true;
  readonly source_range: null;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface OpenTimelineIoDocument {
  readonly OTIO_SCHEMA: 'Timeline.1';
  readonly name: string;
  readonly global_start_time: OtioRationalTime;
  readonly tracks: {
    readonly OTIO_SCHEMA: 'Stack.1';
    readonly name: 'tracks';
    readonly children: readonly OtioTrack[];
    readonly markers: readonly OtioMarker[];
    readonly effects: readonly never[];
    readonly enabled: true;
    readonly source_range: null;
    readonly metadata: Readonly<Record<string, unknown>>;
  };
  readonly metadata: {
    readonly 'storyboard-os': {
      readonly sourceFormatVersion: 3;
      readonly description: string;
      readonly fps: number;
      readonly totalFrames: number;
      readonly connections: ReadonlyArray<{
        readonly id: string;
        readonly fromFrameId: string;
        readonly toFrameId: string;
        readonly type: string;
      }>;
    };
  };
}

const DEFAULT_FPS = 24;
const DEFAULT_FALLBACK_SECONDS = 3;

function rationalTime(value: number, rate: number): OtioRationalTime {
  return {
    OTIO_SCHEMA: 'RationalTime.1',
    rate,
    value,
  };
}

function timeRange(startFrame: number, durationFrames: number, rate: number): OtioTimeRange {
  return {
    OTIO_SCHEMA: 'TimeRange.1',
    start_time: rationalTime(startFrame, rate),
    duration: rationalTime(durationFrames, rate),
  };
}

/**
 * Compile a schema-valid Cinematic `ProductionBrief` (`formatVersion: 3`) into
 * a deterministic OpenTimelineIO (`Timeline.1` `.otio` JSON) document.
 */
export function compileToOpenTimelineIoJson(
  input: unknown,
  options?: OpenTimelineIoCompileOptions,
): CompileResult<OpenTimelineIoDocument> {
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

  const fallbackFrames = Math.max(1, Math.round(fallbackSec * fps));
  const notices: CompileFidelityNotice[] = [];
  const videoClips: OtioClip[] = [];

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
        message: `Shot "${shot.title}" had unparsed/missing duration; defaulted OTIO clip source_range to ${fallbackFrames} frames (${fallbackSec}s @ ${fps}fps).`,
      });
    }

    const cam = shot.camera;
    const focalLengthMm = typeof cam?.lensMm === 'number' ? cam.lensMm : null;
    const fieldOfViewDeg = typeof cam?.fovDeg === 'number' ? cam.fovDeg : null;

    if (cam && focalLengthMm === null && fieldOfViewDeg === null) {
      notices.push({
        kind: 'approximated',
        code: 'OPTICS_PARTIAL_NO_COERCE',
        path: `/shots/${shot.frameId}/camera`,
        message: `Shot "${shot.title}" specifies camera framing/move without lensMm or fovDeg; stored null optics in OTIO metadata rather than fabricating a focal length.`,
      });
    }

    const clipRange = timeRange(0, shotFrames, fps);
    const primaryAsset = shot.requiredAssets[0]?.trim();
    let mediaRef: OtioMediaReference;

    if (primaryAsset) {
      mediaRef = {
        OTIO_SCHEMA: 'ExternalReference.1',
        name: primaryAsset,
        target_url: `asset://${encodeURIComponent(primaryAsset)}`,
        available_range: clipRange,
        metadata: { assetCount: shot.requiredAssets.length },
      };
    } else {
      mediaRef = {
        OTIO_SCHEMA: 'MissingReference.1',
        name: shot.title,
        available_range: clipRange,
        metadata: { reason: 'no_required_assets' },
      };
      notices.push({
        kind: 'approximated',
        code: 'MISSING_MEDIA_PLACEHOLDER',
        path: `/shots/${shot.frameId}/requiredAssets`,
        message: `Shot "${shot.title}" lists no requiredAssets; emitted OTIO MissingReference.1 placeholder slug.`,
      });
    }

    const clipMarkers: OtioMarker[] = [];
    const markerOffsetRange = timeRange(0, 0, fps);

    for (const c of shot.continuity) {
      clipMarkers.push({
        OTIO_SCHEMA: 'Marker.2',
        name: 'CONTINUITY',
        color: 'YELLOW',
        marked_range: markerOffsetRange,
        comment: c,
        metadata: { category: 'continuity', timelineStartFrame: cursorFrame },
      });
    }
    for (const v of shot.vfx) {
      clipMarkers.push({
        OTIO_SCHEMA: 'Marker.2',
        name: 'VFX',
        color: 'PURPLE',
        marked_range: markerOffsetRange,
        comment: v,
        metadata: { category: 'vfx', timelineStartFrame: cursorFrame },
      });
    }
    for (const a of shot.audio) {
      clipMarkers.push({
        OTIO_SCHEMA: 'Marker.2',
        name: 'AUDIO',
        color: 'CYAN',
        marked_range: markerOffsetRange,
        comment: a,
        metadata: { category: 'audio', timelineStartFrame: cursorFrame },
      });
    }
    for (const d of shot.dialogue) {
      clipMarkers.push({
        OTIO_SCHEMA: 'Marker.2',
        name: 'DIALOGUE',
        color: 'GREEN',
        marked_range: markerOffsetRange,
        comment: d,
        metadata: { category: 'dialogue', timelineStartFrame: cursorFrame },
      });
    }

    videoClips.push({
      OTIO_SCHEMA: 'Clip.1',
      name: `${String(shot.shotNumber).padStart(3, '0')}_${shot.title}`,
      source_range: clipRange,
      media_reference: mediaRef,
      markers: clipMarkers,
      effects: [],
      enabled: true,
      metadata: {
        'storyboard-os': {
          shotNumber: shot.shotNumber,
          frameId: shot.frameId,
          shotType: shot.type,
          status: shot.status,
          durationSource,
          visualDescription: shot.visualDescription ?? null,
          intent: shot.intent ?? null,
          camera: {
            shotSize: cam?.shotSize ?? null,
            focalLengthMm,
            fieldOfViewDeg,
            move: cam?.move ?? null,
            notes: cam?.notes ?? null,
          },
          requiredAssets: shot.requiredAssets,
        },
      },
    });

    cursorFrame += shotFrames;
  }

  const videoTrack: OtioTrack = {
    OTIO_SCHEMA: 'Track.1',
    name: 'V1_Storyboard',
    kind: 'Video',
    children: videoClips,
    markers: [],
    effects: [],
    enabled: true,
    source_range: null,
    metadata: {},
  };

  return {
    ok: true,
    artifact: {
      OTIO_SCHEMA: 'Timeline.1',
      name: brief.title,
      global_start_time: rationalTime(0, fps),
      tracks: {
        OTIO_SCHEMA: 'Stack.1',
        name: 'tracks',
        children: [videoTrack],
        markers: [],
        effects: [],
        enabled: true,
        source_range: null,
        metadata: {},
      },
      metadata: {
        'storyboard-os': {
          sourceFormatVersion: 3,
          description: brief.description,
          fps,
          totalFrames: cursorFrame,
          connections: brief.connections.map(c => ({
            id: c.id,
            fromFrameId: c.fromFrameId,
            toFrameId: c.toFrameId,
            type: c.type,
          })),
        },
      },
    },
    fidelity: buildFidelityReport(notices),
  };
}

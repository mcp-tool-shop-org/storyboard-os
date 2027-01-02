// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / StoryboardCanvas.tsx ────────────────────────────────
//
// Reusable Konva Stage renderer for storyboard frames and connections.
//
// Responsibilities:
//   - Renders FrameCard for each frame with the appropriate config style
//   - Renders ConnectionLayer for all connections
//   - Manages frame drag-position state internally
//   - Emits onSelectFrame / onSelectConnection on interaction
//   - Owns viewport state: pan (mouse drag on background), wheel zoom
//   - Exposes ViewportHandle via ref for programmatic fit / center / zoom
//   - Fills its container via ResizeObserver (no explicit width/height props)
//
// NOT responsible for:
//   - App layout (header, footer, inspector panel)
//   - Domain-specific content or vocabulary
//   - Route generation
//
// Viewport interaction model:
//   - Background drag  → pan
//   - Ctrl/Cmd + wheel → zoom at cursor
//   - Plain scroll     → pan (natural trackpad)
//   - Viewport handle  → programmatic fit / reset / zoom / center
//
// ─────────────────────────────────────────────────────────────────────────────

import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useImperativeHandle,
  useMemo,
} from 'react';
import { Stage, Layer } from 'react-konva';
import type Konva from 'konva';
import type {
  CanvasFrame,
  CanvasConnection,
  StoryboardCanvasConfig,
  PositionMap,
} from './types';
import {
  type ViewState,
  DEFAULT_VIEW_STATE,
  clampViewState,
  sanitizeViewState,
  fitViewToFrames,
  centerOnFrame as centerOnFrameMath,
  zoomAtPoint,
  zoomFromCenter,
} from './viewport';
import {
  createRafViewStateNotifier,
  type RafViewStateNotifier,
} from './viewSync';
import ConnectionLayer from './ConnectionLayer';
import FrameCard from './FrameCard';
import AccessibleFrameList from './AccessibleFrameList';
import { DEFAULT_FRAME_STYLE } from './defaults';
import { humanizeType } from './humanizeType';
import {
  didBoardSwap,
  ensureFinitePosition,
  reconcilePositions,
  shouldAutoFit,
  type AutoFitSwapState,
  type PropPositionMap,
} from './positions';
import {
  DENSITY_CHIP_BACKGROUND,
  DENSITY_CHIP_COLORS,
  canvasDensityLevel,
  densityChipLabel,
} from './densityChip';
import { applyCanvasVisibility, type IdCollection } from './visibility';

// ─── Public handle exposed via ref ────────────────────────────────────────────

export interface SetViewOptions {
  /** Emit `onViewStateChange` after applying the view. Default: true. */
  readonly notify?: boolean;
}

export interface ViewportHandle {
  /** Fit all frames (at their current dragged positions) into the viewport. */
  fitToFrames(): void;
  /** Reset to scale=1, x=0, y=0. */
  resetView(): void;
  /**
   * Imperatively set the viewport transform, clamping `scale` to
   * `[MIN_SCALE, MAX_SCALE]`. Non-finite coordinates or scale are ignored.
   */
  setView(v: ViewState, options?: SetViewOptions): void;
  /** Zoom in 20% from the container center. */
  zoomIn(): void;
  /** Zoom out 20% from the container center. */
  zoomOut(): void;
  /** Center the viewport on a specific frame, preserving current scale. */
  centerOnFrame(frame: CanvasFrame): void;
  /**
   * Fit only the given frames (typically the collapsed-visible set) using the
   * readable-scale floor. Does not shrink past MIN_READABLE_SCALE.
   */
  focusSubgraph(frames: CanvasFrame[]): void;
  /** Return the current scale factor. */
  getScale(): number;
}

// ─── Component props ──────────────────────────────────────────────────────────

export interface StoryboardCanvasProps {
  frames: CanvasFrame[];
  connections: CanvasConnection[];
  config: StoryboardCanvasConfig;
  selectedFrameId?: string | null;
  onSelectFrame?: (frameId: string | null) => void;
  selectedConnectionId?: string | null;
  onSelectConnection?: (connectionId: string | null) => void;
  /**
   * Called whenever the viewport state changes (zoom, pan, fit, reset).
   * Use for displaying the current scale in parent controls.
   */
  onViewStateChange?: (v: ViewState) => void;
  /**
   * Optional initial viewport transform (e.g. restored from sessionStorage).
   * When supplied with valid finite `{ x, y, scale }` (`scale > 0`), it is
   * initialized on mount and re-applied whenever `boardKey` changes without
   * running `autoFit` over it.
   */
  initialViewState?: ViewState | null;
  /**
   * Fit all frames into the viewport on first mount (after container is measured
   * and at least one frame is present). An empty first measure does not consume
   * the one-shot guard — frames arriving later still get a single auto-fit.
   * Suppressed when a valid `initialViewState` is active for the board.
   * Default: false.
   */
  autoFit?: boolean;
  /**
   * Called once per completed frame drag with the frame's new canvas-space position.
   * Use this to persist layout changes (e.g. for user-created project boards).
   * Template preview boards can omit this to remain non-persistent.
   */
  onFramePositionChange?: (frameId: string, position: { x: number; y: number }) => void;
  /**
   * Optional stable identifier for the active board/sequence (F-CI-206).
   * When `boardKey` changes, internal dragged positions force-resync from
   * `frames[].position` and `autoFit` re-arms once without unmounting the Stage.
   */
  boardKey?: string;
  /**
   * Bump to force the internal position map to re-seed from `frames[].position`
   * (undo/redo batches, reset-layout, replacing board data without remounting).
   * Prefer remounting with `key={storyboard.id}` or passing `boardKey` when
   * swapping boards entirely.
   */
  positionEpoch?: number | string;
  /**
   * Author-owned collapsed parent ids. Controlled; the canvas never
   * auto-collapses fans on load (C3). Default: all expanded.
   */
  collapsedIds?: readonly string[];
  /** Toggle a parent id in the author's collapsed set. */
  onToggleCollapse?: (id: string) => void;
  /**
   * Optional direct child counts keyed by parent id. Supply this when the app
   * pre-filters nested frames using domain nesting rules (e.g. RPG choice fans
   * or Cinematic sequence/fan nests) so `AccessibleFrameList` and `FrameCard`
   * still expose collapse/expand controls when children are omitted from `frames`.
   */
  childCountById?: Readonly<Record<string, number>>;
  /**
   * Non-hierarchical filter. Frames in this set are omitted from cards, edges,
   * and the accessible list. Default: show-all.
   */
  hiddenFrameIds?: IdCollection;
  /**
   * Omit connections whose `type` is in this set. Default: show-all.
   */
  hiddenConnectionTypes?: IdCollection;
}

// ─── Internal constants ───────────────────────────────────────────────────────
// VP-011: DEFAULT_FRAME_STYLE now lives in ./defaults (single source of truth,
// re-exported from the package index) instead of being copied here.

const ZOOM_FACTOR = 1.2;
const WHEEL_ZOOM_FACTOR = 1.08;

// HU-001: stable ids for the ARIA wiring between the canvas region and its
// screen-reader description. Suffixed with a module-level counter so multiple
// boards on one page don't collide on duplicate element ids.
let boardInstanceSeq = 0;

// HU-001: standard visually-hidden (screen-reader-only) style — kept in the
// accessibility tree (unlike display:none), but off-screen and non-interfering.
const SR_ONLY_STYLE: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

// ─── Component ────────────────────────────────────────────────────────────────

const StoryboardCanvas = React.memo(
  React.forwardRef<ViewportHandle, StoryboardCanvasProps>(
  function StoryboardCanvas(
    {
      frames,
      connections,
      config,
      selectedFrameId,
      onSelectFrame,
      selectedConnectionId,
      onSelectConnection,
      onViewStateChange,
      initialViewState,
      autoFit = false,
      onFramePositionChange,
      boardKey,
      positionEpoch,
      collapsedIds,
      onToggleCollapse,
      childCountById,
      hiddenFrameIds,
      hiddenConnectionTypes,
    },
    ref,
  ) {
    // ── State ──────────────────────────────────────────────────────────────
    const [positions, setPositions] = useState<PositionMap>(() =>
      Object.fromEntries(
        frames.map(f => [f.id, ensureFinitePosition(f.position, f.id)]),
      ),
    );

    const initScale = initialViewState?.scale;
    const initX = initialViewState?.x;
    const initY = initialViewState?.y;
    const sanitizedInitialView = useMemo(
      () =>
        initScale !== undefined && initX !== undefined && initY !== undefined
          ? sanitizeViewState({ scale: initScale, x: initX, y: initY })
          : null,
      [initScale, initX, initY],
    );

    // Imperative ref mirror of the Stage's actual transform (never triggers
    // React re-renders during wheel pan/zoom; read synchronously by getScale()).
    const viewStateRef = useRef<ViewState>(sanitizedInitialView ?? DEFAULT_VIEW_STATE);

    const [containerSize, setContainerSize] = useState({ width: 1200, height: 800 });

    // ── Refs ───────────────────────────────────────────────────────────────
    const containerRef = useRef<HTMLDivElement>(null);
    const stageRef     = useRef<Konva.Stage>(null);

    const onViewStateChangeRef = useRef(onViewStateChange);
    onViewStateChangeRef.current = onViewStateChange;

    const viewNotifierRef = useRef<RafViewStateNotifier | null>(null);
    if (viewNotifierRef.current === null) {
      viewNotifierRef.current = createRafViewStateNotifier((v) => {
        onViewStateChangeRef.current?.(v);
      });
    }

    const selectedFrameIdRef = useRef(selectedFrameId);
    selectedFrameIdRef.current = selectedFrameId;

    // Pan tracking (manually managed — NOT Stage.draggable)
    const isPanning  = useRef(false);
    const panStart   = useRef({ clientX: 0, clientY: 0, stageX: 0, stageY: 0 });
    const hasFitted  = useRef(false);
    const hasAppliedInitialView = useRef(false);
    const pendingSwapSeqRef = useRef<number | null>(null);

    // Last-seen frames[].position values — distinguishes parent-driven updates
    // (undo/redo, reset-layout) from local drag state that must be preserved.
    const propBaselinesRef = useRef<PropPositionMap | null>(null);
    if (propBaselinesRef.current === null) {
      propBaselinesRef.current = Object.fromEntries(
        frames.map(f => [f.id, ensureFinitePosition(f.position, f.id)]),
      );
    }
    const lastPositionEpochRef = useRef(positionEpoch);
    const lastBoardSwapRef = useRef<AutoFitSwapState | null>(null);
    const frameIdsSignature = useMemo(() => frames.map(f => f.id).join('\u0000'), [frames]);
    const [boardSwapSeq, setBoardSwapSeq] = useState(0);

    // ── Reconcile positions with frames prop & detect in-place board swaps ──
    // Prune orphans, seed new ids, and adopt frames[].position when it differs
    // from the last prop baseline. Local drag is preserved when the baseline
    // is unchanged. Bumping positionEpoch or swapping boards (F-CI-206) forces
    // a full re-seed and re-arms one-shot autoFit.
    useEffect(() => {
      const nextSwapState: AutoFitSwapState = {
        boardKey,
        frameIds: frames.map(f => f.id),
      };
      const swapped = didBoardSwap(lastBoardSwapRef.current, nextSwapState);
      if (swapped || lastBoardSwapRef.current === null || frames.length > 0 || boardKey !== undefined) {
        lastBoardSwapRef.current = nextSwapState;
      }

      const forceResync = lastPositionEpochRef.current !== positionEpoch || swapped;
      lastPositionEpochRef.current = positionEpoch;

      if (swapped) {
        hasFitted.current = false;
        hasAppliedInitialView.current = false;
        viewNotifierRef.current?.cancel();
        setBoardSwapSeq(n => {
          const nextSeq = n + 1;
          pendingSwapSeqRef.current = nextSeq;
          return nextSeq;
        });
      }

      setPositions(prev => {
        const result = reconcilePositions(
          prev,
          frames,
          swapped ? {} : (propBaselinesRef.current ?? {}),
          forceResync,
        );
        propBaselinesRef.current = result.propBaselines;
        return result.positions;
      });
    }, [frames, positionEpoch, boardKey, frameIdsSignature]);

    // Visible set: nest (collapsedIds) then filter (hiddenFrameIds /
    // hiddenConnectionTypes). Default is show-all; nothing auto-collapses.
    const visible = useMemo(
      () =>
        applyCanvasVisibility({
          frames,
          connections,
          collapsedIds,
          hiddenFrameIds,
          hiddenConnectionTypes,
        }),
      [frames, connections, collapsedIds, hiddenFrameIds, hiddenConnectionTypes],
    );

    const collapsedSet = useMemo(
      () => new Set(collapsedIds ?? []),
      [collapsedIds],
    );

    const effectiveChildCountById = childCountById ?? visible.childCountById;

    const framesById = useMemo(
      () => new Map(frames.map(f => [f.id, f])),
      [frames],
    );

    // ── Duplicate frame id warning (F-CV-006) ──────────────────────────────
    // Duplicate ids silently corrupt position tracking (PositionMap keys
    // collide — the last frame wins) and break React list keys. Warn once per
    // mount, not per render — matching the package's F-CI-208 precedent of
    // warning on poisoned input data. (Not dev-gated: this package has no
    // process/env typings, and F-CI-208 already warns unconditionally.)
    const warnedDuplicateIds = useRef(false);
    useEffect(() => {
      if (warnedDuplicateIds.current) return;
      const seen = new Set<string>();
      const dupes = new Set<string>();
      for (const f of frames) {
        if (seen.has(f.id)) dupes.add(f.id);
        seen.add(f.id);
      }
      if (dupes.size > 0) {
        warnedDuplicateIds.current = true;
        console.warn(
          `[storyboard-canvas] Duplicate frame ids in frames prop: ${[...dupes].join(', ')} — position tracking and selection will misbehave for these frames.`,
        );
      }
    }, [frames]);

    // ── Duplicate connection id warning (mirrors F-CV-006) ─────────────────
    // ConnectionLayer keys arrows with `key={conn.id}`; collisions cause
    // selection misfires the same way duplicate frame ids break PositionMap.
    const warnedDuplicateConnIds = useRef(false);
    useEffect(() => {
      if (warnedDuplicateConnIds.current) return;
      const seen = new Set<string>();
      const dupes = new Set<string>();
      for (const c of connections) {
        if (seen.has(c.id)) dupes.add(c.id);
        seen.add(c.id);
      }
      if (dupes.size > 0) {
        warnedDuplicateConnIds.current = true;
        console.warn(
          `[storyboard-canvas] Duplicate connection ids in connections prop: ${[...dupes].join(', ')} — React keys and connection selection will misbehave for these connections.`,
        );
      }
    }, [connections]);

    // ── Imperative apply ───────────────────────────────────────────────────
    // Discrete viewport changes (fit, reset, setView, zoomIn, zoomOut, center,
    // autoFit) apply imperatively to the Konva Stage and notify parent cleanly
    // (or silently when restoring `initialViewState` to avoid redundant echo).
    const applyView = useCallback((v: ViewState, notify = true) => {
      const stage = stageRef.current;
      if (stage) {
        stage.scale({ x: v.scale, y: v.scale });
        stage.position({ x: v.x, y: v.y });
        stage.batchDraw();
      }
      viewStateRef.current = v;
      if (notify) {
        viewNotifierRef.current!.emitNow(v);
      } else {
        viewNotifierRef.current!.cancel();
      }
    }, []);

    // Flush pending rAF view sync before page unload; cancel on unmount so
    // detached callbacks never fire after navigation.
    useEffect(() => {
      const notifier = viewNotifierRef.current!;
      const handleUnload = () => notifier.flush();
      window.addEventListener('pagehide', handleUnload);
      window.addEventListener('beforeunload', handleUnload);
      return () => {
        window.removeEventListener('pagehide', handleUnload);
        window.removeEventListener('beforeunload', handleUnload);
        notifier.cancel();
      };
    }, []);

    // ── Container sizing ───────────────────────────────────────────────────
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const ro = new ResizeObserver(entries => {
        const { width, height } = entries[0].contentRect;
        if (width > 0 && height > 0) {
          setContainerSize({ width, height });
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    // ── Initial viewport restore + one-shot auto-fit ───────────────────────
    // When a valid finite `initialViewState` is supplied, apply it silently on
    // mount and on each board swap (F-CI-206) without running `autoFit` over it.
    // Otherwise wait until frames.length > 0 so an async empty→loaded transition
    // still gets one fit, then hold the one-shot guard so later pan is not stolen.
    useEffect(() => {
      if (sanitizedInitialView) {
        if (!hasAppliedInitialView.current) {
          hasAppliedInitialView.current = true;
          hasFitted.current = true;
          pendingSwapSeqRef.current = null;
          applyView(sanitizedInitialView, false);
        }
        return;
      }

      // If an in-place board swap just queued a position resync in this commit,
      // wait for the flushed `boardSwapSeq` render before measuring positions.
      if (pendingSwapSeqRef.current !== null && boardSwapSeq < pendingSwapSeqRef.current) {
        return;
      }
      pendingSwapSeqRef.current = null;

      if (
        !shouldAutoFit({
          autoFit,
          hasFitted: hasFitted.current,
          containerWidth: containerSize.width,
          containerHeight: containerSize.height,
          frameCount: frames.length,
        })
      ) {
        return;
      }

      hasFitted.current = true;
      const rects = visible.frames.map(f => ({
        position: positions[f.id] ?? f.position,
        size: f.size,
      }));
      applyView(fitViewToFrames(rects, containerSize.width, containerSize.height).view);
      // frames.length is the empty→non-empty trigger; boardSwapSeq re-arms on F-CI-206 swap
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
      containerSize.width,
      containerSize.height,
      autoFit,
      frames.length,
      boardSwapSeq,
      sanitizedInitialView,
    ]);

    // ── Center-on-frame (shared by ref handle + keyboard activation) ─────────
    // HU-001: extracted so the accessible frame list can center the canvas on a
    // keyboard-activated frame using the SAME math the imperative handle uses.
    const centerViewOnFrame = useCallback(
      (frame: CanvasFrame) => {
        const stage = stageRef.current;
        if (!stage) return;
        const currentPos = positions[frame.id] ?? frame.position;
        const rect = { position: currentPos, size: frame.size };
        applyView(
          centerOnFrameMath(rect, containerSize.width, containerSize.height, stage.scaleX()),
        );
      },
      [positions, containerSize.width, containerSize.height, applyView],
    );

    // ── Viewport handle ────────────────────────────────────────────────────
    useImperativeHandle(ref, () => ({
      fitToFrames() {
        const rects = visible.frames.map(f => ({
          position: positions[f.id] ?? f.position,
          size: f.size,
        }));
        applyView(fitViewToFrames(rects, containerSize.width, containerSize.height).view);
      },
      resetView() {
        applyView(DEFAULT_VIEW_STATE);
      },
      setView(v: ViewState, options?: SetViewOptions) {
        const clamped = clampViewState(v);
        if (!clamped) return;
        hasFitted.current = true;
        applyView(clamped, options?.notify ?? true);
      },
      zoomIn() {
        const stage = stageRef.current;
        if (!stage) return;
        const cur: ViewState = { scale: stage.scaleX(), x: stage.x(), y: stage.y() };
        applyView(zoomFromCenter(cur, containerSize.width, containerSize.height, ZOOM_FACTOR));
      },
      zoomOut() {
        const stage = stageRef.current;
        if (!stage) return;
        const cur: ViewState = { scale: stage.scaleX(), x: stage.x(), y: stage.y() };
        applyView(zoomFromCenter(cur, containerSize.width, containerSize.height, 1 / ZOOM_FACTOR));
      },
      centerOnFrame(frame: CanvasFrame) {
        centerViewOnFrame(frame);
      },
      focusSubgraph(subgraph: CanvasFrame[]) {
        const list = Array.isArray(subgraph) ? subgraph : [];
        const rects = list.map(f => ({
          position: positions[f.id] ?? f.position,
          size: f.size,
        }));
        applyView(fitViewToFrames(rects, containerSize.width, containerSize.height).view);
      },
      getScale() {
        return stageRef.current?.scaleX() ?? viewStateRef.current.scale;
      },
    }));

    // ── Keyboard frame activation (HU-001) ───────────────────────────────────
    // A frame activated from the accessible list selects it via the SAME
    // onSelectFrame path the mouse uses AND centers the canvas on it, so a
    // sighted keyboard user sees the selection move. Unlike the mouse handler
    // (which toggles selection off when re-clicking the selected frame),
    // keyboard activation always SELECTS — toggling-off on Enter is surprising
    // for a listbox. Deselect is available via Escape (app-owned).
    const activateFrameById = useCallback(
      (id: string) => {
        const frame = framesById.get(id);
        if (!frame) return;
        onSelectConnection?.(null);
        onSelectFrame?.(id);
        centerViewOnFrame(frame);
      },
      [framesById, onSelectFrame, onSelectConnection, centerViewOnFrame],
    );

    // ── Mouse pan ──────────────────────────────────────────────────────────
    // Pan only activates when the mousedown target IS the Stage (background),
    // not a child node. This avoids conflict with frame-card dragging.

    const handleStageMouseDown = useCallback(
      (e: Konva.KonvaEventObject<MouseEvent>) => {
        // `e.target` is the topmost Konva node under the pointer.
        // Only start panning if the click hit the Stage itself.
        const stage = stageRef.current;
        if (!stage || e.target !== stage) return;

        e.evt.preventDefault();
        isPanning.current = true;
        panStart.current = {
          clientX: e.evt.clientX,
          clientY: e.evt.clientY,
          stageX: stage.x(),
          stageY: stage.y(),
        };
        stage.container().style.cursor = 'grabbing';
      },
      [],
    );

    const handleStageMouseMove = useCallback(
      (e: Konva.KonvaEventObject<MouseEvent>) => {
        if (!isPanning.current) return;
        const stage = stageRef.current;
        if (!stage) return;

        const dx = e.evt.clientX - panStart.current.clientX;
        const dy = e.evt.clientY - panStart.current.clientY;
        const newX = panStart.current.stageX + dx;
        const newY = panStart.current.stageY + dy;

        // Imperative update during pan — no React re-render per pixel
        stage.position({ x: newX, y: newY });
        stage.batchDraw();
      },
      [],
    );

    // mouseup on window so release outside the canvas still ends the pan
    useEffect(() => {
      function handleWindowMouseUp() {
        if (!isPanning.current) return;
        isPanning.current = false;

        const stage = stageRef.current;
        if (!stage) return;
        stage.container().style.cursor = '';

        // Sync parent immediately after mouse pan ends
        const newView: ViewState = {
          scale: stage.scaleX(),
          x: stage.x(),
          y: stage.y(),
        };
        viewStateRef.current = newView;
        viewNotifierRef.current!.emitNow(newView);
      }

      window.addEventListener('mouseup', handleWindowMouseUp);
      return () => window.removeEventListener('mouseup', handleWindowMouseUp);
    }, []);

    // ── Wheel handler ──────────────────────────────────────────────────────
    // Ctrl/Cmd + wheel → zoom at cursor
    // Plain scroll      → pan (natural trackpad two-finger scroll)
    // Konva Stage transforms apply immediately; parent `onViewStateChange` is
    // coalesced via requestAnimationFrame with zero internal React re-renders.
    const handleWheel = useCallback((e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      const cur: ViewState = { scale: stage.scaleX(), x: stage.x(), y: stage.y() };

      if (e.evt.ctrlKey || e.evt.metaKey) {
        // Zoom at cursor
        const pointer = stage.getPointerPosition();
        if (!pointer) return;
        const factor = e.evt.deltaY < 0 ? WHEEL_ZOOM_FACTOR : 1 / WHEEL_ZOOM_FACTOR;
        const nextView = zoomAtPoint(cur, pointer.x, pointer.y, factor);
        stage.scale({ x: nextView.scale, y: nextView.scale });
        stage.position({ x: nextView.x, y: nextView.y });
        stage.batchDraw();
        viewStateRef.current = nextView;
        viewNotifierRef.current!.schedule(nextView);
      } else {
        // Pan — treat deltaX/Y as pixel offsets
        const newX = stage.x() - e.evt.deltaX;
        const newY = stage.y() - e.evt.deltaY;
        stage.position({ x: newX, y: newY });
        stage.batchDraw();
        const nextView: ViewState = { scale: cur.scale, x: newX, y: newY };
        viewStateRef.current = nextView;
        viewNotifierRef.current!.schedule(nextView);
      }
    }, []);

    // ── Stage click (deselect on background click) ─────────────────────────
    // Shared by onClick (mouse) and onTap (touch). konva 10 / react-konva 19
    // made KonvaEventObject generic over the DOM event, so onTap now demands a
    // TouchEvent-typed handler; this uses the MouseEvent | TouchEvent union
    // (same pattern as FrameCard.handleFanToggle) since the body only reads
    // e.target and never touches mouse-only fields.
    const handleStageClick = useCallback(
      (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
        // F-CV-003: proper Konva event type + Stage-identity comparison,
        // consistent with handleStageMouseDown above (replaces the old ad-hoc
        // structural `getType?()` shape). Deselect only when the click landed
        // on the Stage background itself, not on a frame or connection.
        if (e.target === e.target.getStage()) {
          onSelectFrame?.(null);
          onSelectConnection?.(null);
        }
      },
      [onSelectFrame, onSelectConnection],
    );

    // ── Frame selection / drag ─────────────────────────────────────────────
    const handleSelectFrame = useCallback(
      (id: string) => {
        onSelectConnection?.(null);
        onSelectFrame?.(selectedFrameIdRef.current === id ? null : id);
      },
      [onSelectFrame, onSelectConnection],
    );

    const handleSelectConnection = useCallback(
      (id: string | null) => {
        onSelectFrame?.(null);
        onSelectConnection?.(id);
      },
      [onSelectFrame, onSelectConnection],
    );

    // Keyboard activation always SELECTS (does not toggle), matching frames.
    const activateConnectionById = useCallback(
      (id: string) => {
        handleSelectConnection(id);
      },
      [handleSelectConnection],
    );

    const handleDragEnd = useCallback((id: string, x: number, y: number) => {
      const next = ensureFinitePosition({ x, y }, id);
      setPositions(prev => ({ ...prev, [id]: next }));
      onFramePositionChange?.(id, next);
    }, [onFramePositionChange]);

    // Pan by screen pixels. Moving a frame uses board units and exactly the
    // same position validation and persistence callback as a completed drag.
    const panStep = useCallback((dx: number, dy: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      applyView({ x: stage.x() - dx * 80, y: stage.y() - dy * 80, scale: stage.scaleX() });
    }, [applyView]);

    const moveStep = useCallback((id: string, dx: number, dy: number) => {
      const pos = positions[id] ?? framesById.get(id)?.position;
      if (pos) handleDragEnd(id, pos.x + dx * 16, pos.y + dy * 16);
    }, [positions, framesById, handleDragEnd]);

    // ── Style helper ───────────────────────────────────────────────────────
    function styleFor(type: string) {
      return (
        config.frameTypeStyles[type] ??
        config.defaultFrameStyle ??
        DEFAULT_FRAME_STYLE
      );
    }

    // Same label the type bar paints — AccessibleFrameList must not humanize
    // the raw type key while the card shows the configured type-bar label.
    const typeLabelFor = useCallback(
      (type: string) =>
        config.frameTypeStyles[type]?.label ??
        config.defaultFrameStyle?.label ??
        DEFAULT_FRAME_STYLE.label,
      [config],
    );

    // ── ARIA ids (stable per instance) ───────────────────────────────────────
    // Assigned once per mount; kept in a ref so re-renders don't re-seed them.
    const idBaseRef = useRef<string | null>(null);
    if (idBaseRef.current === null) {
      idBaseRef.current = `storyboard-canvas-${boardInstanceSeq++}`;
    }
    const descId = `${idBaseRef.current}-desc`;

    // Density chip is chrome only. Nest/filter are separate controlled props
    // applied below so FrameCard, ConnectionLayer, and AccessibleFrameList agree.
    const densityLevel = canvasDensityLevel(frames.length);
    const densityLabel = densityChipLabel(densityLevel, frames.length, connections.length);

    // ── Render ─────────────────────────────────────────────────────────────
    return (
      <div
        ref={containerRef}
        // position:relative so the accessible frame-list overlay can be
        // absolutely positioned within the canvas area.
        style={{ width: '100%', height: '100%', minHeight: 0, position: 'relative' }}
      >
        {/* Keyboard-model copy for listbox aria-describedby only. aria-hidden
            so browse mode does not also announce this as a preceding sibling. */}
        <span id={descId} style={SR_ONLY_STYLE} aria-hidden="true">
          Interactive storyboard canvas. Use the frames list to move between
          frames with the arrow keys; press Enter or Space to open a frame and
          center it. Selectable connections appear in the same list. Tab to pan,
          move the selected frame, or toggle its fan when available.
        </span>

        {/* HU-001: accessible frame list — a real focusable HTML element tree
            (canvas pixels cannot hold focus). Co-located with the Stage so all
            consuming apps inherit keyboard + screen-reader access for free. */}
        <AccessibleFrameList
          frames={visible.frames}
          selectedFrameId={selectedFrameId ?? null}
          onActivateFrame={activateFrameById}
          describedById={descId}
          typeLabelFor={typeLabelFor}
          connectionTypeLabelFor={humanizeType}
          connections={onSelectConnection ? visible.connections : undefined}
          selectedConnectionId={selectedConnectionId ?? null}
          onActivateConnection={
            onSelectConnection ? activateConnectionById : undefined
          }
          collapsedIds={collapsedIds}
          childCountById={effectiveChildCountById}
          onPan={panStep}
          onMoveFrame={onFramePositionChange ? moveStep : undefined}
          onToggleCollapse={onToggleCollapse}
        />

        {densityLevel !== 'ok' && (
          <div
            role="status"
            aria-live="polite"
            data-density-level={densityLevel}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 14,
              pointerEvents: 'none',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: DENSITY_CHIP_COLORS[densityLevel],
              background: DENSITY_CHIP_BACKGROUND,
              border: '1px solid rgba(255,255,255,0.42)',
              borderRadius: 6,
              padding: '6px 10px',
            }}
          >
            {densityLabel}
          </div>
        )}

        {/* Opaque Konva board — equivalent is the frames list above. */}
        <div aria-hidden="true" style={{ width: '100%', height: '100%' }}>
          <Stage
            ref={stageRef}
            width={containerSize.width}
            height={containerSize.height}
            onMouseDown={handleStageMouseDown}
            onMouseMove={handleStageMouseMove}
            onWheel={handleWheel}
            onClick={handleStageClick}
            onTap={handleStageClick}
          >
            {/* Connections below frames — interactive when onSelectConnection is provided */}
            <Layer listening={!!onSelectConnection}>
              <ConnectionLayer
                connections={visible.connections}
                frames={visible.frames}
                positions={positions}
                config={config}
                selectedConnectionId={selectedConnectionId}
                onSelectConnection={onSelectConnection ? handleSelectConnection : undefined}
              />
            </Layer>

            {/* Frame cards — visible set only (nest + filter already applied) */}
            <Layer>
              {visible.frames.map(frame => (
                <FrameCard
                  key={frame.id}
                  frame={frame}
                  position={positions[frame.id] ?? frame.position}
                  style={styleFor(frame.type)}
                  isSelected={selectedFrameId === frame.id}
                  onSelect={handleSelectFrame}
                  onDragEnd={handleDragEnd}
                  draggable={!!onFramePositionChange}
                  fanCount={effectiveChildCountById[frame.id] ?? 0}
                  collapsed={collapsedSet.has(frame.id)}
                  onToggleCollapse={onToggleCollapse}
                />
              ))}
            </Layer>
          </Stage>
        </div>
      </div>
    );
  },
  ),
);

export default StoryboardCanvas;

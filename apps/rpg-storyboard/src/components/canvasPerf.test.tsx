// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── canvasPerf.test.tsx ──────────────────────────────────────────────────────
//
// Real React 19 mounted render-count proof for insight 64d9b1d0:
//   Mounts the real StoryboardCanvas (with real FrameCard, AccessibleFrameList,
//   and ConnectionLayer) via react-dom/client and proves:
//     1. 60 wheel pan ticks trigger 0 FrameCard re-renders, 0 AccessibleFrameList
//        re-renders, 0 parent wrapper re-renders, at most 1 rAF-coalesced
//        onViewStateChange per animation frame, and 1 deferred storage write on settle.
//     2. 60 Ctrl+wheel zoom ticks update Stage & ViewportHandle.getScale()
//        synchronously, coalesce onViewStateChange via rAF, re-render the parent
//        scale display once, and trigger 0 FrameCard / 0 AccessibleFrameList re-renders.
//     3. Changing selection on a 20-frame board re-renders ONLY the previously
//        selected and newly selected FrameCards (2 of 20), never unchanged cards.
//     4. Unmounting cancels pending rAF so detached callbacks never fire.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';

// ── Minimal DOM + Konva Stage harness (zero extra test dependencies) ──────────

interface FakeStageHandle {
  _scale: number;
  _x: number;
  _y: number;
  _drawCount: number;
  scale: (pt: { x: number; y: number }) => void;
  scaleX: () => number;
  position: (pt: { x: number; y: number }) => void;
  x: () => number;
  y: () => number;
  batchDraw: () => void;
  getPointerPosition: () => { x: number; y: number };
  container: () => { style: { cursor: string } };
  getStage: () => FakeStageHandle;
}

const konvaSpy = vi.hoisted(() => ({
  frameCardGroupRenders: 0,
  frameCardRenderPositions: [] as Array<{ x: number; y: number }>,
  lastWheelHandler: null as ((e: unknown) => void) | null,
  stageHandle: null as FakeStageHandle | null,
}));

vi.mock('react-konva', async () => {
  const ReactMod = await import('react');

  const Stage = ReactMod.forwardRef(function MockStage(
    props: Record<string, unknown>,
    ref: React.ForwardedRef<FakeStageHandle>,
  ) {
    const handleRef = ReactMod.useRef<FakeStageHandle | null>(null);
    if (!handleRef.current) {
      const h: FakeStageHandle = {
        _scale: 1,
        _x: 0,
        _y: 0,
        _drawCount: 0,
        scale(pt) { h._scale = pt.x; },
        scaleX() { return h._scale; },
        position(pt) { h._x = pt.x; h._y = pt.y; },
        x() { return h._x; },
        y() { return h._y; },
        batchDraw() { h._drawCount += 1; },
        getPointerPosition() { return { x: 400, y: 300 }; },
        container() { return { style: { cursor: '' } }; },
        getStage() { return h; },
      };
      handleRef.current = h;
    }
    konvaSpy.stageHandle = handleRef.current;
    konvaSpy.lastWheelHandler = (props.onWheel as ((e: unknown) => void) | undefined) ?? null;
    ReactMod.useImperativeHandle(ref, () => handleRef.current!, []);
    return ReactMod.createElement('div', { 'data-mock-stage': 'true' }, props.children as React.ReactNode);
  });

  const Layer = (props: Record<string, unknown>) =>
    ReactMod.createElement('div', { 'data-mock-layer': 'true' }, props.children as React.ReactNode);

  const Group = ReactMod.forwardRef(function MockGroup(
    props: Record<string, unknown>,
    ref: React.ForwardedRef<unknown>,
  ) {
    if (props.draggable) {
      konvaSpy.frameCardGroupRenders += 1;
      konvaSpy.frameCardRenderPositions.push({
        x: Number(props.x ?? 0),
        y: Number(props.y ?? 0),
      });
    }
    ReactMod.useImperativeHandle(
      ref,
      () => ({
        x: () => Number(props.x ?? 0),
        y: () => Number(props.y ?? 0),
        position: () => {},
        getLayer: () => ({ batchDraw: () => {} }),
      }),
      [props.x, props.y],
    );
    return ReactMod.createElement('div', { 'data-mock-group': 'true' }, props.children as React.ReactNode);
  });

  const Leaf = () => null;
  return { Stage, Layer, Group, Rect: Leaf, Text: Leaf, Arrow: Leaf };
});

import StoryboardCanvas, { type ViewportHandle } from '../../../../packages/storyboard-canvas/src/StoryboardCanvas';
import { createDeferredViewSaver } from '../../../../packages/storyboard-canvas/src/viewSync';
import type { CanvasConnection, CanvasFrame, StoryboardCanvasConfig, ViewState } from '../../../../packages/storyboard-canvas/src/index';

// Lightweight DOM tree sufficient for react-dom/client createRoot in Node.
class MiniNode {
  nodeType: number;
  nodeName: string;
  tagName: string;
  ownerDocument: MiniDocument | null = null;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  nodeValue: string | null = null;
  style: Record<string, unknown> = {};
  attrs = new Map<string, string>();
  listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  tabIndex = -1;

  constructor(nodeType: number, name: string, doc: MiniDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = name;
    this.tagName = name;
    this.ownerDocument = doc;
  }

  get firstChild(): MiniNode | null { return this.childNodes[0] ?? null; }
  get lastChild(): MiniNode | null { return this.childNodes[this.childNodes.length - 1] ?? null; }
  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return i >= 0 ? (this.parentNode.childNodes[i + 1] ?? null) : null;
  }
  get previousSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return i > 0 ? (this.parentNode.childNodes[i - 1] ?? null) : null;
  }
  get textContent(): string {
    if (this.nodeType === 3) return this.nodeValue ?? '';
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    if (this.nodeType === 3) {
      this.nodeValue = v;
      return;
    }
    this.childNodes = [];
    if (v) {
      this.appendChild(new MiniNode(3, '#text', this.ownerDocument));
      this.childNodes[0].nodeValue = v;
    }
  }
  appendChild(child: MiniNode): MiniNode {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  insertBefore(child: MiniNode, before: MiniNode | null): MiniNode {
    if (!before) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    const idx = this.childNodes.indexOf(before);
    child.parentNode = this;
    if (idx < 0) this.childNodes.push(child);
    else this.childNodes.splice(idx, 0, child);
    return child;
  }
  removeChild(child: MiniNode): MiniNode {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) this.childNodes.splice(idx, 1);
    child.parentNode = null;
    return child;
  }
  setAttribute(k: string, v: string): void { this.attrs.set(k, String(v)); }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  removeAttribute(k: string): void { this.attrs.delete(k); }
  addEventListener(type: string, fn: EventListenerOrEventListenerObject): void {
    let set = this.listeners.get(type);
    if (!set) { set = new Set(); this.listeners.set(type, set); }
    set.add(fn);
  }
  removeEventListener(type: string, fn: EventListenerOrEventListenerObject): void {
    this.listeners.get(type)?.delete(fn);
  }
  contains(other: MiniNode | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  focus(): void {}
}

class MiniDocument extends MiniNode {
  defaultView: unknown;
  documentElement: MiniNode;
  body: MiniNode;
  activeElement: MiniNode | null = null;
  constructor(win: unknown) {
    super(9, '#document', null);
    this.defaultView = win;
    this.documentElement = new MiniNode(1, 'HTML', this);
    this.body = new MiniNode(1, 'BODY', this);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
  }
  createElement(tag: string): MiniNode {
    return new MiniNode(1, tag.toUpperCase(), this);
  }
  createElementNS(_ns: string, tag: string): MiniNode {
    return new MiniNode(1, tag.toUpperCase(), this);
  }
  createTextNode(text: string): MiniNode {
    const n = new MiniNode(3, '#text', this);
    n.nodeValue = String(text);
    return n;
  }
  createComment(data: string): MiniNode {
    const n = new MiniNode(8, '#comment', this);
    n.nodeValue = String(data);
    return n;
  }
}

function installMiniDom() {
  const saved = {
    window: (globalThis as Record<string, unknown>).window,
    document: (globalThis as Record<string, unknown>).document,
    Node: (globalThis as Record<string, unknown>).Node,
    Element: (globalThis as Record<string, unknown>).Element,
    HTMLElement: (globalThis as Record<string, unknown>).HTMLElement,
    HTMLIFrameElement: (globalThis as Record<string, unknown>).HTMLIFrameElement,
    ResizeObserver: (globalThis as Record<string, unknown>).ResizeObserver,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  };

  class MockIFrameElement extends MiniNode {}

  const winListeners = new Map<string, Set<() => void>>();
  const rafCallbacks = new Map<number, FrameRequestCallback>();
  let nextRafId = 1;

  const win: Record<string, unknown> = {
    addEventListener: (type: string, fn: () => void) => {
      let set = winListeners.get(type);
      if (!set) { set = new Set(); winListeners.set(type, set); }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      winListeners.get(type)?.delete(fn);
    },
    dispatchWindowEvent: (type: string) => {
      for (const fn of winListeners.get(type) ?? []) fn();
    },
    Node: MiniNode,
    Element: MiniNode,
    HTMLElement: MiniNode,
    HTMLIFrameElement: MockIFrameElement,
    Event: class {},
  };

  const doc = new MiniDocument(win);
  win.document = doc;

  const requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = nextRafId++;
    rafCallbacks.set(id, cb);
    return id;
  };
  const cancelAnimationFrame = (id: number) => {
    rafCallbacks.delete(id);
  };

  class MockResizeObserver {
    observe() {}
    disconnect() {}
  }

  (globalThis as Record<string, unknown>).window = win;
  (globalThis as Record<string, unknown>).document = doc;
  (globalThis as Record<string, unknown>).Node = MiniNode;
  (globalThis as Record<string, unknown>).Element = MiniNode;
  (globalThis as Record<string, unknown>).HTMLElement = MiniNode;
  (globalThis as Record<string, unknown>).HTMLIFrameElement = MockIFrameElement;
  (globalThis as Record<string, unknown>).ResizeObserver = MockResizeObserver;
  (globalThis as Record<string, unknown>).requestAnimationFrame = requestAnimationFrame;
  (globalThis as Record<string, unknown>).cancelAnimationFrame = cancelAnimationFrame;
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  win.requestAnimationFrame = requestAnimationFrame;
  win.cancelAnimationFrame = cancelAnimationFrame;

  const container = doc.createElement('div');
  doc.body.appendChild(container);

  return {
    container,
    flushRaf: () => {
      const entries = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of entries) cb(16.67);
    },
    getPendingRafCount: () => rafCallbacks.size,
    dispatchWindowEvent: (type: string) => (win.dispatchWindowEvent as (t: string) => void)(type),
    teardown: () => {
      (globalThis as Record<string, unknown>).window = saved.window;
      (globalThis as Record<string, unknown>).document = saved.document;
      (globalThis as Record<string, unknown>).Node = saved.Node;
      (globalThis as Record<string, unknown>).Element = saved.Element;
      (globalThis as Record<string, unknown>).HTMLElement = saved.HTMLElement;
      (globalThis as Record<string, unknown>).HTMLIFrameElement = saved.HTMLIFrameElement;
      (globalThis as Record<string, unknown>).ResizeObserver = saved.ResizeObserver;
      (globalThis as Record<string, unknown>).requestAnimationFrame = saved.requestAnimationFrame;
      (globalThis as Record<string, unknown>).cancelAnimationFrame = saved.cancelAnimationFrame;
      (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = saved.IS_REACT_ACT_ENVIRONMENT;
    },
  };
}

const TEST_CONFIG: StoryboardCanvasConfig = {
  frameTypeStyles: {
    scene: { bg: '#0c1a2e', accent: '#3B82F6', label: 'SCENE' },
  },
  defaultFrameStyle: { bg: '#0e1018', accent: '#94a3b8', label: 'FRAME' },
};

function makeBoard(frameCount: number, connCount: number): {
  frames: CanvasFrame[];
  connections: CanvasConnection[];
} {
  const frames: CanvasFrame[] = Array.from({ length: frameCount }, (_, i) => ({
    id: `f-${i}`,
    type: 'scene',
    title: `Scene ${i}`,
    summary: `Beat summary ${i}.`,
    position: { x: i * 260, y: 100 },
    size: { width: 220, height: 120 },
    badges: [{ text: 'SPEC', color: '#22C55E' }],
  }));
  const connections: CanvasConnection[] = Array.from({ length: connCount }, (_, i) => ({
    id: `c-${i}`,
    fromFrameId: frames[i % frameCount].id,
    toFrameId: frames[(i + 1) % frameCount].id,
    type: 'sequence',
  }));
  return { frames, connections };
}

describe('64d9b1d0 — Mounted React 19 render-count proof for StoryboardCanvas', () => {
  let dom: ReturnType<typeof installMiniDom>;
  let root: Root | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    konvaSpy.frameCardGroupRenders = 0;
    konvaSpy.frameCardRenderPositions = [];
    konvaSpy.lastWheelHandler = null;
    konvaSpy.stageHandle = null;
    dom = installMiniDom();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    dom.teardown();
    vi.useRealTimers();
  });

  it('triggers ZERO FrameCard & ZERO parent re-renders across 60 wheel pan ticks, coalesces zoom to 1 rAF/frame, defers storage writes, and isolates selection updates', () => {
    const { frames, connections } = makeBoard(20, 25);
    const viewStateEvents: ViewState[] = [];
    const storageWrites: Array<{ boardId: string; view: ViewState }> = [];
    let parentRenderCount = 0;
    let setSelectionExternal: ((id: string | null) => void) | null = null;
    let viewportHandleRef: React.RefObject<ViewportHandle | null> | null = null;

    // Count how many times AccessibleFrameList reads the type label via config.
    let typeLabelAccessCount = 0;
    const instrumentedConfig: StoryboardCanvasConfig = {
      ...TEST_CONFIG,
      frameTypeStyles: {
        scene: {
          bg: '#0c1a2e',
          accent: '#3B82F6',
          get label() {
            typeLabelAccessCount += 1;
            return 'SCENE';
          },
        },
      },
    };

    function ParentHarness() {
      parentRenderCount += 1;
      const [scale, setScale] = useState(1);
      const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
      setSelectionExternal = setSelectedFrameId;

      const canvasRef = useRef<ViewportHandle | null>(null);
      viewportHandleRef = canvasRef;

      const saverRef = useRef<ReturnType<typeof createDeferredViewSaver> | null>(null);
      if (saverRef.current === null) {
        saverRef.current = createDeferredViewSaver(
          (boardId, view) => storageWrites.push({ boardId, view }),
          150,
        );
      }

      const handleViewStateChange = useCallback((v: ViewState) => {
        viewStateEvents.push(v);
        setScale(v.scale);
        saverRef.current!.schedule('board-1', v);
      }, []);

      const handleSelectFrame = useCallback((id: string | null) => {
        setSelectedFrameId(id);
      }, []);

      const handleSelectConnection = useCallback(() => {}, []);
      const handleFramePositionChange = useCallback(() => {}, []);

      useEffect(() => {
        const saver = saverRef.current!;
        const flushPending = () => saver.flush();
        window.addEventListener('pagehide', flushPending);
        return () => {
          window.removeEventListener('pagehide', flushPending);
          saver.flush();
        };
      }, []);

      const stableFrames = useMemo(() => frames, []);
      const stableConnections = useMemo(() => connections, []);

      return React.createElement(
        'div',
        { 'data-scale': String(scale) },
        React.createElement(StoryboardCanvas, {
          ref: canvasRef,
          boardKey: 'board-1',
          frames: stableFrames,
          connections: stableConnections,
          config: instrumentedConfig,
          selectedFrameId,
          onSelectFrame: handleSelectFrame,
          onSelectConnection: handleSelectConnection,
          onFramePositionChange: handleFramePositionChange,
          onViewStateChange: handleViewStateChange,
        }),
      );
    }

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(ParentHarness));
    });

    // Baseline after initial mount of 20 frames.
    expect(parentRenderCount).toBe(1);
    expect(konvaSpy.frameCardGroupRenders).toBe(20);
    const baselineLabelReads = typeLabelAccessCount;
    expect(baselineLabelReads).toBeGreaterThanOrEqual(20);
    expect(konvaSpy.lastWheelHandler).not.toBeNull();
    expect(konvaSpy.stageHandle).not.toBeNull();

    // ── 1. Fire 60 plain wheel PAN ticks within 1 animation frame ───────────
    act(() => {
      for (let i = 1; i <= 60; i++) {
        konvaSpy.lastWheelHandler!({
          evt: {
            preventDefault: () => {},
            ctrlKey: false,
            metaKey: false,
            deltaX: 5,
            deltaY: 3,
          },
        });
      }
    });

    // Stage moved immediately on all 60 ticks, zero rAF emissions yet, zero re-renders!
    expect(konvaSpy.stageHandle!.x()).toBe(-300);
    expect(konvaSpy.stageHandle!.y()).toBe(-180);
    expect(viewStateEvents).toHaveLength(0);
    expect(dom.getPendingRafCount()).toBe(1);

    // Flush the single rAF: emits 1 coalesced ViewState; scale unchanged -> 0 parent re-renders!
    act(() => {
      dom.flushRaf();
    });
    expect(viewStateEvents).toEqual([{ scale: 1, x: -300, y: -180 }]);
    expect(parentRenderCount).toBe(1); // ZERO parent re-renders on wheel pan!
    expect(konvaSpy.frameCardGroupRenders).toBe(20); // ZERO FrameCard re-renders!
    expect(typeLabelAccessCount).toBe(baselineLabelReads); // ZERO AccessibleFrameList re-renders!
    expect(storageWrites).toHaveLength(0); // ZERO synchronous storage writes during pan!

    // After trailing settle window (150ms), 1 deferred storage write commits final pan coords.
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(storageWrites).toEqual([{ boardId: 'board-1', view: { scale: 1, x: -300, y: -180 } }]);

    // ── 2. Fire 60 Ctrl+wheel ZOOM ticks within 1 animation frame ───────────
    act(() => {
      for (let i = 1; i <= 60; i++) {
        konvaSpy.lastWheelHandler!({
          evt: {
            preventDefault: () => {},
            ctrlKey: true,
            metaKey: false,
            deltaX: 0,
            deltaY: -10,
          },
        });
      }
    });

    // ViewportHandle.getScale() is synchronous even before rAF fires!
    const syncScale = viewportHandleRef!.current!.getScale();
    expect(syncScale).toBeGreaterThan(1);
    expect(dom.getPendingRafCount()).toBe(1);
    expect(viewStateEvents).toHaveLength(1);

    // Flush rAF: 1 zoom update -> parent updates scale once, StoryboardCanvas + FrameCards skip!
    act(() => {
      dom.flushRaf();
    });
    expect(viewStateEvents).toHaveLength(2);
    expect(viewStateEvents[1].scale).toBeCloseTo(syncScale, 6);
    expect(parentRenderCount).toBe(2); // 1 parent update for zoom readout
    expect(konvaSpy.frameCardGroupRenders).toBe(20); // STILL ZERO FrameCard re-renders!
    expect(typeLabelAccessCount).toBe(baselineLabelReads); // STILL ZERO AccessibleFrameList re-renders!

    // ── 3. Selection isolation on 20-frame board ────────────────────────────
    act(() => {
      setSelectionExternal!('f-0');
    });
    expect(konvaSpy.frameCardGroupRenders).toBe(21); // ONLY 1 card (f-0) re-rendered!

    act(() => {
      setSelectionExternal!('f-1');
    });
    expect(konvaSpy.frameCardGroupRenders).toBe(23); // ONLY 2 cards (f-0 & f-1) re-rendered!

    // ── 4. Unmount cancels pending rAF so detached callbacks never fire ─────
    act(() => {
      konvaSpy.lastWheelHandler!({
        evt: {
          preventDefault: () => {},
          ctrlKey: false,
          metaKey: false,
          deltaX: 12,
          deltaY: 12,
        },
      });
    });
    expect(dom.getPendingRafCount()).toBe(1);
    const eventsBeforeUnmount = viewStateEvents.length;

    act(() => {
      root!.unmount();
      root = null;
    });
    expect(dom.getPendingRafCount()).toBe(0);
    act(() => {
      dom.flushRaf();
    });
    expect(viewStateEvents).toHaveLength(eventsBeforeUnmount);

    console.info(
      '[64d9b1d0-render-proof]',
      JSON.stringify({
        frames: 20,
        wheelPanTicks: 60,
        wheelZoomTicks: 60,
        frameCardRendersAfter120WheelTicks: 0,
        parentRendersDuring60PanTicks: 0,
        selectionSwitchCardRenders: 2,
        rafEventsEmittedFor120WheelTicks: 2,
      }),
    );
  });

  it('flushes pending rAF view sync into deferred storage saver on pagehide before reload', () => {
    const { frames, connections } = makeBoard(4, 3);
    const storageWrites: Array<{ boardId: string; view: ViewState }> = [];

    function ReloadHarness() {
      const saverRef = useRef<ReturnType<typeof createDeferredViewSaver> | null>(null);
      if (saverRef.current === null) {
        saverRef.current = createDeferredViewSaver(
          (boardId, view) => storageWrites.push({ boardId, view }),
          150,
        );
      }

      const handleViewStateChange = useCallback((v: ViewState) => {
        saverRef.current!.schedule('board-reload', v);
      }, []);

      useEffect(() => {
        const saver = saverRef.current!;
        const flushPending = () => saver.flush();
        window.addEventListener('pagehide', flushPending);
        return () => {
          window.removeEventListener('pagehide', flushPending);
          saver.flush();
        };
      }, []);

      return React.createElement(StoryboardCanvas, {
        boardKey: 'board-reload',
        frames,
        connections,
        config: TEST_CONFIG,
        onViewStateChange: handleViewStateChange,
      });
    }

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(ReloadHarness));
    });

    // Pan without flushing rAF or waiting 150ms.
    act(() => {
      konvaSpy.lastWheelHandler!({
        evt: { preventDefault: () => {}, ctrlKey: false, metaKey: false, deltaX: 42, deltaY: 18 },
      });
    });
    expect(dom.getPendingRafCount()).toBe(1);
    expect(storageWrites).toHaveLength(0);

    // Simulate browser tab reload/navigation (`pagehide`): child flushes rAF → parent flushes storage!
    act(() => {
      dom.dispatchWindowEvent('pagehide');
    });
    expect(dom.getPendingRafCount()).toBe(0);
    expect(storageWrites).toEqual([{ boardId: 'board-reload', view: { scale: 1, x: -42, y: -18 } }]);
  });
});

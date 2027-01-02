// @vitest-environment happy-dom
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / canvasIntegration.dom.test.tsx ───────────────────
//
// Real-boundary mounted DOM tests verifying the built `@storyboard-os/canvas`
// StoryboardCanvas (real react-konva + Konva.Stage) declarative
// `initialViewState`, imperative `ViewportHandle.setView`, `boardKey` swap
// behavior, and end-to-end `usePersistedBoardView` integration.
//
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SCALE,
  MIN_SCALE,
  StoryboardCanvas,
  zoomFromCenter,
  type CanvasFrame,
  type StoryboardCanvasConfig,
  type ViewportHandle,
  type ViewState,
} from '@storyboard-os/canvas';
import { createBoardViewStorage } from './boardViewStorage';
import { usePersistedBoardView } from './usePersistedBoardView';

const CONFIG: StoryboardCanvasConfig = {
  frameTypeStyles: {
    scene: { bg: '#0c1a2e', accent: '#3B82F6', label: 'SCENE' },
  },
  connectionTypeStyles: {
    sequence: { stroke: '#475569', strokeWidth: 1.5 },
  },
};

function makeFrames(prefix: string, offsetX = 0): CanvasFrame[] {
  return [
    {
      id: `${prefix}-1`,
      type: 'scene',
      title: `${prefix} One`,
      summary: 'Beat 1',
      position: { x: offsetX, y: 0 },
      size: { width: 220, height: 140 },
    },
    {
      id: `${prefix}-2`,
      type: 'scene',
      title: `${prefix} Two`,
      summary: 'Beat 2',
      position: { x: offsetX + 400, y: 200 },
      size: { width: 220, height: 140 },
    },
  ];
}

function createStub2dContext(): CanvasRenderingContext2D {
  const base: Record<string, unknown> = {
    canvas: { width: 1000, height: 700 },
    imageSmoothingEnabled: true,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    measureText: (text: string) => ({ width: text.length * 7 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
    getLineDash: () => [],
  };
  return new Proxy(base, {
    get(target, prop: string | symbol) {
      if (typeof prop === 'string' && prop in target) {
        return target[prop];
      }
      return () => {};
    },
    set(target, prop: string | symbol, value: unknown) {
      if (typeof prop === 'string') {
        target[prop] = value;
      }
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

let origResizeObserver: typeof globalThis.ResizeObserver | undefined;
let origGetContext: typeof HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = vi.fn(() => createStub2dContext()) as unknown as typeof HTMLCanvasElement.prototype.getContext;

  origResizeObserver = globalThis.ResizeObserver;
  class StubResizeObserver {
    private cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb;
    }
    observe(target: Element) {
      this.cb(
        [{ target, contentRect: { width: 1000, height: 700 } } as unknown as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = StubResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  HTMLCanvasElement.prototype.getContext = origGetContext;
  if (origResizeObserver !== undefined) {
    globalThis.ResizeObserver = origResizeObserver;
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('StoryboardCanvas initialViewState, setView, and boardKey swap (real Konva Stage, happy-dom)', () => {
  it('pans, moves a selected card and toggles its fan without dragging', () => {
    const frames = makeFrames('a');
    const child = { ...frames[1]!, parentFrameId: 'a-1' };
    const onViewStateChange = vi.fn();
    const onFramePositionChange = vi.fn();
    const onToggleCollapse = vi.fn();
    const props = {
      frames: [frames[0]!, child], connections: [], config: CONFIG,
      selectedFrameId: 'a-1', initialViewState: { scale: 1.5, x: 40, y: 20 },
      onViewStateChange, onFramePositionChange, onToggleCollapse,
    };
    const ui = render(<StoryboardCanvas {...props} />);
    const press = (name: string) => fireEvent.click(ui.getByRole('button', { name }));
    press('Pan right');
    press('Pan up');
    expect(onViewStateChange).toHaveBeenLastCalledWith({ scale: 1.5, x: -40, y: 100 });
    press('Move frame left');
    press('Move frame down');
    expect(onFramePositionChange).toHaveBeenLastCalledWith('a-1', { x: -16, y: 16 });
    expect(ui.getAllByRole('option')).toHaveLength(2);
    expect(ui.container.querySelector('[role=option][aria-expanded]')).toBeNull();
    press('Collapse fan');
    expect(onToggleCollapse).toHaveBeenCalledWith('a-1');
    ui.rerender(<StoryboardCanvas {...props} collapsedIds={['a-1']} />);
    expect(ui.getAllByRole('option')).toHaveLength(1);
    expect(ui.getByRole('button', { name: 'Expand fan' }).getAttribute('aria-expanded')).toBe('false');
    press('Expand fan');
    expect(onToggleCollapse).toHaveBeenCalledTimes(2);
  });

  it('omits Move frame controls on read-only boards and supports controlled childCountById for pre-filtered fans', () => {
    const frames = makeFrames('ro');
    const onToggleCollapse = vi.fn();
    const ui = render(
      <StoryboardCanvas
        frames={[frames[0]!]}
        connections={[]}
        config={CONFIG}
        selectedFrameId="ro-1"
        collapsedIds={['ro-1']}
        childCountById={{ 'ro-1': 2 }}
        onToggleCollapse={onToggleCollapse}
      />,
    );
    expect(ui.getByRole('button', { name: 'Pan right' })).toBeTruthy();
    expect(ui.queryByRole('button', { name: 'Move frame left' })).toBeNull();
    const expandBtn = ui.getByRole('button', { name: 'Expand fan' });
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(expandBtn);
    expect(onToggleCollapse).toHaveBeenCalledWith('ro-1');
  });

  it('applies valid initialViewState on mount without running autoFit or echoing onViewStateChange', () => {
    const onViewStateChange = vi.fn();
    const ref = React.createRef<ViewportHandle>();

    const { rerender } = render(
      <StoryboardCanvas
        ref={ref}
        boardKey="seq-1"
        frames={makeFrames('a')}
        connections={[]}
        config={CONFIG}
        autoFit
        initialViewState={{ scale: 1.65, x: -120, y: 45 }}
        onViewStateChange={onViewStateChange}
      />,
    );

    expect(ref.current!.getScale()).toBeCloseTo(1.65, 5);
    expect(onViewStateChange).not.toHaveBeenCalled();

    // Prove Stage x & y (not just scale) were applied to the real Konva Stage by
    // calling zoomIn() which reads stage.scaleX(), stage.x(), stage.y() directly.
    act(() => {
      ref.current!.zoomIn();
    });
    const expectedZoomed = zoomFromCenter({ scale: 1.65, x: -120, y: 45 }, 1000, 700, 1.2);
    const zoomed = onViewStateChange.mock.calls[0][0] as ViewState;
    expect(zoomed.scale).toBeCloseTo(expectedZoomed.scale, 5);
    expect(zoomed.x).toBeCloseTo(expectedZoomed.x, 5);
    expect(zoomed.y).toBeCloseTo(expectedZoomed.y, 5);

    // User updates view imperatively -> parent re-render with a fresh object literal on
    // the SAME boardKey must NOT snap the camera back.
    act(() => {
      ref.current!.setView({ scale: 2.1, x: -300, y: -90 });
    });
    expect(ref.current!.getScale()).toBeCloseTo(2.1, 5);
    expect(onViewStateChange).toHaveBeenLastCalledWith({ scale: 2.1, x: -300, y: -90 });

    rerender(
      <StoryboardCanvas
        ref={ref}
        boardKey="seq-1"
        frames={makeFrames('a')}
        connections={[]}
        config={CONFIG}
        autoFit
        initialViewState={{ scale: 1.65, x: -120, y: 45 }}
        onViewStateChange={onViewStateChange}
      />,
    );
    expect(ref.current!.getScale()).toBeCloseTo(2.1, 5);
  });

  it('clamps scale on ViewportHandle.setView, supports notify:false, and ignores non-finite inputs', () => {
    const onViewStateChange = vi.fn();
    const ref = React.createRef<ViewportHandle>();

    render(
      <StoryboardCanvas
        ref={ref}
        boardKey="seq-clamp"
        frames={makeFrames('c')}
        connections={[]}
        config={CONFIG}
        autoFit={false}
        onViewStateChange={onViewStateChange}
      />,
    );

    act(() => {
      ref.current!.setView({ scale: 99, x: 25, y: -40 });
    });
    expect(ref.current!.getScale()).toBe(MAX_SCALE);
    expect(onViewStateChange).toHaveBeenLastCalledWith({ scale: MAX_SCALE, x: 25, y: -40 });

    act(() => {
      ref.current!.setView({ scale: 0.001, x: -10, y: 15 }, { notify: false });
    });
    expect(ref.current!.getScale()).toBe(MIN_SCALE);
    expect(onViewStateChange).toHaveBeenCalledTimes(1);

    // Non-finite inputs must be ignored without poisoning the Konva Stage
    act(() => {
      ref.current!.setView({ scale: Number.NaN, x: 0, y: 0 });
      ref.current!.setView({ scale: 1, x: Number.POSITIVE_INFINITY, y: 0 });
      ref.current!.setView({ scale: 1, x: 0, y: Number.NaN });
    });
    expect(ref.current!.getScale()).toBe(MIN_SCALE);
    expect(onViewStateChange).toHaveBeenCalledTimes(1);
  });

  it('re-applies new initialViewState on boardKey swap and falls back to autoFit when initialViewState is null or invalid', () => {
    const views: ViewState[] = [];
    const ref = React.createRef<ViewportHandle>();

    // 1. Invalid initialViewState (scale <= 0) + autoFit=true -> runs autoFit
    const { rerender } = render(
      <StoryboardCanvas
        ref={ref}
        boardKey="seq-1"
        frames={makeFrames('s1', 0)}
        connections={[]}
        config={CONFIG}
        autoFit
        initialViewState={{ scale: 0, x: 0, y: 0 }}
        onViewStateChange={(v) => views.push(v)}
      />,
    );
    expect(views).toHaveLength(1);
    expect(ref.current!.getScale()).toBeCloseTo(views[0].scale, 5);

    // 2. Swap to seq-2 with valid initialViewState -> applies saved view, suppresses autoFit
    rerender(
      <StoryboardCanvas
        ref={ref}
        boardKey="seq-2"
        frames={makeFrames('s2', 1200)}
        connections={[]}
        config={CONFIG}
        autoFit
        initialViewState={{ scale: 0.85, x: 77, y: -33 }}
        onViewStateChange={(v) => views.push(v)}
      />,
    );
    expect(ref.current!.getScale()).toBeCloseTo(0.85, 5);
    expect(views).toHaveLength(1);

    // 3. Swap to seq-3 with null initialViewState + autoFit=true -> runs autoFit on seq-3 frames
    rerender(
      <StoryboardCanvas
        ref={ref}
        boardKey="seq-3"
        frames={makeFrames('s3', 2000)}
        connections={[]}
        config={CONFIG}
        autoFit
        initialViewState={null}
        onViewStateChange={(v) => views.push(v)}
      />,
    );
    expect(views).toHaveLength(2);
    expect(ref.current!.getScale()).toBeCloseTo(views[1].scale, 5);
    expect(views[1].x).toBeLessThan(0);
  });

  it('integrates end-to-end with usePersistedBoardView across unsaved autoFit, user setView, and sequence swap', () => {
    vi.useFakeTimers();
    const storage = createBoardViewStorage('int-sb');
    storage.save('seq-b', { scale: 1.35, x: -75, y: 20 });
    const canvasRef = React.createRef<ViewportHandle>();

    function PersistedCanvasHarness({ boardKey }: { boardKey: string }) {
      const view = usePersistedBoardView({ storage, boardKey });
      return (
        <div data-scale={view.scale} data-autofit={String(view.autoFit)}>
          <StoryboardCanvas
            ref={canvasRef}
            boardKey={boardKey}
            frames={makeFrames(boardKey, 0)}
            connections={[]}
            config={CONFIG}
            initialViewState={view.initialViewState}
            autoFit={view.autoFit}
            onViewStateChange={view.handleViewStateChange}
          />
        </div>
      );
    }

    // 1. Mount unsaved seq-a -> autoFit runs, storage stays null
    const { rerender } = render(<PersistedCanvasHarness boardKey="seq-a" />);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(storage.load('seq-a')).toBeNull();

    // 2. User pans/zooms seq-a -> persisted after settle
    act(() => {
      canvasRef.current!.setView({ scale: 1.9, x: -220, y: 50 });
      vi.advanceTimersByTime(200);
    });
    expect(storage.load('seq-a')).toEqual({ scale: 1.9, x: -220, y: 50 });

    // 3. Swap to seq-b -> restores saved view without running autoFit over it
    rerender(<PersistedCanvasHarness boardKey="seq-b" />);
    expect(canvasRef.current!.getScale()).toBeCloseTo(1.35, 5);

    // 4. Swap back to seq-a -> restores the persisted user view!
    rerender(<PersistedCanvasHarness boardKey="seq-a" />);
    expect(canvasRef.current!.getScale()).toBeCloseTo(1.9, 5);
  });

  it('renders the over-density status badge with WCAG AA foreground contrast on dark navy', () => {
    const denseFrames: CanvasFrame[] = Array.from({ length: 100 }, (_, i) => ({
      id: `dense-${i}`,
      type: 'scene',
      title: `Dense ${i}`,
      summary: `Beat ${i}`,
      position: { x: (i % 10) * 260, y: Math.floor(i / 10) * 180 },
      size: { width: 220, height: 140 },
    }));

    const { container } = render(
      <StoryboardCanvas
        boardKey="dense-board"
        frames={denseFrames}
        connections={[]}
        config={CONFIG}
      />,
    );

    const badge = container.querySelector('[data-density-level="over"]') as HTMLElement | null;
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('role')).toBe('status');
    expect(badge?.textContent).toContain('Density over');
    // WCAG 2.2 SC 1.4.3: #FCA5A5 (~9.45:1 on #0f172a), never failing #DC2626 (3.70:1)
    expect(badge?.style.color).toMatch(/#fca5a5|rgb\(252,\s*165,\s*165\)/i);
    expect(badge?.style.color).not.toMatch(/#dc2626|rgb\(220,\s*38,\s*38\)/i);
  });
});

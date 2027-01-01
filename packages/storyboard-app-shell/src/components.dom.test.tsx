// @vitest-environment happy-dom
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  canonicalBoardDigest,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import type { ViewportHandle } from '@storyboard-os/canvas';
import { BrandMark, HANDBOOK_URL, useCompactViewport } from './BrandMark';
import { CorruptStoreRecovery } from './CorruptStoreRecovery';
import { ErrorBoundary } from './ErrorBoundary';
import { ViewControls } from './ViewControls';
import { TopologyToolbar } from './TopologyToolbar';
import { PatchReviewDrawer } from './PatchReviewDrawer';
import { isModalDialogOpen } from './history';
import { useProjectHistory } from './useProjectHistory';
import { useBoardShortcuts } from './useBoardShortcuts';
import type { DiscoveredPatchProposal } from './fsaBridge';

function makeBoard(): Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> {
  return {
    id: 'b1',
    title: 'Board',
    frames: [
      {
        id: 'f1',
        type: 'scene',
        title: 'Opening',
        summary: 'Start',
        position: { x: 0, y: 0 },
        size: { width: 220, height: 140 },
        content: {},
        annotations: [],
      },
      {
        id: 'f2',
        type: 'scene',
        title: 'Turn',
        summary: 'Middle',
        position: { x: 300, y: 0 },
        size: { width: 220, height: 140 },
        content: {},
        annotations: [],
      },
    ],
    connections: [{ id: 'c1', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' }],
  };
}

function makeProposalJson(
  board: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
  overrides: Record<string, unknown> = {},
): string {
  return JSON.stringify({
    kind: PATCH_PROPOSAL_KIND,
    schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
    proposalId: 'prop-alpha',
    domain: 'screenplay',
    projectId: 'p1',
    basePackDigest: canonicalBoardDigest(board),
    baseUpdatedAt: '2026-12-20T00:00:00Z',
    createdAt: '2026-12-20T00:01:00Z',
    authorNote: 'Tighten act break',
    variants: [
      {
        variantId: 'var-a',
        label: 'Sharper Opening',
        rationale: 'Raises stakes early',
        tradeOffs: 'Less setup time',
        personaId: 'showrunner-doctor',
        stanceLabel: 'Act 1 Hook',
        operations: [{ op: 'update_frame_meta', frameId: 'f1', title: 'Revised Opening' }],
      },
      {
        variantId: 'var-b',
        label: 'Invalid Op Variant',
        rationale: 'Attempts to delete missing frame',
        tradeOffs: 'Should fail simulation',
        operations: [{ op: 'remove_frame', frameId: 'missing-id' }],
      },
    ],
    ...overrides,
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as unknown as Record<string, unknown>).showOpenFilePicker;
  delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
  delete (window as unknown as Record<string, unknown>).alert;
});

describe('BrandMark & useCompactViewport (happy-dom)', () => {
  it('renders SO home link, Handbook link, optional slot, and hides Handbook when disabled', () => {
    const { rerender } = render(
      <BrandMark
        accent="#22d3ee"
        homeHref="/projects"
        topologyToolbarSlot={<span data-testid="slot">Slot</span>}
      />,
    );

    const home = screen.getByRole('link', { name: 'Storyboard OS Home' });
    expect(home.getAttribute('href')).toBe('/projects');
    expect(home.textContent).toBe('SO');

    const handbook = screen.getByRole('link', { name: 'Handbook' });
    expect(handbook.getAttribute('href')).toBe(HANDBOOK_URL);
    expect(handbook.getAttribute('target')).toBe('_blank');
    expect(screen.getByTestId('slot').textContent).toBe('Slot');

    rerender(<BrandMark showHandbookLink={false} />);
    expect(screen.queryByRole('link', { name: 'Handbook' })).toBeNull();
  });

  it('tracks window resize across the compact viewport breakpoint', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1440, writable: true, configurable: true });
    const { result } = renderHook(() => useCompactViewport(1280));
    expect(result.current).toBe(false);

    act(() => {
      Object.defineProperty(window, 'innerWidth', { value: 1024, writable: true, configurable: true });
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(true);

    act(() => {
      Object.defineProperty(window, 'innerWidth', { value: 1366, writable: true, configurable: true });
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(false);
  });
});

describe('ErrorBoundary (happy-dom)', () => {
  function Boom({ err }: { err: unknown }): React.ReactElement {
    throw err;
  }

  it('renders children when healthy and renders default handoff fallback on Error throw', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <ErrorBoundary handoffHref="/handoff">
        <div data-testid="ok">Board Ready</div>
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('ok').textContent).toBe('Board Ready');

    rerender(
      <ErrorBoundary handoffHref="/handoff">
        <Boom err={new Error('Konva mount exploded')} />
      </ErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Canvas failed to load');
    expect(alert.textContent).toContain('Konva mount exploded');
    const link = screen.getByRole('link', { name: 'View the handoff brief →' });
    expect(link.getAttribute('href')).toBe('/handoff');
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('renders custom fallback props and handles non-Error throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary
        fallbackTitle="Inspector unavailable"
        fallbackCtaHref="/projects"
      >
        <Boom err="string-failure" />
      </ErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Inspector unavailable');
    expect(alert.textContent).toContain('This view could not be rendered');
    expect(alert.textContent).toContain('string-failure');
    const cta = screen.getByRole('link', { name: 'Continue →' });
    expect(cta.getAttribute('href')).toBe('/projects');
  });
});

describe('CorruptStoreRecovery (happy-dom)', () => {
  it('invokes raw blob download and alerts only when no blob exists', async () => {
    const alertSpy = vi.fn();
    Object.defineProperty(window, 'alert', { value: alertSpy, writable: true, configurable: true });
    const onDownload = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    render(
      <CorruptStoreRecovery
        onDownloadRawBlob={onDownload}
        backHref="/custom-projects"
        backLabel="Back Home"
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('data-empty-kind')).toBe('corrupt-store');
    expect(screen.getByRole('link', { name: 'Back Home' }).getAttribute('href')).toBe(
      '/custom-projects',
    );

    const btn = screen.getByRole('button', { name: 'Download raw storage blob' });
    fireEvent.click(btn);
    await waitFor(() => expect(onDownload).toHaveBeenCalledTimes(1));
    expect(alertSpy).not.toHaveBeenCalled();

    fireEvent.click(btn);
    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));
  });
});

describe('ViewControls (happy-dom)', () => {
  it('offers a shortcut preference and hides inactive key hints without hiding the buttons', () => {
    const onShortcutsChange = vi.fn();
    const controls = (enabled: boolean) => (
      <ViewControls canvasRef={{ current: null }} scale={1}
        shortcutsEnabled={enabled} onShortcutsChange={onShortcutsChange} />
    );
    const { rerender } = render(controls(true));
    const toggle = () => screen.getByRole('checkbox', { name: 'Single-key shortcuts' }) as HTMLInputElement;
    expect(toggle().checked).toBe(true);
    fireEvent.click(toggle());
    expect(onShortcutsChange).toHaveBeenLastCalledWith(false);
    rerender(controls(false));
    expect(toggle().checked).toBe(false);
    for (const name of ['Fit board to screen', 'Reset zoom to 100%', 'Zoom out', 'Zoom in']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    fireEvent.click(toggle());
    expect(onShortcutsChange).toHaveBeenLastCalledWith(true);
  });

  it('displays scale percentage, wires viewport handle buttons, and handles hover and null refs', () => {
    const handle: ViewportHandle = {
      fitToFrames: vi.fn(),
      resetView: vi.fn(),
      setView: vi.fn(),
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
      centerOnFrame: vi.fn(),
      focusSubgraph: vi.fn(),
      getScale: vi.fn(() => 1),
    };
    const canvasRef = { current: handle };

    const { rerender } = render(<ViewControls canvasRef={canvasRef} scale={1.254} />);
    expect(screen.getByText('125%')).toBeTruthy();

    const fitBtn = screen.getByRole('button', { name: 'Fit board to screen (F)' });
    fireEvent.mouseEnter(fitBtn);
    fireEvent.mouseLeave(fitBtn);
    fireEvent.click(fitBtn);
    fireEvent.click(screen.getByRole('button', { name: 'Reset zoom to 100% (0)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out (−)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in (+)' }));

    expect(handle.fitToFrames).toHaveBeenCalledTimes(1);
    expect(handle.resetView).toHaveBeenCalledTimes(1);
    expect(handle.zoomOut).toHaveBeenCalledTimes(1);
    expect(handle.zoomIn).toHaveBeenCalledTimes(1);

    // Safe no-op when canvasRef.current is null
    rerender(<ViewControls canvasRef={{ current: null }} scale={0.5} />);
    expect(screen.getByText('50%')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in (+)' }));
  });
});

describe('TopologyToolbar (happy-dom)', () => {
  const frameOptions = [
    { value: 'scene', label: 'Scene' },
    { value: 'beat', label: 'Beat' },
  ] as const;
  const connOptions = [
    { value: 'sequence', label: 'Sequence' },
    { value: 'branch', label: 'Branch' },
  ] as const;
  const frames = [
    { id: 'f1', title: 'Opening' },
    { id: 'f2', title: 'Climax' },
  ];

  it('adds frames, duplicates, deletes, triggers undo/redo, and wires connections', () => {
    const onAddFrame = vi.fn(() => true);
    const onDuplicateSelected = vi.fn();
    const onDeleteSelected = vi.fn();
    const onAddConnection = vi.fn(() => true);
    const onArmConnect = vi.fn();
    const onConnectFromChange = vi.fn();
    const onConnectToChange = vi.fn();
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const onOpenPatchReview = vi.fn();
    const onSavePackToDisk = vi.fn();
    const onLinkFolder = vi.fn();

    const { rerender } = render(
      <TopologyToolbar
        frameTypeOptions={frameOptions}
        connectionTypeOptions={connOptions}
        frames={frames}
        selectedFrameId="f1"
        selectedConnectionId={null}
        density={{ level: 'warn', frameCount: 28, connectionCount: 24, edgeRatio: 0.86 }}
        banner={{ text: 'Approaching cap', tone: 'warn' }}
        undo={{ canUndo: true, canRedo: true, undoDepth: 3, redoDepth: 1, onUndo, onRedo }}
        connectArmed={false}
        connectFromId={null}
        connectToId={null}
        onArmConnect={onArmConnect}
        onConnectFromChange={onConnectFromChange}
        onConnectToChange={onConnectToChange}
        onAddFrame={onAddFrame}
        onDuplicateSelected={onDuplicateSelected}
        onAddConnection={onAddConnection}
        onDeleteSelected={onDeleteSelected}
        onOpenPatchReview={onOpenPatchReview}
        onSavePackToDisk={onSavePackToDisk}
        workspaceWatch={{
          supported: true,
          state: 'UNLINKED',
          folderName: null,
          pendingCount: 2,
          staleDigestCount: 0,
          onLinkFolder,
          onUnlinkFolder: vi.fn(),
          onReauthorizeFolder: vi.fn(),
        }}
      />,
    );

    expect(screen.getByRole('toolbar', { name: 'Board topology' })).toBeTruthy();
    expect(screen.getByText('28 beats · WARN')).toBeTruthy();
    expect(screen.getByText('Approaching cap')).toBeTruthy();

    // Change frame type and add
    fireEvent.change(screen.getByLabelText('New beat type'), { target: { value: 'beat' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(onAddFrame).toHaveBeenCalledWith('beat');

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(onDuplicateSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Review Patch (2)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Pack' }));
    fireEvent.click(screen.getByRole('button', { name: 'Link Folder' }));
    expect(onOpenPatchReview).toHaveBeenCalledTimes(1);
    expect(onSavePackToDisk).toHaveBeenCalledTimes(1);
    expect(onLinkFolder).toHaveBeenCalledTimes(1);

    // Click Connect -> arms wiring
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(onArmConnect).toHaveBeenCalledWith(true);

    // Rerender in armed connect state with distinct endpoints + WATCHING workspace + error banner + over density
    const onUnlinkFolder = vi.fn();
    rerender(
      <TopologyToolbar
        frameTypeOptions={frameOptions}
        connectionTypeOptions={connOptions}
        frames={frames}
        selectedFrameId={null}
        selectedConnectionId={null}
        addDisabled
        density={{ level: 'over', frameCount: 42, connectionCount: 40, edgeRatio: 0.95 }}
        banner={{ text: 'Cannot add more', tone: 'error' }}
        connectArmed={true}
        connectFromId="f1"
        connectToId="f2"
        onArmConnect={onArmConnect}
        onConnectFromChange={onConnectFromChange}
        onConnectToChange={onConnectToChange}
        onAddFrame={onAddFrame}
        onAddConnection={onAddConnection}
        onDeleteSelected={onDeleteSelected}
        workspaceWatch={{
          supported: true,
          state: 'WATCHING',
          folderName: 'my-work',
          pendingCount: 0,
          staleDigestCount: 1,
          onLinkFolder,
          onUnlinkFolder,
          onReauthorizeFolder: vi.fn(),
        }}
      />,
    );

    expect(screen.getByRole('alert').textContent).toBe('Cannot add more');
    expect(screen.getByText('42 beats · OVER')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Connection source'), { target: { value: 'f1' } });
    fireEvent.change(screen.getByLabelText('Connection target'), { target: { value: 'f2' } });
    fireEvent.change(screen.getByLabelText('Connection type'), { target: { value: 'branch' } });
    fireEvent.change(screen.getByLabelText('Connection label'), { target: { value: '  escalates  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Wire' }));

    expect(onAddConnection).toHaveBeenCalledWith({
      fromFrameId: 'f1',
      toFrameId: 'f2',
      type: 'branch',
      label: 'escalates',
    });

    fireEvent.click(screen.getByRole('button', { name: '● my-work' }));
    expect(onUnlinkFolder).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel wire' }));
    expect(onArmConnect).toHaveBeenCalledWith(false);

    // Re-authorize folder state + info banner
    const onReauthorizeFolder = vi.fn();
    rerender(
      <TopologyToolbar
        frameTypeOptions={frameOptions}
        connectionTypeOptions={connOptions}
        frames={frames}
        selectedFrameId={null}
        selectedConnectionId={null}
        banner={{ text: 'Saved', tone: 'info' }}
        connectArmed={false}
        connectFromId={null}
        connectToId={null}
        onArmConnect={onArmConnect}
        onConnectFromChange={onConnectFromChange}
        onConnectToChange={onConnectToChange}
        onAddFrame={onAddFrame}
        onAddConnection={onAddConnection}
        onDeleteSelected={onDeleteSelected}
        workspaceWatch={{
          supported: true,
          state: 'PERMISSION_PROMPT_REQUIRED',
          folderName: 'my-work',
          pendingCount: 0,
          staleDigestCount: 0,
          onLinkFolder,
          onUnlinkFolder,
          onReauthorizeFolder,
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Re-authorize Folder' }));
    expect(onReauthorizeFolder).toHaveBeenCalledTimes(1);
  });
});

describe('PatchReviewDrawer (happy-dom)', () => {
  it('renders empty state, queued multi-proposal switcher, stale warning, variant diffs, and commits accepted variant', async () => {
    const board = makeBoard();
    const freshText = makeProposalJson(board);
    const staleText = makeProposalJson(board, {
      proposalId: 'prop-stale',
      basePackDigest: 'deadbeef00001111',
    });

    const pending: DiscoveredPatchProposal[] = [
      {
        proposalId: 'prop-alpha',
        filename: 'alpha.storyboard-patch.json',
        projectId: 'p1',
        domain: 'screenplay',
        basePackDigest: canonicalBoardDigest(board),
        createdAt: '2026-12-20T00:01:00Z',
        lastModified: 2000,
        rawText: freshText,
      },
      {
        proposalId: 'prop-stale',
        filename: 'stale.storyboard-patch.json',
        projectId: 'p1',
        domain: 'screenplay',
        basePackDigest: 'deadbeef00001111',
        createdAt: '2026-12-20T00:02:00Z',
        lastModified: 1000,
        rawText: staleText,
      },
    ];

    const onAcceptVariant = vi.fn();
    const onClose = vi.fn();
    const onSelectProposalIndex = vi.fn();
    const onDismissProposal = vi.fn();

    // 1. Empty state
    const { rerender } = render(
      <PatchReviewDrawer
        domain="screenplay"
        currentBoard={board}
        onAcceptVariant={onAcceptVariant}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Review Contrastive Patch Proposal' })).toBeTruthy();
    expect(screen.getByText(/Generate a contrastive proposal locally/)).toBeTruthy();

    // 2. Queued proposals at index 0
    rerender(
      <PatchReviewDrawer
        domain="screenplay"
        currentBoard={board}
        pendingProposals={pending}
        activeProposalIndex={0}
        onSelectProposalIndex={onSelectProposalIndex}
        onDismissProposal={onDismissProposal}
        onAcceptVariant={onAcceptVariant}
        onClose={onClose}
      />,
    );

    await waitFor(() => expect(screen.getByText('Sharper Opening')).toBeTruthy());
    expect(screen.getByText('1 of 2 pending')).toBeTruthy();
    expect(screen.getByText('showrunner-doctor')).toBeTruthy();
    expect(screen.getByText('Act 1 Hook')).toBeTruthy();
    expect(screen.getByText(/Cannot apply cleanly/)).toBeTruthy();
    expect(screen.getByText(/Tighten act break/)).toBeTruthy();

    // Navigate queue and dismiss
    fireEvent.click(screen.getByRole('button', { name: 'Next pending proposal' }));
    expect(onSelectProposalIndex).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismissProposal).toHaveBeenCalledWith('prop-alpha');

    // Accept valid variant commits and closes
    fireEvent.click(screen.getByRole('button', { name: 'Accept & Commit to Undo Stack' }));
    expect(onAcceptVariant).toHaveBeenCalledTimes(1);
    expect(onAcceptVariant.mock.calls[0][1]).toBe('var-a');
    expect(onAcceptVariant.mock.calls[0][2]).toBe('prop-alpha');
    expect(onClose).toHaveBeenCalledTimes(1);

    // 3. Index 1 renders stale basePackDigest warning + Previous button
    rerender(
      <PatchReviewDrawer
        domain="screenplay"
        currentBoard={board}
        pendingProposals={pending}
        activeProposalIndex={1}
        onSelectProposalIndex={onSelectProposalIndex}
        onDismissProposal={onDismissProposal}
        onAcceptVariant={onAcceptVariant}
        onClose={onClose}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Stale Base Pack Digest/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Previous pending proposal' }));
    expect(onSelectProposalIndex).toHaveBeenCalledWith(0);
  });

  it('loads manual patches via File System Access picker and file input fallback, and surfaces invalid JSON errors', async () => {
    const board = makeBoard();
    const validText = makeProposalJson(board);
    const pending: DiscoveredPatchProposal[] = [
      {
        proposalId: 'prop-q',
        filename: 'queued.storyboard-patch.json',
        projectId: 'p1',
        domain: 'screenplay',
        basePackDigest: canonicalBoardDigest(board),
        createdAt: '2026-12-20T00:01:00Z',
        lastModified: 2000,
        rawText: validText,
      },
    ];

    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    (window as unknown as Record<string, unknown>).showSaveFilePicker = vi.fn();
    (window as unknown as Record<string, unknown>).showOpenFilePicker = vi
      .fn()
      .mockResolvedValueOnce([
        {
          name: 'bad.storyboard-patch.json',
          getFile: async () => ({ text: async () => '{broken-json' }),
          createWritable: async () => ({ write: async () => {}, close: async () => {} }),
        },
      ])
      .mockRejectedValueOnce(Object.assign(new Error('cancelled'), { name: 'AbortError' }));

    const onClose = vi.fn();
    render(
      <PatchReviewDrawer
        domain="screenplay"
        currentBoard={board}
        pendingProposals={pending}
        activeProposalIndex={0}
        onAcceptVariant={vi.fn()}
        onClose={onClose}
      />,
    );

    // Open via FSA picker -> loads invalid JSON -> shows Invalid Patch Proposal alert
    fireEvent.click(screen.getByRole('button', { name: 'Load Different Patch' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('PATCH_INVALID_JSON'));

    // Second click cancels via AbortError without clearing current manual state
    fireEvent.click(screen.getByRole('button', { name: 'Load Different Patch' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('PATCH_INVALID_JSON'));

    // Back to Queue restores queued proposal
    fireEvent.click(screen.getByRole('button', { name: 'Back to Queue (1)' }));
    await waitFor(() => expect(screen.getByText('Sharper Opening')).toBeTruthy());

    // File input fallback when FSA is absent
    delete (window as unknown as Record<string, unknown>).showOpenFilePicker;
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['{"kind":"wrong"}'], 'manual.storyboard-patch.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Invalid Patch Proposal'));

    // Close button
    fireEvent.click(screen.getByRole('button', { name: 'Close patch review drawer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('enforces modal semantics, Escape/backdrop close, Tab focus trap, opener focus restoration, and blocks global shortcuts while open', () => {
    const board = makeBoard();

    // 1. Connected opener captures focus before mount and restores focus on unmount
    const opener = document.createElement('button');
    opener.textContent = 'Open Patch Review';
    document.body.appendChild(opener);
    opener.focus();
    expect(document.activeElement).toBe(opener);

    const onClose = vi.fn();
    const { unmount } = render(
      <PatchReviewDrawer
        domain="screenplay"
        currentBoard={board}
        onAcceptVariant={vi.fn()}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Review Contrastive Patch Proposal' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(isModalDialogOpen(document)).toBe(true);

    const aside = dialog.querySelector('aside') as HTMLElement;
    expect(aside.getAttribute('tabindex')).toBe('-1');
    // Initial focus moved inside the drawer (not left on opener and not on hidden file input)
    expect(aside.contains(document.activeElement)).toBe(true);
    expect((document.activeElement as HTMLElement).tagName).toBe('BUTTON');

    const openBtn = screen.getByRole('button', { name: 'Open .storyboard-patch.json' });
    const closeBtn = screen.getByRole('button', { name: 'Close patch review drawer' });

    // Shift+Tab on first focusable element wraps to last focusable element
    openBtn.focus();
    const shiftTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      openBtn.dispatchEvent(shiftTab);
    });
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(closeBtn);

    // Tab on last focusable element wraps to first focusable element (skipping hidden file input)
    const forwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      closeBtn.dispatchEvent(forwardTab);
    });
    expect(forwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(openBtn);

    // Clicking inside <aside> does NOT dismiss; clicking backdrop DOES dismiss
    fireEvent.click(aside);
    expect(onClose).toHaveBeenCalledTimes(0);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Escape closes drawer and stops propagation before reaching window bubble listeners
    const bubbleListener = vi.fn();
    window.addEventListener('keydown', bubbleListener);
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      aside.dispatchEvent(escEvent);
    });
    window.removeEventListener('keydown', bubbleListener);
    expect(escEvent.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(bubbleListener).not.toHaveBeenCalled();

    // Unmount restores focus back to the connected opener
    unmount();
    expect(isModalDialogOpen(document)).toBe(false);
    expect(document.activeElement).toBe(opener);
    opener.remove();

    // 2. Disconnected opener does NOT attempt to restore focus to a removed element
    const detachedOpener = document.createElement('button');
    document.body.appendChild(detachedOpener);
    detachedOpener.focus();
    const focusSpy = vi.spyOn(detachedOpener, 'focus');

    const second = render(
      <PatchReviewDrawer
        domain="screenplay"
        currentBoard={board}
        onAcceptVariant={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    detachedOpener.remove();
    expect(detachedOpener.isConnected).toBe(false);
    focusSpy.mockClear();
    second.unmount();
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('blocks useProjectHistory and useBoardShortcuts while PatchReviewDrawer is open and resumes when closed', () => {
    const board = makeBoard();
    const fitSpy = vi.fn();
    const deleteSpy = vi.fn();
    const clearSpy = vi.fn();
    const extraPSpy = vi.fn();

    function IntegratedBoard() {
      const [drawerOpen, setDrawerOpen] = React.useState(true);
      const history = useProjectHistory({ step: 0 });
      const canvasRef = React.useRef<ViewportHandle | null>({
        fitToFrames: fitSpy,
        resetView: vi.fn(),
        setView: vi.fn(),
        zoomIn: vi.fn(),
        zoomOut: vi.fn(),
        centerOnFrame: vi.fn(),
        focusSubgraph: vi.fn(),
        getScale: () => 1,
      });

      useBoardShortcuts({
        canvasRef,
        onClearSelection: clearSpy,
        onDeleteSelected: deleteSpy,
        extraShortcuts: { p: extraPSpy },
      });

      return (
        <div>
          <span data-testid="step">{history.project.step}</span>
          <button type="button" onClick={() => history.commit({ step: history.project.step + 1 })}>
            Step
          </button>
          {drawerOpen && (
            <PatchReviewDrawer
              domain="screenplay"
              currentBoard={board}
              onAcceptVariant={vi.fn()}
              onClose={() => setDrawerOpen(false)}
            />
          )}
        </div>
      );
    }

    render(<IntegratedBoard />);
    fireEvent.click(screen.getByRole('button', { name: 'Step' }));
    expect(screen.getByTestId('step').textContent).toBe('1');

    // While drawer is open: Ctrl+Z, F, Delete, and extra 'p' must ALL be blocked!
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', cancelable: true }));
    });
    expect(screen.getByTestId('step').textContent).toBe('1');
    expect(fitSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(extraPSpy).not.toHaveBeenCalled();

    // Press Escape -> closes PatchReviewDrawer WITHOUT firing board onClearSelection!
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(clearSpy).not.toHaveBeenCalled();

    // After drawer closes: Ctrl+Z, F, Delete, and 'p' all work normally!
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', cancelable: true }));
    });
    expect(screen.getByTestId('step').textContent).toBe('0');
    expect(fitSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(extraPSpy).toHaveBeenCalledTimes(1);
  });
});

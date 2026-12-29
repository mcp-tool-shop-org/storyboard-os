// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StoryboardCanvas as KonvaBoard,
  createDeferredViewSaver,
  type CanvasFrame,
  type ViewportHandle,
  type ViewState,
} from '@storyboard-os/canvas';
import {
  BrandMark,
  ErrorBoundary,
  TopologyToolbar,
  ViewControls,
  createBoardViewStorage,
  isEditableKeyboardTarget,
  type TopologyBannerMessage,
  type TopologyOption,
  type TopologyUndoControls,
  type TopologyWorkspaceWatchControls,
} from '@storyboard-os/app-shell';
import {
  CONNECTION_TYPE_LABELS,
  FRAME_TYPE_LABELS,
  SCREENPLAY_CONNECTION_TYPES,
  SCREENPLAY_FRAME_TYPES,
  TABLE_READ_LEVEL_LABELS,
  getScreenplayFrameBadges,
  getScreenplayFrameSignal,
  getScreenplayReadiness,
  getScreenplayTableReadSignals,
  humanizeConnectionType,
  screenplayColors,
  type ScreenplayConnectionType,
  type ScreenplayFrameBasicsPatch,
  type ScreenplayFrameContent,
  type ScreenplayFrameType,
  type ScreenplayProgressSummary,
  type ScreenplayProjectProgress,
  type Storyboard,
} from '@storyboard-os/screenplay-domain';
import { textColors, type BoardDensity } from '@storyboard-os/core';
import {
  SCREENPLAY_BADGE_LEGEND,
  SCREENPLAY_CANVAS_CONFIG,
  SCREENPLAY_CONNECTION_COLORS,
  SCREENPLAY_LEGEND,
} from '../lib/screenplayCanvasConfig';
import { sceneFrameHref, sceneHandoffHref } from '../lib/routes';
import ScreenplayFrameInspector from './ScreenplayFrameInspector';
import ScreenplayTableReadDrawer from './ScreenplayTableReadDrawer';
import ScreenplayBeatEditPanel from './projects/ScreenplayBeatEditPanel';

const screenplayBoardViewStorage = createBoardViewStorage('screenplay-sb');

const FRAME_TYPE_OPTIONS: ReadonlyArray<TopologyOption<ScreenplayFrameType>> =
  SCREENPLAY_FRAME_TYPES.map(value => ({ value, label: FRAME_TYPE_LABELS[value] }));

const CONNECTION_TYPE_OPTIONS: ReadonlyArray<TopologyOption<ScreenplayConnectionType>> =
  SCREENPLAY_CONNECTION_TYPES.map(value => ({ value, label: CONNECTION_TYPE_LABELS[value] }));

export type ScreenplaySaveStatus =
  | 'saving'
  | 'saved'
  | { kind: 'failed'; message: string; code?: string }
  | null;

interface Props {
  storyboard: Storyboard;
  handoffHref?: string;
  backHref?: string;
  backLabel?: string;
  isStaticReference?: boolean;
  onFramePositionChange?: (frameId: string, position: { x: number; y: number }) => void;
  onBeatChange?: (
    frameId: string,
    basics: ScreenplayFrameBasicsPatch,
    content: Partial<ScreenplayFrameContent>,
  ) => void;
  onProgressChange?: (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => void;
  projectProgress?: ScreenplayProjectProgress;
  progressSummary?: ScreenplayProgressSummary;
  saveStatus?: ScreenplaySaveStatus;
  topology?: {
    addDisabled?: boolean;
    density?: BoardDensity;
    banner?: TopologyBannerMessage | null;
    undo?: TopologyUndoControls;
    onAddFrame: (type: ScreenplayFrameType, selectedFrameId?: string | null) => boolean;
    onDuplicateFrame?: (frameId: string) => boolean;
    onRemoveFrame: (frameId: string) => boolean;
    onAddConnection: (input: {
      fromFrameId: string;
      toFrameId: string;
      type: ScreenplayConnectionType;
      label?: string;
    }) => boolean;
    onUpdateConnection: (
      connectionId: string,
      patch: { type?: ScreenplayConnectionType; label?: string | null },
    ) => boolean;
    onRemoveConnection: (connectionId: string) => boolean;
    onOpenPatchReview?: () => void;
    onSavePackToDisk?: () => void;
    workspaceWatch?: TopologyWorkspaceWatchControls;
  };
}

function ScreenplayStoryboardCanvasInner({
  storyboard,
  handoffHref: customHandoffHref,
  backHref = '/',
  backLabel = 'Home',
  isStaticReference = false,
  onFramePositionChange,
  onBeatChange,
  onProgressChange,
  projectProgress,
  progressSummary,
  saveStatus,
  topology,
}: Props) {
  const handoffHref = customHandoffHref ?? sceneHandoffHref(storyboard.id);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [editingFrameId, setEditingFrameId] = useState<string | null>(null);
  const [showSignals, setShowSignals] = useState(false);
  const [connectArmed, setConnectArmed] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [connectToId, setConnectToId] = useState<string | null>(null);
  const [scale, setScale] = useState(1);

  const canvasRef = useRef<ViewportHandle | null>(null);
  const viewSaverRef = useRef<ReturnType<typeof createDeferredViewSaver> | null>(null);
  if (viewSaverRef.current === null) {
    viewSaverRef.current = createDeferredViewSaver((id, view) =>
      screenplayBoardViewStorage.save(id, view),
    );
  }

  const handleViewStateChange = useCallback(
    (v: ViewState) => {
      setScale(v.scale);
      viewSaverRef.current!.schedule(storyboard.id, v);
    },
    [storyboard.id],
  );

  useEffect(() => {
    const saver = viewSaverRef.current!;
    const flushPending = () => saver.flush();
    window.addEventListener('pagehide', flushPending);
    window.addEventListener('beforeunload', flushPending);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      window.removeEventListener('beforeunload', flushPending);
      saver.flush();
    };
  }, [storyboard.id]);

  // `P` toggles Table-Read Signals drawer (yields in inputs/textareas)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return;
      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setShowSignals(v => !v);
        setSelectedFrameId(null);
        setSelectedConnectionId(null);
        setEditingFrameId(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectFrame = useCallback(
    (id: string | null) => {
      if (connectArmed && id) {
        if (!connectFromId) setConnectFromId(id);
        else if (id !== connectFromId) setConnectToId(id);
        return;
      }
      setSelectedFrameId(id);
      setSelectedConnectionId(null);
      setEditingFrameId(null);
      if (id) setShowSignals(false);
    },
    [connectArmed, connectFromId],
  );

  const handleSelectConnection = useCallback((id: string | null) => {
    setSelectedConnectionId(id);
    setSelectedFrameId(null);
    setEditingFrameId(null);
    if (id) setShowSignals(false);
  }, []);

  const readiness = useMemo(() => getScreenplayReadiness(storyboard), [storyboard]);
  const tableRead = useMemo(() => getScreenplayTableReadSignals(storyboard), [storyboard]);

  const canvasFrames = useMemo<CanvasFrame[]>(() => {
    return storyboard.frames.map(frame => {
      const sig = getScreenplayFrameSignal(frame);
      return {
        id: frame.id,
        type: frame.type,
        title: frame.title,
        summary: sig.cardLine,
        position: frame.position,
        size: frame.size,
        badges: getScreenplayFrameBadges(frame),
      };
    });
  }, [storyboard.frames]);

  const selectedFrame = selectedFrameId
    ? storyboard.frames.find(f => f.id === selectedFrameId) ?? null
    : null;
  const selectedConnection = selectedConnectionId
    ? storyboard.connections.find(c => c.id === selectedConnectionId) ?? null
    : null;
  const connFromFrame = selectedConnection
    ? storyboard.frames.find(f => f.id === selectedConnection.fromFrameId)
    : null;
  const connToFrame = selectedConnection
    ? storyboard.frames.find(f => f.id === selectedConnection.toFrameId)
    : null;

  const trColor =
    tableRead.level === 'ready'
      ? screenplayColors.ready
      : tableRead.level === 'blocked'
        ? screenplayColors.blocked
        : tableRead.level === 'at_risk'
          ? screenplayColors.partial
          : screenplayColors.draft;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100vh', background: '#0b1120', overflow: 'hidden' }}>
      <header
        style={{
          minHeight: 48,
          padding: '6px 16px',
          background: 'rgba(15,23,42,0.97)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        <BrandMark accent={screenplayColors.amber} homeHref="/" />
        <a href={backHref} style={{ fontSize: 12, color: textColors.secondary, textDecoration: 'none', fontWeight: 600 }}>
          ← {backLabel}
        </a>
        <strong style={{ fontSize: 14, color: textColors.heading }}>{storyboard.title}</strong>
        <span style={{ fontSize: 11, color: textColors.secondary }}>
          {readiness.ready}/{readiness.total} SPEC · {tableRead.formattedLength}
        </span>

        <button
          type="button"
          onClick={() => {
            setShowSignals(v => !v);
            setSelectedFrameId(null);
            setSelectedConnectionId(null);
            setEditingFrameId(null);
          }}
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: '0.06em',
            padding: '4px 8px',
            borderRadius: 4,
            cursor: 'pointer',
            background: `${trColor}18`,
            border: `1px solid ${trColor}55`,
            color: trColor,
          }}
          title={tableRead.summary}
        >
          {TABLE_READ_LEVEL_LABELS[tableRead.level]} (P)
        </button>

        {progressSummary && (
          <span style={{ fontSize: 11, color: textColors.secondary }}>
            {progressSummary.doneChecklist}/{progressSummary.totalChecklist} checks · {progressSummary.doneTests}/{progressSummary.totalTests} tests
          </span>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {saveStatus === 'saving' && <span style={{ fontSize: 11, color: '#93c5fd' }}>Saving…</span>}
          {saveStatus === 'saved' && <span style={{ fontSize: 11, color: '#86efac' }}>Saved</span>}
          {saveStatus && typeof saveStatus === 'object' && (
            <span role="alert" style={{ fontSize: 11, color: '#fca5a5', fontWeight: 700 }}>
              {saveStatus.message}
            </span>
          )}
          <a
            href={handoffHref}
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#0b1120',
              background: screenplayColors.amber,
              padding: '5px 11px',
              borderRadius: 5,
              textDecoration: 'none',
            }}
          >
            Table-Read &amp; Compile →
          </a>
        </div>
      </header>

      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        <div
          style={{
            flex: 1,
            position: 'relative',
            minWidth: 0,
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            backgroundColor: '#0b1120',
          }}
        >
          <KonvaBoard
            ref={canvasRef}
            boardKey={storyboard.id}
            frames={canvasFrames}
            connections={storyboard.connections}
            config={SCREENPLAY_CANVAS_CONFIG}
            selectedFrameId={selectedFrameId}
            onSelectFrame={handleSelectFrame}
            selectedConnectionId={selectedConnectionId}
            onSelectConnection={handleSelectConnection}
            onFramePositionChange={onFramePositionChange}
            onViewStateChange={handleViewStateChange}
            autoFit
          />

          <ViewControls canvasRef={canvasRef} scale={scale} />

          {topology && (
            <TopologyToolbar
              frameTypeOptions={FRAME_TYPE_OPTIONS}
              connectionTypeOptions={CONNECTION_TYPE_OPTIONS}
              defaultFrameType="scene"
              defaultConnectionType="sequence"
              itemNoun="scene"
              frames={storyboard.frames.map(f => ({ id: f.id, title: f.title }))}
              selectedFrameId={selectedFrameId}
              selectedConnectionId={selectedConnectionId}
              addDisabled={Boolean(topology.addDisabled)}
              density={topology.density}
              banner={topology.banner ?? null}
              undo={topology.undo}
              connectArmed={connectArmed}
              connectFromId={connectFromId}
              connectToId={connectToId}
              onArmConnect={armed => {
                setConnectArmed(armed);
                if (!armed) {
                  setConnectFromId(null);
                  setConnectToId(null);
                }
              }}
              onConnectFromChange={setConnectFromId}
              onConnectToChange={setConnectToId}
              onAddFrame={type => topology.onAddFrame(type, selectedFrameId)}
              onDuplicateSelected={
                topology.onDuplicateFrame && selectedFrameId
                  ? () => { topology.onDuplicateFrame?.(selectedFrameId); }
                  : undefined
              }
              onAddConnection={topology.onAddConnection}
              onDeleteSelected={() => {
                if (selectedConnectionId) {
                  if (topology.onRemoveConnection(selectedConnectionId)) {
                    setSelectedConnectionId(null);
                  }
                  return;
                }
                if (selectedFrameId) {
                  if (topology.onRemoveFrame(selectedFrameId)) {
                    setSelectedFrameId(null);
                    setEditingFrameId(null);
                  }
                }
              }}
              onOpenPatchReview={topology.onOpenPatchReview}
              onSavePackToDisk={topology.onSavePackToDisk}
              workspaceWatch={topology.workspaceWatch}
            />
          )}
        </div>

        {selectedFrame && editingFrameId === selectedFrame.id && onBeatChange ? (
          <ScreenplayBeatEditPanel
            frame={selectedFrame}
            onSave={(basics, content) => {
              onBeatChange(selectedFrame.id, basics, content);
              setEditingFrameId(null);
            }}
            onCancel={() => setEditingFrameId(null)}
          />
        ) : selectedFrame ? (
          <ScreenplayFrameInspector
            frame={selectedFrame}
            frameHref={isStaticReference ? sceneFrameHref(storyboard.id, selectedFrame.id) : undefined}
            onClose={() => setSelectedFrameId(null)}
            onEditBeat={onBeatChange ? () => setEditingFrameId(selectedFrame.id) : undefined}
            frameProgress={projectProgress?.frames[selectedFrame.id]}
            onProgressChange={
              onProgressChange
                ? (type, index, complete) => onProgressChange(selectedFrame.id, type, index, complete)
                : undefined
            }
          />
        ) : showSignals ? (
          <ScreenplayTableReadDrawer
            signals={tableRead}
            frames={storyboard.frames}
            onSelectFrame={id => {
              setSelectedFrameId(id);
              setShowSignals(false);
            }}
            onClose={() => setShowSignals(false)}
          />
        ) : selectedConnection && connFromFrame && connToFrame ? (
          <aside
            aria-label="Connection details"
            style={{
              width: 300,
              flexShrink: 0,
              background: '#0f1825',
              borderLeft: '1px solid rgba(255,255,255,0.08)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 12, color: SCREENPLAY_CONNECTION_COLORS[selectedConnection.type] ?? '#94a3b8' }}>
                {humanizeConnectionType(selectedConnection.type)}
              </strong>
              <button
                type="button"
                onClick={() => setSelectedConnectionId(null)}
                style={{ background: 'none', border: 'none', color: textColors.muted, fontSize: 18, cursor: 'pointer' }}
              >
                ×
              </button>
            </div>
            <div style={{ fontSize: 12, color: textColors.primary }}>
              {connFromFrame.title} → {connToFrame.title}
            </div>
            {selectedConnection.label && (
              <div style={{ fontSize: 12, color: textColors.secondary }}>{selectedConnection.label}</div>
            )}
            {topology && (
              <button
                type="button"
                onClick={() => {
                  if (topology.onRemoveConnection(selectedConnection.id)) {
                    setSelectedConnectionId(null);
                  }
                }}
                style={{
                  background: 'rgba(239,68,68,0.16)',
                  border: '1px solid rgba(239,68,68,0.4)',
                  borderRadius: 5,
                  color: '#fca5a5',
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '6px 10px',
                  cursor: 'pointer',
                }}
              >
                Delete connection
              </button>
            )}
          </aside>
        ) : null}
      </div>

      <footer
        style={{
          minHeight: 34,
          padding: '6px 16px',
          background: 'rgba(15,23,42,0.97)',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        {SCREENPLAY_LEGEND.map(entry => (
          <span key={entry.type} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: textColors.muted }}>
            <svg width="24" height="10" aria-hidden="true">
              <line
                x1="0" y1="5" x2="18" y2="5"
                stroke={entry.color}
                strokeWidth={entry.weight}
                strokeDasharray={entry.dashed ? '5 3' : undefined}
              />
              <polygon points="18,2 24,5 18,8" fill={entry.color} />
            </svg>
            {CONNECTION_TYPE_LABELS[entry.type]}
          </span>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {SCREENPLAY_BADGE_LEGEND.map(b => (
            <span
              key={b.text}
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: b.color,
                padding: '1px 5px',
                borderRadius: 3,
                border: `1px solid ${b.color}55`,
              }}
            >
              {b.text}
            </span>
          ))}
        </div>
      </footer>
    </div>
  );
}

export default function ScreenplayStoryboardCanvas(props: Props) {
  return (
    <ErrorBoundary
      fallbackTitle="Screenplay board failed to load"
      fallbackBody="The interactive canvas could not initialize. Open the static Table-Read brief instead."
      fallbackCtaHref={props.handoffHref ?? sceneHandoffHref(props.storyboard.id)}
      fallbackCtaLabel="Open Table-Read Brief →"
    >
      <ScreenplayStoryboardCanvasInner {...props} />
    </ErrorBoundary>
  );
}

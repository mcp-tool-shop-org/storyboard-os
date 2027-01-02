// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StoryboardCanvas as KonvaBoard,
  type CanvasFrame,
  type ViewportHandle,
} from '@storyboard-os/canvas';
import {
  accentText,
  BrandMark,
  ErrorBoundary,
  TopologyToolbar,
  ViewControls,
  createBoardViewStorage,
  useBoardShortcuts,
  useEditPanelSession,
  usePersistedBoardView,
  type EditPanelSessionControls,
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
import ScreenplayBeatEditPanel, { type ScreenplayBeatEditPanelHandle } from './projects/ScreenplayBeatEditPanel';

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
  boardKey?: string;
  boardRevision?: number;
  editSession?: EditPanelSessionControls;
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
  boardKey,
  boardRevision,
  editSession: externalEditSession,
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
  const resolvedBoardKey = boardKey ?? storyboard.id;
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [showSignals, setShowSignals] = useState(false);
  const [connectArmed, setConnectArmed] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [connectToId, setConnectToId] = useState<string | null>(null);

  const fallbackEditSession = useEditPanelSession();
  const editSession = externalEditSession ?? fallbackEditSession;
  const {
    editingFrameId,
    pendingAction,
    openEdit,
    setDirty,
    requestCloseOrAction,
    confirmDiscard,
    confirmSave,
    cancelPendingAction,
    finishEdit,
    handleFrameDeleted,
  } = editSession;

  const canvasRef = useRef<ViewportHandle | null>(null);
  const editPanelRef = useRef<ScreenplayBeatEditPanelHandle | null>(null);
  const selectedFrameIdRef = useRef(selectedFrameId);
  selectedFrameIdRef.current = selectedFrameId;
  const selectedConnectionIdRef = useRef(selectedConnectionId);
  selectedConnectionIdRef.current = selectedConnectionId;
  const editingFrameIdRef = useRef(editingFrameId);
  editingFrameIdRef.current = editingFrameId;
  const pendingActionRef = useRef(pendingAction);
  pendingActionRef.current = pendingAction;
  const prevBoardKeyRef = useRef(resolvedBoardKey);

  const {
    initialViewState,
    autoFit,
    scale,
    handleViewStateChange,
  } = usePersistedBoardView({
    storage: screenplayBoardViewStorage,
    boardKey: resolvedBoardKey,
  });

  const cancelConnectMode = useCallback(() => {
    setConnectArmed(false);
    setConnectFromId(null);
    setConnectToId(null);
  }, []);

  useEffect(() => {
    if (prevBoardKeyRef.current !== resolvedBoardKey) {
      prevBoardKeyRef.current = resolvedBoardKey;
      setSelectedFrameId(null);
      setSelectedConnectionId(null);
      cancelConnectMode();
    }
  }, [resolvedBoardKey, cancelConnectMode]);

  useEffect(() => {
    if (
      editingFrameId !== null &&
      !storyboard.frames.some(f => f.id === editingFrameId)
    ) {
      handleFrameDeleted(editingFrameId);
    }
  }, [storyboard.frames, editingFrameId, handleFrameDeleted]);

  const toggleSignals = useCallback(() => {
    requestCloseOrAction(() => {
      setShowSignals(v => {
        const next = !v;
        if (next) {
          setSelectedFrameId(null);
          setSelectedConnectionId(null);
        }
        return next;
      });
    }, 'Toggle table-read signals');
  }, [requestCloseOrAction]);

  const handleSelectFrame = useCallback(
    (id: string | null) => {
      if (connectArmed && id) {
        if (!connectFromId) setConnectFromId(id);
        else if (id !== connectFromId) setConnectToId(id);
        return;
      }
      if (id !== null && id === editingFrameIdRef.current) {
        return;
      }
      if (
        id === null &&
        selectedFrameIdRef.current === null &&
        editingFrameIdRef.current === null
      ) {
        return;
      }
      requestCloseOrAction(
        () => {
          setSelectedFrameId(id);
          setSelectedConnectionId(null);
          if (id) setShowSignals(false);
        },
        id ? 'Select another scene' : 'Close scene editor',
      );
    },
    [connectArmed, connectFromId, requestCloseOrAction],
  );

  const handleSelectConnection = useCallback(
    (id: string | null) => {
      if (id === null && selectedConnectionIdRef.current === null) {
        return;
      }
      requestCloseOrAction(
        () => {
          setSelectedConnectionId(id);
          if (id) {
            setSelectedFrameId(null);
            setShowSignals(false);
          }
        },
        id ? 'Select connection' : 'Clear connection selection',
      );
    },
    [requestCloseOrAction],
  );

  const handleDeleteSelected = useCallback((): boolean => {
    if (!topology) return false;
    if (selectedConnectionId) {
      if (topology.onRemoveConnection(selectedConnectionId)) {
        setSelectedConnectionId(null);
      }
      return true;
    }
    if (selectedFrameId) {
      if (topology.onRemoveFrame(selectedFrameId)) {
        setSelectedFrameId(null);
        handleFrameDeleted(selectedFrameId);
      }
      return true;
    }
    return false;
  }, [topology, selectedConnectionId, selectedFrameId, handleFrameDeleted]);

  const handleEscapeClear = useCallback(() => {
    if (pendingActionRef.current !== null) {
      cancelPendingAction();
      return;
    }
    requestCloseOrAction(() => {
      setSelectedFrameId(null);
      setSelectedConnectionId(null);
      setShowSignals(false);
    }, 'Close scene editor');
  }, [cancelPendingAction, requestCloseOrAction]);

  const shortcutControls = useBoardShortcuts({
    canvasRef,
    isEditing: editingFrameId !== null,
    onCancelConnect: cancelConnectMode,
    onClearSelection: handleEscapeClear,
    onDeleteSelected: handleDeleteSelected,
    extraShortcuts: {
      p: (e) => {
        e.preventDefault();
        toggleSignals();
      },
    },
  });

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
          borderBottom: '1px solid rgba(255,255,255,0.42)',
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
          onClick={toggleSignals}
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: '0.06em',
            padding: '4px 8px',
            borderRadius: 4,
            cursor: 'pointer',
            background: `${trColor}18`,
            border: `1px solid ${trColor}55`,
            color: accentText(trColor),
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

      <div id="board-content" tabIndex={-1} style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        <div
          style={{
            flex: 1,
            display: 'flex', flexDirection: 'column', position: 'relative',
            minWidth: 0,
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            backgroundColor: '#0b1120',
          }}
        >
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
                if (armed) {
                  requestCloseOrAction(() => {
                    setConnectArmed(true);
                  }, 'Connect scenes');
                } else {
                  cancelConnectMode();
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
                handleDeleteSelected();
              }}
              onOpenPatchReview={
                topology.onOpenPatchReview
                  ? () => {
                    requestCloseOrAction(() => {
                      topology.onOpenPatchReview?.();
                    }, 'Open patch review');
                  }
                  : undefined
              }
              onSavePackToDisk={topology.onSavePackToDisk}
              workspaceWatch={topology.workspaceWatch}
            />
          )}
          <KonvaBoard
            ref={canvasRef}
            boardKey={resolvedBoardKey}
            frames={canvasFrames}
            connections={storyboard.connections}
            config={SCREENPLAY_CANVAS_CONFIG}
            selectedFrameId={selectedFrameId}
            onSelectFrame={handleSelectFrame}
            selectedConnectionId={selectedConnectionId}
            onSelectConnection={handleSelectConnection}
            onFramePositionChange={onFramePositionChange}
            initialViewState={initialViewState}
            autoFit={autoFit}
            onViewStateChange={handleViewStateChange}
          />

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end',
            flexShrink: 0, maxHeight: '35%', overflow: 'auto', padding: 6 }}>
            <ViewControls canvasRef={canvasRef} scale={scale} {...shortcutControls} />
          </div>
        </div>

        {selectedFrame && editingFrameId === selectedFrame.id && onBeatChange ? (
          <ScreenplayBeatEditPanel
            ref={editPanelRef}
            frame={selectedFrame}
            revision={boardRevision}
            onDirtyChange={setDirty}
            pendingAction={pendingAction}
            onConfirmSave={() => {
              confirmSave(() => editPanelRef.current?.save() ?? false);
            }}
            onConfirmDiscard={confirmDiscard}
            onCancelPendingAction={cancelPendingAction}
            onSave={(basics, content) => {
              onBeatChange(selectedFrame.id, basics, content);
              finishEdit();
            }}
            onCancel={() => {
              requestCloseOrAction(() => {}, 'Close scene editor');
            }}
          />
        ) : selectedFrame ? (
          <ScreenplayFrameInspector
            frame={selectedFrame}
            frameHref={isStaticReference ? sceneFrameHref(storyboard.id, selectedFrame.id) : undefined}
            onClose={() => setSelectedFrameId(null)}
            onEditBeat={onBeatChange ? () => openEdit(selectedFrame.id) : undefined}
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
              requestCloseOrAction(() => {
                setSelectedFrameId(id);
                setSelectedConnectionId(null);
                setShowSignals(false);
              }, 'Select scene');
            }}
            onClose={() => setShowSignals(false)}
          />
        ) : selectedConnection && connFromFrame && connToFrame ? (
          <aside
            aria-label="Connection details"
            style={{
              width: 'min(300px, 100%)',
              maxWidth: '100%',
              flexShrink: 0,
              background: '#0f1825',
              borderLeft: '1px solid rgba(255,255,255,0.42)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 12, color: accentText(SCREENPLAY_CONNECTION_COLORS[selectedConnection.type] ?? '#94a3b8') }}>
                {humanizeConnectionType(selectedConnection.type)}
              </strong>
              <button
                type="button"
                onClick={() => setSelectedConnectionId(null)}
                style={{ background: 'none', border: 'none', color: textColors.secondary, fontSize: 18, cursor: 'pointer' }}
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
          borderTop: '1px solid rgba(255,255,255,0.42)',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        {SCREENPLAY_LEGEND.map(entry => (
          <span key={entry.type} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: textColors.secondary }}>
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
                color: accentText(b.color),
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

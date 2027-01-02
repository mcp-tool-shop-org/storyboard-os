// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / CinematicStoryboardCanvas.tsx ─────────────────────
//
// Cinematic app adapter. Owns:
//   - Cinematic frame type styles (colors, accent, badge labels)
//   - Cinematic connection type styles
//   - Frame badge computation via @storyboard-os/cinematic-domain signals
//   - Full page layout: header, canvas area, inspector/connection panels, footer
//   - Viewport controls (zoom, pan, fit, reset)
//   - Keyboard shortcuts
//
// Uses @storyboard-os/canvas for the Konva rendering layer.
// CinematicFrameInspector stays separate because it reads cinematic content fields.
//
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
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
    useCompactViewport,
    useEditPanelSession,
    usePersistedBoardView,
    type EditPanelSessionControls,
    type TopologyBannerMessage,
    type TopologyOption,
    type TopologyUndoControls,
    type TopologyWorkspaceWatchControls,
} from '@storyboard-os/app-shell';
import {
    getCinematicFrameBadges,
    getSequenceReadiness,
    getSequenceProductionSignals,
    cardBeatLine,
    cinematicColors,
    STATUS_LABELS,
    FRAME_TYPE_LABELS,
    CINEMATIC_FRAME_TYPES,
    CINEMATIC_CONNECTION_TYPES,
    CONNECTION_TYPE_LABELS as DOMAIN_CONNECTION_TYPE_LABELS,
    visibleCinematicBoard,
    cinematicNestChildIds,
    type CinematicBeatStatusLevel,
    type SequenceHealthLevel,
    type CinematicFrameType,
    type CinematicConnectionType,
    type CinematicFrameBasicsPatch,
    type CinematicFrameContent,
    type CinematicSequenceProgress,
    type CinematicProgressSummary,
} from '@storyboard-os/cinematic-domain';
import type { Storyboard } from '@storyboard-os/cinematic-domain';
import { statusColors, surfaces, textColors, type BoardDensity } from '@storyboard-os/core';
import {
    CINEMATIC_CANVAS_CONFIG,
    CINEMATIC_CONNECTION_COLORS,
    CINEMATIC_LEGEND,
    CINEMATIC_STATUS_HEADER_COLORS,
} from '../lib/cinematicCanvasConfig';
import CinematicFrameInspector from './CinematicFrameInspector';
import CinematicShotEditPanel, { type CinematicShotEditPanelHandle } from './projects/CinematicShotEditPanel';
import ProductionSignalPanel from './ProductionSignalPanel';

const CONNECTION_TYPE_LABELS: Record<string, string> = {
    sequence:        'Sequence',
    match_cut:       'Match Cut',
    cutaway:         'Cutaway',
    reaction:        'Reaction',
    transition:      'Transition',
    continuity:      'Continuity',
    parallel_action: DOMAIN_CONNECTION_TYPE_LABELS.parallel_action,
    fallback:        'Fallback',
};

const CONNECTION_TYPE_COLORS: Record<string, string> = CINEMATIC_CONNECTION_COLORS;

const CONNECTION_EXPLANATIONS: Record<string, string> = {
    sequence:        'This shot follows sequentially. Hard cut or standard transition.',
    match_cut:       'Visual or audio element matches between shots — creates graphic continuity.',
    cutaway:         'Interrupts the main action to show a related detail before returning.',
    reaction:        'Shows a character or environment reacting to the previous shot.',
    transition:      'Motivated transition: dissolve, wipe, or designed visual bridge.',
    continuity:      'These shots must maintain spatial/temporal continuity.',
    parallel_action: 'These shots happen simultaneously — intercut or split screen.',
    fallback:        'Alternative path — used if the primary shot is not achievable.',
};

const LEGEND = CINEMATIC_LEGEND;
const cinematicBoardViewStorage = createBoardViewStorage('cinematic-sb');

// ─── Layout constants ─────────────────────────────────────────────────────────

const HEADER_HEIGHT = 48;

// ─── Component ────────────────────────────────────────────────────────────────

export type CinematicSaveStatus =
    | 'saving'
    | 'saved'
    | { kind: 'failed'; message: string; code?: string }
    | null;

interface ReelControlProps {
    projectTitle: string;
    sequenceCount: number;
    open: boolean;
    onToggle: () => void;
}

const CINEMATIC_FRAME_TYPE_OPTIONS: ReadonlyArray<TopologyOption<CinematicFrameType>> =
    CINEMATIC_FRAME_TYPES.map(value => ({ value, label: FRAME_TYPE_LABELS[value] }));

const CINEMATIC_CONNECTION_TYPE_OPTIONS: ReadonlyArray<TopologyOption<CinematicConnectionType>> =
    CINEMATIC_CONNECTION_TYPES.map(value => ({ value, label: CONNECTION_TYPE_LABELS[value] ?? value }));

interface Props {
    storyboard: Storyboard;
    boardKey?: string;
    boardRevision?: number;
    editSession?: EditPanelSessionControls;
    handoffHref?: string;
    backHref?: string;
    backLabel?: string;
    onFramePositionChange?: (frameId: string, position: { x: number; y: number }) => void;
    onShotChange?: (
        frameId: string,
        basics: CinematicFrameBasicsPatch,
        content: Partial<CinematicFrameContent>,
    ) => void;
    onProgressChange?: (
        frameId: string,
        type: 'checklist' | 'test',
        index: number,
        complete: boolean,
    ) => void;
    sequenceProgress?: CinematicSequenceProgress;
    progressSummary?: CinematicProgressSummary;
    saveStatus?: CinematicSaveStatus;
    reelControls?: ReelControlProps;
    topology?: {
        addDisabled?: boolean;
        density?: BoardDensity;
        banner?: TopologyBannerMessage | null;
        undo?: TopologyUndoControls;
        onAddFrame: (type: CinematicFrameType, selectedFrameId?: string | null) => boolean;
        onDuplicateFrame?: (frameId: string) => boolean;
        onRemoveFrame: (frameId: string) => boolean;
        onAddConnection: (input: {
            fromFrameId: string;
            toFrameId: string;
            type: CinematicConnectionType;
            label?: string;
        }) => boolean;
        onUpdateConnection: (
            connectionId: string,
            patch: { type?: CinematicConnectionType; label?: string | null },
        ) => boolean;
        onRemoveConnection: (connectionId: string) => boolean;
        onOpenPatchReview?: () => void;
        onSavePackToDisk?: () => void;
        workspaceWatch?: TopologyWorkspaceWatchControls;
    };
}

// Exported as the default at the bottom of the file, wrapped in an error
// boundary so a thrown Konva mount error renders a graceful fallback (with a
// link to the SSG production brief) instead of blanking the page.
function CinematicStoryboardCanvasInner({
    storyboard,
    boardKey,
    boardRevision,
    editSession: externalEditSession,
    handoffHref: customHandoffHref,
    backHref,
    backLabel,
    onFramePositionChange,
    onShotChange,
    onProgressChange,
    sequenceProgress,
    progressSummary,
    saveStatus,
    reelControls,
    topology,
}: Props) {
    const handoffHref = customHandoffHref ?? `/sequences/${storyboard.id}/handoff`;
    const resolvedBoardKey = boardKey ?? storyboard.id;
    const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
    const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
    const [connectArmed, setConnectArmed] = useState(false);
    const [connectFromId, setConnectFromId] = useState<string | null>(null);
    const [connectToId, setConnectToId] = useState<string | null>(null);
    const [showSignals, setShowSignals] = useState(false);
    const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
    const [typeFilter, setTypeFilter] = useState<string[] | null>(null);
    const compactViewport = useCompactViewport();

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
    const editPanelRef = useRef<CinematicShotEditPanelHandle | null>(null);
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
        storage: cinematicBoardViewStorage,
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
            setShowSignals(prev => {
                const next = !prev;
                if (next) {
                    setSelectedFrameId(null);
                    setSelectedConnectionId(null);
                }
                return next;
            });
        }, 'Toggle production signals');
    }, [requestCloseOrAction]);

    const handleSelectFrame = useCallback((id: string | null) => {
        if (connectArmed && id) {
            if (!connectFromId) {
                setConnectFromId(id);
            } else if (id !== connectFromId) {
                setConnectToId(id);
            }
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
            id ? 'Select another shot' : 'Close shot editor',
        );
    }, [connectArmed, connectFromId, requestCloseOrAction]);

    const handleSelectConnection = useCallback((id: string | null) => {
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
    }, [requestCloseOrAction]);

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
        }, 'Close shot editor');
    }, [cancelPendingAction, requestCloseOrAction]);

    // ── Readiness + production signals ──────────────────────────────────────────
    const readiness = useMemo(
        () => getSequenceReadiness(storyboard),
        [storyboard],
    );

    const productionSignals = useMemo(
        () => getSequenceProductionSignals(storyboard),
        [storyboard],
    );

    const nestView = useMemo(
        () => visibleCinematicBoard(storyboard, { expandedIds, typeFilter }),
        [storyboard, expandedIds, typeFilter],
    );

    const toggleExpand = useCallback((id: string) => {
        setExpandedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const typeFilterOptions = useMemo(() => {
        const present = new Set(storyboard.frames.map(f => f.type));
        return CINEMATIC_FRAME_TYPES
            .filter(type => present.has(type))
            .map(type => ({ type, label: FRAME_TYPE_LABELS[type] }));
    }, [storyboard.frames]);

    const nestChildCountById = useMemo<Record<string, number>>(() => {
        const counts: Record<string, number> = {};
        for (const [parentId, children] of nestView.index.childrenByParent) {
            if (children.length > 0) counts[parentId] = children.length;
        }
        return counts;
    }, [nestView.index]);

    const collapsedNestIds = useMemo<string[]>(() => {
        const ids: string[] = [];
        for (const [parentId, children] of nestView.index.childrenByParent) {
            if (children.length > 0 && !expandedIds.has(parentId)) ids.push(parentId);
        }
        return ids;
    }, [nestView.index, expandedIds]);

    const canvasFrames = useMemo<CanvasFrame[]>(() => {
        return nestView.frames.map(frame => {
            const badges = [...getCinematicFrameBadges(frame)];
            return {
                id: frame.id,
                type: frame.type,
                title: frame.title,
                // C2: one implementable beat on the card (intent or truncated
                // summary). Camera, VFX, continuity, checklist, tests, and
                // duration stay inspector-only.
                summary: cardBeatLine(frame),
                position: frame.position,
                size: frame.size,
                badges,
            };
        });
    }, [nestView]);

    // ── Selected entities ──────────────────────────────────────────────────────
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

    // ── Keyboard shortcuts ─────────────────────────────────────────────────────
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
            e: (e) => {
                if (selectedFrameId) {
                    e.preventDefault();
                    toggleExpand(selectedFrameId);
                }
            },
        },
    });

    return (
        <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#0f172a' }}>

            {/* ── Header bar ────────────────────────────────────────────────────── */}
            <header style={{
                minHeight: HEADER_HEIGHT,
                padding: '6px 16px',
                background: surfaces.bgChrome,
                borderBottom: `1px solid ${surfaces.border}`,
                display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                flexShrink: 0, zIndex: 30,
            }}>
                <BrandMark accent={cinematicColors.vfx} homeHref="/" showHandbookLink={!compactViewport} />
                <a href={backHref ?? '/'} style={{ fontSize: 11, color: textColors.secondary, textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                    {backLabel ? `← ${backLabel}` : 'Cinematic Storyboard'}
                </a>
                <span style={{ color: '#cbd5e1' }}>|</span>
                {reelControls && (
                    <button
                        type="button"
                        onClick={() => {
                            requestCloseOrAction(() => {
                                if (compactViewport && !reelControls.open) {
                                    setSelectedFrameId(null);
                                    setSelectedConnectionId(null);
                                    setShowSignals(false);
                                }
                                reelControls.onToggle();
                            }, reelControls.open ? 'Close reel drawer' : 'Open reel drawer');
                        }}
                        aria-pressed={reelControls.open}
                        style={{
                            fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 4,
                            background: reelControls.open ? 'rgba(59,130,246,0.2)' : 'rgba(71,85,105,0.2)',
                            border: reelControls.open ? '1px solid rgba(59,130,246,0.5)' : '1px solid #1e293b',
                            color: reelControls.open ? '#93c5fd' : '#cbd5e1',
                            cursor: 'pointer', whiteSpace: 'nowrap',
                        }}
                    >
                        Reel ({reelControls.sequenceCount})
                    </button>
                )}
                <span style={{ fontSize: 14, fontWeight: 700, color: textColors.heading, whiteSpace: 'nowrap' }}>
                    {storyboard.title}
                </span>
                {storyboard.description && !compactViewport && (
                    <span style={{ fontSize: 12, color: textColors.secondary, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {storyboard.description}
                    </span>
                )}
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
                    {saveStatus && <CinematicSaveStatusChip status={saveStatus} />}
                    {progressSummary && (progressSummary.totalChecklist > 0 || progressSummary.totalTests > 0) && (
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>
                            ✓ {progressSummary.doneChecklist}/{progressSummary.totalChecklist}
                        </span>
                    )}
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                        {nestView.frames.length} of {storyboard.frames.length} shots · {nestView.connections.length} connections
                    </span>
                    {nestView.density.level !== 'ok' && (
                        <span
                            title={`Visible-card density ${nestView.density.level} (soft-cap 50 / hard-cap 100)`}
                            style={{
                                fontSize: 10, fontWeight: 700, letterSpacing: '0.04em',
                                padding: '2px 6px', borderRadius: 3,
                                background: nestView.density.level === 'over' ? 'rgba(239,68,68,0.18)' : 'rgba(234,179,8,0.18)',
                                border: nestView.density.level === 'over' ? '1px solid rgba(239,68,68,0.44)' : '1px solid rgba(234,179,8,0.44)',
                                color: nestView.density.level === 'over' ? '#fca5a5' : '#EAB308',
                            }}
                        >
                            Density {nestView.density.level}
                        </span>
                    )}
                    <ReadinessCounts summary={readiness} />
                    <HealthBadge health={productionSignals.health} reason={productionSignals.healthReason} />
                    <button
                        type="button"
                        onClick={toggleSignals}
                        title="Production Signals (P)"
                        aria-pressed={showSignals}
                        style={{
                            fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
                            padding: '4px 10px', borderRadius: 4,
                            background: showSignals ? 'rgba(234,179,8,0.15)' : 'rgba(71,85,105,0.2)',
                            border: showSignals ? '1px solid rgba(234,179,8,0.4)' : '1px solid #1e293b',
                            color: showSignals ? '#EAB308' : '#94a3b8',
                            cursor: 'pointer',
                        }}
                    >
                        Signals
                    </button>
                    <a
                        href={handoffHref}
                        style={{
                            fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
                            padding: '4px 10px', borderRadius: 4,
                            background: 'rgba(71,85,105,0.2)', border: '1px solid #1e293b',
                            color: '#94a3b8', textDecoration: 'none',
                        }}
                    >
                        Production Brief →
                    </a>
                </div>
            </header>

            {/* ── Canvas + side panel row ────────────────────────────────────────── */}
            <div id="board-content" tabIndex={-1} style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>

                {/* Canvas area */}
                <div style={{
                    flex: 1,
                    overflow: 'hidden',
                    display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative',
                    backgroundImage: 'radial-gradient(circle, #1e293b 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                    backgroundPosition: '0 0',
                    backgroundColor: '#0b1120',
                }}>
                    {topology && (
                        <TopologyToolbar
                            frameTypeOptions={CINEMATIC_FRAME_TYPE_OPTIONS}
                            connectionTypeOptions={CINEMATIC_CONNECTION_TYPE_OPTIONS}
                            defaultFrameType="shot"
                            defaultConnectionType="sequence"
                            itemNoun="shot"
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
                                    }, 'Connect shots');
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
                        connections={nestView.connections}
                        config={CINEMATIC_CANVAS_CONFIG}
                        selectedFrameId={selectedFrameId}
                        onSelectFrame={handleSelectFrame}
                        selectedConnectionId={selectedConnectionId}
                        onSelectConnection={handleSelectConnection}
                        onFramePositionChange={onFramePositionChange}
                        initialViewState={initialViewState}
                        autoFit={autoFit}
                        onViewStateChange={handleViewStateChange}
                        collapsedIds={collapsedNestIds}
                        childCountById={nestChildCountById}
                        onToggleCollapse={toggleExpand}
                    />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end',
                      flexShrink: 0, maxHeight: '35%', overflow: 'auto', padding: 6 }}>
                      <ViewControls canvasRef={canvasRef} scale={scale} {...shortcutControls} />
                    </div>
                </div>

                {/* Inline shot editor (authored project boards only) */}
                {selectedFrame && editingFrameId === selectedFrame.id && onShotChange ? (
                    <CinematicShotEditPanel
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
                            onShotChange(selectedFrame.id, basics, content);
                            finishEdit();
                        }}
                        onCancel={() => {
                            requestCloseOrAction(() => {}, 'Close shot editor');
                        }}
                    />
                ) : selectedFrame ? (
                    <CinematicFrameInspector
                        frame={selectedFrame}
                        onClose={() => setSelectedFrameId(null)}
                        onEditShot={onShotChange ? () => openEdit(selectedFrame.id) : undefined}
                        frameProgress={sequenceProgress?.frames[selectedFrame.id]}
                        onProgressChange={
                            onProgressChange
                                ? (type, index, complete) => onProgressChange(selectedFrame.id, type, index, complete)
                                : undefined
                        }
                        nestedChildren={cinematicNestChildIds(nestView.index, selectedFrame.id).map(id => {
                            const child = storyboard.frames.find(f => f.id === id);
                            return child
                                ? { id: child.id, title: child.title, type: child.type }
                                : { id, title: id, type: 'shot' };
                        })}
                        nestedKind={nestView.index.kindByParent.get(selectedFrame.id)}
                        nestedExpanded={expandedIds.has(selectedFrame.id)}
                        onToggleNested={
                            cinematicNestChildIds(nestView.index, selectedFrame.id).length > 0
                                ? () => toggleExpand(selectedFrame.id)
                                : undefined
                        }
                    />
                ) : null}

                {/* Connection detail panel */}
                {selectedConnection && connFromFrame && connToFrame && (
                    <ConnectionPanel
                        connection={selectedConnection}
                        fromTitle={connFromFrame.title}
                        toTitle={connToFrame.title}
                        onClose={() => setSelectedConnectionId(null)}
                        onDelete={
                            topology
                                ? () => {
                                    if (topology.onRemoveConnection(selectedConnection.id)) {
                                        setSelectedConnectionId(null);
                                    }
                                }
                                : undefined
                        }
                    />
                )}

                {/* Production signal panel */}
                {showSignals && !selectedFrame && !selectedConnection && (
                    <ProductionSignalPanel
                        signals={productionSignals}
                        onClose={() => setShowSignals(false)}
                        typeFilterOptions={typeFilterOptions}
                        activeTypeFilter={typeFilter}
                        onTypeFilterChange={setTypeFilter}
                    />
                )}
            </div>

            {/* ── Legend footer ─────────────────────────────────────────────────── */}
            <footer style={{
                height: 36,
                padding: '0 20px',
                background: 'rgba(15,23,42,0.97)',
                borderTop: '1px solid rgba(255,255,255,0.42)',
                display: 'flex', alignItems: 'center', gap: 20,
                flexShrink: 0,
            }}>
                {LEGEND.map(entry => (
                    <div key={entry.type} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <svg width="28" height="10">
                            <line
                                x1="0" y1="5" x2="22" y2="5"
                                stroke={entry.color}
                                strokeWidth={entry.weight}
                                strokeDasharray={entry.dashed ? '6 3' : undefined}
                            />
                            <polygon points="22,2 28,5 22,8" fill={entry.color} />
                        </svg>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>{entry.label}</span>
                    </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                    {[
                        { text: 'CAM', color: cinematicColors.camera },
                        { text: 'VFX', color: cinematicColors.vfx },
                        { text: 'SFX', color: cinematicColors.sfx },
                        { text: 'SPEC', color: statusColors.spec },
                    ].map(b => (
                        <span
                            key={b.text}
                            style={{
                                fontSize: 9, fontWeight: 700, letterSpacing: '0.05em',
                                padding: '1px 5px', borderRadius: 3,
                                border: `1px solid ${b.color}55`,
                                color: accentText(b.color), background: `${b.color}1a`,
                            }}
                        >
                            {b.text}
                        </span>
                    ))}
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                        drag to pan · scroll to pan · ctrl+scroll to zoom · F fit · 0 reset · P signals · E expand nest
                    </span>
                </div>
            </footer>
        </div>
    );
}

// ─── ReadinessCounts ──────────────────────────────────────────────────────────

const STATUS_HEADER_COLORS: Record<CinematicBeatStatusLevel, string> = CINEMATIC_STATUS_HEADER_COLORS;

function ReadinessCounts({ summary }: { summary: { ready: number; partial: number; draft: number; blocked: number } }) {
    // Annotate the source array, not the filter result — contextual typing does
    // not flow through .filter(), so annotating the filtered variable left the
    // literals widened to `{ level: string }` (ts2322).
    const allChips: Array<{ level: CinematicBeatStatusLevel; count: number }> = [
        { level: 'ready', count: summary.ready },
        { level: 'partial', count: summary.partial },
        { level: 'blocked', count: summary.blocked },
        { level: 'draft', count: summary.draft },
    ];
    const chips = allChips.filter(c => c.count > 0);

    if (chips.length === 0) return null;

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {chips.map(({ level, count }) => (
                <span
                    key={level}
                    title={`${count} ${STATUS_LABELS[level]}`}
                    style={{
                        fontSize: 10, fontWeight: 700,
                        padding: '2px 6px', borderRadius: 3,
                        background: `${STATUS_HEADER_COLORS[level]}18`,
                        border: `1px solid ${STATUS_HEADER_COLORS[level]}44`,
                        color: accentText(STATUS_HEADER_COLORS[level]),
                        letterSpacing: '0.04em',
                    }}
                >
                    {count} {STATUS_LABELS[level]}
                </span>
            ))}
        </div>
    );
}

// ─── ConnectionPanel ──────────────────────────────────────────────────────────

// ─── HealthBadge ──────────────────────────────────────────────────────────────

const HEALTH_BADGE_COLORS: Record<SequenceHealthLevel, string> = {
    green: '#22C55E',
    yellow: '#EAB308',
    red: '#EF4444',
};

const HEALTH_BADGE_LABELS: Record<SequenceHealthLevel, string> = {
    green: '● READY',
    yellow: '▲ AT RISK',
    red: '■ BLOCKED',
};

function HealthBadge({ health, reason }: { health: SequenceHealthLevel; reason: string }) {
    const color = HEALTH_BADGE_COLORS[health];
    return (
        <span
            title={reason}
            style={{
                fontSize: 10, fontWeight: 700,
                padding: '2px 7px', borderRadius: 3,
                background: `${color}18`,
                border: `1px solid ${color}44`,
                color: accentText(color),
                letterSpacing: '0.04em',
                cursor: 'default',
            }}
        >
            {HEALTH_BADGE_LABELS[health]}
        </span>
    );
}

// ─── ConnectionPanel (continued) ──────────────────────────────────────────────

interface ConnectionPanelProps {
    connection: { id: string; type: string; label?: string };
    fromTitle: string;
    toTitle: string;
    onClose: () => void;
    onDelete?: () => void;
}

function ConnectionPanel({ connection, fromTitle, toTitle, onClose, onDelete }: ConnectionPanelProps) {
    const typeLabel = CONNECTION_TYPE_LABELS[connection.type] ?? connection.type.toUpperCase();
    const accentColor = CONNECTION_TYPE_COLORS[connection.type] ?? '#475569';
    const explanation = CONNECTION_EXPLANATIONS[connection.type] ?? null;

    return (
        <aside style={{
            width: 'min(320px, 100%)',
            maxWidth: '100%',
            flexShrink: 0,
            background: '#0f1825',
            borderLeft: '1px solid rgba(255,255,255,0.42)',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
        }}>
            <div style={{
                padding: '12px 16px',
                borderBottom: '1px solid rgba(255,255,255,0.42)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexShrink: 0,
            }}>
                <span style={{
                    display: 'inline-block',
                    width: 10, height: 10,
                    borderRadius: '50%',
                    background: accentColor,
                    flexShrink: 0,
                }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: accentText(accentColor), textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    {typeLabel}
                </span>
                <button
                    onClick={onClose}
                    style={{
                        marginLeft: 'auto',
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: '#94a3b8', fontSize: 18, lineHeight: 1, padding: '0 2px',
                    }}
                    aria-label="Close connection panel"
                >
                    ×
                </button>
            </div>

            <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>

                {/* Flow visualization */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 }}>
                        Edit Flow
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                            fontSize: 12, color: '#cbd5e1', background: 'rgba(255,255,255,0.05)',
                            padding: '4px 8px', borderRadius: 4, flex: 1, minWidth: 0,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                            {fromTitle}
                        </span>
                        <svg width="20" height="10" style={{ flexShrink: 0 }}>
                            <line x1="0" y1="5" x2="14" y2="5" stroke={accentColor} strokeWidth="1.5" />
                            <polygon points="14,2.5 20,5 14,7.5" fill={accentColor} />
                        </svg>
                        <span style={{
                            fontSize: 12, color: '#cbd5e1', background: 'rgba(255,255,255,0.05)',
                            padding: '4px 8px', borderRadius: 4, flex: 1, minWidth: 0,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                            {toTitle}
                        </span>
                    </div>
                </div>

                {/* Cinematic grammar explanation */}
                {explanation && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 }}>
                            Cinematic Grammar
                        </span>
                        <p style={{
                            margin: 0, fontSize: 12, color: '#94a3b8',
                            lineHeight: 1.6, padding: '8px 10px',
                            background: `${accentColor}0d`,
                            border: `1px solid ${accentColor}22`,
                            borderRadius: 4,
                        }}>
                            {explanation}
                        </p>
                    </div>
                )}

                {/* Connection label */}
                {connection.label && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 }}>
                            Note
                        </span>
                        <p style={{
                            margin: 0, fontSize: 13, color: '#f1f5f9',
                            background: `${accentColor}1a`,
                            border: `1px solid ${accentColor}33`,
                            borderRadius: 4, padding: '8px 10px',
                            lineHeight: 1.5,
                        }}>
                            {connection.label}
                        </p>
                    </div>
                )}

                {onDelete && (
                    <button
                        type="button"
                        onClick={onDelete}
                        style={{
                            background: 'rgba(239,68,68,0.14)',
                            border: '1px solid rgba(239,68,68,0.4)',
                            borderRadius: 6,
                            color: '#FCA5A5',
                            fontSize: 12,
                            fontWeight: 700,
                            padding: '6px 10px',
                            cursor: 'pointer',
                        }}
                    >
                        Delete connection
                    </button>
                )}
            </div>
        </aside>
    );
}

// ─── Public entry point — wraps the canvas in an ErrorBoundary ───────────────
//
// Konva mount failures or render exceptions inside the canvas tree get caught
// here, rendering a fallback that points at the SSG'd production brief. The
// brief is plain HTML and works without React/Konva, so the user always has
// a path to their data even when the interactive board can't render.
function CinematicSaveStatusChip({ status }: { status: CinematicSaveStatus }) {
    if (!status) return null;
    if (status === 'saving') {
        return (
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, color: '#93c5fd', background: 'rgba(59,130,246,0.14)', border: '1px solid rgba(59,130,246,0.35)' }}>
                Saving…
            </span>
        );
    }
    if (status === 'saved') {
        return (
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, color: '#86efac', background: 'rgba(34,197,94,0.14)', border: '1px solid rgba(34,197,94,0.35)' }}>
                Saved
            </span>
        );
    }
    return (
        <span
            role="alert"
            title={status.message}
            style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, color: '#fca5a5', background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.4)' }}
        >
            Save failed
        </span>
    );
}

export default function CinematicStoryboardCanvas(props: Props) {
    const handoffHref = props.handoffHref ?? `/sequences/${props.storyboard.id}/handoff`;
    return (
        <ErrorBoundary handoffHref={handoffHref}>
            <CinematicStoryboardCanvasInner {...props} />
        </ErrorBoundary>
    );
}

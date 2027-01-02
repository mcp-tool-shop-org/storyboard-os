// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / CinematicProjectBoard.tsx ────────────────────────
//
// Multi-sequence authoring board & custom reel manager (/projects/board?id=&seq=).
// Sequences stay the authored unit; the Reel drawer lets authors add sequences
// from Gold templates, reorder `reelSequenceIds`, remove extra sequences, and
// switch between sequences without flattening them into one mega-board.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CINEMATIC_TEMPLATES,
  addCinematicConnection,
  addCinematicShot,
  addSequenceToProject,
  deleteCinematicSequence,
  duplicateCinematicSequence,
  duplicateCinematicShot,
  getCinematicSequenceProgressSummary,
  getOrderedReelSequences,
  getProjectSequence,
  removeCinematicConnection,
  removeCinematicShot,
  renameCinematicSequence,
  reorderReelSequences,
  setCinematicChecklistComplete,
  setCinematicTestCriterionComplete,
  updateCinematicConnection,
  updateCinematicFramePosition,
  updateCinematicShot,
  type CinematicConnectionType,
  type CinematicFrameBasicsPatch,
  type CinematicFrameContent,
  type CinematicFrameType,
  type CinematicStoryboardProject,
  type CinematicTemplateId,
  type CinematicTopologyResult,
} from '@storyboard-os/cinematic-domain';
import { canonicalBoardDigest, measureBoardDensity } from '@storyboard-os/core';
import { findSpawnPosition } from '@storyboard-os/canvas';
import { projectPackFilename } from '@storyboard-os/storage';
import {
  CorruptStoreRecovery,
  ErrorBoundary,
  PatchReviewDrawer,
  saveLocalJsonFile,
  useEditPanelSession,
  useProjectHistory,
  useWorkspaceFolderWatch,
  type FileSystemFileHandleLike,
  type TopologyBannerMessage,
} from '@storyboard-os/app-shell';
import {
  downloadRawCinematicStoreBlobAsync,
  hydrateCinematicStore,
  getCinematicProject,
  saveCinematicProjectAsync,
  getLastCinematicReadWarning,
  onCinematicExternalChange,
  serializeCinematicProjectPack,
} from '../../lib/projectStorage';
import CinematicStoryboardCanvas, { type CinematicSaveStatus } from '../CinematicStoryboardCanvas';

interface CinematicHistoryScope {
  readonly activeSequenceId: string;
}

const INITIAL_HISTORY_SCOPE: CinematicHistoryScope = { activeSequenceId: '' };

function syncSequenceUrl(projectId: string, seqId: string) {
  if (typeof window !== 'undefined') {
    const url = `/projects/board?id=${encodeURIComponent(projectId)}&seq=${encodeURIComponent(seqId)}`;
    window.history.replaceState(null, '', url);
  }
}

function CinematicProjectBoardInner() {
  const [activeSeqId, setActiveSeqId] = useState<string>('');
  const activeSeqIdRef = useRef<string>('');
  activeSeqIdRef.current = activeSeqId;
  const [showReelDrawer, setShowReelDrawer] = useState(false);
  const [addTemplate, setAddTemplate] = useState<CinematicTemplateId>('cutscene_sequence');
  const [addTitle, setAddTitle] = useState('');
  const [renamingSeqId, setRenamingSeqId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [reelBanner, setReelBanner] = useState<string | null>(null);
  const [topoBanner, setTopoBanner] = useState<TopologyBannerMessage | null>(null);
  const [showPatchDrawer, setShowPatchDrawer] = useState(false);
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [saveStatus, setSaveStatus] = useState<CinematicSaveStatus>(null);

  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef(0);
  const editSession = useEditPanelSession();
  const { requestCloseOrAction, handleFrameDeleted } = editSession;

  const persistAsync = useCallback((updated: CinematicStoryboardProject) => {
    setSaveStatus('saving');
    const seq = ++saveSeqRef.current;
    void saveCinematicProjectAsync(updated).then((res) => {
      if (seq !== saveSeqRef.current) return;
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (res.ok) {
        setSaveStatus('saved');
        savedTimerRef.current = setTimeout(() => setSaveStatus(null), 2000);
      } else {
        setSaveStatus({ kind: 'failed', message: res.message, code: res.code });
      }
    });
  }, []);

  const history = useProjectHistory<CinematicStoryboardProject | null, CinematicHistoryScope>(null, {
    initialScope: INITIAL_HISTORY_SCOPE,
    onChange: (updated, scope) => {
      if (!updated) return;
      persistAsync(updated);
      const resolved = getProjectSequence(updated, scope.activeSequenceId);
      if (resolved) {
        setActiveSeqId(resolved.id);
        syncSequenceUrl(updated.id, resolved.id);
      }
    },
  });
  const { project, projectRef, commit, reset, undo, redo, canUndo, canRedo, undoDepth, redoDepth } = history;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const seqParam = params.get('seq');
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    void hydrateCinematicStore().then(() => {
      if (cancelled) return;
      const found = getCinematicProject(id);
      if (!found) {
        if (getLastCinematicReadWarning()?.code === 'STORE_UNREADABLE') {
          setStoreUnreadable(true);
        } else {
          setNotFound(true);
        }
        setLoading(false);
        return;
      }
      const seq = getProjectSequence(found, seqParam);
      const initialSeqId = seq?.id ?? '';
      reset(found, { activeSequenceId: initialSeqId });
      setActiveSeqId(initialSeqId);
      setLoading(false);
    });
    const unsubscribe = onCinematicExternalChange((event) => {
      if (cancelled || !event.ids.includes(id)) return;
      const updated = getCinematicProject(id);
      if (!updated) {
        if (getLastCinematicReadWarning()?.code === 'STORE_UNREADABLE') {
          setStoreUnreadable(true);
          setNotFound(false);
        } else {
          setNotFound(true);
          setStoreUnreadable(false);
        }
        reset(null, INITIAL_HISTORY_SCOPE);
        setActiveSeqId('');
        return;
      }
      const seq = getProjectSequence(updated, activeSeqIdRef.current || seqParam);
      const nextSeqId = seq?.id ?? '';
      setStoreUnreadable(false);
      setNotFound(false);
      reset(updated, { activeSequenceId: nextSeqId });
      setActiveSeqId(nextSeqId);
      if (nextSeqId) {
        syncSequenceUrl(updated.id, nextSeqId);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [reset]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const activeSequence = useMemo(
    () => (project ? getProjectSequence(project, activeSeqId) : undefined),
    [project, activeSeqId],
  );

  const orderedSequences = useMemo(
    () => (project ? getOrderedReelSequences(project) : []),
    [project],
  );

  const switchSequence = useCallback((seqId: string) => {
    if (seqId === activeSeqId) return;
    requestCloseOrAction(() => {
      setActiveSeqId(seqId);
      setTopoBanner(null);
      const current = projectRef.current;
      if (current) syncSequenceUrl(current.id, seqId);
    }, 'Switch sequence');
  }, [activeSeqId, projectRef, requestCloseOrAction]);

  const handlePositionChange = useCallback(
    (frameId: string, position: { x: number; y: number }) => {
      const current = projectRef.current;
      if (!current || !activeSequence) return;
      commit(
        updateCinematicFramePosition(current, activeSequence.id, frameId, position),
        { coalesceKey: `pos:${activeSequence.id}:${frameId}` },
        { activeSequenceId: activeSequence.id },
      );
    },
    [activeSequence, commit, projectRef],
  );

  const handleShotChange = useCallback(
    (frameId: string, basics: CinematicFrameBasicsPatch, content: Partial<CinematicFrameContent>) => {
      const current = projectRef.current;
      if (!current || !activeSequence) return;
      commit(
        updateCinematicShot(current, activeSequence.id, frameId, { basics, content }),
        undefined,
        { activeSequenceId: activeSequence.id },
      );
    },
    [activeSequence, commit, projectRef],
  );

  const handleProgressChange = useCallback(
    (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => {
      const current = projectRef.current;
      if (!current || !activeSequence) return;
      const updated =
        type === 'checklist'
          ? setCinematicChecklistComplete(current, activeSequence.id, frameId, index, complete)
          : setCinematicTestCriterionComplete(current, activeSequence.id, frameId, index, complete);
      commit(updated, undefined, { activeSequenceId: activeSequence.id });
    },
    [activeSequence, commit, projectRef],
  );

  const applyShotTopology = useCallback((result: CinematicTopologyResult): boolean => {
    if (!result.ok) {
      setTopoBanner({ text: result.message, tone: 'error' });
      return false;
    }
    setTopoBanner(result.warning ? { text: result.warning, tone: 'warn' } : null);
    commit(result.project, undefined, { activeSequenceId: result.sequenceId });
    return true;
  }, [commit]);

  const handleAddShot = useCallback((type: CinematicFrameType, selectedFrameId?: string | null): boolean => {
    const current = projectRef.current;
    if (!current || !activeSequence) return false;
    const position = findSpawnPosition(activeSequence.frames, selectedFrameId);
    return applyShotTopology(addCinematicShot(current, activeSequence.id, { type, position }));
  }, [activeSequence, applyShotTopology, projectRef]);

  const handleDuplicateShot = useCallback((frameId: string): boolean => {
    const current = projectRef.current;
    if (!current || !activeSequence) return false;
    return applyShotTopology(duplicateCinematicShot(current, activeSequence.id, frameId));
  }, [activeSequence, applyShotTopology, projectRef]);

  const handleRemoveShot = useCallback((frameId: string): boolean => {
    const current = projectRef.current;
    if (!current || !activeSequence) return false;
    const removed = applyShotTopology(removeCinematicShot(current, activeSequence.id, frameId));
    if (removed) {
      handleFrameDeleted(frameId);
    }
    return removed;
  }, [activeSequence, applyShotTopology, handleFrameDeleted, projectRef]);

  const handleAddConnection = useCallback((input: {
    fromFrameId: string;
    toFrameId: string;
    type: CinematicConnectionType;
    label?: string;
  }): boolean => {
    const current = projectRef.current;
    if (!current || !activeSequence) return false;
    return applyShotTopology(addCinematicConnection(current, activeSequence.id, input));
  }, [activeSequence, applyShotTopology, projectRef]);

  const handleUpdateConnection = useCallback((
    connectionId: string,
    patch: { type?: CinematicConnectionType; label?: string | null },
  ): boolean => {
    const current = projectRef.current;
    if (!current || !activeSequence) return false;
    return applyShotTopology(updateCinematicConnection(current, activeSequence.id, connectionId, patch));
  }, [activeSequence, applyShotTopology, projectRef]);

  const handleRemoveConnection = useCallback((connectionId: string): boolean => {
    const current = projectRef.current;
    if (!current || !activeSequence) return false;
    return applyShotTopology(removeCinematicConnection(current, activeSequence.id, connectionId));
  }, [activeSequence, applyShotTopology, projectRef]);

  const handleSavePackToDisk = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const json = serializeCinematicProjectPack(current);
    void saveLocalJsonFile(projectPackFilename(current.title, `cinematic-${current.id}`), json, {
      existingHandle: fileHandleRef.current,
    }).then(res => {
      if (res.handle) fileHandleRef.current = res.handle;
      if (res.ok) {
        setTopoBanner({
          text: res.mode === 'fsa-handle' ? 'Saved reel pack to linked local file.' : 'Exported .storyboard.json reel pack.',
          tone: 'info',
        });
      }
    });
  }, [projectRef]);

  // ── Undoable Reel sequence CRUD ────────────────────────────────────────────

  const handleAddSequence = useCallback(() => {
    requestCloseOrAction(() => {
      const current = projectRef.current;
      if (!current) return;
      const { project: updated, sequence } = addSequenceToProject(current, {
        templateId: addTemplate,
        title: addTitle.trim() || undefined,
      });
      setAddTitle('');
      setReelBanner(null);
      commit(updated, undefined, { activeSequenceId: sequence.id });
    }, 'Add sequence');
  }, [addTemplate, addTitle, commit, projectRef, requestCloseOrAction]);

  const handleRenameSequenceSubmit = useCallback((seqId: string) => {
    const current = projectRef.current;
    if (!current) return;
    const res = renameCinematicSequence(current, seqId, renameDraft);
    if (!res.ok) {
      setReelBanner(res.message);
      return;
    }
    setRenamingSeqId(null);
    setRenameDraft('');
    setReelBanner(null);
    commit(res.project, undefined, { activeSequenceId: activeSeqId || seqId });
  }, [activeSeqId, commit, projectRef, renameDraft]);

  const handleDuplicateSequence = useCallback((seqId: string) => {
    requestCloseOrAction(() => {
      const current = projectRef.current;
      if (!current) return;
      const res = duplicateCinematicSequence(current, seqId);
      if (!res.ok) {
        setReelBanner(res.message);
        return;
      }
      setReelBanner(null);
      commit(res.project, undefined, { activeSequenceId: res.sequenceId });
    }, 'Duplicate sequence');
  }, [commit, projectRef, requestCloseOrAction]);

  const handleMoveReel = useCallback(
    (index: number, delta: -1 | 1) => {
      const current = projectRef.current;
      if (!current) return;
      const ids = getOrderedReelSequences(current).map((s) => s.id);
      const target = index + delta;
      if (target < 0 || target >= ids.length) return;
      const next = [...ids];
      [next[index], next[target]] = [next[target], next[index]];
      setReelBanner(null);
      commit(reorderReelSequences(current, next), undefined, { activeSequenceId: activeSeqId });
    },
    [activeSeqId, commit, projectRef],
  );

  const handleRemoveSequence = useCallback(
    (seqId: string) => {
      const runRemove = () => {
        const current = projectRef.current;
        if (!current) return;
        const res = deleteCinematicSequence(current, seqId);
        if (!res.ok) {
          setReelBanner(res.message);
          return;
        }
        setReelBanner(null);
        const nextActive = seqId === activeSeqId ? res.sequenceId : activeSeqId;
        commit(res.project, undefined, { activeSequenceId: nextActive });
      };
      if (seqId === activeSeqId) {
        requestCloseOrAction(runRemove, 'Remove active sequence');
      } else {
        runRemove();
      }
    },
    [activeSeqId, commit, projectRef, requestCloseOrAction],
  );

  const progressSummary = useMemo(
    () => (project && activeSequence ? getCinematicSequenceProgressSummary(project, activeSequence.id) : undefined),
    [project, activeSequence],
  );

  const density = useMemo(
    () => (activeSequence ? measureBoardDensity(activeSequence) : undefined),
    [activeSequence],
  );

  const activeDigest = useMemo(
    () => (activeSequence ? canonicalBoardDigest(activeSequence) : null),
    [activeSequence],
  );

  const folderWatch = useWorkspaceFolderWatch({
    domain: 'cinematic',
    projectId: project?.id ?? null,
    activeBoardDigest: activeDigest,
    packFilename: project ? projectPackFilename(project.title, `cinematic-${project.id}`) : null,
    serializePack: () => (projectRef.current ? serializeCinematicProjectPack(projectRef.current) : null),
  });

  const topology = useMemo(() => {
    if (!density) return undefined;
    return {
      addDisabled: density.level === 'over',
      density,
      banner: topoBanner,
      undo: {
        canUndo,
        canRedo,
        undoDepth,
        redoDepth,
        onUndo: () => { undo(); },
        onRedo: () => { redo(); },
      },
      onAddFrame: handleAddShot,
      onDuplicateFrame: handleDuplicateShot,
      onRemoveFrame: handleRemoveShot,
      onAddConnection: handleAddConnection,
      onUpdateConnection: handleUpdateConnection,
      onRemoveConnection: handleRemoveConnection,
      onOpenPatchReview: () => {
        requestCloseOrAction(() => setShowPatchDrawer(true), 'Open patch review');
      },
      onSavePackToDisk: handleSavePackToDisk,
      workspaceWatch: {
        supported: folderWatch.supported,
        state: folderWatch.snapshot.state,
        folderName: folderWatch.snapshot.folderName,
        pendingCount: folderWatch.snapshot.pendingProposals.length,
        staleDigestCount: folderWatch.snapshot.staleDigestCount,
        onLinkFolder: () => { void folderWatch.linkFolder(); },
        onUnlinkFolder: folderWatch.unlinkFolder,
        onReauthorizeFolder: () => { void folderWatch.reauthorizeFolder(); },
      },
    };
  }, [
    density,
    topoBanner,
    canUndo,
    canRedo,
    undoDepth,
    redoDepth,
    undo,
    redo,
    handleAddShot,
    handleDuplicateShot,
    handleRemoveShot,
    handleAddConnection,
    handleUpdateConnection,
    handleRemoveConnection,
    handleSavePackToDisk,
    folderWatch,
    requestCloseOrAction,
  ]);

  if (loading) return <StateScreen text="Loading sequence…" />;
  if (storeUnreadable) {
    return (
      <CorruptStoreRecovery
        onDownloadRawBlob={downloadRawCinematicStoreBlobAsync}
        title="Saved cinematic store could not be read"
        backHref="/projects"
        backLabel="← Back to Projects"
      />
    );
  }
  if (notFound || !project || !activeSequence) {
    return <StateScreen text="Cinematic project not found." href="/projects" linkLabel="← Back to Projects" />;
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <CinematicStoryboardCanvas
        storyboard={activeSequence}
        boardKey={`${project.id}:${activeSequence.id}`}
        boardRevision={history.revision}
        editSession={editSession}
        handoffHref={`/projects/handoff?id=${project.id}&seq=${activeSequence.id}`}
        backHref="/projects"
        backLabel="Projects"
        onFramePositionChange={handlePositionChange}
        onShotChange={handleShotChange}
        onProgressChange={handleProgressChange}
        sequenceProgress={project.progress.sequences[activeSequence.id]}
        progressSummary={progressSummary}
        saveStatus={saveStatus}
        topology={topology}
        reelControls={{
          projectTitle: project.title,
          sequenceCount: orderedSequences.length,
          open: showReelDrawer,
          onToggle: () => setShowReelDrawer((v) => !v),
        }}
      />

      {showPatchDrawer && (
        <PatchReviewDrawer
          domain="cinematic"
          currentBoard={activeSequence}
          expectedStoryboardId={activeSequence.id}
          pendingProposals={folderWatch.snapshot.pendingProposals}
          activeProposalIndex={folderWatch.activeProposalIndex}
          onSelectProposalIndex={folderWatch.setActiveProposalIndex}
          onDismissProposal={folderWatch.markConsumed}
          onAcceptVariant={(nextBoard, variantId, proposalId) => {
            const current = projectRef.current;
            if (!current) return;
            if (proposalId) folderWatch.markConsumed(proposalId);
            const updated: CinematicStoryboardProject = {
              ...current,
              updatedAt: new Date().toISOString(),
              storyboards: current.storyboards.map(s => (s.id === activeSequence.id ? nextBoard : s)),
            };
            commit(updated, undefined, { activeSequenceId: activeSequence.id });
            setTopoBanner({ text: `Committed contrastive variant "${variantId}" (Ctrl+Z to undo).`, tone: 'info' });
          }}
          onClose={() => setShowPatchDrawer(false)}
        />
      )}

      {showReelDrawer && (
        <ReelDrawerDialog
          isRenaming={renamingSeqId !== null}
          onCancelRename={() => {
            setRenamingSeqId(null);
            setRenameDraft('');
          }}
          onRequestClose={() => {
            requestCloseOrAction(() => setShowReelDrawer(false), 'Close reel drawer');
          }}
        >
          <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.42)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#60a5fa' }}>
                Custom Reel Playlist
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9' }}>{project.title}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                requestCloseOrAction(() => setShowReelDrawer(false), 'Close reel drawer');
              }}
              aria-label="Close reel drawer"
              style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}
            >
              ×
            </button>
          </div>

          {reelBanner && (
            <div
              role="alert"
              style={{
                margin: '10px 16px 0',
                padding: '6px 10px',
                borderRadius: 5,
                fontSize: 11,
                fontWeight: 600,
                background: 'rgba(239,68,68,0.16)',
                border: '1px solid rgba(239,68,68,0.4)',
                color: '#fecaca',
              }}
            >
              {reelBanner}
            </div>
          )}

          <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {orderedSequences.map((seq, idx) => {
              const isActive = seq.id === activeSequence.id;
              const isRenaming = renamingSeqId === seq.id;
              return (
                <div
                  key={seq.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 6,
                    background: isActive ? 'rgba(59,130,246,0.14)' : 'rgba(255,255,255,0.03)',
                    border: isActive ? '1px solid rgba(59,130,246,0.45)' : '1px solid rgba(255,255,255,0.07)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  {isRenaming ? (
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input
                        aria-label={`Rename ${seq.title}`}
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameSequenceSubmit(seq.id);
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            setRenamingSeqId(null);
                            setRenameDraft('');
                          }
                        }}
                        style={{ ...DRAWER_INPUT, flex: 1, minWidth: 0 }}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameSequenceSubmit(seq.id)}
                        style={{ ...MINI_BTN, color: '#93c5fd', borderColor: 'rgba(59,130,246,0.45)' }}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => { setRenamingSeqId(null); setRenameDraft(''); }}
                        style={MINI_BTN}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchSequence(seq.id)}
                      style={{
                        background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer',
                        color: '#f1f5f9', fontSize: 12, fontWeight: 700,
                      }}
                    >
                      {idx + 1}. {seq.title}
                    </button>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: '#94a3b8' }}>
                    <span>{seq.frames.length} shots</span>
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSeqId(seq.id);
                          setRenameDraft(seq.title);
                        }}
                        aria-label={`Rename ${seq.title}`}
                        title="Rename sequence"
                        style={MINI_BTN}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSequence(seq.id)}
                        aria-label={`Duplicate ${seq.title}`}
                        title="Duplicate sequence"
                        style={MINI_BTN}
                      >
                        ⧉
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveReel(idx, -1)}
                        aria-label={`Move ${seq.title} earlier in reel`}
                        style={MINI_BTN}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedSequences.length - 1}
                        onClick={() => handleMoveReel(idx, 1)}
                        aria-label={`Move ${seq.title} later in reel`}
                        style={MINI_BTN}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        disabled={orderedSequences.length <= 1}
                        onClick={() => handleRemoveSequence(seq.id)}
                        aria-label={`Remove ${seq.title} from reel`}
                        title={orderedSequences.length <= 1 ? 'At least one sequence must remain' : 'Delete sequence'}
                        style={{
                          ...MINI_BTN,
                          color: '#f87171',
                          borderColor: 'rgba(248,113,113,0.35)',
                          opacity: orderedSequences.length <= 1 ? 0.35 : 1,
                          cursor: orderedSequences.length <= 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: 'auto', padding: '14px 16px', borderTop: '1px solid rgba(255,255,255,0.42)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>
              Add Sequence to Reel
            </span>
            <input
              aria-label="New sequence title"
              value={addTitle}
              onChange={(e) => setAddTitle(e.target.value)}
              placeholder="Optional sequence title"
              style={DRAWER_INPUT}
            />
            <select
              aria-label="New sequence template"
              value={addTemplate}
              onChange={(e) => setAddTemplate(e.target.value as CinematicTemplateId)}
              style={DRAWER_INPUT}
            >
              {CINEMATIC_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <button type="button" onClick={handleAddSequence} style={ADD_BTN}>
              + Add Sequence
            </button>
          </div>
        </ReelDrawerDialog>
      )}
    </div>
  );
}

const REEL_FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getReelFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(REEL_FOCUSABLE_SELECTOR)).filter((el) => {
    let cur: HTMLElement | null = el;
    while (cur && cur !== container) {
      if (cur.hidden || cur.getAttribute('aria-hidden') === 'true') return false;
      if (cur.style.display === 'none' || cur.style.visibility === 'hidden') return false;
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const computed = window.getComputedStyle(cur);
        if (computed.display === 'none' || computed.visibility === 'hidden') return false;
      }
      cur = cur.parentElement;
    }
    return true;
  });
}

function ReelDrawerDialog({
  isRenaming,
  onCancelRename,
  onRequestClose,
  children,
}: {
  isRenaming: boolean;
  onCancelRename: () => void;
  onRequestClose: () => void;
  children: React.ReactNode;
}) {
  const drawerRef = useRef<HTMLElement | null>(null);
  const isRenamingRef = useRef(isRenaming);
  isRenamingRef.current = isRenaming;
  const onCancelRenameRef = useRef(onCancelRename);
  onCancelRenameRef.current = onCancelRename;
  const onRequestCloseRef = useRef(onRequestClose);
  onRequestCloseRef.current = onRequestClose;

  useEffect(() => {
    const previousActive = typeof document !== 'undefined' ? document.activeElement : null;
    const drawer = drawerRef.current;
    if (drawer) {
      const focusables = getReelFocusableElements(drawer);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        drawer.focus();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isRenamingRef.current) {
          onCancelRenameRef.current();
        } else {
          onRequestCloseRef.current();
        }
        return;
      }
      if (e.key === 'Tab') {
        const container = drawerRef.current;
        if (!container) return;
        const focusables = getReelFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active =
          typeof document !== 'undefined'
            ? (document.activeElement as HTMLElement | null)
            : null;
        if (e.shiftKey) {
          if (!active || active === first || active === container || !container.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', handleKeyDown, true);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', handleKeyDown, true);
      }
      if (
        previousActive &&
        'isConnected' in previousActive &&
        previousActive.isConnected &&
        typeof (previousActive as HTMLElement).focus === 'function'
      ) {
        (previousActive as HTMLElement).focus();
      }
    };
  }, []);

  return (
    <aside
      ref={drawerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Custom Reel & Sequences"
      tabIndex={-1}
      style={{
        position: 'fixed',
        top: 48,
        left: 0,
        bottom: 36,
        width: 'min(320px, 100%)',
        maxWidth: '100%',
        background: '#0c1220',
        borderRight: '1px solid rgba(255,255,255,0.42)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 40,
        overflowY: 'auto',
      }}
    >
      {children}
    </aside>
  );
}

const MINI_BTN: React.CSSProperties = {
  background: 'transparent',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 3,
  color: '#cbd5e1',
  fontSize: 10,
  padding: '2px 6px',
  cursor: 'pointer',
};

const DRAWER_INPUT: React.CSSProperties = {
  background: '#0f1825',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 4,
  color: '#f1f5f9',
  fontSize: 12,
  padding: '6px 8px',
  fontFamily: 'inherit',
};

const ADD_BTN: React.CSSProperties = {
  background: '#1e293b',
  border: '1px solid rgba(59,130,246,0.4)',
  borderRadius: 5,
  color: '#93c5fd',
  fontSize: 12,
  fontWeight: 700,
  padding: '7px 12px',
  cursor: 'pointer',
};

function StateScreen({ text, href, linkLabel }: { text: string; href?: string; linkLabel?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: 14, background: '#0f172a', color: '#94a3b8', fontSize: 14 }}>
      <span>{text}</span>
      {href && linkLabel && (
        <a href={href} style={{ color: '#60a5fa', textDecoration: 'none', fontWeight: 700 }}>
          {linkLabel}
        </a>
      )}
    </div>
  );
}

export default function CinematicProjectBoard() {
  return (
    <ErrorBoundary>
      <CinematicProjectBoardInner />
    </ErrorBoundary>
  );
}

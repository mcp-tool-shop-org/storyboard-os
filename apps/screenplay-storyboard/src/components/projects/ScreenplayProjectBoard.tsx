// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addScreenplayConnection,
  addScreenplayFrame,
  duplicateScreenplayFrame,
  getScreenplayProjectProgress,
  removeScreenplayConnection,
  removeScreenplayFrame,
  setScreenplayChecklistComplete,
  setScreenplayTestCriterionComplete,
  updateScreenplayBeat,
  updateScreenplayConnection,
  updateScreenplayFramePosition,
  type ScreenplayConnectionType,
  type ScreenplayFrameBasicsPatch,
  type ScreenplayFrameContent,
  type ScreenplayFrameType,
  type ScreenplayStoryboardProject,
  type ScreenplayTopologyResult,
} from '@storyboard-os/screenplay-domain';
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
  downloadRawScreenplayStoreBlobAsync,
  getLastScreenplayReadWarning,
  getScreenplayProject,
  hydrateScreenplayStore,
  onScreenplayExternalChange,
  saveScreenplayProjectAsync,
  serializeScreenplayProjectPack,
} from '../../lib/projectStorage';
import ScreenplayStoryboardCanvas, { type ScreenplaySaveStatus } from '../ScreenplayStoryboardCanvas';

function ScreenplayProjectBoardInner() {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [saveStatus, setSaveStatus] = useState<ScreenplaySaveStatus>(null);
  const [topoBanner, setTopoBanner] = useState<TopologyBannerMessage | null>(null);
  const [showPatchDrawer, setShowPatchDrawer] = useState(false);
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);

  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef(0);
  const editSession = useEditPanelSession();
  const { requestCloseOrAction, handleFrameDeleted } = editSession;

  const persistAsync = useCallback((updated: ScreenplayStoryboardProject) => {
    setSaveStatus('saving');
    const seq = ++saveSeqRef.current;
    void saveScreenplayProjectAsync(updated).then(res => {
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

  const history = useProjectHistory<ScreenplayStoryboardProject | null>(null, {
    onChange: updated => {
      if (updated) persistAsync(updated);
    },
  });
  const { project, projectRef, commit, reset, undo, redo, canUndo, canRedo, undoDepth, redoDepth } = history;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    void hydrateScreenplayStore().then(() => {
      if (cancelled) return;
      const found = getScreenplayProject(id);
      if (!found) {
        if (getLastScreenplayReadWarning()?.code === 'STORE_UNREADABLE') {
          setStoreUnreadable(true);
        } else {
          setNotFound(true);
        }
        setLoading(false);
        return;
      }
      reset(found);
      setLoading(false);
    });
    const unsubscribe = onScreenplayExternalChange((event) => {
      if (cancelled || !event.ids.includes(id)) return;
      const updated = getScreenplayProject(id);
      if (!updated) {
        if (getLastScreenplayReadWarning()?.code === 'STORE_UNREADABLE') {
          setStoreUnreadable(true);
          setNotFound(false);
        } else {
          setNotFound(true);
          setStoreUnreadable(false);
        }
        reset(null);
        return;
      }
      setStoreUnreadable(false);
      setNotFound(false);
      reset(updated);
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

  const handlePositionChange = useCallback(
    (frameId: string, position: { x: number; y: number }) => {
      const cur = projectRef.current;
      if (!cur) return;
      commit(updateScreenplayFramePosition(cur, frameId, position), { coalesceKey: `pos:${frameId}` });
    },
    [commit, projectRef],
  );

  const handleBeatChange = useCallback(
    (frameId: string, basics: ScreenplayFrameBasicsPatch, content: Partial<ScreenplayFrameContent>) => {
      const cur = projectRef.current;
      if (!cur) return;
      commit(updateScreenplayBeat(cur, frameId, { basics, content }));
    },
    [commit, projectRef],
  );

  const handleProgressChange = useCallback(
    (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => {
      const cur = projectRef.current;
      if (!cur) return;
      const updated =
        type === 'checklist'
          ? setScreenplayChecklistComplete(cur, frameId, index, complete)
          : setScreenplayTestCriterionComplete(cur, frameId, index, complete);
      commit(updated);
    },
    [commit, projectRef],
  );

  const applyTopology = useCallback((result: ScreenplayTopologyResult): boolean => {
    if (!result.ok) {
      setTopoBanner({ text: result.message, tone: 'error' });
      return false;
    }
    setTopoBanner(result.warning ? { text: result.warning, tone: 'warn' } : null);
    commit(result.project);
    return true;
  }, [commit]);

  const handleAddFrame = useCallback((type: ScreenplayFrameType, selectedFrameId?: string | null): boolean => {
    const cur = projectRef.current;
    if (!cur) return false;
    const position = findSpawnPosition(cur.storyboard.frames, selectedFrameId);
    return applyTopology(addScreenplayFrame(cur, { type, position }));
  }, [applyTopology, projectRef]);

  const handleDuplicateFrame = useCallback((frameId: string): boolean => {
    const cur = projectRef.current;
    if (!cur) return false;
    return applyTopology(duplicateScreenplayFrame(cur, frameId));
  }, [applyTopology, projectRef]);

  const handleRemoveFrame = useCallback((frameId: string): boolean => {
    const cur = projectRef.current;
    if (!cur) return false;
    const removed = applyTopology(removeScreenplayFrame(cur, frameId));
    if (removed) {
      handleFrameDeleted(frameId);
    }
    return removed;
  }, [applyTopology, handleFrameDeleted, projectRef]);

  const handleAddConnection = useCallback((input: {
    fromFrameId: string;
    toFrameId: string;
    type: ScreenplayConnectionType;
    label?: string;
  }): boolean => {
    const cur = projectRef.current;
    if (!cur) return false;
    return applyTopology(addScreenplayConnection(cur, input));
  }, [applyTopology, projectRef]);

  const handleUpdateConnection = useCallback((
    connectionId: string,
    patch: { type?: ScreenplayConnectionType; label?: string | null },
  ): boolean => {
    const cur = projectRef.current;
    if (!cur) return false;
    return applyTopology(updateScreenplayConnection(cur, connectionId, patch));
  }, [applyTopology, projectRef]);

  const handleRemoveConnection = useCallback((connectionId: string): boolean => {
    const cur = projectRef.current;
    if (!cur) return false;
    return applyTopology(removeScreenplayConnection(cur, connectionId));
  }, [applyTopology, projectRef]);

  const handleSavePackToDisk = useCallback(() => {
    const cur = projectRef.current;
    if (!cur) return;
    const json = serializeScreenplayProjectPack(cur);
    void saveLocalJsonFile(projectPackFilename(cur.title, `screenplay-${cur.id}`), json, {
      existingHandle: fileHandleRef.current,
    }).then(res => {
      if (res.handle) fileHandleRef.current = res.handle;
      if (res.ok) {
        setTopoBanner({
          text: res.mode === 'fsa-handle' ? 'Saved script pack to linked local file.' : 'Exported .storyboard.json script pack.',
          tone: 'info',
        });
      }
    });
  }, [projectRef]);

  const progressSummary = useMemo(
    () => (project ? getScreenplayProjectProgress(project) : undefined),
    [project],
  );

  const density = useMemo(
    () => (project ? measureBoardDensity(project.storyboard) : undefined),
    [project],
  );

  const activeDigest = useMemo(
    () => (project ? canonicalBoardDigest(project.storyboard) : null),
    [project],
  );

  const folderWatch = useWorkspaceFolderWatch({
    domain: 'screenplay',
    projectId: project?.id ?? null,
    activeBoardDigest: activeDigest,
    packFilename: project ? projectPackFilename(project.title, `screenplay-${project.id}`) : null,
    serializePack: () => (projectRef.current ? serializeScreenplayProjectPack(projectRef.current) : null),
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
      onAddFrame: handleAddFrame,
      onDuplicateFrame: handleDuplicateFrame,
      onRemoveFrame: handleRemoveFrame,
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
    handleAddFrame,
    handleDuplicateFrame,
    handleRemoveFrame,
    handleAddConnection,
    handleUpdateConnection,
    handleRemoveConnection,
    handleSavePackToDisk,
    folderWatch,
    requestCloseOrAction,
  ]);

  if (loading) {
    return <StateScreen text="Loading screenplay…" />;
  }
  if (storeUnreadable) {
    return (
      <CorruptStoreRecovery
        onDownloadRawBlob={downloadRawScreenplayStoreBlobAsync}
        title="Saved screenplay store could not be read"
        backHref="/projects"
        backLabel="← Back to Projects"
      />
    );
  }
  if (notFound || !project) {
    return <StateScreen text="Screenplay project not found." href="/projects" linkLabel="← Back to Projects" />;
  }

  return (
    <>
      <ScreenplayStoryboardCanvas
        storyboard={project.storyboard}
        boardKey={`${project.id}:${project.storyboard.id}`}
        boardRevision={history.revision}
        editSession={editSession}
        handoffHref={`/projects/handoff?id=${encodeURIComponent(project.id)}`}
        backHref="/projects"
        backLabel="Projects"
        onFramePositionChange={handlePositionChange}
        onBeatChange={handleBeatChange}
        onProgressChange={handleProgressChange}
        projectProgress={project.progress}
        progressSummary={progressSummary}
        saveStatus={saveStatus}
        topology={topology}
      />
      {showPatchDrawer && (
        <PatchReviewDrawer
          domain="screenplay"
          currentBoard={project.storyboard}
          pendingProposals={folderWatch.snapshot.pendingProposals}
          activeProposalIndex={folderWatch.activeProposalIndex}
          onSelectProposalIndex={folderWatch.setActiveProposalIndex}
          onDismissProposal={folderWatch.markConsumed}
          onAcceptVariant={(nextBoard, variantId, proposalId) => {
            const cur = projectRef.current;
            if (!cur) return;
            if (proposalId) folderWatch.markConsumed(proposalId);
            commit({
              ...cur,
              updatedAt: new Date().toISOString(),
              storyboard: nextBoard,
            });
            setTopoBanner({ text: `Committed contrastive variant "${variantId}" (Ctrl+Z to undo).`, tone: 'info' });
          }}
          onClose={() => setShowPatchDrawer(false)}
        />
      )}
    </>
  );
}

function StateScreen({ text, href, linkLabel }: { text: string; href?: string; linkLabel?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        gap: 12,
        background: '#0b1120',
        color: '#94a3b8',
        fontSize: 14,
      }}
    >
      <span>{text}</span>
      {href && linkLabel && (
        <a href={href} style={{ color: '#F59E0B', textDecoration: 'none', fontWeight: 700 }}>
          {linkLabel}
        </a>
      )}
    </div>
  );
}

export default function ScreenplayProjectBoard() {
  return (
    <ErrorBoundary>
      <ScreenplayProjectBoardInner />
    </ErrorBoundary>
  );
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / MarketingProjectBoard.tsx ────────────────────────
//
// Interactive authoring board for a browser-persisted Marketing campaign
// (/projects/board?id=...). Hydrates from IndexedDB ('marketing-sb'), updates
// React state synchronously via projectRef (zero stale closures), and commits
// edits through the serialized async write queue ('saving' → 'saved').
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addMarketingConnection,
  addMarketingFrame,
  duplicateMarketingFrame,
  getProjectProgress,
  removeMarketingConnection,
  removeMarketingFrame,
  setChecklistItemComplete,
  setTestCriterionComplete,
  updateFramePosition,
  updateMarketingBeat,
  updateMarketingConnection,
  type FrameBasicsPatch,
  type MarketingConnectionType,
  type MarketingFrameContent,
  type MarketingFrameType,
  type MarketingStoryboardProject,
  type MarketingTopologyResult,
} from '@storyboard-os/marketing-domain';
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
  downloadRawMarketingStoreBlobAsync,
  hydrateMarketingStore,
  getMarketingProject,
  saveMarketingProjectAsync,
  getLastMarketingReadWarning,
  onMarketingExternalChange,
  serializeMarketingProjectPack,
} from '../../lib/projectStorage';
import MarketingStoryboardCanvas, { type MarketingSaveStatus } from '../MarketingStoryboardCanvas';

function MarketingProjectBoardInner() {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [saveStatus, setSaveStatus] = useState<MarketingSaveStatus>(null);
  const [topoBanner, setTopoBanner] = useState<TopologyBannerMessage | null>(null);
  const [showPatchDrawer, setShowPatchDrawer] = useState(false);
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);

  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef(0);

  const persistAsync = useCallback((updated: MarketingStoryboardProject) => {
    setSaveStatus('saving');
    const seq = ++saveSeqRef.current;
    void saveMarketingProjectAsync(updated).then((res) => {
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

  const history = useProjectHistory<MarketingStoryboardProject | null>(null, {
    onChange: (updated) => {
      if (updated) persistAsync(updated);
    },
  });
  const { project, projectRef, revision, commit, reset, undo, redo, canUndo, canRedo, undoDepth, redoDepth } = history;
  const editSession = useEditPanelSession();
  const { handleFrameDeleted, requestCloseOrAction } = editSession;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    void hydrateMarketingStore().then(() => {
      if (cancelled) return;
      const found = getMarketingProject(id);
      if (!found) {
        if (getLastMarketingReadWarning()?.code === 'STORE_UNREADABLE') {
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
    const unsubscribe = onMarketingExternalChange((event) => {
      if (cancelled || !event.ids.includes(id)) return;
      const updated = getMarketingProject(id);
      if (!updated) {
        if (getLastMarketingReadWarning()?.code === 'STORE_UNREADABLE') {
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
      const current = projectRef.current;
      if (!current) return;
      commit(updateFramePosition(current, frameId, position), { coalesceKey: `pos:${frameId}` });
    },
    [commit, projectRef],
  );

  const handleBeatChange = useCallback(
    (frameId: string, basics: FrameBasicsPatch, content: Partial<MarketingFrameContent>) => {
      const current = projectRef.current;
      if (!current) return;
      commit(updateMarketingBeat(current, frameId, { basics, content }));
    },
    [commit, projectRef],
  );

  const handleProgressChange = useCallback(
    (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => {
      const current = projectRef.current;
      if (!current) return;
      const updated =
        type === 'checklist'
          ? setChecklistItemComplete(current, frameId, index, complete)
          : setTestCriterionComplete(current, frameId, index, complete);
      commit(updated);
    },
    [commit, projectRef],
  );

  const applyTopology = useCallback((result: MarketingTopologyResult): boolean => {
    if (!result.ok) {
      setTopoBanner({ text: result.message, tone: 'error' });
      return false;
    }
    setTopoBanner(result.warning ? { text: result.warning, tone: 'warn' } : null);
    commit(result.project);
    return true;
  }, [commit]);

  const handleAddFrame = useCallback((type: MarketingFrameType, selectedFrameId?: string | null): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    const position = findSpawnPosition(current.storyboard.frames, selectedFrameId);
    return applyTopology(addMarketingFrame(current, { type, position }));
  }, [applyTopology, projectRef]);

  const handleDuplicateFrame = useCallback((frameId: string): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(duplicateMarketingFrame(current, frameId));
  }, [applyTopology, projectRef]);

  const handleRemoveFrame = useCallback((frameId: string): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    const ok = applyTopology(removeMarketingFrame(current, frameId));
    if (ok) handleFrameDeleted(frameId);
    return ok;
  }, [applyTopology, projectRef, handleFrameDeleted]);

  const handleAddConnection = useCallback((input: {
    fromFrameId: string;
    toFrameId: string;
    type: MarketingConnectionType;
    label?: string;
  }): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(addMarketingConnection(current, input));
  }, [applyTopology, projectRef]);

  const handleUpdateConnection = useCallback((
    connectionId: string,
    patch: { type?: MarketingConnectionType; label?: string | null },
  ): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(updateMarketingConnection(current, connectionId, patch));
  }, [applyTopology, projectRef]);

  const handleRemoveConnection = useCallback((connectionId: string): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(removeMarketingConnection(current, connectionId));
  }, [applyTopology, projectRef]);

  const handleSavePackToDisk = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const json = serializeMarketingProjectPack(current);
    void saveLocalJsonFile(projectPackFilename(current.title, `marketing-${current.id}`), json, {
      existingHandle: fileHandleRef.current,
    }).then(res => {
      if (res.handle) fileHandleRef.current = res.handle;
      if (res.ok) {
        setTopoBanner({
          text: res.mode === 'fsa-handle' ? 'Saved pack to linked local file.' : 'Exported .storyboard.json pack.',
          tone: 'info',
        });
      }
    });
  }, [projectRef]);

  const progressSummary = useMemo(
    () => (project ? getProjectProgress(project) : undefined),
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
    domain: 'marketing',
    projectId: project?.id ?? null,
    activeBoardDigest: activeDigest,
    packFilename: project ? projectPackFilename(project.title, `marketing-${project.id}`) : null,
    serializePack: () => (projectRef.current ? serializeMarketingProjectPack(projectRef.current) : null),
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
    requestCloseOrAction,
    folderWatch,
  ]);

  if (loading) {
    return <StateScreen text="Loading campaign…" />;
  }
  if (storeUnreadable) {
    return (
      <CorruptStoreRecovery
        onDownloadRawBlob={downloadRawMarketingStoreBlobAsync}
        title="Saved campaign store could not be read"
        backHref="/projects"
        backLabel="← Back to Projects"
      />
    );
  }
  if (notFound || !project) {
    return <StateScreen text="Campaign project not found." href="/projects" linkLabel="← Back to Projects" />;
  }

  return (
    <>
      <MarketingStoryboardCanvas
        storyboard={project.storyboard}
        handoffHref={`/projects/handoff?id=${project.id}`}
        backHref="/projects"
        backLabel="Projects"
        onFramePositionChange={handlePositionChange}
        onBeatChange={handleBeatChange}
        onProgressChange={handleProgressChange}
        projectProgress={project.progress}
        progressSummary={progressSummary}
        saveStatus={saveStatus}
        editSession={editSession}
        boardRevision={revision}
        topology={topology}
      />
      {showPatchDrawer && (
        <PatchReviewDrawer
          domain="marketing"
          currentBoard={project.storyboard}
          pendingProposals={folderWatch.snapshot.pendingProposals}
          activeProposalIndex={folderWatch.activeProposalIndex}
          onSelectProposalIndex={folderWatch.setActiveProposalIndex}
          onDismissProposal={folderWatch.markConsumed}
          onAcceptVariant={(nextBoard, variantId, proposalId) => {
            const current = projectRef.current;
            if (!current) return;
            if (proposalId) folderWatch.markConsumed(proposalId);
            commit({
              ...current,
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
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      height: '100vh', gap: 14, background: '#0f172a', color: '#94a3b8', fontSize: 14,
    }}>
      <span>{text}</span>
      {href && linkLabel && (
        <a href={href} style={{ color: '#22C55E', textDecoration: 'none', fontWeight: 700 }}>
          {linkLabel}
        </a>
      )}
    </div>
  );
}

export default function MarketingProjectBoard() {
  return (
    <ErrorBoundary>
      <MarketingProjectBoardInner />
    </ErrorBoundary>
  );
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// Reads `?id=` from the URL at runtime, loads the project from localStorage,
// renders the full StoryboardCanvas, and persists frame position changes back.
//
// This is the authoring board for user-created projects.
// Template preview boards (/storyboards/*) are NOT wired here — they remain
// read-only and never call onFramePositionChange.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  hydrateProjectStore,
  getProject,
  saveProjectAsync,
  getLastReadWarning,
  onExternalChange,
  serializeRpgProjectPack,
} from '../../lib/storyboard/projectStorage';
import {
  updateFramePosition,
  updateFrameBasics,
  updateFrameContent,
  updateFrameAnnotations,
  setChecklistItemComplete,
  setTestCriterionComplete,
  getProjectProgress,
  addFrame,
  duplicateRpgFrame,
  removeFrame,
  addConnection,
  updateConnection,
  removeConnection,
} from '../../lib/storyboard/project';
import type { RpgStoryboardProject, FrameContent, FrameAnnotation, TopologyResult } from '@storyboard-os/rpg-domain';
import type { FrameBasicsPatch } from '../../lib/storyboard/project';
import type { StoryboardFrameType, StoryboardConnectionType } from '../../lib/storyboard/schema';
import { addBeatBlocked, densityBanner, topologyOpBanner, type TopologyBanner } from '../../lib/storyboard/topology';
import StoryboardCanvas, { type SaveStatus } from '../StoryboardCanvas';
import { canonicalBoardDigest, measureBoardDensity, textColors } from '@storyboard-os/core';
import { findSpawnPosition } from '@storyboard-os/canvas';
import { projectPackFilename } from '@storyboard-os/storage';
import {
  ErrorBoundary,
  PatchReviewDrawer,
  saveLocalJsonFile,
  useEditPanelSession,
  useProjectHistory,
  useWorkspaceFolderWatch,
  type FileSystemFileHandleLike,
} from '@storyboard-os/app-shell';
import CorruptStoreRecovery from './CorruptStoreRecovery';

function ProjectBoardInner() {
  const [loading, setLoading]   = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(null);
  const [topoBanner, setTopoBanner] = useState<TopologyBanner | null>(null);
  const [showPatchDrawer, setShowPatchDrawer] = useState(false);
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);

  // Timer ref for clearing the "Saved" chip after 2 seconds
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Monotonic sequence counter so older async IndexedDB saves never overwrite newer chip states
  const saveSeqRef = useRef(0);

  const persistAsync = useCallback((updated: RpgStoryboardProject) => {
    setSaveStatus('saving');
    const seq = ++saveSeqRef.current;
    void saveProjectAsync(updated).then((result) => {
      if (seq !== saveSeqRef.current) return;
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (result.ok) {
        setSaveStatus('saved');
        savedTimerRef.current = setTimeout(() => setSaveStatus(null), 2000);
      } else {
        const prefix = result.code === 'QUOTA_EXCEEDED'
          ? 'Storage full — '
          : result.code === 'STORE_CORRUPT'
            ? 'Storage corrupt — '
            : 'Save error — ';
        setSaveStatus({
          kind: 'failed',
          message: `${prefix}${result.message}`,
          code: result.code,
        });
      }
    });
  }, []);

  const history = useProjectHistory<RpgStoryboardProject | null>(null, {
    onChange: (updated) => {
      if (updated) persistAsync(updated);
    },
  });
  const { project, projectRef, revision, commit, reset, undo, redo, canUndo, canRedo, undoDepth, redoDepth } = history;
  const editSession = useEditPanelSession();
  const { handleFrameDeleted, requestCloseOrAction } = editSession;

  // ── Load project from IndexedDB (or localStorage fallback) on mount ────────
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    void hydrateProjectStore().then(() => {
      if (cancelled) return;
      const p = getProject(id);
      if (!p) {
        // A corrupt root looks like a miss (readAll → []). Do not call that
        // "project not found" — recovery lives on /projects.
        if (getLastReadWarning()?.code === 'STORE_UNREADABLE') {
          setStoreUnreadable(true);
        } else {
          setNotFound(true);
        }
        setLoading(false);
        return;
      }
      reset(p);
      setLoading(false);
    });
    const unsubscribe = onExternalChange((event) => {
      if (cancelled || !event.ids.includes(id)) return;
      const updated = getProject(id);
      if (!updated) {
        if (getLastReadWarning()?.code === 'STORE_UNREADABLE') {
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

  // Cleanup saved timer on unmount
  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  // ── Frame position change → commit onto 50-step Undo ring → save ───────────
  const handlePositionChange = useCallback(
    (frameId: string, position: { x: number; y: number }) => {
      const current = projectRef.current;
      if (!current) return;
      commit(updateFramePosition(current, frameId, position), { coalesceKey: `pos:${frameId}` });
    },
    [commit, projectRef],
  );

  // ── Frame content change → commit onto 50-step Undo ring → save ────────────
  const handleFrameContentChange = useCallback(
    (
      frameId: string,
      basics: FrameBasicsPatch,
      content: Partial<FrameContent>,
      annotations?: FrameAnnotation[],
    ) => {
      const current = projectRef.current;
      if (!current) return;
      // Apply basics first, then content, then annotations (frame-level, not content).
      const afterBasics  = updateFrameBasics(current, frameId, basics);
      const afterContent = updateFrameContent(afterBasics, frameId, content);
      const afterAnn = annotations
        ? updateFrameAnnotations(afterContent, frameId, annotations)
        : afterContent;
      commit(afterAnn);
    },
    [commit, projectRef],
  );

  // ── Progress change → commit onto 50-step Undo ring → save ────────────────
  const handleProgressChange = useCallback(
    (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => {
      const current = projectRef.current;
      if (!current) return;
      const updated = type === 'checklist'
        ? setChecklistItemComplete(current, frameId, index, complete)
        : setTestCriterionComplete(current, frameId, index, complete);
      commit(updated);
    },
    [commit, projectRef],
  );

  // ── Topology (manual only — C3: no proposed edges) ────────────────────────
  const applyTopology = useCallback((result: TopologyResult): boolean => {
    const banner = topologyOpBanner(result);
    setTopoBanner(banner);
    if (!result.ok) return false;
    commit(result.project);
    return true;
  }, [commit]);

  const handleAddFrame = useCallback((type: StoryboardFrameType, selectedFrameId?: string | null): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    const position = findSpawnPosition(current.storyboard.frames, selectedFrameId);
    return applyTopology(addFrame(current, { type, position }));
  }, [applyTopology, projectRef]);

  const handleDuplicateFrame = useCallback((frameId: string): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(duplicateRpgFrame(current, frameId));
  }, [applyTopology, projectRef]);

  const handleRemoveFrame = useCallback((frameId: string): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    const ok = applyTopology(removeFrame(current, frameId));
    if (ok) handleFrameDeleted(frameId);
    return ok;
  }, [applyTopology, projectRef, handleFrameDeleted]);

  const handleAddConnection = useCallback((input: {
    fromFrameId: string;
    toFrameId: string;
    type: StoryboardConnectionType;
    label?: string;
  }): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(addConnection(current, input));
  }, [applyTopology, projectRef]);

  const handleUpdateConnection = useCallback((
    connectionId: string,
    patch: { type?: StoryboardConnectionType; label?: string | null },
  ): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(updateConnection(current, connectionId, patch));
  }, [applyTopology, projectRef]);

  const handleRemoveConnection = useCallback((connectionId: string): boolean => {
    const current = projectRef.current;
    if (!current) return false;
    return applyTopology(removeConnection(current, connectionId));
  }, [applyTopology, projectRef]);

  const handleSavePackToDisk = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const json = serializeRpgProjectPack(current);
    void saveLocalJsonFile(projectPackFilename(current.title, `rpg-${current.id}`), json, {
      existingHandle: fileHandleRef.current,
    }).then(res => {
      if (res.handle) fileHandleRef.current = res.handle;
      if (res.ok) {
        setTopoBanner({
          text: res.mode === 'fsa-handle' ? 'Saved pack to linked local file.' : 'Exported .storyboard.json pack.',
          tone: 'warn',
        });
      }
    });
  }, [projectRef]);

  const density = useMemo(
    () => (project ? measureBoardDensity(project.storyboard) : undefined),
    [project],
  );
  const activeDigest = useMemo(
    () => (project ? canonicalBoardDigest(project.storyboard) : null),
    [project],
  );
  const folderWatch = useWorkspaceFolderWatch({
    domain: 'rpg',
    projectId: project?.id ?? null,
    activeBoardDigest: activeDigest,
    packFilename: project ? projectPackFilename(project.title, `rpg-${project.id}`) : null,
    serializePack: () => (projectRef.current ? serializeRpgProjectPack(projectRef.current) : null),
  });
  const banner = useMemo(
    () => topoBanner ?? (density ? densityBanner(density) : null),
    [topoBanner, density],
  );
  const topology = useMemo(() => {
    if (!density) return undefined;
    return {
      addDisabled: addBeatBlocked(density),
      density,
      banner,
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
    banner,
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

  // ── Render states ──────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={styles.state}>
        <span style={styles.stateText}>Loading project…</span>
      </div>
    );
  }

  if (storeUnreadable) {
    return <CorruptStoreRecovery />;
  }

  if (notFound || !project) {
    return (
      <div style={styles.state}>
        <span style={styles.stateTitle}>Project not found</span>
        <span style={styles.stateText}>
          This project may have been removed or the link is incorrect.
        </span>
        <a href="/projects" style={styles.stateLink}>← Back to Projects</a>
      </div>
    );
  }

  const progressSummary = getProjectProgress(project);

  return (
    <>
      <StoryboardCanvas
        storyboard={project.storyboard}
        onFramePositionChange={handlePositionChange}
        onFrameContentChange={handleFrameContentChange}
        onProgressChange={handleProgressChange}
        projectProgress={project.progress}
        progressSummary={progressSummary}
        saveStatus={saveStatus}
        handoffHref={`/projects/handoff?id=${project.id}`}
        viewStorageKey={project.id}
        editSession={editSession}
        boardRevision={revision}
        topology={topology}
      />
      {showPatchDrawer && (
        <PatchReviewDrawer
          domain="rpg"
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
            setTopoBanner({ text: `Committed contrastive variant "${variantId}" (Ctrl+Z to undo).`, tone: 'warn' });
          }}
          onClose={() => setShowPatchDrawer(false)}
        />
      )}
    </>
  );
}

// AP-001: board.astro mounts this island `client:only` — a render throw above
// StoryboardCanvas's internal boundary (e.g. getProjectProgress on a corrupt
// project) would silently unmount the island and blank the page. Wrapping the
// WHOLE island here means any throw shows the boundary fallback instead.
export default function ProjectBoard() {
  return (
    <ErrorBoundary
      fallbackTitle="Board failed to load"
      fallbackBody="The project board could not be loaded. Your data is unchanged — only this view failed."
      fallbackCtaHref="/projects"
      fallbackCtaLabel="← Projects"
    >
      <ProjectBoardInner />
    </ErrorBoundary>
  );
}

const styles: Record<string, React.CSSProperties> = {
  state: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    gap: 12,
    background: '#0f172a',
    color: '#f1f5f9',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
  },
  stateTitle: {
    fontSize: 20,
    fontWeight: 700,
    color: textColors.heading,
  },
  stateText: {
    fontSize: 14,
    color: textColors.secondary,
  },
  stateLink: {
    fontSize: 13,
    color: '#c4b5fd',
    textDecoration: 'none',
    marginTop: 8,
  },
};

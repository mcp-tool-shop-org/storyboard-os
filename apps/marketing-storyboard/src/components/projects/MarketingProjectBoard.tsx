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
  updateFramePosition,
  updateMarketingBeat,
  setChecklistItemComplete,
  setTestCriterionComplete,
  getProjectProgress,
  type MarketingStoryboardProject,
  type FrameBasicsPatch,
  type MarketingFrameContent,
} from '@storyboard-os/marketing-domain';
import { CorruptStoreRecovery, ErrorBoundary } from '@storyboard-os/app-shell';
import {
  downloadRawMarketingStoreBlobAsync,
  hydrateMarketingStore,
  getMarketingProject,
  saveMarketingProjectAsync,
  getLastMarketingReadWarning,
} from '../../lib/projectStorage';
import MarketingStoryboardCanvas, { type MarketingSaveStatus } from '../MarketingStoryboardCanvas';

function MarketingProjectBoardInner() {
  const [project, setProject] = useState<MarketingStoryboardProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [saveStatus, setSaveStatus] = useState<MarketingSaveStatus>(null);

  const projectRef = useRef<MarketingStoryboardProject | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef(0);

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
      projectRef.current = found;
      setProject(found);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const persistAndNotify = useCallback((updated: MarketingStoryboardProject) => {
    projectRef.current = updated;
    setProject(updated);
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

  const handlePositionChange = useCallback(
    (frameId: string, position: { x: number; y: number }) => {
      const current = projectRef.current;
      if (!current) return;
      persistAndNotify(updateFramePosition(current, frameId, position));
    },
    [persistAndNotify],
  );

  const handleBeatChange = useCallback(
    (frameId: string, basics: FrameBasicsPatch, content: Partial<MarketingFrameContent>) => {
      const current = projectRef.current;
      if (!current) return;
      persistAndNotify(updateMarketingBeat(current, frameId, { basics, content }));
    },
    [persistAndNotify],
  );

  const handleProgressChange = useCallback(
    (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => {
      const current = projectRef.current;
      if (!current) return;
      const updated =
        type === 'checklist'
          ? setChecklistItemComplete(current, frameId, index, complete)
          : setTestCriterionComplete(current, frameId, index, complete);
      persistAndNotify(updated);
    },
    [persistAndNotify],
  );

  const progressSummary = useMemo(
    () => (project ? getProjectProgress(project) : undefined),
    [project],
  );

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
    />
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

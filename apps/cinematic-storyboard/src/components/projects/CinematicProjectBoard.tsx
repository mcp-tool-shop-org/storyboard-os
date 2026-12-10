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
  addSequenceToProject,
  removeSequenceFromProject,
  reorderReelSequences,
  getProjectSequence,
  getOrderedReelSequences,
  updateCinematicFramePosition,
  updateCinematicShot,
  setCinematicChecklistComplete,
  setCinematicTestCriterionComplete,
  getCinematicSequenceProgressSummary,
  type CinematicStoryboardProject,
  type CinematicTemplateId,
  type CinematicFrameBasicsPatch,
  type CinematicFrameContent,
} from '@storyboard-os/cinematic-domain';
import { CorruptStoreRecovery, ErrorBoundary } from '@storyboard-os/app-shell';
import {
  downloadRawCinematicStoreBlobAsync,
  hydrateCinematicStore,
  getCinematicProject,
  saveCinematicProjectAsync,
  getLastCinematicReadWarning,
} from '../../lib/projectStorage';
import CinematicStoryboardCanvas, { type CinematicSaveStatus } from '../CinematicStoryboardCanvas';

function CinematicProjectBoardInner() {
  const [project, setProject] = useState<CinematicStoryboardProject | null>(null);
  const [activeSeqId, setActiveSeqId] = useState<string>('');
  const [showReelDrawer, setShowReelDrawer] = useState(false);
  const [addTemplate, setAddTemplate] = useState<CinematicTemplateId>('cutscene_sequence');
  const [addTitle, setAddTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [saveStatus, setSaveStatus] = useState<CinematicSaveStatus>(null);

  const projectRef = useRef<CinematicStoryboardProject | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef(0);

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
      projectRef.current = found;
      setProject(found);
      setActiveSeqId(seq?.id ?? '');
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

  const persistAndNotify = useCallback((updated: CinematicStoryboardProject) => {
    projectRef.current = updated;
    setProject(updated);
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

  const activeSequence = useMemo(
    () => (project ? getProjectSequence(project, activeSeqId) : undefined),
    [project, activeSeqId],
  );

  const orderedSequences = useMemo(
    () => (project ? getOrderedReelSequences(project) : []),
    [project],
  );

  const switchSequence = useCallback((seqId: string) => {
    setActiveSeqId(seqId);
    const current = projectRef.current;
    if (current && typeof window !== 'undefined') {
      const url = `/projects/board?id=${encodeURIComponent(current.id)}&seq=${encodeURIComponent(seqId)}`;
      window.history.replaceState(null, '', url);
    }
  }, []);

  const handlePositionChange = useCallback(
    (frameId: string, position: { x: number; y: number }) => {
      const current = projectRef.current;
      if (!current || !activeSequence) return;
      persistAndNotify(updateCinematicFramePosition(current, activeSequence.id, frameId, position));
    },
    [activeSequence, persistAndNotify],
  );

  const handleShotChange = useCallback(
    (frameId: string, basics: CinematicFrameBasicsPatch, content: Partial<CinematicFrameContent>) => {
      const current = projectRef.current;
      if (!current || !activeSequence) return;
      persistAndNotify(updateCinematicShot(current, activeSequence.id, frameId, { basics, content }));
    },
    [activeSequence, persistAndNotify],
  );

  const handleProgressChange = useCallback(
    (frameId: string, type: 'checklist' | 'test', index: number, complete: boolean) => {
      const current = projectRef.current;
      if (!current || !activeSequence) return;
      const updated =
        type === 'checklist'
          ? setCinematicChecklistComplete(current, activeSequence.id, frameId, index, complete)
          : setCinematicTestCriterionComplete(current, activeSequence.id, frameId, index, complete);
      persistAndNotify(updated);
    },
    [activeSequence, persistAndNotify],
  );

  const handleAddSequence = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const { project: updated, sequence } = addSequenceToProject(current, {
      templateId: addTemplate,
      title: addTitle.trim() || undefined,
    });
    setAddTitle('');
    persistAndNotify(updated);
    switchSequence(sequence.id);
  }, [addTemplate, addTitle, persistAndNotify, switchSequence]);

  const handleMoveReel = useCallback(
    (index: number, delta: -1 | 1) => {
      const current = projectRef.current;
      if (!current) return;
      const ids = getOrderedReelSequences(current).map((s) => s.id);
      const target = index + delta;
      if (target < 0 || target >= ids.length) return;
      const next = [...ids];
      [next[index], next[target]] = [next[target], next[index]];
      persistAndNotify(reorderReelSequences(current, next));
    },
    [persistAndNotify],
  );

  const handleRemoveSequence = useCallback(
    (seqId: string) => {
      const current = projectRef.current;
      if (!current || current.storyboards.length <= 1) return;
      const updated = removeSequenceFromProject(current, seqId);
      persistAndNotify(updated);
      if (seqId === activeSeqId) {
        const nextSeq = getProjectSequence(updated);
        if (nextSeq) switchSequence(nextSeq.id);
      }
    },
    [activeSeqId, persistAndNotify, switchSequence],
  );

  const progressSummary = useMemo(
    () => (project && activeSequence ? getCinematicSequenceProgressSummary(project, activeSequence.id) : undefined),
    [project, activeSequence],
  );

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
        handoffHref={`/projects/handoff?id=${project.id}&seq=${activeSequence.id}`}
        backHref="/projects"
        backLabel="Projects"
        onFramePositionChange={handlePositionChange}
        onShotChange={handleShotChange}
        onProgressChange={handleProgressChange}
        sequenceProgress={project.progress.sequences[activeSequence.id]}
        progressSummary={progressSummary}
        saveStatus={saveStatus}
        reelControls={{
          projectTitle: project.title,
          sequenceCount: orderedSequences.length,
          open: showReelDrawer,
          onToggle: () => setShowReelDrawer((v) => !v),
        }}
      />

      {showReelDrawer && (
        <aside
          aria-label="Custom Reel & Sequences"
          style={{
            position: 'fixed',
            top: 48,
            left: 0,
            bottom: 36,
            width: 320,
            background: '#0c1220',
            borderRight: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 40,
            overflowY: 'auto',
          }}
        >
          <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#60a5fa' }}>
                Custom Reel Playlist
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9' }}>{project.title}</div>
            </div>
            <button
              type="button"
              onClick={() => setShowReelDrawer(false)}
              aria-label="Close reel drawer"
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 18, cursor: 'pointer' }}
            >
              ×
            </button>
          </div>

          <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {orderedSequences.map((seq, idx) => {
              const isActive = seq.id === activeSequence.id;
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: '#94a3b8' }}>
                    <span>{seq.frames.length} shots</span>
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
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
                      {orderedSequences.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSequence(seq.id)}
                          aria-label={`Remove ${seq.title} from reel`}
                          style={{ ...MINI_BTN, color: '#f87171', borderColor: 'rgba(248,113,113,0.35)' }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: 'auto', padding: '14px 16px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>
              Add Sequence to Reel
            </span>
            <input
              value={addTitle}
              onChange={(e) => setAddTitle(e.target.value)}
              placeholder="Optional sequence title"
              style={DRAWER_INPUT}
            />
            <select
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
        </aside>
      )}
    </div>
  );
}

const MINI_BTN: React.CSSProperties = {
  background: 'transparent',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: 3,
  color: '#cbd5e1',
  fontSize: 10,
  padding: '2px 6px',
  cursor: 'pointer',
};

const DRAWER_INPUT: React.CSSProperties = {
  background: '#0f1825',
  border: '1px solid rgba(255,255,255,0.12)',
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

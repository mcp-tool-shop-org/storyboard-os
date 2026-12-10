// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / CinematicProjectHandoffPage.tsx ──────────────────
//
// Live Production Brief (formatVersion: 3 structured camera JSON + Markdown
// with [x]/[ ] progress overlays) regenerated from IndexedDB ('cinematic-sb').
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getProjectSequence,
  getOrderedReelSequences,
  getCinematicFrameProgress,
  getCinematicSequenceProgressSummary,
  generateProductionBrief,
  generateCinematicProjectSequenceMarkdown,
  serializeProductionBriefJson,
  compileToUnrealSequencerJson,
  formatProductionBriefCamera,
  humanizeFrameType,
  humanizeStatus,
  type CinematicStoryboardProject,
  type ProductionBrief,
} from '@storyboard-os/cinematic-domain';
import {
  hydrateCinematicStore,
  getCinematicProject,
  getLastCinematicReadWarning,
} from '../../lib/projectStorage';
import { ErrorBoundary } from '@storyboard-os/app-shell';

function download(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function CinematicProjectHandoffInner() {
  const [project, setProject] = useState<CinematicStoryboardProject | null>(null);
  const [seqId, setSeqId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const seqParam = params.get('seq');
    if (!id) {
      setErrorMsg('Cinematic project ID is missing.');
      setLoading(false);
      return;
    }
    void hydrateCinematicStore().then(() => {
      if (cancelled) return;
      const found = getCinematicProject(id);
      if (!found) {
        const warn = getLastCinematicReadWarning();
        setErrorMsg(
          warn?.code === 'STORE_UNREADABLE'
            ? 'Cinematic storage is corrupt. Open Projects to recover.'
            : 'Cinematic project not found.',
        );
        setLoading(false);
        return;
      }
      const seq = getProjectSequence(found, seqParam);
      setProject(found);
      setSeqId(seq?.id ?? '');
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const orderedSequences = useMemo(
    () => (project ? getOrderedReelSequences(project) : []),
    [project],
  );

  const activeSequence = useMemo(
    () => (project ? getProjectSequence(project, seqId) : undefined),
    [project, seqId],
  );

  const brief: ProductionBrief | null = useMemo(() => {
    if (!activeSequence) return null;
    try {
      return generateProductionBrief(activeSequence);
    } catch {
      return null;
    }
  }, [activeSequence]);

  const progressSummary = useMemo(
    () => (project && activeSequence ? getCinematicSequenceProgressSummary(project, activeSequence.id) : null),
    [project, activeSequence],
  );

  const handleDownloadMd = useCallback(() => {
    if (!project || !activeSequence) return;
    const md = generateCinematicProjectSequenceMarkdown(project, activeSequence.id);
    download(md, `${activeSequence.id}-production-brief.md`, 'text/markdown');
  }, [project, activeSequence]);

  const handleDownloadJson = useCallback(() => {
    if (!brief || !activeSequence) return;
    download(
      serializeProductionBriefJson(brief),
      `${activeSequence.id}-production-brief-v${brief.formatVersion}.json`,
      'application/json',
    );
  }, [brief, activeSequence]);

  const handleDownloadSequencerJson = useCallback(() => {
    if (!brief || !activeSequence) return;
    const rawBriefJson = serializeProductionBriefJson(brief);
    const compiled = compileToUnrealSequencerJson(rawBriefJson);
    if (compiled.ok) {
      download(
        JSON.stringify(compiled.artifact, null, 2),
        `${activeSequence.id}-unreal-sequencer.json`,
        'application/json',
      );
    }
  }, [brief, activeSequence]);

  if (loading) {
    return <div style={{ color: '#94a3b8', padding: 48, textAlign: 'center' }}>Generating production brief…</div>;
  }

  if (errorMsg || !project || !activeSequence || !brief) {
    return (
      <div style={{ maxWidth: 640, margin: '80px auto', padding: 24, textAlign: 'center', color: '#94a3b8' }}>
        <p style={{ marginBottom: 16 }}>{errorMsg ?? 'Production brief unavailable.'}</p>
        <a href="/projects" style={{ color: '#60a5fa', textDecoration: 'none', fontWeight: 700 }}>
          ← Back to Projects
        </a>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '32px 24px 80px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <a href={`/projects/board?id=${project.id}&seq=${activeSequence.id}`} style={{ fontSize: 12, color: '#94a3b8', textDecoration: 'none' }}>
          ← Back to Sequence Board
        </a>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {orderedSequences.length > 1 && (
            <select
              aria-label="Select sequence in reel"
              value={activeSequence.id}
              onChange={(e) => setSeqId(e.target.value)}
              style={{
                background: '#0f1825', border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: 6, color: '#f1f5f9', fontSize: 12, padding: '7px 10px',
              }}
            >
              {orderedSequences.map((s, i) => (
                <option key={s.id} value={s.id}>
                  Reel #{i + 1}: {s.title}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={handleDownloadMd} style={BTN}>
            Download Markdown (.md)
          </button>
          <button type="button" onClick={handleDownloadJson} style={BTN_PRIMARY}>
            Download Brief JSON (formatVersion {brief.formatVersion})
          </button>
        </div>
      </div>

      <div
        aria-label="Downstream Compile Adapters (Post-C4)"
        style={{
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
          marginBottom: 18, padding: '8px 12px', borderRadius: 6,
          background: 'rgba(15,24,37,0.65)', border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#94a3b8' }}>
          Post-C4 Compile Adapter
        </span>
        <button type="button" onClick={handleDownloadSequencerJson} style={BTN}>
          ↓ Unreal Sequencer Manifest JSON
        </button>
      </div>

      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#94a3b8', marginBottom: 8 }}>
        Live Production Brief · {project.title} · formatVersion {brief.formatVersion}
      </p>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: '#f1f5f9', margin: '0 0 12px' }}>
        {brief.title}
      </h1>

      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center',
        padding: '14px 18px', borderRadius: 8, background: '#0f1825',
        border: '1px solid rgba(255,255,255,0.08)', marginBottom: 28, fontSize: 12, color: '#cbd5e1',
      }}>
        <span><strong>Shots:</strong> {brief.totalShots}</span>
        <span><strong>Duration:</strong> {brief.totalDuration}</span>
        <span>
          <strong>Readiness:</strong> {brief.readySummary.ready} SPEC · {brief.readySummary.partial} partial · {brief.readySummary.blocked} blocked
        </span>
        {progressSummary && (
          <span style={{ marginLeft: 'auto', color: '#94a3b8' }}>
            Checklist {progressSummary.doneChecklist}/{progressSummary.totalChecklist} · Tests {progressSummary.doneTests}/{progressSummary.totalTests}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {brief.shots.map((shot) => {
          const fp = getCinematicFrameProgress(project, activeSequence.id, shot.frameId);
          const camLine = formatProductionBriefCamera(shot.camera);
          return (
            <section
              key={shot.frameId}
              style={{
                padding: '18px 20px', borderRadius: 8,
                background: '#0f1825', border: '1px solid rgba(255,255,255,0.07)',
                display: 'flex', flexDirection: 'column', gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11, color: '#64748b' }}>Shot {shot.shotNumber}</span>
                <h2 style={{ fontSize: 16, fontWeight: 700, color: '#f1f5f9', margin: 0 }}>{shot.title}</h2>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
                  {humanizeFrameType(shot.type)} · {humanizeStatus(shot.status)}
                </span>
                {shot.duration && (
                  <span style={{ fontSize: 11, color: '#EAB308', marginLeft: 'auto' }}>{shot.duration}</span>
                )}
              </div>
              {shot.visualDescription && (
                <p style={{ fontSize: 13, color: '#cbd5e1', margin: 0, lineHeight: 1.55 }}>{shot.visualDescription}</p>
              )}
              {camLine && (
                <p style={{ fontSize: 12, color: '#67e8f9', margin: 0 }}>
                  <strong>Camera:</strong> {camLine}
                </p>
              )}
              {shot.checklist.length > 0 && (
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>
                    Checklist
                  </div>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {shot.checklist.map((item, i) => {
                      const done = fp.checklist[String(i)] === true;
                      return (
                        <li key={i} style={{ fontSize: 12, color: done ? '#86efac' : '#94a3b8' }}>
                          {done ? '☑' : '☐'} {item}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {shot.testCriteria.length > 0 && (
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>
                    Test Criteria
                  </div>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {shot.testCriteria.map((item, i) => {
                      const done = fp.testCriteria[String(i)] === true;
                      return (
                        <li key={i} style={{ fontSize: 12, color: done ? '#93c5fd' : '#94a3b8' }}>
                          {done ? '✓' : '○'} {item}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

const BTN: React.CSSProperties = {
  fontSize: 12, fontWeight: 700, padding: '8px 14px', borderRadius: 6,
  background: 'transparent', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.14)', cursor: 'pointer',
};

const BTN_PRIMARY: React.CSSProperties = {
  ...BTN,
  background: '#1e293b', color: '#f1f5f9',
};

export default function CinematicProjectHandoffPage() {
  return (
    <ErrorBoundary>
      <CinematicProjectHandoffInner />
    </ErrorBoundary>
  );
}

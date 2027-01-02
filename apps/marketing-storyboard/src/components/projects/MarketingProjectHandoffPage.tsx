// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / MarketingProjectHandoffPage.tsx ──────────────────
//
// Live Campaign Implementation Brief regenerated from IndexedDB ('marketing-sb')
// project state — overlays [x] / [ ] checklist & test progress and emits
// formatVersion: 1 JSON plus Markdown brief downloads.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useState } from 'react';
import {
  generateProjectCampaignHandoff,
  generateProjectCampaignMarkdown,
  serializeProjectCampaignHandoffJson,
  compileCampaignToCsv,
  compileCampaignToTasksJson,
  LAUNCH_READINESS_LABELS,
  humanizeBeatStatus,
  humanizeFrameType,
  type ProjectCampaignHandoff,
} from '@storyboard-os/marketing-domain';
import { statusColors, textColors } from '@storyboard-os/core';
import {
  hydrateMarketingStore,
  getMarketingProject,
  getLastMarketingReadWarning,
} from '../../lib/projectStorage';
import { accentText, ErrorBoundary } from '@storyboard-os/app-shell';

function download(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function MarketingProjectHandoffInner() {
  const [handoff, setHandoff] = useState<ProjectCampaignHandoff | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [boardHref, setBoardHref] = useState('/projects');

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (!id) {
      setErrorMsg('Campaign project ID is missing.');
      setLoading(false);
      return;
    }
    void hydrateMarketingStore().then(() => {
      if (cancelled) return;
      const project = getMarketingProject(id);
      if (!project) {
        const warn = getLastMarketingReadWarning();
        setErrorMsg(
          warn?.code === 'STORE_UNREADABLE'
            ? 'Campaign storage is corrupt. Open Projects to recover.'
            : 'Campaign project not found.',
        );
        setLoading(false);
        return;
      }
      try {
        setBoardHref(`/projects/board?id=${project.id}`);
        setHandoff(generateProjectCampaignHandoff(project));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to generate campaign brief.');
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadMd = useCallback(() => {
    if (!handoff) return;
    download(
      generateProjectCampaignMarkdown(handoff),
      `${handoff.projectId}-campaign-brief.md`,
      'text/markdown',
    );
  }, [handoff]);

  const handleDownloadJson = useCallback(() => {
    if (!handoff) return;
    download(
      serializeProjectCampaignHandoffJson(handoff),
      `${handoff.projectId}-campaign-brief.json`,
      'application/json',
    );
  }, [handoff]);

  const handleDownloadTasksCsv = useCallback(() => {
    if (!handoff) return;
    const rawHandoffJson = serializeProjectCampaignHandoffJson(handoff);
    const compiled = compileCampaignToCsv(rawHandoffJson);
    if (compiled.ok) {
      download(compiled.artifact, `${handoff.projectId}-tasks.csv`, 'text/csv;charset=utf-8');
    }
  }, [handoff]);

  const handleDownloadTasksJson = useCallback(() => {
    if (!handoff) return;
    const rawHandoffJson = serializeProjectCampaignHandoffJson(handoff);
    const compiled = compileCampaignToTasksJson(rawHandoffJson);
    if (compiled.ok) {
      download(
        JSON.stringify(compiled.artifact, null, 2),
        `${handoff.projectId}-tasks.json`,
        'application/json',
      );
    }
  }, [handoff]);

  if (loading) {
    return <div style={{ color: textColors.secondary, padding: 48, textAlign: 'center' }}>Generating campaign brief…</div>;
  }

  if (errorMsg || !handoff) {
    return (
      <div style={{ maxWidth: 640, margin: '80px auto', padding: 24, textAlign: 'center', color: '#94a3b8' }}>
        <p style={{ marginBottom: 16 }}>{errorMsg ?? 'Campaign brief unavailable.'}</p>
        <a href="/projects" style={{ color: '#22C55E', textDecoration: 'none', fontWeight: 700 }}>
          ← Back to Projects
        </a>
      </div>
    );
  }

  const launchColor =
    handoff.launch.level === 'ready'
      ? statusColors.spec
      : handoff.launch.level === 'at_risk'
        ? statusColors.partial
        : handoff.launch.level === 'blocked'
          ? statusColors.blocked
          : statusColors.draft;

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '32px 24px 80px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <a href={boardHref} style={{ fontSize: 12, color: '#94a3b8', textDecoration: 'none' }}>
          ← Back to Board
        </a>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={handleDownloadMd} style={BTN}>
            Download Markdown (.md)
          </button>
          <button type="button" onClick={handleDownloadJson} style={BTN_PRIMARY}>
            Download Handoff JSON (v{handoff.formatVersion})
          </button>
        </div>
      </div>

      <div
        aria-label="Downstream Compile Adapters (Post-C4)"
        style={{
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
          marginBottom: 18, padding: '8px 12px', borderRadius: 6,
          background: 'rgba(15,24,37,0.65)', border: '1px solid rgba(255,255,255,0.42)',
        }}
      >
        <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: textColors.secondary }}>
          Post-C4 Compile Adapters
        </span>
        <button type="button" onClick={handleDownloadTasksCsv} style={BTN}>
          ↓ Tasks CSV (OWASP-safe)
        </button>
        <button type="button" onClick={handleDownloadTasksJson} style={BTN}>
          ↓ Task Manifest JSON
        </button>
      </div>

      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: textColors.secondary, marginBottom: 8 }}>
        Live Campaign Brief · formatVersion {handoff.formatVersion}
      </p>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: textColors.heading, margin: '0 0 12px' }}>
        {handoff.projectTitle}
      </h1>

      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center',
        padding: '14px 18px', borderRadius: 8, background: '#0f1825',
        border: '1px solid rgba(255,255,255,0.42)', marginBottom: 28,
      }}>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 4,
          color: accentText(launchColor), border: `1px solid ${launchColor}55`, background: `${launchColor}18`,
        }}>
          ⚡ {LAUNCH_READINESS_LABELS[handoff.launch.level]}
        </span>
        <span style={{ fontSize: 12, color: '#cbd5e1' }}>{handoff.launch.summary}</span>
        <span style={{ fontSize: 11, color: textColors.secondary, marginLeft: 'auto' }}>
          Checklist {handoff.progress.doneChecklist}/{handoff.progress.totalChecklist} · Tests {handoff.progress.doneTests}/{handoff.progress.totalTests}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {handoff.beats.map((beat, idx) => (
          <section
            key={beat.id}
            style={{
              padding: '18px 20px', borderRadius: 8,
              background: '#0f1825', border: '1px solid rgba(255,255,255,0.42)',
              display: 'flex', flexDirection: 'column', gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: textColors.secondary }}>#{idx + 1}</span>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: textColors.heading, margin: 0 }}>
                {beat.title}
              </h2>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
                {humanizeFrameType(beat.type)} · {humanizeBeatStatus(beat.status)}
              </span>
            </div>
            <p style={{ fontSize: 13, color: '#cbd5e1', margin: 0, lineHeight: 1.55 }}>{beat.summary}</p>
            {beat.objective && (
              <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>
                <strong>Objective:</strong> {beat.objective}
              </p>
            )}
            {beat.implementationChecklist.length > 0 && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: textColors.secondary, marginBottom: 4 }}>
                  Implementation Checklist
                </div>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {beat.implementationChecklist.map((item, i) => {
                    const done = beat.checklistProgress[String(i)] === true;
                    return (
                      <li key={i} style={{ fontSize: 12, color: done ? '#86efac' : '#94a3b8' }}>
                        {done ? '☑' : '☐'} {item}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {beat.testCriteria.length > 0 && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: textColors.secondary, marginBottom: 4 }}>
                  Test Criteria
                </div>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {beat.testCriteria.map((item, i) => {
                    const done = beat.testCriteriaProgress[String(i)] === true;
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
        ))}
      </div>
    </div>
  );
}

const BTN: React.CSSProperties = {
  fontSize: 12, fontWeight: 700, padding: '8px 14px', borderRadius: 6,
  background: 'transparent', color: '#cbd5e1',
  border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer',
};

const BTN_PRIMARY: React.CSSProperties = {
  ...BTN,
  background: '#1e293b', color: '#f1f5f9',
};

export default function MarketingProjectHandoffPage() {
  return (
    <ErrorBoundary>
      <MarketingProjectHandoffInner />
    </ErrorBoundary>
  );
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SCREENPLAY_TEMPLATES,
  TABLE_READ_LEVEL_LABELS,
  createScreenplayProject,
  getScreenplayTableReadSignals,
  screenplayColors,
  type ScreenplayStoryboardProject,
  type ScreenplayTemplateId,
} from '@storyboard-os/screenplay-domain';
import {
  accentText,
  BrandMark,
  CorruptStoreRecovery,
  ErrorBoundary,
} from '@storyboard-os/app-shell';
import { textColors } from '@storyboard-os/core';
import {
  deleteScreenplayProjectAsync,
  downloadRawScreenplayStoreBlobAsync,
  downloadScreenplayProjectPack,
  getLastScreenplayReadWarning,
  hydrateScreenplayStore,
  importScreenplayProjectPack,
  listScreenplayProjects,
  onScreenplayExternalChange,
  saveScreenplayProjectAsync,
} from '../../lib/projectStorage';

function ScreenplayProjectListInner() {
  const [projects, setProjects] = useState<ScreenplayStoryboardProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [storeUnreadable, setStoreUnreadable] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [templateId, setTemplateId] = useState<ScreenplayTemplateId>('three_act_feature');
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const syncFromStore = useCallback(() => {
    if (getLastScreenplayReadWarning()?.code === 'STORE_UNREADABLE') {
      setStoreUnreadable(true);
    } else {
      setStoreUnreadable(false);
      setProjects(listScreenplayProjects());
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void hydrateScreenplayStore().then(() => {
      if (cancelled) return;
      syncFromStore();
      setLoading(false);
    });
    const unsubscribe = onScreenplayExternalChange(() => {
      if (cancelled) return;
      syncFromStore();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [syncFromStore]);

  async function handleCreate(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanTitle = title.trim() || 'Untitled Screenplay';
    const created = createScreenplayProject({
      title: cleanTitle,
      description: description.trim() || undefined,
      templateId,
    });
    const res = await saveScreenplayProjectAsync(created);
    if (!res.ok) {
      setFeedback({ text: res.message, tone: 'error' });
      return;
    }
    window.location.href = `/projects/board?id=${encodeURIComponent(created.id)}`;
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importScreenplayProjectPack(text);
      if (!result.ok) {
        setFeedback({
          text:
            result.warning.code === 'HANDOFF_NOT_PROJECT_PACK'
              ? 'That file is a one-way Screenplay Handoff export, not an editable .storyboard.json Project Pack.'
              : result.warning.code === 'PATCH_PROPOSAL_REQUIRES_REVIEW'
                ? 'That file is a .storyboard-patch.json Contrastive Patch Proposal — open your script board and click "Review Patch".'
                : result.warning.message,
          tone: 'error',
        });
        return;
      }
      setProjects(listScreenplayProjects());
      setFeedback({
        text: `Imported "${result.project.title}"${result.renamed ? ' (renamed on ID conflict)' : ''}.`,
        tone: 'ok',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Failed to read selected file.',
        tone: 'error',
      });
    }
  }

  async function handleDelete(project: ScreenplayStoryboardProject, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(`Delete “${project.title}”? This cannot be undone.`);
    if (!ok) return;
    const res = await deleteScreenplayProjectAsync(project.id);
    if (!res.ok) {
      setFeedback({ text: res.message, tone: 'error' });
      return;
    }
    setFeedback(null);
    setProjects(listScreenplayProjects());
  }

  if (storeUnreadable) {
    return (
      <CorruptStoreRecovery
        onDownloadRawBlob={downloadRawScreenplayStoreBlobAsync}
        title="Saved screenplay store could not be read"
        backHref="/"
        backLabel="← Home"
      />
    );
  }

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: '32px 24px 64px', color: textColors.heading }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28, flexWrap: 'wrap' }}>
        <BrandMark accent={screenplayColors.amber} homeHref="/" />
        <h1 style={{ margin: 0, fontSize: 24 }}>Screenplay Projects</h1>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
          <a href="/templates" style={LINK_BTN}>Templates</a>
          <a href="/scenes/screenplay-01" style={LINK_BTN}>Demo: Harbour Ledger</a>
          <button type="button" onClick={() => fileRef.current?.click()} style={ACCENT_BTN}>
            Import .storyboard.json
          </button>
          <input ref={fileRef} type="file" accept=".json,.storyboard.json" onChange={handleImport} style={{ display: 'none' }} />
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          style={{
            marginBottom: 18,
            padding: '10px 14px',
            borderRadius: 6,
            fontSize: 13,
            background: feedback.tone === 'error' ? 'rgba(239,68,68,0.14)' : 'rgba(34,197,94,0.14)',
            border: feedback.tone === 'error' ? '1px solid rgba(239,68,68,0.4)' : '1px solid rgba(34,197,94,0.4)',
            color: '#f8fafc',
          }}
        >
          {feedback.text}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        style={{
          padding: 18,
          borderRadius: 8,
          background: 'rgba(15,24,42,0.85)',
          border: '1px solid rgba(255,255,255,0.42)',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr auto',
          gap: 10,
          alignItems: 'end',
          marginBottom: 28,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, color: textColors.secondary }}>
          Screenplay Title
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. The Harbour Ledger"
            style={INPUT}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, color: textColors.secondary }}>
          Starting Gold Template
          <select
            value={templateId}
            onChange={e => setTemplateId(e.target.value as ScreenplayTemplateId)}
            style={INPUT}
          >
            {SCREENPLAY_TEMPLATES.map(t => (
              <option key={t.id} value={t.id}>{t.name} ({t.frameCount} beats)</option>
            ))}
          </select>
        </label>
        <button type="submit" style={PRIMARY_BTN}>+ New Script</button>
        <label style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, color: textColors.secondary }}>
          Logline / Description (optional)
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="One-sentence logline…"
            style={INPUT}
          />
        </label>
      </form>

      {loading ? (
        <p style={{ color: textColors.secondary }}>Loading saved scripts…</p>
      ) : projects.length === 0 ? (
        <div
          style={{
            padding: 28,
            borderRadius: 8,
            border: '1px dashed rgba(255,255,255,0.42)',
            textAlign: 'center',
            color: textColors.secondary,
            fontSize: 13,
          }}
        >
          No local screenplay projects yet. Create one from a Gold template above or import a <code>.storyboard.json</code> Project Pack.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {projects.map(proj => {
            const tr = getScreenplayTableReadSignals(proj.storyboard);
            const badgeColor =
              tr.level === 'ready'
                ? screenplayColors.ready
                : tr.level === 'blocked'
                  ? screenplayColors.blocked
                  : screenplayColors.partial;
            return (
              <div
                key={proj.id}
                style={{
                  padding: 16,
                  borderRadius: 8,
                  background: 'rgba(15,24,42,0.8)',
                  border: '1px solid rgba(255,255,255,0.42)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 15 }}>{proj.title}</strong>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        color: accentText(badgeColor),
                        padding: '2px 6px',
                        borderRadius: 4,
                        border: `1px solid ${badgeColor}55`,
                      }}
                    >
                      {TABLE_READ_LEVEL_LABELS[tr.level]}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: textColors.secondary, marginTop: 4 }}>
                    {proj.storyboard.frames.length} beats · {tr.formattedLength} (~{tr.estimatedRuntimeMinutes} min)
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a href={`/projects/board?id=${encodeURIComponent(proj.id)}`} style={PRIMARY_BTN}>Open Board</a>
                  <a href={`/projects/handoff?id=${encodeURIComponent(proj.id)}`} style={LINK_BTN}>Compile / Handoff</a>
                  <button
                    type="button"
                    onClick={() => downloadScreenplayProjectPack(proj)}
                    aria-label={`Export Project Pack for ${proj.title}`}
                    style={LINK_BTN}
                  >
                    Export Pack
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { void handleDelete(proj, e); }}
                    aria-label={`Delete project ${proj.title}`}
                    style={{ ...LINK_BTN, color: '#fca5a5', borderColor: 'rgba(239,68,68,0.35)' }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const INPUT: React.CSSProperties = {
  background: '#0b1120',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 5,
  color: '#f1f5f9',
  fontSize: 13,
  padding: '7px 10px',
  fontFamily: 'inherit',
};

const LINK_BTN: React.CSSProperties = {
  background: 'rgba(15,24,42,0.9)',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 5,
  color: '#e2e8f0',
  fontSize: 12,
  fontWeight: 700,
  padding: '6px 10px',
  textDecoration: 'none',
  cursor: 'pointer',
};

const ACCENT_BTN: React.CSSProperties = {
  ...LINK_BTN,
  background: 'rgba(139,92,246,0.16)',
  border: '1px solid rgba(139,92,246,0.45)',
  color: '#ddd6fe',
};

const PRIMARY_BTN: React.CSSProperties = {
  background: screenplayColors.amber,
  border: 'none',
  borderRadius: 5,
  color: '#0b1120',
  fontSize: 12,
  fontWeight: 800,
  padding: '7px 12px',
  textDecoration: 'none',
  cursor: 'pointer',
};

export default function ScreenplayProjectList() {
  return (
    <ErrorBoundary>
      <ScreenplayProjectListInner />
    </ErrorBoundary>
  );
}

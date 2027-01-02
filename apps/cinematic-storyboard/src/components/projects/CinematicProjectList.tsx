// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / CinematicProjectList.tsx ─────────────────────────
//
// Browser CRUD list for multi-sequence Cinematic projects & custom reels
// (/projects), backed by @storyboard-os/storage ('cinematic-sb').
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef, useState } from 'react';
import {
  CINEMATIC_TEMPLATES,
  createCinematicProject,
  getOrderedReelSequences,
  getSequenceProductionSignals,
  type CinematicStoryboardProject,
  type CinematicTemplateId,
} from '@storyboard-os/cinematic-domain';
import {
  hydrateCinematicStore,
  listCinematicProjects,
  saveCinematicProjectAsync,
  deleteCinematicProjectAsync,
  getLastCinematicReadWarning,
  onCinematicExternalChange,
  downloadCinematicProjectPack,
  importCinematicProjectPack,
  downloadRawCinematicStoreBlobAsync,
  type ReadWarning,
} from '../../lib/projectStorage';
import { accentText, ErrorBoundary } from '@storyboard-os/app-shell';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function warningTitle(warning: ReadWarning): string {
  switch (warning.code) {
    case 'STORE_UNREADABLE':
      return 'Saved cinematic projects could not be read';
    case 'NEWER_SCHEMA':
      return 'Projects saved by a newer version';
    case 'RECORDS_DROPPED':
      return `${warning.dropped} saved ${warning.dropped === 1 ? 'project' : 'projects'} skipped`;
    case 'HANDOFF_NOT_PROJECT_PACK':
      return 'Production Brief cannot be imported as a Project Pack';
    case 'PATCH_PROPOSAL_REQUIRES_REVIEW':
      return 'Patch proposal must be reviewed on the sequence board';
    default: {
      const _exhaustive: never = warning.code;
      void _exhaustive;
      return 'Saved projects need attention';
    }
  }
}

function projectHealthColor(project: CinematicStoryboardProject): { label: string; color: string } {
  let worst: 'green' | 'yellow' | 'red' = 'green';
  for (const seq of project.storyboards) {
    const h = getSequenceProductionSignals(seq).health;
    if (h === 'red') {
      worst = 'red';
      break;
    }
    if (h === 'yellow') worst = 'yellow';
  }
  if (worst === 'red') return { label: 'BLOCKED', color: '#fca5a5' };
  if (worst === 'yellow') return { label: 'AT RISK', color: '#EAB308' };
  return { label: 'HEALTHY', color: '#22C55E' };
}

function CinematicProjectListInner() {
  const [projects, setProjects] = useState<CinematicStoryboardProject[]>([]);
  const [readWarning, setReadWarning] = useState<ReadWarning | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [templateId, setTemplateId] = useState<CinematicTemplateId>('trailer_flow');
  const [creating, setCreating] = useState(false);
  const [actionErrorTitle, setActionErrorTitle] = useState('Action failed');
  const [actionError, setActionError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [storeCorruptWrite, setStoreCorruptWrite] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function refresh() {
    setProjects(listCinematicProjects());
    setReadWarning(getLastCinematicReadWarning());
  }

  useEffect(() => {
    let cancelled = false;
    void hydrateCinematicStore().then(() => {
      if (cancelled) return;
      refresh();
      setLoaded(true);
    });
    const unsubscribe = onCinematicExternalChange(() => {
      if (cancelled) return;
      refresh();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const createDisabled = readWarning?.code === 'STORE_UNREADABLE' || storeCorruptWrite;

  async function handleCreate(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newTitle.trim()) {
      setActionErrorTitle('Project title required');
      setActionError('Enter a name for the new cinematic project.');
      return;
    }
    setCreating(true);
    const project = createCinematicProject({
      title: newTitle.trim(),
      description: newDesc.trim() || undefined,
      templateId,
    });
    const res = await saveCinematicProjectAsync(project);
    if (!res.ok) {
      setCreating(false);
      setActionErrorTitle('Could not save project');
      setActionError(res.message);
      if (res.code === 'STORE_CORRUPT') setStoreCorruptWrite(true);
      return;
    }
    window.location.href = `/projects/board?id=${project.id}&seq=${project.reelSequenceIds[0]}`;
  }

  async function handleDelete(project: CinematicStoryboardProject, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(`Delete “${project.title}” and all ${project.storyboards.length} sequence(s)? This cannot be undone.`);
    if (!ok) return;
    const res = await deleteCinematicProjectAsync(project.id);
    if (!res.ok) {
      setActionErrorTitle('Could not delete project');
      setActionError(res.message);
      setImportNotice(null);
      if (res.code === 'STORE_CORRUPT') setStoreCorruptWrite(true);
      return;
    }
    setActionError(null);
    setImportNotice(null);
    setStoreCorruptWrite(false);
    refresh();
  }

  function handleExportPack(project: CinematicStoryboardProject, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = downloadCinematicProjectPack(project);
    if (!ok) {
      setActionErrorTitle('Could not export Project Pack');
      setActionError('Browser download API is unavailable in this environment.');
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setActionErrorTitle('Could not read file');
      setActionError('The selected file could not be read.');
      setImportNotice(null);
      return;
    }

    const res = await importCinematicProjectPack(text);
    if (!res.ok) {
      setActionErrorTitle(warningTitle(res.warning));
      setActionError(res.warning.message);
      setImportNotice(null);
      if (res.writeResult && !res.writeResult.ok && res.writeResult.code === 'STORE_CORRUPT') {
        setStoreCorruptWrite(true);
      }
      return;
    }
    setActionError(null);
    setStoreCorruptWrite(false);
    const suffix = res.renamed ? ' (saved as a copy to preserve existing project ID)' : '';
    setImportNotice(`Imported “${res.project.title}” (${res.project.storyboards.length} sequence(s))${suffix}`);
    refresh();
  }

  if (!loaded) {
    return <div style={{ color: '#94a3b8', padding: 40, fontSize: 14 }}>Loading…</div>;
  }

  return (
    <div style={styles.root}>
      {readWarning && (
        <div role="alert" style={styles.warning}>
          <span style={styles.warningTitle}>{warningTitle(readWarning)}</span>
          <span style={styles.bodyText}>{readWarning.message}</span>
          {readWarning.code === 'STORE_UNREADABLE' && (
            <button
              type="button"
              onClick={() => { void downloadRawCinematicStoreBlobAsync(); }}
              style={styles.rawBtn}
            >
              Download raw storage blob
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div role="alert" style={styles.error}>
          <span style={styles.errorTitle}>{actionErrorTitle}</span>
          <span style={styles.bodyText}>{actionError}</span>
        </div>
      )}

      {importNotice && (
        <div role="status" style={styles.notice}>
          <span style={styles.noticeTitle}>Project Pack imported</span>
          <span style={styles.bodyText}>{importNotice}</span>
        </div>
      )}

      <div style={styles.header}>
        <div>
          <p style={styles.sectionLabel}>Cinematic Authoring · Multi-Sequence &amp; Reels (`cinematic-sb`)</p>
          <h1 style={styles.heading}>Your Cinematic Projects</h1>
        </div>
        <div style={styles.headerActions}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.storyboard.json,application/json"
            onChange={handleFileSelected}
            style={{ display: 'none' }}
            aria-hidden="true"
            tabIndex={-1}
          />
          <button
            type="button"
            disabled={createDisabled}
            onClick={() => fileInputRef.current?.click()}
            style={createDisabled ? styles.btnDisabled : styles.secondaryBtn}
            title="Import a Cinematic Project Pack (.storyboard.json)"
          >
            Import Pack
          </button>
          <button
            type="button"
            disabled={createDisabled}
            onClick={() => setShowCreate((v) => !v)}
            style={createDisabled ? styles.btnDisabled : styles.primaryBtn}
          >
            {showCreate ? 'Close Form' : '+ New Project'}
          </button>
        </div>
      </div>

      {showCreate && !createDisabled && (
        <form onSubmit={handleCreate} style={styles.createForm}>
          <div style={styles.formRow}>
            <label style={styles.label}>
              <span>Project / Reel Title *</span>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Launch Trailer & Reveal Reel"
                required
                autoFocus
                style={styles.input}
              />
            </label>
            <label style={styles.label}>
              <span>Starting Sequence Template</span>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value as CinematicTemplateId)}
                style={styles.input}
              >
                {CINEMATIC_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.frameCount} shots)
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label style={styles.label}>
            <span>Description (optional)</span>
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Add more sequences and assemble reel order inside the board"
              style={styles.input}
            />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" onClick={() => setShowCreate(false)} style={styles.secondaryBtn}>
              Cancel
            </button>
            <button type="submit" disabled={creating} style={styles.primaryBtn}>
              {creating ? 'Creating…' : 'Create & Open Sequence →'}
            </button>
          </div>
        </form>
      )}

      {projects.length === 0 ? (
        <div style={styles.empty}>
          <p style={styles.emptyTitle}>
            {createDisabled ? 'Cinematic storage is corrupt' : 'No cinematic projects yet'}
          </p>
          <p style={styles.emptySub}>
            {createDisabled
              ? 'Download the raw storage blob above, clear site data for this origin, and reload.'
              : 'Create a project from Trailer Flow, Cutscene Sequence, or Explainer Video, add multiple sequences into a custom reel, edit camera/VFX/audio specs inline, and export formatVersion 3 briefs — stored locally in IndexedDB.'}
          </p>
          {!createDisabled && (
            <button type="button" onClick={() => setShowCreate(true)} style={styles.primaryBtn}>
              + New Project
            </button>
          )}
        </div>
      ) : (
        <div style={styles.list}>
          {projects.map((project) => {
            const ordered = getOrderedReelSequences(project);
            const totalShots = ordered.reduce((sum, s) => sum + s.frames.length, 0);
            const health = projectHealthColor(project);
            const firstSeqId = ordered[0]?.id ?? project.storyboards[0]?.id ?? '';

            return (
              <div key={project.id} style={styles.card}>
                <a href={`/projects/board?id=${project.id}&seq=${firstSeqId}`} style={styles.cardLink}>
                  <div style={styles.cardMain}>
                    <span style={styles.cardTitle}>{project.title}</span>
                    {project.description && (
                      <span style={styles.cardDesc}>{project.description}</span>
                    )}
                    <span style={styles.reelLine}>
                      Reel ({ordered.length}): {ordered.map((s) => s.title).join(' → ')}
                    </span>
                  </div>
                  <div style={styles.cardMeta}>
                    <span
                      style={{
                        ...styles.badge,
                        color: accentText(health.color),
                        borderColor: `${health.color}55`,
                        background: `${health.color}18`,
                      }}
                    >
                      {health.label}
                    </span>
                    <span style={styles.metaDetail}>
                      {ordered.length} {ordered.length === 1 ? 'seq' : 'seqs'} · {totalShots} shots · Updated {formatDate(project.updatedAt)}
                    </span>
                  </div>
                  <span style={styles.arrow}>→</span>
                </a>
                <button
                  type="button"
                  onClick={(e) => handleExportPack(project, e)}
                  style={styles.exportBtn}
                  aria-label={`Export Project Pack for ${project.title}`}
                >
                  Export Pack
                </button>
                <button
                  type="button"
                  onClick={(e) => { void handleDelete(project, e); }}
                  style={styles.deleteBtn}
                  aria-label={`Delete project ${project.title}`}
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div style={styles.footerLinks}>
        <a href="/" style={styles.link}>← Back to Reference Reel &amp; Sequences (SSG)</a>
      </div>
    </div>
  );
}

export default function CinematicProjectList() {
  return (
    <ErrorBoundary>
      <CinematicProjectListInner />
    </ErrorBoundary>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: { maxWidth: 880, margin: '0 auto', padding: '40px 24px 80px' },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 32 },
  headerActions: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  sectionLabel: { fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#94a3b8', marginBottom: 8 },
  heading: { fontSize: 28, fontWeight: 800, color: '#f1f5f9', margin: 0 },
  primaryBtn: { fontSize: 12, fontWeight: 700, padding: '8px 16px', borderRadius: 6, background: '#1e293b', color: '#f1f5f9', border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer' },
  secondaryBtn: { fontSize: 12, fontWeight: 700, padding: '8px 14px', borderRadius: 6, background: 'transparent', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer' },
  btnDisabled: { fontSize: 12, fontWeight: 700, padding: '8px 14px', borderRadius: 6, background: '#0f172a', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.42)', cursor: 'not-allowed', opacity: 0.7 },
  createForm: { display: 'flex', flexDirection: 'column', gap: 14, padding: 20, marginBottom: 28, borderRadius: 8, background: '#0f1825', border: '1px solid rgba(255,255,255,0.42)' },
  formRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  label: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' },
  input: { background: '#0b1120', border: '1px solid rgba(255,255,255,0.42)', borderRadius: 5, color: '#f1f5f9', fontSize: 13, padding: '8px 10px', fontFamily: 'inherit' },
  warning: { display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 16px', marginBottom: 20, background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: 8 },
  warningTitle: { fontSize: 12, fontWeight: 700, color: '#fdba74' },
  rawBtn: { alignSelf: 'flex-start', marginTop: 4, fontSize: 11, fontWeight: 700, padding: '6px 12px', borderRadius: 4, background: 'transparent', color: '#fdba74', border: '1px solid rgba(249,115,22,0.4)', cursor: 'pointer' },
  error: { display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 16px', marginBottom: 20, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8 },
  errorTitle: { fontSize: 12, fontWeight: 700, color: '#fca5a5' },
  notice: { display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 16px', marginBottom: 20, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8 },
  noticeTitle: { fontSize: 12, fontWeight: 700, color: '#86efac' },
  bodyText: { fontSize: 12, color: '#94a3b8', lineHeight: 1.5 },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '72px 24px', textAlign: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: 700, color: '#f1f5f9', margin: 0 },
  emptySub: { fontSize: 13, color: '#94a3b8', maxWidth: 520, lineHeight: 1.6, margin: 0 },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  card: { display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', background: '#0f1825', border: '1px solid rgba(255,255,255,0.42)', borderRadius: 8 },
  cardLink: { flex: 1, display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none', minWidth: 0 },
  cardMain: { flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
  cardTitle: { fontSize: 15, fontWeight: 700, color: '#f1f5f9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cardDesc: { fontSize: 12, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  reelLine: { fontSize: 11, color: '#60a5fa', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cardMeta: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' },
  badge: { fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, border: '1px solid', letterSpacing: '0.06em' },
  metaDetail: { fontSize: 11, color: '#94a3b8' },
  arrow: { fontSize: 14, color: '#94a3b8', flexShrink: 0 },
  exportBtn: { flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '6px 10px', borderRadius: 4, background: 'transparent', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.35)', cursor: 'pointer' },
  deleteBtn: { flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '6px 10px', borderRadius: 4, background: 'transparent', color: '#f87171', border: '1px solid rgba(248,113,113,0.35)', cursor: 'pointer' },
  footerLinks: { marginTop: 32, paddingTop: 20, borderTop: '1px solid rgba(255,255,255,0.42)' },
  link: { fontSize: 12, color: '#94a3b8', textDecoration: 'none' },
};

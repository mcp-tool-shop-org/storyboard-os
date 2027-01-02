// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / MarketingProjectList.tsx ─────────────────────────
//
// Browser CRUD project list for Marketing campaigns (/projects).
// Backed by @storyboard-os/storage IndexedDB database 'marketing-sb'.
// Supports:
//   - Creating new campaigns from the 3 Gold Marketing templates
//   - Opening authored campaign boards (/projects/board?id=...)
//   - Exporting & importing lossless Project Packs (.storyboard.json)
//   - Rejecting downstream formatVersion handoff JSONs with a clear notice
//   - Deleting projects with explicit confirmation
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef, useState } from 'react';
import {
  MARKETING_TEMPLATES,
  createCampaignProject,
  getCampaignLaunchReadiness,
  LAUNCH_READINESS_LABELS,
  type MarketingStoryboardProject,
  type MarketingTemplateId,
} from '@storyboard-os/marketing-domain';
import { statusColors, textColors } from '@storyboard-os/core';
import {
  hydrateMarketingStore,
  listMarketingProjects,
  saveMarketingProjectAsync,
  deleteMarketingProjectAsync,
  getLastMarketingReadWarning,
  onMarketingExternalChange,
  downloadMarketingProjectPack,
  importMarketingProjectPack,
  downloadRawMarketingStoreBlobAsync,
  type ReadWarning,
} from '../../lib/projectStorage';
import { accentText, ErrorBoundary } from '@storyboard-os/app-shell';

const TEMPLATE_LABELS: Record<string, string> = {
  product_launch: 'Product Launch',
  campaign_funnel: 'Campaign Funnel',
  content_to_conversion: 'Content to Conversion',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function warningTitle(warning: ReadWarning): string {
  switch (warning.code) {
    case 'STORE_UNREADABLE':
      return 'Saved campaigns could not be read';
    case 'NEWER_SCHEMA':
      return 'Campaigns saved by a newer version';
    case 'RECORDS_DROPPED':
      return `${warning.dropped} saved ${warning.dropped === 1 ? 'campaign' : 'campaigns'} skipped`;
    case 'HANDOFF_NOT_PROJECT_PACK':
      return 'Handoff export cannot be imported as a Project Pack';
    case 'PATCH_PROPOSAL_REQUIRES_REVIEW':
      return 'Patch proposal must be reviewed on the campaign board';
    default: {
      const _exhaustive: never = warning.code;
      void _exhaustive;
      return 'Saved campaigns need attention';
    }
  }
}

function MarketingProjectListInner() {
  const [projects, setProjects] = useState<MarketingStoryboardProject[]>([]);
  const [readWarning, setReadWarning] = useState<ReadWarning | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [templateId, setTemplateId] = useState<MarketingTemplateId>('product_launch');
  const [creating, setCreating] = useState(false);
  const [actionErrorTitle, setActionErrorTitle] = useState('Action failed');
  const [actionError, setActionError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [storeCorruptWrite, setStoreCorruptWrite] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function refresh() {
    setProjects(listMarketingProjects());
    setReadWarning(getLastMarketingReadWarning());
  }

  useEffect(() => {
    let cancelled = false;
    void hydrateMarketingStore().then(() => {
      if (cancelled) return;
      refresh();
      setLoaded(true);
    });
    const unsubscribe = onMarketingExternalChange(() => {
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
      setActionErrorTitle('Campaign title required');
      setActionError('Enter a name for the new campaign project.');
      return;
    }
    setCreating(true);
    const project = createCampaignProject({
      title: newTitle.trim(),
      description: newDesc.trim() || undefined,
      templateId,
    });
    const res = await saveMarketingProjectAsync(project);
    if (!res.ok) {
      setCreating(false);
      setActionErrorTitle('Could not save campaign');
      setActionError(res.message);
      if (res.code === 'STORE_CORRUPT') setStoreCorruptWrite(true);
      return;
    }
    window.location.href = `/projects/board?id=${project.id}`;
  }

  async function handleDelete(project: MarketingStoryboardProject, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(`Delete “${project.title}”? This cannot be undone.`);
    if (!ok) return;
    const res = await deleteMarketingProjectAsync(project.id);
    if (!res.ok) {
      setActionErrorTitle('Could not delete campaign');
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

  function handleExportPack(project: MarketingStoryboardProject, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = downloadMarketingProjectPack(project);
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

    const res = await importMarketingProjectPack(text);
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
    setImportNotice(`Imported “${res.project.title}”${suffix}`);
    refresh();
  }

  if (!loaded) {
    return <div style={{ color: textColors.secondary, padding: 40, fontSize: 14 }}>Loading…</div>;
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
              onClick={() => { void downloadRawMarketingStoreBlobAsync(); }}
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
          <p style={styles.sectionLabel}>Marketing Authoring · Local IndexedDB (`marketing-sb`)</p>
          <h1 style={styles.heading}>Your Campaign Projects</h1>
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
            title="Import a Marketing Project Pack (.storyboard.json)"
          >
            Import Pack
          </button>
          <button
            type="button"
            disabled={createDisabled}
            onClick={() => setShowCreate((v) => !v)}
            style={createDisabled ? styles.btnDisabled : styles.primaryBtn}
          >
            {showCreate ? 'Close Form' : '+ New Campaign'}
          </button>
        </div>
      </div>

      {showCreate && !createDisabled && (
        <form onSubmit={handleCreate} style={styles.createForm}>
          <div style={styles.formRow}>
            <label style={styles.label}>
              <span>Campaign Title *</span>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Q1 Developer Launch"
                required
                autoFocus
                style={styles.input}
              />
            </label>
            <label style={styles.label}>
              <span>Gold Template</span>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value as MarketingTemplateId)}
                style={styles.input}
              >
                {MARKETING_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.frameCount} beats)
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
              placeholder="Target launch goal or quarter"
              style={styles.input}
            />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" onClick={() => setShowCreate(false)} style={styles.secondaryBtn}>
              Cancel
            </button>
            <button type="submit" disabled={creating} style={styles.primaryBtn}>
              {creating ? 'Creating…' : 'Create & Open Board →'}
            </button>
          </div>
        </form>
      )}

      {projects.length === 0 ? (
        <div style={styles.empty}>
          <p style={styles.emptyTitle}>
            {createDisabled ? 'Campaign storage is corrupt' : 'No campaign projects yet'}
          </p>
          <p style={styles.emptySub}>
            {createDisabled
              ? 'Download the raw storage blob above, clear site data for this origin, and reload.'
              : 'Create a campaign from one of the three Gold Marketing templates (Product Launch, Campaign Funnel, Content to Conversion) or import a .storyboard.json Project Pack. Saved locally in this browser.'}
          </p>
          {!createDisabled && (
            <button type="button" onClick={() => setShowCreate(true)} style={styles.primaryBtn}>
              + New Campaign
            </button>
          )}
        </div>
      ) : (
        <div style={styles.list}>
          {projects.map((project) => {
            const templateLabel = project.sourceTemplateId
              ? (TEMPLATE_LABELS[project.sourceTemplateId] ?? project.sourceTemplateId)
              : 'Custom';
            const readiness = getCampaignLaunchReadiness(project.storyboard);
            const badgeColor =
              readiness.level === 'ready'
                ? statusColors.spec
                : readiness.level === 'at_risk'
                  ? statusColors.partial
                  : readiness.level === 'blocked'
                    ? statusColors.blocked
                    : statusColors.draft;

            return (
              <div key={project.id} style={styles.card}>
                <a href={`/projects/board?id=${project.id}`} style={styles.cardLink}>
                  <div style={styles.cardMain}>
                    <span style={styles.cardTitle}>{project.title}</span>
                    {project.description && (
                      <span style={styles.cardDesc}>{project.description}</span>
                    )}
                  </div>
                  <div style={styles.cardMeta}>
                    <span
                      style={{
                        ...styles.badge,
                        color: accentText(badgeColor),
                        borderColor: `${badgeColor}55`,
                        background: `${badgeColor}18`,
                      }}
                    >
                      {LAUNCH_READINESS_LABELS[readiness.level]}
                    </span>
                    <span style={styles.templateBadge}>{templateLabel}</span>
                    <span style={styles.metaDetail}>
                      {project.storyboard.frames.length} beats · Updated {formatDate(project.updatedAt)}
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
                  aria-label={`Delete campaign ${project.title}`}
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div style={styles.footerLinks}>
        <a href="/" style={styles.link}>← Back to Reference Campaigns (SSG)</a>
      </div>
    </div>
  );
}

export default function MarketingProjectList() {
  return (
    <ErrorBoundary>
      <MarketingProjectListInner />
    </ErrorBoundary>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: { maxWidth: 860, margin: '0 auto', padding: '40px 24px 80px' },
  header: {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
    gap: 16, flexWrap: 'wrap', marginBottom: 32,
  },
  headerActions: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  sectionLabel: {
    fontSize: 10, fontWeight: 700, letterSpacing: '0.14em',
    textTransform: 'uppercase', color: textColors.secondary, marginBottom: 8,
  },
  heading: { fontSize: 28, fontWeight: 800, color: textColors.heading, margin: 0 },
  primaryBtn: {
    fontSize: 12, fontWeight: 700, padding: '8px 16px', borderRadius: 6,
    background: '#1e293b', color: '#f1f5f9',
    border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer',
  },
  secondaryBtn: {
    fontSize: 12, fontWeight: 700, padding: '8px 14px', borderRadius: 6,
    background: 'transparent', color: '#cbd5e1',
    border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer',
  },
  btnDisabled: {
    fontSize: 12, fontWeight: 700, padding: '8px 14px', borderRadius: 6,
    background: '#0f172a', color: '#94a3b8',
    border: '1px solid rgba(255,255,255,0.42)', cursor: 'not-allowed', opacity: 0.7,
  },
  createForm: {
    display: 'flex', flexDirection: 'column', gap: 14,
    padding: 20, marginBottom: 28, borderRadius: 8,
    background: '#0f1825', border: '1px solid rgba(255,255,255,0.42)',
  },
  formRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  label: {
    display: 'flex', flexDirection: 'column', gap: 6,
    fontSize: 11, fontWeight: 700, color: textColors.secondary, textTransform: 'uppercase', letterSpacing: '0.06em',
  },
  input: {
    background: '#0b1120', border: '1px solid rgba(255,255,255,0.42)',
    borderRadius: 5, color: '#f1f5f9', fontSize: 13, padding: '8px 10px', fontFamily: 'inherit',
  },
  warning: {
    display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 16px', marginBottom: 20,
    background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: 8,
  },
  warningTitle: { fontSize: 12, fontWeight: 700, color: '#fdba74' },
  rawBtn: {
    alignSelf: 'flex-start', marginTop: 4, fontSize: 11, fontWeight: 700,
    padding: '6px 12px', borderRadius: 4, background: 'transparent', color: '#fdba74',
    border: '1px solid rgba(249,115,22,0.4)', cursor: 'pointer',
  },
  error: {
    display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 16px', marginBottom: 20,
    background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8,
  },
  errorTitle: { fontSize: 12, fontWeight: 700, color: '#fca5a5' },
  notice: {
    display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 16px', marginBottom: 20,
    background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8,
  },
  noticeTitle: { fontSize: 12, fontWeight: 700, color: '#86efac' },
  bodyText: { fontSize: 12, color: '#94a3b8', lineHeight: 1.5 },
  empty: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
    padding: '72px 24px', textAlign: 'center',
  },
  emptyTitle: { fontSize: 20, fontWeight: 700, color: textColors.heading, margin: 0 },
  emptySub: { fontSize: 13, color: textColors.secondary, maxWidth: 500, lineHeight: 1.6, margin: 0 },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  card: {
    display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px',
    background: '#0f1825', border: '1px solid rgba(255,255,255,0.42)', borderRadius: 8,
  },
  cardLink: {
    flex: 1, display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none', minWidth: 0,
  },
  cardMain: { flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
  cardTitle: { fontSize: 15, fontWeight: 700, color: textColors.heading, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cardDesc: { fontSize: 12, color: textColors.secondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cardMeta: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' },
  badge: { fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, border: '1px solid', letterSpacing: '0.06em' },
  templateBadge: {
    fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
    color: '#22C55E', padding: '3px 8px', borderRadius: 3,
    background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)',
  },
  metaDetail: { fontSize: 11, color: textColors.secondary },
  arrow: { fontSize: 14, color: textColors.secondary, flexShrink: 0 },
  exportBtn: {
    flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '6px 10px', borderRadius: 4,
    background: 'transparent', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.35)', cursor: 'pointer',
  },
  deleteBtn: {
    flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '6px 10px', borderRadius: 4,
    background: 'transparent', color: '#f87171', border: '1px solid rgba(248,113,113,0.35)', cursor: 'pointer',
  },
  footerLinks: { marginTop: 32, paddingTop: 20, borderTop: '1px solid rgba(255,255,255,0.42)' },
  link: { fontSize: 12, color: '#94a3b8', textDecoration: 'none' },
};

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import React, { useEffect, useRef, useState } from 'react';
import {
  hydrateProjectStore,
  listProjects,
  getLastReadWarning,
  onExternalChange,
  downloadRawStoreBlobAsync,
  downloadRpgProjectPack,
  importRpgProjectPack,
  deleteProjectAsync,
  type ReadWarning,
} from '../../lib/storyboard/projectStorage';
import { resolveProjectsEmptyCopy } from '../../lib/storyboard/projectListEmpty';
import type { RpgStoryboardProject } from '@storyboard-os/rpg-domain';
import { textColors } from '@storyboard-os/core';
import { ErrorBoundary } from '@storyboard-os/app-shell';

const TEMPLATE_LABELS: Record<string, string> = {
  quest_flow:    'Quest Flow',
  quest_branch:  'Quest Branch',
  cutscene_beat: 'Cutscene Beat',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function readWarningTitle(warning: ReadWarning): string {
  switch (warning.code) {
    case 'STORE_UNREADABLE':
      return 'Saved projects could not be read';
    case 'NEWER_SCHEMA': {
      const stripped = (warning.strippedFrameIds?.length ?? 0)
        + (warning.strippedConnectionIds?.length ?? 0);
      return stripped > 0
        ? `Projects saved by a newer version — ${stripped} beat(s)/link(s) hidden`
        : 'Projects saved by a newer version';
    }
    case 'RECORDS_DROPPED':
      return `${warning.dropped} saved ${warning.dropped === 1 ? 'project' : 'projects'} skipped`;
    case 'HANDOFF_NOT_PROJECT_PACK':
      return 'Handoff export cannot be imported as a Project Pack';
    case 'PATCH_PROPOSAL_REQUIRES_REVIEW':
      return 'Patch proposal must be reviewed on the project board';
    default: {
      const _exhaustive: never = warning.code;
      void _exhaustive;
      return 'Saved projects need attention';
    }
  }
}

async function handleDownloadRawBlob(): Promise<void> {
  const ok = await downloadRawStoreBlobAsync();
  if (!ok) {
    window.alert('No raw storage blob is present for this origin.');
  }
}

function ProjectListInner() {
  const [projects, setProjects] = useState<RpgStoryboardProject[]>([]);
  const [readWarning, setReadWarning] = useState<ReadWarning | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionErrorTitle, setActionErrorTitle] = useState('Action failed');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [storeCorruptWrite, setStoreCorruptWrite] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function refresh() {
    setProjects(listProjects());
    // AP-003: if corrupt records were skipped (or the whole store was
    // unreadable), say so — an unexplained shorter/empty list looks like
    // silent data loss even when the data is still sitting in storage.
    setReadWarning(getLastReadWarning());
  }

  useEffect(() => {
    let cancelled = false;
    void hydrateProjectStore().then(() => {
      if (cancelled) return;
      refresh();
      setLoaded(true);
    });
    const unsubscribe = onExternalChange(() => {
      if (cancelled) return;
      refresh();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  async function handleDelete(project: RpgStoryboardProject, e: React.MouseEvent) {
    // Card is an <a>; stop navigation when the delete control is used.
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(
      `Delete “${project.title}”? This cannot be undone.`,
    );
    if (!ok) return;
    const result = await deleteProjectAsync(project.id);
    if (!result.ok) {
      const prefix = result.code === 'QUOTA_EXCEEDED'
        ? 'Storage full — '
        : result.code === 'STORE_CORRUPT'
          ? 'Storage corrupt — '
          : 'Delete failed — ';
      setActionErrorTitle('Could not delete project');
      setActionError(`${prefix}${result.message}`);
      setImportNotice(null);
      if (result.code === 'STORE_CORRUPT') setStoreCorruptWrite(true);
      return;
    }
    setActionError(null);
    setImportNotice(null);
    setStoreCorruptWrite(false);
    refresh();
  }

  function handleExportPack(project: RpgStoryboardProject, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = downloadRpgProjectPack(project);
    if (!ok) {
      setActionErrorTitle('Could not export Project Pack');
      setActionError('Browser download API is unavailable in this environment.');
    }
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file triggers onChange again.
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

    const result = await importRpgProjectPack(text);
    if (!result.ok) {
      setActionErrorTitle(readWarningTitle(result.warning));
      setActionError(result.warning.message);
      setImportNotice(null);
      if (result.writeResult && !result.writeResult.ok && result.writeResult.code === 'STORE_CORRUPT') {
        setStoreCorruptWrite(true);
      }
      return;
    }

    setActionError(null);
    setStoreCorruptWrite(false);
    const suffix = result.renamed ? ' (saved as a copy to preserve existing project ID)' : '';
    const extraWarn = result.warning ? ` — ${result.warning.message}` : '';
    setImportNotice(`Imported “${result.project.title}”${suffix}${extraWarn}`);
    refresh();
  }

  if (!loaded) {
    return <div style={styles.loading}>Loading…</div>;
  }

  const emptyCopy = resolveProjectsEmptyCopy({
    projectCount: projects.length,
    readWarningCode: readWarning?.code ?? null,
    storeCorruptWrite,
  });
  const createDisabled = emptyCopy?.createDisabled === true
    || readWarning?.code === 'STORE_UNREADABLE'
    || storeCorruptWrite;

  return (
    <div style={styles.root}>

      {/* ── Storage read warning ── */}
      {readWarning && (
        <div role="alert" style={styles.readWarning}>
          <span style={styles.readWarningTitle}>
            {readWarningTitle(readWarning)}
          </span>
          <span style={styles.readWarningBody}>{readWarning.message}</span>
        </div>
      )}

      {/* ── Delete / import / write failure ── */}
      {actionError && (
        <div role="alert" style={styles.actionError}>
          <span style={styles.actionErrorTitle}>{actionErrorTitle}</span>
          <span style={styles.readWarningBody}>{actionError}</span>
        </div>
      )}

      {/* ── Import confirmation ── */}
      {importNotice && (
        <div role="status" style={styles.importNotice}>
          <span style={styles.importNoticeTitle}>Project Pack imported</span>
          <span style={styles.readWarningBody}>{importNotice}</span>
        </div>
      )}

      {/* ── Header ── */}
      <div style={styles.header}>
        <div>
          <p style={styles.sectionLabel}>RPG Authoring</p>
          <h1 style={styles.heading}>Your Projects</h1>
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
            onClick={handleImportClick}
            disabled={createDisabled}
            style={createDisabled ? styles.newBtnDisabled : styles.importBtn}
            title={
              createDisabled
                ? 'Import is disabled until browser storage is repaired'
                : 'Import an editable Project Pack (.storyboard.json)'
            }
          >
            Import Pack
          </button>
          {createDisabled ? (
            <span
              style={styles.newBtnDisabled}
              aria-disabled="true"
              title="Create is disabled until browser storage is repaired"
            >
              + New Project
            </span>
          ) : (
            <a href="/templates" style={styles.newBtn}>+ New Project</a>
          )}
        </div>
      </div>

      {/* ── Empty state (first-run vs corrupt recovery) ── */}
      {emptyCopy && (
        <div style={styles.empty} data-empty-kind={emptyCopy.kind}>
          <p style={styles.emptyTitle}>{emptyCopy.title}</p>
          <p style={styles.emptySub}>{emptyCopy.body}</p>
          {emptyCopy.offerRawDownload && (
            <button
              type="button"
              onClick={handleDownloadRawBlob}
              style={styles.emptyBtnSecondary}
            >
              Download raw storage blob
            </button>
          )}
          {emptyCopy.createDisabled ? null : (
            <a href="/templates" style={styles.emptyBtn}>Browse Templates →</a>
          )}
        </div>
      )}

      {/* ── Project cards ── */}
      {projects.length > 0 && (
        <div style={styles.list}>
          {projects.map(project => {
            const templateLabel = project.sourceTemplateId
              ? (TEMPLATE_LABELS[project.sourceTemplateId] ?? project.sourceTemplateId)
              : 'Custom';
            const frameCount = project.storyboard?.frames?.length ?? 0;
            const boardUrl = `/projects/board?id=${project.id}`;

            return (
              <div key={project.id} style={styles.card}>
                <a href={boardUrl} style={styles.cardLink}>
                  <div style={styles.cardMain}>
                    <span style={styles.cardTitle}>{project.title}</span>
                    {project.description && (
                      <span style={styles.cardDesc}>{project.description}</span>
                    )}
                  </div>
                  <div style={styles.cardMeta}>
                    <span style={styles.templateBadge}>{templateLabel}</span>
                    <span style={styles.metaDetail}>{frameCount} beats</span>
                    <span style={styles.metaDetail}>Updated {formatDate(project.updatedAt)}</span>
                  </div>
                  <span style={styles.cardArrow}>→</span>
                </a>
                <button
                  type="button"
                  onClick={(e) => handleExportPack(project, e)}
                  style={styles.exportBtn}
                  aria-label={`Export Project Pack for ${project.title}`}
                  title="Export lossless Project Pack (.storyboard.json)"
                >
                  Export Pack
                </button>
                <button
                  type="button"
                  onClick={(e) => { void handleDelete(project, e); }}
                  style={styles.deleteBtn}
                  aria-label={`Delete project ${project.title}`}
                  title="Delete project"
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}

// AP-002: the list island mounts `client:only` with no boundary above it —
// a render throw (e.g. a corrupt project slipping past validation) would
// blank the whole page. The boundary keeps the failure visible and recoverable.
export default function ProjectList() {
  return (
    <ErrorBoundary
      fallbackTitle="Project list failed to load"
      fallbackBody="The project list could not be rendered. Your saved projects are unchanged — only this view failed."
    >
      <ProjectListInner />
    </ErrorBoundary>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    maxWidth: 800,
    margin: '0 auto',
    padding: '40px 24px 80px',
  },
  loading: {
    color: textColors.secondary,
    fontSize: 14,
    padding: 40,
  },
  readWarning: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: '12px 16px',
    marginBottom: 24,
    background: 'rgba(249,115,22,0.08)',
    border: '1px solid rgba(249,115,22,0.28)',
    borderRadius: 8,
  },
  readWarningTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: '#fdba74',
  },
  readWarningBody: {
    fontSize: 12,
    color: '#94a3b8',
    lineHeight: 1.5,
  },
  actionError: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: '12px 16px',
    marginBottom: 24,
    background: 'rgba(239,68,68,0.08)',
    border: '1px solid rgba(239,68,68,0.28)',
    borderRadius: 8,
  },
  actionErrorTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: '#fca5a5',
  },
  importNotice: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: '12px 16px',
    marginBottom: 24,
    background: 'rgba(34,197,94,0.08)',
    border: '1px solid rgba(34,197,94,0.28)',
    borderRadius: 8,
  },
  importNoticeTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: '#86efac',
  },
  header: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 40,
    gap: 16,
    flexWrap: 'wrap',
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  importBtn: {
    fontSize: 12,
    fontWeight: 700,
    padding: '8px 14px',
    borderRadius: 6,
    background: 'transparent',
    color: '#cbd5e1',
    border: '1px solid rgba(255,255,255,0.42)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    color: textColors.secondary,
    marginBottom: 8,
  },
  heading: {
    fontSize: 28,
    fontWeight: 800,
    color: textColors.heading,
    margin: 0,
  },
  newBtn: {
    fontSize: 12,
    fontWeight: 700,
    padding: '8px 16px',
    borderRadius: 6,
    background: '#1e293b',
    color: '#f1f5f9',
    border: '1px solid rgba(255,255,255,0.42)',
    textDecoration: 'none',
    whiteSpace: 'nowrap',
    alignSelf: 'flex-start',
  },
  newBtnDisabled: {
    fontSize: 12,
    fontWeight: 700,
    padding: '8px 16px',
    borderRadius: 6,
    background: '#0f172a',
    color: '#94a3b8',
    border: '1px solid rgba(255,255,255,0.42)',
    whiteSpace: 'nowrap',
    alignSelf: 'flex-start',
    cursor: 'not-allowed',
    opacity: 0.7,
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    padding: '80px 24px',
    textAlign: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 700,
    color: textColors.heading,
    margin: 0,
  },
  emptySub: {
    fontSize: 14,
    color: textColors.secondary,
    maxWidth: 480,
    margin: 0,
    lineHeight: 1.6,
  },
  emptyBtn: {
    fontSize: 13,
    fontWeight: 700,
    padding: '10px 20px',
    borderRadius: 6,
    background: '#1e293b',
    color: '#f1f5f9',
    border: '1px solid rgba(255,255,255,0.42)',
    textDecoration: 'none',
    marginTop: 8,
  },
  emptyBtnSecondary: {
    fontSize: 13,
    fontWeight: 700,
    padding: '10px 20px',
    borderRadius: 6,
    background: 'transparent',
    color: '#fdba74',
    border: '1px solid rgba(249,115,22,0.35)',
    cursor: 'pointer',
    marginTop: 8,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  card: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '16px 20px',
    background: '#0f1825',
    border: '1px solid rgba(255,255,255,0.42)',
    borderRadius: 8,
  },
  cardLink: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    textDecoration: 'none',
    minWidth: 0,
  },
  cardMain: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: textColors.heading,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  cardDesc: {
    fontSize: 12,
    color: textColors.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  cardMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    flexShrink: 0,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  templateBadge: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: '#c4b5fd',
    padding: '3px 8px',
    borderRadius: 3,
    background: 'rgba(139,92,246,0.1)',
    border: '1px solid rgba(139,92,246,0.2)',
  },
  metaDetail: {
    fontSize: 11,
    color: textColors.secondary,
  },
  cardArrow: {
    fontSize: 14,
    color: textColors.secondary,
    flexShrink: 0,
  },
  exportBtn: {
    flexShrink: 0,
    fontSize: 11,
    fontWeight: 700,
    padding: '6px 10px',
    borderRadius: 4,
    background: 'transparent',
    color: '#94a3b8',
    border: '1px solid rgba(148,163,184,0.35)',
    cursor: 'pointer',
    letterSpacing: '0.04em',
  },
  deleteBtn: {
    flexShrink: 0,
    fontSize: 11,
    fontWeight: 700,
    padding: '6px 12px',
    borderRadius: 4,
    background: 'transparent',
    color: '#f87171',
    border: '1px solid rgba(248,113,113,0.35)',
    cursor: 'pointer',
    letterSpacing: '0.04em',
  },
};

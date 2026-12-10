// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / CorruptStoreRecovery.tsx ─────────────────────────
//
// Shared full-page recovery view for STORE_UNREADABLE / STORE_CORRUPT across
// all three verticals. Lets the operator download the raw browser store blob
// before taking recovery steps (docs/operator-playbook.md §5).
//
// ─────────────────────────────────────────────────────────────────────────────

import type React from 'react';
import { statusColors, surfaces, textColors } from '@storyboard-os/core';

export interface CorruptStoreRecoveryProps {
  /** Async handler triggering a local Blob download of the raw store envelope. */
  onDownloadRawBlob: () => Promise<boolean>;
  /** Destination for the back link (default: '/projects'). */
  backHref?: string;
  /** Label for the back link (default: '← Back to Projects'). */
  backLabel?: string;
  /** Heading copy override. */
  title?: string;
  /** Body copy override. */
  body?: string;
}

const DEFAULT_TITLE = 'Saved browser store could not be read';
const DEFAULT_BODY =
  'Your raw data is still in this browser and has NOT been overwritten. Download the raw storage blob first as a backup before resetting or importing a .storyboard.json Project Pack.';

export function CorruptStoreRecovery({
  onDownloadRawBlob,
  backHref = '/projects',
  backLabel = '← Back to Projects',
  title = DEFAULT_TITLE,
  body = DEFAULT_BODY,
}: CorruptStoreRecoveryProps) {
  async function handleDownload() {
    const ok = await onDownloadRawBlob();
    if (!ok && typeof window !== 'undefined') {
      window.alert('No raw storage blob is present for this origin.');
    }
  }

  return (
    <div role="alert" data-empty-kind="corrupt-store" style={styles.root}>
      <span style={styles.title}>{title}</span>
      <span style={styles.body}>{body}</span>
      <button type="button" onClick={handleDownload} style={styles.download}>
        Download raw storage blob
      </button>
      <a href={backHref} style={styles.link}>
        {backLabel}
      </a>
    </div>
  );
}

export default CorruptStoreRecovery;

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    gap: 12,
    background: surfaces.bgPage,
    color: textColors.primary,
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    padding: 24,
    textAlign: 'center',
    boxSizing: 'border-box',
  },
  title: {
    fontSize: 20,
    fontWeight: 700,
    color: '#fdba74',
  },
  body: {
    fontSize: 14,
    color: textColors.secondary,
    maxWidth: 520,
    lineHeight: 1.6,
  },
  download: {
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
  link: {
    fontSize: 13,
    color: statusColors.accent,
    textDecoration: 'none',
    marginTop: 8,
  },
};

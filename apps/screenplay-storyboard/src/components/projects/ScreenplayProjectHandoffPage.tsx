// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { useEffect, useMemo, useState } from 'react';
import {
  TABLE_READ_LEVEL_LABELS,
  compileScreenplayToFdx,
  compileScreenplayToFountain,
  generateProjectScreenplayHandoff,
  generateProjectScreenplayMarkdown,
  screenplayColors,
  serializeScreenplayHandoffJson,
  type ScreenplayStoryboardProject,
} from '@storyboard-os/screenplay-domain';
import {
  BrandMark,
  CorruptStoreRecovery,
  ErrorBoundary,
} from '@storyboard-os/app-shell';
import { textColors } from '@storyboard-os/core';
import {
  downloadRawScreenplayStoreBlobAsync,
  getLastScreenplayReadWarning,
  getScreenplayProject,
  hydrateScreenplayStore,
} from '../../lib/projectStorage';

function triggerTextDownload(filename: string, text: string, mime: string) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function slugifyFile(raw: string): string {
  const lower = raw.toLowerCase();
  let out = '';
  let dash = true;
  for (let i = 0; i < lower.length && out.length < 48; i++) {
    const c = lower.charCodeAt(i);
    if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) {
      out += lower[i];
      dash = false;
    } else if (!dash) {
      out += '-';
      dash = true;
    }
  }
  while (out.endsWith('-')) out = out.slice(0, -1);
  return out || 'screenplay';
}

function ScreenplayProjectHandoffInner() {
  const [project, setProject] = useState<ScreenplayStoryboardProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [storeUnreadable, setStoreUnreadable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) {
      setLoading(false);
      return;
    }
    void hydrateScreenplayStore().then(() => {
      if (cancelled) return;
      const found = getScreenplayProject(id);
      if (!found && getLastScreenplayReadWarning()?.code === 'STORE_UNREADABLE') {
        setStoreUnreadable(true);
      } else {
        setProject(found ?? null);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const compiled = useMemo(() => {
    if (!project) return null;
    const handoff = generateProjectScreenplayHandoff(project);
    const json = serializeScreenplayHandoffJson(handoff);
    const markdown = generateProjectScreenplayMarkdown(project);
    const fountain = compileScreenplayToFountain(handoff, { includeC4Boneyard: true });
    const fdx = compileScreenplayToFdx(handoff, { includeScriptNotes: true });
    return { handoff, json, markdown, fountain, fdx };
  }, [project]);

  if (loading) {
    return <div style={{ padding: 40, color: textColors.secondary }}>Loading table-read handoff…</div>;
  }
  if (storeUnreadable) {
    return (
      <CorruptStoreRecovery
        onDownloadRawBlob={downloadRawScreenplayStoreBlobAsync}
        title="Saved screenplay store could not be read"
        backHref="/projects"
        backLabel="← Back to Projects"
      />
    );
  }
  if (!project || !compiled) {
    return (
      <div style={{ padding: 40, color: textColors.secondary }}>
        Screenplay project not found. <a href="/projects" style={{ color: screenplayColors.amber }}>← Back to Projects</a>
      </div>
    );
  }

  const baseName = slugifyFile(project.title);
  const { handoff, json, markdown, fountain, fdx } = compiled;

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: '32px 24px 72px', color: textColors.heading }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
        <BrandMark accent={screenplayColors.amber} homeHref="/" />
        <a href={`/projects/board?id=${encodeURIComponent(project.id)}`} style={BTN}>← Back to Board</a>
        <h1 style={{ margin: 0, fontSize: 22 }}>{project.title} — Table-Read &amp; Compile</h1>
      </header>

      <section
        style={{
          padding: 16,
          borderRadius: 8,
          background: 'rgba(15,24,42,0.85)',
          border: '1px solid rgba(255,255,255,0.08)',
          marginBottom: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <strong style={{ color: screenplayColors.amber }}>{TABLE_READ_LEVEL_LABELS[handoff.tableRead.level]}</strong>
          <span style={{ fontSize: 13, color: textColors.secondary }}>{handoff.tableRead.summary}</span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={!fountain.ok}
            onClick={() => fountain.ok && triggerTextDownload(`${baseName}.fountain`, fountain.artifact, 'text/plain')}
            style={PRIMARY_BTN}
          >
            Download Fountain (.fountain)
          </button>
          <button
            type="button"
            disabled={!fdx.ok}
            onClick={() => fdx.ok && triggerTextDownload(`${baseName}.fdx`, fdx.artifact, 'application/xml')}
            style={PRIMARY_BTN}
          >
            Download Final Draft (.fdx)
          </button>
          <button
            type="button"
            onClick={() => triggerTextDownload(`${baseName}.screenplay-handoff.json`, json, 'application/json')}
            style={BTN}
          >
            Download Handoff JSON (v1)
          </button>
          <button
            type="button"
            onClick={() => triggerTextDownload(`${baseName}-table-read.md`, markdown, 'text/markdown')}
            style={BTN}
          >
            Download Markdown Brief (.md)
          </button>
        </div>

        {fountain.ok && fountain.fidelity.notices.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 12, color: textColors.secondary }}>
            <strong>Post-C4 Compile Fidelity Notices:</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {fountain.fidelity.notices.map((n, i) => (
                <li key={i}>[{n.kind}] {n.message}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <pre
        style={{
          whiteSpace: 'pre-wrap',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 12,
          lineHeight: 1.6,
          padding: 18,
          borderRadius: 8,
          background: '#0f1825',
          border: '1px solid rgba(255,255,255,0.08)',
          color: '#e2e8f0',
          overflowX: 'auto',
        }}
      >
        {markdown}
      </pre>
    </div>
  );
}

const BTN: React.CSSProperties = {
  background: 'rgba(15,24,42,0.9)',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: 5,
  color: '#e2e8f0',
  fontSize: 12,
  fontWeight: 700,
  padding: '7px 11px',
  textDecoration: 'none',
  cursor: 'pointer',
};

const PRIMARY_BTN: React.CSSProperties = {
  background: screenplayColors.amber,
  border: 'none',
  borderRadius: 5,
  color: '#0b1120',
  fontSize: 12,
  fontWeight: 800,
  padding: '7px 12px',
  cursor: 'pointer',
};

export default function ScreenplayProjectHandoffPage() {
  return (
    <ErrorBoundary>
      <ScreenplayProjectHandoffInner />
    </ErrorBoundary>
  );
}

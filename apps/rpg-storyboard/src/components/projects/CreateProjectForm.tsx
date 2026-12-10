// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import React, { useState } from 'react';
import { createProject } from '../../lib/storyboard/project';
import { hydrateProjectStore, saveProjectAsync } from '../../lib/storyboard/projectStorage';
import type { StoryboardTemplateId } from '@storyboard-os/rpg-domain';

const TEMPLATE_NAMES: Record<string, string> = {
  quest_flow:    'Quest Flow',
  quest_branch:  'Quest Branch',
  cutscene_beat: 'Cutscene Beat',
};

interface Props {
  templateId: StoryboardTemplateId;
}

export default function CreateProjectForm({ templateId }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Project title is required.');
      setErrorCode(null);
      return;
    }
    setSubmitting(true);
    const project = createProject({
      title: title.trim(),
      description: description.trim() || undefined,
      templateId,
    });
    await hydrateProjectStore();
    // F-AP-201 + Phase 3A: wait for IndexedDB commit before navigating so
    // /projects/board?id=... reads the persisted project reliably.
    const result = await saveProjectAsync(project);
    if (!result.ok) {
      setSubmitting(false);
      const prefix = result.code === 'QUOTA_EXCEEDED'
        ? 'Storage full — '
        : result.code === 'STORE_CORRUPT'
          ? 'Storage corrupt — '
          : 'Save failed — ';
      setErrorCode(result.code);
      setError(`${prefix}${result.message}`);
      return;
    }
    window.location.href = `/projects/board?id=${project.id}`;
  }

  const templateName = TEMPLATE_NAMES[templateId] ?? templateId;

  return (
    <form onSubmit={handleSubmit} style={styles.form}>

      <div style={styles.templateBadge}>{templateName}</div>

      <h1 style={styles.heading}>Create Project</h1>
      <p style={styles.sub}>
        Your project will be saved locally in this browser and accessible from your Projects list.
      </p>

      <label style={styles.fieldGroup}>
        <span style={styles.labelText}>Project title <span style={styles.required}>*</span></span>
        <input
          type="text"
          value={title}
          onChange={e => { setTitle(e.target.value); setError(''); setErrorCode(null); }}
          placeholder={`My ${templateName}`}
          autoFocus
          required
          style={styles.input}
        />
        {error && (
          <span style={styles.errorMsg} role="alert">
            {error}
            {(errorCode === 'QUOTA_EXCEEDED' || errorCode === 'STORE_CORRUPT') && (
              <>
                {' '}
                <a href="/projects" style={styles.errorLink}>
                  {errorCode === 'STORE_CORRUPT'
                    ? 'Open Projects to recover storage →'
                    : 'Open Projects to delete →'}
                </a>
              </>
            )}
          </span>
        )}
      </label>

      <label style={styles.fieldGroup}>
        <span style={styles.labelText}>
          Description <span style={styles.optional}>(optional)</span>
        </span>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="Brief summary of what this storyboard covers…"
          rows={3}
          style={{ ...styles.input, resize: 'vertical' as const }}
        />
      </label>

      <div style={styles.actions}>
        <a href="/templates" style={styles.cancelLink}>← Cancel</a>
        <button type="submit" disabled={submitting} style={styles.submitBtn}>
          {submitting ? 'Creating…' : 'Create Project →'}
        </button>
      </div>

    </form>
  );
}

const styles: Record<string, React.CSSProperties> = {
  form: {
    maxWidth: 520,
    margin: '0 auto',
    padding: '48px 24px 80px',
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
  },
  templateBadge: {
    display: 'inline-block',
    alignSelf: 'flex-start',
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    color: '#8B5CF6',
    padding: '4px 10px',
    borderRadius: 4,
    background: 'rgba(139,92,246,0.12)',
    border: '1px solid rgba(139,92,246,0.25)',
  },
  heading: {
    fontSize: 28,
    fontWeight: 800,
    color: '#f1f5f9',
    lineHeight: 1.2,
    margin: 0,
  },
  sub: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 1.6,
    margin: 0,
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  labelText: {
    fontSize: 12,
    fontWeight: 700,
    color: '#94a3b8',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  },
  required: {
    color: '#ef4444',
  },
  optional: {
    fontWeight: 400,
    color: '#475569',
    textTransform: 'none',
    letterSpacing: 0,
  },
  input: {
    background: '#0f1825',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 6,
    color: '#f1f5f9',
    fontSize: 14,
    padding: '10px 14px',
    fontFamily: 'inherit',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
  },
  errorMsg: {
    fontSize: 12,
    color: '#ef4444',
    lineHeight: 1.5,
  },
  errorLink: {
    color: '#fca5a5',
    fontWeight: 700,
    textDecoration: 'underline',
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    paddingTop: 8,
  },
  cancelLink: {
    fontSize: 13,
    color: '#475569',
    textDecoration: 'none',
  },
  submitBtn: {
    fontSize: 13,
    fontWeight: 700,
    padding: '10px 20px',
    borderRadius: 6,
    background: '#1e293b',
    color: '#f1f5f9',
    border: '1px solid rgba(255,255,255,0.14)',
    cursor: 'pointer',
  },
};

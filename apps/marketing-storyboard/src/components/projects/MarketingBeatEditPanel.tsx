// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / MarketingBeatEditPanel.tsx ───────────────────────
//
// Inline beat editor for Marketing campaign authoring boards.
// All fields are plain text (never rendered as raw HTML). Line-delimited fields
// preserve implementationChecklist and testCriteria as immutable spec arrays
// whose completion progress is reconciled by text in @storyboard-os/marketing-domain.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  FRAME_TYPE_LABELS,
  type StoryboardFrame,
  type MarketingFrameContent,
  type FrameBasicsPatch,
} from '@storyboard-os/marketing-domain';
import { textColors, typeScale, spacing } from '@storyboard-os/core';
import { resolveInspectorContent } from '../../lib/frameContent';

function linesToArray(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function arrayToLines(items?: string[]): string {
  return (items ?? []).join('\n');
}

interface Props {
  frame: StoryboardFrame;
  onSave: (basics: FrameBasicsPatch, content: Partial<MarketingFrameContent>) => void;
  onCancel: () => void;
}

export default function MarketingBeatEditPanel({ frame, onSave, onCancel }: Props) {
  const initial = resolveInspectorContent(frame);

  const [title, setTitle] = useState(frame.title);
  const [summary, setSummary] = useState(frame.summary);
  const [objective, setObjective] = useState(initial.objective ?? '');
  const [audienceSegment, setAudienceSegment] = useState(initial.audienceSegment ?? '');
  const [channel, setChannel] = useState(initial.channel ?? '');
  const [messageClaim, setMessageClaim] = useState(initial.messageClaim ?? '');
  const [conversionGoal, setConversionGoal] = useState(initial.conversionGoal ?? '');
  const [customerStateBefore, setCustomerStateBefore] = useState(arrayToLines(initial.customerStateBefore));
  const [customerStateAfter, setCustomerStateAfter] = useState(arrayToLines(initial.customerStateAfter));
  const [proofPoints, setProofPoints] = useState(arrayToLines(initial.proofPoints));
  const [objectionsHandled, setObjectionsHandled] = useState(arrayToLines(initial.objectionsHandled));
  const [requiredAssets, setRequiredAssets] = useState(arrayToLines(initial.requiredAssets));
  const [approvalRequirements, setApprovalRequirements] = useState(arrayToLines(initial.approvalRequirements));
  const [launchDependencies, setLaunchDependencies] = useState(arrayToLines(initial.launchDependencies));
  const [metrics, setMetrics] = useState(arrayToLines(initial.metrics));
  const [implementationChecklist, setImplementationChecklist] = useState(arrayToLines(initial.implementationChecklist));
  const [testCriteria, setTestCriteria] = useState(arrayToLines(initial.testCriteria));
  const [ownerNotes, setOwnerNotes] = useState(initial.ownerNotes ?? '');

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedTitle = title.trim() || frame.title;
    onSave(
      { title: trimmedTitle, summary: summary.trim() },
      {
        objective: objective.trim() || undefined,
        audienceSegment: audienceSegment.trim() || undefined,
        channel: channel.trim() || undefined,
        messageClaim: messageClaim.trim() || undefined,
        conversionGoal: conversionGoal.trim() || undefined,
        customerStateBefore: linesToArray(customerStateBefore),
        customerStateAfter: linesToArray(customerStateAfter),
        proofPoints: linesToArray(proofPoints),
        objectionsHandled: linesToArray(objectionsHandled),
        requiredAssets: linesToArray(requiredAssets),
        approvalRequirements: linesToArray(approvalRequirements),
        launchDependencies: linesToArray(launchDependencies),
        metrics: linesToArray(metrics),
        implementationChecklist: linesToArray(implementationChecklist),
        testCriteria: linesToArray(testCriteria),
        ownerNotes: ownerNotes.trim() || undefined,
      },
    );
  }

  return (
    <aside
      aria-label={`Edit beat: ${frame.title}`}
      style={{
        position: 'absolute',
        top: 48,
        right: 0,
        bottom: 0,
        width: spacing.panelWidth.wide,
        maxWidth: '42vw',
        background: '#0c1220',
        borderLeft: '1px solid rgba(255,255,255,0.09)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 25,
      }}
    >
      <div
        style={{
          padding: '12px 18px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: typeScale.tracking.wide,
              textTransform: 'uppercase',
              color: '#94a3b8',
            }}
          >
            Edit {FRAME_TYPE_LABELS[frame.type]} Beat
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel beat editing"
          style={{
            background: 'none',
            border: 'none',
            color: textColors.muted,
            cursor: 'pointer',
            fontSize: 20,
            lineHeight: 1,
          }}
        >
          ×
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px 18px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} style={INPUT} required />
        </Field>
        <Field label="Summary">
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Objective">
          <textarea value={objective} onChange={(e) => setObjective(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Audience Segment">
          <input value={audienceSegment} onChange={(e) => setAudienceSegment(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Channel">
          <input value={channel} onChange={(e) => setChannel(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Message Claim">
          <textarea value={messageClaim} onChange={(e) => setMessageClaim(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Conversion Goal">
          <input value={conversionGoal} onChange={(e) => setConversionGoal(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Customer State Before (one per line)">
          <textarea value={customerStateBefore} onChange={(e) => setCustomerStateBefore(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Customer State After (one per line)">
          <textarea value={customerStateAfter} onChange={(e) => setCustomerStateAfter(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Proof Points (one per line)">
          <textarea value={proofPoints} onChange={(e) => setProofPoints(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Objections Handled (one per line)">
          <textarea value={objectionsHandled} onChange={(e) => setObjectionsHandled(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Required Assets (one per line)">
          <textarea value={requiredAssets} onChange={(e) => setRequiredAssets(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Approval Requirements (one per line)">
          <textarea value={approvalRequirements} onChange={(e) => setApprovalRequirements(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Launch Dependencies (one per line)">
          <textarea value={launchDependencies} onChange={(e) => setLaunchDependencies(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Metrics (one per line)">
          <textarea value={metrics} onChange={(e) => setMetrics(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Implementation Checklist (one per line)">
          <textarea value={implementationChecklist} onChange={(e) => setImplementationChecklist(e.target.value)} rows={3} style={TEXTAREA} />
        </Field>
        <Field label="Test Criteria (one per line)">
          <textarea value={testCriteria} onChange={(e) => setTestCriteria(e.target.value)} rows={3} style={TEXTAREA} />
        </Field>
        <Field label="Owner Notes">
          <textarea value={ownerNotes} onChange={(e) => setOwnerNotes(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 8 }}>
          <button type="button" onClick={onCancel} style={CANCEL_BTN}>
            Cancel
          </button>
          <button type="submit" style={SAVE_BTN}>
            Save Beat
          </button>
        </div>
      </form>
    </aside>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: textColors.secondary,
        }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

const INPUT: React.CSSProperties = {
  background: '#0f1825',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 5,
  color: '#f1f5f9',
  fontSize: 12,
  padding: '7px 10px',
  fontFamily: 'inherit',
  width: '100%',
  boxSizing: 'border-box',
};

const TEXTAREA: React.CSSProperties = {
  ...INPUT,
  resize: 'vertical',
  lineHeight: 1.45,
};

const CANCEL_BTN: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  padding: '7px 14px',
  borderRadius: 5,
  background: 'transparent',
  color: '#94a3b8',
  border: '1px solid rgba(255,255,255,0.12)',
  cursor: 'pointer',
};

const SAVE_BTN: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  padding: '7px 16px',
  borderRadius: 5,
  background: '#22C55E',
  color: '#052e16',
  border: 'none',
  cursor: 'pointer',
};

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / MarketingBeatEditPanel.tsx ───────────────────────
//
// Inline beat editor for Marketing campaign authoring boards.
// All fields are plain text (never rendered as raw HTML). Line-delimited fields
// preserve implementationChecklist and testCriteria as immutable spec arrays
// whose completion progress is reconciled by text in @storyboard-os/marketing-domain.
// ─────────────────────────────────────────────────────────────────────────────

import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import {
  FRAME_TYPE_LABELS,
  type StoryboardFrame,
  type MarketingFrameContent,
  type FrameBasicsPatch,
} from '@storyboard-os/marketing-domain';
import { textColors, typeScale, spacing } from '@storyboard-os/core';
import {
  useRevisionResync,
  type PendingEditSessionAction,
} from '@storyboard-os/app-shell';
import {
  buildMarketingBeatFormSnapshot,
  buildMarketingBeatSavePayload,
  marketingBeatSnapshotsEqual,
  type MarketingBeatFormSnapshot,
} from '../../lib/beatEditForm';

export interface MarketingBeatEditPanelHandle {
  save(): boolean;
}

interface Props {
  frame: StoryboardFrame;
  /** Monotonic history revision from `useProjectHistory().revision`. */
  revision?: number;
  /** Called whenever local draft dirty state changes. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Queued action blocked by unsaved dirty edits (from `useEditPanelSession`). */
  pendingAction?: PendingEditSessionAction | null;
  onConfirmSave?: () => void;
  onConfirmDiscard?: () => void;
  onCancelPendingAction?: () => void;
  onSave: (basics: FrameBasicsPatch, content: Partial<MarketingFrameContent>) => void;
  onCancel: () => void;
}

const MarketingBeatEditPanel = forwardRef<MarketingBeatEditPanelHandle, Props>(
  function MarketingBeatEditPanel(
    {
      frame,
      revision,
      onDirtyChange,
      pendingAction,
      onConfirmSave,
      onConfirmDiscard,
      onCancelPendingAction,
      onSave,
      onCancel,
    },
    ref,
  ) {
    const [baseline, setBaseline] = useState<MarketingBeatFormSnapshot>(() =>
      buildMarketingBeatFormSnapshot(frame),
    );
    const [draft, setDraft] = useState<MarketingBeatFormSnapshot>(() =>
      buildMarketingBeatFormSnapshot(frame),
    );

    const frameRef = useRef(frame);
    frameRef.current = frame;
    const baselineRef = useRef(baseline);
    baselineRef.current = baseline;
    const draftRef = useRef(draft);
    draftRef.current = draft;
    const onDirtyChangeRef = useRef(onDirtyChange);
    onDirtyChangeRef.current = onDirtyChange;

    const isDirty = !marketingBeatSnapshotsEqual(draft, baseline);

    const resyncFromFrame = useCallback(() => {
      const next = buildMarketingBeatFormSnapshot(frameRef.current);
      baselineRef.current = next;
      draftRef.current = next;
      setBaseline(next);
      setDraft(next);
      onDirtyChangeRef.current?.(false);
    }, []);

    const {
      hasExternalRevisionConflict,
      acceptExternalRevision,
      keepLocalDraft,
    } = useRevisionResync({
      revision,
      isDirty,
      onResync: resyncFromFrame,
      resetKey: frame.id,
    });

    const handleKeepDraft = useCallback(() => {
      keepLocalDraft();
      const nextBaseline = buildMarketingBeatFormSnapshot(frameRef.current);
      baselineRef.current = nextBaseline;
      setBaseline(nextBaseline);
      onDirtyChangeRef.current?.(!marketingBeatSnapshotsEqual(draftRef.current, nextBaseline));
    }, [keepLocalDraft]);

    const updateField = useCallback(
      <K extends keyof MarketingBeatFormSnapshot>(
        key: K,
        value: MarketingBeatFormSnapshot[K],
      ) => {
        const next: MarketingBeatFormSnapshot = { ...draftRef.current, [key]: value };
        draftRef.current = next;
        setDraft(next);
        onDirtyChangeRef.current?.(!marketingBeatSnapshotsEqual(next, baselineRef.current));
      },
      [],
    );

    const handleSave = useCallback((): boolean => {
      const payload = buildMarketingBeatSavePayload(draftRef.current, frameRef.current);
      onSave(payload.basics, payload.content);
      return true;
    }, [onSave]);

    useImperativeHandle(
      ref,
      () => ({
        save: handleSave,
      }),
      [handleSave],
    );

    function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
      e.preventDefault();
      handleSave();
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLElement>) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (pendingAction && onCancelPendingAction) {
          onCancelPendingAction();
        } else {
          onCancel();
        }
      }
    }

    return (
      <aside
        aria-label={`Edit beat: ${frame.title}`}
        onKeyDown={handleKeyDown}
        style={{
          position: 'absolute',
          top: 48,
          right: 0,
          bottom: 0,
          width: `min(${spacing.panelWidth.wide}, 100%)`,
          maxWidth: '100%',
          background: '#0c1220',
          borderLeft: '1px solid rgba(255,255,255,0.42)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 25,
        }}
      >
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid rgba(255,255,255,0.42)',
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
              color: textColors.secondary,
              cursor: 'pointer',
              fontSize: 20,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {/* ── Unsaved changes confirmation banner ─────────────────────────── */}
        {pendingAction && (
          <div
            role="alert"
            aria-label="Unsaved changes confirmation"
            data-testid="unsaved-edit-guard"
            style={{
              padding: '12px 18px',
              background: 'rgba(249,115,22,0.14)',
              borderBottom: '1px solid rgba(249,115,22,0.4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: '#fed7aa', lineHeight: 1.4 }}>
              Unsaved changes — {pendingAction.label}
            </div>
            <div style={{ fontSize: 11, color: '#fdba74', lineHeight: 1.4 }}>
              Save or discard your edits before continuing.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={onConfirmSave}
                style={{
                  padding: '6px 10px',
                  background: '#22C55E',
                  color: '#052e16',
                  border: 'none',
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Save &amp; Continue
              </button>
              <button
                type="button"
                onClick={onConfirmDiscard}
                style={{
                  padding: '6px 10px',
                  background: 'rgba(239,68,68,0.18)',
                  color: '#fca5a5',
                  border: '1px solid rgba(239,68,68,0.45)',
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Discard Changes
              </button>
              <button
                type="button"
                onClick={onCancelPendingAction}
                style={{
                  padding: '6px 10px',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#cbd5e1',
                  border: '1px solid rgba(255,255,255,0.42)',
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Keep Editing
              </button>
            </div>
          </div>
        )}

        {/* ── External board revision conflict banner (e.g. Ctrl+Z Undo) ─── */}
        {hasExternalRevisionConflict && (
          <div
            role="alert"
            aria-label="External board change conflict"
            data-testid="revision-conflict-banner"
            style={{
              padding: '12px 18px',
              background: 'rgba(139,92,246,0.16)',
              borderBottom: '1px solid rgba(139,92,246,0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: '#ddd6fe', lineHeight: 1.4 }}>
              Board updated while you have unsaved edits
            </div>
            <div style={{ fontSize: 11, color: '#c4b5fd', lineHeight: 1.4 }}>
              Reload the reverted board values or keep editing your local draft.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={acceptExternalRevision}
                style={{
                  padding: '6px 10px',
                  background: '#6d28d9',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Reload Reverted Values
              </button>
              <button
                type="button"
                onClick={handleKeepDraft}
                style={{
                  padding: '6px 10px',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#cbd5e1',
                  border: '1px solid rgba(255,255,255,0.42)',
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Keep Draft
              </button>
            </div>
          </div>
        )}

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
            <input
              aria-label="Title"
              value={draft.title}
              onChange={(e) => updateField('title', e.target.value)}
              style={INPUT}
              required
            />
          </Field>
          <Field label="Summary">
            <textarea
              aria-label="Summary"
              value={draft.summary}
              onChange={(e) => updateField('summary', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Objective">
            <textarea
              value={draft.objective}
              onChange={(e) => updateField('objective', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Audience Segment">
            <input
              value={draft.audienceSegment}
              onChange={(e) => updateField('audienceSegment', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Channel">
            <input
              value={draft.channel}
              onChange={(e) => updateField('channel', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Message Claim">
            <textarea
              value={draft.messageClaim}
              onChange={(e) => updateField('messageClaim', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Conversion Goal">
            <input
              value={draft.conversionGoal}
              onChange={(e) => updateField('conversionGoal', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Customer State Before (one per line)">
            <textarea
              value={draft.customerStateBefore}
              onChange={(e) => updateField('customerStateBefore', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Customer State After (one per line)">
            <textarea
              value={draft.customerStateAfter}
              onChange={(e) => updateField('customerStateAfter', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Proof Points (one per line)">
            <textarea
              value={draft.proofPoints}
              onChange={(e) => updateField('proofPoints', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Objections Handled (one per line)">
            <textarea
              value={draft.objectionsHandled}
              onChange={(e) => updateField('objectionsHandled', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Required Assets (one per line)">
            <textarea
              value={draft.requiredAssets}
              onChange={(e) => updateField('requiredAssets', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Approval Requirements (one per line)">
            <textarea
              value={draft.approvalRequirements}
              onChange={(e) => updateField('approvalRequirements', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Launch Dependencies (one per line)">
            <textarea
              value={draft.launchDependencies}
              onChange={(e) => updateField('launchDependencies', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Metrics (one per line)">
            <textarea
              value={draft.metrics}
              onChange={(e) => updateField('metrics', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Implementation Checklist (one per line)">
            <textarea
              value={draft.implementationChecklist}
              onChange={(e) => updateField('implementationChecklist', e.target.value)}
              rows={3}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Test Criteria (one per line)">
            <textarea
              value={draft.testCriteria}
              onChange={(e) => updateField('testCriteria', e.target.value)}
              rows={3}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Owner Notes">
            <textarea
              value={draft.ownerNotes}
              onChange={(e) => updateField('ownerNotes', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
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
  },
);

export default MarketingBeatEditPanel;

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
  border: '1px solid rgba(255,255,255,0.42)',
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
  border: '1px solid rgba(255,255,255,0.42)',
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

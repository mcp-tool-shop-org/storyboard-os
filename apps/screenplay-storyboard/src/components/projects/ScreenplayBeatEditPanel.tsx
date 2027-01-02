// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ScreenplayDialogueBlock,
  ScreenplayFrameBasicsPatch,
  ScreenplayFrameContent,
  StoryboardFrame,
} from '@storyboard-os/screenplay-domain';
import { textColors } from '@storyboard-os/core';
import {
  useRevisionResync,
  type PendingEditSessionAction,
} from '@storyboard-os/app-shell';
import {
  buildScreenplayBeatSavePayload,
  isScreenplayBeatDraftDirty,
  snapshotScreenplayBeatDraft,
  type ScreenplayBeatDraft,
} from '../../lib/beatEditDraft';

export interface ScreenplayBeatEditPanelHandle {
  /** Validate and save the current beat draft. Returns `false` on validation failure. */
  save(): boolean;
}

export interface ScreenplayBeatEditPanelProps {
  readonly frame: StoryboardFrame;
  readonly revision?: number;
  readonly onDirtyChange?: (isDirty: boolean) => void;
  readonly pendingAction?: PendingEditSessionAction | null;
  readonly onConfirmSave?: () => void;
  readonly onConfirmDiscard?: () => void;
  readonly onCancelPendingAction?: () => void;
  readonly onSave: (basics: ScreenplayFrameBasicsPatch, content: Partial<ScreenplayFrameContent>) => void;
  readonly onCancel: () => void;
}

const ScreenplayBeatEditPanel = forwardRef<ScreenplayBeatEditPanelHandle, ScreenplayBeatEditPanelProps>(
  function ScreenplayBeatEditPanel(
    {
      frame,
      revision,
      onDirtyChange,
      pendingAction = null,
      onConfirmSave,
      onConfirmDiscard,
      onCancelPendingAction,
      onSave,
      onCancel,
    },
    ref,
  ) {
    const frameRef = useRef(frame);
    frameRef.current = frame;

    const initialSnapshot = useMemo(() => snapshotScreenplayBeatDraft(frame), [frame]);
    const [baseline, setBaseline] = useState<ScreenplayBeatDraft>(() => initialSnapshot);
    const [draft, setDraft] = useState<ScreenplayBeatDraft>(() => initialSnapshot);
    const [validationError, setValidationError] = useState<string | null>(null);

    const baselineRef = useRef(baseline);
    baselineRef.current = baseline;
    const draftRef = useRef(draft);
    draftRef.current = draft;

    const isDirty = useMemo(
      () => isScreenplayBeatDraftDirty(draft, baseline),
      [draft, baseline],
    );

    useEffect(() => {
      onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    const resyncFromFrame = useCallback(() => {
      const next = snapshotScreenplayBeatDraft(frameRef.current);
      baselineRef.current = next;
      draftRef.current = next;
      setBaseline(next);
      setDraft(next);
      setValidationError(null);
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

    const handleKeepLocalDraft = useCallback(() => {
      const nextBaseline = snapshotScreenplayBeatDraft(frameRef.current);
      baselineRef.current = nextBaseline;
      setBaseline(nextBaseline);
      keepLocalDraft();
    }, [keepLocalDraft]);

    const updateField = useCallback(
      <K extends keyof ScreenplayBeatDraft>(key: K, value: ScreenplayBeatDraft[K]) => {
        const nextDraft: ScreenplayBeatDraft = { ...draftRef.current, [key]: value };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        if (key === 'title' && typeof value === 'string' && value.trim().length > 0) {
          setValidationError(null);
        }
        onDirtyChange?.(isScreenplayBeatDraftDirty(nextDraft, baselineRef.current));
      },
      [onDirtyChange],
    );

    const updateDialogueBlocks = useCallback(
      (updater: (prev: ScreenplayDialogueBlock[]) => ScreenplayDialogueBlock[]) => {
        const nextBlocks = updater(draftRef.current.dialogueBlocks);
        updateField('dialogueBlocks', nextBlocks);
      },
      [updateField],
    );

    const commitSave = useCallback((): boolean => {
      const result = buildScreenplayBeatSavePayload(draftRef.current);
      if (!result.ok) {
        setValidationError(result.error);
        return false;
      }
      setValidationError(null);
      onSave(result.basics, result.content);
      return true;
    }, [onSave]);

    useImperativeHandle(
      ref,
      () => ({
        save: commitSave,
      }),
      [commitSave],
    );

    function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
      e.preventDefault();
      commitSave();
    }

    return (
      <aside
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          if (pendingAction && onCancelPendingAction) {
            onCancelPendingAction();
          } else {
            onCancel();
          }
        }}
        aria-label="Edit scene"
        style={{
          width: 'min(380px, 100%)',
          maxWidth: '100%',
          flexShrink: 0,
          background: '#0f1825',
          borderLeft: '1px solid rgba(255,255,255,0.42)',
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.42)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 800, color: textColors.heading }}>Edit Scene Beat</span>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel scene editing"
            style={{ background: 'none', border: 'none', color: textColors.secondary, fontSize: 18, cursor: 'pointer' }}
          >
            ×
          </button>
        </div>

        {pendingAction && (
          <div
            role="alert"
            data-testid="unsaved-edit-guard"
            style={{
              margin: '10px 16px 0',
              padding: '10px 12px',
              borderRadius: 6,
              background: 'rgba(245,158,11,0.14)',
              border: '1px solid rgba(245,158,11,0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fde68a' }}>
              Unsaved edits — {pendingAction.label}?
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {onConfirmSave && (
                <button type="button" onClick={onConfirmSave} style={GUARD_SAVE_BTN}>
                  Save &amp; Continue
                </button>
              )}
              {onConfirmDiscard && (
                <button type="button" onClick={onConfirmDiscard} style={GUARD_DISCARD_BTN}>
                  Discard Changes
                </button>
              )}
              {onCancelPendingAction && (
                <button type="button" onClick={onCancelPendingAction} style={GUARD_KEEP_BTN}>
                  Keep Editing
                </button>
              )}
            </div>
          </div>
        )}

        {hasExternalRevisionConflict && (
          <div
            role="alert"
            data-testid="revision-conflict-banner"
            style={{
              margin: '10px 16px 0',
              padding: '10px 12px',
              borderRadius: 6,
              background: 'rgba(139,92,246,0.16)',
              border: '1px solid rgba(139,92,246,0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: '#ddd6fe' }}>
              Board changed externally (Undo/Redo or patch). Reload reverted values or keep your draft?
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" onClick={acceptExternalRevision} style={GUARD_SAVE_BTN}>
                Reload Reverted Values
              </button>
              <button type="button" onClick={handleKeepLocalDraft} style={GUARD_KEEP_BTN}>
                Keep Draft
              </button>
            </div>
          </div>
        )}

        {validationError && (
          <div
            role="alert"
            style={{
              margin: '10px 16px 0',
              padding: '8px 10px',
              borderRadius: 6,
              background: 'rgba(239,68,68,0.16)',
              border: '1px solid rgba(239,68,68,0.45)',
              color: '#fecaca',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {validationError}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Title">
            <input
              aria-label="Title"
              value={draft.title}
              onChange={(e) => updateField('title', e.target.value)}
              style={INPUT}
              required
            />
          </Field>
          <Field label="One-Line Summary (C2 card)">
            <input
              aria-label="One-Line Summary"
              value={draft.summary}
              onChange={(e) => updateField('summary', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Slugline (e.g. INT. OFFICE - NIGHT)">
            <input
              aria-label="Slugline"
              value={draft.slugline}
              onChange={(e) => updateField('slugline', e.target.value)}
              style={INPUT}
            />
          </Field>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <Field label="Act (1–5)">
              <input
                aria-label="Act"
                type="number"
                min={1}
                max={5}
                value={draft.act}
                onChange={(e) => updateField('act', e.target.value)}
                style={INPUT}
              />
            </Field>
            <Field label="Eighths (1/8p)">
              <input
                aria-label="Eighths"
                type="number"
                min={1}
                max={240}
                value={draft.pageEighths}
                onChange={(e) => updateField('pageEighths', e.target.value)}
                style={INPUT}
              />
            </Field>
            <Field label="Scene #">
              <input
                aria-label="Scene #"
                value={draft.sceneNumber}
                onChange={(e) => updateField('sceneNumber', e.target.value)}
                style={INPUT}
              />
            </Field>
          </div>

          <Field label="Dramatic Goal">
            <input
              aria-label="Dramatic Goal"
              value={draft.dramaticGoal}
              onChange={(e) => updateField('dramaticGoal', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Conflict">
            <input
              aria-label="Conflict"
              value={draft.conflict}
              onChange={(e) => updateField('conflict', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Turn">
            <input
              aria-label="Turn"
              value={draft.turn}
              onChange={(e) => updateField('turn', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Characters (comma-separated)">
            <input
              aria-label="Characters"
              value={draft.characters}
              onChange={(e) => updateField('characters', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Action Lines (one paragraph per line)">
            <textarea
              aria-label="Action Lines"
              rows={3}
              value={draft.actionLines}
              onChange={(e) => updateField('actionLines', e.target.value)}
              style={INPUT}
            />
          </Field>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={LABEL_STYLE}>Dialogue Blocks</span>
              <button
                type="button"
                onClick={() =>
                  updateDialogueBlocks((prev) => [...prev, { speaker: 'CHARACTER', lines: [''] }])
                }
                style={MINI_BTN}
              >
                + Add Dialogue
              </button>
            </div>
            {draft.dialogueBlocks.map((block, idx) => (
              <div
                key={idx}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.42)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    aria-label={`Speaker ${idx + 1}`}
                    placeholder="SPEAKER"
                    value={block.speaker}
                    onChange={(e) =>
                      updateDialogueBlocks((prev) => {
                        const next = [...prev];
                        next[idx] = { ...prev[idx], speaker: e.target.value };
                        return next;
                      })
                    }
                    style={{ ...INPUT, flex: 1 }}
                  />
                  {idx > 0 && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#cbd5e1' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(block.dual)}
                        onChange={(e) =>
                          updateDialogueBlocks((prev) => {
                            const next = [...prev];
                            next[idx] = { ...prev[idx], dual: e.target.checked };
                            return next;
                          })
                        }
                      />
                      Dual ^
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateDialogueBlocks((prev) => prev.filter((_, i) => i !== idx))
                    }
                    style={{ ...MINI_BTN, color: '#fca5a5' }}
                  >
                    ×
                  </button>
                </div>
                <input
                  aria-label={`Parenthetical ${idx + 1}`}
                  placeholder="Parenthetical (optional)"
                  value={block.parenthetical ?? ''}
                  onChange={(e) =>
                    updateDialogueBlocks((prev) => {
                      const next = [...prev];
                      next[idx] = { ...prev[idx], parenthetical: e.target.value };
                      return next;
                    })
                  }
                  style={INPUT}
                />
                <textarea
                  aria-label={`Dialogue lines ${idx + 1}`}
                  rows={2}
                  placeholder="Spoken lines (one per line)"
                  value={block.lines.join('\n')}
                  onChange={(e) =>
                    updateDialogueBlocks((prev) => {
                      const next = [...prev];
                      next[idx] = { ...prev[idx], lines: e.target.value.split(/\r?\n/) };
                      return next;
                    })
                  }
                  style={INPUT}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <Field label="Setup Tag">
              <input
                value={draft.setupTag}
                onChange={(e) => updateField('setupTag', e.target.value)}
                style={INPUT}
              />
            </Field>
            <Field label="Payoff Tags (csv)">
              <input
                value={draft.payoffTags}
                onChange={(e) => updateField('payoffTags', e.target.value)}
                style={INPUT}
              />
            </Field>
          </div>

          <Field label="Transition Out (e.g. CUT TO:)">
            <input
              value={draft.transitionOut}
              onChange={(e) => updateField('transitionOut', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Checklist (one item per line)">
            <textarea
              rows={2}
              value={draft.checklist}
              onChange={(e) => updateField('checklist', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Table-Read Criteria (one per line)">
            <textarea
              rows={2}
              value={draft.testCriteria}
              onChange={(e) => updateField('testCriteria', e.target.value)}
              style={INPUT}
            />
          </Field>

          <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
            <button
              type="submit"
              style={{
                flex: 1,
                background: '#6d28d9',
                border: 'none',
                borderRadius: 6,
                color: '#fff',
                fontSize: 12,
                fontWeight: 700,
                padding: '8px 12px',
                cursor: 'pointer',
              }}
            >
              Save Scene
            </button>
            <button
              type="button"
              onClick={onCancel}
              style={{
                background: 'transparent',
                border: '1px solid rgba(255,255,255,0.42)',
                borderRadius: 6,
                color: textColors.secondary,
                fontSize: 12,
                fontWeight: 700,
                padding: '8px 12px',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </aside>
    );
  },
);

export default ScreenplayBeatEditPanel;

const LABEL_STYLE: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#94a3b8',
};

const INPUT: React.CSSProperties = {
  width: '100%',
  background: '#0b1120',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 5,
  color: '#f1f5f9',
  fontSize: 12,
  padding: '6px 8px',
  fontFamily: 'inherit',
};

const MINI_BTN: React.CSSProperties = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 4,
  color: '#e2e8f0',
  fontSize: 11,
  fontWeight: 700,
  padding: '3px 7px',
  cursor: 'pointer',
};

const GUARD_SAVE_BTN: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  padding: '5px 10px',
  borderRadius: 4,
  background: '#6d28d9',
  color: '#fff',
  border: 'none',
  cursor: 'pointer',
};

const GUARD_DISCARD_BTN: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  padding: '5px 10px',
  borderRadius: 4,
  background: 'rgba(239,68,68,0.18)',
  color: '#fecaca',
  border: '1px solid rgba(239,68,68,0.45)',
  cursor: 'pointer',
};

const GUARD_KEEP_BTN: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  padding: '5px 10px',
  borderRadius: 4,
  background: 'transparent',
  color: '#cbd5e1',
  border: '1px solid rgba(255,255,255,0.42)',
  cursor: 'pointer',
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={LABEL_STYLE}>{label}</span>
      {children}
    </label>
  );
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / CinematicShotEditPanel.tsx ───────────────────────
//
// Inline shot editor across all 9 Cinematic frame types.
// Highlights the frame type's required blocking field (matching
// getCinematicBeatStatus), exposes structured camera controls
// (shotSize, move, lensMm, fovDeg) plus VFX/audio/continuity/edit specs,
// reports dirty state + imperative save handle to `useEditPanelSession`, and
// resyncs cleanly or prompts on external revision changes via `useRevisionResync`.
// ─────────────────────────────────────────────────────────────────────────────

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CINEMATIC_SHOT_SIZES,
  CINEMATIC_CAMERA_MOVES,
  FRAME_TYPE_LABELS,
  type StoryboardFrame,
  type CinematicFrameContent,
  type CinematicFrameType,
  type CinematicFrameBasicsPatch,
} from '@storyboard-os/cinematic-domain';
import {
  useRevisionResync,
  type PendingEditSessionAction,
} from '@storyboard-os/app-shell';
import {
  buildCinematicShotSavePayload,
  isCinematicShotDraftDirty,
  snapshotCinematicShotDraft,
  type CinematicShotDraft,
} from '../../lib/shotEditDraft';

const BLOCKING_HINT: Record<CinematicFrameType, string> = {
  sequence: 'Sequence header — no single blocking field',
  shot: 'Required for Shot: Visual Description',
  camera_move: 'Required for Camera Move: Camera Movement',
  action: 'Required for Action: Action Notes',
  dialogue: 'Required for Dialogue: Dialogue lines',
  transition: 'Required for Transition: Edit Notes',
  vfx: 'Required for VFX: VFX Requirements',
  audio: 'Required for Audio: Audio Requirements',
  edit_beat: 'Required for Edit Beat: Duration Estimate',
};

export interface CinematicShotEditPanelHandle {
  /** Validate and save the current shot draft. Returns `false` on validation failure. */
  save(): boolean;
}

export interface CinematicShotEditPanelProps {
  readonly frame: StoryboardFrame;
  readonly revision?: number;
  readonly onDirtyChange?: (isDirty: boolean) => void;
  readonly pendingAction?: PendingEditSessionAction | null;
  readonly onConfirmSave?: () => void;
  readonly onConfirmDiscard?: () => void;
  readonly onCancelPendingAction?: () => void;
  readonly onSave: (basics: CinematicFrameBasicsPatch, content: Partial<CinematicFrameContent>) => void;
  readonly onCancel: () => void;
}

const CinematicShotEditPanel = forwardRef<CinematicShotEditPanelHandle, CinematicShotEditPanelProps>(
  function CinematicShotEditPanel(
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

    const initialSnapshot = useMemo(() => snapshotCinematicShotDraft(frame), [frame]);
    const [baseline, setBaseline] = useState<CinematicShotDraft>(() => initialSnapshot);
    const [draft, setDraft] = useState<CinematicShotDraft>(() => initialSnapshot);
    const [validationError, setValidationError] = useState<string | null>(null);

    const baselineRef = useRef(baseline);
    baselineRef.current = baseline;
    const draftRef = useRef(draft);
    draftRef.current = draft;

    const isDirty = useMemo(
      () => isCinematicShotDraftDirty(draft, baseline),
      [draft, baseline],
    );

    useEffect(() => {
      onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    const resyncFromFrame = useCallback(() => {
      const next = snapshotCinematicShotDraft(frameRef.current);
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
      const nextBaseline = snapshotCinematicShotDraft(frameRef.current);
      baselineRef.current = nextBaseline;
      setBaseline(nextBaseline);
      keepLocalDraft();
    }, [keepLocalDraft]);

    const updateField = useCallback(
      <K extends keyof CinematicShotDraft>(key: K, value: CinematicShotDraft[K]) => {
        const nextDraft: CinematicShotDraft = { ...draftRef.current, [key]: value };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        if (key === 'title' && value.trim().length > 0) {
          setValidationError(null);
        }
        onDirtyChange?.(isCinematicShotDraftDirty(nextDraft, baselineRef.current));
      },
      [onDirtyChange],
    );

    const commitSave = useCallback((): boolean => {
      const result = buildCinematicShotSavePayload(draftRef.current);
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
        aria-label={`Edit shot: ${frame.title}`}
        style={{
          position: 'absolute',
          top: 48,
          right: 0,
          bottom: 0,
          width: 'min(400px, 100%)',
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#94a3b8' }}>
              Edit {FRAME_TYPE_LABELS[frame.type]}
            </span>
            <span style={{ fontSize: 11, color: '#fbbf24' }}>{BLOCKING_HINT[frame.type]}</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel shot editing"
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 20, lineHeight: 1 }}
          >
            ×
          </button>
        </div>

        {pendingAction && (
          <div
            role="alert"
            data-testid="unsaved-edit-guard"
            style={{
              margin: '10px 18px 0',
              padding: '10px 12px',
              borderRadius: 6,
              background: 'rgba(245,158,11,0.14)',
              border: '1px solid rgba(245,158,11,0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              flexShrink: 0,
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
              margin: '10px 18px 0',
              padding: '10px 12px',
              borderRadius: 6,
              background: 'rgba(59,130,246,0.14)',
              border: '1px solid rgba(59,130,246,0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: '#bfdbfe' }}>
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
              margin: '10px 18px 0',
              padding: '8px 10px',
              borderRadius: 6,
              background: 'rgba(239,68,68,0.16)',
              border: '1px solid rgba(239,68,68,0.45)',
              color: '#fecaca',
              fontSize: 12,
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            {validationError}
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
          <Field label="Intent (one-line beat on card)">
            <input
              aria-label="Intent"
              value={draft.intent}
              onChange={(e) => updateField('intent', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Visual Description">
            <textarea
              aria-label="Visual Description"
              value={draft.visualDescription}
              onChange={(e) => updateField('visualDescription', e.target.value)}
              rows={3}
              style={TEXTAREA}
            />
          </Field>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <Field label="Shot Size (formatVersion 3)">
              <select
                aria-label="Shot Size"
                value={draft.shotSize}
                onChange={(e) => updateField('shotSize', e.target.value)}
                style={INPUT}
              >
                <option value="">(unset)</option>
                {CINEMATIC_SHOT_SIZES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Camera Move (formatVersion 3)">
              <select
                aria-label="Camera Move"
                value={draft.move}
                onChange={(e) => updateField('move', e.target.value)}
                style={INPUT}
              >
                <option value="">(unset)</option>
                {CINEMATIC_CAMERA_MOVES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Lens (mm)">
              <input
                aria-label="Lens (mm)"
                type="number"
                min="1"
                step="1"
                value={draft.lensMm}
                onChange={(e) => updateField('lensMm', e.target.value)}
                placeholder="e.g. 35"
                style={INPUT}
              />
            </Field>
            <Field label="Horizontal FOV (deg)">
              <input
                aria-label="Horizontal FOV (deg)"
                type="number"
                min="1"
                max="179"
                step="1"
                value={draft.fovDeg}
                onChange={(e) => updateField('fovDeg', e.target.value)}
                placeholder="e.g. 54"
                style={INPUT}
              />
            </Field>
          </div>

          <Field label="Camera Angle / Lens Note">
            <input
              value={draft.cameraAngle}
              onChange={(e) => updateField('cameraAngle', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Camera Movement Note">
            <input
              value={draft.cameraMovement}
              onChange={(e) => updateField('cameraMovement', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Framing">
            <input
              value={draft.framing}
              onChange={(e) => updateField('framing', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Duration Estimate (e.g. 3-5s)">
            <input
              value={draft.durationEstimate}
              onChange={(e) => updateField('durationEstimate', e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Dialogue (one line per cue)">
            <textarea
              value={draft.dialogue}
              onChange={(e) => updateField('dialogue', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Action Notes (one per line)">
            <textarea
              value={draft.actionNotes}
              onChange={(e) => updateField('actionNotes', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Edit Notes">
            <textarea
              value={draft.editNotes}
              onChange={(e) => updateField('editNotes', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Continuity Requirements (one per line)">
            <textarea
              value={draft.continuityRequirements}
              onChange={(e) => updateField('continuityRequirements', e.target.value)}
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
          <Field label="VFX Requirements (one per line)">
            <textarea
              value={draft.vfxRequirements}
              onChange={(e) => updateField('vfxRequirements', e.target.value)}
              rows={2}
              style={TEXTAREA}
            />
          </Field>
          <Field label="Audio Requirements (one per line)">
            <textarea
              value={draft.audioRequirements}
              onChange={(e) => updateField('audioRequirements', e.target.value)}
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

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 8 }}>
            <button type="button" onClick={onCancel} style={CANCEL_BTN}>Cancel</button>
            <button type="submit" style={SAVE_BTN}>Save Shot</button>
          </div>
        </form>
      </aside>
    );
  },
);

export default CinematicShotEditPanel;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8' }}>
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
  fontSize: 12, fontWeight: 600, padding: '7px 14px', borderRadius: 5,
  background: 'transparent', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer',
};

const SAVE_BTN: React.CSSProperties = {
  fontSize: 12, fontWeight: 700, padding: '7px 16px', borderRadius: 5,
  background: '#1d4ed8', color: '#fff', border: 'none', cursor: 'pointer',
};

const GUARD_SAVE_BTN: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, padding: '5px 10px', borderRadius: 4,
  background: '#1d4ed8', color: '#fff', border: 'none', cursor: 'pointer',
};

const GUARD_DISCARD_BTN: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, padding: '5px 10px', borderRadius: 4,
  background: 'rgba(239,68,68,0.18)', color: '#fecaca', border: '1px solid rgba(239,68,68,0.45)', cursor: 'pointer',
};

const GUARD_KEEP_BTN: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, padding: '5px 10px', borderRadius: 4,
  background: 'transparent', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.42)', cursor: 'pointer',
};

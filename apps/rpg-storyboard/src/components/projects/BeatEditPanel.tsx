// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── BeatEditPanel.tsx ────────────────────────────────────────────────────────
//
// Inline edit form for a single storyboard beat (project boards only).
// Edits title + summary (basics), FrameContent fields, and frame annotations.
//
// Array fields are presented as one-item-per-line textareas.
// No rich text, no collaboration features — just saved implementation content.
//
// ─────────────────────────────────────────────────────────────────────────────

import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import type { StoryboardFrame, StoryboardFrameType, FrameAnnotation } from '../../lib/storyboard/schema';
import type { FrameBasicsPatch } from '../../lib/storyboard/project';
import type { FrameContent } from '@storyboard-os/rpg-domain';
import { textColors } from '@storyboard-os/core';
import {
  accentText, pickBadgeTextColor,
  useRevisionResync,
  type PendingEditSessionAction,
} from '@storyboard-os/app-shell';
import {
  buildRpgBeatFormSnapshot,
  buildRpgBeatSavePayload,
  rpgBeatSnapshotsEqual,
  type RpgBeatFormSnapshot,
} from '../../lib/storyboard/beatEditForm';

// ─── Type label config ────────────────────────────────────────────────────────

const TYPE_COLORS: Record<StoryboardFrameType, string> = {
  hook:        '#EAB308',
  scene:       '#3B82F6',
  choice:      '#8B5CF6',
  encounter:   '#EF4444',
  reveal:      '#F97316',
  npc_beat:    '#22C55E',
  consequence: '#6B7280',
};

const TYPE_LABELS: Record<StoryboardFrameType, string> = {
  hook:        'Hook',
  scene:       'Scene',
  choice:      'Choice',
  encounter:   'Encounter',
  reveal:      'Reveal',
  npc_beat:    'NPC Beat',
  consequence: 'Consequence',
};

// ─── Handle & Props ──────────────────────────────────────────────────────────

export interface BeatEditPanelHandle {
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
  onSave: (
    basics: FrameBasicsPatch,
    content: Partial<FrameContent>,
    annotations: FrameAnnotation[],
  ) => void;
  onCancel: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

const TYPE_FALLBACK_COLOR = '#475569';

const BeatEditPanel = forwardRef<BeatEditPanelHandle, Props>(function BeatEditPanel(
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
  const accent = TYPE_COLORS[frame.type] ?? TYPE_FALLBACK_COLOR;
  const typeLabel = TYPE_LABELS[frame.type] ?? String(frame.type).replace(/_/g, ' ').toUpperCase();

  const [baseline, setBaseline] = useState<RpgBeatFormSnapshot>(() =>
    buildRpgBeatFormSnapshot(frame),
  );
  const [draft, setDraft] = useState<RpgBeatFormSnapshot>(() =>
    buildRpgBeatFormSnapshot(frame),
  );

  const frameRef = useRef(frame);
  frameRef.current = frame;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  const isDirty = !rpgBeatSnapshotsEqual(draft, baseline);

  const resyncFromFrame = useCallback(() => {
    const next = buildRpgBeatFormSnapshot(frameRef.current);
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
    const nextBaseline = buildRpgBeatFormSnapshot(frameRef.current);
    baselineRef.current = nextBaseline;
    setBaseline(nextBaseline);
    onDirtyChangeRef.current?.(!rpgBeatSnapshotsEqual(draftRef.current, nextBaseline));
  }, [keepLocalDraft]);

  const updateField = useCallback(
    <K extends keyof RpgBeatFormSnapshot>(key: K, value: RpgBeatFormSnapshot[K]) => {
      const next: RpgBeatFormSnapshot = { ...draftRef.current, [key]: value };
      draftRef.current = next;
      setDraft(next);
      onDirtyChangeRef.current?.(!rpgBeatSnapshotsEqual(next, baselineRef.current));
    },
    [],
  );

  const handleSave = useCallback((): boolean => {
    const payload = buildRpgBeatSavePayload(draftRef.current, frameRef.current);
    onSave(payload.basics, payload.content, payload.annotations);
    return true;
  }, [onSave]);

  useImperativeHandle(
    ref,
    () => ({
      save: handleSave,
    }),
    [handleSave],
  );

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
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
    <div
      role="region"
      aria-label={`Edit beat: ${frame.title}`}
      onKeyDown={handleKeyDown}
      style={{
        position: 'absolute', top: 48, right: 0, bottom: 0, width: 'min(400px, 100%)', maxWidth: '100%',
        background: '#0c1220',
        borderLeft: '1px solid rgba(255,255,255,0.42)',
        display: 'flex', flexDirection: 'column',
        zIndex: 20,
      }}
    >
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div style={{
        padding: '14px 18px',
        borderBottom: '1px solid rgba(255,255,255,0.42)',
        display: 'flex', alignItems: 'center', gap: 10,
        flexShrink: 0,
      }}>
        <span style={{
          display: 'inline-block', padding: '2px 8px', borderRadius: 4,
          background: `${accent}22`, border: `1px solid ${accent}44`,
          fontSize: 10, fontWeight: 700,
          color: accentText(accent), letterSpacing: '0.08em', textTransform: 'uppercase',
        }}>
          {typeLabel}
        </span>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9', flex: 1,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Edit Beat
        </span>
        <button
          type="button"
          onClick={onCancel}
          style={{
            background: 'none', border: 'none', color: textColors.secondary,
            cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: '0 2px',
          }}
          aria-label="Cancel editing"
        >×</button>
      </div>

      {/* ── Unsaved changes confirmation banner ───────────────────────────── */}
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
                background: accent,
                color: pickBadgeTextColor(accent),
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

      {/* ── External board revision conflict banner (e.g. Ctrl+Z Undo) ───── */}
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

      {/* ── Scrollable form body ───────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '18px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Basics */}
        <Section label="Title" accent={accent}>
          <input
            aria-label="Title"
            value={draft.title}
            onChange={e => updateField('title', e.target.value)}
            style={inputStyle}
            placeholder="Beat title"
          />
        </Section>

        <Section label="Summary" accent={accent}>
          <textarea
            aria-label="Summary"
            value={draft.summary}
            onChange={e => updateField('summary', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="One-line narrative summary"
          />
        </Section>

        {/* Story content */}
        <Section label="In-Game Text (player-visible)" accent={accent}>
          <textarea
            value={draft.playerVisibleText}
            onChange={e => updateField('playerVisibleText', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Text the player sees in-game"
          />
        </Section>

        <Section label="Stakes" accent={accent}>
          <textarea
            value={draft.stakes}
            onChange={e => updateField('stakes', e.target.value)}
            rows={2}
            style={taStyle}
            placeholder="What's at risk in this beat"
          />
        </Section>

        {frame.type === 'encounter' && (
          <>
            <Section label="Combat — Anticipation" accent={accent}>
              <textarea
                value={draft.anticipation}
                onChange={e => updateField('anticipation', e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Optional 4-beat timing — wind-up before the hit"
              />
            </Section>
            <Section label="Combat — Hit" accent={accent}>
              <textarea
                value={draft.hit}
                onChange={e => updateField('hit', e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Impact / connect"
              />
            </Section>
            <Section label="Combat — Follow-through" accent={accent}>
              <textarea
                value={draft.followThrough}
                onChange={e => updateField('followThrough', e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Weight and motion after the hit"
              />
            </Section>
            <Section label="Combat — Recovery" accent={accent}>
              <textarea
                value={draft.recovery}
                onChange={e => updateField('recovery', e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Return to guard / next action"
              />
            </Section>
            <Section label="Combat — Ability Resource id" accent={accent}>
              <input
                value={draft.abilityId}
                onChange={e => updateField('abilityId', e.target.value)}
                style={inputStyle}
                placeholder="res://abilities/slash.tres"
              />
            </Section>
            <Section label="Combat — Ability AP" accent={accent}>
              <input
                value={draft.abilityAp}
                onChange={e => updateField('abilityAp', e.target.value)}
                style={inputStyle}
                placeholder="Action-point cost (optional)"
                inputMode="decimal"
              />
            </Section>
          </>
        )}

        <Section label="Designer Notes" accent={accent}>
          <textarea
            value={draft.designerNotes}
            onChange={e => updateField('designerNotes', e.target.value)}
            rows={4}
            style={taStyle}
            placeholder="Implementation guidance, design intent…"
          />
        </Section>

        {/* Game state */}
        <Section label="Entry Conditions (one per line)" accent={accent}>
          <textarea
            value={draft.entryConditions}
            onChange={e => updateField('entryConditions', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="flag_completed_prologue = true"
          />
        </Section>

        <Section label="Exit Conditions (one per line)" accent={accent}>
          <textarea
            value={draft.exitConditions}
            onChange={e => updateField('exitConditions', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="player_chose_faction != null"
          />
        </Section>

        <Section label="State Changes (one per line)" accent={accent}>
          <textarea
            value={draft.stateChanges}
            onChange={e => updateField('stateChanges', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="quest_state = active"
          />
        </Section>

        <Section label="Possible Outcomes (one per line)" accent={accent}>
          <textarea
            value={draft.possibleOutcomes}
            onChange={e => updateField('possibleOutcomes', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Player accepts the quest"
          />
        </Section>

        <Section label="Involved Characters (one per line)" accent={accent}>
          <textarea
            value={draft.involvedCharacters}
            onChange={e => updateField('involvedCharacters', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Orvyn Kett"
          />
        </Section>

        <Section label="Involved Factions (one per line)" accent={accent}>
          <textarea
            value={draft.involvedFactions}
            onChange={e => updateField('involvedFactions', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="The Compact"
          />
        </Section>

        {/* Implementation */}
        <Section label="Required Assets (one per line)" accent={accent}>
          <textarea
            value={draft.requiredAssets}
            onChange={e => updateField('requiredAssets', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="cutscene_intro.mp4"
          />
        </Section>

        <Section label="Test Criteria (one per line)" accent={accent}>
          <textarea
            value={draft.testCriteria}
            onChange={e => updateField('testCriteria', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Quest marker appears on map"
          />
        </Section>

        <Section label="Implementation Checklist (one per line)" accent={accent}>
          <textarea
            value={draft.implementationChecklist}
            onChange={e => updateField('implementationChecklist', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Wire up quest flag trigger"
          />
        </Section>

        <Section label="Author Notes (one per line)" accent={accent}>
          <textarea
            value={draft.authorOnlyNotes}
            onChange={e => updateField('authorOnlyNotes', e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Spoilers / hidden logic — included in the handoff, not in-game copy"
          />
        </Section>

        <Section label="Annotations (type: text, one per line)" accent={accent}>
          <textarea
            value={draft.annotationsText}
            onChange={e => updateField('annotationsText', e.target.value)}
            rows={4}
            style={taStyle}
            placeholder="timing: Target 5–10 minutes of play time."
          />
        </Section>

      </div>

      {/* ── Save / Cancel buttons ────────────────────────────────────────────── */}
      <div style={{
        padding: '14px 18px',
        borderTop: '1px solid rgba(255,255,255,0.42)',
        display: 'flex', gap: 10,
        flexShrink: 0,
      }}>
        <button
          type="button"
          onClick={handleSave}
          style={{
            flex: 1, padding: '10px 0',
            background: accent, color: pickBadgeTextColor(accent), border: 'none',
            borderRadius: 6, fontWeight: 700, fontSize: 13,
            cursor: 'pointer', letterSpacing: '0.03em',
          }}
        >
          Save Beat
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            padding: '10px 18px',
            background: 'rgba(255,255,255,0.05)',
            color: '#94a3b8', border: '1px solid rgba(255,255,255,0.42)',
            borderRadius: 6, fontWeight: 600, fontSize: 13,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
});

export default BeatEditPanel;

// ─── Section ─────────────────────────────────────────────────────────────────

function Section({ label, accent, children }: { label: string; accent: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{
        fontSize: 10, fontWeight: 700, color: accentText(accent),
        textTransform: 'uppercase', letterSpacing: '0.1em',
      }}>
        {label}
      </span>
      {children}
    </label>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const baseFieldStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 4,
  color: '#f1f5f9',
  fontSize: 12,
  fontFamily: 'ui-sans-serif, system-ui, sans-serif',
  padding: '8px 10px',
  resize: 'vertical',
  width: '100%',
  boxSizing: 'border-box',
};

const inputStyle: React.CSSProperties = {
  ...baseFieldStyle,
  resize: 'none',
};

const taStyle: React.CSSProperties = {
  ...baseFieldStyle,
  lineHeight: 1.55,
};

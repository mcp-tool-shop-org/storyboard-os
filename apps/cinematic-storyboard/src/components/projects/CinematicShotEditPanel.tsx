// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / CinematicShotEditPanel.tsx ───────────────────────
//
// Inline shot editor across all 9 Cinematic frame types.
// Highlights the frame type's required blocking field (matching
// getCinematicBeatStatus) and exposes structured camera controls
// (shotSize, move, lensMm, fovDeg) plus VFX/audio/continuity/edit specs.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  CINEMATIC_SHOT_SIZES,
  CINEMATIC_CAMERA_MOVES,
  FRAME_TYPE_LABELS,
  type StoryboardFrame,
  type CinematicFrameContent,
  type CinematicFrameType,
  type CinematicShotSize,
  type CinematicCameraMove,
  type CinematicFrameBasicsPatch,
} from '@storyboard-os/cinematic-domain';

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

function linesToArray(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function arrayToLines(items?: string[]): string {
  return (items ?? []).join('\n');
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

interface Props {
  frame: StoryboardFrame;
  onSave: (basics: CinematicFrameBasicsPatch, content: Partial<CinematicFrameContent>) => void;
  onCancel: () => void;
}

export default function CinematicShotEditPanel({ frame, onSave, onCancel }: Props) {
  const initial = (frame.content ?? {}) as CinematicFrameContent;

  const [title, setTitle] = useState(frame.title);
  const [summary, setSummary] = useState(frame.summary);
  const [intent, setIntent] = useState(initial.intent ?? '');
  const [visualDescription, setVisualDescription] = useState(initial.visualDescription ?? '');
  const [shotSize, setShotSize] = useState<string>(initial.shotSize ?? '');
  const [move, setMove] = useState<string>(initial.move ?? '');
  const [lensMm, setLensMm] = useState(initial.lensMm != null ? String(initial.lensMm) : '');
  const [fovDeg, setFovDeg] = useState(initial.fovDeg != null ? String(initial.fovDeg) : '');
  const [cameraAngle, setCameraAngle] = useState(initial.cameraAngle ?? '');
  const [cameraMovement, setCameraMovement] = useState(initial.cameraMovement ?? '');
  const [framing, setFraming] = useState(initial.framing ?? '');
  const [durationEstimate, setDurationEstimate] = useState(initial.durationEstimate ?? '');
  const [dialogue, setDialogue] = useState(arrayToLines(initial.dialogue));
  const [actionNotes, setActionNotes] = useState(arrayToLines(initial.actionNotes));
  const [editNotes, setEditNotes] = useState(initial.editNotes ?? '');
  const [continuityRequirements, setContinuityRequirements] = useState(arrayToLines(initial.continuityRequirements));
  const [requiredAssets, setRequiredAssets] = useState(arrayToLines(initial.requiredAssets));
  const [vfxRequirements, setVfxRequirements] = useState(arrayToLines(initial.vfxRequirements));
  const [audioRequirements, setAudioRequirements] = useState(arrayToLines(initial.audioRequirements));
  const [implementationChecklist, setImplementationChecklist] = useState(arrayToLines(initial.implementationChecklist));
  const [testCriteria, setTestCriteria] = useState(arrayToLines(initial.testCriteria));

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave(
      { title: title.trim() || frame.title, summary: summary.trim() },
      {
        intent: intent.trim() || undefined,
        visualDescription: visualDescription.trim() || undefined,
        shotSize: (shotSize || undefined) as CinematicShotSize | undefined,
        move: (move || undefined) as CinematicCameraMove | undefined,
        lensMm: parseOptionalNumber(lensMm),
        fovDeg: parseOptionalNumber(fovDeg),
        cameraAngle: cameraAngle.trim() || undefined,
        cameraMovement: cameraMovement.trim() || undefined,
        framing: framing.trim() || undefined,
        durationEstimate: durationEstimate.trim() || undefined,
        dialogue: linesToArray(dialogue),
        actionNotes: linesToArray(actionNotes),
        editNotes: editNotes.trim() || undefined,
        continuityRequirements: linesToArray(continuityRequirements),
        requiredAssets: linesToArray(requiredAssets),
        vfxRequirements: linesToArray(vfxRequirements),
        audioRequirements: linesToArray(audioRequirements),
        implementationChecklist: linesToArray(implementationChecklist),
        testCriteria: linesToArray(testCriteria),
      },
    );
  }

  return (
    <aside
      aria-label={`Edit shot: ${frame.title}`}
      style={{
        position: 'absolute',
        top: 48,
        right: 0,
        bottom: 0,
        width: 400,
        maxWidth: '44vw',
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
          style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 20, lineHeight: 1 }}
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
        <Field label="Intent (one-line beat on card)">
          <input value={intent} onChange={(e) => setIntent(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Visual Description">
          <textarea value={visualDescription} onChange={(e) => setVisualDescription(e.target.value)} rows={3} style={TEXTAREA} />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Field label="Shot Size (formatVersion 3)">
            <select value={shotSize} onChange={(e) => setShotSize(e.target.value)} style={INPUT}>
              <option value="">(unset)</option>
              {CINEMATIC_SHOT_SIZES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Camera Move (formatVersion 3)">
            <select value={move} onChange={(e) => setMove(e.target.value)} style={INPUT}>
              <option value="">(unset)</option>
              {CINEMATIC_CAMERA_MOVES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="Lens (mm)">
            <input type="number" min="1" step="1" value={lensMm} onChange={(e) => setLensMm(e.target.value)} placeholder="e.g. 35" style={INPUT} />
          </Field>
          <Field label="Horizontal FOV (deg)">
            <input type="number" min="1" max="179" step="1" value={fovDeg} onChange={(e) => setFovDeg(e.target.value)} placeholder="e.g. 54" style={INPUT} />
          </Field>
        </div>

        <Field label="Camera Angle / Lens Note">
          <input value={cameraAngle} onChange={(e) => setCameraAngle(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Camera Movement Note">
          <input value={cameraMovement} onChange={(e) => setCameraMovement(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Framing">
          <input value={framing} onChange={(e) => setFraming(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Duration Estimate (e.g. 3-5s)">
          <input value={durationEstimate} onChange={(e) => setDurationEstimate(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Dialogue (one line per cue)">
          <textarea value={dialogue} onChange={(e) => setDialogue(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Action Notes (one per line)">
          <textarea value={actionNotes} onChange={(e) => setActionNotes(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Edit Notes">
          <textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Continuity Requirements (one per line)">
          <textarea value={continuityRequirements} onChange={(e) => setContinuityRequirements(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Required Assets (one per line)">
          <textarea value={requiredAssets} onChange={(e) => setRequiredAssets(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="VFX Requirements (one per line)">
          <textarea value={vfxRequirements} onChange={(e) => setVfxRequirements(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Audio Requirements (one per line)">
          <textarea value={audioRequirements} onChange={(e) => setAudioRequirements(e.target.value)} rows={2} style={TEXTAREA} />
        </Field>
        <Field label="Implementation Checklist (one per line)">
          <textarea value={implementationChecklist} onChange={(e) => setImplementationChecklist(e.target.value)} rows={3} style={TEXTAREA} />
        </Field>
        <Field label="Test Criteria (one per line)">
          <textarea value={testCriteria} onChange={(e) => setTestCriteria(e.target.value)} rows={3} style={TEXTAREA} />
        </Field>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 8 }}>
          <button type="button" onClick={onCancel} style={CANCEL_BTN}>Cancel</button>
          <button type="submit" style={SAVE_BTN}>Save Shot</button>
        </div>
      </form>
    </aside>
  );
}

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
  fontSize: 12, fontWeight: 600, padding: '7px 14px', borderRadius: 5,
  background: 'transparent', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer',
};

const SAVE_BTN: React.CSSProperties = {
  fontSize: 12, fontWeight: 700, padding: '7px 16px', borderRadius: 5,
  background: '#3B82F6', color: '#fff', border: 'none', cursor: 'pointer',
};

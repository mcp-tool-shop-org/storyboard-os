// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { useState } from 'react';
import type {
  ScreenplayActNumber,
  ScreenplayDialogueBlock,
  ScreenplayFrameBasicsPatch,
  ScreenplayFrameContent,
  StoryboardFrame,
} from '@storyboard-os/screenplay-domain';
import { textColors } from '@storyboard-os/core';

export interface ScreenplayBeatEditPanelProps {
  readonly frame: StoryboardFrame;
  readonly onSave: (basics: ScreenplayFrameBasicsPatch, content: Partial<ScreenplayFrameContent>) => void;
  readonly onCancel: () => void;
}

function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
}

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export default function ScreenplayBeatEditPanel({
  frame,
  onSave,
  onCancel,
}: ScreenplayBeatEditPanelProps) {
  const c = (frame.content ?? {}) as ScreenplayFrameContent;
  const [title, setTitle] = useState(frame.title);
  const [summary, setSummary] = useState(frame.summary);
  const [slugline, setSlugline] = useState(c.slugline ?? '');
  const [act, setAct] = useState<string>(c.act ? String(c.act) : '');
  const [pageEighths, setPageEighths] = useState<string>(c.pageEighths ? String(c.pageEighths) : '');
  const [sceneNumber, setSceneNumber] = useState(c.sceneNumber ?? '');
  const [dramaticGoal, setDramaticGoal] = useState(c.dramaticGoal ?? '');
  const [conflict, setConflict] = useState(c.conflict ?? '');
  const [turn, setTurn] = useState(c.turn ?? '');
  const [characters, setCharacters] = useState((c.characters ?? []).join(', '));
  const [actionLines, setActionLines] = useState((c.actionLines ?? []).join('\n'));
  const [dialogueBlocks, setDialogueBlocks] = useState<ScreenplayDialogueBlock[]>(
    Array.isArray(c.dialogueBlocks) ? c.dialogueBlocks.map(b => ({ ...b, lines: [...b.lines] })) : [],
  );
  const [setupTag, setSetupTag] = useState(c.setupTag ?? '');
  const [payoffTags, setPayoffTags] = useState((c.payoffTags ?? []).join(', '));
  const [transitionOut, setTransitionOut] = useState(c.transitionOut ?? '');
  const [checklist, setChecklist] = useState((c.implementationChecklist ?? []).join('\n'));
  const [testCriteria, setTestCriteria] = useState((c.testCriteria ?? []).join('\n'));

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsedEighths = Number.parseInt(pageEighths, 10);
    const parsedAct = Number.parseInt(act, 10);
    const cleanBlocks = dialogueBlocks
      .map(b => ({
        speaker: b.speaker.trim(),
        ...(b.parenthetical?.trim() ? { parenthetical: b.parenthetical.trim() } : {}),
        lines: b.lines.map(l => l.trim()).filter(Boolean),
        ...(b.dual ? { dual: true } : {}),
      }))
      .filter(b => b.speaker.length > 0 && b.lines.length > 0);

    onSave(
      { title: title.trim() || frame.title, summary: summary.trim() },
      {
        slugline: slugline.trim() || undefined,
        act: parsedAct >= 1 && parsedAct <= 5 ? (parsedAct as ScreenplayActNumber) : undefined,
        pageEighths: Number.isInteger(parsedEighths) && parsedEighths >= 1 ? parsedEighths : undefined,
        sceneNumber: sceneNumber.trim() || undefined,
        dramaticGoal: dramaticGoal.trim() || undefined,
        conflict: conflict.trim() || undefined,
        turn: turn.trim() || undefined,
        characters: splitCsv(characters),
        actionLines: splitLines(actionLines),
        dialogueBlocks: cleanBlocks,
        setupTag: setupTag.trim() || undefined,
        payoffTags: splitCsv(payoffTags),
        transitionOut: transitionOut.trim() || undefined,
        implementationChecklist: splitLines(checklist),
        testCriteria: splitLines(testCriteria),
      },
    );
  }

  return (
    <aside
      aria-label="Edit scene"
      style={{
        width: 380,
        flexShrink: 0,
        background: '#0f1825',
        borderLeft: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 800, color: textColors.heading }}>Edit Scene Beat</span>
        <button
          type="button"
          onClick={onCancel}
          style={{ background: 'none', border: 'none', color: textColors.muted, fontSize: 18, cursor: 'pointer' }}
        >
          ×
        </button>
      </div>

      <form onSubmit={handleSubmit} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="Title">
          <input value={title} onChange={e => setTitle(e.target.value)} style={INPUT} />
        </Field>
        <Field label="One-Line Summary (C2 card)">
          <input value={summary} onChange={e => setSummary(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Slugline (e.g. INT. OFFICE - NIGHT)">
          <input value={slugline} onChange={e => setSlugline(e.target.value)} style={INPUT} />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          <Field label="Act (1–5)">
            <input type="number" min={1} max={5} value={act} onChange={e => setAct(e.target.value)} style={INPUT} />
          </Field>
          <Field label="Eighths (1/8p)">
            <input
              type="number"
              min={1}
              max={240}
              value={pageEighths}
              onChange={e => setPageEighths(e.target.value)}
              style={INPUT}
            />
          </Field>
          <Field label="Scene #">
            <input value={sceneNumber} onChange={e => setSceneNumber(e.target.value)} style={INPUT} />
          </Field>
        </div>

        <Field label="Dramatic Goal">
          <input value={dramaticGoal} onChange={e => setDramaticGoal(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Conflict">
          <input value={conflict} onChange={e => setConflict(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Turn">
          <input value={turn} onChange={e => setTurn(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Characters (comma-separated)">
          <input value={characters} onChange={e => setCharacters(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Action Lines (one paragraph per line)">
          <textarea rows={3} value={actionLines} onChange={e => setActionLines(e.target.value)} style={INPUT} />
        </Field>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={LABEL_STYLE}>Dialogue Blocks</span>
            <button
              type="button"
              onClick={() =>
                setDialogueBlocks(prev => [...prev, { speaker: 'CHARACTER', lines: [''] }])
              }
              style={MINI_BTN}
            >
              + Add Dialogue
            </button>
          </div>
          {dialogueBlocks.map((block, idx) => (
            <div
              key={idx}
              style={{
                padding: 8,
                borderRadius: 6,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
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
                  onChange={e => {
                    const next = [...dialogueBlocks];
                    next[idx] = { ...block, speaker: e.target.value };
                    setDialogueBlocks(next);
                  }}
                  style={{ ...INPUT, flex: 1 }}
                />
                {idx > 0 && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#cbd5e1' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(block.dual)}
                      onChange={e => {
                        const next = [...dialogueBlocks];
                        next[idx] = { ...block, dual: e.target.checked };
                        setDialogueBlocks(next);
                      }}
                    />
                    Dual ^
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => setDialogueBlocks(prev => prev.filter((_, i) => i !== idx))}
                  style={{ ...MINI_BTN, color: '#fca5a5' }}
                >
                  ×
                </button>
              </div>
              <input
                aria-label={`Parenthetical ${idx + 1}`}
                placeholder="Parenthetical (optional)"
                value={block.parenthetical ?? ''}
                onChange={e => {
                  const next = [...dialogueBlocks];
                  next[idx] = { ...block, parenthetical: e.target.value };
                  setDialogueBlocks(next);
                }}
                style={INPUT}
              />
              <textarea
                aria-label={`Dialogue lines ${idx + 1}`}
                rows={2}
                placeholder="Spoken lines (one per line)"
                value={block.lines.join('\n')}
                onChange={e => {
                  const next = [...dialogueBlocks];
                  next[idx] = { ...block, lines: e.target.value.split(/\r?\n/) };
                  setDialogueBlocks(next);
                }}
                style={INPUT}
              />
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Field label="Setup Tag">
            <input value={setupTag} onChange={e => setSetupTag(e.target.value)} style={INPUT} />
          </Field>
          <Field label="Payoff Tags (csv)">
            <input value={payoffTags} onChange={e => setPayoffTags(e.target.value)} style={INPUT} />
          </Field>
        </div>

        <Field label="Transition Out (e.g. CUT TO:)">
          <input value={transitionOut} onChange={e => setTransitionOut(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Checklist (one item per line)">
          <textarea rows={2} value={checklist} onChange={e => setChecklist(e.target.value)} style={INPUT} />
        </Field>
        <Field label="Table-Read Criteria (one per line)">
          <textarea rows={2} value={testCriteria} onChange={e => setTestCriteria(e.target.value)} style={INPUT} />
        </Field>

        <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
          <button
            type="submit"
            style={{
              flex: 1,
              background: '#8B5CF6',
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
              border: '1px solid rgba(255,255,255,0.14)',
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
}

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
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 5,
  color: '#f1f5f9',
  fontSize: 12,
  padding: '6px 8px',
  fontFamily: 'inherit',
};

const MINI_BTN: React.CSSProperties = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: 4,
  color: '#e2e8f0',
  fontSize: 11,
  fontWeight: 700,
  padding: '3px 7px',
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

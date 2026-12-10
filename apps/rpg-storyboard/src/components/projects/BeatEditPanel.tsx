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

import { useState } from 'react';
import type { StoryboardFrame, StoryboardFrameType, FrameAnnotation, FrameAnnotationType } from '../../lib/storyboard/schema';
import type { FrameBasicsPatch } from '../../lib/storyboard/project';
import type { CombatSpec, FrameContent } from '@storyboard-os/rpg-domain';
import { textColors } from '@storyboard-os/core';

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

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Join an array to a one-per-line string for textarea display. */
function arrToLines(arr: string[] | undefined): string {
  return arr ? arr.join('\n') : '';
}

/** Split a one-per-line textarea string back to a trimmed, non-empty array. */
function linesToArr(text: string): string[] {
  return text
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
}

const ANNOTATION_TYPES: FrameAnnotationType[] = [
  'designer_note',
  'player_visible',
  'author_only',
  'danger',
  'timing',
  'branch_note',
];

const ANNOTATION_TYPE_SET = new Set<string>(ANNOTATION_TYPES);

function formatAnnotations(annotations: FrameAnnotation[]): string {
  return annotations.map(a => `${a.type}: ${a.text}`).join('\n');
}

function parseAnnotations(text: string, existing: FrameAnnotation[]): FrameAnnotation[] {
  const lines = linesToArr(text);
  return lines.map((line, i) => {
    const match = line.match(/^([a-z_]+):\s*(.*)$/i);
    const rawType = match ? match[1].toLowerCase() : '';
    const type: FrameAnnotationType = ANNOTATION_TYPE_SET.has(rawType)
      ? (rawType as FrameAnnotationType)
      : 'designer_note';
    const noteText = match && ANNOTATION_TYPE_SET.has(rawType) ? match[2] : line;
    const prev = existing[i];
    return {
      id: prev?.id ?? `ann-${i}-${type}`,
      type,
      text: noteText,
    };
  });
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  frame: StoryboardFrame;
  onSave: (
    basics: FrameBasicsPatch,
    content: Partial<FrameContent>,
    annotations: FrameAnnotation[],
  ) => void;
  onCancel: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

const TYPE_FALLBACK_COLOR = '#475569';

export default function BeatEditPanel({ frame, onSave, onCancel }: Props) {
  const accent = TYPE_COLORS[frame.type] ?? TYPE_FALLBACK_COLOR;
  const typeLabel = TYPE_LABELS[frame.type] ?? String(frame.type).replace(/_/g, ' ').toUpperCase();
  // Null-normalize so NEWER_SCHEMA / corrupt loads with null content do not throw.
  const existing = (frame.content ?? {}) as FrameContent;

  // Basics
  const [title,   setTitle]   = useState(frame.title);
  const [summary, setSummary] = useState(frame.summary ?? '');

  // String content fields
  const [designerNotes,     setDesignerNotes]     = useState(existing.designerNotes     ?? '');
  const [playerVisibleText, setPlayerVisibleText] = useState(existing.playerVisibleText ?? '');
  const [stakes,            setStakes]            = useState(existing.stakes            ?? '');

  // Array content fields (stored as one-per-line strings)
  const [entryConditions,        setEntryConditions]        = useState(arrToLines(existing.entryConditions));
  const [exitConditions,         setExitConditions]         = useState(arrToLines(existing.exitConditions));
  const [stateChanges,           setStateChanges]           = useState(arrToLines(existing.stateChanges));
  const [possibleOutcomes,       setPossibleOutcomes]       = useState(arrToLines(existing.possibleOutcomes));
  const [involvedCharacters,     setInvolvedCharacters]     = useState(arrToLines(existing.involvedCharacters));
  const [involvedFactions,       setInvolvedFactions]       = useState(arrToLines(existing.involvedFactions));
  const [requiredAssets,         setRequiredAssets]         = useState(arrToLines(existing.requiredAssets));
  const [testCriteria,           setTestCriteria]           = useState(arrToLines(existing.testCriteria));
  const [implementationChecklist,setImplementationChecklist] = useState(arrToLines(existing.implementationChecklist));
  const [authorOnlyNotes,        setAuthorOnlyNotes]        = useState(arrToLines(existing.authorOnlyNotes));
  const [annotationsText,        setAnnotationsText]        = useState(formatAnnotations(frame.annotations ?? []));

  const existingCombat = existing.combatSpec ?? {};
  const [anticipation, setAnticipation] = useState(existingCombat.anticipation ?? '');
  const [hit, setHit] = useState(existingCombat.hit ?? '');
  const [followThrough, setFollowThrough] = useState(existingCombat.followThrough ?? '');
  const [recovery, setRecovery] = useState(existingCombat.recovery ?? '');
  const [abilityId, setAbilityId] = useState(existingCombat.ability?.id ?? '');
  const [abilityAp, setAbilityAp] = useState(
    existingCombat.ability?.ap !== undefined ? String(existingCombat.ability.ap) : '',
  );

  function handleSave() {
    const basics: FrameBasicsPatch = {};
    if (title.trim()   !== frame.title)        basics.title   = title.trim();
    if (summary.trim() !== (frame.summary ?? '')) basics.summary = summary.trim();

    const content: Partial<FrameContent> = {
      designerNotes:          designerNotes.trim()     || undefined,
      playerVisibleText:      playerVisibleText.trim() || undefined,
      stakes:                 stakes.trim()            || undefined,
      entryConditions:        linesToArr(entryConditions),
      exitConditions:         linesToArr(exitConditions),
      stateChanges:           linesToArr(stateChanges),
      possibleOutcomes:       linesToArr(possibleOutcomes),
      involvedCharacters:     linesToArr(involvedCharacters),
      involvedFactions:       linesToArr(involvedFactions),
      requiredAssets:         linesToArr(requiredAssets),
      testCriteria:           linesToArr(testCriteria),
      implementationChecklist:linesToArr(implementationChecklist),
      authorOnlyNotes:        linesToArr(authorOnlyNotes),
    };

    if (frame.type === 'encounter') {
      const apRaw = abilityAp.trim();
      const apNum = apRaw === '' ? undefined : Number(apRaw);
      const ability = abilityId.trim()
        ? {
            id: abilityId.trim(),
            ...(apNum !== undefined && Number.isFinite(apNum) ? { ap: apNum } : {}),
          }
        : undefined;
      const combatSpec: CombatSpec = {
        ...(anticipation.trim() ? { anticipation: anticipation.trim() } : {}),
        ...(hit.trim() ? { hit: hit.trim() } : {}),
        ...(followThrough.trim() ? { followThrough: followThrough.trim() } : {}),
        ...(recovery.trim() ? { recovery: recovery.trim() } : {}),
        ...(ability ? { ability } : {}),
      };
      content.combatSpec = Object.keys(combatSpec).length > 0 ? combatSpec : undefined;
    }

    onSave(basics, content, parseAnnotations(annotationsText, frame.annotations ?? []));
  }

  return (
    <div style={{
      position: 'absolute', top: 48, right: 0, bottom: 0, width: 400,
      background: '#0c1220',
      borderLeft: '1px solid rgba(255,255,255,0.07)',
      display: 'flex', flexDirection: 'column',
      zIndex: 20,
    }}>
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div style={{
        padding: '14px 18px',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        display: 'flex', alignItems: 'center', gap: 10,
        flexShrink: 0,
      }}>
        <span style={{
          display: 'inline-block', padding: '2px 8px', borderRadius: 4,
          background: `${accent}22`, border: `1px solid ${accent}44`,
          fontSize: 10, fontWeight: 700,
          color: accent, letterSpacing: '0.08em', textTransform: 'uppercase',
        }}>
          {typeLabel}
        </span>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9', flex: 1,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Edit Beat
        </span>
        <button
          onClick={onCancel}
          style={{
            background: 'none', border: 'none', color: textColors.secondary,
            cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: '0 2px',
          }}
          aria-label="Cancel editing"
        >×</button>
      </div>

      {/* ── Scrollable form body ───────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '18px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Basics */}
        <Section label="Title" accent={accent}>
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            style={inputStyle}
            placeholder="Beat title"
          />
        </Section>

        <Section label="Summary" accent={accent}>
          <textarea
            value={summary}
            onChange={e => setSummary(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="One-line narrative summary"
          />
        </Section>

        {/* Story content */}
        <Section label="In-Game Text (player-visible)" accent={accent}>
          <textarea
            value={playerVisibleText}
            onChange={e => setPlayerVisibleText(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Text the player sees in-game"
          />
        </Section>

        <Section label="Stakes" accent={accent}>
          <textarea
            value={stakes}
            onChange={e => setStakes(e.target.value)}
            rows={2}
            style={taStyle}
            placeholder="What's at risk in this beat"
          />
        </Section>

        {frame.type === 'encounter' && (
          <>
            <Section label="Combat — Anticipation" accent={accent}>
              <textarea
                value={anticipation}
                onChange={e => setAnticipation(e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Optional 4-beat timing — wind-up before the hit"
              />
            </Section>
            <Section label="Combat — Hit" accent={accent}>
              <textarea
                value={hit}
                onChange={e => setHit(e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Impact / connect"
              />
            </Section>
            <Section label="Combat — Follow-through" accent={accent}>
              <textarea
                value={followThrough}
                onChange={e => setFollowThrough(e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Weight and motion after the hit"
              />
            </Section>
            <Section label="Combat — Recovery" accent={accent}>
              <textarea
                value={recovery}
                onChange={e => setRecovery(e.target.value)}
                rows={2}
                style={taStyle}
                placeholder="Return to guard / next action"
              />
            </Section>
            <Section label="Combat — Ability Resource id" accent={accent}>
              <input
                value={abilityId}
                onChange={e => setAbilityId(e.target.value)}
                style={inputStyle}
                placeholder="res://abilities/slash.tres"
              />
            </Section>
            <Section label="Combat — Ability AP" accent={accent}>
              <input
                value={abilityAp}
                onChange={e => setAbilityAp(e.target.value)}
                style={inputStyle}
                placeholder="Action-point cost (optional)"
                inputMode="decimal"
              />
            </Section>
          </>
        )}

        <Section label="Designer Notes" accent={accent}>
          <textarea
            value={designerNotes}
            onChange={e => setDesignerNotes(e.target.value)}
            rows={4}
            style={taStyle}
            placeholder="Implementation guidance, design intent…"
          />
        </Section>

        {/* Game state */}
        <Section label="Entry Conditions (one per line)" accent={accent}>
          <textarea
            value={entryConditions}
            onChange={e => setEntryConditions(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="flag_completed_prologue = true"
          />
        </Section>

        <Section label="Exit Conditions (one per line)" accent={accent}>
          <textarea
            value={exitConditions}
            onChange={e => setExitConditions(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="player_chose_faction != null"
          />
        </Section>

        <Section label="State Changes (one per line)" accent={accent}>
          <textarea
            value={stateChanges}
            onChange={e => setStateChanges(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="quest_state = active"
          />
        </Section>

        <Section label="Possible Outcomes (one per line)" accent={accent}>
          <textarea
            value={possibleOutcomes}
            onChange={e => setPossibleOutcomes(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Player accepts the quest"
          />
        </Section>

        <Section label="Involved Characters (one per line)" accent={accent}>
          <textarea
            value={involvedCharacters}
            onChange={e => setInvolvedCharacters(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Orvyn Kett"
          />
        </Section>

        <Section label="Involved Factions (one per line)" accent={accent}>
          <textarea
            value={involvedFactions}
            onChange={e => setInvolvedFactions(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="The Compact"
          />
        </Section>

        {/* Implementation */}
        <Section label="Required Assets (one per line)" accent={accent}>
          <textarea
            value={requiredAssets}
            onChange={e => setRequiredAssets(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="cutscene_intro.mp4"
          />
        </Section>

        <Section label="Test Criteria (one per line)" accent={accent}>
          <textarea
            value={testCriteria}
            onChange={e => setTestCriteria(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Quest marker appears on map"
          />
        </Section>

        <Section label="Implementation Checklist (one per line)" accent={accent}>
          <textarea
            value={implementationChecklist}
            onChange={e => setImplementationChecklist(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Wire up quest flag trigger"
          />
        </Section>

        <Section label="Author Notes (one per line)" accent={accent}>
          <textarea
            value={authorOnlyNotes}
            onChange={e => setAuthorOnlyNotes(e.target.value)}
            rows={3}
            style={taStyle}
            placeholder="Spoilers / hidden logic — included in the handoff, not in-game copy"
          />
        </Section>

        <Section label="Annotations (type: text, one per line)" accent={accent}>
          <textarea
            value={annotationsText}
            onChange={e => setAnnotationsText(e.target.value)}
            rows={4}
            style={taStyle}
            placeholder="timing: Target 5–10 minutes of play time."
          />
        </Section>

      </div>

      {/* ── Save / Cancel buttons ────────────────────────────────────────────── */}
      <div style={{
        padding: '14px 18px',
        borderTop: '1px solid rgba(255,255,255,0.07)',
        display: 'flex', gap: 10,
        flexShrink: 0,
      }}>
        <button
          onClick={handleSave}
          style={{
            flex: 1, padding: '10px 0',
            background: accent, color: '#fff', border: 'none',
            borderRadius: 6, fontWeight: 700, fontSize: 13,
            cursor: 'pointer', letterSpacing: '0.03em',
          }}
        >
          Save Beat
        </button>
        <button
          onClick={onCancel}
          style={{
            padding: '10px 18px',
            background: 'rgba(255,255,255,0.05)',
            color: '#94a3b8', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 6, fontWeight: 600, fontSize: 13,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── Section ─────────────────────────────────────────────────────────────────

function Section({ label, accent, children }: { label: string; accent: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label style={{
        fontSize: 10, fontWeight: 700, color: accent,
        textTransform: 'uppercase', letterSpacing: '0.1em',
      }}>
        {label}
      </label>
      {children}
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const baseFieldStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 4,
  color: '#f1f5f9',
  fontSize: 12,
  fontFamily: 'ui-sans-serif, system-ui, sans-serif',
  padding: '8px 10px',
  resize: 'vertical',
  outline: 'none',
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

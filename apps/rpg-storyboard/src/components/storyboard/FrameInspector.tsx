// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── rpg-storyboard / FrameInspector.tsx ─────────────────────────────────────
//
// Inspector panel for a selected RPG frame.
// Renders:
//   - Frame type badge + title
//   - Summary
//   - Implementation status (from @storyboard-os/rpg-domain beatStatus)
//   - RPG content fields (designer notes, state changes, etc.)
//   - "Open Frame Page" link
//
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef } from 'react';
import type { StoryboardFrame, StoryboardFrameType } from '../../lib/storyboard/schema';
import {
  getBeatStatus,
  BLOCKING_REASONS,
  isEmptyCombatSpec,
  type BeatStatusLevel,
  type MissingSpecReason,
  type CombatSpec,
} from '@storyboard-os/rpg-domain';
import { accentText, pickBadgeTextColor, resolveBadgeColors } from '@storyboard-os/app-shell';
import { statusColors, statusLabels, textColors } from '@storyboard-os/core';
import type { FrameProgress } from '../../lib/storyboard/project';
import { frameRoute } from '../../lib/storyboard/routes';
import { isSsgPreviewStoryboardId } from '../../lib/storyboard/templatePreviews';

// ─── Type display config ──────────────────────────────────────────────────────
// Accents come from the shared @storyboard-os/core token API (statusColors) so
// the inspector, card badges, legend, and header all read from one source and
// never drift. `hook` has no status-token equivalent — kept as a named amber.

const TYPE_ACCENT_HOOK = '#EAB308';

const TYPE_LABELS: Record<StoryboardFrameType, string> = {
  hook:        'Hook',
  scene:       'Scene',
  choice:      'Choice',
  encounter:   'Encounter',
  reveal:      'Reveal',
  npc_beat:    'NPC Beat',
  consequence: 'Consequence',
};

const TYPE_COLORS: Record<StoryboardFrameType, string> = {
  hook:        TYPE_ACCENT_HOOK,
  scene:       statusColors.state,
  choice:      statusColors.accent,
  encounter:   statusColors.blocked,
  reveal:      statusColors.partial,
  npc_beat:    statusColors.spec,
  consequence: statusColors.draft,
};

// ─── Status display config ────────────────────────────────────────────────────

const STATUS_COLORS: Record<BeatStatusLevel, string> = {
  ready:   statusColors.spec,
  partial: statusColors.partial,
  draft:   statusColors.draft,
  blocked: statusColors.blocked,
};

const STATUS_LABELS: Record<BeatStatusLevel, string> = {
  ready:   statusLabels.ready,   // 'SPEC' — VP-005: match the card badge (was 'READY')
  partial: statusLabels.partial,
  draft:   statusLabels.draft,
  blocked: statusLabels.blocked,
};

const ANNOTATION_LABELS: Record<string, string> = {
  designer_note:  'Designer Note',
  player_visible: 'Player Visible',
  author_only:    'Author Only',
  danger:         'Danger',
  timing:         'Timing',
  branch_note:    'Branch Note',
};

const REASON_LABELS: Record<MissingSpecReason, string> = {
  no_state_changes:             'State changes required for this frame type',
  no_entry_or_state_change:     'Entry conditions or state changes required for reveal',
  no_designer_notes:            'No designer notes',
  no_required_assets:           'No required assets listed',
  no_test_criteria:             'No test criteria defined',
  no_implementation_checklist:  'No implementation checklist',
  no_stakes:                    'No stakes defined',
  no_possible_outcomes:         'No possible outcomes listed',
};

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  frame: StoryboardFrame;
  storyboardId: string;
  onClose: () => void;
  /** When provided, renders an "Edit Beat" button. Only passed on project boards. */
  onEditClick?: () => void;
  /** When provided, renders a "Delete beat" button. Project boards only. */
  onDeleteClick?: () => void;
  /** Completion progress for this frame's checklist + test criteria. Project boards only. */
  frameProgress?: FrameProgress;
  onChecklistChange?: (index: number, complete: boolean) => void;
  onTestCriterionChange?: (index: number, complete: boolean) => void;
}

const TYPE_FALLBACK_COLOR = '#475569';

export default function FrameInspector({ frame, storyboardId, onClose, onEditClick, onDeleteClick, frameProgress, onChecklistChange, onTestCriterionChange }: Props) {
  const route  = frameRoute(storyboardId, frame.id);
  const canOpenFramePage = isSsgPreviewStoryboardId(storyboardId);
  const accent = TYPE_COLORS[frame.type] ?? TYPE_FALLBACK_COLOR;
  const typeLabel = TYPE_LABELS[frame.type] ?? String(frame.type).replace(/_/g, ' ').toUpperCase();
  const status = getBeatStatus(frame);
  // Null-normalize so NEWER_SCHEMA / corrupt loads with null content do not throw
  // when dereferencing content.* (sibling of projectStorage soft-sanitize).
  const content = frame.content ?? {};

  // HU-005: move focus into the panel when it opens (or when it switches to a
  // different frame) so keyboard + screen-reader users land inside the newly
  // revealed content instead of being stranded on the canvas.
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    panelRef.current?.focus();
  }, [frame.id]);

  // Separate missing reasons by severity — blockers first, then spec gaps,
  // skip advisory from inspector view (it clutters without adding actionability)
  const blockers = status.missing.filter(r => BLOCKING_REASONS.has(r));
  const specGaps = status.missing.filter(
    r => !BLOCKING_REASONS.has(r) && r !== 'no_stakes' && r !== 'no_possible_outcomes',
  );

  return (
    <div
      ref={panelRef}
      role="complementary"
      aria-label={`Frame inspector: ${frame.title}`}
      tabIndex={-1}
      style={{
        position: 'absolute', top: 48, right: 0, bottom: 0, width: 'min(360px, 100%)', maxWidth: '100%',
        background: '#0c1220',
        borderLeft: '1px solid rgba(255,255,255,0.42)',
        display: 'flex', flexDirection: 'column',
        overflowY: 'auto', zIndex: 20,
      }}
    >
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div style={{
        padding: '14px 18px',
        borderBottom: '1px solid rgba(255,255,255,0.42)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{
            display: 'inline-block', padding: '2px 8px', borderRadius: 4,
            background: `${accent}22`, border: `1px solid ${accent}44`,
            fontSize: 10, fontWeight: 700,
            color: resolveBadgeColors(accent, 'translucent', '#0c1220')?.textColor ?? accent, letterSpacing: '0.08em', textTransform: 'uppercase',
            alignSelf: 'flex-start',
          }}>
            {typeLabel}
          </span>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9', lineHeight: 1.3 }}>
            {frame.title}
          </span>
        </div>
        <button
          onClick={onClose}
          style={{
            background: 'none', border: 'none', color: textColors.secondary,
            cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: '0 2px',
            flexShrink: 0,
          }}
          aria-label="Close inspector"
        >×</button>
      </div>

      {/* ── Summary ─────────────────────────────────────────────────────────── */}
      <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.42)' }}>
        <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.65 }}>{frame.summary}</p>
      </div>

      {/* ── Implementation status ────────────────────────────────────────────── */}
      <div style={{
        padding: '14px 18px',
        borderBottom: '1px solid rgba(255,255,255,0.42)',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {/* Status badge row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            padding: '3px 9px', borderRadius: 4,
            background: `${STATUS_COLORS[status.level]}22`,
            border: `1px solid ${STATUS_COLORS[status.level]}55`,
            fontSize: 10, fontWeight: 700,
            color: accentText(STATUS_COLORS[status.level]),
            letterSpacing: '0.1em',
          }}>
            {STATUS_LABELS[status.level]}
          </span>
          {/* Coverage numbers */}
          <span style={{ fontSize: 11, color: textColors.secondary }}>
            {status.assetCount} {status.assetCount === 1 ? 'asset' : 'assets'}
            {' · '}
            {status.testCriteriaCount} {status.testCriteriaCount === 1 ? 'test' : 'tests'}
            {' · '}
            {status.checklistCount} {status.checklistCount === 1 ? 'task' : 'tasks'}
          </span>
        </div>

        {/* Blockers */}
        {blockers.length > 0 && (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {blockers.map(r => (
              <li key={r} style={{
                fontSize: 11, color: accentText(statusColors.blocked),
                display: 'flex', alignItems: 'flex-start', gap: 5,
              }}>
                <span style={{ flexShrink: 0, marginTop: 1 }}>⚠</span>
                <span>{REASON_LABELS[r]}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Spec gaps */}
        {specGaps.length > 0 && (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
            {specGaps.map(r => (
              <li key={r} style={{
                fontSize: 11, color: textColors.secondary,
                display: 'flex', alignItems: 'flex-start', gap: 5,
              }}>
                <span style={{ flexShrink: 0 }}>–</span>
                <span>{REASON_LABELS[r]}</span>
              </li>
            ))}
          </ul>
        )}

        {/* All-clear */}
        {status.level === 'ready' && (
          <p style={{ fontSize: 11, color: statusColors.spec, margin: 0 }}>
            ✓ Implementation spec complete
          </p>
        )}
      </div>

      {/* ── Implementation progress ─────────────────────────────────────────── */}
      {frameProgress && (
        (content.implementationChecklist?.length ?? 0) > 0 || (content.testCriteria?.length ?? 0) > 0
      ) && (
        <div style={{
          padding: '14px 18px',
          borderBottom: '1px solid rgba(255,255,255,0.42)',
          display: 'flex', flexDirection: 'column', gap: 16,
        }}>
          {content.implementationChecklist && content.implementationChecklist.length > 0 && (
            <ProgressChecklist
              label="Implementation Checklist"
              items={content.implementationChecklist}
              progress={frameProgress.checklist}
              accentColor={statusColors.spec}
              onChange={onChecklistChange}
            />
          )}
          {content.testCriteria && content.testCriteria.length > 0 && (
            <ProgressChecklist
              label="Test Criteria"
              items={content.testCriteria}
              progress={frameProgress.testCriteria}
              accentColor={statusColors.state}
              onChange={onTestCriterionChange}
            />
          )}
        </div>
      )}

      {/* ── Content fields ──────────────────────────────────────────────────── */}
      <div style={{ padding: '14px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {content.stakes && (
          <Field label="Stakes" value={content.stakes} color={statusColors.partial} />
        )}
        {content.designerNotes && (
          <Field label="Designer Notes" value={content.designerNotes} />
        )}
        {content.playerVisibleText && (
          <Field label="In-Game Text" value={content.playerVisibleText} color={statusColors.spec} />
        )}
        {content.authorOnlyNotes && content.authorOnlyNotes.length > 0 && (
          <Field
            label="Author Notes"
            value={content.authorOnlyNotes.map((s, i) => `${i + 1}. ${s}`).join('\n\n')}
            color={statusColors.accent}
          />
        )}
        {content.stateChanges && content.stateChanges.length > 0 && (
          <Field label="State Changes" value={content.stateChanges.join('\n')} color={statusColors.state} />
        )}
        {content.involvedCharacters && content.involvedCharacters.length > 0 && (
          <Field label="Characters" value={content.involvedCharacters.join('\n')} />
        )}
        {content.involvedFactions && content.involvedFactions.length > 0 && (
          <Field label="Factions" value={content.involvedFactions.join('\n')} />
        )}
        {content.possibleOutcomes && content.possibleOutcomes.length > 0 && (
          <Field
            label="Possible Outcomes"
            value={content.possibleOutcomes.map((o, i) => `${i + 1}. ${o}`).join('\n')}
          />
        )}
        {(frame.annotations ?? []).length > 0 && (
          <Field
            label="Annotations"
            value={(frame.annotations ?? []).map(a => {
              const label = ANNOTATION_LABELS[a.type] ?? a.type.replace(/_/g, ' ');
              return `${label}: ${a.text}`;
            }).join('\n\n')}
          />
        )}
        {frame.type === 'encounter' && (
          <CombatSpecFields spec={content.combatSpec} />
        )}
      </div>

      {/* ── Footer actions ────────────────────────────────────────────────────── */}
      <div style={{ padding: '14px 18px', borderTop: '1px solid rgba(255,255,255,0.42)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {onEditClick && (
          <button
            onClick={onEditClick}
            style={{
              display: 'block', width: '100%', padding: '10px 16px', textAlign: 'center',
              background: accent, color: pickBadgeTextColor(accent), border: 'none',
              fontWeight: 700, fontSize: 13, cursor: 'pointer',
              borderRadius: 6, letterSpacing: '0.02em',
            }}
          >
            Edit Beat ✎
          </button>
        )}
        {onDeleteClick && (
          <button
            type="button"
            onClick={onDeleteClick}
            style={{
              display: 'block', width: '100%', padding: '10px 16px', textAlign: 'center',
              background: 'rgba(239,68,68,0.12)', color: '#FCA5A5',
              border: '1px solid rgba(239,68,68,0.35)',
              fontWeight: 700, fontSize: 13, cursor: 'pointer',
              borderRadius: 6, letterSpacing: '0.02em',
            }}
          >
            Delete beat
          </button>
        )}
        {canOpenFramePage && (
          <>
            <a
              href={route}
              style={{
                display: 'block', padding: '10px 16px', textAlign: 'center',
                background: onEditClick ? 'rgba(255,255,255,0.05)' : accent,
                color: onEditClick ? textColors.secondary : pickBadgeTextColor(accent),
                border: onEditClick ? '1px solid rgba(255,255,255,0.42)' : 'none',
                fontWeight: 700, fontSize: 13, textDecoration: 'none',
                borderRadius: 6, letterSpacing: '0.02em',
              }}
            >
              Open Frame Page →
            </a>
            <p style={{ marginTop: 0, fontSize: 10, color: textColors.secondary, textAlign: 'center', fontFamily: 'monospace' }}>
              {route}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ─── ProgressChecklist ────────────────────────────────────────────────────────

interface ProgressChecklistProps {
  label: string;
  items: string[];
  progress: Record<string, boolean>;
  accentColor: string;
  onChange?: (index: number, complete: boolean) => void;
}

function ProgressChecklist({ label, items, progress, accentColor, onChange }: ProgressChecklistProps) {
  const doneCount = items.filter((_, i) => progress[String(i)] === true).length;
  const interactive = !!onChange;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <p id={`checklist-${label}`} style={{
          fontSize: 10, fontWeight: 700, color: accentText(accentColor),
          textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0,
        }}>
          {label}
        </p>
        <span style={{ fontSize: 10, color: textColors.secondary }}>
          {doneCount}/{items.length}
        </span>
      </div>
      {/* HU-002: each row is a real role="checkbox" — focusable, keyboard-
          operable (Enter/Space toggles), aria-checked reflects state. A
          read-only list (no onChange) exposes state via aria-disabled instead
          of being a dead <li onClick>. */}
      <ul
        role="group"
        aria-labelledby={`checklist-${label}`}
        style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 7 }}
      >
        {items.map((item, i) => {
          const done = progress[String(i)] === true;
          const toggle = () => onChange?.(i, !done);
          return (
            <li key={i} style={{ display: 'flex' }}>
              <span
                role="checkbox"
                aria-checked={done}
                aria-disabled={interactive ? undefined : true}
                aria-label={item}
                tabIndex={interactive ? 0 : -1}
                onClick={interactive ? toggle : undefined}
                onKeyDown={interactive ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
                    e.preventDefault();
                    toggle();
                  }
                } : undefined}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8, flex: 1,
                  cursor: interactive ? 'pointer' : 'default',
                  borderRadius: 3,
                }}
              >
                {/* Checkbox visual */}
                <span aria-hidden="true" style={{
                  width: 14, height: 14, borderRadius: 3, flexShrink: 0, marginTop: 2,
                  border: `1.5px solid ${done ? accentColor : textColors.secondary}`,
                  background: done ? `${accentColor}2a` : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'border-color 0.1s',
                }}>
                  {done && (
                    <span style={{ fontSize: 9, color: accentText(accentColor), lineHeight: 1, fontWeight: 900 }}>✓</span>
                  )}
                </span>
                {/* Item text */}
                <span style={{
                  fontSize: 12, color: textColors.secondary,
                  lineHeight: 1.5,
                  textDecoration: done ? 'line-through' : 'none',
                }}>
                  {item}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ─── Field ────────────────────────────────────────────────────────────────────

function CombatSpecFields({ spec }: { spec: CombatSpec | undefined }) {
  if (!spec || isEmptyCombatSpec(spec)) {
    return (
      <Field
        label="Combat Spec"
        value="No combat attachment — this encounter stays quest-logic. Empty combatSpec is valid."
      />
    );
  }
  const lines: string[] = [];
  if (spec.anticipation) lines.push(`Anticipation: ${spec.anticipation}`);
  if (spec.hit) lines.push(`Hit: ${spec.hit}`);
  if (spec.followThrough) lines.push(`Follow-through: ${spec.followThrough}`);
  if (spec.recovery) lines.push(`Recovery: ${spec.recovery}`);
  if (spec.ability) {
    const ap = spec.ability.ap !== undefined ? ` · AP ${spec.ability.ap}` : '';
    lines.push(`Ability: ${spec.ability.id}${ap}`);
  }
  return <Field label="Combat Spec" value={lines.join('\n')} color="#EF4444" />;
}

function Field({ label, value, color = '#94a3b8' }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <p style={{
        fontSize: 10, fontWeight: 700, color: accentText(color), textTransform: 'uppercase',
        letterSpacing: '0.1em', marginBottom: 6,
      }}>
        {label}
      </p>
      <p style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
        {value}
      </p>
    </div>
  );
}

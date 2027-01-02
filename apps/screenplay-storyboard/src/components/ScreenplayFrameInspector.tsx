// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { accentText } from '@storyboard-os/app-shell';
import {
  BEAT_STATUS_LABELS,
  formatPageEighths,
  getScreenplayBeatStatus,
  humanizeAnnotationType,
  humanizeFrameType,
  humanizeMissingReason,
  screenplayColors,
  type ScreenplayFrameContent,
  type ScreenplayFrameProgress,
  type StoryboardFrame,
} from '@storyboard-os/screenplay-domain';
import { textColors } from '@storyboard-os/core';

export interface ScreenplayFrameInspectorProps {
  readonly frame: StoryboardFrame;
  readonly frameHref?: string;
  readonly onClose: () => void;
  readonly onEditBeat?: () => void;
  readonly frameProgress?: ScreenplayFrameProgress;
  readonly onProgressChange?: (type: 'checklist' | 'test', index: number, complete: boolean) => void;
}

export default function ScreenplayFrameInspector({
  frame,
  frameHref,
  onClose,
  onEditBeat,
  frameProgress,
  onProgressChange,
}: ScreenplayFrameInspectorProps) {
  const content = (frame.content ?? {}) as ScreenplayFrameContent;
  const status = getScreenplayBeatStatus(frame);
  const statusColor = screenplayColors[status.level];

  return (
    <aside
      aria-label="Scene inspector"
      style={{
        width: 'min(340px, 100%)',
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
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 10,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: accentText(statusColor),
            padding: '2px 6px',
            borderRadius: 4,
            background: `${statusColor}18`,
            border: `1px solid ${statusColor}44`,
          }}
        >
          {BEAT_STATUS_LABELS[status.level]}
        </span>
        <span style={{ fontSize: 11, fontWeight: 700, color: textColors.secondary }}>
          {humanizeFrameType(frame.type)}
          {content.act ? ` · Act ${content.act}` : ''}
          {content.pageEighths ? ` · ${formatPageEighths(content.pageEighths)}p` : ''}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          style={{
            marginLeft: 'auto',
            background: 'none',
            border: 'none',
            color: textColors.secondary,
            fontSize: 18,
            cursor: 'pointer',
          }}
        >
          ×
        </button>
      </div>

      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 16, color: textColors.heading }}>{frame.title}</h2>
          {frame.summary && (
            <p style={{ margin: '6px 0 0', fontSize: 12, color: textColors.secondary, lineHeight: 1.5 }}>
              {frame.summary}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onEditBeat && (
            <button
              type="button"
              onClick={onEditBeat}
              style={{
                background: 'rgba(139,92,246,0.18)',
                border: '1px solid rgba(139,92,246,0.45)',
                borderRadius: 5,
                color: '#ddd6fe',
                fontSize: 12,
                fontWeight: 700,
                padding: '6px 10px',
                cursor: 'pointer',
              }}
            >
              Edit Scene
            </button>
          )}
          {frameHref && (
            <a
              href={frameHref}
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: '#93c5fd',
                textDecoration: 'none',
                padding: '6px 10px',
                borderRadius: 5,
                border: '1px solid rgba(59,130,246,0.35)',
              }}
            >
              Scene Page →
            </a>
          )}
        </div>

        {content.slugline && (
          <Section label="Slugline">
            <code
              style={{
                display: 'block',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: 12,
                fontWeight: 700,
                color: '#fef08a',
                background: 'rgba(245,158,11,0.12)',
                border: '1px solid rgba(245,158,11,0.3)',
                borderRadius: 5,
                padding: '6px 8px',
              }}
            >
              {content.slugline}
              {content.sceneNumber ? `  #${content.sceneNumber}#` : ''}
            </code>
          </Section>
        )}

        {(content.dramaticGoal || content.conflict || content.turn) && (
          <Section label="Dramatic Spine">
            {content.dramaticGoal && <KeyLine label="Goal" value={content.dramaticGoal} />}
            {content.conflict && <KeyLine label="Conflict" value={content.conflict} />}
            {content.turn && <KeyLine label="Turn" value={content.turn} />}
          </Section>
        )}

        {Array.isArray(content.characters) && content.characters.length > 0 && (
          <Section label="Characters">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {content.characters.map((c, i) => (
                <span
                  key={`${c}-${i}`}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 4,
                    background: 'rgba(20,184,166,0.14)',
                    border: '1px solid rgba(20,184,166,0.35)',
                    color: '#99f6e4',
                  }}
                >
                  {c}
                </span>
              ))}
            </div>
          </Section>
        )}

        {Array.isArray(content.actionLines) && content.actionLines.length > 0 && (
          <Section label="Action">
            {content.actionLines.map((line, i) => (
              <p key={i} style={{ margin: 0, fontSize: 12, color: textColors.primary, lineHeight: 1.55 }}>
                {line}
              </p>
            ))}
          </Section>
        )}

        {Array.isArray(content.dialogueBlocks) && content.dialogueBlocks.length > 0 && (
          <Section label="Dialogue Blocks">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {content.dialogueBlocks.map((block, i) => (
                <div
                  key={i}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 5,
                    background: block.dual ? 'rgba(139,92,246,0.12)' : 'rgba(255,255,255,0.03)',
                    border: block.dual
                      ? '1px solid rgba(139,92,246,0.4)'
                      : '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#f8fafc', letterSpacing: '0.05em' }}>
                      {block.speaker}
                    </span>
                    {block.dual && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: 3,
                          background: 'rgba(139,92,246,0.28)',
                          color: '#ddd6fe',
                        }}
                      >
                        DUAL ^
                      </span>
                    )}
                  </div>
                  {block.parenthetical && (
                    <div style={{ fontSize: 11, fontStyle: 'italic', color: textColors.secondary, marginBottom: 3 }}>
                      ({block.parenthetical})
                    </div>
                  )}
                  {block.lines.map((l, li) => (
                    <div key={li} style={{ fontSize: 12, color: textColors.primary, lineHeight: 1.45 }}>
                      {l}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Section>
        )}

        {Array.isArray(content.implementationChecklist) && content.implementationChecklist.length > 0 && (
          <Section label="Rewrite & Prep Checklist">
            {content.implementationChecklist.map((item, i) => {
              const checked = frameProgress?.checklist[String(i)] === true;
              return (
                <label
                  key={i}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: textColors.primary }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!onProgressChange}
                    onChange={e => onProgressChange?.('checklist', i, e.target.checked)}
                    style={{ marginTop: 2 }}
                  />
                  <span style={{ textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.65 : 1 }}>
                    {item}
                  </span>
                </label>
              );
            })}
          </Section>
        )}

        {Array.isArray(content.testCriteria) && content.testCriteria.length > 0 && (
          <Section label="Table-Read Criteria">
            {content.testCriteria.map((item, i) => {
              const checked = frameProgress?.testCriteria[String(i)] === true;
              return (
                <label
                  key={i}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: textColors.primary }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!onProgressChange}
                    onChange={e => onProgressChange?.('test', i, e.target.checked)}
                    style={{ marginTop: 2 }}
                  />
                  <span style={{ textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.65 : 1 }}>
                    {item}
                  </span>
                </label>
              );
            })}
          </Section>
        )}

        {status.missing.length > 0 && (
          <Section label="Open Items">
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#fdba74', lineHeight: 1.6 }}>
              {status.missing.map(r => (
                <li key={r}>{humanizeMissingReason(r)}</li>
              ))}
            </ul>
          </Section>
        )}

        {frame.annotations.length > 0 && (
          <Section label="Notes">
            {frame.annotations.map(ann => (
              <div
                key={ann.id}
                style={{
                  fontSize: 12,
                  color: textColors.secondary,
                  padding: '6px 8px',
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.42)',
                }}
              >
                <strong style={{ color: textColors.primary }}>{humanizeAnnotationType(ann.type)}:</strong> {ann.text}
              </div>
            ))}
          </Section>
        )}
      </div>
    </aside>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          color: textColors.secondary,
        }}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

function KeyLine({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ fontSize: 12, color: textColors.primary, lineHeight: 1.5 }}>
      <strong style={{ color: textColors.secondary }}>{label}:</strong> {value}
    </div>
  );
}

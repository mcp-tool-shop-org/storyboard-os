// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { accentText } from '@storyboard-os/app-shell';
import {
  TABLE_READ_LEVEL_LABELS,
  screenplayColors,
  type ScreenplayTableReadSignals,
  type StoryboardFrame,
} from '@storyboard-os/screenplay-domain';
import { textColors } from '@storyboard-os/core';

export interface ScreenplayTableReadDrawerProps {
  readonly signals: ScreenplayTableReadSignals;
  readonly frames: readonly StoryboardFrame[];
  readonly onSelectFrame: (id: string) => void;
  readonly onClose: () => void;
}

export default function ScreenplayTableReadDrawer({
  signals,
  frames,
  onSelectFrame,
  onClose,
}: ScreenplayTableReadDrawerProps) {
  const titleMap = new Map(frames.map(f => [f.id, f.title]));
  const color =
    signals.level === 'ready'
      ? screenplayColors.ready
      : signals.level === 'blocked'
        ? screenplayColors.blocked
        : signals.level === 'at_risk'
          ? screenplayColors.partial
          : screenplayColors.draft;

  return (
    <aside
      aria-label="Table-Read Signals"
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
            letterSpacing: '0.08em',
            padding: '2px 7px',
            borderRadius: 4,
            background: `${color}1a`,
            border: `1px solid ${color}44`,
            color: accentText(color),
          }}
        >
          {TABLE_READ_LEVEL_LABELS[signals.level]}
        </span>
        <span style={{ fontSize: 11, color: textColors.secondary }}>Table-Read (P)</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close table-read signals"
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

      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 12, color: textColors.primary, lineHeight: 1.5 }}>
          {signals.summary}
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
          }}
        >
          <StatTile label="Script Length" value={signals.formattedLength} />
          <StatTile label="Est. Runtime" value={`~${signals.estimatedRuntimeMinutes} min`} />
        </div>

        {signals.actRollups.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Heading>Act Rollup (1/8th Pages)</Heading>
            {signals.actRollups.map(act => (
              <div
                key={act.act}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  color: textColors.primary,
                  padding: '5px 8px',
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.03)',
                }}
              >
                <span>{act.act === 0 ? 'Unassigned' : `Act ${act.act}`} ({act.frameCount} beats)</span>
                <strong style={{ color: screenplayColors.amber }}>{act.formattedPages}p</strong>
              </div>
            ))}
          </div>
        )}

        {signals.dialogueDistribution.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Heading>Speaker Dialogue Distribution</Heading>
            {signals.dialogueDistribution.map(sp => (
              <div
                key={sp.speaker}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  color: textColors.primary,
                  padding: '4px 8px',
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.025)',
                }}
              >
                <span style={{ fontWeight: 700 }}>{sp.speaker}</span>
                <span style={{ color: textColors.secondary }}>
                  {sp.lineCount} lines · {sp.wordCount}w
                </span>
              </div>
            ))}
          </div>
        )}

        <SignalIdList
          label="Blocked Beats"
          ids={signals.blockedFrameIds}
          tone={screenplayColors.blocked}
          titleMap={titleMap}
          onSelect={onSelectFrame}
        />
        <SignalIdList
          label="Unearned Payoffs"
          ids={signals.unearnedPayoffFrameIds}
          tone={screenplayColors.blocked}
          titleMap={titleMap}
          onSelect={onSelectFrame}
        />
        <SignalIdList
          label="Open Setups"
          ids={signals.openSetupFrameIds}
          tone={screenplayColors.partial}
          titleMap={titleMap}
          onSelect={onSelectFrame}
        />
        <SignalIdList
          label="Untimed Scenes (0 eighths)"
          ids={signals.zeroEighthsSceneIds}
          tone={screenplayColors.partial}
          titleMap={titleMap}
          onSelect={onSelectFrame}
        />
        <SignalIdList
          label=">20-Line Speeches"
          ids={signals.longSpeechFrameIds}
          tone={screenplayColors.partial}
          titleMap={titleMap}
          onSelect={onSelectFrame}
        />

        {signals.wallpaperCharacters.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Heading>Wallpaper Characters (0 spoken lines)</Heading>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {signals.wallpaperCharacters.map(ch => (
                <span
                  key={ch}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 4,
                    color: screenplayColors.partial,
                    border: `1px solid ${screenplayColors.partial}55`,
                  }}
                >
                  {ch}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
        color: textColors.secondary,
      }}
    >
      {children}
    </span>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        padding: '8px 10px',
        borderRadius: 6,
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.42)',
      }}
    >
      <div style={{ fontSize: 10, color: textColors.secondary, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 800, color: textColors.heading, marginTop: 2 }}>{value}</div>
    </div>
  );
}

function SignalIdList({
  label,
  ids,
  tone,
  titleMap,
  onSelect,
}: {
  label: string;
  ids: readonly string[];
  tone: string;
  titleMap: Map<string, string>;
  onSelect: (id: string) => void;
}) {
  if (ids.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <Heading>{label}</Heading>
      {ids.map(id => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          style={{
            textAlign: 'left',
            padding: '6px 8px',
            borderRadius: 5,
            background: `${tone}14`,
            border: `1px solid ${tone}44`,
            color: '#f8fafc',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {titleMap.get(id) ?? id}
        </button>
      ))}
    </div>
  );
}

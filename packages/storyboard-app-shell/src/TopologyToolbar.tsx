// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / TopologyToolbar.tsx ──────────────────────────────
//
// Domain-agnostic manual topology authoring toolbar shared across all vertical
// `/projects/board` views (never mounted on zero-storage SSG reference routes).
// Supports Add Frame, Duplicate, Delete, Connect mode, Undo/Redo depth controls,
// and live BoardDensity telemetry without importing any domain vocabulary.
//
// ─────────────────────────────────────────────────────────────────────────────

import { accentText } from './colorParity';
import { useState } from 'react';
import type React from 'react';
import { statusColors, textColors, type BoardDensity } from '@storyboard-os/core';
import type { WorkspaceWatchState } from './fsaBridge';

export interface TopologyOption<TValue extends string = string> {
  readonly value: TValue;
  readonly label: string;
}

export interface TopologyBannerMessage {
  readonly text: string;
  readonly tone: 'warn' | 'error' | 'info';
}

export interface TopologyUndoControls {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undoDepth: number;
  readonly redoDepth: number;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
}

export interface TopologyWorkspaceWatchControls {
  readonly supported: boolean;
  readonly state: WorkspaceWatchState;
  readonly folderName: string | null;
  readonly pendingCount: number;
  readonly staleDigestCount: number;
  readonly onLinkFolder: () => void;
  readonly onUnlinkFolder: () => void;
  readonly onReauthorizeFolder: () => void;
}

export interface TopologyToolbarProps<
  TFrameType extends string = string,
  TConnType extends string = string,
> {
  readonly frameTypeOptions: ReadonlyArray<TopologyOption<TFrameType>>;
  readonly connectionTypeOptions: ReadonlyArray<TopologyOption<TConnType>>;
  readonly defaultFrameType?: TFrameType;
  readonly defaultConnectionType?: TConnType;
  readonly itemNoun?: string;
  readonly frames: ReadonlyArray<{ readonly id: string; readonly title: string }>;
  readonly selectedFrameId: string | null;
  readonly selectedConnectionId: string | null;
  readonly addDisabled?: boolean;
  readonly density?: BoardDensity;
  readonly banner?: TopologyBannerMessage | null;
  readonly undo?: TopologyUndoControls;
  readonly connectArmed: boolean;
  readonly connectFromId: string | null;
  readonly connectToId: string | null;
  readonly onArmConnect: (armed: boolean) => void;
  readonly onConnectFromChange: (id: string | null) => void;
  readonly onConnectToChange: (id: string | null) => void;
  readonly onAddFrame: (type: TFrameType) => boolean;
  readonly onDuplicateSelected?: () => void;
  readonly onAddConnection: (input: {
    fromFrameId: string;
    toFrameId: string;
    type: TConnType;
    label?: string;
  }) => boolean;
  readonly onDeleteSelected: () => void;
  /** Optional Feature Pass C3 patch review drawer opener. */
  readonly onOpenPatchReview?: () => void;
  /** Optional progressive File System Access / Blob pack saver. */
  readonly onSavePackToDisk?: () => void;
  /** Optional v1.8.0 zero-egress File System Access directory live-watch controls. */
  readonly workspaceWatch?: TopologyWorkspaceWatchControls;
}

const SELECT: React.CSSProperties = {
  background: 'rgba(15, 24, 42, 0.95)',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 5,
  color: '#e2e8f0',
  fontSize: 12,
  padding: '5px 8px',
  minWidth: 108,
};

const INPUT: React.CSSProperties = {
  ...SELECT,
  minWidth: 132,
};

const BTN: React.CSSProperties = {
  background: 'rgba(15,24,42,0.92)',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 5,
  color: '#cbd5e1',
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 700,
  padding: '5px 10px',
  whiteSpace: 'nowrap',
};

const BTN_ACCENT: React.CSSProperties = {
  ...BTN,
  background: 'rgba(139,92,246,0.18)',
  border: '1px solid rgba(139,92,246,0.4)',
  color: '#ddd6fe',
};

const BTN_DANGER: React.CSSProperties = {
  ...BTN,
  color: '#FCA5A5',
  border: '1px solid rgba(239,68,68,0.35)',
};

export function TopologyToolbar<
  TFrameType extends string = string,
  TConnType extends string = string,
>({
  frameTypeOptions,
  connectionTypeOptions,
  defaultFrameType,
  defaultConnectionType,
  itemNoun = 'beat',
  frames,
  selectedFrameId,
  selectedConnectionId,
  addDisabled = false,
  density,
  banner,
  undo,
  connectArmed,
  connectFromId,
  connectToId,
  onArmConnect,
  onConnectFromChange,
  onConnectToChange,
  onAddFrame,
  onDuplicateSelected,
  onAddConnection,
  onDeleteSelected,
  onOpenPatchReview,
  onSavePackToDisk,
  workspaceWatch,
}: TopologyToolbarProps<TFrameType, TConnType>) {
  const [frameType, setFrameType] = useState<TFrameType>(
    defaultFrameType ?? frameTypeOptions[0]?.value,
  );
  const [connType, setConnType] = useState<TConnType>(
    defaultConnectionType ?? connectionTypeOptions[0]?.value,
  );
  const [connLabel, setConnLabel] = useState('');

  const canDelete = Boolean(selectedFrameId || selectedConnectionId);
  const canDuplicate = Boolean(selectedFrameId && onDuplicateSelected && !addDisabled);
  const canCreateConnection = Boolean(
    connectFromId && connectToId && connectFromId !== connectToId,
  );

  function handleCreateConnection() {
    if (!connectFromId || !connectToId) return;
    const ok = onAddConnection({
      fromFrameId: connectFromId,
      toFrameId: connectToId,
      type: connType,
      label: connLabel.trim() || undefined,
    });
    if (ok) {
      setConnLabel('');
      onArmConnect(false);
      onConnectFromChange(null);
      onConnectToChange(null);
    }
  }

  function handleCancelConnect() {
    onArmConnect(false);
    onConnectFromChange(null);
    onConnectToChange(null);
    setConnLabel('');
  }

  const densityColor =
    density?.level === 'over'
      ? statusColors.blocked
      : density?.level === 'warn'
        ? statusColors.partial
        : textColors.secondary;

  return (
    <div
      style={{
        flexShrink: 0,
        maxHeight: '35%',
        overflow: 'auto',
        padding: 6,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        maxWidth: 680,
        pointerEvents: 'auto',
      }}
    >
      <div
        role="toolbar"
        aria-label="Board topology"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(11,17,32,0.9)',
          backdropFilter: 'blur(6px)',
          borderRadius: 8,
          padding: '6px 8px',
          border: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            color: textColors.secondary,
            fontWeight: 600,
          }}
        >
          Add {itemNoun}
          <select
            aria-label={`New ${itemNoun} type`}
            value={frameType}
            onChange={e => setFrameType(e.target.value as TFrameType)}
            style={SELECT}
          >
            {frameTypeOptions.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => onAddFrame(frameType)}
          disabled={addDisabled}
          style={{
            ...BTN_ACCENT,
            opacity: addDisabled ? 0.45 : 1,
            cursor: addDisabled ? 'not-allowed' : 'pointer',
          }}
        >
          + Add
        </button>

        {onDuplicateSelected && (
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!canDuplicate}
            title={`Duplicate selected ${itemNoun}`}
            style={{
              ...BTN,
              opacity: canDuplicate ? 1 : 0.45,
              cursor: canDuplicate ? 'pointer' : 'not-allowed',
            }}
          >
            Duplicate
          </button>
        )}

        <button
          type="button"
          aria-pressed={connectArmed}
          onClick={() => (connectArmed ? handleCancelConnect() : onArmConnect(true))}
          style={connectArmed ? BTN_ACCENT : BTN}
        >
          {connectArmed ? 'Cancel wire' : 'Connect'}
        </button>

        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={!canDelete}
          title="Delete selected frame or connection (Delete)"
          style={{
            ...BTN_DANGER,
            opacity: canDelete ? 1 : 0.45,
            cursor: canDelete ? 'pointer' : 'not-allowed',
          }}
        >
          Delete
        </button>

        {undo && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              marginLeft: 2,
              paddingLeft: 6,
              borderLeft: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <button
              type="button"
              onClick={undo.onUndo}
              disabled={!undo.canUndo}
              title={`Undo (Ctrl+Z) — ${undo.undoDepth} step${undo.undoDepth === 1 ? '' : 's'}`}
              aria-label="Undo"
              style={{
                ...BTN,
                padding: '5px 8px',
                opacity: undo.canUndo ? 1 : 0.4,
                cursor: undo.canUndo ? 'pointer' : 'not-allowed',
              }}
            >
              ↶ {undo.undoDepth > 0 ? undo.undoDepth : ''}
            </button>
            <button
              type="button"
              onClick={undo.onRedo}
              disabled={!undo.canRedo}
              title={`Redo (Ctrl+Shift+Z) — ${undo.redoDepth} step${undo.redoDepth === 1 ? '' : 's'}`}
              aria-label="Redo"
              style={{
                ...BTN,
                padding: '5px 8px',
                opacity: undo.canRedo ? 1 : 0.4,
                cursor: undo.canRedo ? 'pointer' : 'not-allowed',
              }}
            >
              ↷ {undo.redoDepth > 0 ? undo.redoDepth : ''}
            </button>
          </span>
        )}

        {(onOpenPatchReview || onSavePackToDisk || (workspaceWatch && workspaceWatch.supported)) && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              marginLeft: 2,
              paddingLeft: 6,
              borderLeft: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {onOpenPatchReview && (
              <button
                type="button"
                onClick={onOpenPatchReview}
                title="Open a .storyboard-patch.json contrastive proposal for side-by-side review"
                style={workspaceWatch && workspaceWatch.pendingCount > 0 ? BTN_ACCENT : BTN}
              >
                Review Patch{workspaceWatch && workspaceWatch.pendingCount > 0 ? ` (${workspaceWatch.pendingCount})` : ''}
              </button>
            )}
            {onSavePackToDisk && (
              <button
                type="button"
                onClick={onSavePackToDisk}
                title="Save .storyboard.json Project Pack to disk (uses File System Access handle when available)"
                style={BTN}
              >
                Save Pack
              </button>
            )}
            {workspaceWatch && workspaceWatch.supported && (
              workspaceWatch.state === 'PERMISSION_PROMPT_REQUIRED' ? (
                <button
                  type="button"
                  onClick={workspaceWatch.onReauthorizeFolder}
                  title="Workspace folder permission expired; click to re-authorize read/write access"
                  style={BTN_DANGER}
                >
                  Re-authorize Folder
                </button>
              ) : workspaceWatch.state === 'UNLINKED' || workspaceWatch.state === 'LINKING' ? (
                <button
                  type="button"
                  onClick={workspaceWatch.onLinkFolder}
                  title="Link a local workspace folder (zero-egress File System Access API) to auto-detect .storyboard-patch.json proposals and sync .storyboard.json"
                  style={BTN}
                >
                  Link Folder
                </button>
              ) : (
                <button
                  type="button"
                  onClick={workspaceWatch.onUnlinkFolder}
                  title={`Watching "${workspaceWatch.folderName ?? 'folder'}" (${workspaceWatch.state}${workspaceWatch.staleDigestCount > 0 ? ` · ${workspaceWatch.staleDigestCount} stale` : ''}) — click to unlink`}
                  style={BTN_ACCENT}
                >
                  ● {workspaceWatch.folderName ?? 'Linked'}
                </button>
              )
            )}
          </span>
        )}

        {density && density.level !== 'ok' && (
          <span
            role="status"
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: '2px 6px',
              borderRadius: 4,
              color: accentText(densityColor),
              border: `1px solid ${densityColor}55`,
              background: `${densityColor}18`,
              letterSpacing: '0.04em',
            }}
          >
            {density.frameCount} {itemNoun}s · {density.level.toUpperCase()}
          </span>
        )}
      </div>

      {connectArmed && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            background: 'rgba(15,24,42,0.95)',
            border: '1px solid rgba(139,92,246,0.35)',
            borderRadius: 8,
            padding: '8px 10px',
          }}
        >
          <select
            aria-label="Connection source"
            value={connectFromId ?? ''}
            onChange={e => onConnectFromChange(e.target.value || null)}
            style={SELECT}
          >
            <option value="">From {itemNoun}…</option>
            {frames.map(f => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          <span style={{ color: textColors.secondary, fontSize: 12 }}>→</span>
          <select
            aria-label="Connection target"
            value={connectToId ?? ''}
            onChange={e => onConnectToChange(e.target.value || null)}
            style={SELECT}
          >
            <option value="">To {itemNoun}…</option>
            {frames.map(f => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Connection type"
            value={connType}
            onChange={e => setConnType(e.target.value as TConnType)}
            style={SELECT}
          >
            {connectionTypeOptions.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            aria-label="Connection label"
            placeholder="Label (optional)"
            value={connLabel}
            onChange={e => setConnLabel(e.target.value)}
            style={INPUT}
          />
          <button
            type="button"
            onClick={handleCreateConnection}
            disabled={!canCreateConnection}
            style={{
              ...BTN_ACCENT,
              opacity: canCreateConnection ? 1 : 0.45,
              cursor: canCreateConnection ? 'pointer' : 'not-allowed',
            }}
          >
            Wire
          </button>
        </div>
      )}

      {banner && (
        <div
          role={banner.tone === 'error' ? 'alert' : 'status'}
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: '6px 10px',
            borderRadius: 6,
            background:
              banner.tone === 'error'
                ? 'rgba(220,38,38,0.16)'
                : banner.tone === 'warn'
                  ? 'rgba(249,115,22,0.16)'
                  : 'rgba(59,130,246,0.16)',
            border:
              banner.tone === 'error'
                ? '1px solid rgba(220,38,38,0.45)'
                : banner.tone === 'warn'
                  ? '1px solid rgba(249,115,22,0.45)'
                  : '1px solid rgba(59,130,246,0.45)',
            color: '#f1f5f9',
          }}
        >
          {banner.text}
        </div>
      )}
    </div>
  );
}

export default TopologyToolbar;

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / ViewControls.tsx ─────────────────────────────────
//
// Shared viewport controls calling ViewportHandle methods.
//
// ─────────────────────────────────────────────────────────────────────────────

import type React from 'react';
import type { ViewportHandle } from '@storyboard-os/canvas';
import { textColors } from '@storyboard-os/core';

export interface ViewControlsProps {
  canvasRef: React.RefObject<ViewportHandle | null>;
  scale: number;
  shortcutsEnabled?: boolean;
  onShortcutsChange?: (enabled: boolean) => void;
}

const BTN: React.CSSProperties = {
  background: 'rgba(15,24,42,0.92)',
  border: '1px solid rgba(255,255,255,0.42)',
  borderRadius: 5,
  color: '#94a3b8',
  minHeight: 30,
  minWidth: 30,
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1,
  padding: '6px 10px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'border-color 0.12s, color 0.12s',
  userSelect: 'none',
};

const BTN_HOVER: React.CSSProperties = {
  borderColor: 'rgba(255,255,255,0.58)',
  color: '#f1f5f9',
};

function CtrlBtn({
  label,
  title,
  onClick,
}: {
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      style={BTN}
      onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, BTN_HOVER)}
      onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, BTN)}
    >
      {label}
    </button>
  );
}

export function ViewControls({ canvasRef, scale, shortcutsEnabled = true, onShortcutsChange }: ViewControlsProps) {
  const pct = Math.round(scale * 100);

  return (
    <div
      style={{
        marginLeft: 'auto',
        minWidth: 0,
        maxWidth: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        zIndex: 20,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 4,
          pointerEvents: 'auto',
          background: 'rgba(11,17,32,0.75)',
          backdropFilter: 'blur(6px)',
          borderRadius: 7,
          padding: '4px 6px',
          border: '1px solid rgba(255,255,255,0.42)',
        }}
      >
        {onShortcutsChange && (
          <label style={{ display: 'flex', gap: 4, alignItems: 'center', minHeight: 30, color: textColors.primary, fontSize: 12 }}>
            <input type="checkbox" checked={shortcutsEnabled}
              onChange={e => onShortcutsChange(e.currentTarget.checked)} />
            Single-key shortcuts
          </label>
        )}
        <CtrlBtn
          label="Fit"
          title={shortcutsEnabled ? 'Fit board to screen (F)' : 'Fit board to screen'}
          onClick={() => canvasRef.current?.fitToFrames()}
        />
        <CtrlBtn
          label="1:1"
          title={shortcutsEnabled ? 'Reset zoom to 100% (0)' : 'Reset zoom to 100%'}
          onClick={() => canvasRef.current?.resetView()}
        />
        <div
          style={{
            width: 1,
            height: 18,
            background: 'rgba(255,255,255,0.08)',
            margin: '0 2px',
          }}
        />
        <CtrlBtn
          label="−"
          title={shortcutsEnabled ? 'Zoom out (−)' : 'Zoom out'}
          onClick={() => canvasRef.current?.zoomOut()}
        />
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: textColors.heading,
            minWidth: 36,
            textAlign: 'center',
            letterSpacing: '0.04em',
            userSelect: 'none',
          }}
        >
          {pct}%
        </span>
        <CtrlBtn
          label="+"
          title={shortcutsEnabled ? 'Zoom in (+)' : 'Zoom in'}
          onClick={() => canvasRef.current?.zoomIn()}
        />
      </div>
    </div>
  );
}

export default ViewControls;

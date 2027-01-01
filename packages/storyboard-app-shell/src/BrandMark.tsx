// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / BrandMark.tsx ────────────────────────────────────
//
// VP-014: Unified Storyboard OS `SO` wordmark + Handbook link carried across
// all three vertical app headers, plus SSR-safe `useCompactViewport` hook for
// VP-009 (<=1280px single-drawer mutual exclusion).
//
// ─────────────────────────────────────────────────────────────────────────────

import { accentText } from './colorParity';
import { useEffect, useState } from 'react';
import type React from 'react';
import { statusColors, textColors } from '@storyboard-os/core';
import { DEFAULT_COMPACT_BREAKPOINT, isCompactViewport } from './responsiveLayout';

export const HANDBOOK_URL = 'https://mcp-tool-shop-org.github.io/storyboard-os/handbook/';

export interface BrandMarkProps {
  /** Accent color matching the active vertical (default: statusColors.accent). */
  accent?: string;
  /** Optional home link for the `SO` badge (default: '/'). */
  homeHref?: string;
  /** Include a compact "Handbook" link beside the badge (default: true). */
  showHandbookLink?: boolean;
  /** Passive v1.6.0 slot for future vertical topology toolbars. */
  topologyToolbarSlot?: React.ReactNode;
}

/**
 * VP-014 compact brand badge (`SO`) + Handbook link shared by all 3 verticals.
 */
export function BrandMark({
  accent = statusColors.accent,
  homeHref = '/',
  showHandbookLink = true,
  topologyToolbarSlot,
}: BrandMarkProps) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
      }}
    >
      <a
        href={homeHref}
        title="Storyboard OS"
        aria-label="Storyboard OS Home"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 24,
          height: 24,
          borderRadius: 5,
          background: `${accent}22`,
          border: `1px solid ${accent}66`,
          color: accentText(accent),
          fontSize: 10,
          fontWeight: 800,
          letterSpacing: '0.06em',
          textDecoration: 'none',
          lineHeight: 1,
        }}
      >
        SO
      </a>
      {showHandbookLink && (
        <a
          href={HANDBOOK_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: textColors.secondary,
            textDecoration: 'none',
            padding: '2px 6px',
            borderRadius: 4,
            border: '1px solid rgba(255,255,255,0.08)',
            whiteSpace: 'nowrap',
          }}
        >
          Handbook
        </a>
      )}
      {topologyToolbarSlot}
    </span>
  );
}

/**
 * SSR-safe hook tracking whether the browser viewport is `<= breakpoint` px
 * (default 1280px, VP-009).
 */
export function useCompactViewport(breakpoint = DEFAULT_COMPACT_BREAKPOINT): boolean {
  const [compact, setCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isCompactViewport(window.innerWidth, breakpoint) : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setCompact(isCompactViewport(window.innerWidth, breakpoint));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [breakpoint]);

  return compact;
}

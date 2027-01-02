// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / ErrorBoundary.tsx ────────────────────────────────
//
// Shared React error boundary wrapping Konva-backed vertical islands. Renders
// a plain-text fallback card (never raw stack traces) with optional recovery
// navigation to the static SSG handoff brief or project list.
//
// ─────────────────────────────────────────────────────────────────────────────

import { accentText } from './colorParity';
import React from 'react';
import { statusColors, surfaces, textColors } from '@storyboard-os/core';

export interface ErrorBoundaryProps {
  /** The canvas or page subtree to guard. */
  children: React.ReactNode;
  /** Optional static handoff brief URL to navigate to on canvas mount failure. */
  handoffHref?: string;
  /** Override default "Canvas failed to load" heading. */
  fallbackTitle?: string;
  /** Override default fallback body copy. */
  fallbackBody?: string;
  /** Optional recovery link overriding `handoffHref`. */
  fallbackCtaHref?: string;
  fallbackCtaLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: unknown): ErrorBoundaryState {
    const message = err instanceof Error ? err.message : String(err);
    return { hasError: true, message };
  }

  componentDidCatch(err: unknown): void {
    if (typeof console !== 'undefined') {
      console.error('[StoryboardCanvas] render failed:', err);
    }
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    const title = this.props.fallbackTitle ?? 'Canvas failed to load';
    const body =
      this.props.fallbackBody ??
      (this.props.fallbackTitle
        ? 'This view could not be rendered. Your data is unchanged.'
        : 'The interactive board could not be rendered in this browser. Your data is unchanged — only the canvas view failed.');
    const href = this.props.fallbackCtaHref ?? this.props.handoffHref;
    const ctaLabel =
      this.props.fallbackCtaLabel ??
      (this.props.handoffHref && !this.props.fallbackCtaHref
        ? 'View the handoff brief →'
        : 'Continue →');

    return (
      <div role="alert" style={fallbackStyles.root}>
        <div style={fallbackStyles.card}>
          <span style={fallbackStyles.icon} aria-hidden="true">⚠</span>
          <h2 style={fallbackStyles.title}>{title}</h2>
          <p style={fallbackStyles.body}>{body}</p>
          {href && (
            <a href={href} style={fallbackStyles.cta}>
              {ctaLabel}
            </a>
          )}
          {this.state.message && (
            <details style={fallbackStyles.details}>
              <summary style={fallbackStyles.summary}>Technical details</summary>
              <pre style={fallbackStyles.pre}>{this.state.message}</pre>
            </details>
          )}
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;

const fallbackStyles: Record<string, React.CSSProperties> = {
  root: {
    width: '100%',
    height: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: surfaces.bgPage,
    color: textColors.primary,
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    padding: 24,
    boxSizing: 'border-box',
  },
  card: {
    maxWidth: 480,
    width: '100%',
    background: surfaces.bgChrome,
    border: `1px solid ${surfaces.border}`,
    borderRadius: 12,
    padding: 28,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    textAlign: 'left',
  },
  icon: {
    fontSize: 24,
    color: accentText(statusColors.blocked),
    lineHeight: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: 700,
    color: textColors.primary,
    margin: 0,
  },
  body: {
    fontSize: 13,
    color: textColors.secondary,
    lineHeight: 1.6,
    margin: 0,
  },
  cta: {
    fontSize: 13,
    fontWeight: 700,
    color: statusColors.accent,
    textDecoration: 'none',
    alignSelf: 'flex-start',
    padding: '8px 0',
  },
  details: {
    fontSize: 11,
    color: textColors.secondary,
    marginTop: 4,
  },
  summary: {
    cursor: 'pointer',
    color: textColors.secondary,
    fontSize: 11,
    fontWeight: 600,
  },
  pre: {
    background: '#0a0e18',
    border: '1px solid rgba(255,255,255,0.42)',
    borderRadius: 4,
    padding: 10,
    marginTop: 8,
    fontFamily: 'ui-monospace, monospace',
    fontSize: 11,
    color: textColors.secondary,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxHeight: 120,
    overflow: 'auto',
  },
};

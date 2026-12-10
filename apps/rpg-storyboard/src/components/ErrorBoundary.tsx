// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── rpg-storyboard / ErrorBoundary.tsx ──────────────────────────────────────
//
// React error boundary for the Konva-backed storyboard canvas.
//
// Konva mount failures (WebGL unavailable, react-konva version skew, OOM on
// large boards) currently blank the page — Astro hydrates `client:only="react"`
// and on a thrown render error the island silently unmounts. From a user's
// perspective, the URL loads to an empty navy background.
//
// The handoff page for a board is SSG'd HTML — it doesn't need Konva, React,
// or any client JS to render. So the right fallback when the canvas explodes
// is: "canvas broke, here's the handoff brief you can read instead." That
// keeps the user productive instead of stuck.
//
// We intentionally keep this small (class component + render-prop style) so
// every canvas-mounting page can wrap its island without pulling in a router
// or a heavy boundary library.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';

interface Props {
  /** The canvas (or other graphical) subtree to guard. */
  children: React.ReactNode;
  /**
   * Where to send the user if the canvas throws. Should point at the SSG
   * handoff page for the current board, which renders without React/Konva.
   */
  handoffHref?: string;
  /**
   * Override the default "Canvas failed to load" copy if a particular
   * surface wants different wording (e.g. project board vs template preview).
   */
  fallbackTitle?: string;
  /**
   * Override the canvas-only body. List/handoff surfaces must pass their own
   * copy so a throw does not claim "the interactive board" failed.
   */
  fallbackBody?: string;
  /** Optional recovery link when `handoffHref` is the wrong destination. */
  fallbackCtaHref?: string;
  fallbackCtaLabel?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: unknown): State {
    const message = err instanceof Error ? err.message : String(err);
    return { hasError: true, message };
  }

  componentDidCatch(err: unknown): void {
    // Surface to console so devs see something useful in production, but
    // don't throw further — the fallback UI is the user-facing recovery path.
    if (typeof console !== 'undefined') {
      console.error('[StoryboardCanvas] render failed:', err);
    }
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    const title = this.props.fallbackTitle ?? 'Canvas failed to load';
    const body = this.props.fallbackBody
      ?? (this.props.fallbackTitle
        ? 'This view could not be rendered. Your data is unchanged.'
        : 'The interactive board could not be rendered in this browser. Your data is unchanged — only the canvas view failed.');
    const href = this.props.fallbackCtaHref ?? this.props.handoffHref;
    const ctaLabel = this.props.fallbackCtaLabel
      ?? (this.props.handoffHref && !this.props.fallbackCtaHref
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

const fallbackStyles: Record<string, React.CSSProperties> = {
  root: {
    width: '100%',
    height: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#0f172a',
    color: '#f1f5f9',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    padding: 24,
    boxSizing: 'border-box',
  },
  card: {
    maxWidth: 480,
    width: '100%',
    background: '#0f1825',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 28,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    textAlign: 'left',
  },
  icon: {
    fontSize: 24,
    color: '#EF4444',
    lineHeight: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: 700,
    color: '#f1f5f9',
    margin: 0,
  },
  body: {
    fontSize: 13,
    color: '#94a3b8',
    lineHeight: 1.6,
    margin: 0,
  },
  cta: {
    fontSize: 13,
    fontWeight: 700,
    color: '#8B5CF6',
    textDecoration: 'none',
    alignSelf: 'flex-start',
    padding: '8px 0',
  },
  details: {
    fontSize: 11,
    color: '#475569',
    marginTop: 4,
  },
  summary: {
    cursor: 'pointer',
    color: '#64748b',
    fontSize: 11,
    fontWeight: 600,
  },
  pre: {
    background: '#0a0e18',
    border: '1px solid rgba(255,255,255,0.04)',
    borderRadius: 4,
    padding: 10,
    marginTop: 8,
    fontFamily: 'ui-monospace, monospace',
    fontSize: 11,
    color: '#94a3b8',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxHeight: 120,
    overflow: 'auto',
  },
};

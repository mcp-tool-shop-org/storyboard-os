// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / PatchReviewDrawer.tsx ────────────────────────────
//
// Feature Pass C3 + v1.8.0 Steering Governor browser review drawer for
// `.storyboard-patch.json` Contrastive Patch Proposals (2..4 distinct structural
// alternatives, optional `personaId` & `stanceLabel` chips, and multi-proposal
// queue switcher from linked workspace folders).
//
// Zero network egress (`connect-src 'none'` preserved): loads patches via
// linked `FileSystemDirectoryHandle`, `showOpenFilePicker`, or `<input type="file">`,
// diffs each variant side-by-side against the live board, warns when
// `basePackDigest` is stale, and commits the author's chosen variant as ONE step
// onto `useProjectHistory` so a single `Ctrl+Z` reverts cleanly.
//
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react';
import {
  statusColors,
  textColors,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import { resolveBadgeColors } from './colorParity';
import {
  preparePatchReview,
  type PatchReviewPreparationResult,
} from './patchReview';
import {
  isFileSystemAccessSupported,
  pickLocalJsonFileWithFsa,
  type DiscoveredPatchProposal,
} from './fsaBridge';

export interface PatchReviewDrawerProps<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
> {
  readonly domain: string;
  readonly currentBoard: TBoard;
  readonly expectedStoryboardId?: string;
  /** Optional live-watched pending proposals from `useWorkspaceFolderWatch`. */
  readonly pendingProposals?: readonly DiscoveredPatchProposal[];
  readonly activeProposalIndex?: number;
  readonly onSelectProposalIndex?: (index: number) => void;
  readonly onDismissProposal?: (proposalId: string) => void;
  readonly onAcceptVariant: (nextBoard: TBoard, variantId: string, proposalId?: string) => void;
  readonly onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isVisibleFocusable(el: HTMLElement, root: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    if (cur.hidden || cur.getAttribute('aria-hidden') === 'true') return false;
    if (cur.style.display === 'none' || cur.style.visibility === 'hidden') return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const computed = window.getComputedStyle(cur);
      if (computed.display === 'none' || computed.visibility === 'hidden') return false;
    }
    cur = cur.parentElement;
  }
  return true;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => isVisibleFocusable(el, container));
}

export function PatchReviewDrawer<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
>({
  domain,
  currentBoard,
  expectedStoryboardId,
  pendingProposals,
  activeProposalIndex = 0,
  onSelectProposalIndex,
  onDismissProposal,
  onAcceptVariant,
  onClose,
}: PatchReviewDrawerProps<TBoard>) {
  const [manualFilename, setManualFilename] = useState<string | null>(null);
  const [manualPatchText, setManualPatchText] = useState<string | null>(null);
  const [review, setReview] = useState<PatchReviewPreparationResult<TBoard> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousActive =
      typeof document !== 'undefined' ? document.activeElement : null;
    const aside = asideRef.current;

    if (aside) {
      const focusables = getFocusableElements(aside);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        aside.focus();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const container = asideRef.current;
        if (!container) return;
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active =
          typeof document !== 'undefined'
            ? (document.activeElement as HTMLElement | null)
            : null;
        if (e.shiftKey) {
          if (!active || active === first || active === container || !container.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', handleKeyDown, true);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', handleKeyDown, true);
      }
      if (
        previousActive &&
        'isConnected' in previousActive &&
        previousActive.isConnected &&
        typeof (previousActive as HTMLElement).focus === 'function'
      ) {
        (previousActive as HTMLElement).focus();
      }
    };
  }, []);

  const queuedProposal =
    !manualPatchText && pendingProposals && pendingProposals.length > 0
      ? pendingProposals[Math.min(activeProposalIndex, pendingProposals.length - 1)]
      : undefined;

  const effectiveFilename = manualFilename ?? queuedProposal?.filename ?? null;
  const effectiveText = manualPatchText ?? queuedProposal?.rawText ?? null;

  useEffect(() => {
    if (!effectiveText) {
      setReview(null);
      return;
    }
    setReview(preparePatchReview(effectiveText, currentBoard, domain, expectedStoryboardId));
  }, [effectiveText, currentBoard, domain, expectedStoryboardId]);

  function loadManualPatchText(text: string, name: string) {
    setManualFilename(name);
    setManualPatchText(text);
  }

  async function handlePickPatch() {
    if (isFileSystemAccessSupported()) {
      const picked = await pickLocalJsonFileWithFsa({
        description: 'Contrastive Patch Proposal (.storyboard-patch.json)',
        extensions: ['.json'],
      });
      if (picked.ok) {
        loadManualPatchText(picked.text, picked.filename);
        return;
      }
      if (picked.mode === 'cancelled') {
        return;
      }
    }
    fileInputRef.current?.click();
  }

  async function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    loadManualPatchText(text, file.name);
  }

  const personaChipStyle = resolveBadgeColors('#a78bfa', 'translucent', '#0f182a') ?? {
    backgroundHex: '#1e1b4b',
    textColor: '#ddd6fe',
    contrastRatio: 7,
  };
  const stanceChipStyle = resolveBadgeColors('#38bdf8', 'outline', '#0f182a') ?? {
    backgroundHex: '#0f182a',
    textColor: '#38bdf8',
    contrastRatio: 7,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Review Contrastive Patch Proposal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(2,6,23,0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      <aside
        ref={asideRef}
        tabIndex={-1}
        style={{
          width: 'min(780px, 94vw)',
          height: '100%',
          background: '#0c1324',
          borderLeft: '1px solid rgba(255,255,255,0.42)',
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          color: textColors.heading,
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid rgba(255,255,255,0.42)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#a78bfa' }}>
              Feature Pass C3 · Contrastive Patch Review
            </div>
            <strong style={{ fontSize: 15 }}>
              {effectiveFilename ? effectiveFilename : 'Load a .storyboard-patch.json proposal'}
            </strong>
          </div>

          {!manualPatchText && pendingProposals && pendingProposals.length > 0 && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 8px',
                borderRadius: 6,
                background: 'rgba(15,24,42,0.9)',
                border: '1px solid rgba(167,139,250,0.35)',
                fontSize: 11,
              }}
            >
              <span>
                {Math.min(activeProposalIndex + 1, pendingProposals.length)} of {pendingProposals.length} pending
              </span>
              {pendingProposals.length > 1 && onSelectProposalIndex && (
                <>
                  <button
                    type="button"
                    aria-label="Previous pending proposal"
                    disabled={activeProposalIndex <= 0}
                    onClick={() => onSelectProposalIndex(Math.max(0, activeProposalIndex - 1))}
                    style={{
                      background: 'none',
                      border: '1px solid rgba(255,255,255,0.42)',
                      borderRadius: 4,
                      color: '#e2e8f0',
                      cursor: activeProposalIndex > 0 ? 'pointer' : 'not-allowed',
                      opacity: activeProposalIndex > 0 ? 1 : 0.4,
                      padding: '1px 6px',
                    }}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    aria-label="Next pending proposal"
                    disabled={activeProposalIndex >= pendingProposals.length - 1}
                    onClick={() =>
                      onSelectProposalIndex(Math.min(pendingProposals.length - 1, activeProposalIndex + 1))
                    }
                    style={{
                      background: 'none',
                      border: '1px solid rgba(255,255,255,0.42)',
                      borderRadius: 4,
                      color: '#e2e8f0',
                      cursor: activeProposalIndex < pendingProposals.length - 1 ? 'pointer' : 'not-allowed',
                      opacity: activeProposalIndex < pendingProposals.length - 1 ? 1 : 0.4,
                      padding: '1px 6px',
                    }}
                  >
                    ▶
                  </button>
                </>
              )}
              {queuedProposal && onDismissProposal && (
                <button
                  type="button"
                  onClick={() => onDismissProposal(queuedProposal.proposalId)}
                  style={{
                    background: 'none',
                    border: '1px solid rgba(248,113,113,0.35)',
                    borderRadius: 4,
                    color: '#fca5a5',
                    cursor: 'pointer',
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '1px 6px',
                  }}
                >
                  Dismiss
                </button>
              )}
            </div>
          )}

          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            {manualPatchText && pendingProposals && pendingProposals.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setManualFilename(null);
                  setManualPatchText(null);
                }}
                style={{
                  background: 'rgba(15,24,42,0.9)',
                  border: '1px solid rgba(255,255,255,0.42)',
                  borderRadius: 5,
                  color: '#cbd5e1',
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '6px 10px',
                  cursor: 'pointer',
                }}
              >
                Back to Queue ({pendingProposals.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => void handlePickPatch()}
              style={{
                background: 'rgba(139,92,246,0.2)',
                border: '1px solid rgba(139,92,246,0.45)',
                borderRadius: 5,
                color: '#ddd6fe',
                fontSize: 12,
                fontWeight: 700,
                padding: '6px 10px',
                cursor: 'pointer',
              }}
            >
              {effectiveFilename ? 'Load Different Patch' : 'Open .storyboard-patch.json'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.storyboard-patch.json"
              onChange={handleFileInputChange}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close patch review drawer"
              style={{
                background: 'none',
                border: 'none',
                color: textColors.secondary,
                fontSize: 20,
                cursor: 'pointer',
                padding: '0 4px',
              }}
            >
              ×
            </button>
          </div>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!review && (
            <div
              style={{
                padding: 24,
                borderRadius: 8,
                border: '1px dashed rgba(255,255,255,0.42)',
                color: textColors.secondary,
                fontSize: 13,
                lineHeight: 1.6,
              }}
            >
              Generate a contrastive proposal locally with <code>storyboard-os patch propose</code>,{' '}
              <code>@storyboard-os/mcp</code> (<code>storyboard_propose_patch</code>), or{' '}
              <code>@mcptoolshop/sensor-dramaturg</code> (<code>dramaturg_pitch_variants</code>). Link a workspace folder on the toolbar to auto-detect new{' '}
              <code>.storyboard-patch.json</code> proposals, or open one manually to compare 2–4 alternatives side-by-side. Accepting a variant commits as a single step on the 50-step Undo stack (<code>Ctrl+Z</code> reverts cleanly).
            </div>
          )}

          {review && !review.ok && (
            <div
              role="alert"
              style={{
                padding: '12px 14px',
                borderRadius: 6,
                background: 'rgba(239,68,68,0.14)',
                border: '1px solid rgba(239,68,68,0.45)',
                fontSize: 13,
              }}
            >
              <strong>Invalid Patch Proposal ({review.code}):</strong> {review.message}
            </div>
          )}

          {review && review.ok && (
            <>
              {review.stale && (
                <div
                  role="alert"
                  style={{
                    padding: '10px 14px',
                    borderRadius: 6,
                    background: 'rgba(249,115,22,0.16)',
                    border: '1px solid rgba(249,115,22,0.45)',
                    fontSize: 12,
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Stale Base Pack Digest:</strong> This proposal was simulated against board digest{' '}
                  <code>{review.proposal.basePackDigest}</code>, but your current board digest is{' '}
                  <code>{review.currentDigest}</code>. Review the live re-simulated diffs carefully before accepting.
                </div>
              )}

              {review.proposal.authorNote && (
                <div style={{ fontSize: 12, color: textColors.secondary }}>
                  <strong>Note:</strong> {review.proposal.authorNote}
                </div>
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: 12,
                }}
              >
                {review.variants.map(sim => {
                  const densityColor =
                    sim.densityAfter?.level === 'over'
                      ? statusColors.blocked
                      : sim.densityAfter?.level === 'warn'
                        ? statusColors.partial
                        : statusColors.spec;
                  const resolvedProposalId =
                    queuedProposal?.proposalId ?? review.proposal.proposalId;

                  return (
                    <section
                      key={sim.variant.variantId}
                      style={{
                        padding: 14,
                        borderRadius: 8,
                        background: 'rgba(15,24,42,0.9)',
                        border: '1px solid rgba(255,255,255,0.42)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      {(sim.variant.personaId || sim.variant.stanceLabel) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {sim.variant.personaId && (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: 4,
                                background: personaChipStyle.backgroundHex,
                                color: personaChipStyle.textColor,
                                border: '1px solid rgba(167,139,250,0.45)',
                              }}
                            >
                              {sim.variant.personaId}
                            </span>
                          )}
                          {sim.variant.stanceLabel && (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: 4,
                                background: 'transparent',
                                color: stanceChipStyle.textColor,
                                border: `1px solid ${stanceChipStyle.textColor}99`,
                              }}
                            >
                              {sim.variant.stanceLabel}
                            </span>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 14 }}>{sim.variant.label}</strong>
                        <code style={{ fontSize: 10, color: '#a78bfa' }}>{sim.variant.variantId}</code>
                      </div>

                      <div style={{ fontSize: 12, color: textColors.primary, lineHeight: 1.5 }}>
                        <strong>Rationale:</strong> {sim.variant.rationale}
                      </div>
                      <div style={{ fontSize: 12, color: textColors.secondary, lineHeight: 1.5 }}>
                        <strong>Trade-offs:</strong> {sim.variant.tradeOffs}
                      </div>

                      {sim.ok ? (
                        <>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
                            <Chip text={`+${sim.addedFrameIds.length} added`} color={statusColors.spec} />
                            <Chip text={`~${sim.modifiedFrameIds.length} edited`} color={statusColors.state} />
                            <Chip text={`-${sim.removedFrameIds.length} removed`} color={statusColors.blocked} />
                            <Chip
                              text={`${sim.deltaConnections >= 0 ? '+' : ''}${sim.deltaConnections} edges`}
                              color="#94a3b8"
                            />
                            {sim.densityAfter && (
                              <Chip
                                text={`density: ${sim.densityAfter.level.toUpperCase()}`}
                                color={densityColor}
                              />
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: textColors.secondary }}>
                            {sim.variant.operations.length} op(s) · digest <code>{sim.resultDigest}</code>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (sim.resultBoard) {
                                onAcceptVariant(sim.resultBoard, sim.variant.variantId, resolvedProposalId);
                                onClose();
                              }
                            }}
                            style={{
                              marginTop: 'auto',
                              background: '#6d28d9',
                              border: 'none',
                              borderRadius: 6,
                              color: '#fff',
                              fontSize: 12,
                              fontWeight: 700,
                              padding: '8px 12px',
                              cursor: 'pointer',
                            }}
                          >
                            Accept &amp; Commit to Undo Stack
                          </button>
                        </>
                      ) : (
                        <div style={{ fontSize: 12, color: '#fca5a5' }}>
                          Cannot apply cleanly: {sim.issues[0]?.message ?? 'Simulation failed.'}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function Chip({ text, color }: { text: string; color: string }) {
  const resolved = resolveBadgeColors(color, 'translucent', '#0f182a');
  return (
    <span
      style={{
        padding: '2px 6px',
        borderRadius: 4,
        border: `1px solid ${color}55`,
        background: resolved ? resolved.backgroundHex : `${color}18`,
        color: resolved ? resolved.textColor : color,
        fontWeight: 700,
      }}
    >
      {text}
    </span>
  );
}

export default PatchReviewDrawer;

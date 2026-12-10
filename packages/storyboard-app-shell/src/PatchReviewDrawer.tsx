// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / PatchReviewDrawer.tsx ────────────────────────────
//
// Feature Pass C3 browser review drawer for `.storyboard-patch.json`
// Contrastive Patch Proposals (2..4 distinct structural alternatives).
//
// Zero network egress (`connect-src 'none'` preserved): loads patches via
// progressive `showOpenFilePicker` or `<input type="file">`, diffs each variant
// side-by-side against the live board, warns when `basePackDigest` is stale,
// and commits the author's chosen variant as ONE step onto `useProjectHistory`
// so a single `Ctrl+Z` reverts cleanly.
//
// ─────────────────────────────────────────────────────────────────────────────

import { useRef, useState } from 'react';
import {
  statusColors,
  textColors,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import {
  preparePatchReview,
  type PatchReviewPreparationResult,
} from './patchReview';
import { isFileSystemAccessSupported, pickLocalJsonFileWithFsa } from './fsaBridge';

export interface PatchReviewDrawerProps<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
> {
  readonly domain: string;
  readonly currentBoard: TBoard;
  readonly expectedStoryboardId?: string;
  readonly onAcceptVariant: (nextBoard: TBoard, variantId: string) => void;
  readonly onClose: () => void;
}

export function PatchReviewDrawer<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
>({
  domain,
  currentBoard,
  expectedStoryboardId,
  onAcceptVariant,
  onClose,
}: PatchReviewDrawerProps<TBoard>) {
  const [filename, setFilename] = useState<string | null>(null);
  const [review, setReview] = useState<PatchReviewPreparationResult<TBoard> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function loadPatchText(text: string, name: string) {
    setFilename(name);
    setReview(preparePatchReview(text, currentBoard, domain, expectedStoryboardId));
  }

  async function handlePickPatch() {
    if (isFileSystemAccessSupported()) {
      const picked = await pickLocalJsonFileWithFsa({
        description: 'Contrastive Patch Proposal (.storyboard-patch.json)',
        extensions: ['.json'],
      });
      if (picked.ok) {
        loadPatchText(picked.text, picked.filename);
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
    loadPatchText(text, file.name);
  }

  return (
    <div
      role="dialog"
      aria-label="Review Contrastive Patch Proposal"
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
        style={{
          width: 'min(760px, 94vw)',
          height: '100%',
          background: '#0c1324',
          borderLeft: '1px solid rgba(255,255,255,0.12)',
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          color: textColors.heading,
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#a78bfa' }}>
              Feature Pass C3 · Contrastive Patch Review
            </div>
            <strong style={{ fontSize: 15 }}>
              {filename ? filename : 'Load a .storyboard-patch.json proposal'}
            </strong>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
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
              {filename ? 'Load Different Patch' : 'Open .storyboard-patch.json'}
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
                color: textColors.muted,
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
                border: '1px dashed rgba(255,255,255,0.16)',
                color: textColors.secondary,
                fontSize: 13,
                lineHeight: 1.6,
              }}
            >
              Generate a contrastive proposal locally with <code>storyboard-os patch propose</code> or{' '}
              <code>@storyboard-os/mcp</code> (<code>storyboard_propose_patch</code>), then open the{' '}
              <code>.storyboard-patch.json</code> file here to compare 2–4 alternatives side-by-side. Accepting a variant commits as a single step on the 50-step Undo stack (<code>Ctrl+Z</code> reverts cleanly).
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
                  return (
                    <section
                      key={sim.variant.variantId}
                      style={{
                        padding: 14,
                        borderRadius: 8,
                        background: 'rgba(15,24,42,0.9)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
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
                          <div style={{ fontSize: 11, color: textColors.muted }}>
                            {sim.variant.operations.length} op(s) · digest <code>{sim.resultDigest}</code>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (sim.resultBoard) {
                                onAcceptVariant(sim.resultBoard, sim.variant.variantId);
                                onClose();
                              }
                            }}
                            style={{
                              marginTop: 'auto',
                              background: '#8B5CF6',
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
  return (
    <span
      style={{
        padding: '2px 6px',
        borderRadius: 4,
        border: `1px solid ${color}55`,
        background: `${color}18`,
        color,
        fontWeight: 700,
      }}
    >
      {text}
    </span>
  );
}

export default PatchReviewDrawer;

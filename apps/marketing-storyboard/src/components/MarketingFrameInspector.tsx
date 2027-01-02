// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / MarketingFrameInspector.tsx ───────────────────────
//
// Inspector panel for a selected marketing campaign frame.
// Renders:
//   - Frame type badge + title
//   - Summary
//   - Campaign beat status (from @storyboard-os/marketing-domain beatStatus)
//   - Marketing content fields: customer state, channel, message, assets,
//     approvals, conversion goals, metrics
//
// ─────────────────────────────────────────────────────────────────────────────

import {
    getCampaignBeatStatus,
    BLOCKING_REASONS,
    marketingColors,
    FRAME_TYPE_LABELS,
    humanizeMissingReason,
    humanizeAnnotationType,
    type CampaignBeatStatusLevel,
    type StoryboardFrame,
    type MarketingFrameType,
    type FrameProgress,
} from '@storyboard-os/marketing-domain';
import { accentText, pickBadgeTextColor } from '@storyboard-os/app-shell';
import { statusColors, statusLabels, textColors, typeScale, spacing } from '@storyboard-os/core';
import { resolveInspectorContent } from '../lib/frameContent';

// ─── Type display config ──────────────────────────────────────────────────────
// Accent per frame type comes from the shared token API so the inspector badge
// matches the card badge and legend (VP-002/003 discipline: one source of truth
// for every status hex). `launch_event` reads the marketing critical-path hue.

const TYPE_COLORS: Record<MarketingFrameType, string> = {
    audience: statusColors.state,
    message: statusColors.accent,
    touchpoint: statusColors.spec,
    asset: statusColors.partial,
    approval: statusColors.blocked,
    launch_event: marketingColors.critical,
    conversion: '#06B6D4',
    follow_up: '#6366F1',
    measurement: '#EC4899',
};

// ─── Status display config ────────────────────────────────────────────────────
// VP-005: the "ready" state is labeled 'SPEC' everywhere (statusLabels.ready) so
// the inspector agrees with the card badge and with the other verticals.

const STATUS_COLORS: Record<CampaignBeatStatusLevel, string> = {
    ready: statusColors.spec,
    partial: statusColors.partial,
    draft: statusColors.draft,
    blocked: statusColors.blocked,
};

const STATUS_LABELS: Record<CampaignBeatStatusLevel, string> = {
    ready: statusLabels.ready,   // 'SPEC'
    partial: statusLabels.partial,
    draft: statusLabels.draft,
    blocked: statusLabels.blocked,
};

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
    frame: StoryboardFrame;
    onClose: () => void;
    /** Optional edit button handler (provided on browser-authored project boards only). */
    onEditBeat?: () => void;
    /** Optional per-frame progress record (project boards only). */
    frameProgress?: FrameProgress;
    /** Optional interactive checklist/test progress callback (project boards only). */
    onProgressChange?: (type: 'checklist' | 'test', index: number, complete: boolean) => void;
}

export default function MarketingFrameInspector({
    frame,
    onClose,
    onEditBeat,
    frameProgress,
    onProgressChange,
}: Props) {
    const accent = TYPE_COLORS[frame.type];
    const status = getCampaignBeatStatus(frame);
    const content = resolveInspectorContent(frame);

    const blockers = status.missing.filter(r => BLOCKING_REASONS.has(r));
    const specGaps = status.missing.filter(
        r => !BLOCKING_REASONS.has(r) && r !== 'no_proof_points' && r !== 'no_launch_dependencies',
    );
    const annotations = frame.annotations ?? [];
    const hasOutcomes = Boolean(
        content.conversionGoal
        || content.conversionEvent
        || (content.metrics?.length ?? 0) > 0
        || (content.measurementEvents?.length ?? 0) > 0,
    );

    return (
        <aside
            aria-label={`Frame details: ${frame.title}`}
            style={{
                position: 'absolute', top: 48, right: 0, bottom: 0,
                width: `min(${spacing.panelWidth.wide}, 100%)`, maxWidth: '100%',
                background: '#0c1220',
                borderLeft: '1px solid rgba(255,255,255,0.42)',
                display: 'flex', flexDirection: 'column',
                overflowY: 'auto', zIndex: 20,
            }}>
            {/* ── Header ──────────────────────────────────────────────────────────── */}
            <div style={{
                padding: '14px 18px',
                borderBottom: '1px solid rgba(255,255,255,0.42)',
                display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
            }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{
                        display: 'inline-block', padding: '2px 8px', borderRadius: 4,
                        background: accent, fontSize: 10, fontWeight: 700,
                        color: pickBadgeTextColor(accent), letterSpacing: '0.08em', textTransform: 'uppercase',
                        alignSelf: 'flex-start',
                    }}>
                        {FRAME_TYPE_LABELS[frame.type]}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9', lineHeight: 1.3 }}>
                        {frame.title}
                    </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {onEditBeat && (
                        <button
                            type="button"
                            onClick={onEditBeat}
                            style={{
                                fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 4,
                                background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)',
                                color: '#86efac', cursor: 'pointer',
                            }}
                        >
                            Edit Beat ✎
                        </button>
                    )}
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
            </div>

            {/* ── Summary ─────────────────────────────────────────────────────────── */}
            <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.42)' }}>
                <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.65 }}>{frame.summary}</p>
            </div>

            {/* ── Campaign beat status ─────────────────────────────────────────────── */}
            <div style={{
                padding: '14px 18px',
                borderBottom: '1px solid rgba(255,255,255,0.42)',
                display: 'flex', flexDirection: 'column', gap: 10,
            }}>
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
                    <span style={{ fontSize: 11, color: textColors.secondary }}>
                        {status.assetCount} {status.assetCount === 1 ? 'asset' : 'assets'}
                        {' · '}
                        {status.metricsCount} {status.metricsCount === 1 ? 'metric' : 'metrics'}
                        {' · '}
                        {status.checklistCount} {status.checklistCount === 1 ? 'task' : 'tasks'}
                    </span>
                </div>

                {blockers.length > 0 && (
                    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {blockers.map(r => (
                            <li key={r} style={{ fontSize: 11, color: '#fca5a5', display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                                <span style={{ flexShrink: 0, marginTop: 1 }}>⚠</span>
                                <span>{humanizeMissingReason(r)}</span>
                            </li>
                        ))}
                    </ul>
                )}

                {specGaps.length > 0 && (
                    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {specGaps.map(r => (
                            <li key={r} style={{ fontSize: 11, color: '#94a3b8', display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                                <span style={{ flexShrink: 0 }}>–</span>
                                <span>{humanizeMissingReason(r)}</span>
                            </li>
                        ))}
                    </ul>
                )}

                {status.level === 'ready' && (
                    <span style={{ fontSize: 11, color: '#22C55E' }}>✓ All campaign requirements met</span>
                )}
            </div>

            {/* ── Campaign-specific content fields ──────────────────────────────────── */}
            <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>

                {/* Objective */}
                {content.objective && (
                    <ContentSection title="Objective">
                        <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }}>{content.objective}</p>
                    </ContentSection>
                )}

                {/* Audience segment */}
                {content.audienceSegment && (
                    <ContentSection title="Audience Segment">
                        <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }}>{content.audienceSegment}</p>
                    </ContentSection>
                )}

                {/* Channel */}
                {content.channel && (
                    <ContentSection title="Channel">
                        <span style={{
                            display: 'inline-block', fontSize: 11, fontWeight: 600,
                            padding: '2px 8px', borderRadius: 4,
                            background: '#22C55E18', border: '1px solid #22C55E33', color: '#22C55E',
                        }}>
                            {content.channel}
                        </span>
                    </ContentSection>
                )}

                {/* Message claim */}
                {content.messageClaim && (
                    <ContentSection title="Message Claim">
                        <p style={{
                            fontSize: 12, color: '#f1f5f9', lineHeight: 1.6,
                            fontStyle: 'italic', borderLeft: `2px solid ${accent}`,
                            paddingLeft: 10,
                        }}>
                            "{content.messageClaim}"
                        </p>
                    </ContentSection>
                )}

                {/* Customer state before → after */}
                {((content.customerStateBefore?.length ?? 0) > 0 || (content.customerStateAfter?.length ?? 0) > 0) && (
                    <ContentSection title="Customer State Transition">
                        {content.customerStateBefore && content.customerStateBefore.length > 0 && (
                            <div style={{ marginBottom: 8 }}>
                                <span style={{ fontSize: 10, color: '#fca5a5', fontWeight: 600, letterSpacing: '0.06em' }}>BEFORE</span>
                                <ul style={{ margin: '4px 0 0', padding: '0 0 0 14px', listStyle: 'disc' }}>
                                    {content.customerStateBefore.map((s, i) => (
                                        <li key={i} style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>{s}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {content.customerStateAfter && content.customerStateAfter.length > 0 && (
                            <div>
                                <span style={{ fontSize: 10, color: '#22C55E', fontWeight: 600, letterSpacing: '0.06em' }}>AFTER</span>
                                <ul style={{ margin: '4px 0 0', padding: '0 0 0 14px', listStyle: 'disc' }}>
                                    {content.customerStateAfter.map((s, i) => (
                                        <li key={i} style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>{s}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </ContentSection>
                )}

                {/* Proof points */}
                {content.proofPoints && content.proofPoints.length > 0 && (
                    <ContentSection title="Proof Points">
                        <ul style={{ margin: 0, padding: '0 0 0 14px', listStyle: 'disc' }}>
                            {content.proofPoints.map((p, i) => (
                                <li key={i} style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>{p}</li>
                            ))}
                        </ul>
                    </ContentSection>
                )}

                {/* Objections handled */}
                {content.objectionsHandled && content.objectionsHandled.length > 0 && (
                    <ContentSection title="Objections Handled">
                        <ul style={{ margin: 0, padding: '0 0 0 14px', listStyle: 'disc' }}>
                            {content.objectionsHandled.map((o, i) => (
                                <li key={i} style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>{o}</li>
                            ))}
                        </ul>
                    </ContentSection>
                )}

                {/* Required assets */}
                {content.requiredAssets && content.requiredAssets.length > 0 && (
                    <ContentSection title="Required Assets">
                        <ul style={{ margin: 0, padding: '0 0 0 14px', listStyle: 'disc' }}>
                            {content.requiredAssets.map((a, i) => (
                                <li key={i} style={{ fontSize: 11, color: '#F97316', lineHeight: 1.5 }}>{a}</li>
                            ))}
                        </ul>
                    </ContentSection>
                )}

                {/* Approval requirements */}
                {content.approvalRequirements && content.approvalRequirements.length > 0 && (
                    <ContentSection title="Approval Requirements">
                        <ul style={{ margin: 0, padding: '0 0 0 14px', listStyle: 'disc' }}>
                            {content.approvalRequirements.map((a, i) => (
                                <li key={i} style={{ fontSize: 11, color: '#fca5a5', lineHeight: 1.5 }}>{a}</li>
                            ))}
                        </ul>
                    </ContentSection>
                )}

                {/* Launch dependencies */}
                {content.launchDependencies && content.launchDependencies.length > 0 && (
                    <ContentSection title="Launch Dependencies">
                        <ul style={{ margin: 0, padding: '0 0 0 14px', listStyle: 'disc' }}>
                            {content.launchDependencies.map((d, i) => (
                                <li key={i} style={{ fontSize: 11, color: '#F59E0B', lineHeight: 1.5 }}>{d}</li>
                            ))}
                        </ul>
                    </ContentSection>
                )}

                {/* Constraints — legal / brand annotations (not card badges) */}
                {annotations.length > 0 && (
                    <ContentSection title="Constraints">
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {annotations.map((a, i) => (
                                <li key={a.id || i} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    <span style={{ fontSize: 10, fontWeight: 700, color: '#F59E0B', letterSpacing: '0.06em' }}>
                                        {humanizeAnnotationType(a.type)}
                                    </span>
                                    <span style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.5 }}>{a.text}</span>
                                </li>
                            ))}
                        </ul>
                    </ContentSection>
                )}

                {/* Outcomes — conversion + measurement (inspector only, not the card) */}
                {hasOutcomes && (
                    <ContentSection title="Outcomes">
                        {content.conversionGoal && (
                            <div style={{ marginBottom: 8 }}>
                                <span style={{ fontSize: 10, color: '#06B6D4', fontWeight: 600, letterSpacing: '0.06em' }}>CONVERSION GOAL</span>
                                <p style={{ fontSize: 12, color: '#06B6D4', lineHeight: 1.6, margin: '4px 0 0' }}>{content.conversionGoal}</p>
                            </div>
                        )}
                        {content.conversionEvent && (
                            <div style={{ marginBottom: 8 }}>
                                <span style={{ fontSize: 10, color: '#06B6D4', fontWeight: 600, letterSpacing: '0.06em' }}>CONVERSION EVENT</span>
                                <p style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.5, margin: '4px 0 0', fontFamily: 'ui-monospace, monospace' }}>
                                    {content.conversionEvent.id}
                                    <span style={{ color: '#94a3b8', fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}>
                                        {' — '}{content.conversionEvent.name}
                                    </span>
                                </p>
                            </div>
                        )}
                        {content.metrics && content.metrics.length > 0 && (
                            <div style={{ marginBottom: (content.measurementEvents?.length ?? 0) > 0 ? 8 : 0 }}>
                                <span style={{ fontSize: 10, color: '#f9a8d4', fontWeight: 600, letterSpacing: '0.06em' }}>METRICS</span>
                                <ul style={{ margin: '4px 0 0', padding: '0 0 0 14px', listStyle: 'disc' }}>
                                    {content.metrics.map((m, i) => (
                                        <li key={i} style={{ fontSize: 11, color: '#f9a8d4', lineHeight: 1.5 }}>{m}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {content.measurementEvents && content.measurementEvents.length > 0 && (
                            <div>
                                <span style={{ fontSize: 10, color: '#f9a8d4', fontWeight: 600, letterSpacing: '0.06em' }}>MEASUREMENT EVENTS</span>
                                <ul style={{ margin: '4px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    {content.measurementEvents.map((ev, i) => (
                                        <li key={ev.id || i} style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.5, fontFamily: 'ui-monospace, monospace' }}>
                                            {ev.id}
                                            <span style={{ color: '#94a3b8', fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}>
                                                {' — '}{ev.name} ({ev.source})
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </ContentSection>
                )}

                {/* Implementation checklist */}
                {content.implementationChecklist && content.implementationChecklist.length > 0 && (
                    <ContentSection title="Implementation Checklist">
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {content.implementationChecklist.map((item, i) => {
                                const checked = frameProgress?.checklist[String(i)] === true;
                                return (
                                    <li key={i} style={{ fontSize: 11, color: checked ? '#86efac' : '#94a3b8', lineHeight: 1.6, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                                        {onProgressChange ? (
                                            <label style={{ display: 'flex', gap: 6, alignItems: 'flex-start', cursor: 'pointer' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={(e) => onProgressChange('checklist', i, e.target.checked)}
                                                    style={{ marginTop: 3 }}
                                                />
                                                <span style={{ textDecoration: checked ? 'line-through' : 'none' }}>{item}</span>
                                            </label>
                                        ) : (
                                            <>
                                                <span style={{ color: textColors.heading, flexShrink: 0 }}>☐</span>
                                                <span>{item}</span>
                                            </>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </ContentSection>
                )}

                {/* Test criteria */}
                {content.testCriteria && content.testCriteria.length > 0 && (
                    <ContentSection title="Test Criteria">
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {content.testCriteria.map((t, i) => {
                                const checked = frameProgress?.testCriteria[String(i)] === true;
                                return (
                                    <li key={i} style={{ fontSize: 11, color: checked ? '#93c5fd' : '#94a3b8', lineHeight: 1.6, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                                        {onProgressChange ? (
                                            <label style={{ display: 'flex', gap: 6, alignItems: 'flex-start', cursor: 'pointer' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={(e) => onProgressChange('test', i, e.target.checked)}
                                                    style={{ marginTop: 3 }}
                                                />
                                                <span style={{ textDecoration: checked ? 'line-through' : 'none' }}>{t}</span>
                                            </label>
                                        ) : (
                                            <>
                                                <span style={{ color: '#93c5fd', flexShrink: 0 }}>✦</span>
                                                <span>{t}</span>
                                            </>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </ContentSection>
                )}

                {/* Owner notes */}
                {content.ownerNotes?.trim() && (
                    <ContentSection title="Owner Notes">
                        <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }}>{content.ownerNotes}</p>
                    </ContentSection>
                )}
            </div>
        </aside>
    );
}

// ─── ContentSection helper ────────────────────────────────────────────────────

function ContentSection({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, color: textColors.secondary, textTransform: 'uppercase', letterSpacing: typeScale.tracking.wide, fontWeight: 600 }}>
                {title}
            </span>
            {children}
        </div>
    );
}

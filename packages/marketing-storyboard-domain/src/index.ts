// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/marketing-domain ─────────────────────────────────────────
//
// Marketing campaign authoring domain contract.
// Re-exports everything the marketing-storyboard app and its tests need.
//
// ─────────────────────────────────────────────────────────────────────────────

export { VERSION } from './version';

export type {
    MarketingFrameType,
    MarketingAnnotationType,
    MarketingTemplateId,
    MarketingFrameContent,
    MarketingConversionEvent,
    MarketingMeasurementEvent,
    FrameAnnotation,
    StoryboardFrame,
    Storyboard,
    StoryboardProject,
    StoryboardTemplateDefinition,
    MarketingConnectionType,
    StoryboardConnection,
    CreateStoryboardInput,
} from './schema';

export { BOARD_SCHEMA_VERSION } from './schema';

export {
    MARKETING_TEMPLATES,
    getMarketingTemplate,
    createCampaignFromTemplate,
    listPublishedCampaigns,
    PUBLISHED_TEMPLATE_CAMPAIGN_IDS,
} from './templates';

export {
    validateStoryboard,
    validateMarketingStoryboard,
} from './validate';

export type {
    StoryboardValidationError,
    StoryboardValidationResult,
} from './validate';

export { launchRpgStoryboardCampaign } from './demo-campaign';

export {
    getMarketingFrameSignal,
    getMarketingCardLine,
    getMarketingFrameBadges,
    getSegmentPathCount,
    marketingColors,
} from './frameSignals';

export type {
    FrameReadiness,
    MarketingFrameSignal,
    FrameBadgeDescriptor,
} from './frameSignals';

export {
    getCampaignBeatStatus,
    getCampaignReadiness,
    BLOCKING_REASONS,
} from './beatStatus';

export {
    FRAME_TYPE_LABELS,
    CONNECTION_TYPE_LABELS,
    MISSING_REASON_LABELS,
    BEAT_STATUS_LABELS,
    ANNOTATION_TYPE_LABELS,
    humanizeFrameType,
    humanizeConnectionType,
    humanizeMissingReason,
    humanizeBeatStatus,
    humanizeAnnotationType,
} from './labels';

export type {
    CampaignBeatStatusLevel,
    MissingSpecReason,
    CampaignBeatStatus,
    CampaignReadinessSummary,
} from './beatStatus';

export {
    generateCampaignHandoff,
    generateCampaignMarkdown,
    generateProjectCampaignHandoff,
    generateProjectCampaignMarkdown,
    serializeProjectCampaignHandoffJson,
    validateCampaignHandoff,
    validateProjectCampaignHandoff,
    HANDOFF_FORMAT_VERSION,
    CAMPAIGN_HANDOFF_SCHEMA_ID,
    PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID,
} from './handoff';

export type {
    HandoffBranch,
    CampaignHandoffAnnotation,
    CampaignHandoffBeat,
    CampaignHandoffReadiness,
    CampaignHandoffLaunch,
    CampaignHandoff,
    CampaignHandoffValidationError,
    CampaignHandoffValidationResult,
    ProjectCampaignHandoffBeat,
    ProjectCampaignHandoff,
} from './handoff';

export {
    adaptCampaignHandoffToAssetPack,
    adaptCampaignHandoffToEventMap,
    adaptCampaignHandoffToChecklistPack,
    fallbackEventId,
    InvalidCampaignHandoffError,
} from './adapters';

export type {
    CampaignAssetRow,
    CampaignEventMap,
    CampaignEventMapEntry,
} from './adapters';

export {
    createCampaignProject,
    updateFramePosition,
    updateFrameBasics,
    updateFrameContent,
    updateFrameAnnotations,
    updateMarketingBeat,
    setChecklistItemComplete,
    setTestCriterionComplete,
    getFrameProgress,
    getProjectProgress,
    MARKETING_FRAME_TYPES,
    MARKETING_CONNECTION_TYPES,
    defaultMarketingFrameContent,
    addMarketingFrame,
    duplicateMarketingFrame,
    removeMarketingFrame,
    addMarketingConnection,
    updateMarketingConnection,
    removeMarketingConnection,
} from './project';

export type {
    MarketingStoryboardProject,
    CreateCampaignProjectInput,
    FramePosition,
    FrameBasicsPatch,
    MarketingBeatPatch,
    FrameProgress,
    ProjectProgress,
    ProjectProgressSummary,
    MarketingTopologyFailReason,
    MarketingTopologyOk,
    MarketingTopologyFail,
    MarketingTopologyResult,
    AddMarketingFrameInput,
    AddMarketingConnectionInput,
    MarketingConnectionPatch,
} from './project';

export {
    isPreLaunchFrame,
    isForwardCampaignEdge,
    getCampaignLaunchReadiness,
    getCampaignCriticalPath,
    getApprovalGateSignals,
    getMeasurementLoopSignals,
    LAUNCH_READINESS_LABELS,
} from './launchReadiness';

export type {
    LaunchReadinessLevel,
    LaunchReadinessSummary,
    ApprovalGateSignal,
    MeasurementLoopSignal,
} from './launchReadiness';

export {
    gateCampaignHandoff,
    isProjectCampaignHandoff,
} from './compileGate';
export type { MarketingCompilableHandoff } from './compileGate';

export {
    escapeCsvCell,
    compileCampaignToTasksJson,
    compileCampaignToCsv,
} from './compileCampaignTasks';
export type {
    MarketingCompiledTaskKind,
    MarketingCompiledTaskRow,
    MarketingTaskManifest,
} from './compileCampaignTasks';

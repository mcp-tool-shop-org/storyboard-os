// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── rpg-domain / worldForge.ts ──────────────────────────────────────────────
//
// One-way world-forge pack compile of schema-valid QuestHandoff / ProjectHandoff.
// Pack layout lives here, not on FrameContent. There is no reverse-import onto
// the Konva graph.
//
// v1.8.0 (`schemaVersion: '1.1.0'`): Additively emits spatial 2D/2.5D zone
// bindings, entry/state triggers, encounter fidelity metadata across AI RPG
// Engine / Unreal 5 / Godot 4, cross-zone gates, player_spawn placement,
// per-frame traceability, and compilation advisories while keeping all v1.7.0
// top-level fields (`format`, `version: 1`, `source`, `quest`, `nodes`, `combat`)
// 100% backward-compatible.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { CombatSpec } from './schema';
import type { HandoffBeat } from './handoff';
import { normalizeCombatSpec } from './combatSpec';
import { isProjectHandoff, requireSchemaValidHandoff } from './compileGate';

export const WORLD_FORGE_PACK_FORMAT = 'world-forge-pack' as const;
export const WORLD_FORGE_PACK_VERSION = 1 as const;
export const WORLD_FORGE_PACK_SCHEMA_VERSION = '1.1.0' as const;

export const AI_RPG_NATIVE_ENCOUNTER_TYPES = [
  'ambush',
  'patrol',
  'horde',
  'duel',
] as const;

export type AiRpgNativeEncounterType =
  (typeof AI_RPG_NATIVE_ENCOUNTER_TYPES)[number];

export type WorldForgeEncounterType =
  | AiRpgNativeEncounterType
  | 'boss'
  | 'social'
  | 'puzzle'
  | 'hazard'
  | 'combat';

export type AiRpgEncounterFidelity =
  | 'native'
  | 'translated_to_duel'
  | 'omitted_non_combat';

const AI_RPG_NATIVE_SET: ReadonlySet<string> = new Set(AI_RPG_NATIVE_ENCOUNTER_TYPES);

/**
 * Resolve how AI RPG Engine handles a Storyboard OS encounter type when
 * imported via World Forge:
 * - `ambush` / `patrol` / `horde` / `duel` load natively.
 * - `boss` is translated to `duel` by World Forge.
 * - `hazard`, `social`, `puzzle` (and legacy `combat`) are not native combat
 *   anchors in AI RPG Engine.
 */
export function resolveAiRpgEncounterFidelity(
  encounterType: WorldForgeEncounterType,
): AiRpgEncounterFidelity {
  if (AI_RPG_NATIVE_SET.has(encounterType)) return 'native';
  if (encounterType === 'boss') return 'translated_to_duel';
  return 'omitted_non_combat';
}

export type WorldForgeTriggerKind =
  | 'zone_enter'
  | 'zone_exit'
  | 'npc_interact'
  | 'item_pickup'
  | 'flag_threshold';

export type WorldForgeGateKind =
  | 'flag_lock'
  | 'key_item'
  | 'quest_stage'
  | 'faction_rep'
  | 'stratum_link';

export interface WorldForgePackSource {
  kind: 'quest' | 'project';
  schema: string;
  id: string;
  title: string;
  formatVersion: 1;
  projectId?: string;
  storyboardId?: string;
}

export interface WorldForgePackBranch {
  type: string;
  toId: string;
  label?: string;
}

export interface WorldForgePackNode {
  id: string;
  type: string;
  title: string;
  summary: string;
  entry: string[];
  exit: string[];
  state: string[];
  assets: string[];
  tests: string[];
  checklist: string[];
  branches: WorldForgePackBranch[];
}

export interface WorldForgePackCombat {
  beatId: string;
  anticipation?: string;
  hit?: string;
  followThrough?: string;
  recovery?: string;
  ability?: { resourceId: string; ap?: number };
}

export interface WorldForgeEntityPlacement {
  readonly placementId: string;
  readonly entityKind: 'player_spawn' | 'npc' | 'enemy' | 'merchant' | 'item';
  readonly templateId: string;
  readonly sourceFrameId: string;
  readonly localTile: { readonly x: number; readonly y: number };
}

export interface WorldForgeZoneBinding {
  readonly zoneId: string;
  readonly label: string;
  readonly mode: 'dungeon' | 'district' | 'world' | 'interior' | 'wilderness';
  readonly sourceFrameIds: readonly string[];
  readonly gridBounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly spatial25D: {
    readonly stratumZIndex: number;
    readonly elevationMeters: number;
    readonly parallaxFactor: number;
  };
  readonly entityPlacements: readonly WorldForgeEntityPlacement[];
}

export interface WorldForgeTriggerBinding {
  readonly triggerId: string;
  readonly zoneId: string;
  readonly sourceFrameId: string;
  readonly triggerKind: WorldForgeTriggerKind;
  readonly conditionExpr: string;
  readonly requiredFlags: readonly string[];
  readonly emitsFlags: readonly string[];
  readonly activatesQuestStageId?: string;
  readonly repeatable: boolean;
}

export interface WorldForgeEncounterBinding {
  readonly encounterId: string;
  readonly zoneId: string;
  readonly sourceFrameId: string;
  readonly encounterType: WorldForgeEncounterType;
  readonly difficultyTier: 'trivial' | 'standard' | 'elite' | 'boss';
  readonly participantTemplateIds: readonly string[];
  readonly victoryEmitsFlags: readonly string[];
  readonly defeatFallbackZoneId?: string;
  readonly engineFidelity: {
    readonly aiRpgEngine: AiRpgEncounterFidelity;
    readonly unreal5: 'native' | 'dialogue_trigger_volume';
    readonly godot4: 'native' | 'area2d_interaction_scene';
  };
}

export interface WorldForgeGateBinding {
  readonly gateId: string;
  readonly sourceFrameId: string;
  readonly sourceConnectionId?: string;
  readonly fromZoneId: string;
  readonly toZoneId: string;
  readonly gateKind: WorldForgeGateKind;
  readonly guardExpr: string;
  readonly requiredFlags: readonly string[];
  readonly requiredItemIds: readonly string[];
  readonly unlockHint: string;
  readonly bidirectional: boolean;
}

export interface WorldForgePackAdvisory {
  readonly code:
    | 'UNLOCATED_BEAT_STAGED'
    | 'ENCOUNTER_TRANSLATED_FOR_ENGINE'
    | 'UNRESOLVED_GATE_TARGET';
  readonly frameId: string;
  readonly message: string;
}

export interface WorldForgeFrameTrace {
  readonly zoneIds: readonly string[];
  readonly triggerIds: readonly string[];
  readonly encounterIds: readonly string[];
  readonly gateIds: readonly string[];
}

/**
 * Downstream pack contract (`schemaVersion: '1.1.0'`). Layout is adapter-owned —
 * do not persist these fields on FrameContent or treat the pack as a second
 * source of truth.
 */
export interface WorldForgePack {
  format: typeof WORLD_FORGE_PACK_FORMAT;
  version: typeof WORLD_FORGE_PACK_VERSION;
  schemaVersion: typeof WORLD_FORGE_PACK_SCHEMA_VERSION;
  projectId: string;
  canonicalBoardDigest: string;
  source: WorldForgePackSource;
  quest: {
    id: string;
    title: string;
    description?: string;
    beatOrder: string[];
  };
  nodes: Record<string, WorldForgePackNode>;
  combat: Record<string, WorldForgePackCombat>;
  zones: WorldForgeZoneBinding[];
  triggers: WorldForgeTriggerBinding[];
  encounters: WorldForgeEncounterBinding[];
  gates: WorldForgeGateBinding[];
  playerStart: { zoneId: string; templateId: string };
  traceability: Record<string, WorldForgeFrameTrace>;
  advisories: WorldForgePackAdvisory[];
}

export type WorldForgePackV1_1 = WorldForgePack;

function slugify(raw: string, fallback: string): string {
  const capped = raw.slice(0, 128).toLowerCase();
  let out = '';
  let prevDash = true;
  for (let i = 0; i < capped.length; i++) {
    const c = capped.charCodeAt(i);
    const isAlnum = (c >= 97 && c <= 122) || (c >= 48 && c <= 57);
    if (isAlnum) {
      out += capped[i];
      prevDash = false;
      if (out.length >= 48) break;
    } else if (!prevDash) {
      out += '-';
      prevDash = true;
    }
  }
  while (out.endsWith('-')) {
    out = out.slice(0, -1);
  }
  return out.length > 0 ? out : fallback;
}

function hashDigest64(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${a}${b}`;
}

function inferZoneMode(text: string): WorldForgeZoneBinding['mode'] {
  const lower = text.toLowerCase();
  if (/\b(vault|crypt|dungeon|catacomb|cellar|sewer|ruin|cave)\b/.test(lower)) return 'dungeon';
  if (/\b(room|chamber|hall|chapel|office|archive|tavern|inn|cabin)\b/.test(lower)) return 'interior';
  if (/\b(forest|wilds|road|ridge|marsh|coast|trail|mountain)\b/.test(lower)) return 'wilderness';
  if (/\b(overworld|region|realm|continent)\b/.test(lower)) return 'world';
  return 'district';
}

function extractExplicitZoneTag(beat: HandoffBeat): { zoneId: string; label: string } | null {
  for (const ann of beat.annotations) {
    const trimmed = ann.text.trim();
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx > 0) {
      const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
      const label = trimmed.slice(colonIdx + 1).trim();
      if ((key === 'zone' || key === 'location' || key === 'area') && label.length > 0) {
        return { zoneId: `zone-${slugify(label, beat.id)}`, label };
      }
    }
  }
  for (const asset of beat.requiredAssets) {
    const trimmed = asset.trim();
    if (trimmed.toLowerCase().startsWith('zone:')) {
      const rest = trimmed.slice(5).trim().split(/\s+/)[0] ?? '';
      if (rest.length > 0 && /^[a-zA-Z0-9_-]+$/.test(rest)) {
        const slug = slugify(rest, beat.id);
        return { zoneId: `zone-${slug}`, label: rest };
      }
    }
    const zonesIdx = trimmed.toLowerCase().indexOf('zones/');
    if (zonesIdx >= 0) {
      const after = trimmed.slice(zonesIdx + 6);
      let seg = '';
      for (let i = 0; i < after.length; i++) {
        const ch = after[i];
        if (/[a-zA-Z0-9_-]/.test(ch)) seg += ch;
        else break;
      }
      if (seg.length > 0) {
        const slug = slugify(seg, beat.id);
        return { zoneId: `zone-${slug}`, label: seg };
      }
    }
  }
  return null;
}

function extractFlagTokens(lines: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const trimmed = line.trim().slice(0, 200);
    if (!trimmed) continue;
    let splitIdx = -1;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === '=' || ch === '!' || ch === '>' || ch === '<' || ch === ':') {
        splitIdx = i;
        break;
      }
    }
    const lhs = splitIdx > 0 ? trimmed.slice(0, splitIdx).trim() : '';
    const token =
      lhs.length > 0 && /^[a-zA-Z0-9_.:-]+$/.test(lhs)
        ? lhs
        : slugify(trimmed, 'flag');
    if (!seen.has(token)) {
      seen.add(token);
      out.push(token);
    }
  }
  return out;
}

const ITEM_PREFIXES = new Set(['item', 'key', 'seal', 'token', 'relic', 'pass']);

function extractItemTokens(lines: readonly string[]): string[] {
  const items: string[] = [];
  for (const line of lines) {
    const capped = line.slice(0, 200);
    const tokens = capped.split(/[^a-zA-Z0-9:_-]+/);
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok) continue;
      const colonIdx = tok.indexOf(':');
      if (colonIdx > 0) {
        const prefix = tok.slice(0, colonIdx).toLowerCase();
        const val = tok.slice(colonIdx + 1);
        if (ITEM_PREFIXES.has(prefix) && val.length > 0) {
          const id = `item-${slugify(val, 'key')}`;
          if (!items.includes(id)) items.push(id);
        }
      } else if (ITEM_PREFIXES.has(tok.toLowerCase()) && tokens[i + 1]) {
        const id = `item-${slugify(tokens[i + 1], 'key')}`;
        if (!items.includes(id)) items.push(id);
      }
    }
  }
  return items;
}

function packCombat(beat: HandoffBeat): WorldForgePackCombat | undefined {
  if (beat.type !== 'encounter') return undefined;
  const spec: CombatSpec | undefined = normalizeCombatSpec(beat.combatSpec);
  if (spec === undefined) return undefined;
  const combat: WorldForgePackCombat = { beatId: beat.id };
  if (spec.anticipation) combat.anticipation = spec.anticipation;
  if (spec.hit) combat.hit = spec.hit;
  if (spec.followThrough) combat.followThrough = spec.followThrough;
  if (spec.recovery) combat.recovery = spec.recovery;
  if (spec.ability) {
    combat.ability = spec.ability.ap === undefined
      ? { resourceId: spec.ability.id }
      : { resourceId: spec.ability.id, ap: spec.ability.ap };
  }
  return combat;
}

function packNode(beat: HandoffBeat): WorldForgePackNode {
  return {
    id: beat.id,
    type: beat.type,
    title: beat.title,
    summary: beat.summary,
    entry: [...beat.entryConditions],
    exit: [...beat.exitConditions],
    state: [...beat.stateChanges],
    assets: [...beat.requiredAssets],
    tests: [...beat.testCriteria],
    checklist: [...beat.implementationChecklist],
    branches: beat.outgoingBranches.map(b => {
      const branch: WorldForgePackBranch = { type: b.type, toId: b.toId };
      if (b.label) branch.label = b.label;
      return branch;
    }),
  };
}

/**
 * Compile schema-valid QuestHandoff / ProjectHandoff JSON to a world-forge pack (`schemaVersion: '1.1.0'`).
 * Throws HandoffEnvelopeError when the envelope fails the schema gate.
 */
export function compileHandoffToWorldForgePack(input: unknown): WorldForgePack {
  const handoff = requireSchemaValidHandoff(input);
  const nodes: Record<string, WorldForgePackNode> = {};
  const combat: Record<string, WorldForgePackCombat> = {};

  for (const beat of handoff.beats) {
    nodes[beat.id] = packNode(beat);
    const attached = packCombat(beat);
    if (attached) combat[beat.id] = attached;
  }

  const projectId = isProjectHandoff(handoff) ? handoff.projectId : handoff.id;

  const source: WorldForgePackSource = isProjectHandoff(handoff)
    ? {
        kind: 'project',
        schema: handoff.$schema,
        id: handoff.projectId,
        title: handoff.title,
        formatVersion: 1,
        projectId: handoff.projectId,
        storyboardId: handoff.storyboardId,
      }
    : {
        kind: 'quest',
        schema: handoff.$schema,
        id: handoff.id,
        title: handoff.title,
        formatVersion: 1,
      };

  const quest: WorldForgePack['quest'] = {
    id: isProjectHandoff(handoff) ? handoff.storyboardId : handoff.id,
    title: handoff.title,
    beatOrder: handoff.beats.map(b => b.id),
  };
  if (handoff.description) quest.description = handoff.description;

  const canonicalBoardDigest = hashDigest64(
    JSON.stringify({ projectId, quest, nodes, combat }),
  );

  // ── v1.1.0 Spatial Zone Resolution Cascade ──────────────────────────────────
  const advisories: WorldForgePackAdvisory[] = [];
  const traceMut = new Map<
    string,
    { zoneIds: string[]; triggerIds: string[]; encounterIds: string[]; gateIds: string[] }
  >();
  for (const beat of handoff.beats) {
    traceMut.set(beat.id, { zoneIds: [], triggerIds: [], encounterIds: [], gateIds: [] });
  }

  const beatZoneId = new Map<string, string>();
  const zoneMeta = new Map<
    string,
    {
      zoneId: string;
      label: string;
      mode: WorldForgeZoneBinding['mode'];
      sourceFrameIds: string[];
      placements: WorldForgeEntityPlacement[];
      stratumZIndex: number;
    }
  >();

  function ensureZone(zoneId: string, label: string, contextText: string): void {
    if (!zoneMeta.has(zoneId)) {
      const lower = contextText.toLowerCase();
      const stratumZIndex = /\b(upper|tower|rooftop|balcony|spire)\b/.test(lower)
        ? 1
        : /\b(crypt|cellar|sewer|vault|under|depths)\b/.test(lower)
          ? -1
          : 0;
      zoneMeta.set(zoneId, {
        zoneId,
        label,
        mode: inferZoneMode(`${label} ${contextText}`),
        sourceFrameIds: [],
        placements: [],
        stratumZIndex,
      });
    }
  }

  for (const beat of handoff.beats) {
    const explicit = extractExplicitZoneTag(beat);
    let resolvedId: string;
    if (explicit) {
      resolvedId = explicit.zoneId;
      ensureZone(resolvedId, explicit.label, `${beat.title} ${beat.summary}`);
    } else if (beat.type === 'hook' || beat.type === 'scene') {
      resolvedId = `zone-${slugify(beat.id, 'stage')}`;
      ensureZone(resolvedId, beat.title, beat.summary);
    } else {
      const upstreamAssigned = beat.incomingFromIds
        .map(uid => beatZoneId.get(uid))
        .find((zid): zid is string => typeof zid === 'string');
      if (upstreamAssigned) {
        resolvedId = upstreamAssigned;
      } else {
        resolvedId = 'zone-unassigned-staging';
        ensureZone(resolvedId, 'Unassigned Staging Zone', beat.summary);
        advisories.push({
          code: 'UNLOCATED_BEAT_STAGED',
          frameId: beat.id,
          message: `Beat "${beat.title}" (${beat.id}) had no explicit location tag or upstream scene anchor; placed in zone-unassigned-staging.`,
        });
      }
    }
    beatZoneId.set(beat.id, resolvedId);
    zoneMeta.get(resolvedId)!.sourceFrameIds.push(beat.id);
    traceMut.get(beat.id)!.zoneIds.push(resolvedId);
  }

  // Fallback empty board guard so playerStart is always defined and valid
  if (zoneMeta.size === 0) {
    ensureZone('zone-unassigned-staging', 'Unassigned Staging Zone', '');
  }

  const orderedZoneIds = [...zoneMeta.keys()];
  const startZoneId =
    handoff.beats.length > 0
      ? beatZoneId.get(handoff.beats[0].id)!
      : orderedZoneIds[0];
  const startFrameId = handoff.beats[0]?.id ?? 'quest-entry';

  // Guaranteed player_spawn in entry zone
  zoneMeta.get(startZoneId)!.placements.push({
    placementId: `spawn-${slugify(quest.id, 'hero')}`,
    entityKind: 'player_spawn',
    templateId: 'tpl-player-default',
    sourceFrameId: startFrameId,
    localTile: { x: 2, y: 2 },
  });

  // ── Triggers, Encounters & Entity Placements ────────────────────────────────
  const triggers: WorldForgeTriggerBinding[] = [];
  const encounters: WorldForgeEncounterBinding[] = [];

  for (const beat of handoff.beats) {
    const zId = beatZoneId.get(beat.id)!;
    const zEntry = zoneMeta.get(zId)!;
    const requiredFlags = extractFlagTokens(beat.entryConditions);
    const emitsFlags = extractFlagTokens(beat.stateChanges);

    // NPC placements
    beat.involvedCharacters.forEach((charName, idx) => {
      const charSlug = slugify(charName, `npc-${idx + 1}`);
      const isMerchant = /\b(merchant|trader|vendor|broker)\b/i.test(charName);
      zEntry.placements.push({
        placementId: `place-${slugify(beat.id, 'beat')}-${charSlug}`,
        entityKind: isMerchant ? 'merchant' : 'npc',
        templateId: `tpl-npc-${charSlug}`,
        sourceFrameId: beat.id,
        localTile: { x: 4 + (idx % 6) * 2, y: 4 + Math.floor(idx / 6) * 2 },
      });
    });

    // Item placements from requiredAssets / entryConditions
    const itemTokens = extractItemTokens([...beat.requiredAssets, ...beat.stateChanges]);
    itemTokens.forEach((itemId, idx) => {
      zEntry.placements.push({
        placementId: `place-${slugify(beat.id, 'beat')}-${itemId}`,
        entityKind: 'item',
        templateId: `tpl-${itemId}`,
        sourceFrameId: beat.id,
        localTile: { x: 3 + idx * 2, y: 7 },
      });
    });

    // Trigger generation for npc_beat, reveal, choice, consequence, or flag-bearing beats
    if (
      beat.type === 'npc_beat' ||
      beat.type === 'reveal' ||
      beat.entryConditions.length > 0 ||
      beat.stateChanges.length > 0
    ) {
      const triggerKind: WorldForgeTriggerKind =
        beat.type === 'npc_beat'
          ? 'npc_interact'
          : itemTokens.length > 0
            ? 'item_pickup'
            : requiredFlags.length > 0 && beat.type !== 'hook' && beat.type !== 'scene'
              ? 'flag_threshold'
              : 'zone_enter';

      const triggerId = `trg-${slugify(beat.id, 'beat')}`;
      triggers.push({
        triggerId,
        zoneId: zId,
        sourceFrameId: beat.id,
        triggerKind,
        conditionExpr:
          beat.entryConditions.length > 0 ? beat.entryConditions.join(' && ') : 'true',
        requiredFlags,
        emitsFlags,
        ...(beat.outgoingBranches[0]
          ? { activatesQuestStageId: beat.outgoingBranches[0].toId }
          : {}),
        repeatable: beat.type === 'npc_beat' && beat.stateChanges.length === 0,
      });
      traceMut.get(beat.id)!.triggerIds.push(triggerId);
    }

    // Encounter generation (`encounter` beats + high-stakes social/puzzle `choice` or `npc_beat` when flagged)
    if (beat.type === 'encounter') {
      const combinedText = `${beat.title} ${beat.summary} ${beat.stakes ?? ''}`.toLowerCase();
      const hasCombatSpec = combat[beat.id] !== undefined;
      let encounterType: WorldForgeEncounterType = 'patrol';
      if (!hasCombatSpec && /\b(parley|negotiate|interrogate|persuade|debate|bribe)\b/.test(combinedText)) {
        encounterType = 'social';
      } else if (!hasCombatSpec && /\b(riddle|cipher|lock|mechanism|puzzle)\b/.test(combinedText)) {
        encounterType = 'puzzle';
      } else if (!hasCombatSpec && /\b(collapse|fire|gas|flood|hazard)\b/.test(combinedText)) {
        encounterType = 'hazard';
      } else if (/\b(boss|warden|archon|final|champion)\b/.test(combinedText)) {
        encounterType = 'boss';
      } else if (/\b(ambush|trap|surprise)\b/.test(combinedText)) {
        encounterType = 'ambush';
      } else if (/\b(horde|swarm|wave|pack|mob|squad)\b/.test(combinedText)) {
        encounterType = 'horde';
      } else if (/\b(duel|1v1|single combat|solo)\b/.test(combinedText)) {
        encounterType = 'duel';
      }

      const aiRpgFidelity = resolveAiRpgEncounterFidelity(encounterType);
      const isNonCombatEngineTranslated =
        encounterType === 'social' || encounterType === 'puzzle';
      if (isNonCombatEngineTranslated) {
        advisories.push({
          code: 'ENCOUNTER_TRANSLATED_FOR_ENGINE',
          frameId: beat.id,
          message: `Encounter "${beat.title}" (${encounterType}) is non-combat for AI RPG Engine (${aiRpgFidelity}); maps to dialogue_trigger_volume in Unreal 5 and area2d_interaction_scene in Godot 4 so no beat is dropped.`,
        });
      } else if (aiRpgFidelity === 'translated_to_duel') {
        advisories.push({
          code: 'ENCOUNTER_TRANSLATED_FOR_ENGINE',
          frameId: beat.id,
          message: `Encounter "${beat.title}" (${encounterType}) translates to duel in AI RPG Engine while remaining native in Unreal 5 and Godot 4.`,
        });
      } else if (aiRpgFidelity === 'omitted_non_combat') {
        advisories.push({
          code: 'ENCOUNTER_TRANSLATED_FOR_ENGINE',
          frameId: beat.id,
          message: `Encounter "${beat.title}" (${encounterType}) is omitted from AI RPG Engine combat anchors (author via zone hazards) while remaining native in Unreal 5 and Godot 4.`,
        });
      }

      const difficultyTier: WorldForgeEncounterBinding['difficultyTier'] =
        encounterType === 'boss'
          ? 'boss'
          : beat.annotations.some(a => a.type === 'danger')
            ? 'elite'
            : encounterType === 'social' || encounterType === 'puzzle'
              ? 'trivial'
              : 'standard';

      const participants =
        beat.involvedCharacters.length > 0
          ? beat.involvedCharacters.map(c => `tpl-enemy-${slugify(c, 'foe')}`)
          : [`tpl-enemy-${slugify(beat.id, 'foe')}`];

      participants.forEach((tpl, idx) => {
        zEntry.placements.push({
          placementId: `place-enc-${slugify(beat.id, 'enc')}-${idx + 1}`,
          entityKind: 'enemy',
          templateId: tpl,
          sourceFrameId: beat.id,
          localTile: { x: 8 + (idx % 4) * 2, y: 5 + Math.floor(idx / 4) * 2 },
        });
      });

      const fallbackBranch = beat.outgoingBranches.find(b => b.type === 'fallback');
      const fallbackZone = fallbackBranch ? beatZoneId.get(fallbackBranch.toId) : undefined;
      const encounterId = `enc-${slugify(beat.id, 'beat')}`;

      encounters.push({
        encounterId,
        zoneId: zId,
        sourceFrameId: beat.id,
        encounterType,
        difficultyTier,
        participantTemplateIds: participants,
        victoryEmitsFlags: emitsFlags,
        ...(fallbackZone ? { defeatFallbackZoneId: fallbackZone } : {}),
        engineFidelity: {
          aiRpgEngine: aiRpgFidelity,
          unreal5: isNonCombatEngineTranslated ? 'dialogue_trigger_volume' : 'native',
          godot4: isNonCombatEngineTranslated ? 'area2d_interaction_scene' : 'native',
        },
      });
      traceMut.get(beat.id)!.encounterIds.push(encounterId);
    }
  }

  // ── Cross-Zone Gates & Faction / Flag Locks ─────────────────────────────────
  const gates: WorldForgeGateBinding[] = [];
  const beatById = new Map(handoff.beats.map(b => [b.id, b]));
  const seenZonePairs = new Set<string>();

  for (const beat of handoff.beats) {
    const fromZoneId = beatZoneId.get(beat.id)!;
    for (let bIdx = 0; bIdx < beat.outgoingBranches.length; bIdx++) {
      const branch = beat.outgoingBranches[bIdx];
      const targetBeat = beatById.get(branch.toId);
      if (!targetBeat) {
        advisories.push({
          code: 'UNRESOLVED_GATE_TARGET',
          frameId: beat.id,
          message: `Outgoing branch from "${beat.id}" references missing beat "${branch.toId}".`,
        });
        continue;
      }
      const toZoneId = beatZoneId.get(targetBeat.id)!;
      const targetItems = extractItemTokens(targetBeat.entryConditions);
      const targetFlags = extractFlagTokens(targetBeat.entryConditions);
      const hasExplicitLock =
        targetBeat.involvedFactions.length > 0 ||
        targetItems.length > 0 ||
        targetFlags.length > 0;

      if (fromZoneId === toZoneId && !hasExplicitLock) continue;

      const pairKey = `${fromZoneId}->${toZoneId}:${branch.toId}`;
      if (seenZonePairs.has(pairKey)) continue;
      seenZonePairs.add(pairKey);

      const fromStratum = zoneMeta.get(fromZoneId)!.stratumZIndex;
      const toStratum = zoneMeta.get(toZoneId)!.stratumZIndex;

      const gateKind: WorldForgeGateKind =
        targetItems.length > 0
          ? 'key_item'
          : targetBeat.involvedFactions.length > 0
            ? 'faction_rep'
            : fromStratum !== toStratum
              ? 'stratum_link'
              : targetFlags.length > 0
                ? 'flag_lock'
                : 'quest_stage';

      const gateId = `gate-${slugify(beat.id, 'from')}-${slugify(targetBeat.id, 'to')}-${bIdx + 1}`;
      gates.push({
        gateId,
        sourceFrameId: beat.id,
        sourceConnectionId: `${beat.id}->${targetBeat.id}:${branch.type}`,
        fromZoneId,
        toZoneId,
        gateKind,
        guardExpr:
          targetBeat.entryConditions.length > 0
            ? targetBeat.entryConditions.join(' && ')
            : branch.label ?? 'true',
        requiredFlags: targetFlags,
        requiredItemIds: targetItems,
        unlockHint:
          branch.label ??
          targetBeat.entryConditions[0] ??
          `Advance from ${beat.title} to ${targetBeat.title}`,
        bidirectional: branch.type !== 'consequence' && branch.type !== 'fallback',
      });
      traceMut.get(beat.id)!.gateIds.push(gateId);
    }
  }

  const zones: WorldForgeZoneBinding[] = orderedZoneIds.map((zId, idx) => {
    const z = zoneMeta.get(zId)!;
    return {
      zoneId: z.zoneId,
      label: z.label,
      mode: z.mode,
      sourceFrameIds: z.sourceFrameIds,
      gridBounds: {
        x: (idx % 4) * 20,
        y: Math.floor(idx / 4) * 16,
        width: 16,
        height: 12,
      },
      spatial25D: {
        stratumZIndex: z.stratumZIndex,
        elevationMeters: z.stratumZIndex * 4,
        parallaxFactor: z.stratumZIndex === 0 ? 1.0 : z.stratumZIndex > 0 ? 1.12 : 0.88,
      },
      entityPlacements: z.placements,
    };
  });

  const traceability: Record<string, WorldForgeFrameTrace> = {};
  for (const [frameId, tr] of traceMut) {
    traceability[frameId] = tr;
  }

  return {
    format: WORLD_FORGE_PACK_FORMAT,
    version: WORLD_FORGE_PACK_VERSION,
    schemaVersion: WORLD_FORGE_PACK_SCHEMA_VERSION,
    projectId,
    canonicalBoardDigest,
    source,
    quest,
    nodes,
    combat,
    zones,
    triggers,
    encounters,
    gates,
    playerStart: {
      zoneId: startZoneId,
      templateId: 'tpl-player-default',
    },
    traceability,
    advisories,
  };
}

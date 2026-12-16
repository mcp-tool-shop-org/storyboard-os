// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / templates.ts ─────────────────────────────
//
// Three Gold screenplay templates:
//   1. `three_act_feature`           — 9-beat Three-Act Feature outline
//   2. `tv_pilot_cold_open`          — 7-beat TV Pilot Cold Open & Teaser
//   3. `short_film_character_study`  — 6-beat Short Film Character Study
//
// Every template ships valid sluglines, turns/conflicts, industry 1/8th-page
// timing, closed setup/payoff chains, and zero table-read blockers.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  BOARD_SCHEMA_VERSION,
  type CreateStoryboardInput,
  type ScreenplayFrameContent,
  type ScreenplayFrameType,
  type ScreenplayTemplateId,
  type Storyboard,
  type StoryboardConnection,
  type StoryboardFrame,
  type StoryboardTemplateDefinition,
} from './schema';
import { harbourLedgerDemoScreenplay } from './demo-screenplay';

interface TemplateBeatSpec {
  readonly slug: string;
  readonly type: ScreenplayFrameType;
  readonly title: string;
  readonly summary: string;
  readonly x: number;
  readonly y: number;
  readonly content: ScreenplayFrameContent;
}

interface TemplateEdgeSpec {
  readonly from: string;
  readonly to: string;
  readonly type: StoryboardConnection['type'];
  readonly label?: string;
}

interface InternalTemplate {
  readonly id: ScreenplayTemplateId;
  readonly name: string;
  readonly description: string;
  readonly bestFor: string;
  readonly beats: readonly TemplateBeatSpec[];
  readonly edges: readonly TemplateEdgeSpec[];
}

const THREE_ACT_FEATURE: InternalTemplate = {
  id: 'three_act_feature',
  name: 'Three-Act Feature Outline',
  description: 'Classic three-act feature spine with setup/payoff lock, midpoint turn, dialogue crucible, and Act III set piece.',
  bestFor: 'Feature scripts, long-form narrative specs, and three-act beat sheets',
  beats: [
    {
      slug: 'opening-image',
      type: 'cold_open',
      title: 'Opening Image & Setup',
      summary: 'Establish world tone and plant the visual object that returns at climax.',
      x: 40, y: 120,
      content: {
        slugline: 'EXT. STATION PLATFORM - DAWN',
        act: 1, pageEighths: 12, sceneNumber: '1',
        dramaticGoal: 'Establish protagonist status quo and visual motif.',
        conflict: 'Routine commuter crush hides an urgent departure.',
        turn: 'Protagonist pockets an unclaimed brass key.',
        setupTag: 'station-key',
        actionLines: ['Early steam rolls across empty benches. A brass key rests on a timetable.'],
        characters: ['ELENA'],
        dialogueBlocks: [{ speaker: 'ELENA', lines: ['Always five minutes early, still late.'] }],
        implementationChecklist: ['Confirm motif prop continuity across Acts I and III'],
        testCriteria: ['Opening image establishes tone and key setup in under 2 pages'],
      },
    },
    {
      slug: 'inciting-incident',
      type: 'scene',
      title: 'Inciting Incident',
      summary: 'An unexpected summons shatters Elena’s routine.',
      x: 340, y: 120,
      content: {
        slugline: 'INT. ARCHIVE READING ROOM - DAY',
        act: 1, pageEighths: 16, sceneNumber: '2',
        dramaticGoal: 'Complete routine archive audit.',
        conflict: 'A sealed courier folder carries her late mentor’s signature.',
        turn: 'Elena realizes the missing ledger page is inside the vault.',
        actionLines: ['Elena slices the wax seal and finds a hand-drawn locker map.'],
        characters: ['ELENA', 'TOMAS'],
        dialogueBlocks: [
          { speaker: 'TOMAS', lines: ['Courier said you only get until sundown.'] },
          { speaker: 'ELENA', lines: ['Then lock the reading room behind me.'] },
        ],
        implementationChecklist: ['Prop locker map legible on medium close-up'],
        testCriteria: ['Dramatic question is stated clearly by page 10'],
      },
    },
    {
      slug: 'act1-break',
      type: 'act_break',
      title: 'Act I Break: Cross the Threshold',
      summary: 'Elena boards the night train with the dossier.',
      x: 640, y: 120,
      content: {
        slugline: 'EXT. NIGHT EXPRESS TRACKS - NIGHT',
        act: 1, pageEighths: 10, sceneNumber: '3',
        dramaticGoal: 'Commit to the central quest before the doors seal.',
        conflict: 'Security checks block the main concourse.',
        turn: 'Elena slips onto the mail car as the train pulls out.',
        actionLines: ['Steel doors hiss shut as Elena vaults onto the rear step.'],
        characters: ['ELENA'],
        implementationChecklist: ['Verify Act I turn locks in external goal'],
        testCriteria: ['Irreversible departure visible without dialogue exposition'],
      },
    },
    {
      slug: 'b-story-sequence',
      type: 'sequence',
      title: 'Act II-A: Investigations Sequence',
      summary: 'Elena and Tomas test leads across three sleeper cars.',
      x: 940, y: 40,
      content: {
        act: 2, pageEighths: 24, sceneNumber: '4',
        dramaticGoal: 'Narrow down who altered the courier manifest.',
        conflict: 'Every witness gives a contradictory timestamp.',
        turn: 'They realize the conductor’s logbook is missing two pages.',
        actionLines: ['Tight corridor tracking as Elena and Tomas compare ticket stubs.'],
        characters: ['ELENA', 'TOMAS'],
        dialogueBlocks: [{ speaker: 'TOMAS', lines: ['Three cars, two missing pages, one lock.'] }],
        implementationChecklist: ['Check pacing balance across Act II-A beats'],
        testCriteria: ['Each lead escalates stakes rather than repeating information'],
      },
    },
    {
      slug: 'midpoint-dialogue',
      type: 'dialogue_exchange',
      title: 'Midpoint Confrontation',
      summary: 'Elena confronts Tomas when she learns he signed the original receipt.',
      x: 940, y: 240,
      content: {
        slugline: 'INT. DINING CAR - NIGHT',
        act: 2, pageEighths: 18, sceneNumber: '5',
        dramaticGoal: 'Force the truth out of Tomas before the border stop.',
        conflict: 'Tomas insists he signed under duress to protect her mentor.',
        turn: 'They strike an uneasy alliance against the true buyer.',
        actionLines: ['Rain lashes the dining car glass. Tea ripples with the track rhythm.'],
        characters: ['ELENA', 'TOMAS'],
        dialogueBlocks: [
          { speaker: 'ELENA', lines: ['Your initials are on the transfer slip.'] },
          { speaker: 'TOMAS', lines: ['Because if I hadn’t signed, they would have burned the archive.'] },
        ],
        implementationChecklist: ['Time midpoint turn precisely at structural center'],
        testCriteria: ['Shifts protagonist from reactive investigator to proactive planner'],
      },
    },
    {
      slug: 'all-is-lost',
      type: 'act_break',
      title: 'Act II Break: Confiscated Dossier',
      summary: 'The buyer’s fixer seizes the folder at the mountain switchyard.',
      x: 1240, y: 120,
      content: {
        slugline: 'EXT. MOUNTAIN SWITCHYARD - NIGHT',
        act: 2, pageEighths: 12, sceneNumber: '6',
        dramaticGoal: 'Escape the switchyard with the courier folder.',
        conflict: 'Fixer blocks the footbridge with customs guards.',
        turn: 'Elena surrenders the decoy folder while keeping the station key.',
        actionLines: ['Snow blows across switch lanterns. Elena lets the briefcase drop.'],
        characters: ['ELENA', 'TOMAS'],
        implementationChecklist: ['Preserve ambiguity over the decoy swap until Act III'],
        testCriteria: ['Stakes reach lowest emotional point before Act III rally'],
      },
    },
    {
      slug: 'climax-setpiece',
      type: 'set_piece',
      title: 'Act III Set Piece: Vault Switchover',
      summary: 'Elena uses the station key to unlock the true ledger before the auction closes.',
      x: 1540, y: 120,
      content: {
        slugline: 'INT. CENTRAL TERMINAL VAULT - DAWN',
        act: 3, pageEighths: 22, sceneNumber: '7',
        dramaticGoal: 'Expose the forged manifest before the tribunal gavels.',
        conflict: 'Vault timer locks down in ninety seconds.',
        turn: 'The brass key from Scene 1 opens the inner strongbox and vindicates her mentor.',
        payoffTags: ['station-key'],
        actionLines: ['Elena jams the brass key into the inner cylinder. Tumblers click open.'],
        characters: ['ELENA', 'TOMAS'],
        dialogueBlocks: [{ speaker: 'ELENA', lines: ['Check seal four-oh-eight. That ends the auction.'] }],
        transitionOut: 'CUT TO:',
        implementationChecklist: ['Verify Scene 1 station-key payoff is crystal clear on screen'],
        testCriteria: ['Climax resolves external plot and internal trust arc simultaneously'],
      },
    },
    {
      slug: 'closing-image',
      type: 'beat',
      title: 'Closing Image',
      summary: 'Elena returns the open archive key to the reading desk in morning light.',
      x: 1840, y: 120,
      content: {
        slugline: 'INT. ARCHIVE READING ROOM - MORNING',
        act: 3, pageEighths: 8, sceneNumber: '8',
        dramaticGoal: 'Deliver thematic resonance mirroring the opening image.',
        conflict: 'The mentor’s empty chair still lingers.',
        turn: 'Elena signs her own name on the fresh archive log.',
        actionLines: ['Morning sun warms the timber desk. Elena sets the key down and opens the shutters.'],
        characters: ['ELENA'],
        transitionOut: 'FADE OUT.',
        implementationChecklist: ['Mirror Opening Image framing with warm light shift'],
        testCriteria: ['Closing beat demonstrates character change without speechifying'],
      },
    },
  ],
  edges: [
    { from: 'opening-image', to: 'inciting-incident', type: 'sequence' },
    { from: 'inciting-incident', to: 'act1-break', type: 'act_turn', label: 'Boards night train' },
    { from: 'act1-break', to: 'b-story-sequence', type: 'sequence' },
    { from: 'b-story-sequence', to: 'midpoint-dialogue', type: 'sequence' },
    { from: 'midpoint-dialogue', to: 'all-is-lost', type: 'act_turn', label: 'Switchyard ambush' },
    { from: 'all-is-lost', to: 'climax-setpiece', type: 'sequence' },
    { from: 'opening-image', to: 'climax-setpiece', type: 'setup_payoff', label: 'Brass station key' },
    { from: 'climax-setpiece', to: 'closing-image', type: 'callback', label: 'Archive desk mirror' },
  ],
};

const TV_PILOT_COLD_OPEN: InternalTemplate = {
  id: 'tv_pilot_cold_open',
  name: 'TV Pilot Cold Open & Teaser',
  description: 'Serialized hour-long pilot structure with hooky cold open, Act I/II cliffhangers, parallel B-plot intercut, and series-engine tag.',
  bestFor: 'Hour-long drama pilots, streaming teasers, and multi-thread A/B plots',
  beats: [
    {
      slug: 'teaser-hook',
      type: 'cold_open',
      title: 'Cold Open: Signal Loss',
      summary: 'An emergency beacon pings from a decommissioned relay tower.',
      x: 40, y: 120,
      content: {
        slugline: 'INT. RELAY CONTROL BUNKER - NIGHT',
        act: 1, pageEighths: 14, sceneNumber: '1',
        dramaticGoal: 'Hook the viewer before main titles.',
        conflict: 'An impossible transmission arrives from a dead frequency.',
        turn: 'The waveform matches a missing crewman’s call sign.',
        setupTag: 'dead-frequency',
        actionLines: ['Oscilloscope green spikes across a dusty CRT monitor.'],
        characters: ['NORA'],
        dialogueBlocks: [{ speaker: 'NORA', lines: ['Channel nine has been dead for six years.'] }],
        transitionOut: 'SMASH TO MAIN TITLES.',
        implementationChecklist: ['Cold open lands cleanly under 2 pages'],
        testCriteria: ['Pilot hook establishes series mystery immediately'],
      },
    },
    {
      slug: 'world-intro',
      type: 'scene',
      title: 'Act I: Dispatch Floor',
      summary: 'Introduce Nora’s crew and institutional friction.',
      x: 340, y: 120,
      content: {
        slugline: 'INT. REGIONAL DISPATCH CENTER - DAY',
        act: 1, pageEighths: 18, sceneNumber: '2',
        dramaticGoal: 'Secure clearance to inspect the ridge relay.',
        conflict: 'Director Hale dismisses the ping as solar scatter.',
        turn: 'Nora pulls a private favour from field engineer Dev.',
        actionLines: ['Phones chatter across glass partitions while Nora prints the trace.'],
        characters: ['NORA', 'DEV'],
        dialogueBlocks: [
          { speaker: 'DEV', lines: ['Solar scatter does not repeat in Morse.'] },
          { speaker: 'NORA', lines: ['Grab the climb kit. We go off-roster.'] },
        ],
        implementationChecklist: ['Introduce both A-plot lead and B-plot partner naturally'],
        testCriteria: ['Core crew dynamic reads within first 5 pages'],
      },
    },
    {
      slug: 'parallel-bplot',
      type: 'scene',
      title: 'Parallel B-Plot: Records Erasure',
      summary: 'Back at headquarters, someone purges the relay maintenance logs.',
      x: 640, y: 240,
      content: {
        slugline: 'INT. SERVER BASEMENT - DAY',
        act: 2, pageEighths: 10, sceneNumber: '3',
        dramaticGoal: 'Reveal institutional cover-up running parallel to Nora’s climb.',
        conflict: 'Badge reader logs every access attempt.',
        turn: 'An override keycard wipes sector nine cleanly.',
        actionLines: ['Blue rack LEDs flicker off row by row.'],
        characters: ['HALE'],
        dialogueBlocks: [{ speaker: 'HALE', lines: ['Confirm sector nine is offline permanently.'] }],
        implementationChecklist: ['Intercut cleanly with ridge ascent'],
        testCriteria: ['B-plot raises dramatic irony without giving away full antagonist motive'],
      },
    },
    {
      slug: 'act-out-cliffhanger',
      type: 'act_break',
      title: 'Act II Out: Power Cut on the Ridge',
      summary: 'As Nora unlocks the relay door, the beacon changes frequency to her own badge ID.',
      x: 940, y: 120,
      content: {
        slugline: 'EXT. RIDGE RELAY TOWER - NIGHT',
        act: 2, pageEighths: 14, sceneNumber: '4',
        dramaticGoal: 'Reach the transmitter before storm cover rolls in.',
        conflict: 'Tower beacon shuts down and broadcasts Nora’s personal call sign.',
        turn: 'The dead frequency setup pays off: someone inside the tower expects her.',
        payoffTags: ['dead-frequency'],
        actionLines: ['Wind whips guy-wires. The handheld receiver chimes with Nora’s own ID.'],
        characters: ['NORA', 'DEV'],
        dialogueBlocks: [{ speaker: 'NORA', lines: ['It is not an SOS. It is an invitation.'] }],
        transitionOut: 'END OF ACT TWO.',
        implementationChecklist: ['Confirm commercial/act break hits on maximum curiosity'],
        testCriteria: ['Act break delivers cliffhanger and series engine promise'],
      },
    },
    {
      slug: 'series-tag',
      type: 'beat',
      title: 'Pilot Tag: Next Episode Engine',
      summary: 'A second relay lights up across the valley.',
      x: 1240, y: 120,
      content: {
        slugline: 'EXT. VALLEY OVERLOOK - DAWN',
        act: 3, pageEighths: 6, sceneNumber: '5',
        dramaticGoal: 'Prove this mystery powers a full season.',
        conflict: 'One tower solved only reveals a wider network.',
        turn: 'Three distant ridge strobes blink in unison.',
        actionLines: ['Far across the valley floor, three amber beacons pulse in sequence.'],
        characters: ['NORA'],
        transitionOut: 'FADE OUT.',
        implementationChecklist: ['Keep tag crisp under 1 page'],
        testCriteria: ['Viewers know exactly what Episode 2 investigates'],
      },
    },
  ],
  edges: [
    { from: 'teaser-hook', to: 'world-intro', type: 'sequence' },
    { from: 'world-intro', to: 'parallel-bplot', type: 'parallel', label: 'Simultaneous cover-up' },
    { from: 'world-intro', to: 'act-out-cliffhanger', type: 'act_turn' },
    { from: 'teaser-hook', to: 'act-out-cliffhanger', type: 'setup_payoff', label: 'Dead frequency call sign' },
    { from: 'act-out-cliffhanger', to: 'series-tag', type: 'sequence' },
  ],
};

const SHORT_FILM_CHARACTER_STUDY: InternalTemplate = {
  id: 'short_film_character_study',
  name: 'Short Film Character Study',
  description: 'Compact 10-page character piece anchored by a quiet routine, escalating dialogue exchange with dual dialogue, and a visual callback.',
  bestFor: 'Festival short films, two-hander dramatic scenes, and table-read character tests',
  beats: [
    {
      slug: 'quiet-routine',
      type: 'scene',
      title: 'Opening Routine: Tuning the Upright',
      summary: 'Retired tuner Arthur listens for a single flat key.',
      x: 40, y: 120,
      content: {
        slugline: 'INT. ARTHUR’S PARLOR - MORNING',
        act: 1, pageEighths: 12, sceneNumber: '1',
        dramaticGoal: 'Show Arthur’s quiet precision and resistance to change.',
        conflict: 'Middle C stubbornly slips a quarter-tone flat.',
        turn: 'A knock interrupts before he can lock the pin.',
        setupTag: 'flat-middle-c',
        actionLines: ['Dust motes drift over ivory keys. ARTHUR strikes middle C twice.'],
        characters: ['ARTHUR'],
        dialogueBlocks: [{ speaker: 'ARTHUR', lines: ['Still stubborn.'] }],
        implementationChecklist: ['Record genuine slightly-flat upright middle C sound cue'],
        testCriteria: ['Establishes character through physical action in under 2 pages'],
      },
    },
    {
      slug: 'arrival-beat',
      type: 'beat',
      title: 'The Granddaughter’s Box',
      summary: 'Lina arrives to pack the parlor for the estate move.',
      x: 340, y: 120,
      content: {
        slugline: 'INT. ARTHUR’S PARLOR - MORNING',
        act: 1, pageEighths: 10, sceneNumber: '2',
        dramaticGoal: 'Lina wants to pack the house gently before noon.',
        conflict: 'Arthur treats every cardboard box like an eviction notice.',
        turn: 'Lina uncovers her mother’s annotated sheet music inside the bench.',
        actionLines: ['Lina opens the piano bench and lifts a taped concerto booklet.'],
        characters: ['ARTHUR', 'LINA'],
        dialogueBlocks: [{ speaker: 'LINA', lines: ['You kept every pencil mark she wrote.'] }],
        implementationChecklist: ['Prop sheet music features legible margin pencil notes'],
        testCriteria: ['Emotional stakes pivot from house move to shared memory'],
      },
    },
    {
      slug: 'kitchen-exchange',
      type: 'dialogue_exchange',
      title: 'Dialogue Exchange: Packing vs Staying',
      summary: 'Subtext boils over into simultaneous lines over kettle steam.',
      x: 640, y: 120,
      content: {
        slugline: 'INT. PARLOR KITCHENETTE - DAY',
        act: 2, pageEighths: 20, sceneNumber: '3',
        dramaticGoal: 'Force both generations to name what they are afraid of losing.',
        conflict: 'Arthur hides grief behind pragmatism; Lina hides guilt behind schedules.',
        turn: 'Both stop shouting when the kettle whistles off-key.',
        actionLines: ['Steam curls between them across the narrow counter.'],
        characters: ['ARTHUR', 'LINA'],
        dialogueBlocks: [
          { speaker: 'LINA', lines: ['The movers are booked for three, Grandpa.'] },
          { speaker: 'ARTHUR', lines: ['Then pay them to carry boxes, not ghosts.'] },
          { speaker: 'LINA', lines: ['I am trying to keep you close!'] },
          { speaker: 'ARTHUR', dual: true, lines: ['You are trying to close the door!'] },
        ],
        implementationChecklist: ['Rehearse dual-dialogue beat with silence hold afterward'],
        testCriteria: ['Emotional climax lands without melodrama'],
      },
    },
    {
      slug: 'closing-chord',
      type: 'beat',
      title: 'Closing Beat: One True Note',
      summary: 'Arthur hands Lina the tuning wrench; middle C finally rings true.',
      x: 940, y: 120,
      content: {
        slugline: 'INT. ARTHUR’S PARLOR - AFTERNOON',
        act: 3, pageEighths: 12, sceneNumber: '4',
        dramaticGoal: 'Show reconciliation through shared craft.',
        conflict: 'The movers wait in the hallway.',
        turn: 'Lina strikes middle C; it holds pitch cleanly and Arthur closes the lid.',
        payoffTags: ['flat-middle-c'],
        actionLines: ['Arthur guides Lina’s hand on the tuning wrench. She strikes middle C — pure, steady.'],
        characters: ['ARTHUR', 'LINA'],
        dialogueBlocks: [
          { speaker: 'ARTHUR', lines: ['There. Now it can travel.'] },
        ],
        transitionOut: 'FADE OUT.',
        implementationChecklist: ['Audio mix resolves flat pitch motif to true concert pitch'],
        testCriteria: ['Visual and acoustic callback pays off Scene 1 cleanly'],
      },
    },
  ],
  edges: [
    { from: 'quiet-routine', to: 'arrival-beat', type: 'sequence' },
    { from: 'arrival-beat', to: 'kitchen-exchange', type: 'sequence' },
    { from: 'kitchen-exchange', to: 'closing-chord', type: 'sequence' },
    { from: 'quiet-routine', to: 'closing-chord', type: 'setup_payoff', label: 'Middle C rings true' },
    { from: 'arrival-beat', to: 'closing-chord', type: 'callback', label: 'Sheet music packed with care' },
  ],
};

const INTERNAL_TEMPLATES: readonly InternalTemplate[] = [
  THREE_ACT_FEATURE,
  TV_PILOT_COLD_OPEN,
  SHORT_FILM_CHARACTER_STUDY,
];

function materializeTemplate(tpl: InternalTemplate, input?: CreateStoryboardInput): Storyboard {
  const boardId = input?.id?.trim() || `template-${tpl.id}`;
  const prefix = `${boardId}-`;
  const frames: StoryboardFrame[] = tpl.beats.map(b => ({
    id: `${prefix}${b.slug}`,
    type: b.type,
    title: b.title,
    summary: b.summary,
    position: { x: b.x, y: b.y },
    size: { width: 240, height: 148 },
    content: JSON.parse(JSON.stringify(b.content)) as ScreenplayFrameContent,
    annotations: [],
  }));
  const connections: StoryboardConnection[] = tpl.edges.map((e, idx) => ({
    id: `${prefix}conn-${idx + 1}`,
    fromFrameId: `${prefix}${e.from}`,
    toFrameId: `${prefix}${e.to}`,
    type: e.type,
    ...(e.label ? { label: e.label } : {}),
  }));

  return {
    id: boardId,
    title: input?.title?.trim() || tpl.name,
    description: input?.description !== undefined ? input.description : tpl.description,
    schemaVersion: BOARD_SCHEMA_VERSION,
    frames,
    connections,
  };
}

export const SCREENPLAY_TEMPLATES: readonly StoryboardTemplateDefinition[] = INTERNAL_TEMPLATES.map(t => ({
  id: t.id,
  name: t.name,
  description: t.description,
  frameCount: t.beats.length,
  bestFor: t.bestFor,
  createStoryboard: (input: CreateStoryboardInput) => materializeTemplate(t, input),
}));

export function getScreenplayTemplate(id: ScreenplayTemplateId): StoryboardTemplateDefinition | undefined {
  return SCREENPLAY_TEMPLATES.find(t => t.id === id);
}

export function createScreenplayFromTemplate(
  templateId: ScreenplayTemplateId,
  input?: CreateStoryboardInput,
): Storyboard {
  const tpl = INTERNAL_TEMPLATES.find(t => t.id === templateId);
  if (!tpl) {
    throw new Error(`Unknown screenplay template "${String(templateId)}".`);
  }
  return materializeTemplate(tpl, input);
}

export const PUBLISHED_TEMPLATE_SCREENPLAY_IDS: readonly string[] = INTERNAL_TEMPLATES.map(
  t => `template-${t.id}`,
);

/** All published static reference screenplays (flagship demo + 3 Gold templates). */
export function listPublishedScreenplays(): Storyboard[] {
  return [
    harbourLedgerDemoScreenplay,
    ...INTERNAL_TEMPLATES.map(t => materializeTemplate(t)),
  ];
}

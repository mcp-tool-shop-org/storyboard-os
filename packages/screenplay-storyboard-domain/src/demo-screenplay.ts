// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / demo-screenplay.ts ───────────────────────
//
// Flagship demo screenplay board: "The Harbour Ledger" (screenplay-01).
// Showcases all 8 screenplay frame types, closed setup→payoff arc, dual
// dialogue, industry 1/8th-page timing, and zero table-read blockers.
//
// ─────────────────────────────────────────────────────────────────────────────

import { BOARD_SCHEMA_VERSION, type Storyboard } from './schema';

export const harbourLedgerDemoScreenplay: Storyboard = {
  id: 'screenplay-01',
  title: 'The Harbour Ledger',
  description: 'A harbour customs clerk discovers a double-booked manifest and must flip the inspector before the midnight ferry clears the breakwater.',
  schemaVersion: BOARD_SCHEMA_VERSION,
  frames: [
    {
      id: 'hl-cold-open',
      type: 'cold_open',
      title: 'Cold Open: Saltwater Ink',
      summary: 'A red customs seal sinks into black tidewater beneath Pier 4.',
      position: { x: 40, y: 120 },
      size: { width: 240, height: 148 },
      content: {
        slugline: 'EXT. PIER 4 - NIGHT',
        act: 1,
        pageEighths: 10,
        sceneNumber: '1',
        dramaticGoal: 'Hook the audience with an unexplained midnight cargo swap.',
        conflict: 'Thick fog hides the smuggler crane until the harbour bell strikes.',
        turn: 'A dropped brass ledger clasp glints on the wet planks.',
        setupTag: 'brass-clasp',
        actionLines: [
          'Fog swallows the iron moorings. A crane cable groans overhead.',
          'A gloved hand snaps a RED WAX SEAL off a timber crate and drops it into the swell.',
        ],
        characters: ['MARA'],
        dialogueBlocks: [
          {
            speaker: 'MARA (V.O.)',
            lines: ['Every crate on Pier 4 weighs twice: once on paper, once in the water.'],
          },
        ],
        transitionOut: 'SMASH CUT TO:',
        implementationChecklist: [
          'Confirm practical fog + sodium-vapor dock lighting test',
          'Prop brass ledger clasp matches Act 3 close-up insert',
        ],
        testCriteria: [
          'Cold open lands under 1 4/8 pages and plants the brass clasp visually',
        ],
      },
      annotations: [
        { id: 'hl-ann-1', type: 'pacing_note', text: 'Keep sound sparse until the smash cut.' },
      ],
    },
    {
      id: 'hl-inciting',
      type: 'scene',
      title: 'Customs Desk Discrepancy',
      summary: 'Mara finds two conflicting manifests bearing the same dock stamp.',
      position: { x: 340, y: 120 },
      size: { width: 240, height: 148 },
      content: {
        slugline: 'INT. HARBOUR CUSTOMS OFFICE - DAWN',
        act: 1,
        pageEighths: 14,
        sceneNumber: '2',
        dramaticGoal: 'Mara wants to clear the overnight ledger and go home.',
        conflict: 'Two manifests share stamp #408 with a 900-kilo weight gap.',
        turn: 'Her supervisor Vane orders her to burn the carbon copy.',
        actionLines: [
          'Fluorescent tubes hum over stacks of damp shipping slips.',
          'MARA (30s, ink-stained cuff) holds two carbons against the desk lamp.',
        ],
        characters: ['MARA', 'VANE'],
        dialogueBlocks: [
          {
            speaker: 'MARA',
            lines: ['Crate fourteen cleared at nine hundred kilos. The barge draft says empty.'],
          },
          {
            speaker: 'VANE',
            parenthetical: 'without looking up',
            lines: ['Tide tables lie before breakfast. File the top sheet and shred the carbon.'],
          },
        ],
        implementationChecklist: [
          'Carbon-copy prop sheets legible on macro insert lens',
        ],
        testCriteria: [
          'Audience grasps the 900-kilo discrepancy without exposition dump',
        ],
      },
      annotations: [],
    },
    {
      id: 'hl-act1-turn',
      type: 'act_break',
      title: 'Act I Turn: Pocket the Carbon',
      summary: 'Instead of shredding the slip, Mara folds it into her raincoat lining.',
      position: { x: 640, y: 120 },
      size: { width: 240, height: 148 },
      content: {
        slugline: 'INT. HARBOUR CORRIDOR - MORNING',
        act: 1,
        pageEighths: 8,
        sceneNumber: '3',
        dramaticGoal: 'Commit Mara to investigating the ghost manifest.',
        conflict: 'Vane watches the shredder alcove through the frosted glass.',
        turn: 'Mara feeds a blank customs form through the teeth and pockets the real carbon.',
        actionLines: [
          'The shredder chews a blank receipt. Mara slides the real carbon behind her badge.',
        ],
        characters: ['MARA', 'VANE'],
        dialogueBlocks: [
          {
            speaker: 'VANE',
            lines: ['Good clerk. Lock the vault on your way out.'],
          },
        ],
        implementationChecklist: [
          'Verify shredder silhouette read through frosted partition glass',
        ],
        testCriteria: [
          'Act I break establishes an irreversible point of no return',
        ],
      },
      annotations: [],
    },
    {
      id: 'hl-montage',
      type: 'montage',
      title: 'Montage: Tracing Dock Stamp #408',
      summary: 'Mara cross-checks ferry logs, crane shifts, and dry-dock receipts.',
      position: { x: 940, y: 40 },
      size: { width: 240, height: 148 },
      content: {
        act: 2,
        pageEighths: 12,
        sceneNumber: '4',
        dramaticGoal: 'Compress three hours of port legwork into visual escalation.',
        conflict: 'Every clerk points higher up the harbour commission.',
        turn: 'All three ghost runs converge on tonight’s midnight ferry.',
        actionLines: [
          'A) Dry-dock logbook: stamp #408 crossed out in red pencil.',
          'B) Crane roster: overtime signed with Vane’s initials.',
          'C) Ferry slip: Midnight departure manifest leaves berth six blank.',
        ],
        characters: ['MARA'],
        implementationChecklist: [
          'Prepare three matching ink-stamp prop books for quick cut montage',
        ],
        testCriteria: [
          'Montage communicates the midnight deadline visually in under 90 seconds',
        ],
      },
      annotations: [],
    },
    {
      id: 'hl-dialogue',
      type: 'dialogue_exchange',
      title: 'Tugboat Galley Confrontation',
      summary: 'Mara corners Inspector Solis; they talk over each other as the siren blows.',
      position: { x: 940, y: 240 },
      size: { width: 240, height: 148 },
      content: {
        slugline: 'INT. TUGBOAT GALLEY - DUSK',
        act: 2,
        pageEighths: 16,
        sceneNumber: '5',
        dramaticGoal: 'Persuade Inspector Solis to hold the midnight ferry.',
        conflict: 'Solis refuses to halt port traffic on a stolen carbon slip alone.',
        turn: 'Mara produces the brass clasp from Pier 4, matching Solis’s missing seal case.',
        payoffTags: ['brass-clasp'],
        actionLines: [
          'Steam fogs the porthole. MARA slides the folded carbon across the steel table.',
        ],
        characters: ['MARA', 'SOLIS'],
        dialogueBlocks: [
          {
            speaker: 'SOLIS',
            lines: ['You want me to freeze a commercial berth on smudged carbon?'],
          },
          {
            speaker: 'MARA',
            lines: ['I want you to weigh crate fourteen before Vane dumps the ballast.'],
          },
          {
            speaker: 'SOLIS',
            lines: ['If we are wrong, my badge goes in the bay!'],
          },
          {
            speaker: 'MARA',
            dual: true,
            lines: ['If we wait, the ferry clears the breakwater!'],
          },
        ],
        implementationChecklist: [
          'Rehearse overlapping dual-dialogue timing at table read',
        ],
        testCriteria: [
          'Dual dialogue lands clearly and brass clasp payoff earns Solis’s pivot',
        ],
      },
      annotations: [
        { id: 'hl-ann-2', type: 'actor_note', text: 'Overlapping lines hit on the harbour horn cue.' },
      ],
    },
    {
      id: 'hl-setpiece',
      type: 'set_piece',
      title: 'Set Piece: Breakwater Lock Gate',
      summary: 'Mara and Solis race the closing sea-lock to seal the ferry ramp.',
      position: { x: 1240, y: 120 },
      size: { width: 240, height: 148 },
      content: {
        slugline: 'EXT. BREAKWATER LOCK GATE - NIGHT',
        act: 3,
        pageEighths: 20,
        sceneNumber: '6',
        dramaticGoal: 'Drop the hydraulic lock bar before the ferry clears berth six.',
        conflict: 'Vane kills the control-shack breaker from the catwalk.',
        turn: 'Mara trips the manual chain release as Solis boards the ramp with harbour police.',
        actionLines: [
          'Searchlights sweep rain across the steel ramp. Hydraulic alarms wail.',
          'Mara throws her full weight onto the rusted manual chain wheel.',
        ],
        characters: ['MARA', 'SOLIS', 'VANE'],
        dialogueBlocks: [
          {
            speaker: 'VANE',
            lines: ['Cut the winch or lose the whole berth!'],
          },
          {
            speaker: 'SOLIS',
            lines: ['Harbour Authority! Hold the ramp!'],
          },
        ],
        transitionOut: 'CUT TO:',
        implementationChecklist: [
          'Coordinate stunt safety around wet steel catwalk and chain prop',
        ],
        testCriteria: [
          'Climax resolves both physical ferry escape and ledger proof cleanly',
        ],
      },
      annotations: [],
    },
    {
      id: 'hl-denouement',
      type: 'beat',
      title: 'Final Beat: True Weight',
      summary: 'Dawn breaks as Mara stamps the corrected manifest in black ink.',
      position: { x: 1540, y: 120 },
      size: { width: 240, height: 148 },
      content: {
        slugline: 'INT. HARBOUR CUSTOMS OFFICE - DAWN',
        act: 3,
        pageEighths: 6,
        sceneNumber: '7',
        dramaticGoal: 'Close the story with a visual mirror of Scene 2.',
        conflict: 'The desk is quiet, but a new shipping consortium folder already waits.',
        turn: 'Mara calmly stamps the audited ledger and opens the next file.',
        actionLines: [
          'Sunlight cuts across the ledger desk. Mara sets the brass clasp beside her ink pad.',
        ],
        characters: ['MARA'],
        dialogueBlocks: [
          {
            speaker: 'MARA',
            lines: ['Nine hundred kilos. Accounted for.'],
          },
        ],
        transitionOut: 'FADE OUT.',
        implementationChecklist: [
          'Match camera framing to Scene 2 dawn desk shot for callback symmetry',
        ],
        testCriteria: [
          'Final beat mirrors opening motif and closes under 1 page',
        ],
      },
      annotations: [],
    },
  ],
  connections: [
    { id: 'hl-c1', fromFrameId: 'hl-cold-open', toFrameId: 'hl-inciting', type: 'sequence' },
    { id: 'hl-c2', fromFrameId: 'hl-inciting', toFrameId: 'hl-act1-turn', type: 'act_turn', label: 'Refuses to shred' },
    { id: 'hl-c3', fromFrameId: 'hl-act1-turn', toFrameId: 'hl-montage', type: 'montage' },
    { id: 'hl-c4', fromFrameId: 'hl-montage', toFrameId: 'hl-dialogue', type: 'sequence' },
    { id: 'hl-c5', fromFrameId: 'hl-cold-open', toFrameId: 'hl-dialogue', type: 'setup_payoff', label: 'Brass clasp matches Solis seal' },
    { id: 'hl-c6', fromFrameId: 'hl-dialogue', toFrameId: 'hl-setpiece', type: 'act_turn', label: 'Midnight lock deadline' },
    { id: 'hl-c7', fromFrameId: 'hl-setpiece', toFrameId: 'hl-denouement', type: 'sequence' },
    { id: 'hl-c8', fromFrameId: 'hl-inciting', toFrameId: 'hl-denouement', type: 'callback', label: 'Dawn ledger mirror' },
  ],
};

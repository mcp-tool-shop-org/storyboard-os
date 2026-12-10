// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-domain / compileFdx.ts ───────────────────────────────────────
//
// Post-C4 Final Draft XML (`Version="5"`) compiler.
// Compiles strictly from a schema-validated `ScreenplayHandoff` (formatVersion: 1):
//   - Zero `<!DOCTYPE>` declarations (XXE / external DTD safe)
//   - XML 1.0 illegal control-char & lone UTF-16 surrogate stripping (linear pass)
//   - Full XML entity escaping (`&`, `<`, `>`, `"`, `'`)
//   - `<SceneProperties Length="X Y/8" />` on scene headings
//   - `<DualDialogue>` pairing for adjacent `dual: true` blocks
//   - `<ScriptNote>` attachments for beat notes / dramatic turns
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  CompileFidelityNotice,
  CompileGateOptions,
  CompileResult,
} from '@storyboard-os/core';
import { gateScreenplayHandoff } from './compileGate';
import { formatPageEighths } from './labels';

export interface FdxCompileOptions extends CompileGateOptions {
  /** Attach dramatic turn/annotation notes as `<ScriptNote>` elements. Default: true. */
  readonly includeScriptNotes?: boolean;
}

/**
 * Strip characters illegal in XML 1.0 (0x00-0x08, 0x0B, 0x0C, 0x0E-0x1F,
 * 0xFFFE, 0xFFFF, and unpaired UTF-16 surrogates 0xD800-0xDFFF) in O(N) time.
 */
export function sanitizeXml10Text(raw: string): { readonly text: string; readonly stripped: number } {
  let out = '';
  let stripped = 0;

  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);

    // Handle UTF-16 surrogate pairs cleanly
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < raw.length ? raw.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += raw[i] + raw[i + 1];
        i += 1;
      } else {
        stripped += 1;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      stripped += 1;
      continue;
    }

    // Valid XML 1.0 BMP scalar values: 0x09, 0x0A, 0x0D, 0x20-0xD7FF, 0xE000-0xFFFD
    const isValid =
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd);

    if (isValid) {
      out += raw[i];
    } else {
      stripped += 1;
    }
  }

  return { text: out, stripped };
}

function stripOuterParens(raw: string): string {
  let start = 0;
  let end = raw.length;
  while (start < end && raw[start] === '(') start += 1;
  while (end > start && raw[end - 1] === ')') end -= 1;
  return raw.slice(start, end).trim();
}

/** Escape XML 1.0 special characters after stripping illegal control/surrogate chars. */
export function escapeXml(raw: string): { readonly xml: string; readonly stripped: number } {
  const { text, stripped } = sanitizeXml10Text(raw);
  const xml = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
  return { xml, stripped };
}

/**
 * Compile a schema-valid C4 `ScreenplayHandoff` (`formatVersion: 1`) into a
 * Final Draft Version 5 (`.fdx`) XML document. Never throws.
 */
export function compileScreenplayToFdx(
  input: unknown,
  options?: FdxCompileOptions,
): CompileResult<string> {
  const gate = gateScreenplayHandoff(input, options);
  if (!gate.ok) {
    return { ok: false, issues: gate.issues };
  }

  const handoff = gate.handoff;
  const includeNotes = options?.includeScriptNotes ?? true;
  const notices: CompileFidelityNotice[] = [];
  let totalStrippedChars = 0;

  const esc = (raw: string): string => {
    const res = escapeXml(raw);
    totalStrippedChars += res.stripped;
    return res.xml;
  };

  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8" standalone="no" ?>');
  lines.push('<FinalDraft DocumentType="Script" Template="No" Version="5">');
  lines.push('  <Content>');

  let hasDroppedGraphEdges = false;
  let hasDroppedChecklist = false;

  const emitDialogueBlock = (
    block: { readonly speaker: string; readonly parenthetical?: string; readonly lines: readonly string[] },
    indent: string,
  ) => {
    lines.push(`${indent}<Paragraph Type="Character">`);
    lines.push(`${indent}  <Text>${esc(block.speaker.trim().toUpperCase())}</Text>`);
    lines.push(`${indent}</Paragraph>`);
    if (block.parenthetical && block.parenthetical.trim().length > 0) {
      const cleanParen = stripOuterParens(block.parenthetical.trim());
      if (cleanParen) {
        lines.push(`${indent}<Paragraph Type="Parenthetical">`);
        lines.push(`${indent}  <Text>(${esc(cleanParen)})</Text>`);
        lines.push(`${indent}</Paragraph>`);
      }
    }
    for (const spoken of block.lines) {
      if (!spoken.trim()) continue;
      lines.push(`${indent}<Paragraph Type="Dialogue">`);
      lines.push(`${indent}  <Text>${esc(spoken.trim())}</Text>`);
      lines.push(`${indent}</Paragraph>`);
    }
  };

  for (const beat of handoff.beats) {
    if (beat.outgoing.length > 0) hasDroppedGraphEdges = true;
    if (beat.implementationChecklist.length > 0 || beat.testCriteria.length > 0) {
      hasDroppedChecklist = true;
    }

    const headingText = beat.slugline?.trim()
      ? beat.slugline.trim().toUpperCase()
      : beat.title.trim().toUpperCase();

    if (!beat.slugline?.trim()) {
      notices.push({
        kind: 'approximated',
        code: 'FDX_SYNTHESIZED_SCENE_HEADING',
        path: `/beats/${beat.frameId}`,
        message: `Beat "${beat.frameId}" had no slugline; emitted Scene Heading from beat title.`,
      });
    }

    const numberAttr = beat.sceneNumber?.trim()
      ? ` Number="${esc(beat.sceneNumber.trim())}"`
      : '';
    lines.push(`    <Paragraph Type="Scene Heading"${numberAttr}>`);
    if (typeof beat.pageEighths === 'number' && beat.pageEighths > 0) {
      const lengthStr = formatPageEighths(beat.pageEighths);
      lines.push(`      <SceneProperties Length="${esc(lengthStr)}" Title="${esc(beat.title)}" />`);
    }
    if (includeNotes) {
      const noteParts: string[] = [];
      if (beat.dramaticGoal?.trim()) noteParts.push(`Goal: ${beat.dramaticGoal.trim()}`);
      if (beat.turn?.trim()) noteParts.push(`Turn: ${beat.turn.trim()}`);
      for (const ann of beat.annotations) {
        if (ann.text.trim()) noteParts.push(`${ann.type}: ${ann.text.trim()}`);
      }
      if (noteParts.length > 0) {
        lines.push('      <ScriptNote>');
        lines.push('        <Paragraph>');
        lines.push(`          <Text>${esc(noteParts.join(' | '))}</Text>`);
        lines.push('        </Paragraph>');
        lines.push('      </ScriptNote>');
      }
    }
    lines.push(`      <Text>${esc(headingText)}</Text>`);
    lines.push('    </Paragraph>');

    // Action paragraphs
    for (const action of beat.actionLines) {
      if (!action.trim()) continue;
      lines.push('    <Paragraph Type="Action">');
      lines.push(`      <Text>${esc(action.trim())}</Text>`);
      lines.push('    </Paragraph>');
    }
    if (beat.actionLines.length === 0 && beat.dialogueBlocks.length === 0 && beat.dramaticGoal?.trim()) {
      lines.push('    <Paragraph Type="Action">');
      lines.push(`      <Text>${esc(beat.dramaticGoal.trim())}</Text>`);
      lines.push('    </Paragraph>');
    }

    // Dialogue blocks with <DualDialogue> pairing when next block sets dual: true
    for (let i = 0; i < beat.dialogueBlocks.length; i++) {
      const cur = beat.dialogueBlocks[i];
      const next = beat.dialogueBlocks[i + 1];
      const curValid = cur && cur.speaker.trim().length > 0 && cur.lines.some(l => l.trim().length > 0);
      if (!curValid) continue;

      const nextIsDualPartner =
        next &&
        next.dual === true &&
        next.speaker.trim().length > 0 &&
        next.lines.some(l => l.trim().length > 0);

      if (nextIsDualPartner) {
        lines.push('    <Paragraph>');
        lines.push('      <DualDialogue>');
        emitDialogueBlock(cur, '        ');
        emitDialogueBlock(next, '        ');
        lines.push('      </DualDialogue>');
        lines.push('    </Paragraph>');
        i += 1; // consumed paired dual block
      } else {
        emitDialogueBlock(cur, '    ');
      }
    }

    // Transition out
    if (beat.transitionOut && beat.transitionOut.trim().length > 0) {
      lines.push('    <Paragraph Type="Transition">');
      lines.push(`      <Text>${esc(beat.transitionOut.trim().toUpperCase())}</Text>`);
      lines.push('    </Paragraph>');
    }
  }

  lines.push('  </Content>');
  lines.push('  <TitlePage>');
  lines.push('    <Content>');
  lines.push('      <Paragraph Alignment="Center" Type="Action">');
  lines.push(`        <Text>${esc(handoff.title)}</Text>`);
  lines.push('      </Paragraph>');
  if (handoff.description?.trim()) {
    lines.push('      <Paragraph Alignment="Center" Type="Action">');
    lines.push(`        <Text>${esc(handoff.description.trim())}</Text>`);
    lines.push('      </Paragraph>');
  }
  lines.push('    </Content>');
  lines.push('  </TitlePage>');
  lines.push('</FinalDraft>');

  if (totalStrippedChars > 0) {
    notices.push({
      kind: 'approximated',
      code: 'FDX_XML10_CHARS_STRIPPED',
      path: '/',
      message: `Stripped ${totalStrippedChars} XML 1.0 illegal control/surrogate character(s) for safe Final Draft output.`,
    });
  }
  if (hasDroppedGraphEdges) {
    notices.push({
      kind: 'dropped',
      code: 'FDX_GRAPH_EDGES_DROPPED',
      path: '/beats',
      message: 'Non-linear storyboard graph connections cannot be encoded in flat Final Draft XML.',
    });
  }
  if (hasDroppedChecklist) {
    notices.push({
      kind: 'dropped',
      code: 'FDX_CHECKLIST_DROPPED',
      path: '/beats',
      message: 'Rewrite checklists and table-read test criteria are omitted from Final Draft XML.',
    });
  }

  return {
    ok: true,
    artifact: `${lines.join('\n')}\n`,
    fidelity: {
      lossless: notices.length === 0,
      notices,
    },
  };
}

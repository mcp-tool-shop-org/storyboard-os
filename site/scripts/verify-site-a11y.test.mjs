// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Source-wiring, palette contrast, and built-HTML accessibility checks for `site/`.
 *
 * Uses linear `indexOf` HTML tag scanning (zero HTML-stripping regexes) so
 * CodeQL stays at 0 alerts. Runs via `node --test site/scripts/verify-site-a11y.test.mjs`.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SITE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = join(SITE_DIR, 'dist');

function readSiteFile(relPath) {
  return readFileSync(join(SITE_DIR, relPath), 'utf8');
}

function relativeLuminance(hex) {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  const intVal = Number.parseInt(clean, 16);
  const channels = [(intVal >> 16) & 255, (intVal >> 8) & 255, intVal & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseCustomProps(block) {
  const props = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match;
  while ((match = re.exec(block)) !== null) {
    props[match[1]] = match[2].trim();
  }
  return props;
}

function resolveColor(token, vars, depth = 0) {
  if (depth > 8) throw new Error(`Circular CSS var reference for "${token}"`);
  const val = vars[token];
  if (!val) throw new Error(`Missing CSS custom property "${token}"`);
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val;
  const varMatch = /^var\((--[a-z0-9-]+)\)$/i.exec(val);
  if (varMatch) return resolveColor(varMatch[1], vars, depth + 1);
  throw new Error(`Unsupported color value "${val}" for "${token}"`);
}

function extractRuleBlock(css, selectorStart) {
  const idx = css.indexOf(selectorStart);
  if (idx === -1) throw new Error(`Selector "${selectorStart}" not found`);
  const openBrace = css.indexOf('{', idx);
  if (openBrace === -1) throw new Error(`Opening brace missing for "${selectorStart}"`);
  const closeBrace = css.indexOf('}', openBrace + 1);
  if (closeBrace === -1) throw new Error(`Closing brace missing for "${selectorStart}"`);
  return css.slice(openBrace + 1, closeBrace);
}

function collectHtmlFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectHtmlFiles(full));
    } else if (entry.endsWith('.html')) {
      files.push(full);
    }
  }
  return files;
}

/** Linear O(n) opening-tag finder (zero HTML-stripping regexes). */
function findOpeningTags(html, tagName) {
  const tags = [];
  const lower = html.toLowerCase();
  const needle = `<${tagName.toLowerCase()}`;
  let cursor = 0;

  while (cursor < html.length) {
    const start = lower.indexOf(needle, cursor);
    if (start === -1) break;
    const after = lower[start + needle.length];
    if (
      after !== '>' &&
      after !== ' ' &&
      after !== '\n' &&
      after !== '\t' &&
      after !== '\r' &&
      after !== '/'
    ) {
      cursor = start + needle.length;
      continue;
    }
    const end = html.indexOf('>', start);
    if (end === -1) break;
    tags.push(html.slice(start, end + 1));
    cursor = end + 1;
  }
  return tags;
}

function getAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = re.exec(tag);
  if (!match) return undefined;
  return match[1] ?? match[2] ?? match[3] ?? '';
}

function hasBooleanAttr(tag, attrName) {
  const re = new RegExp(`(?:^|\\s)${attrName}(?=[\\s=/>])`, 'i');
  return re.test(tag);
}

describe('site WCAG 2.2 AA palette & contrast ratios', () => {
  const starlightCss = readSiteFile('src/styles/starlight-custom.css');

  it('scopes dark and light Starlight tokens cleanly (no bare :root block)', () => {
    assert.doesNotMatch(starlightCss, /(^|\n)\s*:root\s*\{/);
    assert.ok(starlightCss.includes(":root:not([data-theme='light'])"));
    assert.ok(starlightCss.includes(":root[data-theme='light']"));
    assert.ok(starlightCss.includes("[data-theme='light'] ::backdrop"));
  });

  it('meets WCAG 2.2 AA contrast for Starlight dark mode text, borders, and focus tokens', () => {
    const darkBlock = extractRuleBlock(starlightCss, ":root:not([data-theme='light'])");
    const vars = parseCustomProps(darkBlock);
    const textTokens = [
      '--sl-color-white',
      '--sl-color-gray-1',
      '--sl-color-gray-2',
      '--sl-color-gray-3',
      '--sl-color-text',
      '--sl-color-text-accent',
      '--sl-color-accent',
      '--sl-color-accent-high',
    ];

    for (const token of textTokens) {
      const hex = resolveColor(token, vars);
      assert.ok(contrastRatio(hex, '#09090b') >= 4.5, `${token} (${hex}) on #09090b >= 4.5`);
      assert.ok(contrastRatio(hex, '#18181b') >= 4.5, `${token} (${hex}) on #18181b >= 4.5`);
    }

    const invert = resolveColor('--sl-color-text-invert', vars);
    const bgAccent = resolveColor('--sl-color-bg-accent', vars);
    assert.ok(contrastRatio(invert, bgAccent) >= 4.5, 'dark text-invert on bg-accent >= 4.5');

    for (const token of ['--sl-color-hairline', '--ec-brdCol', '--ec-focusBrd']) {
      const hex = resolveColor(token, vars);
      assert.ok(contrastRatio(hex, '#09090b') >= 3.0, `${token} (${hex}) on #09090b >= 3.0`);
      assert.ok(contrastRatio(hex, '#18181b') >= 3.0, `${token} (${hex}) on #18181b >= 3.0`);
    }
  });

  it('meets WCAG 2.2 AA contrast for Starlight light mode text, borders, and focus tokens', () => {
    const lightBlock = extractRuleBlock(starlightCss, ":root[data-theme='light']");
    const vars = parseCustomProps(lightBlock);
    const textTokens = [
      '--sl-color-white',
      '--sl-color-gray-1',
      '--sl-color-gray-2',
      '--sl-color-gray-3',
      '--sl-color-text',
      '--sl-color-text-accent',
      '--sl-color-accent',
      '--sl-color-accent-high',
    ];

    for (const token of textTokens) {
      const hex = resolveColor(token, vars);
      assert.ok(contrastRatio(hex, '#ffffff') >= 4.5, `${token} (${hex}) on #ffffff >= 4.5`);
      assert.ok(contrastRatio(hex, '#f4f4f5') >= 4.5, `${token} (${hex}) on #f4f4f5 >= 4.5`);
    }

    const invert = resolveColor('--sl-color-text-invert', vars);
    const bgAccent = resolveColor('--sl-color-bg-accent', vars);
    assert.ok(contrastRatio(invert, bgAccent) >= 4.5, 'light text-invert on bg-accent >= 4.5');

    for (const token of ['--sl-color-hairline', '--ec-brdCol', '--ec-focusBrd']) {
      const hex = resolveColor(token, vars);
      assert.ok(contrastRatio(hex, '#ffffff') >= 3.0, `${token} (${hex}) on #ffffff >= 3.0`);
      assert.ok(contrastRatio(hex, '#f4f4f5') >= 3.0, `${token} (${hex}) on #f4f4f5 >= 3.0`);
    }
  });
});

describe('site accessibility config, CSS & component wiring', () => {
  it('wires Search, MarkdownContent, MobileMenuToggle, and focusableCodeBlocksPlugin in astro.config.mjs', () => {
    const config = readSiteFile('astro.config.mjs');
    assert.ok(config.includes("Search: './src/components/Search.astro'"));
    assert.ok(config.includes("MarkdownContent: './src/components/MarkdownContent.astro'"));
    assert.ok(config.includes("MobileMenuToggle: './src/components/MobileMenuToggle.astro'"));
    assert.ok(config.includes('focusableCodeBlocksPlugin'));
  });

  it('wires polite live region, aria-hidden kbd, hairline borders, and placeholder contrast in Search.astro', () => {
    const search = readSiteFile('src/components/Search.astro');
    assert.ok(search.includes("import DefaultSearch from '@astrojs/starlight/components/Search.astro';"));
    assert.ok(search.includes('class="sl-search-status"'));
    assert.ok(search.includes('role="status"'));
    assert.ok(search.includes('aria-live="polite"'));
    assert.ok(search.includes('aria-atomic="true"'));
    assert.ok(search.includes('data-search-status'));
    assert.ok(search.includes("shortcut.setAttribute('aria-hidden', 'true')"));
    assert.ok(search.includes("statusRegion.textContent = ''"));
    assert.ok(search.includes('.pagefind-ui__message'));
    assert.ok(search.includes('new MutationObserver(syncSearchStatus)'));
    assert.ok(search.includes('border: 1px solid var(--sl-color-hairline);'));
    assert.ok(search.includes('--pagefind-ui-border: var(--sl-color-hairline);'));

    const placeholderBlock = extractRuleBlock(
      search,
      '#starlight__search .pagefind-ui__search-input::placeholder',
    );
    assert.ok(placeholderBlock.includes('color: var(--sl-color-gray-3);'));
    assert.ok(placeholderBlock.includes('opacity: 1;'));
  });

  it('toggles aria-expanded on the button element in MobileMenuToggle.astro', () => {
    const toggle = readSiteFile('src/components/MobileMenuToggle.astro');
    assert.ok(toggle.includes('aria-expanded="false"'));
    assert.ok(toggle.includes("this.btn.setAttribute('aria-expanded', String(expanded))"));
    assert.ok(!toggle.includes("this.setAttribute('aria-expanded'"));
  });

  it('wraps Markdown tables and deduplicates pre region labels in MarkdownContent.astro', () => {
    const mdContent = readSiteFile('src/components/MarkdownContent.astro');
    assert.ok(mdContent.includes('class="sl-table-scroll" tabindex="0" role="region"'));
    assert.ok(mdContent.includes('dedupePreRegionLabels'));
  });

  it('adds reflow, focus-visible, and 24px target rules in starlight-custom.css and global.css', () => {
    const starlightCss = readSiteFile('src/styles/starlight-custom.css');
    assert.ok(starlightCss.includes('overflow-x: clip'));
    assert.ok(starlightCss.includes('.sl-table-scroll'));
    assert.ok(starlightCss.includes('pre:focus-visible'));
    assert.ok(starlightCss.includes('--ec-focusBrd'));
    assert.ok(starlightCss.includes('min-height: 24px'));
    assert.ok(starlightCss.includes('min-width: 24px'));

    const globalCss = readSiteFile('src/styles/global.css');
    assert.ok(globalCss.includes('overflow-x: clip'));
    assert.ok(globalCss.includes('pre:focus-visible'));
    assert.ok(globalCss.includes('min-height: 24px'));
    assert.ok(globalCss.includes('min-width: 24px'));
  });
});

const SKIP_BUILT_HTML = !existsSync(DIST_DIR) && process.env.STORYBOARD_REQUIRE_SITE_DIST !== '1';

describe('built site HTML accessibility assertions', { skip: SKIP_BUILT_HTML }, () => {
  const htmlFiles = existsSync(DIST_DIR) ? collectHtmlFiles(DIST_DIR) : [];

  it('builds landing page and handbook pages', () => {
    assert.ok(htmlFiles.length >= 2, `expected >= 2 HTML files, got ${htmlFiles.length}`);
  });

  it('renders polite search status live region, mobile menu aria-expanded, and wrapped tables on handbook pages', () => {
    const handbookPages = htmlFiles.filter((file) => file.includes(join('dist', 'handbook')));
    assert.ok(handbookPages.length >= 1, 'expected at least 1 handbook HTML page');

    for (const page of handbookPages) {
      const html = readFileSync(page, 'utf8');

      const statusRegions = findOpeningTags(html, 'div').filter((tag) =>
        hasBooleanAttr(tag, 'data-search-status'),
      );
      assert.equal(statusRegions.length, 1, `[data-search-status] present in ${page}`);
      const statusTag = statusRegions[0];
      assert.equal(getAttr(statusTag, 'role'), 'status', `role on ${statusTag} in ${page}`);
      assert.equal(getAttr(statusTag, 'aria-live'), 'polite', `aria-live on ${statusTag} in ${page}`);
      assert.equal(getAttr(statusTag, 'aria-atomic'), 'true', `aria-atomic on ${statusTag} in ${page}`);

      const menuButtons = findOpeningTags(html, 'button').filter(
        (tag) => getAttr(tag, 'aria-controls') === 'starlight__sidebar',
      );
      assert.equal(menuButtons.length, 1, `mobile menu button present in ${page}`);
      assert.equal(getAttr(menuButtons[0], 'aria-expanded'), 'false', `aria-expanded on button in ${page}`);

      const tableCount = findOpeningTags(html, 'table').length;
      const scrollWrappers = findOpeningTags(html, 'div').filter((tag) =>
        (getAttr(tag, 'class') ?? '').split(/\s+/).includes('sl-table-scroll'),
      );
      assert.equal(scrollWrappers.length, tableCount, `table scroll wrappers match tables in ${page}`);
      for (const wrapper of scrollWrappers) {
        assert.equal(getAttr(wrapper, 'tabindex'), '0');
        assert.equal(getAttr(wrapper, 'role'), 'region');
        assert.ok((getAttr(wrapper, 'aria-label') ?? '').trim().length > 0);
      }
    }
  });

  it('gives every <pre> in handbook pages a focusable region and unique region labels per page', () => {
    const handbookPages = htmlFiles.filter((file) => file.includes(join('dist', 'handbook')));
    for (const page of handbookPages) {
      const html = readFileSync(page, 'utf8');
      const pres = findOpeningTags(html, 'pre');
      for (const pre of pres) {
        assert.equal(getAttr(pre, 'tabindex'), '0', `tabindex on ${pre} in ${page}`);
        assert.equal(getAttr(pre, 'role'), 'region', `role on ${pre} in ${page}`);
        assert.ok((getAttr(pre, 'aria-label') ?? '').trim().length > 0, `aria-label on ${pre} in ${page}`);
      }

      const regionLabels = [];
      for (const tagName of ['div', 'pre', 'section']) {
        for (const tag of findOpeningTags(html, tagName)) {
          if (getAttr(tag, 'role') === 'region') {
            const label = getAttr(tag, 'aria-label');
            if (label) regionLabels.push(label);
          }
        }
      }
      assert.equal(
        new Set(regionLabels).size,
        regionLabels.length,
        `duplicate region labels in ${page}: ${regionLabels.join(', ')}`,
      );
    }
  });
});

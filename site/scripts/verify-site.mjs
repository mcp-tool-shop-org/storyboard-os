#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Post-build HTML and internal-link verifier for `site/dist`.
 *
 * Uses a strictly linear `indexOf` scanner (zero HTML-filtering regexes) to
 * verify required static files, `/storyboard-os/` base-path prefixes, internal
 * href/src targets, and `#fragment` anchor IDs across every built HTML page.
 *
 * Pass `--self-test` to run built-in negative and positive scanner fixtures.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const defaultDistDir = join(siteRoot, 'dist');
const BASE_PREFIX = '/storyboard-os';

const REQUIRED_FILES = [
  'index.html',
  '404.html',
  'favicon.svg',
  'apple-touch-icon.png',
  'og.png',
  'handbook/index.html',
];

const EXTERNAL_SCHEMES = [
  'http:',
  'https:',
  'mailto:',
  'tel:',
  'data:',
  'javascript:',
  'blob:',
];

function isAsciiSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}

function isTagNameChar(ch) {
  const code = ch.charCodeAt(0);
  return (
    (code >= 97 && code <= 122) || // a-z
    (code >= 65 && code <= 90) ||  // A-Z
    (code >= 48 && code <= 57) ||  // 0-9
    ch === '-' ||
    ch === ':'
  );
}

function decodeBasicEntities(value) {
  let out = value;
  if (out.includes('&amp;')) out = out.split('&amp;').join('&');
  if (out.includes('&quot;')) out = out.split('&quot;').join('"');
  if (out.includes('&#39;')) out = out.split('&#39;').join("'");
  if (out.includes('&lt;')) out = out.split('&lt;').join('<');
  if (out.includes('&gt;')) out = out.split('&gt;').join('>');
  return out;
}

/**
 * Linear O(n) HTML attribute scanner using `indexOf` only (no HTML regexes).
 * Skips comments, `<script>` blocks, and `<style>` blocks cleanly.
 */
export function scanHtml(html) {
  const ids = new Set();
  const links = [];
  const lower = html.toLowerCase();
  const len = html.length;
  let i = 0;

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;

    if (html.startsWith('<!--', lt)) {
      const commentEnd = html.indexOf('-->', lt + 4);
      i = commentEnd === -1 ? len : commentEnd + 3;
      continue;
    }

    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const gt = html.indexOf('>', lt + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    if (lt + 1 < len && html[lt + 1] === '/') {
      const gt = html.indexOf('>', lt + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    let pos = lt + 1;
    while (pos < len && isTagNameChar(html[pos])) pos += 1;
    if (pos === lt + 1) {
      i = lt + 1;
      continue;
    }

    const tagName = lower.slice(lt + 1, pos);
    let selfClosing = false;

    while (pos < len) {
      while (pos < len && isAsciiSpace(html[pos])) pos += 1;
      if (pos >= len) break;

      if (html[pos] === '>') {
        pos += 1;
        break;
      }
      if (html[pos] === '/' && pos + 1 < len && html[pos + 1] === '>') {
        selfClosing = true;
        pos += 2;
        break;
      }

      const nameStart = pos;
      while (
        pos < len &&
        !isAsciiSpace(html[pos]) &&
        html[pos] !== '=' &&
        html[pos] !== '>' &&
        html[pos] !== '/'
      ) {
        pos += 1;
      }
      if (pos === nameStart) {
        pos += 1;
        continue;
      }
      const attrName = lower.slice(nameStart, pos);

      while (pos < len && isAsciiSpace(html[pos])) pos += 1;
      let attrValue = '';
      let hasValue = false;

      if (pos < len && html[pos] === '=') {
        hasValue = true;
        pos += 1;
        while (pos < len && isAsciiSpace(html[pos])) pos += 1;
        if (pos < len && (html[pos] === '"' || html[pos] === "'")) {
          const quote = html[pos];
          const valStart = pos + 1;
          const valEnd = html.indexOf(quote, valStart);
          if (valEnd === -1) {
            attrValue = html.slice(valStart);
            pos = len;
          } else {
            attrValue = html.slice(valStart, valEnd);
            pos = valEnd + 1;
          }
        } else {
          const valStart = pos;
          while (pos < len && !isAsciiSpace(html[pos]) && html[pos] !== '>') {
            pos += 1;
          }
          attrValue = html.slice(valStart, pos);
        }
      }

      if (hasValue) {
        const decoded = decodeBasicEntities(attrValue).trim();
        if (attrName === 'id' && decoded.length > 0) {
          ids.add(decoded);
        } else if (
          (attrName === 'href' || attrName === 'src') &&
          tagName !== 'base' &&
          decoded.length > 0
        ) {
          links.push({ attr: attrName, tag: tagName, value: decoded });
        }
      }
    }

    if (!selfClosing && (tagName === 'script' || tagName === 'style')) {
      const closeNeedle = `</${tagName}`;
      const closeStart = lower.indexOf(closeNeedle, pos);
      if (closeStart === -1) {
        i = len;
      } else {
        const closeGt = html.indexOf('>', closeStart + closeNeedle.length);
        i = closeGt === -1 ? len : closeGt + 1;
      }
    } else {
      i = pos;
    }
  }

  return { ids, links };
}

function isExternalRef(raw) {
  const lowered = raw.toLowerCase();
  if (lowered.startsWith('//')) return true;
  for (const scheme of EXTERNAL_SCHEMES) {
    if (lowered.startsWith(scheme)) return true;
  }
  return false;
}

function* walkHtmlFiles(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) {
      yield* walkHtmlFiles(full);
    } else if (ent.isFile() && ent.name.endsWith('.html')) {
      yield full;
    }
  }
}

function resolveDistTarget(distDir, normalizedSitePath) {
  const trimmed = normalizedSitePath.startsWith('/')
    ? normalizedSitePath.slice(1)
    : normalizedSitePath;
  const segments = trimmed.split('/').filter((s) => s.length > 0);
  for (const seg of segments) {
    if (seg === '..') return null;
  }

  const candidateBase = segments.length === 0 ? distDir : join(distDir, ...segments);
  const candidates =
    segments.length === 0
      ? [join(distDir, 'index.html')]
      : [candidateBase, join(candidateBase, 'index.html'), `${candidateBase}.html`];

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function verifyHtmlMap(pages, resolveFileExists, basePrefix = BASE_PREFIX) {
  const issues = [];
  const parsed = new Map();

  for (const [relPath, html] of pages.entries()) {
    parsed.set(relPath, scanHtml(html));
  }

  for (const [relPath, { ids, links }] of parsed.entries()) {
    const pageDir = posix.dirname(relPath);
    for (const link of links) {
      const raw = link.value;
      if (isExternalRef(raw)) continue;

      if (raw.startsWith('#')) {
        const frag = safeDecode(raw.slice(1));
        if (frag.length > 0 && !ids.has(frag)) {
          issues.push({
            code: 'SITE_BROKEN_FRAGMENT',
            file: relPath,
            attr: link.attr,
            href: raw,
            message: `Fragment "#${frag}" not found in ${relPath}`,
          });
        }
        continue;
      }

      const hashIdx = raw.indexOf('#');
      const withoutHash = hashIdx === -1 ? raw : raw.slice(0, hashIdx);
      const fragment = hashIdx === -1 ? '' : safeDecode(raw.slice(hashIdx + 1));
      const queryIdx = withoutHash.indexOf('?');
      const rawPath = queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx);
      const decodedPath = safeDecode(rawPath);

      let siteRelPath;
      if (decodedPath.startsWith('/')) {
        if (decodedPath === basePrefix || decodedPath.startsWith(`${basePrefix}/`)) {
          siteRelPath = decodedPath.slice(basePrefix.length) || '/';
        } else {
          issues.push({
            code: 'SITE_MISSING_BASE_PREFIX',
            file: relPath,
            attr: link.attr,
            href: raw,
            message: `Root-relative ${link.attr}="${raw}" omits required base prefix "${basePrefix}/"`,
          });
          continue;
        }
      } else {
        const baseDir = pageDir === '.' ? '/' : `/${pageDir}/`;
        siteRelPath = posix.resolve(baseDir, decodedPath);
      }

      const resolved = resolveFileExists(siteRelPath);
      if (!resolved) {
        issues.push({
          code: 'SITE_BROKEN_LINK',
          file: relPath,
          attr: link.attr,
          href: raw,
          message: `Internal ${link.attr}="${raw}" resolved to "${siteRelPath}" which does not exist in site/dist`,
        });
        continue;
      }

      if (fragment.length > 0 && resolved.endsWith('.html')) {
        const targetParsed = parsed.get(resolved);
        if (targetParsed && !targetParsed.ids.has(fragment)) {
          issues.push({
            code: 'SITE_BROKEN_FRAGMENT',
            file: relPath,
            attr: link.attr,
            href: raw,
            message: `Fragment "#${fragment}" not found in target "${resolved}" (from ${link.attr}="${raw}")`,
          });
        }
      }
    }
  }

  return {
    pageCount: pages.size,
    linkCount: [...parsed.values()].reduce((acc, p) => acc + p.links.length, 0),
    issues,
  };
}

function runSelfTest() {
  const fixturePages = new Map([
    [
      'index.html',
      [
        '<!doctype html><html><body>',
        '<!-- <a href="/broken-in-comment">ignored</a> -->',
        '<script>const x = "<a href=\\"/broken-in-script\\">ignored</a>";</script>',
        '<style>.a { content: "<a href=\\"/broken-in-style\\">"; }</style>',
        '<main id="platform">',
        '<a href="#platform">ok anchor</a>',
        '<a href="handbook/">ok relative</a>',
        '<a href="/storyboard-os/handbook/#intro">ok base+frag</a>',
        '<a href="#missing-anchor">bad anchor</a>',
        '<a href="/handbook/">missing base prefix</a>',
        '<a href="/storyboard-os/does-not-exist/">broken target</a>',
        '<a href="https://example.com/external">external</a>',
        '</main></body></html>',
      ].join('\n'),
    ],
    [
      'handbook/index.html',
      '<!doctype html><html><body><h1 id="intro">Handbook</h1><a href="/storyboard-os/#platform">home</a></body></html>',
    ],
  ]);

  const resolver = (sitePath) => {
    const clean = sitePath.replace(/^\/+/, '');
    if (clean === '' || clean === 'index.html') return 'index.html';
    if (clean === 'handbook' || clean === 'handbook/' || clean === 'handbook/index.html') {
      return 'handbook/index.html';
    }
    return null;
  };

  const res = verifyHtmlMap(fixturePages, resolver);
  const codes = res.issues.map((item) => item.code).sort();
  const expected = ['SITE_BROKEN_FRAGMENT', 'SITE_BROKEN_LINK', 'SITE_MISSING_BASE_PREFIX'];
  if (JSON.stringify(codes) !== JSON.stringify(expected)) {
    console.error('verify-site --self-test FAILED:', { expected, actual: codes, issues: res.issues });
    process.exit(1);
  }
  console.log('ok    verify-site --self-test: 3/3 negative cases caught and comment/script/style blocks ignored.');
  process.exit(0);
}

function main() {
  if (process.argv.includes('--self-test')) {
    runSelfTest();
  }

  const distDir = defaultDistDir;
  if (!existsSync(distDir)) {
    console.error('ERROR: site/dist does not exist — run `pnpm --filter site build` first');
    process.exit(1);
  }

  const missingRequired = REQUIRED_FILES.filter((f) => !existsSync(join(distDir, f)));
  if (missingRequired.length > 0) {
    console.error(`ERROR: site/dist missing required file(s): ${missingRequired.join(', ')}`);
    process.exit(1);
  }

  const pages = new Map();
  for (const fullPath of walkHtmlFiles(distDir)) {
    const rel = relative(distDir, fullPath).replace(/\\/g, '/');
    pages.set(rel, readFileSync(fullPath, 'utf8'));
  }

  if (pages.size === 0) {
    console.error('ERROR: no HTML files found in site/dist');
    process.exit(1);
  }

  const res = verifyHtmlMap(pages, (siteRelPath) => {
    const abs = resolveDistTarget(distDir, siteRelPath);
    return abs ? relative(distDir, abs).replace(/\\/g, '/') : null;
  });

  if (res.issues.length > 0) {
    console.error(`ERROR: verify-site found ${res.issues.length} broken link / dist issue(s):`);
    for (const issue of res.issues) {
      console.error(`  - [${issue.code}] ${issue.file}: ${issue.message}`);
    }
    process.exit(1);
  }

  console.log(
    `ok    verify-site: ${res.pageCount} HTML pages, ${res.linkCount} attributes scanned, 0 broken internal links or fragments.`,
  );
}

const isEntrypoint =
  process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1]);
if (isEntrypoint || process.argv[1]?.endsWith('verify-site.mjs')) {
  main();
}

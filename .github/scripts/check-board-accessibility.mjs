// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// Run after the four Astro builds. Use the runner's Chrome and only built files.
// Each vertical gets a fresh storage partition, including the editor fixtures.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const boards = {
  rpg: '/storyboards/quest-01',
  cinematic: '/sequences/demo-launch-trailer',
  marketing: '/campaigns/campaign-01',
  screenplay: '/scenes/screenplay-01',
};
const origin = 'https://storyboard.test';
const failures = [];

async function inspect(page, name) {
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: ['label', 'select-name', 'button-name', 'color-contrast', 'target-size', 'landmark-one-main'],
      resultTypes: ['violations'],
    });
    return result.violations.map(({ id, nodes }) => ({
      id,
      count: nodes.length,
      examples: nodes.slice(0, 4).map(({ target, failureSummary }) => [target, failureSummary]),
    }));
  });
  if (violations.length) failures.push({ name, violations });
}

async function openBuiltFiles(browser, files) {
  const page = await browser.newPage({ colorScheme: 'dark', reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(10_000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/\/$/, '');
    const file = files.get(path + '/index.html') ?? files.get(path);
    if (url.origin !== origin || !file) return route.abort();
    return route.fulfill({ path: file });
  });

  return page;
}

async function checkDocs(browser) {
  const root = join('site', 'dist');
  const files = new Map(readdirSync(root, { recursive: true }).map(file => [
    '/storyboard-os/' + file.replaceAll('\\', '/'), join(root, file),
  ]));
  const page = await openBuiltFiles(browser, files);
  await page.goto(origin + '/storyboard-os/handbook/');
  await page.locator('html[data-theme="dark"] main h1').waitFor();
  await inspect(page, 'dark handbook');
  await page.close();
  console.log('Dark handbook checked');
}

async function checkApp(browser, app, board) {
  const root = join('apps', app + '-storyboard', 'dist');
  const files = new Map();
  let pages = 0;
  for (const file of readdirSync(root, { recursive: true })) {
    const path = '/' + file.replaceAll('\\', '/');
    if (!/\.[^/]+$/.test(path)) continue;
    const local = join(root, file);
    files.set(path, local);
    if (!path.endsWith('.html')) continue;
    const html = readFileSync(local, 'utf8');
    assert.equal(html.match(/<main\b/g)?.length, 1, path);
    assert.match(html, /<main\b[^>]*id="main-content"[^>]*tabindex="-1"/, path);
    assert.match(html, /<a\b[^>]*href="#main-content"/, path);
    pages++;
  }

  const page = await openBuiltFiles(browser, files);
  const brief = board + '/handoff';
  const frame = [...files.keys()].find(path => path.startsWith(board + '/frames/'));
  const samples = ['/', '/projects', board, brief];
  if (frame) samples.push(frame);
  if (files.has('/templates/index.html')) samples.push('/templates');
  if (files.has('/404.html')) samples.push('/404.html');
  for (const path of samples) {
    await page.goto(origin + path);
    if (path === board) await page.locator('#board-content canvas').first().waitFor();
    if (path === '/projects') await page.locator('main astro-island > *:visible').first().waitFor();
    const target = path === board ? '#board-content' : '#main-content';
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), target, app + path);
    assert.ok(await page.locator(':focus').evaluate(el => parseFloat(getComputedStyle(el).outlineWidth) >= 2));
    await page.keyboard.press('Enter');
    await page.locator(target + ':focus').waitFor();
    if (app === 'cinematic' && path === brief) {
      assert.equal(await page.locator('h2.section-title').count(), 3);
      assert.ok(await page.locator('h3.shot-title').count());
      assert.equal(await page.locator('table[aria-label] th[scope="col"]').count(), 3);
    }
    await inspect(page, app + path);
  }

  if (app === 'cinematic' || app === 'rpg') {
    if (app === 'cinematic') {
      await page.goto(origin + '/projects');
      await page.getByRole('button', { name: /New Project/ }).first().click();
    } else {
      await page.goto(origin + '/templates');
      await page.locator('a[href*="/projects/new?"]').first().click();
    }
    await page.locator('form input:not([type=file])').first().fill('River & sky');
    await page.locator('form button[type=submit]').click();
    await page.locator('#board-content canvas').first().waitFor();
    if (app === 'cinematic') {
      await page.getByRole('button', { name: /Reel \(/ }).click();
      await page.getByRole('textbox', { name: 'New sequence title' }).waitFor();
      await page.getByRole('combobox', { name: 'New sequence template' }).waitFor();
    } else {
      await page.locator('[role=listbox] [role=option]').first().click();
      await page.getByRole('button', { name: /Edit Beat/ }).click();
      await page.getByRole('textbox', { name: /In-Game Text/i }).waitFor();
      await page.getByRole('textbox', { name: /Designer Notes/i }).waitFor();
    }
    await inspect(page, app + ' editor');
  }
  console.log(app + ': ' + pages + ' built pages, ' + samples.length + ' keyboard routes');
  await page.close();
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] });
try {
  for (const [app, board] of Object.entries(boards)) {
    try {
      await checkApp(browser, app, board);
    } catch (error) {
      failures.push({ app, error: error.stack });
    }
  }
  await checkDocs(browser);
  assert.deepEqual(failures, [], JSON.stringify(failures, null, 2));
} finally {
  await browser.close();
}

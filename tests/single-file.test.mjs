// Single-file build: run with `npm run test:browser`.
// Builds dist/neckster.html in memory, writes it to a temporary folder and opens it from
// disk (file://) in headless Chromium with the network cut off, as when someone double-clicks it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { buildSingle, localRefs, SINGLE, stampVersion, versionLabel } from '../scripts/build.mjs';
import { AUDIO_SPY, DEFAULT_RUN, pickLang } from './support.mjs';

let dir, url, browser, html;
before(async () => {
  html = buildSingle();
  dir = mkdtempSync(join(tmpdir(), 'fretnav-'));
  writeFileSync(join(dir, SINGLE), html);
  url = pathToFileURL(join(dir, SINGLE)).href;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

async function openFile() {
  const ctx = await browser.newContext();
  await ctx.route(/^https?:/, r => r.abort()); // offline: Google Fonts and everything else fail
  const page = await ctx.newPage(),
    errors = [],
    failedFiles = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('requestfailed', r => {
    if (r.url().startsWith('file:')) failedFiles.push(r.url());
  });
  await page.addInitScript(AUDIO_SPY);
  await page.goto(url);
  return { ctx, page, errors, failedFiles };
}

test('the single file has no install or offline parts and refers to no other local file', () => {
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.deepEqual(localRefs(html), []);
  assert.doesNotMatch(html, /rel="manifest"|serviceWorker\.register|<!-- \/?web-app/);
});

test('the single file keeps the title and description, without link preview tags', () => {
  assert.equal(SINGLE, 'neckster.html');
  assert.match(html, /<title>Neckster – guitar fretboard trainer: scales, diagonal runs, CAGED shapes<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]*CAGED[^"]*">/);
  assert.doesNotMatch(html, /property="og:|name="twitter:|application\/ld\+json/);
});

test('opened from disk with no network, every view works in both languages', async () => {
  const { ctx, page, errors, failedFiles } = await openFile();
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    for (const v of ['map', 'run', 'one', 'prog']) {
      await page.click(`#view button[data-v=${v}]`);
      assert.ok((await page.locator('#neck g[data-s]').count()) > 20, `${lang}/${v}: neck has notes`);
    }
  }
  assert.equal(
    await page.locator('#scale button').count(),
    await page.evaluate(() => Object.keys(window.__fn.SC).length),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(failedFiles, []);
  await ctx.close();
});

test('opened from disk, the toolbar icons render', async () => {
  const { ctx, page, errors } = await openFile();
  for (const v of ['map', 'one', 'run', 'prog']) {
    await page.click(`#view button[data-v=${v}]`);
    // the menu chips' drop-down arrow is a small triangle by design: left out
    const icons = await page.$$eval('#tbar button:not([hidden]):not(.mk-mbtn) svg.ic path', ps =>
      ps
        .filter(p => p.getClientRects().length)
        .map(p => {
          const r = p.getBoundingClientRect();
          return { d: p.getAttribute('d').length, w: r.width, h: r.height };
        }),
    );
    assert.ok(icons.length >= 2, `${v}: icons in the toolbar`);
    for (const i of icons) assert.ok(i.d > 20 && i.w > 8 && i.h > 8, `${v}: an icon is drawn`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('opened from disk, a run plays in time and the progression counts in', async () => {
  const { ctx, page, errors } = await openFile();
  await page.click('#view button[data-v=run]');
  await page.fill('#bpm', '200');
  await page.dispatchEvent('#bpm', 'input');
  const expected = await page.evaluate(DEFAULT_RUN);
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 15000,
  });
  const { notes, times } = await page.evaluate(() => ({ notes: window.__notes, times: window.__times }));
  assert.deepEqual(notes, expected);
  for (let i = 1; i < times.length; i++)
    assert.ok(Math.abs(times[i] - times[i - 1] - 0.15) < 0.001, 'eighth notes 150 ms apart');
  await page.click('#view button[data-v=prog]');
  await page.click('#play');
  await page.waitForFunction(() => /Bar|Mesure/.test(document.getElementById('pstat').textContent), null, {
    timeout: 8000,
  });
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('opened from disk, settings are remembered after reloading', async () => {
  const { ctx, page, errors } = await openFile();
  await page.click('#scale button[data-v=mpent]');
  await page.reload();
  assert.equal(await page.getAttribute('#scale button[data-v=mpent]', 'aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the footer shows the version label: build date and short commit, in both languages', async () => {
  assert.match(versionLabel('2026-12-15'), /^2026-12-15 · [0-9a-f]{7}\+?$/);
  assert.equal(stampVersion('<p><span id="vernum">dev</span></p>', 'X'), '<p><span id="vernum">X</span></p>');
  assert.throws(() => stampVersion('<p>no label</p>'), /vernum/);
  const { ctx, page, errors } = await openFile();
  for (const [lang, word] of [
    ['en', 'Version'],
    ['fr', 'Version'],
  ]) {
    await pickLang(page, lang);
    const text = await page.locator('.foot #ver').innerText();
    assert.match(text, new RegExp(`^${word} \\d{4}-\\d{2}-\\d{2} · [0-9a-f]{7}\\+?$`), `${lang}: ${text}`);
    assert.ok(await page.locator('.foot #ver').isVisible());
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

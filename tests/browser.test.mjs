// Browser tests: run with `npm run test:browser`.
// First time only: `npm install` then `npx playwright install chromium`.
// Starts a small static server on the repository folder, opens the app in headless Chromium
// and checks every view in both languages, tooltips, playback, the run chain and offline use.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain' };
let server, browser, base;

before(async () => {
  server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(body); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, 'localhost', r));
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// Counts notes played: the run sound uses a sawtooth oscillator.
const AUDIO_SPY = `window.__notes=[];const AC=window.AudioContext;
class Spy extends AC{createOscillator(){const o=super.createOscillator();const s=o.start.bind(o);
o.start=t=>{if(o.type==='sawtooth')__notes.push(Math.round(12*Math.log2(o.frequency.value/440)+69));return s(t);};return o;}}
window.AudioContext=Spy;`;

async function openPage(ctx) {
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(AUDIO_SPY);
  await page.goto(base);
  return { page, errors };
}

test('every view renders in English and French with no raw text keys', async () => {
  const ctx = await browser.newContext(); const { page, errors } = await openPage(ctx);
  for (const lang of ['en', 'fr']) {
    await page.click(`#lang button[data-v=${lang}]`);
    for (const v of ['map', 'run', 'one', 'pos', 'prog']) {
      await page.click(`#view button[data-v=${v}]`);
      const text = await page.evaluate(() => document.body.innerText + '\n' +
        [...document.querySelectorAll('[data-tip]')].map(e => e.dataset.tip).join('\n'));
      const keys = text.match(/\b(?:h|t|e|sc|scl|scs|lab|st|aria|b3|v)_[A-Za-z0-9_]+\b/g) || [];
      assert.deepEqual(keys, [], `${lang}/${v}: untranslated keys ${keys.join(', ')}`);
      assert.ok(await page.locator('#neck g[data-s]').count() > 20, `${lang}/${v}: neck has notes`);
    }
  }
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('there is one Scale button for each scale in SC, in the same order', async () => {
  const ctx = await browser.newContext(); const { page, errors } = await openPage(ctx);
  const keys = await page.evaluate(() => Object.keys(window.__fn.SC));
  const buttons = await page.$$eval('#scale button', bs => bs.map(b => b.dataset.v));
  assert.deepEqual(buttons, keys);
  assert.deepEqual(await page.$$eval('#scale button', bs => bs.map(b => b.textContent)),
    ['Major', 'Natural minor', 'Harmonic minor', 'Major pent.', 'Minor pent.']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('tooltips show on hover', async () => {
  const ctx = await browser.newContext(); const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  await page.hover('#tip-rstyle');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('tipbox')).display), 'block');
  assert.ok((await page.innerText('#tipbox')).length > 40);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('chain of an up run and a down run loops without repeating the joining notes', async () => {
  const ctx = await browser.newContext(); const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  await page.click('#scale button[data-v=mpent]');
  await page.click('#rdir button[data-v=up]');
  await page.selectOption('#start', '0');
  await page.click('#b3 button[data-v=next]');
  await page.click('#cadd');
  await page.click('#rdir button[data-v=down]');      // starts where the up run ended
  await page.click('#cadd');
  assert.equal(await page.locator('#chain .chip').count(), 2);
  await page.fill('#bpm', '200'); await page.dispatchEvent('#bpm', 'input');
  await page.check('#loop');
  await page.click('#cplay');
  await page.waitForFunction(() => window.__notes.length >= 36, null, { timeout: 15000 });
  await page.click('#cplay');
  const n = await page.evaluate(() => window.__notes.slice(0, 36));
  // A2 up to A5 (16 notes), down to A2 (15 more, top A not repeated), then up again from C3 (A2 not repeated)
  assert.deepEqual(n.slice(0, 16), [45,48,50,52,55,57,60,62,64,67,69,72,74,76,79,81]);
  assert.deepEqual(n.slice(16, 31), [79,76,74,72,69,67,64,62,60,57,55,52,50,48,45]);
  assert.equal(n[31], 48);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression view counts in and follows the chords', async () => {
  const ctx = await browser.newContext(); const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=prog]');
  assert.equal(await page.locator('#bars .card').count(), 8);
  await page.fill('#chart', 'A | Hm');
  assert.match(await page.innerText('#perr'), /Hm/);
  await page.fill('#chart', 'A | E | F#m | C#m | D | A | D | E');
  await page.fill('#pbpm', '220'); await page.dispatchEvent('#pbpm', 'input');
  await page.click('#pplay');
  await page.waitForFunction(() => /Bar|Mesure/.test(document.getElementById('pstat').textContent), null, { timeout: 5000 });
  await page.click('#pplay');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('installable and works offline after the first visit', async () => {
  const ctx = await browser.newContext(); const { page, errors } = await openPage(ctx);
  const man = await page.evaluate(() => fetch('manifest.webmanifest').then(r => r.json()));
  assert.equal(man.display, 'standalone');
  assert.ok(man.icons.some(i => i.sizes === '512x512') && man.icons.some(i => i.sizes === '192x192'));
  assert.ok(await page.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active)));
  await page.reload();
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
  await ctx.setOffline(true);
  await page.reload();
  assert.ok(await page.locator('#neck g[data-s]').count() > 20, 'page loads offline');
  assert.deepEqual(errors, []);
  await ctx.close();
});

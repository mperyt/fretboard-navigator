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
import * as M from '../js/music.js';
import {
  AUDIO_SPY,
  AUDIO_BLOCKED,
  AUDIO_HANGS,
  DEFAULT_RUN,
  STOP_WHILE_SCHEDULED,
  playRing,
  pickLang,
  pickNN,
  pickScale,
  pickTonic,
  choose,
  goView,
  chooseStart,
  fillChart,
  savePreset,
  editChart,
} from './support.mjs';
import { visFrets, midFret } from './support.mjs';
import { ACCEPT_CHART, ACCEPT_STATE, CANON_CHART } from './fixtures.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.json': 'application/json',
  '.md': 'text/plain',
};
let server, browser, base;

before(async () => {
  server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(r => server.listen(0, 'localhost', r));
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function openPage(ctx) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(AUDIO_SPY);
  await page.goto(base);
  return { page, errors };
}

test('every view renders in English and French with no raw text keys', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    for (const v of ['map', 'run', 'one', 'prog']) {
      await goView(page, v);
      const text = await page.evaluate(
        () =>
          document.body.innerText +
          '\n' +
          [...document.querySelectorAll('[data-tip]')].map(e => e.dataset.tip).join('\n'),
      );
      const keys = text.match(/\b(?:h|t|e|sc|scl|scs|lab|st|aria|b3|v)_[A-Za-z0-9_]+\b/g) || [];
      assert.deepEqual(keys, [], `${lang}/${v}: untranslated keys ${keys.join(', ')}`);
      assert.ok((await page.locator('#neck g[data-s]').count()) > 20, `${lang}/${v}: neck has notes`);
    }
  }
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr');
  await pickNN(page, 'solf'); // solfège note names
  assert.equal(await page.innerText('#tonic .pk-val > :first-child'), 'La');
  await page.click('#scale .pk-btn');
  assert.match(await page.innerText('#scale [data-v=maj]'), /Do♯/);
  await page.keyboard.press('Escape');
  await pickNN(page, 'abc');
  assert.equal(await page.innerText('#tonic .pk-val > :first-child'), 'A');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the page is called Neckster in English and French, with no visible tagline', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const seen = {};
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    seen[lang] = await page.evaluate(() => ({
      h1: document.querySelector('h1').textContent,
      tagline: document.querySelectorAll('.tagline').length,
      title: document.title,
    }));
  }
  assert.deepEqual(seen, {
    en: {
      h1: 'Neckster',
      tagline: 0,
      title: 'Neckster – guitar fretboard trainer: scales, diagonal runs, CAGED shapes',
    },
    fr: {
      h1: 'Neckster',
      tagline: 0,
      title: 'Neckster – entraîneur de manche de guitare : gammes, traits en diagonale, positions CAGED',
    },
  });
  const text = await page.evaluate(() => document.documentElement.outerHTML);
  assert.doesNotMatch(text, /fretboard navigator|navigateur de manche|fretwizz/i);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the hosted page describes the app: title, description, link preview tags and JSON-LD', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  // as a link preview robot sees it: the HTML as served, before any script runs
  await page.route(/\.js$/, r => r.abort());
  await page.goto(base);
  const head = await page.evaluate(() => {
    const meta = {};
    for (const m of document.querySelectorAll('meta[property], meta[name]'))
      meta[m.getAttribute('property') || m.name] = m.content;
    return {
      title: document.title,
      meta,
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent),
    };
  });
  const title = 'Neckster – guitar fretboard trainer: scales, diagonal runs, CAGED shapes';
  assert.equal(head.title, title);
  const desc = head.meta.description;
  assert.ok(desc.length >= 120 && desc.length <= 160, `description is ${desc.length} characters`);
  for (const w of ['scales', 'diagonal runs', 'CAGED', 'chord progressions', 'English', 'French', 'Free', 'offline'])
    assert.ok(desc.includes(w), `description mentions ${w}`);
  assert.equal(head.meta['og:title'], title);
  assert.equal(head.meta['og:description'], desc);
  assert.equal(head.meta['og:type'], 'website');
  assert.equal(head.meta['og:url'], 'https://neckster.pages.dev/');
  assert.equal(head.meta['og:image'], 'https://neckster.pages.dev/og-image.png');
  assert.equal(head.meta['twitter:card'], 'summary_large_image');
  assert.equal(head.meta['apple-mobile-web-app-title'], 'Neckster');
  // the image is in the repository, is a PNG and is 1200×630
  const png = await readFile(join(ROOT, new URL(head.meta['og:image']).pathname));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.equal([head.meta['og:image:width'], head.meta['og:image:height']].join('×'), '1200×630');
  // JSON-LD
  assert.equal(head.ld.length, 1);
  const ld = JSON.parse(head.ld[0]);
  assert.equal(ld['@context'], 'https://schema.org');
  assert.equal(ld['@type'], 'WebApplication');
  assert.equal(ld.name, 'Neckster');
  assert.equal(ld.description, desc);
  assert.equal(ld.url, 'https://neckster.pages.dev/');
  assert.equal(ld.applicationCategory, 'MusicApplication');
  assert.deepEqual(ld.inLanguage, ['en', 'fr']);
  assert.equal(ld.offers['@type'], 'Offer');
  assert.equal(Number(ld.offers.price), 0);
  // the manifest has the name and the same description
  const man = JSON.parse(await readFile(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.deepEqual([man.name, man.short_name, man.description], ['Neckster', 'Neckster', desc]);
  await ctx.close();
});

test('the header: the name, four view tabs, four captioned fields and the Preferences gear', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, errors } = await openPage(ctx);
  const order = await page.$$eval('#nav > *, #fields > *', es =>
    es.filter(e => e.id && e.getClientRects().length).map(e => e.id),
  );
  assert.deepEqual(order, ['view', 'fields', 'tonic', 'scale', 'labsel', 'prefwrap']);
  assert.equal(await page.getAttribute('#view', 'role'), 'tablist');
  assert.deepEqual(await page.$$eval('#view [role=tab]', bs => bs.map(b => b.dataset.v)), [
    'map',
    'one',
    'run',
    'prog',
  ]);
  // the first visit opens Diagonal run
  assert.deepEqual(await page.$$eval('#view [role=tab]', bs => bs.map(b => b.getAttribute('aria-selected'))), [
    'false',
    'false',
    'true',
    'false',
  ]);
  // the current view: bold with a red underline
  const tab = await page.$eval('#view [aria-selected=true]', b => {
    const c = getComputedStyle(b);
    return [c.fontWeight, c.borderBottomColor, c.borderBottomWidth];
  });
  assert.deepEqual(tab, ['700', 'rgb(229, 72, 77)', '3px']);
  // each field shows its caption and its value, with the menus closed
  const cap = id => page.innerText(`#${id} .pk-cap`),
    val = id => page.innerText(`#${id} .pk-val > :first-child`);
  assert.deepEqual(
    [
      await cap('tonic'),
      await val('tonic'),
      await cap('scale'),
      await val('scale'),
      await cap('labsel'),
      await val('labsel'),
    ],
    ['Tonic', 'A', 'Scale or mode', 'Major', 'Show on fretboard', 'Note names'],
  );
  assert.equal(await page.isVisible('#refsel'), false, 'no reference with note names only');
  await pickLab(page, 'b');
  assert.deepEqual([await cap('refsel'), await val('refsel')], ['Measure intervals from', 'Scale tonic (A)']);
  // the gear: an outlined icon, named Preferences; no notes summary in the header any more
  assert.equal(await page.getAttribute('#prefsbtn', 'aria-label'), 'Preferences');
  assert.equal(await page.getAttribute('#prefsbtn', 'data-tip'), 'Preferences');
  assert.equal(await page.locator('#now, #noteline, #langbtn').count(), 0);
  // a click on a tab opens the view; the tab keeps the focus; arrows move between the tabs, not the shapes
  await page.click('#view [data-v=one]');
  await page.click('#view [data-v=run]');
  assert.equal(await page.getAttribute('#view [data-v=run]', 'aria-selected'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'run');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'prog');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).view), 'prog');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the header fits its content: one row on a wide screen, then two, then a phone layout; nothing overflows', async () => {
  // English, A major, notes and intervals, the E chord: the brief's targets (at most 100, 160 and 210 px); a phone
  // (under 600 px, or short landscape) shows the key and the labels as two summaries that open the fields (brief 02A)
  const S = { t: 9, sc: 'maj', lab: 'b', labn: 'b', ref: 'chord', chord: 4 };
  for (const lang of ['en', 'fr'])
    for (const [w, h, max, tabs] of [
      [1440, 900, 100, true],
      [1280, 800, 160, true],
      [1024, 768, 160, true],
      [844, 390, 70, false],
      [700, 800, 220, true],
      [390, 844, 140, false],
      [320, 700, 200, false],
    ]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.addInitScript(s => localStorage.setItem('fretnav.v1', JSON.stringify(s)), { ...S, lang });
      await page.goto(base);
      await page.evaluate(() => document.fonts.ready);
      const at = `${lang} ${w}`,
        hd = await page.locator('#hd').boundingBox();
      if (lang === 'en') assert.ok(hd.height <= max, `${at}: header ${hd.height} px high (at most ${max})`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), w, `${at}: no page overflow`);
      if (lang === 'en') assert.equal(await page.isVisible('#view'), tabs, `${at}: tabs shown`);
      assert.equal(await page.isVisible('#viewpick'), !(await page.isVisible('#view')), `${at}: tabs or a View field`);
      const phone = w < 600 || h <= 500;
      assert.equal(await page.isVisible('#sums'), phone, `${at}: summaries on a phone only`);
      if (phone) {
        assert.equal(await page.isVisible('#tonic'), false, `${at}: fields closed`);
        assert.match(await page.textContent('#keysum'), lang === 'en' ? /A major/ : /A majeur/);
        assert.match(
          await page.textContent('#labsum'),
          lang === 'en' ? /Notes \+ intervals from chord root E/ : /Notes \+ intervalles depuis la fondamentale E/,
        );
      }
      // every field and the gear inside the header, at least 44 px to tap, captions visible and not cut
      for (const id of ['tonic', 'scale', 'labsel', 'refsel']) {
        const sum = id === 'tonic' || id === 'scale' ? '#keysum' : '#labsum';
        if (phone && (await page.getAttribute(sum, 'aria-expanded')) === 'false') await page.click(sum);
        const hd = await page.locator('#hd').boundingBox();
        const r = await page.locator(`#${id} .pk-btn`).boundingBox();
        assert.ok(r.height >= 44, `${at}: ${id} ${r.height} px tall`);
        assert.ok(
          r.x >= 0 && r.x + r.width <= w + 0.5 && r.y + r.height <= hd.y + hd.height,
          `${at}: ${id} in the header`,
        );
        assert.ok(
          await page.$eval(`#${id} .pk-cap`, e => e.scrollWidth <= e.clientWidth + 1),
          `${at}: ${id} caption not cut`,
        );
      }
      const g = await page.locator('#prefsbtn').boundingBox();
      assert.ok(g.width >= 44 && g.height >= 44 && g.x + g.width <= w, `${at}: gear on screen`);
      // phone: name, view and gear on the first row; the two summaries on the second (beside the view in short
      // landscape); an open summary shows its two fields side by side below
      if (phone) {
        const y = async sel => Math.round((await page.locator(sel).boundingBox()).y);
        const [v, k, l, lb, rf] = [
          await y('#viewpick .pk-btn'),
          await y('#keysum'),
          await y('#labsum'),
          await y('#labsel .pk-btn'),
          await y('#refsel .pk-btn'),
        ];
        assert.ok(
          (h <= 500 ? (lang === 'en' ? v === k : v <= k) : v < k) && k === l && l < lb && lb === rf,
          `${at}: rows ${[v, k, l, lb, rf]}`,
        );
        // a second press closes it, focus stays on the summary
        await page.click('#labsum');
        assert.equal(await page.isVisible('#labsel'), false);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'labsum');
      }
      assert.deepEqual(errors, []);
      await ctx.close();
    }
});

test('Preferences: the gear opens the language and the note names; each choice is independent', async () => {
  for (const width of [1280, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    const { page, errors } = await openPage(ctx);
    const btn = page.locator('#prefsbtn'),
      pan = page.locator('#prefs');
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    assert.equal(await pan.isVisible(), false);
    await btn.click();
    assert.equal(await btn.getAttribute('aria-expanded'), 'true');
    assert.equal(await pan.getAttribute('role'), 'dialog');
    const r = await pan.boundingBox();
    assert.ok(r.x >= 0 && r.x + r.width <= width && r.y + r.height <= 800, `${width}: panel on screen`);
    assert.deepEqual(
      await page.$$eval('#lang button', bs => bs.map(b => [b.dataset.v, b.getAttribute('aria-pressed')])),
      [
        ['en', 'true'],
        ['fr', 'false'],
      ],
    );
    assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'en', 'focus on the current language');
    // French: the page follows, the panel stays open, the note names do not change
    await page.click('#lang button[data-v=fr]');
    assert.equal(await pan.isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr');
    assert.equal(await page.innerText('#prefsh'), 'Préférences');
    assert.equal(await btn.getAttribute('aria-label'), 'Préférences');
    assert.equal(await page.getAttribute('#nn button[data-v=abc]', 'aria-pressed'), 'true');
    await page.click('#nn button[data-v=solf]');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'solf');
    assert.equal(await page.innerText('#tonic .pk-val > :first-child'), 'La');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr', 'language kept');
    // Escape closes and puts the focus back on the gear
    await page.keyboard.press('Escape');
    assert.equal(await pan.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'prefsbtn');
    // a click outside closes it
    await btn.click();
    await page.click('h1');
    assert.equal(await pan.isVisible(), false);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
    assert.deepEqual([saved.lang, saved.nn], ['fr', 'solf']);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('the header fields open with the current choice, pick with one click or key, close with Escape', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  // Tonic: a grid of the 12 tonics, the current one focused; arrows move in the grid, Enter picks and closes
  await page.click('#tonic .pk-btn');
  assert.equal(await page.locator('#tonic [role=option]').count(), 12);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), '9');
  await page.keyboard.press('ArrowUp'); // 4 columns
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), '5');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), '4');
  await page.keyboard.press('Enter');
  assert.equal(await page.isVisible('#tonic .pk-pop'), false);
  assert.equal(await page.getAttribute('#tonic', 'data-v'), '4');
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'maj', 'the scale family stays');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#tonic') !== null), true, 'focus back');
  const tr = await page.locator('#tonic .pk-pop').evaluate(e => e.scrollWidth <= e.clientWidth + 1);
  assert.ok(tr, 'the tonic grid has no horizontal scroll');
  // Scale or mode: grouped, a formula and the notes under each name, aliases beside major and minor
  await page.click('#scale .pk-btn');
  assert.deepEqual(await page.$$eval('#scale .pk-gh', g => g.map(x => x.textContent)), [
    'Major and minor',
    'Pentatonic',
  ]);
  assert.match(await page.innerText('#scale [data-v=maj]'), /Major \(Ionian\)\s+1 2 3 4 5 6 7\s+E F♯ G♯ A B C♯ D♯/);
  assert.match(await page.innerText('#scale [data-v=min]'), /Natural minor \(Aeolian\)\s+1 2 ♭3 4 5 ♭6 ♭7/);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'maj');
  // arrows never reach the shortcuts (← → would move the box)
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'min');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#scale .pk-pop'), false);
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'maj', 'Escape changes nothing');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#scale') !== null), true);
  await pickScale(page, 'mpent');
  assert.equal(await page.innerText('#scale .pk-val > :first-child'), 'Minor pentatonic');
  // one field open at a time
  await page.click('#tonic .pk-btn');
  await page.click('#labsel .pk-btn');
  assert.equal(await page.isVisible('#tonic .pk-pop'), false);
  assert.equal(await page.isVisible('#labsel .pk-pop'), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the closed header keeps its height with 20 more scales; the scale list scrolls', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, errors } = await openPage(ctx);
  const h0 = (await page.locator('#hd').boundingBox()).height;
  await page.evaluate(() => {
    const SC = window.__fn.SC;
    for (let i = 0; i < 20; i++) SC['x' + i] = { ...SC.maj, fam: i % 2 ? 'mode' : 'pent' };
  });
  await pickTonic(page, 2); // draws the page again
  assert.equal((await page.locator('#hd').boundingBox()).height, h0);
  await page.click('#scale .pk-btn');
  const r = await page.locator('#scale .pk-pop').boundingBox();
  assert.ok(r.y + r.height <= 900, 'the list stays in the window');
  assert.ok(await page.$eval('#scale .pk-pop', e => e.scrollHeight > e.clientHeight), 'and scrolls');
  assert.deepEqual(await page.$$eval('#scale .pk-gh', g => g.map(x => x.textContent)), [
    'Major and minor',
    'Modes',
    'Pentatonic',
  ]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- The neck's labels: Notes, Intervals, Both; relative to the scale tonic or the chord root ----------
const pickLab = async (page, v) => {
  await page.click('#labsel .pk-btn');
  await page.click(`#labsel [role=option][data-v=${v}]`);
};
const pickRef = async (page, v) => {
  await page.click('#refsel .pk-btn');
  await page.click(`#refsel [role=option][data-v=${v}]`);
};
// each drawn dot: "string-fret" -> its texts joined with " · " (Both: "G♯ · 3")
const dotLabels = page =>
  page.$$eval('#neck g[data-s]', gs =>
    Object.fromEntries(
      gs.map(g => [
        g.dataset.s + '-' + g.dataset.f,
        [...g.querySelectorAll('text')].map(t => t.textContent).join(' · '),
      ]),
    ),
  );
const uniq = o => [...new Set(Object.values(o))].sort();
// the labels of the dots ringed in purple (guide tones)
const guideLabels = page =>
  page.$$eval('#neck g[data-s]', gs =>
    [
      ...new Set(
        gs
          .filter(g => g.querySelector('circle[stroke="#d58cff"]'))
          .map(g => [...g.querySelectorAll('text')].map(t => t.textContent).join(' · ')),
      ),
    ].sort(),
  );

test('Labels: notes, intervals or both on the neck; note names elsewhere; saved and in both languages', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const btn = page.locator('#labsel .pk-btn');
  assert.equal(await btn.getAttribute('aria-haspopup'), 'listbox');
  assert.ok((await btn.boundingBox()).height >= 44, 'at least 44 px tall');
  assert.match(await btn.getAttribute('data-tip'), /\(D\)/);
  assert.equal(await page.innerText('#labsel .pk-btn'), 'Show on fretboard\nNote names');
  assert.equal(await page.isVisible('#refsel'), false, 'no reference with note names only');
  const line = await page.innerText('#tonic .pk-btn');
  assert.deepEqual(uniq(await dotLabels(page)), ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯']);
  await pickLab(page, 'd');
  assert.deepEqual(uniq(await dotLabels(page)), ['1', '2', '3', '4', '5', '6', '7']);
  assert.equal(await page.innerText('#tonic .pk-btn'), line, 'the tonic keeps its note name');
  assert.equal(await page.innerText('#refsel .pk-btn'), 'Measure intervals from\nScale tonic (A)');
  assert.match(await page.innerText('#legend'), /Intervals from: Scale · A/);
  assert.match(await page.innerText('#legend'), /Scale tonic/);
  assert.equal(await page.innerText('#degh'), 'Scale degrees · A major');
  let s = await saved(page);
  assert.deepEqual([s.lab, s.labn, s.ref], ['d', 'd', 'scale']);
  await pickLab(page, 'b');
  assert.deepEqual(uniq(await dotLabels(page)), ['A · 1', 'B · 2', 'C♯ · 3', 'D · 4', 'E · 5', 'F♯ · 6', 'G♯ · 7']);
  // hover detail
  assert.equal(await page.locator('#neck g[data-s="1"][data-f="2"] title').textContent(), 'C♯ · 3 in A major');
  await pickNN(page, 'solf');
  assert.ok(uniq(await dotLabels(page)).includes('Do♯ · 3'), 'solfège names with the interval');
  // the reference choice is kept in Notes mode, hidden (Chord root needs a chord: E, under the neck)
  await page.click('#chords button[data-v="4"]');
  await pickRef(page, 'chord');
  await pickLab(page, 'n');
  assert.equal(await page.isVisible('#refsel'), false);
  s = await saved(page);
  assert.deepEqual([s.lab, s.labn, s.ref], ['n', 'b', 'chord']);
  // keyboard: the menu keeps focus on its button after a pick
  await page.focus('#labsel .pk-btn');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal((await saved(page)).lab, 'd');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#labsel') !== null), true);
  await pickLang(page, 'fr');
  assert.equal(await page.innerText('#labsel .pk-btn'), 'Afficher sur le manche\nIntervalles');
  assert.equal(await page.innerText('#refsel .pk-btn'), 'Intervalles à partir de\nFondamentale de l’accord (Mi)');
  assert.equal(await page.innerText('#degh'), 'Degrés de la gamme · La majeur');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Labels: an old saved Degrees switch loads as Intervals from the scale tonic; bad values are mended', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.evaluate(() => localStorage.setItem('fretnav.v1', JSON.stringify({ lab: 'd' })));
  await page.reload();
  assert.equal(await page.innerText('#labsel .pk-btn'), 'Show on fretboard\nIntervals');
  assert.equal(await page.innerText('#refsel .pk-btn'), 'Measure intervals from\nScale tonic (A)');
  await page.evaluate(() => localStorage.setItem('fretnav.v1', JSON.stringify({ lab: 'x', labn: 7, ref: 'bass' })));
  await page.reload();
  assert.equal(await page.innerText('#labsel .pk-btn'), 'Show on fretboard\nNote names');
  await page.keyboard.press('d');
  const s = await saved(page);
  assert.deepEqual([s.lab, s.labn, s.ref], ['d', 'd', 'scale']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('D: from Notes to the last numeric labels and back', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const lab = () => page.getAttribute('#labsel', 'data-v');
  await page.keyboard.press('d');
  assert.equal(await lab(), 'd');
  await page.keyboard.press('d');
  assert.equal(await lab(), 'n');
  await pickLab(page, 'b');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('d');
  assert.equal(await lab(), 'n');
  await page.keyboard.press('D');
  assert.equal(await lab(), 'b');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Christmas Canon: the same dot reads 3 of E, then 7 of A; F♯m has A as its ♭3', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  assert.match(await page.innerText('#preset .mk-mbtn'), /Christmas Canon/);
  await page.click('#ptones');
  await page.click('#pguide');
  await pickLab(page, 'b');
  const chip = i => page.click(`#bars .card[data-ci="${i}"]`);
  const cases = [
    [0, ['A · 1', 'C♯ · 3', 'E · 5'], ['A · 1', 'C♯ · 3', 'E · 5'], ['C♯ · 3'], 'A'],
    [1, ['B · 2', 'E · 5', 'G♯ · 7'], ['B · 5', 'E · 1', 'G♯ · 3'], ['G♯ · 3'], 'E'],
    [2, ['A · 1', 'C♯ · 3', 'F♯ · 6'], ['A · ♭3', 'C♯ · 5', 'F♯ · 1'], ['A · ♭3'], 'F♯m'],
  ];
  for (const [i, tonic, chord, guide, sym] of cases) {
    await chip(i);
    await pickRef(page, 'scale');
    assert.deepEqual(uniq(await dotLabels(page)), tonic, `chord ${sym} from A`);
    await pickRef(page, 'chord');
    assert.deepEqual(uniq(await dotLabels(page)), chord, `chord ${sym} from its root`);
    assert.deepEqual(await guideLabels(page), guide, `purple third of ${sym}`);
    assert.equal(
      await page.innerText('#refsel .pk-btn'),
      `Measure intervals from\nChord root (${sym.replace('m', '')})`,
    );
    assert.match(await page.innerText('#legend'), new RegExp(`Intervals from: Chord · ${sym}`));
  }
  assert.equal(
    await page.getAttribute('#refsel .pk-btn', 'aria-label'),
    'Measure intervals from: Chord root (F♯), chord F♯m, root F♯',
    'the root is named for screen readers',
  );
  // measured from F♯m, the tonic A has no red fill of its own
  assert.equal(await page.locator('#neck g[data-s] circle[fill="#e5484d"]').count(), 0);
  assert.doesNotMatch(await page.innerText('#legend'), /Scale tonic/);
  assert.match(await page.innerText('#legend'), /Thick ring: chord root \(1\)/);
  await pickRef(page, 'scale');
  assert.ok((await page.locator('#neck g[data-s] circle[fill="#e5484d"]').count()) > 0, 'back to the red tonic');
  // the same E over A major pentatonic: G♯ is outside the scale (grey) but still 7 from A, 3 from E
  await pickScale(page, 'Mpent');
  await chip(1);
  await pickLab(page, 'd');
  const gs = async () =>
    page.$$eval('#neck g[data-s]', gs =>
      [
        ...new Set(
          gs.filter(g => g.querySelector('circle[fill="#8f8880"]')).map(g => g.querySelector('text').textContent),
        ),
      ].sort(),
    );
  assert.deepEqual(await gs(), ['7']);
  assert.deepEqual(uniq(await dotLabels(page)), ['2', '5', '7'], 'all numeric');
  await pickRef(page, 'chord');
  assert.deepEqual(await gs(), ['3']);
  assert.deepEqual(await guideLabels(page), ['3']);
  // every visible scale note uses the same reference
  await page.click('#ptones');
  assert.deepEqual(uniq(await dotLabels(page)), ['1', '2', '3', '4', '5', '6']);
  // the scale degrees table and the chord cards are not renumbered
  assert.equal(await page.innerText('#degh'), 'Scale degrees · A major pentatonic');
  assert.match(await page.innerText('#bars .card[data-ci="1"]'), /V\s+E/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('one fixed C (B string, fret 1) through Am, F, C and G: ♭3 from A, then ♭3, 5, 1, 4', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await pickScale(page, 'min');
  await goView(page, 'prog');
  await fillChart(page, 'Am | F | C | G');
  await pickLab(page, 'b');
  const c = async () => (await dotLabels(page))['1-1'] ?? null;
  const want = ['C · ♭3', 'C · 5', 'C · 1', 'C · 4'];
  for (let i = 0; i < 4; i++) {
    await page.click(`#bars .card[data-ci="${i}"]`);
    await pickRef(page, 'scale');
    assert.equal(await c(), 'C · ♭3');
    await pickRef(page, 'chord');
    assert.equal(await c(), want[i]);
  }
  // with Chord tones only, C is not drawn over G (the filter is unchanged)
  await page.click('#ptones');
  assert.equal(await c(), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Neck map: the chord chosen under the neck is the reference; None falls back to the tonic', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'map');
  await pickLab(page, 'd');
  const ref = () => page.innerText('#refsel .pk-val > :first-child');
  assert.equal(await ref(), 'Scale tonic (A)');
  // no chord: Chord root is shown, explained, and cannot be chosen
  await page.click('#refsel .pk-btn');
  assert.equal(await page.getAttribute('#refsel [data-v=chord]', 'aria-disabled'), 'true');
  assert.match(await page.textContent('#refsel [data-v=chord]'), /Chord root\s*Select a chord to use its root\./);
  await page.$eval('#refsel [data-v=chord]', e => e.click());
  assert.equal((await saved(page)).ref, 'scale', 'nothing chosen');
  await page.keyboard.press('Escape');
  assert.match(await page.getAttribute('#refsel .pk-btn', 'data-tip'), /choose one under Chords in the key/);
  assert.equal(await page.textContent('#neck g[data-s="5"][data-f="4"] text'), '7', 'G♯ from A');
  await page.click('#chords button[data-v="4"]'); // E
  // the menu explains both choices with the same note: G♯ is 7 from A and 3 from E
  await page.click('#refsel .pk-btn');
  assert.match(
    await page.innerText('#refsel [data-v=scale]'),
    /G♯\s*7\s*Scale tonic \(A\)\s*A stays 1 as chords change\./,
  );
  assert.match(
    await page.innerText('#refsel [data-v=chord]'),
    /G♯\s*3\s*Chord root \(E\)\s*1 follows the current chord, now E\./,
  );
  assert.equal(await page.innerText('#refsel .pk-foot'), 'G♯ is 7 in A major and 3 of E.');
  await page.click('#refsel [data-v=chord]');
  assert.equal(await ref(), 'Chord root (E)');
  assert.equal(await page.textContent('#neck g[data-s="5"][data-f="4"] text'), '3', 'G♯ from E');
  assert.equal(await page.textContent('#neck g[data-s="5"][data-f="5"] text'), '4', 'A from E');
  await page.click('#chords button[data-v="-1"]'); // None
  assert.equal(await ref(), 'Scale tonic (A)');
  assert.equal((await saved(page)).ref, 'chord', 'the preference waits for a chord');
  assert.equal(await page.textContent('#neck g[data-s="5"][data-f="5"] text'), '1');
  await page.click('#chords button[data-v="5"]'); // F♯m
  assert.equal(await ref(), 'Chord root (F♯)');
  assert.equal(await page.textContent('#neck g[data-s="5"][data-f="5"] text'), '♭3');
  // A over F♯m: 1 from the tonic, ♭3 from the chord's root
  await page.click('#refsel .pk-btn');
  assert.equal(await page.innerText('#refsel .pk-foot'), 'A is 1 in A major and ♭3 of F♯m.');
  await page.keyboard.press('Escape');
  // a deliberate Scale tonic cancels the preference
  await pickRef(page, 'scale');
  assert.equal(await ref(), 'Scale tonic (A)');
  assert.equal((await saved(page)).ref, 'scale');
  // One string with no chord chosen: the tonic, never an old chord
  await pickRef(page, 'chord');
  await page.click('#chords button[data-v="-1"]');
  await goView(page, 'one');
  assert.equal(await ref(), 'Scale tonic (A)');
  assert.equal((await saved(page)).ref, 'chord');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Chord root while a progression plays: the reference and the solid rings change together, without a stop', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await fillChart(page, 'A | E');
  await page.fill('#pbpm', '220');
  await page.dispatchEvent('#pbpm', 'input');
  await pickLab(page, 'b');
  await pickRef(page, 'chord');
  await page.click('#play');
  // during the count-in the neck keeps the chord it shows (the selected one, A), and so does the reference
  assert.equal(await page.innerText('#refsel .pk-btn'), 'Measure intervals from\nChord root (A)');
  const w0 = (await page.locator('#refsel').boundingBox()).width;
  // on every frame for 3 s: the dots in the thick white ring are the root of the chord named as the reference
  const r = await page.evaluate(
    () =>
      new Promise(res => {
        const seen = new Set(),
          bad = [],
          t0 = performance.now();
        const f = () => {
          const ref = document.querySelector('#refsel .pk-val > :first-child').textContent,
            m = /Chord root \((\S+)\)/.exec(ref);
          const roots = [
            ...new Set(
              [...document.querySelectorAll('#neck g[data-s]')]
                .filter(g => g.querySelector('circle[stroke-width="4.5"]'))
                .map(g => g.querySelector('text').textContent),
            ),
          ];
          if (m) {
            seen.add(m[1]);
            const iv = [...document.querySelectorAll('#neck g[data-s]')]
              .filter(g => g.querySelector('text')?.textContent === m[1])
              .map(g => g.querySelector('text.iv').textContent);
            if (roots.join() !== m[1] || iv.some(x => x !== '1')) bad.push(ref + ' / ' + roots.join());
          }
          if (performance.now() - t0 < 3000) requestAnimationFrame(f);
          else res({ seen: [...seen].sort(), bad });
        };
        f();
      }),
  );
  assert.deepEqual(r.seen, ['A', 'E'], 'both chords were the reference in turn');
  assert.equal((await page.locator('#refsel').boundingBox()).width, w0, 'the field keeps its width');
  assert.deepEqual(r.bad, []);
  // changing the labels while playing does not stop or restart it
  const before = await page.evaluate(() => __osc.filter(x => x.type === 'square').length);
  await pickLab(page, 'n');
  await pickLab(page, 'd');
  await pickRef(page, 'scale');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.waitForFunction(n => __osc.filter(x => x.type === 'square').length > n + 4, before, { timeout: 5000 });
  const clicks = await page.evaluate(() => __osc.filter(x => x.type === 'square').map(x => x.t));
  for (let i = 1; i < clicks.length; i++)
    assert.ok(Math.abs(clicks[i] - clicks[i - 1] - 60 / 220) < 0.001, 'clicks stay one beat apart');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('there is one Scale or mode choice for each scale in SC, in the same order', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const keys = await page.evaluate(() => Object.keys(window.__fn.SC));
  await page.click('#scale .pk-btn');
  const buttons = await page.$$eval('#scale [role=option]', bs => bs.map(b => b.dataset.v));
  assert.deepEqual(buttons, keys);
  assert.deepEqual(await page.$$eval('#scale [role=option] .pk-l', bs => bs.map(b => b.textContent)), [
    'Major (Ionian)',
    'Natural minor (Aeolian)',
    'Harmonic minor',
    'Major pentatonic',
    'Minor pentatonic',
  ]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Neck map with the box on outlines the current CAGED shape, and the arrows walk along the neck', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'map');
  await page.click('#boxsw');
  await pickScale(page, 'Mpent');
  await pickTonic(page, 0);
  // a new tonic keeps the shape nearest the same frets: from A major's A shape at frets 0-2 (the open strings)
  // to C's C shape at frets 0-3, the lowest one
  assert.equal(await page.innerText('#cgname'), 'C shape (pattern 3)');
  assert.equal(await page.isDisabled('#cgprev'), true);
  const seen = [];
  for (;;) {
    seen.push(await page.innerText('#cgname'));
    // every note of the shape is drawn bright and lies inside the outline; the other notes are dimmed
    const r = await page.evaluate(() => {
      const poly = document.getElementById('boxshape'),
        svg = document.getElementById('neck'),
        p = svg.createSVGPoint();
      const notes = [...document.querySelectorAll('#neck g[data-s]')].map(g => {
        const c = g.querySelector('circle');
        p.x = +c.getAttribute('cx');
        p.y = +c.getAttribute('cy');
        return {
          s: +g.dataset.s,
          f: +g.dataset.f,
          bright: g.getAttribute('opacity') === '1',
          inside: poly.isPointInFill(p),
        };
      });
      const st = JSON.parse(localStorage.getItem('fretnav.v1') || '{}'),
        s = Object.assign({ t: 9, sc: 'maj', cg: 0, view: 'map' }, st),
        w = window.__fn.boxWin(s),
        shape = window.__fn.boxNotes(s, window.__fn.model(s), w).map(n => n[0] + '-' + n[1]);
      return { notes, shape, edges: poly.getAttribute('points') };
    });
    const bright = r.notes.filter(n => n.bright);
    assert.deepEqual(bright.map(n => n.s + '-' + n.f).sort(), r.shape.slice().sort());
    assert.equal(r.shape.length, 12);
    assert.ok(
      bright.every(n => n.inside),
      'shape notes inside the outline',
    );
    const pts = r.edges.split(' ').map(x => x.split(',').map(Number));
    pts.forEach((q, i) => {
      const n = pts[(i + 1) % pts.length];
      assert.ok(q[0] === n[0] || q[1] === n[1], 'only horizontal and vertical edges');
    });
    if (await page.isDisabled('#cgnext')) break;
    await page.click('#cgnext');
  }
  assert.deepEqual(seen, [
    'C shape (pattern 3)',
    'A shape (pattern 4)',
    'G shape (pattern 5)',
    'E shape (pattern 1)',
    'D shape (pattern 2)',
    'C shape (pattern 3)',
    'A shape (pattern 4)',
    'G shape (pattern 5)',
    'E shape (pattern 1)',
  ]);
  await pickLang(page, 'fr');
  assert.equal(await page.innerText('#cgname'), 'Position de mi (motif 1)');
  assert.equal(await page.innerText('#cgfrets'), 'Cases 19 à 22');
  // minor scales name the shapes after the minor tonic (C minor, then A minor: the shape nearest frets 17-20)
  await pickScale(page, 'mpent');
  await pickTonic(page, 9);
  assert.equal(await page.innerText('#cgname'), 'Position de mi (motif 1)');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// The current box shape of the saved state, as the page computes it, and the notes of that shape.
const SHAPE = () => {
  const st = Object.assign({ t: 9, sc: 'maj', cg: 0 }, JSON.parse(localStorage.getItem('fretnav.v1') || '{}')),
    w = window.__fn.boxWin(st);
  return {
    name: w.shape + w.lo + '-' + w.hi,
    notes: window.__fn.boxNotes(st, window.__fn.model(st), w).map(n => n[0] + '-' + n[1]),
  };
};
const brightNotes = page =>
  page.$$eval('#neck g[data-s]', gs =>
    gs
      .filter(g => g.getAttribute('opacity') === '1')
      .map(g => g.dataset.s + '-' + g.dataset.f)
      .sort(),
  );

test('the Box switch shows and hides the outline in Neck map and Diagonal run, each with its own setting', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const sw = page.locator('#boxsw'),
    outline = () => page.locator('#boxshape').count(),
    shown = id => page.isVisible(id);
  for (const v of ['map', 'run']) {
    await goView(page, v);
    assert.equal(await sw.getAttribute('aria-pressed'), 'false', `${v}: off by default`);
    assert.ok((await sw.boundingBox()).height >= 44, 'switch is at least 44 px tall');
    assert.ok((await sw.getAttribute('data-tip')).length > 40, 'switch has a tooltip');
    assert.equal(await outline(), 0);
    assert.equal(await shown('#cgprev'), false, `${v}: no shape navigation with the box off`);
  }
  // Neck map: playback controls only with the box on
  await goView(page, 'map');
  for (const id of ['#play', '#loop', '#bpm', '#dir']) assert.equal(await shown(id), false, `${id} hidden`);
  await sw.click();
  assert.equal(await sw.getAttribute('aria-pressed'), 'true');
  assert.equal(await outline(), 1);
  for (const id of ['#play', '#loop', '#bpm', '#dir', '#cgprev', '#cgname', '#cgnext'])
    assert.equal(await shown(id), true, `${id} shown`);
  // the other view keeps its own setting
  await goView(page, 'run');
  assert.equal(await sw.getAttribute('aria-pressed'), 'false');
  assert.equal(await outline(), 0);
  // keyboard: Space turns it on in Diagonal run
  await page.focus('#boxsw');
  await page.keyboard.press('Space');
  assert.equal(await sw.getAttribute('aria-pressed'), 'true');
  assert.equal(await outline(), 1);
  assert.equal(await shown('#cgname'), true);
  await pickLang(page, 'fr');
  assert.equal(await page.innerText('#boxsw'), 'Position');
  await pickLang(page, 'en');
  await sw.click();
  assert.equal(await outline(), 0);
  await goView(page, 'map');
  assert.equal(await sw.getAttribute('aria-pressed'), 'true', 'Neck map box still on');
  await sw.click();
  assert.equal(await outline(), 0);
  assert.equal(await shown('#play'), false);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
  assert.deepEqual([saved.mbox, saved.rbox], [false, false]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Neck map with the box on dims the notes outside the shape, and Play plays only the shape', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'map');
  await page.click('#boxsw');
  await page.click('#cgnext');
  await page.click('#cgnext');
  const sh = await page.evaluate(SHAPE);
  assert.deepEqual(await brightNotes(page), sh.notes.slice().sort());
  assert.ok((await page.locator('#neck g[data-s][opacity="0.22"]').count()) > 40, 'the other notes are dimmed');
  await page.fill('#bpm', '200');
  await page.dispatchEvent('#bpm', 'input');
  await page.click('#dir button[data-v=up]');
  await page.click('#play');
  await page.waitForFunction(k => window.__notes.length >= k, sh.notes.length);
  await page.click('#play');
  const played = await page.evaluate(() => window.__notes);
  const expect = await page.evaluate(() => {
    const st = Object.assign(
      { t: 9, sc: 'maj', cg: 0, dir: 'up', view: 'map', mbox: true },
      JSON.parse(localStorage.getItem('fretnav.v1')),
    );
    return window.__fn.seqFor(st, window.__fn.model(st)).map(n => [64, 59, 55, 50, 45, 40][n[0]] + n[1]);
  });
  assert.ok(expect.length >= 10);
  assert.deepEqual(played.slice(0, expect.length), expect, 'the notes of the shape, low to high');
  const inShape = new Set(
    (await page.evaluate(SHAPE)).notes.map(k => {
      const [s, f] = k.split('-').map(Number);
      return [64, 59, 55, 50, 45, 40][s] + f;
    }),
  );
  assert.ok(
    played.every(n => inShape.has(n)),
    'nothing outside the shape',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Diagonal run with the box on: the arrows only reach shapes that overlap the run, and the shape follows the run', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  const before = await brightNotes(page);
  await page.click('#boxsw');
  assert.equal(await page.locator('#boxshape').count(), 1);
  assert.equal(await page.locator('#neck .boxall').count(), 0, 'one box only when it is on');
  assert.deepEqual(await brightNotes(page), before, 'the run keeps its own highlighting');
  // the fret range of the run on screen, and the shapes the arrows reach
  const range = () =>
    page.evaluate(() => {
      const st = Object.assign(
        { t: 9, sc: 'maj', view: 'run', rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', start: 0 },
        JSON.parse(localStorage.getItem('fretnav.v1')),
      );
      const f = window.__fn.runPath(st, window.__fn.model(st)).map(n => n[1]);
      return [Math.min(...f), Math.max(...f)];
    });
  const walk = async () => {
    while (!(await page.isDisabled('#cgprev'))) await page.click('#cgprev');
    const seen = [];
    for (;;) {
      seen.push((await page.evaluate(SHAPE)).name);
      if (await page.isDisabled('#cgnext')) break;
      await page.click('#cgnext');
    }
    return seen;
  };
  const overlap = ([lo, hi], names) =>
    names.every(n => {
      const [a, b] = n
        .replace(/^[A-G]/, '')
        .split('-')
        .map(Number);
      return a <= hi && b >= lo;
    });
  // A major, octave diagonal up from the first start: frets 5 to 17
  assert.deepEqual(await range(), [5, 17]);
  assert.deepEqual(await walk(), ['G2-5', 'E4-7', 'D6-10', 'C9-12', 'A11-14', 'G14-17', 'E16-19']);
  // a run higher on the neck: the current shape (E 16-19) is still allowed and stays; the low ones are gone
  await chooseStart(page, 2);
  const r2 = await range();
  assert.ok(r2[0] > 5, `the run moved up the neck: ${r2}`);
  const seen2 = await walk();
  assert.ok(overlap(r2, seen2), `only shapes overlapping ${r2}: ${seen2}`);
  assert.ok(!seen2.includes('G2-5'));
  // go to the lowest allowed shape, then make a run that no longer reaches it: the shape moves
  while (!(await page.isDisabled('#cgprev'))) await page.click('#cgprev');
  const low = (await page.evaluate(SHAPE)).name;
  await chooseStart(page, 0);
  await page.click('#rdir button[data-v=down]');
  const r3 = await range(),
    now = (await page.evaluate(SHAPE)).name;
  assert.ok(overlap(r3, [now]), `the shape ${now} overlaps the new run ${r3} (was ${low})`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('turning the box on in Diagonal run picks the shape nearest the nut going up, nearest the bridge going down', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  // A major, octave diagonal up from the first start: frets 5 to 17
  await page.click('#boxsw');
  assert.equal((await page.evaluate(SHAPE)).name, 'G2-5');
  assert.equal(await page.isDisabled('#cgprev'), true);
  await page.click('#boxsw');
  await page.click('#rdir button[data-v=down]');
  await page.click('#boxsw');
  assert.equal(await page.isDisabled('#cgnext'), true, 'the highest shape the down run reaches');
  const top = await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('fretnav.v1')),
      s = Object.assign({ t: 9, sc: 'maj', view: 'run', rstyle: 'oct', b3: 'root', nps: 'auto' }, st),
      ok = window.__fn.boxAllowed(s, window.__fn.model(s));
    return ok[ok.length - 1];
  });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).cg), top);
  // Neck map reaches the shape at the nut, with the open strings: A major's A shape, frets 0 to 2
  await goView(page, 'map');
  await page.click('#boxsw');
  while (!(await page.isDisabled('#cgprev'))) await page.click('#cgprev');
  assert.equal(await page.innerText('#cgname'), 'A shape (pattern 4)');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 0 to 2');
  const bright = await brightNotes(page);
  for (const k of ['0-0', '1-0', '3-0', '4-0', '5-0']) assert.ok(bright.includes(k), `open string ${k} in the shape`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a saved state from the old Box view opens Neck map with the box on, on the same shape', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('fretnav.v1', JSON.stringify({ t: 0, sc: 'Mpent', view: 'pos', cg: 3 }));
    }
  });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.getAttribute('#view [data-v=map]', 'aria-selected'), 'true');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'true');
  assert.equal(await page.locator('#boxshape').count(), 1);
  assert.equal(await page.innerText('#cgname'), 'E shape (pattern 1)');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 7 to 10');
  assert.equal(await page.isVisible('#play'), true);
  await goView(page, 'run');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'false', 'Diagonal run keeps the box off');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('an older saved state with a run chain still loads, and the chain is dropped', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      const it = { t: 9, sc: 'maj', rdir: 'up', rstyle: 'oct', b3: 'root', nps: 'auto', ss: 5, sf: 5 };
      localStorage.setItem(
        'fretnav.v1',
        JSON.stringify({ t: 2, view: 'run', rdir: 'down', chain: [it, it], setup: { run: false } }),
      );
    }
  });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.getAttribute('#tonic', 'data-v'), '2');
  assert.equal(await page.getAttribute('#rdir button[data-v=down]', 'aria-pressed'), 'true');
  assert.equal(await page.locator('#chain, #cadd, #cplay, #setup, #setupbtn').count(), 0);
  await goView(page, 'map');
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
  assert.equal('chain' in s, false, 'saved chain removed');
  assert.equal('setup' in s, false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('tonic buttons show one name that follows the scale', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const tonics = async () => {
    await page.click('#tonic .pk-btn');
    const t = await page.$$eval('#tonic [role=option]', bs => bs.map(b => b.textContent).join(' '));
    await page.keyboard.press('Escape');
    return t;
  };
  await pickScale(page, 'maj');
  assert.equal(await tonics(), 'C D♭ D E♭ E F F♯ G A♭ A B♭ B');
  await pickScale(page, 'min');
  assert.equal(await tonics(), 'C C♯ D E♭ E F F♯ G G♯ A B♭ B');
  await pickScale(page, 'hmin');
  assert.equal(await tonics(), 'C C♯ D E♭ E F F♯ G G♯ A B♭ B', 'harmonic minor keeps the natural minor names');
  await pickTonic(page, 8);
  await page.click('#scale .pk-btn');
  assert.match(await page.innerText('#scale [data-v=hmin]'), /G♯ A♯ B C♯ D♯ E F𝄪/);
  await page.keyboard.press('Escape');
  assert.equal(
    await page.innerText('#tonic .pk-val > :first-child'),
    await page.evaluate(() => document.querySelector('#degh').textContent.split(' · ')[1].split(' ')[0]),
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a 7-note scale shows all 7 notes in every view, even with an old saved state that hid the added notes', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('fretnav.v1', JSON.stringify({ t: 9, sc: 'maj', view: 'map', add: false }));
    }
  });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.locator('#add, #addwrap').count(), 0, 'the Added notes switch is gone');
  // Pitch classes of the scale notes drawn on the neck (not the grey chord notes outside the scale);
  // bright = only those not dimmed.
  const pcs = bright =>
    page.$$eval(
      '#neck g[data-s]',
      (gs, bright) => {
        const OPEN = [64, 59, 55, 50, 45, 40];
        return [
          ...new Set(
            gs
              .filter(g => g.querySelector('circle[r="13"]').getAttribute('fill') !== '#8f8880')
              .filter(g => !bright || g.getAttribute('opacity') === '1')
              .map(g => (OPEN[+g.dataset.s] + +g.dataset.f) % 12),
          ),
        ].sort((a, b) => a - b);
      },
      bright,
    );
  const A_MAJOR = [1, 2, 4, 6, 8, 9, 11];
  for (const sc of ['maj', 'min', 'hmin']) {
    await pickScale(page, sc);
    for (const v of ['map', 'one', 'run', 'prog', 'map', 'one']) {
      await goView(page, v);
      const all = await pcs(false);
      assert.equal(all.length, 7, `${sc}/${v}: 7 notes on the neck, got ${all}`);
      if (sc === 'maj') assert.deepEqual(all, A_MAJOR);
      if (v === 'map' || v === 'one') assert.equal((await pcs(true)).length, 7, `${sc}/${v}: 7 bright notes`);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a chord from the parent key shows its tones outside the scale (B° over A minor pentatonic)', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('fretnav.v1', JSON.stringify({ t: 9, sc: 'mpent', view: 'map', lang: 'en' }));
    }
  });
  const { page, errors } = await openPage(ctx);
  // ringed notes: [pitch class, grey dot, dashed ring]
  const ringed = () =>
    page.$$eval('#neck g[data-s]', gs => {
      const OPEN = [64, 59, 55, 50, 45, 40];
      return gs
        .map(g => {
          const r = [...g.querySelectorAll('circle')].find(c => c.getAttribute('r') === '17.5');
          if (!r) return null;
          return [
            (OPEN[+g.dataset.s] + +g.dataset.f) % 12,
            g.querySelector('circle[r="13"]').getAttribute('fill') === '#8f8880',
            r.hasAttribute('stroke-dasharray'),
          ].join();
        })
        .filter(Boolean)
        .sort();
    });
  const kinds = async () => [...new Set(await ringed())].sort();
  await page.click('#chords button:has-text("B°")');
  // B (11) and F (5) are outside A minor pentatonic: grey dots with a dashed ring; D (2) a scale note, solid ring
  assert.deepEqual(await kinds(), ['11,true,true', '2,false,false', '5,true,true']);
  assert.equal(await page.textContent('#chordnotes'), 'B°: in the scale: D · outside: B, F');
  assert.match(await page.textContent('#legend'), /Chord note outside the scale/);
  // the open B string and F on the high e at fret 1 are shown
  assert.equal(await page.locator('#neck g[data-s="1"][data-f="0"]').count(), 1);
  assert.equal(await page.locator('#neck g[data-s="0"][data-f="1"]').count(), 1);
  // Am: every tone in the scale, nothing changes
  await page.click('#chords button:has-text("Am")');
  assert.deepEqual(await kinds(), ['0,false,false', '4,false,false', '9,false,false']);
  assert.equal(await page.textContent('#chordnotes'), 'Am: A  C  E');
  assert.doesNotMatch(await page.textContent('#legend'), /outside the scale/);
  // French
  await page.click('#chords button:has-text("B°")');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fretnav.v1'));
    localStorage.setItem('fretnav.v1', JSON.stringify({ ...s, lang: 'fr' }));
  });
  await page.reload();
  assert.equal(await page.textContent('#chordnotes'), 'B° : dans la gamme : D · hors de la gamme : B, F');
  assert.match(await page.textContent('#legend'), /Note de l’accord hors de la gamme/);
  // None: no ring, no grey dot
  await page.click('#chords button[data-v="-1"]');
  assert.deepEqual(await ringed(), []);
  assert.equal(await page.locator('#neck circle[fill="#8f8880"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('tooltips show on hover', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  await page.hover('#view [data-v=run]');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('tipbox')).display), 'block');
  assert.ok((await page.innerText('#tipbox')).length > 40);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('run notes are evenly spaced on the audio clock, even when the page is busy, and the neck follows them', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  await page.fill('#bpm', '200');
  await page.dispatchEvent('#bpm', 'input');
  const expected = await page.evaluate(DEFAULT_RUN);
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length >= 4);
  await page.evaluate(() => {
    const t = performance.now();
    while (performance.now() - t < 90);
  }); // the page is busy for 90 ms
  assert.equal(await page.locator(`#neck ${playRing}`).count(), 1, 'ring on the note now playing');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 15000,
  });
  assert.equal(await page.locator(`#neck ${playRing}`).count(), 0, 'ring gone after the run ends');
  const { notes, times } = await page.evaluate(() => ({ notes: window.__notes, times: window.__times }));
  assert.deepEqual(notes, expected, 'plays the whole run once, then stops');
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  for (const g of gaps)
    assert.ok(Math.abs(g - 0.15) < 0.001, `eighth notes at 200 bpm are 150 ms apart, got ${(g * 1000).toFixed(1)} ms`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Stop ends a run at once, silencing notes already scheduled', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length >= 3);
  const r = await page.evaluate(STOP_WHILE_SCHEDULED, ['sawtooth', 'play']);
  assert.ok(r.late > 0, 'a note was scheduled but not yet heard when Stop was pressed');
  assert.equal(r.silenced, r.late, 'every note not yet heard is silenced');
  const n = await page.evaluate(() => window.__notes.length);
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => window.__notes.length), n, 'no notes after Stop');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal(await page.locator(`#neck ${playRing}`).count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression clicks are evenly spaced, and Stop silences sounds already scheduled', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await fillChart(page, 'A | E');
  await page.fill('#pbpm', '200');
  await page.dispatchEvent('#pbpm', 'input');
  await page.click('#play');
  await page.waitForFunction(() => window.__osc.filter(x => x.type === 'square').length >= 8); // count-in and the first bar
  const r = await page.evaluate(STOP_WHILE_SCHEDULED, ['square', 'play']);
  assert.ok(r.late > 0, 'a click was scheduled but not yet heard when Stop was pressed');
  assert.equal(r.silenced, r.late, 'every sound not yet heard is silenced');
  const clicks = await page.evaluate(() => window.__osc.filter(x => x.type === 'square').map(x => x.t));
  for (let i = 1; i < clicks.length; i++)
    assert.ok(
      Math.abs(clicks[i] - clicks[i - 1] - 0.3) < 0.001,
      `beats at 200 bpm are 300 ms apart, got ${((clicks[i] - clicks[i - 1]) * 1000).toFixed(1)} ms`,
    );
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('in a hidden tab, playback is planned seconds ahead, so slow timers do not slow it down', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await fillChart(page, 'A | E');
  await page.fill('#pbpm', '120');
  await page.dispatchEvent('#pbpm', 'input');
  await page.click('#play');
  const ahead = () => Math.max(...window.__osc.map(x => x.t)) - window.__ac.currentTime;
  assert.ok((await page.evaluate(ahead)) < 0.7, 'a visible tab plans only a short time ahead');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.ok((await page.evaluate(ahead)) > 2.4, 'hiding the tab plans the next seconds at once');
  const clicks = await page.evaluate(() => window.__osc.filter(x => x.type === 'square').map(x => x.t));
  for (let i = 1; i < clicks.length; i++)
    assert.ok(Math.abs(clicks[i] - clicks[i - 1] - 0.5) < 0.001, 'beats at 120 bpm stay 500 ms apart');
  await page.click('#play');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('playback started just before the tab is hidden keeps its tempo when timers run once a second', async () => {
  const ctx = await browser.newContext();
  // Like Safari in a hidden tab: repeating timers run at most once a second.
  await ctx.addInitScript(() => {
    const si = window.setInterval;
    window.setInterval = (f, d, ...a) => si(f, window.__slow ? Math.max(d, 1000) : d, ...a);
  });
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await fillChart(page, 'A | E | D | E');
  await page.fill('#pbpm', '120');
  await page.dispatchEvent('#pbpm', 'input');
  await page.evaluate(() => {
    window.__slow = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  });
  await page.click('#play');
  const t0 = await page.evaluate(() => window.__ac.currentTime);
  await page.waitForFunction(t => window.__ac.currentTime > t + 6, t0, { timeout: 15000 });
  const r = await page.evaluate(() => ({
    now: window.__ac.currentTime,
    clicks: window.__osc.filter(x => x.type === 'square').map(x => x.t),
  }));
  assert.ok(r.clicks.length >= 12, `6 s at 120 bpm is at least 12 beats, got ${r.clicks.length}`);
  for (let i = 1; i < r.clicks.length; i++)
    assert.ok(Math.abs(r.clicks[i] - r.clicks[i - 1] - 0.5) < 0.001, 'beats stay 500 ms apart, with no gap');
  assert.ok(r.clicks.at(-1) > r.now + 1.5, 'the plan still reaches well ahead of now');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('back on the page with nothing playing, the next sound uses a new audio context', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length > 0);
  const back = () => document.dispatchEvent(new Event('visibilitychange'));
  await page.evaluate(() => (window.__first = window.__ac));
  await page.evaluate(back);
  assert.ok(await page.evaluate(() => window.__ac === window.__first), 'while playing, the context is kept');
  await page.click('#play');
  await page.evaluate(back);
  await page.waitForFunction(() => window.__first.state === 'closed');
  const n = await page.evaluate(() => window.__notes.length);
  await page.click('#play');
  await page.waitForFunction(k => window.__notes.length > k, n);
  assert.ok(await page.evaluate(() => window.__ac !== window.__first), 'a new context plays the next run');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('with nothing playing the audio closes, so the computer can sleep; the next sound works', async () => {
  const ctx = await browser.newContext();
  // The 10 s of silence before the audio closes count as 1 s here.
  await ctx.addInitScript(() => {
    const so = window.setTimeout;
    window.setTimeout = (f, d, ...a) => so(f, d >= 10000 ? d - 9000 : d, ...a);
  });
  const { page, errors } = await openPage(ctx);
  const closed = () => page.waitForFunction(() => window.__ac.state === 'closed', null, { timeout: 10000 });
  // records the audio time at which the current context closes
  const spyClose = () =>
    page.evaluate(() => {
      const c = window.__ac,
        close = c.close.bind(c);
      c.close = () => ((window.__closedAt = c.currentTime), close());
    });

  // while a loop plays, the audio stays open, however long
  if ((await page.getAttribute('#loop', 'aria-pressed')) !== 'true') await page.click('#loop');
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length > 0);
  await page.evaluate(() => (window.__first = window.__ac));
  await page.waitForFunction(() => window.__first.currentTime > 3);
  assert.ok(await page.evaluate(() => window.__ac === window.__first && window.__ac.state === 'running'));
  await page.click('#play');
  await closed();

  // a single note rings to its end (1 s) before the silence is counted
  await page.evaluate(() => (window.__osc.length = 0));
  await page.click('#neck g[data-s]');
  await page.waitForFunction(() => window.__osc.length === 1 && window.__ac.state === 'running');
  assert.ok(await page.evaluate(() => window.__ac !== window.__first), 'the note plays in a new context');
  await spyClose();
  await closed();
  const rang = await page.evaluate(() => window.__closedAt - window.__osc[0].t);
  assert.ok(rang > 1.5, `the note is not cut off: closed ${rang.toFixed(2)} s after it started`);

  // Play again, pressed long after: starts, and the pending close does not end it
  await page.click('#neck g[data-s]');
  await page.click('#play');
  await page.waitForFunction(() => window.__ac.currentTime > 3);
  assert.equal(await page.evaluate(() => window.__ac.state), 'running');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.click('#play');
  await closed();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('with a slow audio output, the page shows what is heard, not what is sent', async () => {
  const ctx = await browser.newContext();
  // Like Bluetooth headphones: sound reaches the ears 0.8 s after it is played.
  await ctx.addInitScript(() =>
    Object.defineProperty(AudioContext.prototype, 'outputLatency', { configurable: true, get: () => 0.8 }),
  );
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const idle = await page.innerText('#pstat');
  await page.click('#play');
  await page.waitForFunction(() => window.__osc.length > 0 && window.__ac.currentTime > window.__osc[0].t + 0.3);
  assert.equal(await page.innerText('#pstat'), idle, 'the first count-in click is not heard yet');
  await page.waitForFunction(() => /1/.test(document.getElementById('pstat').textContent), null, { timeout: 3000 });
  const lag = await page.evaluate(() => window.__ac.currentTime - window.__osc[0].t);
  assert.ok(lag > 0.75, `the count-in shows when the first click is heard, ${lag.toFixed(2)} s after it was played`);
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('when the browser keeps audio blocked, playback stops and says why', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(AUDIO_BLOCKED);
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await page.click('#play');
  await page.waitForFunction(() => !document.getElementById('sndmsg').hidden, null, { timeout: 3000 });
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'progression stopped');
  await goView(page, 'run');
  await page.click('#play');
  await page.waitForTimeout(800);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'run stopped');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('when the browser never answers the request to start audio, playback stops and says why', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(AUDIO_HANGS);
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await page.click('#play');
  await page.waitForFunction(() => !document.getElementById('sndmsg').hidden, null, { timeout: 4000 });
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'progression stopped');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression view counts in and follows the chords', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  assert.equal(await page.locator('#bars .card').count(), 8);
  await fillChart(page, 'A | Hm');
  assert.match(await page.innerText('#perr'), /Hm/);
  await fillChart(page, 'A | E | F#m | C#m | D | A | D | E');
  await page.fill('#pbpm', '220');
  await page.dispatchEvent('#pbpm', 'input');
  await page.click('#play');
  await page.waitForFunction(() => /Bar|Mesure/.test(document.getElementById('pstat').textContent), null, {
    timeout: 5000,
  });
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression chips: add, change, chromatic, beats, move, remove', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const rns = () => page.$$eval('#bars .card .cn', b => b.map(x => x.textContent).join(' '));
  assert.equal(await rns(), 'I V vi iii IV I IV V', 'the Christmas Canon as numerals');
  await page.click('#bars .card[data-ci="2"]');
  await page.click('#bars .ced[data-ci="2"]');
  assert.equal(await page.isVisible('#chipedit'), true);
  await page.click('#cedeg button[data-v="1"]');
  await page.click('#cekind button[data-v="7th"]');
  assert.equal(await page.textContent('#bars .card[data-ci="2"] .cs'), 'Bm74 beats');
  await page.click('#cekind button[data-v=chr]');
  await page.click('#ceacc button[data-v="-1"]');
  await page.click('#ceq button');
  await page.click('#ceq [role=option][data-v="7"]');
  assert.match(await page.textContent('#bars .card[data-ci="2"] .cn'), /^♭II7$/);
  await page.click('#cebeats button[data-v="2"]');
  assert.equal(await page.inputValue('#chart'), 'A | E | Bb7 C#m | . . D . | . . A . | . . D . | . . E . | . .');
  await page.click('#celeft');
  assert.equal(await rns(), 'I ♭II7 V iii IV I IV V');
  await page.click('#cedel');
  assert.equal(await rns(), 'I V iii IV I IV V');
  assert.equal(await page.isVisible('#chipedit'), false);
  await page.click('#bars .cx[data-ci="0"]');
  assert.equal(await rns(), 'V iii IV I IV V');
  await page.click('#chipadd');
  assert.equal(await rns(), 'V iii IV I IV V V', '+ copies the last chord');
  // drag the first chip onto the fourth place
  const a = await page.locator('#bars .card[data-ci="0"]').boundingBox(),
    b = await page.locator('#bars .card[data-ci="3"]').boundingBox();
  await page.mouse.move(a.x + 20, a.y + 40);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 40, { steps: 4 });
  await page.mouse.move(b.x + 10, b.y + 40, { steps: 6 });
  await page.mouse.up();
  assert.equal(await rns(), 'iii IV V I IV V V');
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
  assert.equal(s.chips.length, 7);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a tap on a chord chip selects it; editing is a separate step', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const pressed = () => page.$$eval('#bars .card', b => b.map(x => x.getAttribute('aria-pressed')).join(' '));
  assert.equal(await pressed(), 'true false false false false false false false');
  // only the selected chip has a pencil
  assert.equal(await page.isVisible('#bars .ced[data-ci="0"]'), true);
  assert.equal(await page.isVisible('#bars .ced[data-ci="2"]'), false);
  // a tap selects and shows the chord on the neck, without the editor
  const neck = () => page.innerHTML('#neck');
  const before = await neck();
  await page.click('#bars .card[data-ci="2"]');
  assert.notEqual(await neck(), before, 'the neck shows the selected chord');
  assert.equal(await pressed(), 'false false true false false false false false');
  assert.equal(await page.isVisible('#chipedit'), false);
  assert.equal(await page.isVisible('#bars .ced[data-ci="2"]'), true);
  assert.equal(await page.isVisible('#bars .ced[data-ci="0"]'), false);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.ci), '2', 'focus stays on the chip');
  // a second tap on the same chip leaves it selected and the editor closed
  await page.click('#bars .card[data-ci="2"]');
  assert.equal(await page.isVisible('#chipedit'), false);
  // the pencil opens the editor, and closes it again
  await page.click('#bars .ced[data-ci="2"]');
  assert.equal(await page.isVisible('#chipedit'), true);
  assert.equal(await page.getAttribute('#bars .ced[data-ci="2"]', 'aria-expanded'), 'true');
  assert.match(await page.textContent('#cehead'), /^Chord 3 of 8/);
  await page.click('#bars .ced[data-ci="2"]');
  assert.equal(await page.isVisible('#chipedit'), false);
  // selecting another chord while editing closes the editor
  await page.click('#bars .ced[data-ci="2"]');
  await page.click('#bars .card[data-ci="4"]');
  assert.equal(await page.isVisible('#chipedit'), false);
  assert.equal(await pressed(), 'false false false false true false false false');
  // a double click opens the editor on any chip
  await page.dblclick('#bars .card[data-ci="1"]');
  assert.equal(await page.isVisible('#chipedit'), true);
  assert.match(await page.textContent('#cehead'), /^Chord 2 of 8/);
  // the close button gives the focus back to the pencil
  await page.click('#ceclose');
  assert.equal(await page.isVisible('#chipedit'), false);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'ced');
  // French
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fretnav.v1'));
    s.lang = 'fr';
    localStorage.setItem('fretnav.v1', JSON.stringify(s));
  });
  await page.reload();
  assert.equal(await page.getAttribute('#bars .ced[data-ci="0"]', 'aria-label'), 'Modifier l’accord 1');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression presets and transpose', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await pickScale(page, 'min');
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="b:iiVI"]');
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'min', 'the practised scale stays');
  assert.match(await page.textContent('#pnote'), /^The chords are in A major; you still practise A natural minor\./);
  await page.click('#bars .ced[data-ci="0"]');
  assert.match(await page.textContent('#pnote'), /A major/);
  await page.click('#cebeats button[data-v="2"]');
  assert.equal(await page.textContent('#pnote'), '', 'the notice goes at the next change');
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="b:iiVI"]');
  await page.click('#pusescale');
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'maj', 'the suggested scale, when asked');
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="b:iiVI"]');
  assert.equal(await page.textContent('#pnote'), '', 'no notice when both are major');
  const syms = () => page.$$eval('#bars .card .cs', b => b.map(x => x.firstChild.textContent).join(' '));
  assert.equal(await syms(), 'Bm7 E7 Amaj7');
  await page.click('#ptrans button');
  await page.click('#ptrans [role=option][data-v="-2"]');
  assert.equal(await page.getAttribute('#tonic', 'data-v'), '7');
  assert.equal(await syms(), 'Am7 D7 Gmaj7');
  // save, then pick it back from the menu
  await savePreset(page, 'Jazz in G');
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="b:blues"]');
  assert.equal(await page.locator('#bars .card').count(), 12);
  await pickTonic(page, 0);
  await page.click('#preset button');
  await page.click('#preset [role=option]:has-text("Jazz in G")');
  assert.equal(await page.getAttribute('#tonic', 'data-v'), '7');
  assert.equal(await syms(), 'Am7 D7 Gmaj7');
  await pickLang(page, 'fr');
  await page.click('#preset button');
  assert.match(await page.innerText('#preset [role=listbox]'), /Blues 12 mesures/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a preset changed since it was picked shows an asterisk and italics; picking it again restores it', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const btn = '#preset .mk-mbtn';
  const marked = async () => {
    const b = page.locator(btn);
    const on = (await b.getAttribute('class')).includes('mk-marked');
    assert.equal(await b.locator('.mk-mark').count(), on ? 1 : 0);
    return on;
  };
  const pick = async v => {
    await page.click(btn);
    await page.click(`#preset [role=option][data-v="${v}"]`);
  };
  assert.equal(await marked(), false, 'the saved Canon as it was saved');
  await pick('b:blues');
  assert.equal(await marked(), false);
  // a tonic change does not count
  await pickTonic(page, 0);
  assert.equal(await marked(), false, 'transposed');
  // edit a chip: marked, in italics, with its name and tooltip
  await page.click('#bars .ced[data-ci="0"]');
  await page.click('#cebeats button[data-v="2"]');
  assert.equal(await marked(), true, 'chip re-timed');
  assert.equal(await page.$eval(`${btn} .mk-mval`, e => getComputedStyle(e).fontStyle), 'italic');
  assert.equal(await page.getAttribute(btn, 'aria-label'), 'Preset: 12-bar blues (modified)');
  assert.match(await page.getAttribute(btn, 'data-tip'), /Pick it again/);
  // picking it again brings it back
  await pick('b:blues');
  assert.equal(await marked(), false);
  // tempo counts
  await page.fill('#pbpm', '120');
  await page.dispatchEvent('#pbpm', 'input');
  assert.equal(await marked(), true, 'tempo');
  await pick('b:blues');
  assert.equal(await marked(), false);
  await pickScale(page, 'mpent');
  assert.equal(await marked(), false, 'the practised scale does not');
  // removing a chip, then French
  await pick('b:blues');
  await page.click('#bars .cx[data-ci="0"]');
  assert.equal(await marked(), true, 'chip removed');
  await pickLang(page, 'fr');
  assert.equal(await page.getAttribute(btn, 'aria-label'), 'Préréglage: Blues 12 mesures (modifié)');
  // survives a reload; Save as… makes it a saved preset, no longer modified
  await page.reload();
  assert.equal(await marked(), true, 'after reload');
  await savePreset(page, 'Mon blues');
  assert.equal(await marked(), false, 'saved');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the chord strip holds the meter, the chart as text and saving presets', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const sv = () => page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1') || '{}'));
  // beats per bar: a chip menu "4/4" next to Preset and Transpose
  assert.equal((await page.innerText('#pbpb button')).trim(), '4/4');
  await page.click('#pbpb button');
  await page.click('#pbpb [role=option][data-v="3"]');
  assert.equal((await page.innerText('#pbpb button')).trim(), '3/4');
  assert.equal((await sv()).bpb, 3);
  // the chart as text is closed until Edit as text opens it, and it keeps the chips as letters
  assert.equal(await page.isVisible('#chart'), false);
  assert.equal(await page.getAttribute('#pchartbtn', 'aria-expanded'), 'false');
  await page.click('#pchartbtn');
  assert.equal(await page.getAttribute('#pchartbtn', 'aria-expanded'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'chart');
  await page.fill('#chart', 'A | E | D');
  assert.equal(await page.locator('#bars .card').count(), 3);
  await page.click('#pchartbtn');
  assert.equal(await page.isVisible('#chart'), false);
  // the Preset menu has Save as… at the end; Delete shows for a saved preset only
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="b:IVviIV"]');
  await page.click('#preset button');
  assert.equal(await page.locator('#preset [role=option][data-v="del"]').count(), 0, 'a built-in cannot be deleted');
  await page.click('#preset [role=option][data-v="save"]');
  assert.equal(await page.isVisible('#pname'), true);
  await page.click('#psave');
  assert.match(await page.textContent('#pnerr'), /name/);
  await page.fill('#pname', 'Three chords');
  await page.press('#pname', 'Enter');
  assert.equal(await page.isVisible('#pname'), false);
  assert.match(await page.textContent('#pnote'), /Three chords/);
  assert.equal((await page.innerText('#preset button')).trim(), 'Three chords');
  let s = await sv();
  assert.equal(s.presets.at(-1).name, 'Three chords');
  assert.equal(s.presets.at(-1).bpb, 3);
  // Save as… again offers the chosen name, so saving replaces it; Esc cancels
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="save"]');
  assert.equal(await page.inputValue('#pname'), 'Three chords');
  await page.press('#pname', 'Escape');
  assert.equal(await page.isVisible('#pname'), false);
  // delete the chosen saved preset
  const n = s.presets.length;
  await page.click('#preset button');
  assert.match(await page.innerText('#preset [role=option][data-v="del"]'), /Three chords/);
  await page.click('#preset [role=option][data-v="del"]');
  s = await sv();
  assert.equal(s.presets.length, n - 1);
  assert.equal((await page.innerText('#preset button')).trim(), 'Preset');
  // French
  await pickLang(page, 'fr');
  assert.equal(await page.getAttribute('#pchartbtn', 'aria-label'), 'Modifier en texte');
  await page.click('#preset button');
  assert.match(await page.innerText('#preset [role=option][data-v="save"]'), /Enregistrer sous/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('chart text keeps a short last bar when only spaces change (QA R1-R3), "1 beat"', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const beats = () => page.$$eval('#bars .card .cs small', b => b.map(x => x.textContent).join(' + '));
  for (const bpb of [2, 3, 4, 6]) {
    await page.click('#pbpb button');
    await page.click(`#pbpb [role=option][data-v="${bpb}"]`);
    if (!(await page.isVisible('#chart'))) await page.click('#pchartbtn');
    // R1: one A of one beat; spaces at the end keep it
    await page.fill('#chart', 'A');
    assert.equal(await beats(), `${bpb} beats`);
    await page.fill('#chart', 'A |');
    assert.equal(await beats(), '1 beat', `${bpb}/4: A | is one beat`);
    assert.match(await page.getAttribute('#bars .card', 'aria-label'), /, 1 beat$/);
    await page.press('#chart', 'End');
    await page.keyboard.type('  ');
    assert.equal(await beats(), '1 beat', `${bpb}/4: spaces keep one beat`);
    // R2: G7 Bb C F, 1+2+2+4; the generated text survives spaces and a change of the first chord
    await page.fill('#chart', 'G7 Bb . C . F . . .');
    assert.equal(await beats(), '1 beat + 2 beats + 2 beats + 4 beats');
    await page.click('#pchartbtn');
    await page.click('#pchartbtn');
    const text = await page.inputValue('#chart');
    await page.press('#chart', 'End');
    await page.keyboard.type(' ');
    assert.equal(await beats(), '1 beat + 2 beats + 2 beats + 4 beats', `${bpb}/4: "${text}" plus a space`);
    await page.fill('#chart', text.replace('G7', 'Dm7'));
    assert.equal(await beats(), '1 beat + 2 beats + 2 beats + 4 beats', `${bpb}/4: first chord changed`);
    // R3: one full bar; spaces keep it, a bad chord leaves the chips, the error goes when the text reads again
    await page.fill('#chart', 'C');
    await page.press('#chart', 'End');
    await page.keyboard.type(' ');
    assert.equal(await beats(), `${bpb} beats`);
    await page.fill('#chart', 'H7');
    assert.match(await page.textContent('#perr'), /H7/);
    assert.equal(await beats(), `${bpb} beats`);
    await page.fill('#chart', 'C ');
    assert.equal(await page.textContent('#perr'), '');
  }
  await pickLang(page, 'fr');
  await page.fill('#chart', 'A |');
  assert.equal(await beats(), '1 temps');
  assert.match(await page.getAttribute('#bars .card', 'aria-label'), /, 1 temps$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('an older saved state with typed chord charts loads as chips', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(
        'fretnav.v1',
        JSON.stringify({
          t: 7,
          sc: 'maj',
          view: 'prog',
          chart: 'G Em | C D7',
          bpb: 4,
          psel: 1,
          presets: [
            { name: 'Canon', chart: 'A | E', bpb: 4, bpm: 90, t: 9, sc: 'maj' },
            { name: 'Blues in E', chart: 'E7 | A7 | E7 | B7', bpb: 4, bpm: 100, t: 4, sc: 'maj' },
            { name: 'Broken', chart: 'A | Hm', bpb: 4, bpm: 90, t: 9, sc: 'maj' },
          ],
        }),
      );
    }
  });
  const { page, errors } = await openPage(ctx);
  await editChart(page); // an older state opens in Practice
  const rns = () => page.$$eval('#bars .card .cn', b => b.map(x => x.textContent).join(' '));
  assert.equal(await rns(), 'I vi IV V7');
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1') || '{}'));
  await page.click('#preset button');
  assert.deepEqual(
    await page.$$eval('#preset [role=option]:not(.mk-sep):not([data-v=del])', o => o.slice(6).map(x => x.textContent)),
    ['Canon', 'Blues in E'],
    'the preset that does not parse is dropped',
  );
  await page.click('#preset [role=option]:has-text("Blues in E")');
  assert.equal(await rns(), 'I7 IV7 I7 V7');
  assert.equal(await page.getAttribute('#tonic', 'data-v'), '4');
  const t = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
  assert.equal('chart' in t, false);
  assert.ok(t.presets.every(p => Array.isArray(p.chips) && !('chart' in p)));
  assert.ok(s);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression: neighbouring boxes share their edges in both colours', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await pickTonic(page, 0);
  await fillChart(page, 'C');
  await page.click('#pvoice .mk-mbtn');
  await page.click('#pvoice [role=option][data-v=caged]');
  // C major, I chord: every box holds a C chord form, and each one overlaps the next
  const outs = await page.$$eval('#neck .boxall', e => e.map(x => x.getAttribute('stroke')));
  assert.deepEqual(outs.slice(0, 5), ['#4fb3ff', '#4cc38a', '#f5b83d', '#ff7a45', '#b48cff'], 'C A G E D colours');
  const shared = await page.$$eval('#neck .boxshare', e =>
    e.map(x => [x.getAttribute('stroke'), x.getAttribute('stroke-dasharray')]),
  );
  assert.ok(shared.length > 0, 'shared edges drawn');
  assert.ok(
    shared.every(([c, d]) => outs.includes(c) && d),
    'dashed in a box colour',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression: chord tones only, voicings, guide tones, next chord and the box', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await pickTonic(page, 0);
  await fillChart(page, 'Dm7 | G7 | Cmaj7');
  const dots = () => page.locator('#neck g[data-s]').count(),
    ringed = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('#neck g[data-s]')]
          .filter(g =>
            [...g.querySelectorAll('circle')].some(
              c => c.getAttribute('r') === '17.5' && !c.getAttribute('stroke-dasharray'),
            ),
          )
          .map(g => g.dataset.s + '-' + g.dataset.f),
      );
  const scaleDots = await dots();
  // T: only the chord's notes
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('t');
  assert.equal(await page.getAttribute('#ptones', 'aria-pressed'), 'true');
  const tones = await dots();
  assert.ok(tones < scaleDots, `${tones} < ${scaleDots}`);
  assert.equal((await ringed()).length, tones, 'every note shown is a chord tone');
  // CAGED forms, box off: every Dm7 form across the neck, and the boxes of the key that hold one outlined
  assert.ok(await page.isHidden('#pset'), 'no string set menu before Triad');
  assert.equal(await page.locator('#neck .boxall').count(), 0, 'no box outlines with All chord tones');
  await page.click('#pvoice .mk-mbtn');
  assert.deepEqual(
    await page.$$eval('#pvoice [role=option]', o => o.map(x => x.dataset.v)),
    ['all', 'caged', 'triad'],
    'no Arpeggio voicing',
  );
  await page.click('#pvoice [role=option][data-v=caged]');
  const dm7 = [...new Set(M.cagedVoicings(M.parseChord('Dm7')).flatMap(x => x.n.map(n => n[0] + '-' + n[1])))];
  assert.deepEqual((await ringed()).sort(), dm7.sort());
  assert.ok(dm7.includes('0-5') && dm7.includes('3-7') && dm7.includes('5-10'), 'A-form at 5 and E-form at 10');
  const holdsC = M.voicingBoxes(M.parseChord('Dm7'), { pvoice: 'caged' }, M.cagedWindows(0, 'maj'));
  assert.ok(
    holdsC.length > 0 && holdsC.length < M.cagedWindows(0, 'maj').length,
    'only the boxes that hold a Dm7 form',
  );
  assert.equal(await page.locator('#neck .boxall').count(), holdsC.length);
  const shapes = await page.$$eval('#neck .boxall', e => e.map(x => [x.dataset.shape, x.getAttribute('stroke')]));
  assert.deepEqual(
    shapes.map(x => x[0]),
    holdsC.map(k => M.cagedWindows(0, 'maj')[k].shape),
  );
  assert.equal(new Set(shapes.map(x => x[1])).size, new Set(shapes.map(x => x[0])).size, 'one colour per box');
  assert.match(await page.textContent('#legend'), new RegExp(shapes[0][0] + ' box'));
  assert.doesNotMatch(await page.textContent('#legend'), /form/, 'no chord form in the legend');
  // Triad on strings 2 to 4: every D F A triad along the neck, from D3 G2 B3 to D19 G19 B18
  await page.click('#pvoice .mk-mbtn');
  await page.click('#pvoice [role=option][data-v=triad]');
  assert.ok(await page.isVisible('#pset'));
  await page.click('#pset .mk-mbtn');
  await page.click('#pset [role=option][data-v="1"]');
  // Triads: the key's boxes that hold a triad, named as boxes in the legend
  const holds = M.voicingBoxes(M.parseChord('Dm7'), { pvoice: 'triad', pset: 1 }, M.cagedWindows(0, 'maj'));
  assert.equal(await page.locator('#neck .boxall').count(), holds.length);
  assert.match(await page.textContent('#legend'), new RegExp(M.cagedWindows(0, 'maj')[holds[0]].shape + ' box'));
  assert.deepEqual((await ringed()).sort(), [
    '1-10',
    '1-15',
    '1-18',
    '1-3',
    '1-6',
    '2-10',
    '2-14',
    '2-19',
    '2-2',
    '2-7',
    '3-12',
    '3-15',
    '3-19',
    '3-3',
    '3-7',
  ]);
  // G: guide tones ringed in purple, with a line to where they go
  await page.click('#pvoice .mk-mbtn');
  await page.click('#pvoice [role=option][data-v=caged]');
  await page.keyboard.press('g');
  const fc = dm7.filter(k => {
    const [st, f] = k.split('-').map(Number);
    return [5, 0].includes((M.OPEN[st] + f) % 12);
  });
  assert.equal(await page.locator('#neck circle[stroke="#d58cff"]').count(), fc.length, 'every F and C of Dm7');
  const lines = await page.locator('#neck .gmove').count();
  assert.ok(lines >= 1, 'C moves down to B; F stays');
  // N off: no next chord when nothing plays (it shows on the last beat only)
  assert.ok((await page.locator('#neck circle[stroke-dasharray="4 3"]').count()) > 0);
  await page.keyboard.press('n');
  assert.equal(await page.locator('#neck circle[stroke-dasharray="4 3"]').count(), 0);
  assert.equal(await page.locator('#neck .gmove').count(), lines, 'the guide tone lines stay with Next chord off');
  // the box: shape outline, every chord inside the shape where it can be
  await page.keyboard.press('b');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'true');
  assert.equal(await page.locator('#boxshape').count(), 1);
  assert.ok(await page.isVisible('#cgnav'));
  // the legend names the key's box, apart from the chord's forms
  const bshape = await page.getAttribute('#boxshape', 'stroke');
  assert.equal(await page.locator('#legend .legbox').count(), 1);
  assert.match(await page.textContent('#legend .legbox'), /^[CAGED] box$/);
  assert.match(await page.getAttribute('#legend .legbox .lbox', 'style'), new RegExp('border-color: ?' + bshape, 'i'));
  // the settings are saved
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
  assert.deepEqual(
    [saved.ptones, saved.pvoice, saved.pset, saved.pguide, saved.pnext, saved.pbox],
    [true, 'caged', 1, true, false, true],
  );
  // a saved state from before the Arpeggio voicing was removed loads with All chord tones
  await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('fretnav.v1'));
    localStorage.setItem('fretnav.v1', JSON.stringify(Object.assign(o, { pvoice: 'arp' })));
  });
  await page.reload();
  assert.match(await page.innerText('#pvoice .mk-mbtn'), /No shape/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Progression toolbar: Loop, Count-in and Arpeggio change the playback, without stopping it', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await fillChart(page, 'A | E');
  await page.fill('#pbpm', '220');
  await page.dispatchEvent('#pbpm', 'input');
  // the defaults keep the old behaviour: count-in on, loop on, strummed chords
  assert.equal(await page.getAttribute('#pcount', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'true');
  assert.match(await page.innerText('#pmode .mk-mbtn'), /Chord/);
  // Loop in Progression has its own setting: the runs keep theirs
  await page.click('#loop');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'false');
  let s = await saved(page);
  assert.equal(s.ploop, false);
  assert.equal(s.loop, false);
  await page.click('#pcount');
  await page.click('#pclick');
  await page.click('#pmode .mk-mbtn');
  await page.click('#pmode [role=option][data-v=arp]');
  s = await saved(page);
  assert.deepEqual([s.pcount, s.pclick, s.pmode], [false, false, 'arp']);
  assert.equal(await page.innerText('#pstat'), 'The chart plays once, with no count-in.');
  // no count-in, no click, no loop: two bars of arpeggios in eighth notes, then playback ends by itself
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 6000,
  });
  const r = await page.evaluate(() => ({
    notes: window.__notes,
    times: window.__times,
    clicks: window.__osc.filter(x => x.type === 'square').length,
    strum: window.__osc.filter(x => x.type === 'triangle').length,
  }));
  assert.deepEqual(r.notes, [45, 49, 52, 57, 52, 49, 45, 49, 40, 44, 47, 52, 47, 44, 40, 44]);
  assert.equal(r.clicks, 0, 'no count-in and no click');
  assert.equal(r.strum, 0, 'no strummed chord in Arpeggio mode');
  for (let i = 1; i < r.times.length; i++)
    assert.ok(Math.abs(r.times[i] - r.times[i - 1] - 30 / 220) < 0.001, 'eighth notes at 220 bpm');
  assert.equal(await page.innerText('#pstat'), 'The chart plays once, with no count-in.');
  // the play mode changes while playing, without stopping
  await page.click('#loop');
  await page.click('#play');
  await page.click('#pmode .mk-mbtn');
  await page.click('#pmode [role=option][data-v=chord]');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.waitForFunction(() => __osc.some(x => x.type === 'triangle'), null, { timeout: 6000 });
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('installable and works offline after the first visit', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const man = await page.evaluate(() => fetch('manifest.webmanifest').then(r => r.json()));
  assert.equal(man.display, 'standalone');
  assert.ok(man.icons.some(i => i.sizes === '512x512') && man.icons.some(i => i.sizes === '192x192'));
  assert.ok(await page.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active)));
  const cacheName = (await readFile(join(ROOT, 'sw.js'), 'utf8')).match(/const CACHE = '([^']+)'/)[1];
  assert.match(cacheName, /^neckster-/);
  assert.deepEqual(await page.evaluate(() => caches.keys()), [cacheName], 'one cache, under the new name');
  await page.reload();
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
  await ctx.setOffline(true);
  await page.reload();
  assert.ok((await page.locator('#neck g[data-s]').count()) > 20, 'page loads offline');
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.getElementById('play')).minHeight),
    '44px',
    'style.css loads offline',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- The toolbar above the neck ----------
const TOOLS = [
  'boxsw',
  'cgprev',
  'cgname',
  'cgnext',
  'str',
  'dir',
  'rdir',
  'play',
  'loop',
  'export',
  'bpm',
  'pbpm',
  'pclick',
  'pback',
  'ptones',
  'pvoice',
  'pset',
  'pguide',
  'pnext',
  'pcount',
  'pmode',
  'rstyle',
  'b3',
  'nps',
  'pick',
];
const shownTools = page =>
  page.evaluate(ids => ids.filter(id => document.getElementById(id).getClientRects().length > 0), TOOLS);
const unfocus = page => page.evaluate(() => document.activeElement && document.activeElement.blur());
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1') || '{}'));

test('the toolbar shows only the tools of the current view', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const expect = {
    map: ['boxsw'],
    mapbox: ['boxsw', 'cgprev', 'cgname', 'cgnext', 'dir', 'play', 'loop', 'export', 'bpm'],
    one: ['str', 'dir', 'play', 'loop', 'export', 'bpm'],
    run: ['boxsw', 'rdir', 'play', 'loop', 'export', 'bpm', 'rstyle', 'pick'],
    runbox: ['boxsw', 'cgprev', 'cgname', 'cgnext', 'rdir', 'play', 'loop', 'export', 'bpm', 'rstyle', 'pick'],
    prog: [
      'boxsw',
      'play',
      'loop',
      'pbpm',
      'pclick',
      'pback',
      'ptones',
      'pvoice',
      'pguide',
      'pnext',
      'pcount',
      'pmode',
    ],
  };
  for (const v of ['map', 'one', 'run', 'prog']) {
    await goView(page, v);
    assert.deepEqual(await shownTools(page), expect[v], v);
  }
  // turning the box on adds the shape and playback tools in Neck map, and the shape tools in Diagonal run
  await goView(page, 'map');
  await page.click('#boxsw');
  assert.deepEqual(await shownTools(page), expect.mapbox);
  await goView(page, 'run');
  await page.click('#boxsw');
  assert.deepEqual(await shownTools(page), expect.runbox);
  // the notes-per-string chip shows with the Free style only
  await page.click('#rstyle button[data-v=free]');
  assert.ok((await shownTools(page)).includes('nps'));
  // the root-string chip shows with the Octave diagonal style in a pentatonic scale only
  assert.ok(!(await shownTools(page)).includes('b3'));
  await page.click('#rstyle button[data-v=oct]');
  assert.ok(!(await shownTools(page)).includes('b3'), 'not in a seven-note scale');
  await pickScale(page, 'mpent');
  assert.ok((await shownTools(page)).includes('b3'));
  assert.ok(!(await shownTools(page)).includes('nps'));
  // no view has controls between the neck and the scale degrees
  assert.equal(await page.locator('#ctxband, #ctx').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('toolbar buttons are icon buttons at least 44 px tall, with a label and a tooltip in both languages', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    for (const v of ['map', 'one', 'run', 'prog']) {
      await goView(page, v);
      if (v === 'map' && (await page.getAttribute('#boxsw', 'aria-pressed')) === 'false') await page.click('#boxsw');
      const btns = await page.$$eval('#tbar button', bs =>
        bs
          .filter(b => b.getClientRects().length)
          .map(b => ({
            id: b.id || b.closest('[id]').id + ' ' + b.dataset.v,
            h: b.getBoundingClientRect().height,
            label: b.getAttribute('aria-label') || '',
            tip: b.dataset.tip || '',
            svg: !!b.querySelector('svg.ic') || /^[1-6]( · .+)?$/.test(b.textContent),
          })),
      );
      assert.ok(btns.length >= 4, `${lang}/${v}: toolbar buttons`);
      for (const b of btns) {
        assert.ok(b.h >= 44, `${lang}/${v}: ${b.id} is ${b.h} px tall`);
        assert.ok(b.label.length > 1, `${lang}/${v}: ${b.id} has a label`);
        assert.ok(b.tip.length > 1, `${lang}/${v}: ${b.id} has a tooltip`);
        assert.ok(b.svg, `${lang}/${v}: ${b.id} shows an icon`);
      }
    }
  }
  // the tooltips name the key
  await goView(page, 'run');
  assert.equal(await page.getAttribute('#play', 'data-tip'), 'Jouer (Espace)');
  await pickLang(page, 'en');
  assert.equal(await page.getAttribute('#play', 'data-tip'), 'Play (Space)');
  assert.equal(await page.getAttribute('#loop', 'data-tip'), 'Loop (L)');
  assert.match(await page.getAttribute('#bpmwrap', 'data-tip'), /eighth notes \(↑ ↓\)$/);
  await goView(page, 'map');
  assert.match(await page.getAttribute('#cgnext', 'data-tip'), /\(→\)$/);
  // toggle buttons show their state with aria-pressed
  await goView(page, 'run');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'false');
  await page.click('#loop');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'true');
  assert.equal((await saved(page)).loop, true);
  await goView(page, 'prog');
  await page.click('#pclick');
  assert.equal(await page.getAttribute('#pclick', 'aria-pressed'), 'false');
  assert.equal((await saved(page)).pclick, false);
  // Play switches to Stop while playing
  await page.click('#play');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.click('#play');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the toolbar fits at 400 px and 700 px wide, with nothing cut off', async () => {
  for (const width of [400, 700]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const { page, errors } = await openPage(ctx);
    for (const v of ['map', 'one', 'run', 'prog']) {
      await goView(page, v);
      if ((await page.getAttribute('#boxsw', 'aria-pressed')) === 'false' && v !== 'one') await page.click('#boxsw');
      if (v === 'run') await page.click('#rstyle button[data-v=free]'); // the most tools: the notes-per-string chip too
      if (v === 'prog') {
        // the most tools: the string set chip of the triads too (on a phone they are in the Fretboard sheet)
        if (width === 400) await page.click('#pfretbtn');
        await page.click('#pvoice .mk-mbtn');
        await page.click('#pvoice [role=option][data-v=triad]');
        if (width === 400) await page.keyboard.press('Escape');
      }
      const r = await page.evaluate(() => {
        const tb = document.getElementById('tbar'),
          box = tb.getBoundingClientRect(),
          out = [...tb.querySelectorAll('button, input, .cgname, .tb-v')]
            .filter(el => el.getClientRects().length)
            .filter(el => {
              const b = el.getBoundingClientRect();
              return b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.right > innerWidth;
            })
            .map(el => el.id || el.className);
        return { sw: tb.scrollWidth, cw: tb.clientWidth, out, lines: Math.round(box.height / 48) };
      });
      assert.ok(r.sw <= r.cw, `${width}/${v}: no horizontal overflow (${r.sw} > ${r.cw})`);
      assert.deepEqual(r.out, [], `${width}/${v}: controls inside the toolbar`);
      // Diagonal run has the most tools: at 400 px three lines with the box on; Progression has one (its less used
      // controls are in two sheets, Play is in the bar at the bottom)
      if (width === 400)
        assert.ok(r.lines <= (v === 'run' ? 3 : v === 'prog' ? 1 : 2), `${width}/${v}: ${r.lines} lines`);
    }
    // nothing wider than the page in Diagonal run (with the root-string menu open) and Progression
    await goView(page, 'run');
    await pickScale(page, 'mpent');
    await page.click('#rstyle button[data-v=oct]');
    await page.click('#b3 .mk-mbtn');
    const list = await page.locator('#b3 [role=listbox]').boundingBox();
    assert.ok(list.x >= 0 && list.x + list.width <= width, `${width}: the menu stays in the window`);
    for (const v of ['run', 'prog']) {
      await goView(page, v);
      const r = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(r[0] <= r[1], `${width}/${v}: the page does not scroll sideways (${r[0]} > ${r[1]})`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('keyboard shortcuts act in the views that show their control', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 600 } });
  const { page, errors } = await openPage(ctx);
  const key = async k => {
    await unfocus(page);
    await page.keyboard.press(k);
  };
  // Space: play and stop, without scrolling the page
  await goView(page, 'run');
  const y0 = await page.evaluate(() => (scrollTo(0, 100), scrollY));
  assert.ok(y0 > 50, 'the page can scroll');
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.waitForFunction(() => window.__notes.length > 0);
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal(await page.evaluate(() => scrollY), y0, 'Space did not scroll');
  // ↑ ↓: one slider step (4 bpm for runs, 2 for progressions)
  const bpm = (await saved(page)).bpm ?? 72;
  await key('ArrowUp');
  assert.equal((await saved(page)).bpm, bpm + 4);
  assert.equal(await page.innerText('#bpmv'), String(bpm + 4));
  await key('ArrowDown');
  await key('ArrowDown');
  assert.equal((await saved(page)).bpm, bpm - 4);
  // L: loop
  await key('l');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'true');
  await key('L');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'false');
  // D: degrees, in every view
  await key('d');
  assert.equal(await page.getAttribute('#labsel', 'data-v'), 'd');
  await key('d');
  assert.equal(await page.getAttribute('#labsel', 'data-v'), 'n');
  // B: box in Diagonal run; then ← → walk the shapes
  await key('ArrowRight'); // box off: nothing
  assert.equal((await saved(page)).rbox, false);
  await key('b');
  assert.equal((await saved(page)).rbox, true);
  const first = await page.innerText('#cgname');
  await key('ArrowRight');
  const second = await page.innerText('#cgname');
  assert.notEqual(second, first, '→ goes to the next shape');
  await key('ArrowLeft');
  assert.equal(await page.innerText('#cgname'), first, '← comes back');
  await key('b');
  assert.equal((await saved(page)).rbox, false);
  // Neck map: B, then ← → and Space play the shape
  await goView(page, 'map');
  const n0 = await page.evaluate(() => window.__notes.length);
  await key('Space'); // box off: no Play
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__notes.length), n0, 'Space does nothing without Play');
  await key('l'); // box off: no Loop
  assert.equal((await saved(page)).loop, false);
  await key('b');
  assert.equal((await saved(page)).mbox, true);
  const m1 = await page.innerText('#cgname');
  await key('ArrowRight');
  assert.notEqual(await page.innerText('#cgname'), m1);
  await key('Space');
  await page.waitForFunction(k => window.__notes.length > k, n0);
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  // One string: 1 to 6 choose the string; B and ← → do nothing
  await goView(page, 'one');
  for (const n of [1, 6, 3]) {
    await key(String(n));
    assert.equal((await saved(page)).str, n - 1, `key ${n}`);
    assert.equal(await page.getAttribute(`#str button[data-v="${n - 1}"]`, 'aria-pressed'), 'true');
  }
  await key('b');
  assert.equal((await saved(page)).mbox, true, 'B does nothing in One string');
  // Progression: Space plays, ↑ ↓ change its own tempo; L, B and the string keys do nothing
  await goView(page, 'prog');
  const p0 = (await saved(page)).pbpm ?? 90;
  await key('ArrowUp');
  assert.equal((await saved(page)).pbpm, p0 + 2);
  assert.equal((await saved(page)).bpm, bpm - 4, 'the run tempo is not changed');
  await key('l');
  await key('b');
  await key('1');
  const s = await saved(page);
  assert.deepEqual([s.loop, s.rbox, s.str], [false, false, 2]);
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  // In Diagonal run the string keys do nothing either
  await goView(page, 'run');
  await key('5');
  assert.equal((await saved(page)).str, 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('shortcuts leave typing, focused controls and browser shortcuts alone', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  // typing in the chord chart: no shortcut acts, the text is typed
  await fillChart(page, '');
  await page.focus('#chart');
  await page.keyboard.type('Dbl 1 ? ');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.inputValue('#chart'), 'Dbl 1 ? ');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal(await page.evaluate(() => document.getElementById('keys').open), false);
  const s = await saved(page);
  assert.deepEqual([s.lab, s.pbpm ?? 90], ['n', 90]);
  // the preset name field too
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="save"]');
  await page.focus('#pname');
  await page.keyboard.type('d');
  assert.equal(await page.getAttribute('#labsel', 'data-v'), 'n');
  // a focused button keeps Space: it presses that button, not Play
  await goView(page, 'run');
  await page.focus('#loop');
  await page.keyboard.press('Space');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  // a focused slider keeps the arrow keys: the browser moves it by one step
  await page.focus('#bpm');
  const v = +(await page.inputValue('#bpm'));
  await page.keyboard.press('ArrowLeft');
  assert.equal(+(await page.inputValue('#bpm')), v - 4);
  assert.equal((await saved(page)).rbox, false, '← on the slider does not reach the box');
  // with Ctrl, Alt or Meta held, letters are left to the browser
  await unfocus(page);
  for (const m of ['Control', 'Alt', 'Meta']) await page.keyboard.press(`${m}+d`);
  assert.equal(await page.getAttribute('#labsel', 'data-v'), 'n');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('? opens the list of shortcuts in the current language, Esc closes it', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const open = () => page.evaluate(() => document.getElementById('keys').open);
  await page.keyboard.press('?');
  assert.equal(await open(), true);
  assert.equal(await page.innerText('#keysh'), 'Keyboard shortcuts');
  assert.ok((await page.locator('#keystab tr').count()) >= 8);
  // while it is open, other shortcuts do nothing
  await page.keyboard.press('d');
  assert.equal(await page.getAttribute('#labsel', 'data-v'), 'n');
  await page.keyboard.press('Escape');
  assert.equal(await open(), false);
  await pickLang(page, 'fr');
  await unfocus(page);
  await page.keyboard.press('?');
  assert.equal(await page.innerText('#keysh'), 'Raccourcis clavier');
  assert.match(await page.innerText('#keystab'), /Espace/);
  await page.click('#keysclose');
  assert.equal(await open(), false);
  // the keyboard button opens it too
  await page.click('#keysbtn');
  assert.equal(await open(), true);
  await page.keyboard.press('Escape');
  assert.equal(await open(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- The setup panel and the Diagonal run controls ----------
const runNow = page =>
  page.evaluate(() => {
    const st = Object.assign(
      { t: 9, sc: 'maj', view: 'run', rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', start: 0 },
      JSON.parse(localStorage.getItem('fretnav.v1') || '{}'),
    );
    return window.__fn.runPath(st, window.__fn.model(st)).map(n => n[0] + '-' + n[1]);
  });
// the notes of the run as drawn on the neck: the bright ones
const drawnRun = page =>
  page.$$eval('#neck g[data-s][opacity="1"]', gs => gs.map(g => g.dataset.s + '-' + g.dataset.f).sort());

test('the root-string menu works with the keyboard only, and changes the run', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  await pickScale(page, 'mpent');
  const btn = '#b3 .mk-mbtn',
    active = () => page.evaluate(() => document.activeElement.textContent.trim());
  assert.equal(await page.getAttribute(btn, 'aria-haspopup'), 'listbox');
  assert.equal(await page.locator('select#start, #start').count(), 0, 'no Run starts on menu');
  assert.equal(await page.innerText(btn), 'On root string');
  // right after the Octave diagonal button it belongs to, before Free
  const [o, b, f] = await Promise.all(
    ['#rstyle button[data-v=oct]', btn, '#rstyle button[data-v=free]'].map(x => page.locator(x).boundingBox()),
  );
  assert.ok(o.x + o.width <= b.x && b.x - (o.x + o.width) < 12 && b.x + b.width <= f.x, 'Octave diagonal, menu, Free');
  assert.match(await page.getAttribute(btn, 'aria-label'), /^Note after each new root: /);
  const up = await runNow(page);
  await page.focus(btn);
  // ↓ opens the list on the selected option
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getAttribute(btn, 'aria-expanded'), 'true');
  assert.equal(await active(), 'On the root’s string (as in the guide)');
  const opts = await page.$$eval('#b3 [role=option]', o => o.map(x => x.textContent.trim()));
  assert.deepEqual(opts, ['On the root’s string (as in the guide)', 'On the next string']);
  await page.keyboard.press('ArrowDown');
  assert.equal(await active(), 'On the next string');
  // Esc closes without a change, back on the button
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#b3 [role=listbox]'), false);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'mk-mbtn mk-chipbtn');
  assert.equal((await saved(page)).b3 ?? 'root', 'root');
  // Enter opens; a letter in the menu is not a shortcut (D = Degrees); End and Enter pick
  await page.keyboard.press('Enter');
  await page.keyboard.press('d');
  assert.equal(await page.getAttribute('#labsel', 'data-v'), 'n');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal(await page.isVisible('#b3 [role=listbox]'), false);
  assert.equal((await saved(page)).b3, 'next');
  assert.equal(await page.innerText(btn), 'Next string');
  assert.equal(
    await page.evaluate(() => document.activeElement.className),
    'mk-mbtn mk-chipbtn',
    'focus stays on the button',
  );
  assert.notDeepEqual(await runNow(page), up, 'the run changes');
  assert.deepEqual(await drawnRun(page), (await runNow(page)).sort());
  // Home and Space; a letter jumps to the next option starting with it
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Home');
  await page.keyboard.press(' ');
  assert.equal((await saved(page)).b3, 'root');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('o');
  assert.equal(await active(), 'On the next string');
  // a click outside closes it
  await page.click('h1');
  assert.equal(await page.isVisible('#b3 [role=listbox]'), false);
  // going down the menu speaks of the notes on each root's string, in French too
  await page.click('#rdir button[data-v=down]');
  assert.match(await page.getAttribute(btn, 'aria-label'), /^Notes on each root’s string: Root \+ 2$/);
  await pickLang(page, 'fr');
  await goView(page, 'run');
  assert.equal(await page.innerText(btn), 'Fond. + 2');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('pick mode sets the run start from a click on a root, and Esc cancels it', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'false');
  await page.click('#pick');
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'true');
  // the roots that can start an up run are highlighted: A on string 6 and 5, frets 0 to 12
  const picks = await page.$$eval('#neck g[data-pick]', gs => gs.map(g => g.dataset.s + '-' + g.dataset.f));
  assert.deepEqual(picks.sort(), ['4-0', '4-12', '5-5'].sort());
  for (const k of picks)
    assert.equal(await page.getAttribute(`#neck g[data-s="${k[0]}"][data-f="${k.slice(2)}"]`, 'opacity'), '1');
  assert.match(await page.innerText('#legend'), /Esc/);
  // another note does nothing: no sound, still picking
  const n0 = await page.evaluate(() => window.__notes.length);
  await page.click('#neck g[data-s="3"][data-f="7"]');
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'true');
  assert.equal((await saved(page)).start ?? 0, 0);
  // a root sets the start and ends pick mode
  await page.click('#neck g[data-pick][data-s="4"][data-f="12"]');
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'false');
  assert.equal(await page.locator('#neck g[data-pick]').count(), 0);
  assert.equal((await saved(page)).start, 2);
  assert.equal((await runNow(page))[0], '4-12', 'the run starts there');
  // Esc cancels, and so does the pin button; S starts it
  await unfocus(page);
  await page.keyboard.press('s');
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'false');
  assert.equal(await page.locator('#neck g[data-pick]').count(), 0);
  await page.click('#pick');
  await page.click('#pick');
  assert.equal(await page.locator('#neck g[data-pick]').count(), 0);
  assert.equal((await saved(page)).start, 2, 'cancelling changes nothing');
  // going down, the roots on strings 1 and 2 are offered
  await page.click('#rdir button[data-v=down]');
  await page.click('#pick');
  const dn = await page.$$eval('#neck g[data-pick]', gs => [...new Set(gs.map(g => g.dataset.s))].sort());
  assert.deepEqual(dn, ['0', '1']);
  assert.equal(await page.evaluate(() => window.__notes.length), n0, 'no note sounded while picking');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('run style and notes per string are set from the toolbar and change the run', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'run');
  const oct = await runNow(page);
  assert.equal(await page.getAttribute('#rstyle button[data-v=oct]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#rstyle button[data-v=oct]', 'aria-label'), 'Octave diagonal');
  assert.match(await page.getAttribute('#rstyle button[data-v=free]', 'data-tip'), /^Free\. /);
  assert.equal(await page.isVisible('#nps'), false, 'no notes-per-string chip in Octave diagonal');
  await page.click('#rstyle button[data-v=free]');
  assert.equal((await saved(page)).rstyle, 'free');
  assert.equal(await page.isVisible('#nps'), true);
  const free = await runNow(page);
  assert.notDeepEqual(free, oct);
  assert.deepEqual(await drawnRun(page), free.slice().sort(), 'the neck shows the free run');
  assert.equal(await page.innerText('#nps .mk-mbtn'), 'Auto per string');
  // the chip opens a menu: Auto, 3, 4 notes per string
  await page.click('#nps .mk-mbtn');
  assert.deepEqual(await page.$$eval('#nps [role=option]', o => o.map(x => x.textContent.trim())), [
    'Auto: 4 for seven-note scales, 3 for pentatonics',
    '3 notes per string',
    '4 notes per string',
  ]);
  await page.click('#nps [role=option]:nth-child(2)');
  assert.equal((await saved(page)).nps, '3');
  assert.equal(await page.innerText('#nps .mk-mbtn'), '3 per string');
  const three = await runNow(page);
  assert.notDeepEqual(three, free, 'auto is 4 in a major scale: 3 changes the run');
  // at most 3 notes on a string in a row
  let run = 1;
  for (let i = 1; i < three.length; i++) {
    run = three[i][0] === three[i - 1][0] ? run + 1 : 1;
    assert.ok(run <= 3, `at most 3 notes per string: ${three}`);
  }
  // in French
  await pickLang(page, 'fr');
  await goView(page, 'run');
  assert.equal(await page.innerText('#nps .mk-mbtn'), '3 par corde');
  await page.click('#rstyle button[data-v=oct]');
  assert.equal(await page.isVisible('#nps'), false);
  assert.deepEqual(await runNow(page), oct);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Export for Guitar Pro (MusicXML with tab) ----------
// The notes of the exported file, as "string-fret" (strings 1-6), read from the TAB staff (staff 2).
const tabNotes = xml =>
  [...xml.matchAll(/<staff>2<\/staff><notations><technical><string>(\d)<\/string><fret>(\d+)<\/fret>/g)].map(
    x => x[1] + '-' + x[2],
  );
const download = async (page, act) => {
  const [d] = await Promise.all([page.waitForEvent('download'), act()]);
  const chunks = [];
  for await (const c of await d.createReadStream()) chunks.push(c);
  return { name: d.suggestedFilename(), xml: Buffer.concat(chunks).toString('utf8') };
};

test('Export downloads the notes Play plays as MusicXML with tab, in every view that plays', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const { page, errors } = await openPage(ctx);
  // Diagonal run: the run, in order, with its slides, in 4/4 eighth notes at the tempo
  await goView(page, 'run');
  let f = await download(page, () => page.click('#export'));
  assert.equal(f.name, 'neckster-a-maj-run-up.musicxml');
  assert.match(f.xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(f.xml, /<work-title>A major · Diagonal run · Up<\/work-title>/);
  assert.match(f.xml, /<fifths>3<\/fifths><mode>major<\/mode>/);
  assert.match(f.xml, /<sign>TAB<\/sign>/);
  assert.match(f.xml, /<per-minute>72<\/per-minute>/);
  assert.deepEqual(
    tabNotes(f.xml),
    (await runNow(page)).map(n => +n.split('-')[0] + 1 + '-' + n.split('-')[1]),
  );
  assert.ok(f.xml.includes('<slide type="start"'), 'the run slides into its roots');
  // One string, in French: the file name stays plain, the title follows the language
  await pickLang(page, 'fr');
  await goView(page, 'one');
  f = await download(page, () => page.click('#export'));
  assert.match(f.name, /^neckster-a-maj-one-up\.musicxml$/);
  const sn = /<work-title>A majeur · Une corde · Corde (\d) · Montée<\/work-title>/.exec(f.xml)[1],
    one = tabNotes(f.xml);
  assert.ok(one.length > 10 && one.every(n => n.startsWith(sn + '-')), 'every note on the string in the title');
  // Neck map with the box on, with the E shortcut: one note per pitch, low to high
  await goView(page, 'map');
  assert.equal(await page.isVisible('#export'), false, 'no export with the box off');
  await page.click('#boxsw');
  await unfocus(page);
  f = await download(page, () => page.keyboard.press('e'));
  const OPEN = [64, 59, 55, 50, 45, 40],
    midi = tabNotes(f.xml).map(n => OPEN[n.split('-')[0] - 1] + +n.split('-')[1]);
  assert.ok(midi.length > 10);
  assert.deepEqual(
    midi,
    [...midi].sort((a, b) => a - b),
  );
  assert.equal(new Set(midi).size, midi.length);
  // Progression has no export
  await goView(page, 'prog');
  assert.equal(await page.isVisible('#export'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Both directions: A minor pentatonic, the reference case of Maciej's brief (17 Dec 2026)
const dualPage = async (ctx, extra = {}) => {
  const { page, errors } = await openPage(ctx);
  await page.evaluate(
    s => localStorage.setItem('fretnav.v1', JSON.stringify(s)),
    Object.assign({ view: 'run', t: 9, sc: 'mpent', rdir: 'up', b3: 'next', start: 0, bpm: 200 }, extra),
  );
  await page.reload();
  return { page, errors };
};
const leg = (page, cls) =>
  page.$$eval(`#dualrun line.rl.${cls}`, ls => ls.map(l => [l.dataset.a, l.dataset.b, l.classList.contains('slide')]));
test('Both: one neck shows the way up and the way back down, each in its own fingering', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await dualPage(ctx);
  // a third direction button, after Up and Down; first time from Up: the way up stays, Root + 1 comes back
  assert.deepEqual(await page.$$eval('#rdir button', b => b.map(x => x.dataset.v)), ['up', 'down', 'both']);
  assert.equal(await page.getAttribute('#rdir button[data-v=both]', 'aria-label'), 'Both');
  assert.match(await page.getAttribute('#rdir button[data-v=both]', 'data-tip'), /fingering/);
  assert.equal(await page.isVisible('#b3d'), false, 'one strategy chip in Up');
  const upOnly = await runNow(page);
  await page.click('#rdir button[data-v=both]');
  let s = await saved(page);
  assert.deepEqual([s.rdir, s.b3, s.b3dn, s.start], ['both', 'next', 'next', 0]);
  assert.equal(await page.getAttribute('#rdir button[data-v=both]', 'aria-pressed'), 'true');
  assert.equal(await page.innerText('#b3 .mk-mval'), '↑ Next string');
  assert.equal(await page.innerText('#b3d .mk-mval'), '↓ Root + 1');
  assert.match(await page.getAttribute('#b3d .mk-mbtn', 'aria-label'), /^Way down: .*Root \+ 1$/);
  assert.match(await page.getAttribute('#b3 .mk-mbtn', 'aria-label'), /^Way up: .*Next string$/);
  const both = await runNow(page);
  assert.equal(both.length, 31);
  assert.deepEqual(both.slice(0, 16), upOnly, 'the way up is the run that was shown');
  // the neck: only the 27 notes of the two runs; three shared moves drawn as two lanes each, with their own slides
  assert.equal(await page.locator('#neck g[data-s]').count(), 27);
  const U = await leg(page, 'up'),
    D = await leg(page, 'down');
  assert.equal(U.length, 15);
  assert.equal(D.length, 15);
  assert.equal(await page.locator('#dualrun line.lane').count(), 6);
  const lane = (L, a, b) => L.find(x => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a));
  assert.deepEqual([lane(U, '5-5', '5-8')[2], lane(D, '5-5', '5-8')[2]], [false, true], 'low E: plain up, slide down');
  assert.deepEqual([lane(U, '0-12', '0-15')[2], lane(D, '0-12', '0-15')[2]], [true, true]);
  assert.deepEqual([lane(U, '0-15', '0-17')[2], lane(D, '0-15', '0-17')[2]], [true, false]);
  // along a string the way up is above, the way down below; the side does not flip with the direction
  const y = cls =>
    page.$eval(`#dualrun line.lane.${cls}[data-a="${cls === 'up' ? '5-5' : '5-8'}"]`, l => +l.getAttribute('y1'));
  assert.ok((await y('up')) < (await y('down')));
  // after high e fret 12 the way down goes on to B fret 15, and an arrow shows it
  assert.ok(D.some(x => x[0] === '0-12' && x[1] === '1-15'));
  assert.ok((await page.locator('#dualrun path.rarrow.down').count()) > 0);
  assert.ok((await page.locator('#dualrun path.rarrow.up').count()) > 0);
  assert.match(await page.innerText('#legend'), /Going up[\s\S]*Going down[\s\S]*Follow orange up and blue down/);
  // Box on: the outline stays, lighter, and every note of both runs still shows
  await page.click('#boxsw');
  assert.equal(await page.getAttribute('#boxshape', 'fill-opacity'), '.22');
  assert.equal(await page.locator('#neck g[data-s]').count(), 27);
  await page.click('#boxsw');
  // changing the way down keeps the way up and both ends
  await page.click('#b3d .mk-mbtn');
  await page.click('#b3d [role=option][data-v=root]');
  s = await saved(page);
  assert.deepEqual([s.b3, s.b3dn], ['next', 'root']);
  const both2 = await runNow(page);
  assert.deepEqual(both2.slice(0, 16), upOnly);
  assert.equal(both2[15], '0-17');
  assert.equal(both2[30], '5-5');
  assert.notDeepEqual(both2, both);
  await page.click('#b3d .mk-mbtn');
  await page.click('#b3d [role=option][data-v=next]');
  // Down plays the way down alone, from the top; Up the way up alone; Both brings the pair back unchanged
  await page.click('#rdir button[data-v=down]');
  assert.deepEqual(await runNow(page), both.slice(15));
  assert.equal(await page.innerText('#b3 .mk-mval'), 'Root + 1');
  await page.click('#rdir button[data-v=both]');
  assert.deepEqual(await runNow(page), both);
  await page.click('#rdir button[data-v=up]');
  assert.deepEqual(await runNow(page), upOnly);
  await page.click('#rdir button[data-v=both]');
  assert.deepEqual(await runNow(page), both);
  // in French
  await pickLang(page, 'fr');
  assert.equal(await page.getAttribute('#rdir button[data-v=both]', 'aria-label'), 'Aller-retour');
  assert.equal(await page.innerText('#b3 .mk-mval'), '↑ Corde suivante');
  assert.equal(await page.innerText('#b3d .mk-mval'), '↓ Fond. + 1');
  // pick mode sets the low end: the roots of the way up are offered
  await page.click('#pick');
  const picks = await page.$$eval('#neck g[data-pick]', gs => gs.map(g => g.dataset.s + '-' + g.dataset.f).sort());
  assert.deepEqual(picks, ['4-0', '4-12', '5-5']);
  assert.match(await page.innerText('#legend'), /revient/);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  await ctx.close();
});
test('Both: Play sounds the way up and the way down, the turn once; the way not played is dimmed', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const { page, errors } = await dualPage(ctx, { rdir: 'both', b3dn: 'next' });
  const OPEN = [64, 59, 55, 50, 45, 40],
    want = (await runNow(page)).map(k => OPEN[+k[0]] + +k.slice(2));
  assert.equal(want.length, 31);
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length >= 3);
  // on the way up, the way down is dimmed, and the other way round after the top note
  assert.equal(await page.getAttribute('#dualrun line.rl.down', 'opacity'), '0.35');
  assert.equal(await page.getAttribute('#dualrun line.rl.up', 'opacity'), '1');
  await page.waitForFunction(() => window.__notes.length >= 18);
  await page.waitForFunction(() => document.querySelector('#dualrun line.rl.up').getAttribute('opacity') === '0.35');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 15000,
  });
  assert.deepEqual(await page.evaluate(() => window.__notes), want, 'one pass: 31 notes, the last one heard');
  assert.equal(await page.getAttribute('#dualrun line.rl.up', 'opacity'), '1', 'both ways shown again at the end');
  assert.doesNotMatch(await page.innerText('#legend'), /Follow orange/, 'the hint goes after the first Play');
  // a loop: the low note sounds once at each join (31 + 30 for two passes)
  await page.evaluate(() => (window.__notes.length = 0));
  await page.click('#loop');
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length >= 62, null, { timeout: 20000 });
  await page.click('#play');
  const lp = await page.evaluate(() => window.__notes.slice(0, 61));
  assert.deepEqual(lp, want.concat(want.slice(1)));
  // a key change while playing stops it and draws the new runs
  await page.click('#play');
  await page.waitForFunction(() => window.__notes.length >= 3);
  await pickTonic(page, 4);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  const e = await runNow(page);
  assert.equal(e.length, 31);
  assert.equal((await page.locator('#dualrun line.rl').count()) >= 30, true);
  // the export holds the whole exercise: up then down, by string and fret
  const f = await download(page, () => page.click('#export'));
  assert.equal(f.name, 'neckster-e-mpent-run-both.musicxml');
  assert.match(f.xml, /<work-title>E minor pentatonic · Diagonal run · Both<\/work-title>/);
  assert.deepEqual(
    tabNotes(f.xml),
    e.map(n => +n.split('-')[0] + 1 + '-' + n.split('-')[1]),
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});
test('Both: a saved direction or strategy this version does not know falls back safely', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await dualPage(ctx, { rdir: 'sideways', b3: 7, b3dn: 'zigzag' });
  assert.equal(await page.getAttribute('#rdir button[data-v=up]', 'aria-pressed'), 'true');
  assert.equal(await page.innerText('#b3 .mk-mval'), 'On root string');
  await page.click('#rdir button[data-v=both]');
  const s = await saved(page);
  assert.equal(s.rdir, 'both');
  assert.ok(['root', 'next'].includes(s.b3dn));
  assert.equal((await runNow(page)).length > 2, true);
  // the keyboard reaches the direction buttons and the way down's chip
  await page.focus('#b3d .mk-mbtn');
  await page.keyboard.press('Enter');
  assert.equal(await page.isVisible('#b3d [role=listbox]'), true);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Box extensions: the handles under the neck ----------
// A page in A minor pentatonic with the box on the E shape (frets 5 to 8), plus any saved settings.
const boxPage = async (ctx, extra = {}) => {
  const { page, errors } = await openPage(ctx);
  await page.evaluate(
    s => localStorage.setItem('fretnav.v1', JSON.stringify(s)),
    Object.assign({ view: 'map', t: 9, sc: 'mpent', mbox: true, cg: 2, bpm: 200 }, extra),
  );
  await page.reload();
  return { page, errors };
};
// ---------- Two boxes (Add box) ----------
test('two boxes: Add box shows E and D with their six shared positions; the old extensions are dropped', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx, { mbxr: 1, rbxl: 2, bxhint: true });
  assert.equal(await page.innerText('#cgfrets'), 'Frets 5 to 8');
  assert.equal(await page.isVisible('#bxe1'), true, 'one box: one ear');
  assert.equal(await page.isVisible('#bxe2'), false);
  await page.click('#cgadd');
  assert.equal(await page.innerText('#cgp1 .cgl'), 'E · 1 · 5–8');
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /D · 2 · 7–10/);
  assert.equal(await page.isVisible('#cglab'), false);
  assert.equal(await page.isVisible('#cgadd'), false);
  assert.equal(await page.locator('#boxshape').getAttribute('data-shape'), 'E');
  assert.equal(await page.locator('#boxshape2').getAttribute('data-shape'), 'D');
  assert.equal(await page.isVisible('#bxe1'), true);
  assert.equal(await page.isVisible('#bxe2'), true);
  assert.equal(await page.locator('#neck .shmark').count(), 6);
  assert.match(await page.innerText('#legend'), /E box, frets 5 to 8/);
  assert.match(await page.innerText('#legend'), /D box, frets 7 to 10/);
  assert.match(await page.innerText('#legend'), /Shared positions \(6\)/);
  assert.match(
    await page.textContent('#bxlive'),
    /E box, frets 5 to 8 and D box, frets 7 to 10\. Shared positions \(6\)/,
  );
  const lit = await page.$$eval('#neck g[data-s]', gs => gs.filter(g => g.getAttribute('opacity') === '1').length);
  assert.equal(lit, 18);
  let s = await saved(page);
  assert.deepEqual([s.cg, s.cgd], [2, 1]);
  assert.deepEqual(
    ['mbxl', 'mbxr', 'rbxl', 'rbxr', 'pbxl', 'pbxr', 'bxhint'].filter(k => k in s),
    [],
    'the extensions settings are gone',
  );
  // ◀ ▶ move both; back gives the same pair
  await page.click('#cgnext');
  assert.equal(await page.innerText('#cgp1 .cgl'), 'D · 2 · 7–10');
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /C · 3 · 9–13/);
  await page.click('#cgprev');
  assert.equal(await page.innerText('#cgp1 .cgl'), 'E · 1 · 5–8');
  // remove D: E alone, its one ear
  await page.click('#cgx2');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 5 to 8');
  assert.equal(await page.locator('#boxshape2').count(), 0);
  assert.equal(await page.isVisible('#bxe2'), false);
  s = await saved(page);
  assert.deepEqual([s.cg, s.cgd], [2, 0]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Drags ear n so that it ends over fret line x (in the neck's SVG units).
const dragEar = async (page, n, x, cancel, hold) => {
  const g = await page.locator('#bxe' + n).boundingBox(),
    nb = await page.locator('#neck').boundingBox(),
    tx = nb.x + (x / 1240) * nb.width;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 + (tx > g.x ? 10 : -10), g.y + g.height / 2, { steps: 2 });
  await page.mouse.move(tx, g.y + g.height / 2, { steps: 8 });
  if (cancel) await page.keyboard.press('Escape');
  if (!hold) await page.mouse.up();
};
const xR = f => 70 + f * 52,
  xL = f => (f === 0 ? 24 : 70 + (f - 1) * 52);

test('one box: its left ear drags it to another shape, the legend follows, Esc and keys work', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx, {});
  assert.equal(await page.isVisible('#bxe1'), true);
  assert.equal(await page.isVisible('#bxe2'), false);
  assert.equal(await page.innerText('#bxe1'), '', 'no number on a single ear');
  assert.equal(await page.getAttribute('#bxe1', 'aria-label'), 'Box: move it to another shape');
  const e = await page.locator('#bxe1').boundingBox(),
    s = await page.locator('#boxshape').boundingBox();
  assert.ok(Math.abs(e.x + 4 - s.x) < 8, 'the ear sits at the left end of the box');
  // a drag held over fret 12: the legend names the A box, nothing saved yet; Esc puts it back
  await dragEar(page, 1, xL(12), false, true);
  assert.match(await page.innerText('#legend'), /A box/);
  assert.equal(await page.isVisible('#tipbox'), false, 'no tooltip during the drag');
  assert.equal((await saved(page)).cg, 2, 'not saved before release');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.match(await page.innerText('#legend'), /E box/);
  assert.equal(await page.innerText('#cgfrets'), 'Frets 5 to 8');
  // released: saved, one box still
  await dragEar(page, 1, xL(12));
  assert.equal(await page.innerText('#cgfrets'), 'Frets 12 to 15');
  assert.equal((await saved(page)).cgd, 0, 'still one box');
  await dragEar(page, 1, xL(0));
  assert.equal(await page.innerText('#cgfrets'), 'Frets 0 to 3');
  // keyboard on the focused ear
  await page.focus('#bxe1');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 2 to 5');
  await page.keyboard.press('End');
  assert.equal(await page.getAttribute('#bxe1', 'aria-valuetext'), 'D box, frets 19 to 22');
  await page.keyboard.press('Home');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 0 to 3');
  // French
  await page.click('#prefsbtn');
  await page.click('#lang button[data-v=fr]');
  assert.equal(await page.getAttribute('#bxe1', 'aria-label'), 'Position : la déplacer vers une autre forme');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes: while an ear is dragged the legend follows and the tooltip stays hidden', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx, { cgd: 1 });
  // a drag started at once: its tooltip never shows
  await page.hover('#bxe2');
  await page.mouse.down();
  await page.waitForTimeout(1000);
  assert.equal(await page.isVisible('#tipbox'), false, 'no tooltip when the drag starts at once');
  await page.mouse.up();
  await page.mouse.move(5, 5);
  // the pointer resting on the ear: the tooltip after a moment
  await page.hover('#bxe2');
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible('#tipbox'), false, 'not at once');
  await page.waitForSelector('#tipbox', { state: 'visible' });
  await dragEar(page, 2, xR(15), false, true);
  assert.match(await page.innerText('#legend'), /A box, frets 12 to 15/, 'the legend names the shape under the ear');
  assert.equal(await page.isVisible('#tipbox'), false, 'no tooltip during the drag');
  assert.equal((await saved(page)).cgd, 1, 'not saved before release');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.match(await page.innerText('#legend'), /D box, frets 7 to 10/, 'Esc puts the legend back');
  await page.mouse.move(5, 5);
  assert.equal(await page.isVisible('#tipbox'), false, 'the tooltip goes when the pointer leaves');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes: dragging an ear moves that box to another shape; the boxes never cross', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx, { cgd: 1 });
  // ear 2 (D, the higher box) to the right: each shape further up, as far as the last one (D 19-22)
  await dragEar(page, 2, xR(15));
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /A · 4 · 12–15/);
  assert.equal((await saved(page)).cgd, 3);
  assert.equal(await page.innerText('#cgp1 .cgl'), 'E · 1 · 5–8', 'the first box stays');
  await dragEar(page, 2, xR(22));
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /D · 2 · 19–22/);
  // to the far left: it stops just above the other box (D 7-10)
  await dragEar(page, 2, xR(0));
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /D · 2 · 7–10/);
  // ear 1 (E, the lower box) to the left: down to A 0-3, never past the other box going right
  await dragEar(page, 1, xL(0));
  assert.equal(await page.innerText('#cgp1 .cgl'), 'A · 4 · 0–3');
  await dragEar(page, 1, xL(20));
  assert.equal(await page.innerText('#cgp1 .cgl'), 'E · 1 · 5–8', 'it stops just below the other box');
  // Esc during a drag puts the boxes back
  await dragEar(page, 2, xR(15), true);
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /D · 2 · 7–10/);
  // keyboard: → and ← on a focused ear move only that box; Home and End go to the ends; ← → elsewhere move both
  await page.focus('#bxe2');
  await page.keyboard.press('ArrowRight');
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /C · 3 · 9–13/);
  await page.keyboard.press('End');
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /D · 2 · 19–22/);
  await page.keyboard.press('Home');
  assert.match(await page.innerText('#cgp2 .mk-mbtn'), /D · 2 · 7–10/);
  assert.equal(await page.getAttribute('#bxe2', 'aria-valuetext'), 'D box, frets 7 to 10');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.innerText('#cgp1 .cgl'), 'D · 2 · 7–10', '← → move both boxes again');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes in Diagonal run and Progression: moving an ear changes neither the run nor stops a progression', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const { page, errors } = await boxPage(ctx, { view: 'run', rbox: true, rdir: 'both', b3: 'next', b3dn: 'root' });
  const lines = () => page.innerHTML('#dualrun');
  const r0 = await runNow(page),
    l0 = await lines(),
    f0 = await download(page, () => page.click('#export'));
  await page.click('#cgadd');
  assert.equal(await page.isVisible('#bxe2'), true);
  await page.focus('#bxe2');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await runNow(page), r0);
  assert.equal(await lines(), l0, 'the same lines, slides and arrows');
  const f1 = await download(page, () => page.click('#export'));
  assert.equal(f1.xml, f0.xml);
  // Progression: A7, the box pair on, a move of an ear does not stop the progression
  await goView(page, 'prog');
  await page.click('#boxsw');
  await page.click('#play');
  await page.waitForFunction(() => window.__osc.length > 4);
  await page.focus('#bxe1');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop', 'still playing');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression: a click on a chord chip sounds it briefly, but not while playing nor on the pencil', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  const tri = () => page.evaluate(() => window.__osc.filter(x => x.type === 'triangle').length);
  // Chord mode: the backing's bass note and soft chord (triangle waves), with or without the box
  await page.click('#bars .card[data-ci="1"]'); // E: bass + 3 chord tones
  await page.waitForFunction(() => window.__osc.filter(x => x.type === 'triangle').length >= 4);
  assert.equal(await tri(), 4);
  await page.click('#boxsw');
  await page.click('#bars .card[data-ci="1"]'); // the selected chord again: it sounds again, the same
  assert.equal(await tri(), 8);
  await page.click('#bars .ced[data-ci="1"]'); // the pencil opens the editor, with no sound
  assert.equal(await page.isVisible('#chipedit'), true);
  assert.equal(await tri(), 8);
  await page.dblclick('#bars .card[data-ci="3"]'); // a double click opens the editor and plays once
  assert.equal(await tri(), 12);
  assert.equal(await page.isVisible('#chipedit'), true);
  // Arpeggio mode: the chord tones once, from the root up to the octave, at a pace of its own
  await page.click('#pmode button');
  await page.click('#pmode [role=option][data-v="arp"]');
  await page.fill('#pbpm', '120');
  await page.dispatchEvent('#pbpm', 'input');
  await page.evaluate(() => (window.__notes.length = window.__times.length = 0));
  await page.click('#bars .card[data-ci="0"]'); // A
  await page.waitForFunction(() => window.__notes.length >= 4);
  const exp = await page.evaluate(() =>
    window.__fn.arpNotes(
      window.__fn.chipEvents(JSON.parse(localStorage.getItem('fretnav.v1')).chips, 9, 'maj', 4).events[0].c,
      4,
    ),
  );
  assert.deepEqual(await page.evaluate(() => window.__notes), exp);
  const t = await page.evaluate(() => window.__times);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i] - t[i - 1] - 0.15) < 0.001, 'a note every 0.15 s');
  // a new click silences the arpeggio still to come
  await page.click('#bars .card[data-ci="1"]');
  const cut = await page.evaluate(() => {
    const now = window.__ac.currentTime,
      off = n => {
        for (let x = n; x; x = x.__to) if (x.__cut) return true;
        return false;
      };
    return window.__osc.filter(x => x.type === 'sawtooth' && x.t > now + 0.05 && x.t < now + 1.5 && !off(x.o)).length;
  });
  assert.ok(cut <= 8, 'only the new arpeggio is still to come');
  // while the progression plays, a chip click does nothing
  await page.click('#play');
  await page.waitForFunction(() => window.__osc.some(x => x.type === 'square'));
  await page.evaluate(() => (window.__notes.length = 0));
  await page.click('#bars .card[data-ci="2"]');
  await page.waitForTimeout(100);
  const during = await page.evaluate(() => window.__notes.length);
  assert.ok(during <= 8, 'no extra notes from the click');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// The backing's level through a chord, rendered faster than real time by the app's own js/audio.js: the loudness of the
// sound (in dB) in each beat of a chord of `beats` beats at `bpm`, and just after the next chord would start.
const chordLevels = (page, beats, bpm, slower) =>
  page.evaluate(
    async ([beats, bpm, slower]) => {
      const spb = 60 / bpm,
        end = beats * spb * (slower ? 1.5 : 1),
        c = new OfflineAudioContext(1, Math.ceil(44100 * (end + 1)), 44100);
      Object.defineProperty(c, 'state', { get: () => 'running' });
      const AC = window.AudioContext;
      window.AudioContext = function () {
        return c;
      };
      const { ensureAC, backAt } = await import('/js/audio.js');
      ensureAC();
      window.AudioContext = AC;
      const until = backAt(0, { root: 7, pcs: [7, 10, 2, 5] }, beats * spb); // Gm7
      if (slower) until(spb, end); // from the second beat on, the chord is to last half as long again
      const d = (await c.startRendering()).getChannelData(0),
        db = (a, b) => {
          let s = 0;
          const i = Math.round(a * 44100),
            j = Math.round(b * 44100);
          for (let k = i; k < j; k++) s += d[k] * d[k];
          return 10 * Math.log10(s / (j - i) + 1e-12);
        };
      const n = 8;
      return {
        parts: Array.from({ length: n }, (_, k) => db((k * end) / n, ((k + 1) * end) / n)),
        after: db(end + 0.1, end + 0.5),
      };
    },
    [beats, bpm, slower],
  );

test('progression: a chord fades over its whole length, long or short, slow or fast, and ends with it', async () => {
  for (const [beats, bpm, slower] of [
    [8, 90],
    [8, 40],
    [1, 200],
    [16, 60],
    [8, 90, true],
  ]) {
    const ctx = await browser.newContext();
    const { page, errors } = await openPage(ctx);
    const { parts, after } = await chordLevels(page, beats, bpm, slower);
    const what = `${beats} beats at ${bpm}: ${parts.map(x => x.toFixed(1)).join(' ')}, then ${after.toFixed(1)}`;
    for (let i = 2; i < parts.length; i++) assert.ok(parts[i] < parts[i - 1], `it fades: ${what}`);
    const drop = parts[0] - parts[7];
    assert.ok(drop > 6 && drop < 15, `still heard at its end: ${what}`);
    assert.ok(after < -90, `silent once over: ${what}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('a tapped chord sounds for the same short time, whatever its beats and the tempo', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.addInitScript(
    `{const os=OscillatorNode.prototype.stop;OscillatorNode.prototype.stop=function(t){this.__end=t;return os.call(this,t);};}`,
  );
  await page.reload();
  // taps, and gives how long each note of the chord sounds once it has ended by itself
  const lasts = async sel => {
    await page.evaluate(() => (window.__osc.length = 0));
    await page.click(sel);
    await page.waitForFunction(() => __osc.length >= 4 && __ac.currentTime > __osc[0].t + 1.8);
    return page.evaluate(() => __osc.map(x => x.o.__end - x.t));
  };
  const short = (list, what) => {
    for (const d of list) assert.ok(Math.abs(d - 1.6) < 0.01, `${what}: ${d}`);
  };
  short(await lasts('#chords button[data-v="4"]'), 'Chords in the key');
  await goView(page, 'prog');
  if (await page.isHidden('#chartbox')) await page.click('#pchartbtn');
  await page.fill('#chart', 'Gm7 | . . . . | C7 F | Bb');
  for (const bpm of ['50', '180']) {
    await page.fill('#pbpm', bpm);
    await page.dispatchEvent('#pbpm', 'input');
    short(await lasts('#bars .card[data-ci="0"]'), `8 beats at ${bpm}`);
    short(await lasts('#bars .card[data-ci="1"]'), `2 beats at ${bpm}`);
  }
  await page.click('#pmprac');
  short(await lasts('#pprow .pc >> nth=0'), 'Practice strip');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression: a held chord stops with Stop and with Backing off, and follows a tempo change', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  // the level of everything heard, and when each held note is let go
  await page.addInitScript(`{const con=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(n,...a){if(n instanceof AudioDestinationNode){const c=this.context;
if(!c.__an){c.__an=c.createAnalyser();c.__an.fftSize=2048;}con.call(this,c.__an);}return con.call(this,n,...a);};
const os=OscillatorNode.prototype.stop;OscillatorNode.prototype.stop=function(t){this.__end=t;return os.call(this,t);};
window.__level=()=>{const d=new Float32Array(2048);__ac.__an.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((s,x)=>s+x*x,0)/2048);};}`);
  await page.reload();
  await goView(page, 'prog');
  if (await page.isHidden('#chartbox')) await page.click('#pchartbtn');
  await page.fill(
    '#chart',
    'Gm7 | . . . . | C7 | . . . . | Ebmaj7 | . . . . | Gm7 | . . . . | Bbmaj7 | F | C7 | . . . . | Ebmaj7 | Cm7 | D7 | . . . .',
  );
  const tempo = async v => {
    await page.fill('#pbpm', String(v));
    await page.dispatchEvent('#pbpm', 'input');
  };
  await tempo(120);
  for (const b of ['#pcount', '#pclick'])
    if ((await page.getAttribute(b, 'aria-pressed')) === 'true') await page.click(b);
  const heldFor = () =>
    page.evaluate(() => {
      const o = __osc.filter(x => x.type === 'triangle');
      return o[0].o.__end - o[0].t;
    });
  await page.click('#play');
  await page.waitForFunction(() => __osc.length >= 5 && __ac.currentTime > __osc[0].t + 2.2);
  assert.ok(Math.abs((await heldFor()) - 4.1) < 0.02, `8 beats at 120 bpm: ${await heldFor()}`);
  assert.ok((await page.evaluate(() => __level())) > 0.02, 'it sounds in the held bar');
  await tempo(60);
  await page.waitForFunction(() => __ac.currentTime > __osc[0].t + 3.2);
  assert.ok((await heldFor()) > 5, `slower: the chord is held longer: ${await heldFor()}`);
  await page.waitForFunction(() => __osc.length >= 10, null, { timeout: 8000 });
  const gap = await page.evaluate(() => __osc[5].t - (__osc[0].o.__end - 0.1));
  assert.ok(Math.abs(gap) < 0.02, `the next chord starts as this one is let go: ${gap}`);
  // Backing off: silence at once, the progression plays on
  await page.waitForFunction(() => __ac.currentTime > __osc[5].t + 0.3);
  await page.click('#pback');
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => __level())) < 0.0005, 'silent with Backing off');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.click('#pback');
  await page.click('#play');
  // Stop: silence at once
  await page.evaluate(() => (__osc.length = 0));
  await page.click('#play');
  await page.waitForFunction(() => __osc.length >= 5 && __ac.currentTime > __osc[0].t + 0.4);
  assert.ok((await page.evaluate(() => __level())) > 0.02);
  await page.click('#play');
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => __level())) < 0.0005, 'silent after Stop');
  // a chord heard by a tap is let go when another view opens
  await page.evaluate(() => (__osc.length = 0));
  await page.click('#bars .card[data-ci="1"]');
  await page.waitForFunction(() => __osc.length >= 5 && __ac.currentTime > __osc[0].t + 0.4);
  assert.ok((await page.evaluate(() => __level())) > 0.02);
  await goView(page, 'map');
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => __level())) < 0.0005, 'silent in another view');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('chords in the key: picking one plays it as a chip click does; None, or a pick that stops playback, plays nothing', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const tri = () => page.evaluate(() => window.__osc.filter(x => x.type === 'triangle').length);
  assert.match(await page.textContent('#chordhelp'), /outline and hear its notes/);
  await page.click('#chords button[data-v="4"]'); // E: bass + 3 chord tones
  await page.waitForFunction(() => window.__osc.filter(x => x.type === 'triangle').length >= 4);
  assert.equal(await tri(), 4);
  assert.equal((await saved(page)).chord, 4, 'still selected and saved');
  await page.click('#chords button[data-v="4"]'); // the same chord again: it sounds again
  assert.equal(await tri(), 8);
  await page.click('#chords button[data-v="-1"]'); // None: silence
  await page.waitForTimeout(100);
  assert.equal(await tri(), 8);
  // while a box plays in Neck map, a pick stops it and plays nothing
  await page.click('#boxsw');
  await page.click('#play');
  await page.waitForFunction(() => window.__osc.length > 10);
  await page.click('#chords button[data-v="0"]');
  await page.waitForTimeout(100);
  assert.equal(await tri(), 8);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'stopped');
  // in Progression the neck follows the chips, so the hint only promises the sound
  await page.click('#view button[data-v=prog]');
  assert.match(await page.textContent('#chordhelp'), /Select a chord to hear it\./);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes: the second box picker, removing the first, the top of the neck and the arrows', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx);
  await page.click('#cgadd');
  // the picker: the first box's neighbours first, then the others (not the first box itself)
  await page.click('#cgp2 .mk-mbtn');
  const items = await page.$$eval('#cgp2 [role=option]', li => li.map(x => x.textContent));
  assert.deepEqual(items.slice(0, 2), ['G · 5 · 2–5', 'D · 2 · 7–10']);
  assert.ok(!items.includes('E · 1 · 5–8'));
  assert.ok(items.includes('A · 4 · 12–15'));
  // Esc closes it without a change
  await page.keyboard.press('Escape');
  assert.equal((await saved(page)).cgd, 1);
  // 1 + 4: no shared positions, the gap stays dim
  await page.click('#cgp2 .mk-mbtn');
  await page.click('#cgp2 [role=option]:has-text("A · 4 · 12–15")');
  assert.equal((await saved(page)).cgd, 3);
  assert.equal(await page.locator('#neck .shmark').count(), 0);
  assert.match(await page.innerText('#legend'), /No shared positions/);
  const g10 = await page.getAttribute('#neck g[data-s="2"][data-f="9"]', 'opacity');
  assert.equal(g10, '0.22');
  // keyboard arrows move both
  await page.locator('#boxsw').focus();
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.innerText('#cgp1 .cgl'), 'D · 2 · 7–10');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.innerText('#cgp1 .cgl'), 'E · 1 · 5–8');
  // remove the first: the second stays, alone
  await page.click('#cgx1');
  assert.equal(await page.innerText('#cgname'), 'A shape (pattern 4)');
  let s = await saved(page);
  assert.deepEqual([s.cg, s.cgd], [5, 0]);
  // at the top of the neck Add box takes the shape below; ▶ stops at the end
  await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('fretnav.v1'));
    localStorage.setItem('fretnav.v1', JSON.stringify(Object.assign(o, { cg: 8, cgd: 0 })));
  });
  await page.reload();
  await page.click('#cgadd');
  s = await saved(page);
  assert.deepEqual([s.cg, s.cgd], [8, -1]);
  assert.equal(await page.isDisabled('#cgnext'), true);
  assert.equal(await page.isDisabled('#cgprev'), false);
  // Box off and on: the pair comes back
  await page.click('#boxsw');
  assert.equal(await page.locator('#boxshape2').count(), 0);
  await page.click('#boxsw');
  assert.equal(await page.locator('#boxshape2').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression: Play starts on the selected chip, then loops from the first one', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await fillChart(page, 'A | E | F#m | D');
  assert.doesNotMatch(await page.innerText('#pstat'), /chord|accord/, 'from the first chip, nothing said');
  await page.click('#bars .card[data-ci="2"]');
  assert.match(await page.innerText('#pstat'), /Play starts on chord 3\./);
  await page.click('#pcount'); // no count-in
  await page.fill('#pbpm', '220');
  await page.dispatchEvent('#pbpm', 'input');
  await page.click('#play');
  await page.waitForFunction(() => /Bar 3 of 4/.test(document.getElementById('pstat').textContent), null, {
    timeout: 3000,
  });
  assert.equal(await page.getAttribute('#bars .card[data-ci="2"]', 'class'), 'card on');
  await page.waitForFunction(() => /Bar 1 of 4/.test(document.getElementById('pstat').textContent), null, {
    timeout: 5000,
  });
  await page.click('#play');
  // Stop: the chord that was playing (A, chip 1, after the loop) stays selected, and Play starts from it
  assert.equal(await page.getAttribute('#bars .card[data-ci="0"]', 'aria-pressed'), 'true');
  await page.click('#bars .card[data-ci="1"]');
  await page.click('#play');
  await page.waitForFunction(() => /Bar 2 of 4/.test(document.getElementById('pstat').textContent));
  await page.waitForFunction(() => /Bar 3 of 4/.test(document.getElementById('pstat').textContent));
  await page.click('#play');
  assert.equal(await page.getAttribute('#bars .card[data-ci="2"]', 'aria-pressed'), 'true', 'F♯m was playing');
  assert.match(await page.innerText('#pstat'), /Play starts on chord 3\./);
  await page.click('#play');
  await page.waitForFunction(() => /Bar 3 of 4/.test(document.getElementById('pstat').textContent));
  await page.click('#play');
  // Loop off: from chip 4, it plays one bar and ends
  await page.click('#bars .card[data-ci="3"]');
  await page.click('#loop');
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 3000,
  });
  assert.equal(
    await page.getAttribute('#bars .card[data-ci="3"]', 'aria-pressed'),
    'true',
    'after the end, the start stays',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes: a saved pair that is not valid loads as one box; a new tonic keeps the pair', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx, { cg: 8, cgd: 4 });
  assert.equal(await page.isVisible('#cglab'), true);
  assert.equal(await page.locator('#boxshape2').count(), 0);
  await page.click('#dir button[data-v=down]');
  assert.equal((await saved(page)).cgd, 0);
  await page.click('#cgprev');
  await page.click('#cgadd');
  await pickTonic(page, 11); // B
  // at the top of the neck in B the shape above is gone: the neighbour below takes its place
  const s = await saved(page);
  assert.equal(Math.abs(s.cgd), 1);
  assert.equal(await page.locator('#boxshape2').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression: share a link; opening it loads the chords and offers to save them, a bad link changes nothing', async () => {
  const ctx = await browser.newContext();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await page.click('#ptrans button');
  await page.click('#ptrans [role=option][data-v="-2"]'); // G major
  await fillChart(page, 'G | Em | C D7 | G');
  await page.fill('#pbpm', '120');
  await page.dispatchEvent('#pbpm', 'input');
  await savePreset(page, 'Doo-wop « G »');
  await page.click('#psharebtn');
  assert.equal(await page.getAttribute('#psharebtn', 'aria-expanded'), 'true');
  const link = await page.inputValue('#plink');
  assert.match(link, /^http:\/\/localhost:\d+\/#p=[A-Za-z0-9_-]+$/);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link, 'copied');
  assert.match(await page.innerText('#pnote'), /Link copied/);
  // another user (a fresh browser) opens it, in Neck map, with presets of their own
  const ctx2 = await browser.newContext();
  const { page: p2, errors: e2 } = await openPage(ctx2);
  await goView(p2, 'prog');
  await savePreset(p2, 'Doo-wop « G »'); // a preset of the same name, which must stay
  await goView(p2, 'map');
  const mine = await p2.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).presets);
  await p2.goto(link);
  assert.equal(await p2.getAttribute('#view [data-v=prog]', 'aria-selected'), 'true');
  assert.equal(await p2.inputValue('#chart'), 'G | Em | C D7 | G');
  assert.equal(await p2.innerText('#tonic .pk-val > :first-child'), 'G');
  assert.equal(await p2.inputValue('#pbpm'), '120');
  assert.match(await p2.innerText('#pnote'), /Opened a shared progression: “Doo-wop « G »”/);
  assert.equal(await p2.isVisible('#psavebox'), true);
  assert.equal(await p2.inputValue('#pname'), 'Doo-wop « G » (2)', 'the name does not replace their own');
  assert.equal(await p2.evaluate(() => location.hash), '', 'the link is used once');
  assert.deepEqual(await p2.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).presets), mine);
  await p2.click('#psave');
  const after = await p2.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).presets);
  assert.equal(after.length, mine.length + 1);
  assert.equal(after.at(-1).name, 'Doo-wop « G » (2)');
  assert.equal(after.at(-1).bpm, 120);
  // a broken link, in French: a message, and nothing changes
  await pickLang(p2, 'fr');
  const before = await p2.evaluate(() => localStorage.getItem('fretnav.v1'));
  await p2.goto(link.replace(/#p=.*/, '#p=bm90IGEgcHJvZ3Jlc3Npb24'));
  assert.match(await p2.innerText('#pnote'), /Ce lien ne contient pas de grille/);
  assert.equal(await p2.inputValue('#chart'), 'G | Em | C D7 | G');
  assert.deepEqual(
    JSON.parse(await p2.evaluate(() => localStorage.getItem('fretnav.v1'))).presets,
    JSON.parse(before).presets,
  );
  assert.deepEqual(e2, []);
  await ctx2.close();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes: Play in Neck map plays both boxes; in Progression and French the labels are translated', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await boxPage(ctx, { cgd: 1, pbox: true });
  const q = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fretnav.v1'));
    return window.__fn.seqFor(s, window.__fn.model(s)).length;
  });
  assert.equal(q, 18, 'every position once, string by string');
  await pickLang(page, 'fr');
  assert.match(await page.innerText('#legend'), /Cases communes \(6\)/);
  assert.match(
    await page.getAttribute('#cgx2', 'aria-label'),
    /Retirer la deuxième position, Position de ré, cases 7 à 10/,
  );
  await goView(page, 'prog');
  assert.equal(await page.locator('#boxshape2').count(), 1);
  assert.match(await page.innerText('#legend'), /Position de mi, cases 5 à 8/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two boxes: at 400 px (a phone layout) the toolbar does not overflow and keeps only the remove button', async () => {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
  const { page, errors } = await boxPage(ctx, { cgd: 1 });
  const r = await page.evaluate(() => {
    const tb = document.getElementById('tbar');
    const vis = id => !!document.getElementById(id).offsetParent;
    return { over: tb.scrollWidth > tb.clientWidth, vis: ['cgprev', 'cgb1', 'cgp2', 'cgnext', 'cgx2'].map(vis) };
  });
  assert.equal(r.over, false);
  assert.deepEqual(r.vis, [false, false, false, false, true]);
  await page.click('#cgx2');
  assert.equal((await saved(page)).cgd, 0, 'the second box removed');
  assert.equal(await page.isVisible('#cgprev'), false, 'one box: no ◀ ▶ either on a phone');
  assert.ok(await page.isVisible('#cgadd'), 'Add box stays');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Progression: Practice and Edit ----------
// A context whose saved state is `s` on the first load only (a reload keeps what the page saved).
const seeded = async (s, opts = {}) => {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(s => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('fretnav.v1', JSON.stringify(s));
    }
  }, s);
  return ctx;
};
const acceptState = extra =>
  Object.assign({}, ACCEPT_STATE, { chips: M.chartChips(ACCEPT_CHART, 4, 9, 'min'), pview: 'practice' }, extra);
const pcOn = page => page.$$eval('#pprow .pc.on', c => c.map(x => +x.dataset.k));
const pcNext = page => page.$$eval('#pprow .pc.nx', c => c.map(x => +x.dataset.k));
const clicks = page => page.evaluate(() => window.__osc.filter(x => x.type === 'square').map(x => x.t));
const triangles = page => page.evaluate(() => window.__osc.filter(x => x.type === 'triangle').length);
const pos = (page, re) =>
  page.waitForFunction(r => new RegExp(r).test(document.getElementById('pppos').textContent), re.source, {
    timeout: 15000,
  });
const playing = page => page.getAttribute('#play', 'aria-label').then(x => x === 'Stop');
const mode = async page => ((await page.getAttribute('#pmprac', 'aria-pressed')) === 'true' ? 'practice' : 'edit');
// The two segments of the switch, where they are on the page.
const switchRects = page =>
  page.evaluate(() =>
    ['pmprac', 'pmedit'].map(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return [r.x, r.y, r.width, r.height];
    }),
  );
const sameRects = (a, b, what) =>
  a.forEach((r, i) => r.forEach((v, j) => assert.ok(Math.abs(v - b[i][j]) <= 1, `${what}: ${a} vs ${b}`)));
// Chord k is wholly inside the strip's visible part.
const inView = (page, k) =>
  page.evaluate(k => {
    const sc = document.getElementById('ppscroll').getBoundingClientRect(),
      c = document.querySelector(`#pprow .pc[data-k="${k}"]`).getBoundingClientRect();
    return c.left >= sc.left - 1 && c.right <= sc.right + 1;
  }, k);
const scrollLeft = page => page.evaluate(() => document.getElementById('ppscroll').scrollLeft);

test('Progression opens in Practice; one Practice / Edit switch in the same place in both modes; it plays nothing', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog', { practice: true });
  assert.equal(await page.locator('[role=group][aria-label="Chart mode"]').count(), 1, 'one mode control');
  assert.equal(await page.locator('#ppedit, #ppback').count(), 0, 'the old actions are gone');
  assert.deepEqual(await page.$$eval('#pmsw button', b => b.map(x => x.innerText)), ['Practice', 'Edit']);
  assert.equal(await mode(page), 'practice');
  assert.ok(await page.isVisible('#prac'));
  for (const id of ['#bars', '#preset', '#pchartbtn', '#chipedit']) assert.ok(await page.isHidden(id), id);
  assert.equal(await page.innerText('#pppick .mk-mval'), 'Christmas Canon');
  assert.equal(await page.innerText('#pppos'), '8 bars · 4/4');
  assert.equal(await page.locator('#pprow .pc').count(), 8);
  assert.ok(await page.isHidden('#ppfollow'), 'Follow current chord shows while playing only');
  const row = await page.evaluate(() => document.getElementById('prac').getBoundingClientRect());
  assert.ok(row.height >= 52 && row.height <= 64, `the Practice row is 52 to 64 px tall, got ${row.height}`);
  const sw = await switchRects(page);
  assert.ok(sw[0][1] >= row.y && sw[0][1] + sw[0][3] <= row.y + row.height, 'the switch sits in the Practice row');
  assert.ok(
    sw.every(r => r[3] >= 41),
    'segments about 44 px tall',
  );
  // a tap selects (and sounds) the chord, nothing plays
  await page.click('#pprow .pc[data-k="1"]');
  assert.deepEqual(await pcOn(page), [1]);
  assert.deepEqual(await pcNext(page), [2]);
  assert.equal(await page.innerText('#pppos'), 'Start at bar 2');
  assert.match(
    await page.getAttribute('#pprow .pc[data-k="1"]', 'aria-label'),
    /^Chord 2 of 8: V, E, 4 beats, bar 2\./,
  );
  const heard = await triangles(page);
  // Edit: the full editor, the same chord selected, focus kept on the switch, nothing sounds or plays
  await page.click('#pmedit');
  assert.equal(await mode(page), 'edit');
  assert.equal(await page.getAttribute('#pmedit', 'aria-pressed'), 'true');
  assert.ok(await page.isHidden('#prac'));
  assert.ok(await page.isVisible('#bars'));
  assert.equal(await page.getAttribute('#bars .card[data-ci="1"]', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pmedit');
  sameRects(sw, await switchRects(page), 'Practice → Edit');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal((await clicks(page)).length, 0, 'switching never starts playback');
  assert.equal(await triangles(page), heard, 'switching never auditions a chord');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).pview), 'edit');
  await page.click('#pmedit');
  assert.equal(await mode(page), 'edit', 'the current mode does nothing');
  await page.reload();
  assert.ok(await page.isVisible('#bars'), 'the choice is remembered');
  // the keyboard: Tab to the switch, Enter and Space press it, and Space does not start playback
  await page.focus('#pmprac');
  await page.keyboard.press('Enter');
  assert.equal(await mode(page), 'practice');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pmprac');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pmedit');
  await page.keyboard.press('Space');
  assert.equal(await mode(page), 'edit');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  await page.click('#pmprac');
  sameRects(sw, await switchRects(page), 'Edit → Practice');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).pview), 'practice');
  await pickLang(page, 'fr');
  assert.deepEqual(await page.$$eval('#pmsw button', b => b.map(x => x.innerText)), ['Pratique', 'Édition']);
  assert.equal(await page.getAttribute('#pmsw', 'aria-label'), 'Mode de la grille');
  assert.equal(await page.innerText('#pppos'), '8 mesures · 4/4', 'after the reload the first chord is selected');
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const width of [1024, 1280, 1440])
  test(`the switch stays in place at ${width} px: both ways, playing, at the end of a long chart, in French`, async () => {
    const ctx = await seeded(acceptState({ pbpm: 200 }), { viewport: { width, height: 800 } });
    const { page, errors } = await openPage(ctx);
    const sw = await switchRects(page);
    // the last chord: the strip scrolled to its end
    await page.focus('#pprow .pc[data-k="0"]');
    await page.keyboard.press('End');
    assert.deepEqual(await pcOn(page), [15]);
    assert.equal(await page.innerText('#pppos'), 'Start at 16.3');
    await page.waitForFunction(() => {
      const sc = document.getElementById('ppscroll');
      return sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 1;
    });
    const fits = await page.evaluate(() => {
      const p = document.getElementById('pppos');
      return p.scrollWidth <= p.clientWidth + 1;
    });
    assert.ok(fits, 'the position is not cut');
    for (const to of ['pmedit', 'pmprac']) {
      await page.click('#' + to);
      sameRects(sw, await switchRects(page), `${width} px, stopped, to ${to}`);
    }
    assert.ok(await inView(page, 15), 'back in Practice, the selected chord is in view');
    await page.click('#play');
    await page.waitForFunction(() => !document.getElementById('ppfollow').hidden);
    sameRects(sw, await switchRects(page), `${width} px, Follow appeared`);
    for (const to of ['pmedit', 'pmprac']) {
      await page.click('#' + to);
      sameRects(sw, await switchRects(page), `${width} px, playing, to ${to}`);
      assert.ok(await playing(page));
    }
    await page.click('#play');
    await pickLang(page, 'fr');
    const fr = await switchRects(page);
    for (const to of ['pmedit', 'pmprac']) {
      await page.click('#' + to);
      sameRects(fr, await switchRects(page), `${width} px, French, to ${to}`);
    }
    assert.equal(await page.innerText('#pppos'), 'Départ à 16.3');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

test('the acceptance chart typed as text: 16 events, Fmaj7 at bar 8 beat 2, switching while playing keeps the beat', async () => {
  const ctx = await seeded(acceptState({ pbpm: 200, pview: 'edit', chips: M.chartChips(CANON_CHART, 4, 9, 'min') }));
  const { page, errors } = await openPage(ctx);
  await fillChart(page, ACCEPT_CHART);
  await page.click('#pchartbtn'); // the text box closes (its text read)
  await page.click('#pmprac');
  assert.equal(await page.locator('#pprow .pc').count(), 16);
  assert.equal(await page.innerText('#pppos'), '16 bars · 4/4', '64 beats in 4/4');
  const txt = k => page.innerText(`#pprow .pc[data-k="${k}"]`).then(s => s.replace(/\s+/g, ''));
  assert.equal(await txt(2), '3i7Am78beats', 'one Am7 across bars 3-4');
  assert.equal(await txt(12), '14Vsus4Esus42beats');
  assert.equal(await txt(13), '14.3V7E72beats');
  assert.equal(await txt(14), '15i7Am76beats');
  assert.equal(await txt(15), '16.3♭ii°7B♭°72beats');
  assert.equal(
    await page.getAttribute('#pprow .pc[data-k="6"]', 'aria-label'),
    'Chord 7 of 16: VImaj7, Fmaj7, 4 beats, bar 8. Notes F A C E',
  );
  assert.match(await page.getAttribute('#pprow .pc[data-k="2"]', 'aria-label'), /bars 3 to 4/);
  await page.click('#pprow .pc[data-k="6"]');
  assert.equal(await page.innerText('#pppos'), 'Start at bar 8');
  await page.click('#play');
  await pos(page, /^Bar 8\/16 · Beat 2$/);
  assert.deepEqual(await pcOn(page), [6]);
  assert.deepEqual(await pcNext(page), [7]);
  for (const to of ['pmedit', 'pmprac']) {
    await page.click('#' + to);
    assert.ok(await playing(page));
  }
  await pos(page, /^Bar 9\/16/);
  assert.deepEqual(await pcOn(page), [7]);
  await page.click('#play');
  const c = await clicks(page);
  assert.ok(c.length >= 5);
  for (let i = 1; i < c.length; i++)
    assert.ok(Math.abs(c[i] - c[i - 1] - 0.3) < 0.001, `beats stay 300 ms apart across the switches (${i})`);
  assert.deepEqual(await pcOn(page), [7], 'Stop selects the chord that was playing');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('switching during the count-in and across a held chord keeps the cursor and the beat', async () => {
  const ctx = await seeded(acceptState({ pbpm: 200, pcount: true }));
  const { page, errors } = await openPage(ctx);
  await page.click('#pprow .pc[data-k="2"]'); // Am7, eight beats over bars 3 and 4
  await page.click('#play');
  await pos(page, /^Count-in 2\/4$/);
  assert.deepEqual(await pcOn(page), []);
  assert.deepEqual(await pcNext(page), [2], 'the count-in shows where Play starts');
  await page.click('#pmedit');
  await page.click('#pmprac');
  assert.ok(await playing(page));
  await pos(page, /^Bar 4\/16 · Beat 1$/);
  assert.deepEqual(await pcOn(page), [2], 'bar 4 holds Am7: the same chord');
  await page.click('#pmedit');
  await page.click('#pmprac');
  assert.deepEqual(await pcOn(page), [2]);
  await pos(page, /^Bar 5\/16/);
  assert.deepEqual(await pcOn(page), [3]);
  await page.click('#play');
  const c = await clicks(page);
  assert.ok(c.length >= 12);
  for (let i = 1; i < c.length; i++)
    assert.ok(Math.abs(c[i] - c[i - 1] - 0.3) < 0.001, `count-in and chart stay 300 ms apart (${i})`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the next chord follows the Next chord setting; none after the last without loop', async () => {
  const ctx = await seeded(acceptState({ pbpm: 200, ploop: false }));
  const { page, errors } = await openPage(ctx);
  const dashed = () => page.locator('#neck circle[r="17.5"][stroke-dasharray]').count();
  assert.deepEqual(await pcNext(page), [1]);
  await page.click('#pnext'); // Next chord off: no advance emphasis, in the strip or on the neck
  assert.deepEqual(await pcNext(page), []);
  assert.equal(await dashed(), 0);
  assert.match(await page.innerText('#pprow .pc[data-k="1"]'), /E7/, 'the chord names stay');
  await page.click('#pnext');
  await page.click('#pprow .pc[data-k="15"]');
  assert.deepEqual(await pcNext(page), [], 'the last chord, no loop: nothing follows');
  assert.equal(await dashed(), 0, 'and no dashed rings on the neck');
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 5000,
  });
  assert.deepEqual(await pcOn(page), [15], 'the chart ended: the selection stays where Play started');
  await page.click('#loop');
  assert.deepEqual(await pcNext(page), [0]);
  assert.ok((await dashed()) > 0, 'with loop the first chord shows as the next one on the neck too');
  await page.click('#pnext');
  assert.deepEqual(await pcNext(page), [], 'with loop but Next chord off: no preview');
  await page.click('#pnext');
  await page.click('#play');
  await pos(page, /^Bar 1\/16/);
  assert.deepEqual(await pcOn(page), [0]);
  assert.deepEqual(await pcNext(page), [1]);
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Practice strip: 32 bars in one row; arrow keys select and sound; only sideways browsing stops following', async () => {
  const chips = M.chartChips(Array(8).fill('C | G | Am | F').join(' | '), 4, 0, 'maj');
  const ctx = await seeded(
    { view: 'prog', t: 0, sc: 'maj', bpb: 4, pbpm: 220, pcount: false, pback: false, chips, psel: null },
    { viewport: { width: 1280, height: 800 } },
  );
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.innerText('#pppick .mk-mval'), 'Chord chart');
  assert.equal(await page.innerText('#pppos'), '32 bars · 4/4');
  const h = await page.evaluate(() => document.getElementById('prac').getBoundingClientRect().height);
  assert.ok(h <= 64, `32 bars keep the row at most 64 px tall, got ${h}`);
  await page.focus('#pprow .pc[data-k="0"]');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await pcOn(page), [1]);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.k), '1');
  // stopped, each move sounds the chord as a tap does: G, bass and three chord tones
  await page.waitForFunction(() => window.__osc.filter(x => x.type === 'triangle').length >= 4);
  assert.equal(await triangles(page), 4);
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await pcOn(page), [0]);
  assert.equal(await triangles(page), 8);
  await page.keyboard.press('ArrowLeft'); // already at the first chord: nothing moves, nothing sounds
  assert.equal(await triangles(page), 8);
  await page.keyboard.press('End');
  assert.deepEqual(await pcOn(page), [31]);
  assert.equal(await triangles(page), 12);
  await page.waitForFunction(() => document.getElementById('ppscroll').scrollLeft > 0);
  await page.keyboard.press('Home');
  assert.deepEqual(await pcOn(page), [0]);
  await page.waitForFunction(() => document.getElementById('ppscroll').scrollLeft < 1);
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'only the strip scrolls');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'arrow keys never start playback');
  const follow = () => page.getAttribute('#ppfollow', 'aria-pressed');
  await page.click('#play');
  await pos(page, /^Bar 1\/32/);
  assert.equal(await follow(), 'true');
  // vertical scrolling over the strip, and a tap on a chord, leave following on (and the tap changes nothing)
  await page.dispatchEvent('#ppscroll', 'wheel', { deltaY: 300 });
  assert.equal(await follow(), 'true');
  const heard = await triangles(page),
    on = await pcOn(page);
  await page.click('#pprow .pc[data-k="20"]');
  assert.equal(await follow(), 'true');
  assert.notDeepEqual(await pcOn(page), [20], 'a tap while playing moves nothing');
  assert.ok((await pcOn(page))[0] - on[0] <= 1);
  assert.equal(await triangles(page), heard, 'no audition (the backing is off here)');
  // a sideways swipe stops it; the strip then stays where it was put
  await page.dispatchEvent('#ppscroll', 'wheel', { deltaX: 200 });
  assert.equal(await follow(), 'false');
  await page.evaluate(() => (document.getElementById('ppscroll').scrollLeft = 5000));
  const away = await scrollLeft(page);
  await pos(page, /^Bar 3\/32/);
  assert.equal(await scrollLeft(page), away, 'not following: the strip stays where it was scrolled');
  await page.click('#ppfollow');
  assert.equal(await follow(), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ppfollow', 'focus stays where it was');
  await page.waitForFunction(v => document.getElementById('ppscroll').scrollLeft < v, away);
  // the arrow keys in the strip are browsing too, when they move the strip: End goes to the last chord, out of view
  await page.focus('#pprow .pc[data-k="1"]');
  await page.keyboard.press('End');
  assert.equal(await follow(), 'false');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Follow stays on when sideways browsing cannot move the strip: at either end, or when every chord fits', async () => {
  const ctx = await seeded(acceptState({ pbpm: 60, pback: false }), { viewport: { width: 1152, height: 800 } });
  const { page, errors } = await openPage(ctx);
  const follow = () => page.getAttribute('#ppfollow', 'aria-pressed');
  const wheel = d => page.dispatchEvent('#ppscroll', 'wheel', d);
  const room = () =>
    page.evaluate(() => {
      const sc = document.getElementById('ppscroll');
      return { left: sc.scrollLeft, right: sc.scrollWidth - sc.clientWidth - sc.scrollLeft };
    });
  // the reviewer's case: G7 (bar 6) at 1152 px, the strip at its start; towards earlier chords nothing can move
  await page.click('#pprow .pc[data-k="4"]');
  assert.ok((await room()).right > 1, 'the acceptance chart does not fit at 1152 px');
  await page.evaluate(() => (document.getElementById('ppscroll').scrollLeft = 0));
  await page.click('#play');
  await pos(page, /^Bar 6\/16/);
  assert.equal((await room()).left, 0);
  await wheel({ deltaX: -200 });
  await wheel({ deltaY: -200, shiftKey: true });
  await page.focus('#pprow .pc[data-k="4"]');
  await page.keyboard.press('ArrowLeft'); // Dm7 is in view: the strip does not move
  assert.equal(await follow(), 'true', 'at the start, browsing towards the start moves nothing');
  assert.equal((await room()).left, 0);
  // towards later chords it can move: that is browsing
  await wheel({ deltaX: 200 });
  assert.equal(await follow(), 'false');
  await page.click('#play');
  // the other end: from the last chord, the strip scrolled to its end
  await page.click('#pprow .pc[data-k="15"]');
  await page.evaluate(() => {
    const sc = document.getElementById('ppscroll');
    sc.scrollLeft = sc.scrollWidth;
  });
  assert.ok((await room()).right < 1);
  await page.click('#play');
  await pos(page, /^Bar 16\/16/);
  await wheel({ deltaX: 200 });
  await wheel({ deltaY: 200, shiftKey: true });
  assert.equal(await follow(), 'true', 'at the end, browsing towards the end moves nothing');
  await wheel({ deltaX: -200 });
  assert.equal(await follow(), 'false', 'towards the start it can move');
  await page.click('#play');
  await ctx.close();
  // a chart that fits: no way moves the strip, so nothing stops following
  const ctx2 = await seeded(
    {
      view: 'prog',
      t: 9,
      sc: 'maj',
      bpb: 4,
      pbpm: 60,
      pcount: false,
      pback: false,
      psel: null,
      pview: 'practice',
      chips: M.chartChips(CANON_CHART, 4, 9, 'maj'),
    },
    { viewport: { width: 1440, height: 900 } },
  );
  const p2 = (await openPage(ctx2)).page;
  assert.ok(
    await p2.evaluate(() => {
      const sc = document.getElementById('ppscroll');
      return sc.scrollWidth <= sc.clientWidth;
    }),
    'Christmas Canon fits at 1440 px',
  );
  await p2.click('#play');
  for (const d of [{ deltaX: 200 }, { deltaX: -200 }, { deltaY: 200, shiftKey: true }])
    await p2.dispatchEvent('#ppscroll', 'wheel', d);
  await p2.focus('#pprow .pc[data-k="3"]');
  await p2.keyboard.press('End');
  await p2.keyboard.press('Home');
  assert.equal(await p2.getAttribute('#ppfollow', 'aria-pressed'), 'true');
  await p2.click('#play');
  assert.deepEqual(errors, []);
  await ctx2.close();
});

test('Box and its shape arrows: playback goes on in Progression and Diagonal run, stops in Neck map', async () => {
  const ctx = await seeded(acceptState({ pbox: false, pback: false, pbpm: 120 }));
  const { page, errors } = await openPage(ctx);
  await page.click('#play');
  await pos(page, /^Bar 1\/16/);
  await page.click('#boxsw');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'true');
  await page.click('#cgnext');
  assert.ok(await playing(page), 'Progression: Box on and ▶ keep playing');
  assert.ok(await page.isVisible('#boxshape'));
  await page.click('#boxsw');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'false');
  assert.ok(await playing(page), 'Box off keeps playing');
  await pos(page, /^Bar 2\/16/);
  await page.click('#play');
  await goView(page, 'run');
  await page.click('#play');
  await page.click('#boxsw');
  await page.click('#cgnext');
  await page.click('#boxsw');
  assert.ok(await playing(page), 'Diagonal run: the box only draws');
  await page.click('#play');
  await goView(page, 'map');
  await page.click('#boxsw');
  await page.click('#play');
  await page.click('#boxsw');
  assert.ok(!(await playing(page)), 'Neck map: Play plays the box, so Box stops it');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the screen stays on while something plays (wake lock), and is let go when it stops', async () => {
  const ctx = await seeded(acceptState({ pback: false, pbpm: 200 }));
  await ctx.addInitScript(() => {
    window.__wl = [];
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: async () => {
          window.__wl.push('on');
          const t = new EventTarget();
          t.release = async () => {
            window.__wl.push('off');
            t.dispatchEvent(new Event('release'));
          };
          return t;
        },
      },
    });
  });
  const { page, errors } = await openPage(ctx);
  const wl = () => page.evaluate(() => window.__wl.join(' '));
  assert.equal(await wl(), '');
  await page.click('#play');
  await page.waitForFunction(() => window.__wl.length === 1);
  await page.click('#pmedit');
  await page.click('#pmprac');
  assert.equal(await wl(), 'on', 'switching modes keeps it');
  await page.click('#play');
  await page.waitForFunction(() => window.__wl.length === 2);
  assert.equal(await wl(), 'on off');
  await goView(page, 'run');
  await page.click('#play');
  await page.waitForFunction(() => window.__wl.length === 3);
  await page.click('#play');
  await page.waitForFunction(() => window.__wl.length === 4);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Practice: the chart name opens the presets; picking one loads it and stays in Practice', async () => {
  const ctx = await seeded(acceptState({ pback: false }), { viewport: { width: 390, height: 844 }, hasTouch: true });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.innerText('#pppick .mk-mval'), 'Chord chart');
  assert.equal(await page.getAttribute('#pppick button', 'aria-haspopup'), 'listbox');
  const h = await page.evaluate(() => document.querySelector('#pppick button').getBoundingClientRect().height);
  assert.ok(h >= 40, `the name is a button big enough to tap, got ${h}`);
  await page.tap('#pppick button');
  const opts = await page.$$eval('#pppick [role=option]', o => o.map(x => x.textContent));
  assert.ok(opts.includes('Minor blues'), opts.join());
  assert.ok(!opts.some(x => /Save as|Delete/.test(x)), 'Save as… and Delete stay in Edit');
  await page.tap('#pppick [role=option][data-v="b:mblues"]');
  assert.equal(await page.innerText('#pppick .mk-mval'), 'Minor blues');
  assert.equal(await mode(page), 'practice');
  assert.equal(await page.locator('#pprow .pc').count(), 12);
  assert.equal(await page.innerText('#pchart .pch > span'), '12 bars · 4/4');
  // the same preset in Edit
  await editChart(page);
  assert.equal(await page.innerText('#preset .mk-mval'), 'Minor blues');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('touch: a sideways drag on the strip stops following, a tap or a vertical drag does not', async () => {
  const ctx = await seeded(acceptState({ pbpm: 60 }), {
    viewport: { width: 768, height: 1024 },
    hasTouch: true,
    isMobile: true,
  });
  const { page, errors } = await openPage(ctx);
  const r = await page.locator('#ppscroll').boundingBox(),
    x = r.x + r.width / 2,
    y = r.y + 28;
  const drag = (dx, dy) => finger(page, line([x, y], [x + dx, y + dy]));
  const follow = () => page.getAttribute('#ppfollow', 'aria-pressed');
  await page.tap('#play');
  assert.equal(await follow(), 'true');
  await page.touchscreen.tap(x, y);
  await drag(4, 60);
  assert.equal(await follow(), 'true', 'a tap and a vertical drag leave it on');
  await drag(80, 6);
  assert.equal(await follow(), 'true', 'at the start, a drag towards earlier chords moves nothing');
  await drag(-80, 6);
  assert.equal(await follow(), 'false');
  await page.tap('#ppfollow');
  assert.equal(await follow(), 'true');
  await page.tap('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the selected chord stays in view when the window narrows, and back from Edit', async () => {
  const ctx = await seeded(acceptState(), { viewport: { width: 1920, height: 900 } });
  const { page, errors } = await openPage(ctx);
  await page.click('#pprow .pc[data-k="15"]');
  assert.ok(await inView(page, 15));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForFunction(() => {
    const sc = document.getElementById('ppscroll').getBoundingClientRect(),
      c = document.querySelector('#pprow .pc[data-k="15"]').getBoundingClientRect();
    return c.right <= sc.right + 1 && c.left >= sc.left - 1;
  });
  await page.click('#pmedit');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.click('#pmprac');
  await page.waitForFunction(() => {
    const sc = document.getElementById('ppscroll').getBoundingClientRect(),
      c = document.querySelector('#pprow .pc[data-k="15"]').getBoundingClientRect();
    return c.right <= sc.right + 1 && c.left >= sc.left - 1;
  });
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('reduced motion: the strip jumps instead of gliding; a long name is cut before the position', async () => {
  const long = 'A very long preset name for a practice chart that never ends';
  const ctx = await seeded(
    acceptState({ presets: [{ name: long, chips: [], bpb: 4, bpm: 90, t: 9, sc: 'min' }], psel: 0 }),
    { viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' },
  );
  const { page, errors } = await openPage(ctx);
  await page.focus('#pprow .pc[data-k="0"]');
  await page.keyboard.press('End');
  const end = await page.evaluate(() => {
    const sc = document.getElementById('ppscroll');
    return sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 1;
  });
  assert.ok(end, 'at once, with no smooth scrolling');
  const m = await page.evaluate(() => {
    const n = document.querySelector('#pppick .mk-mval'),
      p = document.getElementById('pppos');
    return { cut: n.scrollWidth > n.clientWidth, pos: p.scrollWidth <= p.clientWidth + 1 };
  });
  assert.ok(m.cut, 'the name is cut');
  assert.ok(m.pos, 'the position is whole');
  assert.ok(await page.isVisible('#pppick .mk-mark'), 'the modified mark stays');
  assert.equal(await page.getAttribute('#pppick button', 'aria-label'), `Preset: ${long} (modified)`);
  assert.ok(
    (await page.getAttribute('#pppick button', 'data-tip')).startsWith(long + '. '),
    'the whole name is in the tooltip',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('an empty chart opens in Edit and says why Practice waits; text with an error keeps Edit and the draft', async () => {
  const ctx = await seeded({ view: 'prog', chips: [], pview: 'practice' });
  const { page, errors } = await openPage(ctx);
  assert.equal(await mode(page), 'edit');
  assert.ok(await page.isVisible('#bars'));
  assert.equal(await page.getAttribute('#pmprac', 'aria-disabled'), 'true');
  await page.click('#pmprac', { force: true }); // aria-disabled: still focusable and clickable, to say why
  assert.equal(await mode(page), 'edit');
  assert.match(await page.innerText('#perr'), /Add a chord to practise/);
  await page.click('#chipadd');
  assert.ok(await page.isVisible('#chipedit'), 'the first chord opens in the editor, which stays');
  assert.equal(await page.getAttribute('#pmprac', 'aria-disabled'), null);
  await fillChart(page, 'A | Hm');
  await page.click('#pmprac');
  assert.equal(await mode(page), 'edit');
  assert.ok(await page.isVisible('#bars'));
  assert.equal(await page.inputValue('#chart'), 'A | Hm', 'the draft is kept as typed');
  assert.match(await page.innerText('#perr'), /has an error.*Hm/s);
  await fillChart(page, 'A |');
  await page.click('#pmprac');
  assert.equal(await mode(page), 'practice');
  assert.equal(await page.locator('#pprow .pc').count(), 1);
  assert.equal(await page.innerText('#pppos'), 'One bar · 4/4');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Practice and Edit at 620 px: the switch keeps its labels and place, nothing overflows', async () => {
  const ctx = await browser.newContext({ viewport: { width: 620, height: 844 } });
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog', { practice: true });
  const sw = await switchRects(page);
  const m = await page.evaluate(() => {
    const sc = document.getElementById('ppscroll');
    return {
      page: document.documentElement.scrollWidth,
      strip: sc.scrollWidth > sc.clientWidth,
      cell: document.querySelector('#pprow .pc').getBoundingClientRect().height,
    };
  });
  assert.ok(m.page <= 620, `page width ${m.page}`);
  assert.ok(m.strip, 'the chords scroll sideways');
  assert.ok(m.cell >= 44, 'touch targets at least 44 px');
  assert.deepEqual(await page.$$eval('#pmsw button', b => b.map(x => x.innerText)), ['Practice', 'Edit']);
  await page.click('#pmedit');
  sameRects(sw, await switchRects(page), '620 px');
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 620);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Phone layouts (brief 02A): Neck map, One string, Diagonal run ----------
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const near = (a, b, d, msg) => assert.ok(Math.abs(a - b) <= d, `${msg}: ${a} (expected ${b} ± ${d})`);
// A sideways pan of the neck by the player (the wheel over the neck, as a trackpad swipe would).
const panNeck = async (page, dx) => {
  const r = await page.locator('.neckwrap').boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + 80);
  await page.mouse.wheel(dx, 0);
  await page.waitForTimeout(250);
};
const rotate = async (page, w, h) => {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(250);
};

test('phone, Neck map: the box is centred, a pan survives relabelling and rotation, far boxes get Show box 1 and 2', async () => {
  const ctx = await seeded({ view: 'map', t: 9, sc: 'mpent', mbox: true, cg: 2, lab: 'n' }, PHONE);
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('cmp-p')), true);
  // E shape at frets 5–8 (from 4 to 8 on the neck): centred
  near(await midFret(page), 6, 0.3, 'E box centred');
  const [a, b] = await visFrets(page);
  assert.ok(b - a < 10, `readable: ${b - a} frets in view`);
  // on a phone the ear moves the box (no ◀ ▶ in the toolbar)
  assert.equal(await page.isVisible('#cgnext'), false);
  await page.focus('#bxe1');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  near(await midFret(page), 8, 0.3, 'D box (7–10) centred after moving the ear');
  // the player's pan stays through relabelling and rotation
  await panNeck(page, 260);
  const m = await midFret(page);
  assert.ok(m > 10, 'panned away');
  await choose(page, 'labsel', 'd');
  near(await midFret(page), m, 0.05, 'relabelling keeps the pan');
  await rotate(page, 844, 390);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('cmp-l')), true);
  await rotate(page, 390, 844);
  near(await midFret(page), m, 0.05, 'rotation keeps the pan');
  // Chords: one menu in the toolbar, the chord shown on it, and cleared
  assert.ok(await page.isVisible('#chordsel'));
  await page.click('#chordsel .mk-mbtn');
  await page.click('#chordsel [role=option][data-v="0"]');
  assert.equal((await saved(page)).chord, 0);
  assert.match(await page.textContent('#chordsel .mk-mbtn'), /Chord A/);
  near(await midFret(page), m, 0.05, 'a chord keeps the pan');
  await page.click('#chordx');
  assert.equal((await saved(page)).chord, -1);
  assert.equal(await page.isVisible('#chordx'), false);
  // two boxes that cannot be framed together: box 1 shown, and a jump to each
  assert.equal(await page.isVisible('#bxgo1'), false);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fretnav.v1'));
    localStorage.setItem('fretnav.v1', JSON.stringify({ ...s, cg: 2, cgd: 3 }));
  });
  await page.reload();
  await page.waitForTimeout(200);
  near(await midFret(page), 6, 0.3, 'box 1 (E 5–8) shown');
  // on a phone the ears move the boxes: the toolbar keeps only the second box's remove button, on Box's row
  for (const id of ['cgprev', 'cgnext', 'cgp1', 'cgp2']) assert.equal(await page.isVisible('#' + id), false, id);
  assert.ok(await page.isVisible('#cgx2'));
  const top = id => page.evaluate(i => Math.round(document.getElementById(i).getBoundingClientRect().top), id);
  assert.equal(await top('cgx2'), await top('boxsw'));
  assert.equal(await top('chordsel'), await top('boxsw'));
  // Show box 2 at the right edge of the neck (box 1 is in view: no button for it)
  assert.equal(await page.isVisible('#bxgo1'), false);
  assert.ok(await page.isVisible('#bxgo2'));
  assert.equal(await page.getAttribute('#bxgo2', 'data-side'), 'r');
  const nk = await page.locator('.neckwrap').boundingBox(),
    gb = await page.locator('#bxgo2').boundingBox();
  assert.ok(gb.y > nk.y && gb.y < nk.y + nk.height, 'on the neck, at its bottom edge');
  assert.ok(gb.x + gb.width > nk.x + nk.width - 20, 'at its right edge');
  await page.click('#bxgo2');
  near(await midFret(page), 13, 0.3, 'Show box 2: A 12–15');
  await page.waitForTimeout(100);
  assert.equal(await page.isVisible('#bxgo2'), false);
  assert.equal(await page.getAttribute('#bxgo1', 'data-side'), 'l');
  await page.click('#bxgo1');
  near(await midFret(page), 6, 0.3, 'Show box 1');
  assert.deepEqual([(await saved(page)).cg, (await saved(page)).cgd], [2, 3], 'the pair is unchanged');
  // Box off keeps the region; no chart controls in Neck map
  await page.click('#bxgo2');
  await page.click('#boxsw');
  near(await midFret(page), 13, 0.3, 'box off keeps the region');
  assert.equal(await page.isVisible('#stripwrap'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, One string: six labelled strings in one row; the frets in view stay when the string changes', async () => {
  const ctx = await seeded({ view: 'one', t: 9, sc: 'maj', str: 5 }, PHONE);
  const { page, errors } = await openPage(ctx);
  const labels = await page.$$eval('#str button', bs => bs.map(b => b.textContent));
  assert.deepEqual(labels, ['6 · E', '5 · A', '4 · D', '3 · G', '2 · B', '1 · e']);
  const ys = await page.$$eval('#str button', bs => bs.map(b => Math.round(b.getBoundingClientRect().y)));
  assert.equal(new Set(ys).size, 1, 'one row');
  for (const b of await page.$$('#str button')) {
    const r = await b.boundingBox();
    assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= 390, 'each string 44 px tall, on screen');
  }
  near((await visFrets(page))[0], -1.5, 0.2, 'starts at the nut');
  await panNeck(page, 330);
  const v = await visFrets(page);
  assert.ok(v[0] > 5 && v[1] > 12, `frets 7–12 in view: ${v}`);
  await page.click('#str button[data-v="1"]');
  assert.deepEqual(await visFrets(page), v, 'B string: same frets');
  await page.click('#str button[data-v="0"]');
  assert.deepEqual(await visFrets(page), v, 'high e: same frets');
  // the keyboard shortcut (an external keyboard) does the same
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('3');
  assert.equal((await saved(page)).str, 2);
  assert.deepEqual(await visFrets(page), v, 'key 3: same frets');
  await rotate(page, 844, 390);
  await rotate(page, 390, 844);
  near((await visFrets(page))[0], v[0], 0.05, 'rotation keeps the frets');
  // a tap on a note sounds it (no pan)
  await page.locator('#neck g[data-s="2"][data-f="9"]').click();
  await page.waitForFunction(() => window.__osc.length > 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, Diagonal run: a long run starts at its first note, Follow keeps it in view in steps, a pan holds it', async () => {
  const ctx = await seeded({ view: 'run', t: 9, sc: 'maj', rdir: 'down', rstyle: 'oct', start: 0, bpm: 200 }, PHONE);
  const { page, errors } = await openPage(ctx);
  const path = await page.evaluate(() => {
    const s = {
      t: 9,
      sc: 'maj',
      view: 'run',
      rstyle: 'oct',
      rdir: 'down',
      b3: 'root',
      b3dn: null,
      nps: 'auto',
      start: 0,
    };
    return window.__fn.seqFor(s, window.__fn.model(s));
  });
  const f0 = path[0][1];
  let [a, b] = await visFrets(page);
  assert.ok(a < f0 - 1 && f0 <= b, `the first note (fret ${f0}) in view: ${a}–${b}`);
  assert.ok(b - f0 < 3, `going down: the room is ahead (towards the nut): ${a}–${b}, ${f0}`);
  assert.ok(await page.isVisible('#follow'));
  assert.ok(await page.isVisible('#rhome'));
  assert.equal(await page.getAttribute('#follow', 'aria-pressed'), 'true');
  // the playback bar at the bottom, within the thumb's reach
  const pb = await page.locator('#play').boundingBox();
  assert.ok(pb.y > 844 * 0.8 && pb.y + pb.height <= 844, `Play at the bottom: ${pb.y}`);
  // Play: the neck follows in a few steps, not on every note
  const lefts = [];
  await page.exposeFunction('__left', x => lefts.push(x));
  await page.evaluate(() => {
    const w = document.querySelector('.neckwrap');
    w.addEventListener('scrollend', () => window.__left(Math.round(w.scrollLeft)));
  });
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play', null, {
    timeout: 20000,
  });
  const notes = await page.evaluate(() => window.__notes);
  const OPEN = [64, 59, 55, 50, 45, 40];
  assert.deepEqual(
    notes,
    path.map(n => OPEN[n[0]] + n[1]),
    'the same notes as on a desktop',
  );
  assert.ok(lefts.length >= 1 && lefts.length <= notes.length / 4, `followed in steps: ${lefts.length} moves`);
  [a, b] = await visFrets(page);
  const last = path[path.length - 1][1];
  assert.ok(a <= last && last <= b, 'the last note in view');
  // Back to the start
  await page.click('#rhome');
  [a, b] = await visFrets(page);
  assert.ok(a < f0 && f0 <= b, 'back at the start');
  // a pan while it plays holds following until Follow is pressed (looped, so it keeps playing)
  const n0 = notes.length;
  await page.click('#loop');
  await page.click('#play');
  await page.waitForFunction(n => window.__notes.length > n + 4, n0);
  await panNeck(page, 400);
  assert.equal(await page.getAttribute('#follow', 'aria-pressed'), 'false', 'held');
  assert.match(await page.getAttribute('#follow', 'aria-label'), /paused/);
  const held = await visFrets(page);
  await page.waitForTimeout(600);
  assert.deepEqual(await visFrets(page), held, 'the neck stays where the player put it');
  await page.click('#follow');
  assert.equal(await page.getAttribute('#follow', 'aria-pressed'), 'true');
  // rotation while it plays: playback goes on
  await rotate(page, 844, 390);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await rotate(page, 390, 844);
  await page.click('#play');
  // pick mode: a bar says what to do, with Cancel
  await page.click('#pick');
  assert.ok(await page.isVisible('#pickbar'));
  assert.match(await page.textContent('#pickbar'), /Tap a ringed root/);
  assert.equal(await page.isVisible('#rhome'), false);
  await page.click('#pickcancel');
  assert.equal(await page.isVisible('#pickbar'), false);
  assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'false');
  assert.equal((await saved(page)).start, 0, 'Cancel moves no pin');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone landscape: all six strings and the fret numbers on the first screen; desktop has none of the phone controls', async () => {
  for (const [w, h] of [
    [667, 375],
    [844, 390],
    [852, 283], // an iPhone 16 in Safari with its address bar and tabs (Maciej, 21 Dec 2026): the header scrolls away
  ])
    for (const view of ['map', 'one', 'run']) {
      // two boxes and Chords: the toolbar on two rows
      const ctx = await seeded(
        { view, mbox: true, rbox: true, cg: 1, cgd: 3 },
        { viewport: { width: w, height: h }, hasTouch: true },
      );
      const { page, errors } = await openPage(ctx);
      const r = await page.locator('#neck').boundingBox();
      assert.ok(r.y + r.height <= h + 1, `${w}×${h} ${view}: the neck ends at ${r.y + r.height}`);
      assert.ok(await page.isVisible('#play'), `${w}×${h} ${view}: Play on the first screen`);
      const p = await page.locator('#play').boundingBox();
      assert.ok(p.y >= 0 && p.y + p.height <= h, `${w}×${h} ${view}: Play in view`);
      assert.ok(r.y >= 0, `${w}×${h} ${view}: the top string in view`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  for (const v of ['map', 'one', 'run']) {
    await goView(page, v);
    if (v === 'map' && (await page.getAttribute('#boxsw', 'aria-pressed')) === 'false') await page.click('#boxsw');
    for (const id of ['sums', 'chordsel', 'follow', 'rhome', 'bxgo1', 'pickbar'])
      assert.equal(await page.isVisible('#' + id), false, `desktop ${v}: no #${id}`);
    assert.equal(
      await page.evaluate(() => document.querySelector('.neckwrap').scrollWidth),
      await page.evaluate(() => document.querySelector('.neckwrap').clientWidth),
      `desktop ${v}: the whole neck`,
    );
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Stage 02A review (21 Dec 2026): the five cases of the mobile QA ----------
// WCAG contrast of two computed rgb() colours.
const contrast = (a, b) => {
  const lum = c => {
    const [r, g, bl] = c
      .match(/\d+(\.\d+)?/g)
      .slice(0, 3)
      .map(v => {
        v = +v / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
// The topmost element at the centre of a note's dot, and whether it is that note.
const hitNote = (page, s, f) =>
  page.evaluate(
    ([s, f]) => {
      const g = document.querySelector(`#neck g[data-s="${s}"][data-f="${f}"]`);
      if (!g) return null;
      const r = g.querySelector('circle').getBoundingClientRect(),
        x = r.left + r.width / 2,
        y = r.top + r.height / 2,
        top = document.elementFromPoint(x, y);
      return {
        x,
        y,
        inView: x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight,
        self: !!top && g.contains(top),
        on: top ? top.id || top.closest('[id]')?.id || top.tagName : null,
      };
    },
    [s, f],
  );

test('phone review 1 and 4: the pick bar is readable, and a root to pick is never under the bottom bar', async () => {
  for (const [w, h, s, lang, theme] of [
    [390, 650, { rdir: 'up', rstyle: 'oct' }, 'en', 'dark'],
    [343, 550, { rdir: 'both', rstyle: 'free', nps: 0 }, 'en', 'light'],
    [320, 480, { rdir: 'both', rstyle: 'free', nps: 0 }, 'fr', 'dark'],
    [375, 598, { rdir: 'up', rstyle: 'oct' }, 'fr', 'light'],
    [343, 550, { t: 9, rdir: 'both', rstyle: 'free', nps: 0 }, 'en', 'dark'], // A major, the retest's case
    // long interval summaries wrap the header and push the neck down
    [375, 598, { nn: 'solf', lab: 'b', rdir: 'both', rstyle: 'free', nps: 0 }, 'fr', 'light'],
    [375, 598, { nn: 'solf', lab: 'b', rdir: 'up', rstyle: 'oct' }, 'fr', 'dark'],
  ]) {
    const ctx = await seeded(
      { view: 'run', t: 0, sc: 'maj', lab: 'n', rbox: false, lang, theme, ...s },
      { viewport: { width: w, height: h }, hasTouch: true, isMobile: true },
    );
    const { page, errors } = await openPage(ctx);
    await page.click('#pick');
    await page.waitForTimeout(300);
    const c = await page.evaluate(() => {
      const t = getComputedStyle(document.getElementById('pickbartxt')),
        b = getComputedStyle(document.getElementById('pickbar'));
      return { fg: t.color, bg: b.backgroundColor, text: document.getElementById('pickbartxt').textContent };
    });
    assert.ok(c.text.length > 10, 'an instruction');
    assert.ok(contrast(c.fg, c.bg) >= 4.5, `${w}×${h} ${theme}: contrast ${contrast(c.fg, c.bg).toFixed(2)}`);
    assert.equal(await page.isVisible('.legend .pickmsg'), false, 'no second instruction under the neck');
    // at least one ringed root whole in view, 8 px or more above the bottom bar, and the topmost thing at its centre
    // and at four points just inside its ring
    const whole = await page.evaluate(() => {
      const d = document.getElementById('tbdock'),
        bar = d.getClientRects().length ? d.getBoundingClientRect().top : innerHeight,
        ok = [];
      for (const g of document.querySelectorAll('#neck g[data-pick]')) {
        const r = g.querySelector('.pickring').getBoundingClientRect();
        // 8 px clear of the bar, the ring's drawn line (half of it outside the circle) included
        const line = (1.25 * document.getElementById('neck').getBoundingClientRect().width) / 1240;
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom + line > bar - 8 + 0.01) continue;
        const cx = r.left + r.width / 2,
          cy = r.top + r.height / 2,
          pts = [
            [cx, cy],
            [cx, r.top + 3],
            [cx, r.bottom - 3],
            [r.left + 3, cy],
            [r.right - 3, cy],
          ];
        if (pts.every(([x, y]) => g.contains(document.elementFromPoint(x, y)))) ok.push([cx, cy, r.bottom, bar]);
      }
      return ok;
    });
    assert.ok(whole.length >= 1, `${w}×${h}: a whole root ring can be tapped`);
    const pb = await page.locator('#pickbar').boundingBox(),
      cancel = await page.locator('#pickcancel').boundingBox();
    assert.ok(pb.y + pb.height > 0 && cancel.y >= 0, 'the pick bar and Cancel in view');
    // a finger tap on that root sets the start and ends pick mode
    await page.touchscreen.tap(whole[0][0], whole[0][1]);
    await page.waitForTimeout(150);
    assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'false');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phone review 2: a change of height alone fits the neck again, by any path, unless the page was moved', async () => {
  const bottoms = async page =>
    page.evaluate(() => {
      const n = document.getElementById('neck').getBoundingClientRect(),
        p = document.getElementById('play').getBoundingClientRect();
      return {
        neck: Math.round(n.bottom),
        top: Math.round(n.top),
        play: p.top >= 0 && p.bottom <= innerHeight,
        h: innerHeight,
      };
    });
  for (const s of [
    { view: 'one', str: 4 },
    { view: 'map', mbox: true, cg: 3, cgd: 2 },
    { view: 'run', rdir: 'both', rstyle: 'free' },
  ]) {
    const ctx = await seeded(
      { t: 9, sc: 'maj', lab: 'n', ...s },
      { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
    );
    const { page, errors } = await openPage(ctx);
    await page.waitForTimeout(200);
    await rotate(page, 844, 281); // the browser's bars: height only
    await page.waitForTimeout(500);
    const a = await bottoms(page);
    assert.ok(a.neck <= a.h && a.top >= 0 && a.play, `${s.view}, height only: ${JSON.stringify(a)}`);
    // back, and the same final size from portrait
    await rotate(page, 844, 390);
    await page.waitForTimeout(500);
    await rotate(page, 390, 844);
    await page.waitForTimeout(300);
    await rotate(page, 844, 281);
    await page.waitForTimeout(500);
    const b = await bottoms(page);
    assert.ok(b.neck <= b.h && b.top >= 0 && b.play, `${s.view}, from portrait: ${JSON.stringify(b)}`);
    const wa = await page.evaluate(() => document.getElementById('neck').getBoundingClientRect().width);
    // the player scrolls up to the header: bars showing again do not pull the page back
    await page.mouse.move(400, 100);
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => scrollY);
    await rotate(page, 844, 300);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => scrollY), y0, `${s.view}: the page stays where the player put it`);
    assert.ok(wa > 600, 'a neck');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phone review 3: a tap on a note under a box ear plays that note, the Show box buttons cover no note', async () => {
  const ctx = await seeded(
    { view: 'map', t: 9, sc: 'mpent', mbox: true, cg: 2, lab: 'n' },
    { viewport: { width: 390, height: 650 }, hasTouch: true, isMobile: true },
  );
  const { page, errors } = await openPage(ctx);
  await page.waitForTimeout(200);
  const tapNote = async (s, f) => {
    const r = await hitNote(page, s, f);
    assert.ok(r && r.inView, `string ${s + 1} fret ${f} in view`);
    const before = await page.evaluate(() => window.__notes.length),
      st0 = await saved(page);
    await page.mouse.click(r.x, r.y);
    await page.waitForTimeout(150);
    const n = await page.evaluate(() => window.__notes.slice(-1)[0]),
      count = (await page.evaluate(() => window.__notes.length)) - before,
      st1 = await saved(page);
    assert.equal(count, 1, `one sound for string ${s + 1} fret ${f} (under ${r.on})`);
    assert.equal(n, [64, 59, 55, 50, 45, 40][s] + f, 'that note');
    assert.deepEqual([st1.cg, st1.cgd], [st0.cg, st0.cgd], 'the boxes do not move');
    return r.on;
  };
  // high E, fret 5 (A): under the box's ear
  assert.match(await tapNote(0, 5), /bxe1/);
  // two boxes, E 5–8 and D 7–10: fret 10 on the high E too
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fretnav.v1'));
    localStorage.setItem('fretnav.v1', JSON.stringify({ ...s, cgd: 1 }));
  });
  await page.reload();
  await page.waitForTimeout(250);
  await tapNote(0, 5);
  await tapNote(0, 8);
  // and in intervals, both labels
  await choose(page, 'labsel', 'b');
  await tapNote(0, 5);
  // a drag on an ear still moves the box, with no note
  const e1 = await page.locator('#bxe1').boundingBox(),
    n0 = await page.evaluate(() => window.__notes.length);
  await page.mouse.move(e1.x + 10, e1.y + 8);
  await page.mouse.down();
  await page.mouse.move(e1.x - 60, e1.y + 8, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__notes.length), n0, 'no note during a drag');
  assert.notEqual((await saved(page)).cg, 2, 'the box moved');
  // a far pair in A major: the Show box buttons cover no note dot
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fretnav.v1'));
    localStorage.setItem('fretnav.v1', JSON.stringify({ ...s, sc: 'maj', lab: 'n', cg: 3, cgd: 2 }));
  });
  await page.reload();
  await page.waitForTimeout(250);
  for (const n of [2, 1]) {
    if (!(await page.isVisible('#bxgo' + n))) continue;
    const covered = await page.evaluate(id => {
      const b = document.getElementById(id).getBoundingClientRect();
      return [...document.querySelectorAll('#neck g[data-s] circle')].filter(c => {
        const r = c.getBoundingClientRect(),
          x = r.left + r.width / 2,
          y = r.top + r.height / 2;
        return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
      }).length;
    }, 'bxgo' + n);
    assert.equal(covered, 0, `Show box ${n} covers no note`);
    await page.click('#bxgo' + n);
    await page.waitForTimeout(150);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone review 5: rotating with the chart text focused keeps it in view, its draft kept', async () => {
  const ctx = await seeded(
    { view: 'prog', pview: 'edit' },
    { viewport: { width: 390, height: 650 }, hasTouch: true, isMobile: true },
  );
  const { page, errors } = await openPage(ctx);
  await page.click('#pchartbtn');
  await page.click('#chart');
  await page.press('#chart', 'End');
  await page.type('#chart', ' | NOPE');
  const inView = () =>
    page.evaluate(() => {
      const r = document.getElementById('chart').getBoundingClientRect();
      return r.top >= -1 && r.bottom <= innerHeight + 1 && document.activeElement.id === 'chart'
        ? true
        : JSON.stringify([r.top, r.bottom, innerHeight, scrollY, document.activeElement.id]);
    });
  assert.equal(await inView(), true, 'portrait');
  await rotate(page, 844, 281);
  await page.waitForTimeout(500);
  assert.equal(await inView(), true, 'landscape: still in view and focused');
  await rotate(page, 390, 650);
  await page.waitForTimeout(500);
  assert.equal(await inView(), true, 'portrait again');
  assert.match(await page.inputValue('#chart'), /\| NOPE$/, 'the draft kept');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('touch: a tap on a toolbar control does not leave its tooltip showing; the i buttons still toggle theirs', async () => {
  const ctx = await seeded(
    { view: 'map', mbox: false },
    { viewport: { width: 390, height: 650 }, hasTouch: true, isMobile: true },
  );
  const { page, errors } = await openPage(ctx);
  const tipShown = () => page.evaluate(() => getComputedStyle(document.getElementById('tipbox')).display !== 'none');
  // a tap, then the mouseover a phone's browser sends with it (Safari does; Playwright's tap does not)
  const tap = async sel => {
    await page.tap(sel);
    await page.dispatchEvent(sel, 'mouseover');
  };
  await tap('#boxsw');
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'true', 'the tap acted');
  assert.equal(await tipShown(), false, 'no tooltip after a tap on Box');
  await tap('#cgadd');
  await page.waitForTimeout(300);
  assert.equal(await tipShown(), false, 'nor on Add box');
  // a mouse still gets the tooltip on hover, after a while without touch
  await page.waitForTimeout(1600);
  await page.hover('#boxsw');
  await page.waitForTimeout(100);
  assert.equal(await tipShown(), true, 'hover with a mouse');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Stage 02A retest (21 Dec 2026): box handles out of view, and real touch input ----------
// A finger on the screen through the browser's own touch input (CDP): pressed at the first point, moved through the
// others, lifted at the last. Chromium turns it into pointer events, a scroll or a tap, as on a phone.
const finger = async (page, pts, stepMs = 16) => {
  const c = await page.context().newCDPSession(page);
  const at = ([x, y]) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(pts[0]) });
  for (const p of pts.slice(1)) {
    await page.waitForTimeout(stepMs);
    await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(p) });
  }
  await page.waitForTimeout(stepMs);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await c.detach();
  await page.waitForTimeout(200);
};
const line = ([x0, y0], [x1, y1], n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
const notesHeard = page => page.evaluate(() => window.__notes.slice());
const PORTRAIT = { viewport: { width: 390, height: 650 }, hasTouch: true, isMobile: true };
// Where each box's ear is against the visible neck: 'in', 'cut' (partly out) or 'out'.
const ears = page =>
  page.evaluate(() => {
    const w = document.querySelector('.neckwrap').getBoundingClientRect();
    return [1, 2].map(n => {
      const r = document.getElementById('bxe' + n).getBoundingClientRect();
      return r.right <= w.left || r.left >= w.right ? 'out' : r.left < w.left || r.right > w.right ? 'cut' : 'in';
    });
  });
const jumps = page =>
  page.evaluate(() =>
    [1, 2].map(n => {
      const b = document.getElementById('bxgo' + n);
      return b.hidden ? '' : b.dataset.side;
    }),
  );
const scrollNeckTo = (page, fret) =>
  page.evaluate(f => {
    const w = document.querySelector('.neckwrap'),
      n = document.getElementById('neck').getBoundingClientRect(),
      k = n.width / 1240,
      x = 70 + (f - 0.5) * 52;
    w.scrollLeft += n.left + x * k - (w.getBoundingClientRect().left + w.clientWidth / 2);
  }, fret);

test('phone retest 2: a Show box button for each box whose ear is out of view, both at once, after rotation too', async () => {
  // A major, E 4–7 and A 11–14
  const ctx = await seeded({ view: 'map', t: 9, sc: 'maj', mbox: true, cg: 2, cgd: 3, lab: 'n' }, PORTRAIT);
  const { page, errors } = await openPage(ctx);
  await page.waitForTimeout(250);
  // the middle of the neck (frets 6–12): both boxes partly in view, both ears out, both buttons
  await scrollNeckTo(page, 9);
  await page.waitForTimeout(150);
  assert.deepEqual(await ears(page), ['out', 'out']);
  assert.deepEqual(await jumps(page), ['l', 'r'], 'both Show box buttons');
  // a button never covers a note
  const covered = await page.evaluate(() =>
    [1, 2].reduce((k, n) => {
      const b = document.getElementById('bxgo' + n).getBoundingClientRect();
      return (
        k +
        [...document.querySelectorAll('#neck g[data-s] circle')].filter(c => {
          const r = c.getBoundingClientRect(),
            x = r.left + r.width / 2,
            y = r.top + r.height / 2;
          return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
        }).length
      );
    }, 0),
  );
  assert.equal(covered, 0);
  // a finger on Show box 1: box 1 and its ear in view, the pair unchanged
  const b1 = await page.locator('#bxgo1').boundingBox();
  await page.touchscreen.tap(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await page.waitForTimeout(200);
  assert.equal((await ears(page))[0], 'in');
  assert.deepEqual(await jumps(page), ['', 'r']);
  assert.deepEqual([(await saved(page)).cg, (await saved(page)).cgd], [2, 3]);
  // ear 1 only partly in view (cut by the left edge): its button shows
  await page.evaluate(() => {
    const w = document.querySelector('.neckwrap'),
      e = document.getElementById('bxe1').getBoundingClientRect(),
      l = w.getBoundingClientRect().left;
    w.scrollLeft += e.left + 10 - l;
  });
  await page.waitForTimeout(150);
  assert.equal((await ears(page))[0], 'cut');
  assert.equal((await jumps(page))[0], 'l', 'a cut ear counts as out of reach');
  // Show box 2 by touch
  const b2 = await page.locator('#bxgo2').boundingBox();
  await page.touchscreen.tap(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.waitForTimeout(200);
  assert.equal((await ears(page))[1], 'in');
  // rotation into the state: landscape, pan to the middle by finger, back to portrait
  await rotate(page, 844, 390);
  await page.waitForTimeout(300);
  const w0 = await page.locator('.neckwrap').boundingBox();
  await finger(page, line([w0.x + w0.width * 0.7, w0.y + 120], [w0.x + w0.width * 0.2, w0.y + 120]));
  await scrollNeckTo(page, 9);
  await rotate(page, 390, 650);
  await page.waitForTimeout(400);
  const e = await ears(page),
    j = await jumps(page);
  [0, 1].forEach(i => assert.equal(!!j[i], e[i] !== 'in', `box ${i + 1}: ear ${e[i]}, button ${j[i] || 'none'}`));
  assert.ok(j[0] || j[1], 'after rotation, a box out of reach has its button');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Where the neck is between the window's top and the bottom bar: its svg and its fret numbers.
const neckRoom = page =>
  page.evaluate(() => {
    const n = document.getElementById('neck').getBoundingClientRect(),
      d = document.getElementById('tbdock'),
      f = [...document.querySelectorAll('#neck text')].map(t => t.getBoundingClientRect().bottom);
    return {
      top: n.top,
      bottom: n.bottom,
      nums: Math.max(...f),
      bar: d.getClientRects().length ? d.getBoundingClientRect().top : innerHeight,
      y: scrollY,
    };
  });
const inRoom = (r, msg) =>
  assert.ok(r.top >= -0.01 && r.bottom <= r.bar + 0.01 && r.nums <= r.bar, `${msg}: ${JSON.stringify(r)}`);
const FR_LONG = { lang: 'fr', nn: 'solf', lab: 'b' };

test('phone retest 4: Play and Back to start bring the whole neck above the bottom bar; a scroll by the player stays', async () => {
  const one = { view: 'one', str: 5 },
    both = { view: 'run', rdir: 'both', rstyle: 'free', nps: 0 };
  for (const [w, h, s] of [
    [320, 480, { lang: 'en', ...one }],
    [320, 480, { lang: 'en', ...both }],
    [320, 480, { ...FR_LONG, ...one }],
    [343, 550, { ...FR_LONG, ...both }],
    [343, 550, { ...FR_LONG, ...both, rdir: 'up', rstyle: 'oct' }], // wider than the window: Back to start shows
  ]) {
    const ctx = await seeded(
      { t: 9, sc: 'maj', loop: true, ...s },
      { viewport: { width: w, height: h }, hasTouch: true, isMobile: true },
    );
    const { page, errors } = await openPage(ctx);
    const at = `${w}×${h} ${s.lang} ${s.view}`,
      before = await neckRoom(page);
    assert.ok(before.bottom > before.bar, `${at}: the bar covers the neck at the top of the page`);
    await page.tap('#play');
    await page.waitForTimeout(500);
    inRoom(await neckRoom(page), `${at}, Play from the top`);
    // the layout moves by itself (the web fonts arrive): the neck is brought back above the bar
    await page.evaluate(() => {
      document.getElementById('hd').style.paddingBottom = '40px';
      document.fonts.dispatchEvent(new Event('loadingdone'));
    });
    await page.waitForTimeout(200);
    inRoom(await neckRoom(page), `${at}, after the fonts`);
    // the player scrolls the page while it plays: it stays there, through more notes and a late layout change
    await finger(page, line([w / 2, 60], [w / 2, 200]));
    await page.waitForTimeout(700);
    const moved = (await neckRoom(page)).y;
    await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
    await page.waitForTimeout(900);
    assert.equal((await neckRoom(page)).y, moved, `${at}: the player's scroll is kept`);
    await page.tap('#play'); // stop
    // from far below the neck, Play brings it back down into view
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(350);
    assert.ok((await neckRoom(page)).top < 0);
    await page.tap('#play');
    await page.waitForTimeout(400);
    inRoom(await neckRoom(page), `${at}, Play from below`);
    await page.tap('#play');
    if (s.rstyle === 'oct') {
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(350);
      await page.tap('#rhome');
      await page.waitForTimeout(300);
      inRoom(await neckRoom(page), `${at}, Back to start`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phone retest 4: when the neck cannot fit above the bar, the string being played is in view', async () => {
  const ctx = await seeded(
    { view: 'run', t: 9, sc: 'maj', lang: 'en', rdir: 'up', rstyle: 'oct', bpm: 200 },
    { viewport: { width: 320, height: 240 }, hasTouch: true, isMobile: true },
  );
  const { page, errors } = await openPage(ctx);
  await page.tap('#play');
  await page.waitForFunction(() => __fn.rt.cur);
  const seen = new Set();
  for (let i = 0; i < 14; i++) {
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const c = __fn.rt.cur;
      if (!c) return null;
      const n = document.getElementById('neck').getBoundingClientRect();
      return {
        s: c[0],
        y: n.top + ((30 + 30 * c[0]) / 240) * n.height,
        bar: document.getElementById('tbdock').getBoundingClientRect().top,
      };
    });
    if (!r) break;
    seen.add(r.s);
    assert.ok(r.y >= 15 && r.y <= r.bar - 15, JSON.stringify(r));
  }
  assert.ok(seen.size >= 3, 'several strings were played');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone retest 4: landscape string buttons are at least 44 × 44 px, the neck still fits, Play too', async () => {
  for (const [w, h, s] of [
    [667, 375, { lang: 'en' }],
    [844, 390, { lang: 'en' }],
    [667, 375, FR_LONG],
    [844, 390, FR_LONG],
  ]) {
    const ctx = await seeded(
      { view: 'one', t: 9, sc: 'maj', str: 5, ...s },
      { viewport: { width: w, height: h }, hasTouch: true, isMobile: true },
    );
    const { page, errors } = await openPage(ctx);
    for (const b of await page.$$('#str button')) {
      const r = await b.boundingBox();
      assert.ok(r.width >= 44 && r.height >= 44 && r.x >= 0 && r.x + r.width <= w, `${w}×${h}: ${JSON.stringify(r)}`);
    }
    const tb = await page.locator('#tbar').boundingBox();
    if (w === 844) assert.ok(tb.height < 70, `${w}×${h} ${s.lang}: the toolbar on one row (${tb.height})`);
    await page.tap('#play');
    await page.waitForTimeout(300);
    inRoom(await neckRoom(page), `${w}×${h} ${s.lang}`);
    const p = await page.locator('#play').boundingBox();
    assert.ok(p.y >= 0 && p.y + p.height <= h, 'Play in view');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phone retest 3: real touch: a tap through an ear plays one note, drags and pans play none', async () => {
  // A minor pentatonic, E 5–8 and D 7–10
  const ctx = await seeded({ view: 'map', t: 9, sc: 'mpent', mbox: true, cg: 2, cgd: 1, lab: 'n' }, PORTRAIT);
  const { page, errors } = await openPage(ctx);
  await page.waitForTimeout(250);
  const tapAt = async (s, f, wiggle = 0) => {
    const r = await hitNote(page, s, f);
    assert.ok(r && r.inView, `string ${s + 1} fret ${f} in view`);
    const n0 = (await notesHeard(page)).length,
      b0 = await saved(page);
    if (wiggle)
      await finger(page, [
        [r.x, r.y],
        [r.x + wiggle / 2, r.y + 1],
        [r.x + wiggle, r.y - 1],
        [r.x + wiggle, r.y],
      ]);
    else {
      await page.touchscreen.tap(r.x, r.y);
      await page.waitForTimeout(200);
    }
    const heard = (await notesHeard(page)).slice(n0),
      b1 = await saved(page);
    assert.deepEqual(heard, [[64, 59, 55, 50, 45, 40][s] + f], `one note, string ${s + 1} fret ${f} (under ${r.on})`);
    assert.deepEqual([b1.cg, b1.cgd], [b0.cg, b0.cgd], 'the boxes stay');
    return r.on;
  };
  // high E, fret 5 (under ear 1) and fret 10 (under ear 2)
  assert.match(await tapAt(0, 5), /bxe1/);
  assert.match(await tapAt(0, 10), /bxe2/);
  // a tap with a little finger movement (6 px) is still one tap
  await tapAt(0, 5, 6);
  await tapAt(0, 10, 6);
  // a deliberate drag on ear 2 moves box 2, with no note
  const n0 = (await notesHeard(page)).length,
    e2 = await page.locator('#bxe2').boundingBox();
  await finger(page, line([e2.x + e2.width / 2, e2.y + 8], [e2.x + e2.width / 2 + 110, e2.y + 8], 12));
  assert.equal((await notesHeard(page)).length, n0, 'no note during a drag');
  assert.notEqual((await saved(page)).cgd, 1, 'box 2 moved');
  // a swipe up or down that starts on an ear: no note, no box moves
  const b = await saved(page),
    e1 = await page.locator('#bxe1').boundingBox();
  await finger(page, line([e1.x + e1.width / 2, e1.y + 10], [e1.x + e1.width / 2 + 2, e1.y + 90], 8));
  assert.equal((await notesHeard(page)).length, n0, 'no note from a vertical swipe on an ear');
  assert.deepEqual([(await saved(page)).cg, (await saved(page)).cgd], [b.cg, b.cgd], 'the boxes stay');
  // a sideways pan across the notes: the neck moves, no note
  const w = await page.locator('.neckwrap').boundingBox(),
    s0 = await page.evaluate(() => document.querySelector('.neckwrap').scrollLeft),
    r3 = await hitNote(page, 2, 7);
  await finger(page, line([r3.x, r3.y], [r3.x - 150, r3.y + 4], 12));
  assert.notEqual(await page.evaluate(() => document.querySelector('.neckwrap').scrollLeft), s0, 'the neck panned');
  assert.equal((await notesHeard(page)).length, n0, 'no note from a pan');
  // a vertical scroll of the page that starts on the neck: no note, no box moves
  const y0 = await page.evaluate(() => scrollY),
    r4 = await hitNote(page, 3, 7);
  await finger(page, line([w.x + w.width / 2, r4.y], [w.x + w.width / 2, r4.y - 160], 12));
  assert.ok((await page.evaluate(() => scrollY)) > y0, 'the page scrolled');
  assert.equal((await notesHeard(page)).length, n0, 'no note from a scroll');
  assert.deepEqual([(await saved(page)).cg, (await saved(page)).cgd], [b.cg, b.cgd]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone retest 3: real touch: high E fret 14 under the A box ear (A major) plays F♯ once', async () => {
  const ctx = await seeded({ view: 'map', t: 9, sc: 'maj', mbox: true, cg: 2, cgd: 3, lab: 'n' }, PORTRAIT);
  const { page, errors } = await openPage(ctx);
  await page.waitForTimeout(250);
  const b2 = await page.locator('#bxgo2').boundingBox();
  await page.touchscreen.tap(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.waitForTimeout(250);
  const r = await hitNote(page, 0, 14);
  assert.ok(r && r.inView);
  assert.match(r.on, /bxe2/, 'fret 14 lies under the A box ear');
  const n0 = (await notesHeard(page)).length;
  await page.touchscreen.tap(r.x, r.y);
  await page.waitForTimeout(200);
  assert.deepEqual((await notesHeard(page)).slice(n0), [78], 'F♯ on the high E, once');
  assert.deepEqual([(await saved(page)).cg, (await saved(page)).cgd], [2, 3]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Progression, Edit: the chords as symbols, and choosing a preset.
const symsOf = page => page.$$eval('#bars .card .cs', b => b.map(x => x.firstChild.textContent).join(' '));
const pickPre = async (page, v) => {
  await page.click('#preset button');
  await page.click(`#preset [role=option][data-v="${v}"]`);
};
const savedState = page => page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));

test('the practised scale never changes the chords: 7 presets, loaded in 5 scales, seen in 5, in A, B♭ and F♯', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  // clicks inside the page, so that the 525 combinations take seconds
  const got = await page.evaluate(() => {
    const opt = (id, v) => {
      document.querySelector(`#${id} button`).click();
      document.querySelector(`#${id} [role=option][data-v="${v}"]`).click();
    };
    const chart = () =>
      [...document.querySelectorAll('#bars .card')]
        .map(c => {
          const s = c.querySelector('.cs');
          return s.firstChild.textContent + '/' + parseFloat(s.querySelector('small').textContent);
        })
        .join(' ');
    const marked = () => !!document.querySelector('#preset .mk-marked');
    const SCS = ['maj', 'Mpent', 'min', 'mpent', 'hmin'],
      out = {},
      bad = [];
    for (const p of ['0', 'b:iiVI', 'b:IVviIV', 'b:IviiiV', 'b:blues', 'b:iiVi', 'b:mblues'])
      for (const t of [9, 10, 6]) {
        let ref = null;
        for (const a of SCS) {
          opt('scale', a);
          opt('preset', p);
          opt('tonic', t);
          for (const b of SCS) {
            opt('scale', b);
            const now = chart();
            ref = ref ?? now;
            if (now !== ref || marked()) bad.push([p, t, a, b, now, marked()]);
          }
        }
        out[p + ' ' + t] = ref;
      }
    return { out, bad };
  });
  assert.deepEqual(got.bad, []);
  assert.equal(got.out['b:iiVi 9'], 'Bm7♭5/4 E7/4 Am7/8');
  assert.equal(got.out['b:IVviIV 9'], 'A/4 E/4 F♯m/4 D/4');
  assert.equal(got.out['b:IVviIV 10'], 'B♭/4 F/4 Gm/4 E♭/4');
  assert.equal(got.out['b:mblues 9'], 'Am7/4 Am7/4 Am7/4 Am7/4 Dm7/4 Dm7/4 Am7/4 Am7/4 Em7/4 Dm7/4 Am7/4 Em7/4');
  assert.equal(got.out['b:blues 10'], 'B♭7/4 B♭7/4 B♭7/4 B♭7/4 E♭7/4 E♭7/4 B♭7/4 B♭7/4 F7/4 E♭7/4 B♭7/4 F7/4');
  assert.equal(got.out['0 9'], 'A/4 E/4 F♯m/4 C♯m/4 D/4 A/4 D/4 E/4');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('A blues with A minor pentatonic: the backing plays E G♯ B D, and a new scale does not stop it', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await pickScale(page, 'mpent');
  await pickPre(page, 'b:blues');
  await page.click('#pguide');
  for (const bar of [8, 11]) {
    await page.click(`#bars .card[data-ci="${bar}"]`);
    assert.deepEqual([...new Set(await guideLabels(page))].sort(), ['D', 'G♯'], 'guide tones of E7');
  }
  // play from bar 9, no count-in: the pitch classes the backing sounds
  await page.click('#bars .card[data-ci="8"]');
  await page.click('#pcount');
  const pcs = () =>
    page.evaluate(() =>
      [
        ...new Set(
          window.__osc
            .filter(x => x.type === 'triangle')
            .map(x => (Math.round(12 * Math.log2(x.o.frequency.value / 440)) + 69 + 1200) % 12),
        ),
      ].sort((a, b) => a - b),
    );
  await page.evaluate(() => (window.__osc.length = 0));
  await page.click('#play');
  await page.waitForFunction(() => window.__osc.filter(x => x.type === 'triangle').length >= 5);
  assert.deepEqual(await pcs(), [2, 4, 8, 11]);
  // another scale while it plays: the scale on the neck changes, the music goes on
  await pickScale(page, 'maj');
  assert.equal(await playing(page), true);
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'maj');
  await page.waitForFunction(() => /Bar 10 of 12/.test(document.getElementById('pstat').textContent));
  const t = await clicks(page);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i] - t[i - 1] - 60 / 90) < 0.001, 'the beat holds');
  await page.click('#play');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Tonic and Transpose do the same; Original key goes back, in Edit and in Practice', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  assert.equal(await page.innerText('#ptrans .mk-mval'), 'Transpose: A major');
  const a = await symsOf(page);
  await pickTonic(page, 10);
  const viaTonic = await symsOf(page);
  assert.equal(viaTonic, 'B♭ F Gm Dm E♭ B♭ E♭ F');
  assert.equal(await page.innerText('#ptrans .mk-mval'), 'Transpose: B♭ major (+1)');
  await page.click('#ptrans button');
  // the list counts from the original key, in its middle, as the button does; the key in use is selected
  const rows = await page.$$eval('#ptrans [role=option]', o => o.map(x => x.innerText.trim()));
  assert.equal(rows.length, 12);
  assert.deepEqual(rows.slice(4, 7), ['−1 semitones: A♭', 'Original key: A major', '+1 semitones: B♭']);
  assert.equal(await page.getAttribute('#ptrans [aria-selected=true]', 'data-v'), '1');
  await page.click('#ptrans [role=option]:has-text("Original key: A major")');
  assert.equal(await symsOf(page), a);
  await page.click('#ptrans button');
  await page.click('#ptrans [role=option][data-v="1"]');
  assert.equal(await symsOf(page), viaTonic);
  assert.equal(await page.innerText('#preset .mk-mval'), 'Christmas Canon');
  await page.reload();
  await page.click('#pmprac');
  assert.equal(await page.innerText('#ppkey .mk-mval'), 'B♭ major (+1)');
  await page.click('#ppkey button');
  await page.click('#ppkey [role=option]:has-text("Original key")');
  assert.equal(await page.innerText('#ppkey .mk-mval'), 'A major');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Reharmonise from scale: a preview, Cancel, Apply and Undo', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await goView(page, 'prog');
  await pickPre(page, 'b:IVviIV');
  // F♯m written out as a chromatic chord
  await page.click('#bars .card[data-ci="2"]');
  await page.click('#bars .ced[data-ci="2"]');
  await page.click('#cekind button[data-v="chr"]');
  await page.click('#ceclose');
  await pickScale(page, 'mpent');
  const before = await savedState(page);
  assert.equal(await symsOf(page), 'A E F♯m D');
  await page.click('#preharm');
  assert.equal(await page.innerText('#rhparent'), 'Chords of its parent key, A minor');
  assert.match(await page.innerText('#rhsum'), /^3 of 4/);
  await page.click('#rhfit button[data-v="1"]');
  assert.match(await page.innerText('#rhsum'), /^4 of 4/);
  assert.deepEqual(await savedState(page), before, 'the preview changes nothing');
  await page.click('#rhcancel');
  assert.equal(await page.isVisible('#prhbox'), false);
  assert.equal(await symsOf(page), 'A E F♯m D');
  await page.click('#preharm');
  await page.click('#rhapply');
  assert.equal(await symsOf(page), 'Am Em F♯m Dm', 'the borrowed F♯m stays');
  assert.ok(await page.locator('#preset .mk-marked').count(), 'marked as changed');
  // a scale and a new tonic later, Undo still brings the chords back, in the new key
  await pickScale(page, 'hmin');
  await pickTonic(page, 10);
  await page.click('#prhundo');
  assert.equal(await symsOf(page), 'B♭ F Gm E♭');
  assert.equal(await page.isVisible('#prhundo'), false);
  assert.equal(await page.locator('#preset .mk-marked').count(), 0);
  // chord edits after Apply: nothing to undo any more
  await page.click('#preharm');
  await page.click('#rhapply');
  await page.click('#bars .cx[data-ci="0"]');
  assert.equal(await page.isVisible('#prhundo'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('an older state keeps the chords it had; saved and shared charts open under another scale unchanged', async () => {
  // before: a blues whose V7 was a scale seventh, seen in A minor pentatonic, sounded Em7
  const blues = [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4].map(d => ({ d, a: 0, q: d === 4 ? '7th' : '7', b: 4 }));
  const canon = M.chartChips(CANON_CHART, 4, 9, 'maj');
  const ctx = await seeded({
    view: 'prog',
    pview: 'edit',
    t: 9,
    sc: 'mpent',
    bpb: 4,
    pbpm: 90,
    chips: blues,
    psel: 'b:blues',
    pbase: { id: 'b:blues', sc: 'maj', bpb: 4, bpm: 90 },
    presets: [
      { name: 'Christmas Canon (A major)', chips: canon, bpb: 4, bpm: 90, t: 9, sc: 'maj' },
      { name: 'Mine', chips: blues, bpb: 4, bpm: 100, t: 4, sc: 'Mpent' },
    ],
  });
  const { page, errors } = await openPage(ctx);
  assert.equal(await symsOf(page), 'A7 A7 A7 A7 D7 D7 A7 A7 Em7 D7 A7 Em7', 'as it was heard');
  await pickPre(page, 'b:blues');
  assert.match(await symsOf(page), /E7 D7 A7 E7$/, 'picked again: the blues as written');
  await pickPre(page, 1);
  assert.equal(await symsOf(page), 'E7 E7 E7 E7 A7 A7 E7 E7 B7 A7 E7 B7', 'in its saved key and scale');
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'mpent', 'the practised scale stays');
  await pickPre(page, 0);
  assert.equal(await page.innerText('#preset .mk-mval'), 'Christmas Canon');
  // saved and shared while practising minor pentatonic, then opened again in harmonic minor
  await savePreset(page, 'Again');
  await page.click('#psharebtn');
  const link = await page.inputValue('#plink');
  await pickScale(page, 'hmin');
  await pickPre(page, 2);
  assert.equal(await symsOf(page), 'A E F♯m C♯m D A D E');
  await page.goto(link);
  await editChart(page);
  assert.equal(await symsOf(page), 'A E F♯m C♯m D A D E');
  assert.equal(await page.getAttribute('#scale', 'data-v'), 'hmin');
  assert.match(await page.innerText('#pnote'), /Opened a shared progression.*you still practise A harmonic minor/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---------- Bend targets ----------
const bendState = extra => ({
  view: 'prog',
  t: 9,
  sc: 'min',
  bpb: 4,
  pbpm: 72,
  ploop: true,
  pcount: false,
  chips: M.chartChips('E7 | Am7', 4, 9, 'min'),
  psel: null,
  pbox: true,
  cg: 2,
  bends: true,
  ...extra,
});
// Bend targets in Progression: picks a mode in the button's list (off, cur, gold, both).
const bendMode = async (page, v) => {
  await page.click('#pbend button');
  await page.click(`#pbend [role=option][data-v="${v}"]`);
};
const cue = (page, k) =>
  page.evaluate(k => document.querySelector(`#bends .bend[data-k="${k}"]`)?.dataset.d ?? null, k);
// The line under the neck as text, without the badges drawn in it (hidden from screen readers).
const bendText = page =>
  page.evaluate(() => {
    const e = document.getElementById('bendtext').cloneNode(true);
    e.querySelectorAll('svg').forEach(s => s.remove());
    return e.textContent.trim();
  });

test('Bend targets: the same G on the B string, ½ over E7 and 1 over Am7, explained in English and solfège', async () => {
  const ctx = await seeded(bendState({ bends: false }), { viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.locator('#bends').count(), 0, 'off by default');
  assert.ok(await page.isHidden('#bendinfo'));
  assert.equal(await page.evaluate(() => document.getElementById('legend').textContent.includes('Half step')), false);
  await bendMode(page, 'cur');
  assert.equal(await page.getAttribute('#pbend button', 'aria-label'), 'Bend targets: Current chord');
  assert.equal(await cue(page, '1-8'), '1');
  assert.match(await page.innerText('#legend'), /Half step \(\+1\)[\s\S]*Whole step \(\+2\)/);
  assert.match(await bendText(page), /^E7: point at/);
  await page.hover('#neck g[data-s="1"][data-f="8"]');
  assert.equal(await bendText(page), 'String 2, fret 8: G → G♯ · ½ step up · major third of E7 (same pitch as fret 9)');
  assert.equal(await page.locator('#bends .bend.on').count(), 1);
  // the next chord: the text of the old one goes
  await page.click('#pprow .pc[data-k="1"]');
  assert.equal(await cue(page, '1-8'), '2');
  assert.match(await bendText(page), /^Am7: point at/);
  await page.click('#neck g[data-s="1"][data-f="8"]');
  assert.match(await bendText(page), /G → A · whole step up · root of Am7 \(same pitch as fret 10\)$/);
  // no reference fret past the end of the neck
  await page.click('#boxsw');
  await page.click('#neck g[data-s="0"][data-f="22"]');
  assert.match(await bendText(page), /D → E · whole step up · fifth of Am7$/);
  await page.click('#boxsw');
  await pickLang(page, 'fr');
  await pickNN(page, 'solf');
  await page.click('#pprow .pc[data-k="0"]');
  await page.hover('#neck g[data-s="1"][data-f="8"]');
  assert.match(await bendText(page), /Sol → Sol♯ · \+½ ton · tierce majeure de Mi7 \(même hauteur que la case 9\)$/);
  assert.match(await page.innerText('#legend'), /Demi-ton \(\+1\)[\s\S]*Un ton \(\+2\)/);
  await page.reload();
  assert.equal(await cue(page, '1-8'), '1', 'the setting is kept');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Bend targets: labels, guide tones, next chord and the reference change nothing; Chord tones only hides and says so', async () => {
  const ctx = await seeded(bendState({ lab: 'd' }), { viewport: { width: 1440, height: 900 } });
  const { page, errors } = await openPage(ctx);
  const all = () => page.$$eval('#bends .bend', b => b.map(x => x.dataset.k + ':' + x.dataset.d).join(' '));
  const was = await all();
  assert.ok(was.includes('1-8:1'));
  await page.click('#pguide');
  assert.equal(await all(), was);
  await page.click('#pnext');
  assert.equal(await all(), was);
  await choose(page, 'refsel', 'chord');
  assert.equal(await all(), was);
  for (const v of ['b', 'n']) {
    await choose(page, 'labsel', v);
    assert.equal(await all(), was);
  }
  // dots stay as they are with the cues off
  const dots = () => page.$$eval('#neck circle', c => c.map(x => x.outerHTML).join(''));
  const on = await dots();
  await bendMode(page, 'off');
  assert.equal(await dots(), on);
  await bendMode(page, 'cur');
  await page.click('#ptones');
  assert.equal(await cue(page, '1-8'), null, 'a hidden G is not brought back');
  await page.click('#pprow .pc[data-k="1"]');
  assert.equal(await cue(page, '1-8'), '2', 'G is a tone of Am7');
  // a chord none of whose own notes reach another by a bend: the line says the filter hides the cues
  await page.click('#pmedit');
  await fillChart(page, 'E | Am7');
  assert.equal(await page.locator('#bends .bend').count(), 0);
  assert.match(await bendText(page), /Turn off Chord tones only/);
  await page.click('#ptones');
  assert.ok((await page.locator('#bends .bend').count()) > 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const ploop of [true, false])
  test(`Bend targets follow the chord heard, never the next one (bars 14 and 15, loop ${ploop ? 'on' : 'off'})`, async () => {
    // Esus4 (event 12), E7 (13), Am7 (14): the cue on G changes with the chord, not on the beat before
    const ctx = await seeded(
      acceptState({ pbox: false, bends: true, pnext: false, pbpm: 200, pcount: true, pback: false, ploop }),
      { viewport: { width: 1440, height: 900 } },
    );
    const { page, errors } = await openPage(ctx);
    const N = await page.$$eval('#pprow .pc', c => c.map(x => x.textContent));
    const k = N.findIndex(x => x.includes('sus4'));
    assert.ok(k > 0 && N[k + 1].includes('E7'));
    await page.click(`#pprow .pc[data-k="${k}"]`);
    assert.equal(await cue(page, '1-8'), '2');
    await page.evaluate(() => {
      window.__seen = [];
      const f = () => {
        const on = document.querySelector('#pprow .pc.on'),
          s = [
            document.getElementById('pppos').textContent.startsWith('Count-in') ? 'in' : on ? on.dataset.k : '-',
            document.querySelector('#bends .bend[data-k="1-8"]')?.dataset.d ?? '',
          ].join(':');
        if (__seen[__seen.length - 1] !== s) __seen.push(s);
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    await page.click('#play');
    await page.waitForFunction(k => window.__seen.some(x => x.startsWith(k + 2 + ':')), k, { timeout: 15000 });
    // switching the cues while it plays: the clicks stay evenly spaced
    await bendMode(page, 'off');
    await bendMode(page, 'cur');
    await page.waitForTimeout(700);
    const seen = await page.evaluate(() => window.__seen),
      of = i => [...new Set(seen.filter(x => x.startsWith(i + ':')).map(x => x.split(':')[1]))];
    assert.deepEqual(of('in'), ['2'], 'the count-in previews the first chord');
    assert.deepEqual(of(k), ['2'], 'Esus4, also on its last beat with E7 ringed');
    assert.deepEqual(of(k + 1), ['1']);
    assert.ok(of(k + 2).includes('2'));
    const t = await clicks(page);
    assert.ok(t.length > 8);
    for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i] - t[i - 1] - 0.3) < 0.001, `click ${i}: ${t}`);
    assert.equal(await playing(page), true);
    await page.click('#play');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

test('Bend targets in Neck map: the selected chord, a prompt without one; the toggle leaves playback alone', async () => {
  const ctx = await seeded(
    { view: 'map', t: 9, sc: 'maj', chord: -1, mbox: true, cg: 2, loop: true },
    { viewport: { width: 1440, height: 900 } },
  );
  const { page, errors } = await openPage(ctx);
  assert.ok(await page.isHidden('#pbend'));
  await page.click('#play');
  await page.click('#mbend');
  assert.equal(await playing(page), true);
  assert.equal(await page.locator('#bends .bend').count(), 0);
  assert.equal(await bendText(page), 'Select a chord to see bend targets.');
  await page.click('#play');
  await page.click('#boxsw');
  await page.click('#chords button[data-v="4"]');
  assert.equal(await cue(page, '0-5'), '2');
  await page.click('#neck g[data-s="0"][data-f="5"]');
  assert.match(await bendText(page), /A → B · whole step up · fifth of E /);
  await page.click('#chords button[data-v="-1"]');
  assert.equal(await cue(page, '0-5'), null);
  // One string and Diagonal run have no cues and no control for them
  for (const v of ['one', 'run']) {
    await goView(page, v);
    assert.equal(await page.locator('#bends').count(), 0);
    assert.ok((await page.isHidden('#bendinfo')) && (await page.isHidden('#mbend')) && (await page.isHidden('#pbend')));
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Bend targets with the keyboard: the line takes the focus and the arrows step through the cues', async () => {
  const ctx = await seeded(bendState(), { viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  await page.focus('#bendinfo');
  await page.keyboard.press('ArrowRight');
  const first = await bendText(page);
  assert.match(first, /^String 1, fret 5: A → B/);
  assert.equal(await page.getAttribute('#bendtext', 'aria-live'), 'polite');
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await bendText(page), first);
  await page.keyboard.press('Home');
  assert.equal(await bendText(page), first);
  assert.equal(await page.innerText('#cgfrets'), 'Frets 5 to 8', 'the box does not move');
  await page.click('#pprow .pc[data-k="1"]');
  assert.equal(await page.getAttribute('#bendtext', 'aria-live'), 'off', 'a new chord is not announced');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Bend targets on a touch screen: a tap sounds the note once and explains it; the page does not jump', async () => {
  const ctx = await seeded(bendState({ pguide: true }), {
    viewport: { width: 390, height: 650 },
    hasTouch: true,
    isMobile: true,
  });
  const { page, errors } = await openPage(ctx);
  const box = () => page.$eval('#bendinfo', e => e.getBoundingClientRect().height);
  const h = await box();
  await page.locator('#neck g[data-s="1"][data-f="8"]').tap();
  assert.match(await bendText(page), /major third of E7/);
  await page.waitForTimeout(500);
  assert.equal((await page.evaluate(() => window.__notes)).length, 1);
  assert.equal(await box(), h, 'the line keeps its height');
  await page.locator('#pprow .pc[data-k="1"]').tap();
  assert.equal(await box(), h);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Bend targets: the cues fit in the neck and clear of the boxes’ ears; no extra toolbar row at 1280 px', async () => {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [844, 281],
    [343, 550],
  ]) {
    const ctx = await seeded(bendState({ cgd: 1 }), { viewport: { width, height } });
    const { page, errors } = await openPage(ctx);
    const bad = await page.evaluate(() => {
      const hit = (a, b) =>
          a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
        R = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()),
        cues = R('#bends .bend'),
        ears = R('.bxear b'),
        texts = R('#neck g[data-s] text');
      return cues.flatMap((c, i) => [
        // on a phone the ear keeps its size while the neck shrinks: it may cover 2 px of the badge's edge
        ...(ears.some(e => hit({ left: c.left, right: c.right, top: c.top + 2, bottom: c.bottom }, e))
          ? ['ear ' + i]
          : []),
        ...(cues.some((d, j) => j > i && hit(c, d)) ? ['cue ' + i] : []),
        ...(texts.some(t => hit(c, { left: t.left, right: t.right, top: t.top + 4, bottom: t.bottom - 4 }))
          ? ['label ' + i]
          : []),
      ]);
    });
    assert.deepEqual(bad, [], `${width} px`);
    // each cue is centred on its note's string, right of the dot
    const off = await page.$$eval('#bends .bend', b =>
      b.map(x => {
        const [s, f] = x.dataset.k.split('-'),
          d = document.querySelector(`#neck g[data-s="${s}"][data-f="${f}"] > circle:last-of-type`).getBBox(),
          r = x.querySelector('rect').getBBox();
        return [r.y + r.height / 2 - d.y - d.height / 2, r.x > d.x + d.width / 2];
      }),
    );
    assert.ok(off.length && off.every(([dy, right]) => Math.abs(dy) < 0.5 && right), `${width} px: ${off}`);
    if (width === 1280) {
      await page.click('#boxsw');
      assert.ok((await page.$eval('#tbar', e => e.offsetHeight)) <= 60, 'one row with the box off');
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

// ---------- Golden bend ----------
const gold = page => page.$$eval('#bends .bend.gold', g => g.map(x => x.dataset.k + ':' + x.dataset.d).join(' '));
const golden = (chart, extra = {}) => bendState({ bends: 'gold', chips: M.chartChips(chart, 4, 9, 'min'), ...extra });
// What the neck shows on every frame, with the position: [ 'Bar 1/2 · Beat 3|0-7:1|0-7' ... ] (gold | all cues).
const watch = page =>
  page.evaluate(() => {
    window.__seen = [];
    const f = () => {
      const q = s => [...document.querySelectorAll(s)].map(x => x.dataset.k + ':' + x.dataset.d).join(' '),
        s = [document.getElementById('pppos').textContent, q('#bends .bend.gold'), q('#bends .bendcur .bend')].join(
          '|',
        );
      if (__seen[__seen.length - 1] !== s) __seen.push(s);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });

test('Golden bend: B to C over E7 into Am7, stopped; its text, modes, languages and the saved choice', async () => {
  const ctx = await seeded(bendState(), { viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.getAttribute('#pbend button', 'aria-label'), 'Bend targets: Current chord', 'an old "on"');
  assert.equal(await gold(page), '');
  const top = () => page.$eval('#neck', e => e.getBoundingClientRect().top);
  const y = await top(),
    dots = () => page.$$eval('#neck circle, #neck line', c => c.map(x => x.outerHTML).join(''));
  const was = await dots();
  await bendMode(page, 'gold');
  assert.equal(await gold(page), '0-7:1');
  assert.equal(await page.locator('#bends .bend').count(), 1, 'no other cue');
  assert.equal(await dots(), was, 'dots, rings and lines stay');
  assert.match(
    await bendText(page),
    /^Next · E7 → Am7 · B ↗ C · ½ stepBend the fifth of E7 up to the minor third of Am7\. Reach C as Am7 starts\. \(same pitch as fret 8\)$/,
  );
  // both: the current cues too, one badge per note, none on a note of the next chord only (G, with its dashed ring)
  await bendMode(page, 'both');
  assert.equal(await gold(page), '0-7:1');
  assert.equal(await cue(page, '1-8'), null);
  assert.ok((await page.locator('#bends .bendcur .bend').count()) > 0);
  await page.click('#pnext');
  assert.equal(await gold(page), '0-7:1', 'without the dashed rings too');
  assert.match(await bendText(page), /^Next · E7 → Am7/);
  assert.equal(await cue(page, '1-8'), '1', 'G is an ordinary note again');
  await page.click('#pguide');
  assert.equal(await gold(page), '0-7:1');
  // looking at another cue, then back
  await page.hover('#neck g[data-s="1"][data-f="8"]');
  assert.match(await bendText(page), /major third of E7/);
  await page.hover('#legend');
  assert.match(await bendText(page), /^Next · E7 → Am7/);
  assert.equal(await top(), y, 'the neck does not move');
  // the last chord goes to the first with loop, nowhere without
  await page.click('#pprow .pc[data-k="1"]');
  assert.equal(await gold(page), '1-8:1');
  assert.match(await bendText(page), /^Next · Am7 → E7 · G ↗ G♯/);
  await page.click('#loop');
  assert.equal(await gold(page), '');
  await bendMode(page, 'gold');
  assert.equal(await bendText(page), 'Am7 is the last chord: no bend to prepare.');
  await page.keyboard.press('Escape');
  await page.click('#pprow .pc[data-k="0"]');
  await pickLang(page, 'fr');
  assert.match(
    await bendText(page),
    /^À venir · E7 → Am7 · B ↗ C · ½ tonTirez la quinte de E7 jusqu’à la tierce mineure de Am7/,
  );
  assert.equal(await page.getAttribute('#pbend button', 'aria-label'), 'Bends: Bend doré');
  await page.reload();
  assert.equal(await gold(page), '0-7:1');
  // Neck map keeps its on/off button, and the mode comes back in Progression
  await goView(page, 'map');
  assert.equal(await page.getAttribute('#mbend', 'aria-pressed'), 'true');
  assert.equal(await gold(page), '');
  await page.click('#mbend');
  assert.equal((await saved(page)).bends, 'off');
  await page.click('#mbend');
  assert.equal((await saved(page)).bends, 'gold');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Golden bend with the keyboard: the list of modes, then the line under the neck', async () => {
  const ctx = await seeded(golden('E7 | Am7', { bends: 'off' }), { viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  await page.focus('#pbend button');
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal((await saved(page)).bends, 'both');
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('#pbend')), true);
  await page.focus('#bendinfo');
  await page.keyboard.press('End');
  assert.doesNotMatch(await bendText(page), /Next ·/);
  await page.keyboard.press('Home');
  assert.match(await bendText(page), /String 1, fret 7:.*Next · E7 → Am7/);
  await page.keyboard.press('End');
  await page.focus('#loop');
  assert.match(await bendText(page), /^Next · E7/, 'leaving the line brings the suggestion back');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Golden bend while playing: beats 3 and 4, gone as the chord changes; the clicks stay even', async () => {
  const ctx = await seeded(golden('E7 | Am7', { bends: 'both', pbpm: 90, pcount: true, pback: false }), {
    viewport: { width: 1280, height: 800 },
  });
  const { page, errors } = await openPage(ctx);
  await watch(page);
  await page.click('#play');
  await page.waitForFunction(() => __seen.some(x => /^Bar 2\/2 · Beat 4/.test(x)), null, { timeout: 15000 });
  const seen = await page.evaluate(() => __seen),
    of = p => [...new Set(seen.filter(x => x.startsWith(p + '|')).map(x => x.split('|')[1]))];
  assert.ok(
    seen.filter(x => x.startsWith('Count-in')).every(x => x.split('|')[1] === ''),
    'not in the count-in',
  );
  assert.deepEqual(
    [1, 2, 3, 4].map(b => of('Bar 1/2 · Beat ' + b)),
    [[''], [''], ['0-7:1'], ['0-7:1']],
  );
  assert.deepEqual(
    [1, 2, 3, 4].map(b => of('Bar 2/2 · Beat ' + b)),
    [[''], [''], ['1-8:1'], ['1-8:1']],
  );
  // on arrival it is an ordinary cue
  assert.match(seen.find(x => x.startsWith('Bar 2/2 · Beat 1')).split('|')[2], /0-7:1/);
  // stop: the selected chord is shown afresh
  await page.click('#play');
  assert.equal(await gold(page), '1-8:1');
  const t = await clicks(page);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i] - t[i - 1] - 60 / 90) < 0.001);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Golden bend: a held chord is one event, short chords use what they have, no bend after the last chord', async () => {
  // Am7 for two bars, then two-beat chords, loop off
  const ctx = await seeded(
    golden('Am7 | . . . . | D . E7 . | Am7', { pbpm: 100, pcount: false, pback: false, ploop: false }),
    {
      viewport: { width: 1280, height: 800 },
    },
  );
  const { page, errors } = await openPage(ctx);
  await watch(page);
  await page.click('#play');
  await page.waitForFunction(() => __seen.some(x => /^Bar 4\/4/.test(x)), null, { timeout: 15000 });
  await page.waitForFunction(() => document.getElementById('play').dataset.state === 'play', null, { timeout: 8000 });
  const seen = await page.evaluate(() => __seen),
    on = p => [...new Set(seen.filter(x => x.startsWith(p + '|')).map(x => !!x.split('|')[1]))];
  for (const p of ['Bar 1/4 · Beat 3', 'Bar 1/4 · Beat 4', 'Bar 2/4 · Beat 1', 'Bar 2/4 · Beat 2'])
    assert.deepEqual(on(p), [false], p);
  for (const p of ['Bar 2/4 · Beat 3', 'Bar 2/4 · Beat 4', 'Bar 3/4 · Beat 1', 'Bar 3/4 · Beat 3'])
    assert.deepEqual(on(p), [true], p);
  for (const p of ['Bar 4/4 · Beat 1', 'Bar 4/4 · Beat 3', 'Bar 4/4 · Beat 4']) assert.deepEqual(on(p), [false], p);
  assert.ok(
    seen.every(x => x.split('|')[1].split(' ').length === 1),
    'one at a time',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Golden bend: nothing for a repeated chord, an empty chart; a chart with an error keeps the last one', async () => {
  const ctx = await seeded(golden('Am7 | Am7 | E7'), { viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(ctx);
  assert.equal(await gold(page), '');
  assert.equal(await bendText(page), 'Am7 goes on: no bend to prepare.');
  await page.click('#pmedit');
  await fillChart(page, 'E7 | Am7');
  assert.equal(await gold(page), '0-7:1');
  await fillChart(page, 'E7 | Hxx');
  assert.equal(await gold(page), '0-7:1');
  assert.equal(await page.inputValue('#chart'), 'E7 | Hxx');
  // another practised scale: the same chords, so the same bend; B is not in it but shows as a note of E7
  await fillChart(page, 'E7 | Am7');
  await page.click('#pmprac');
  await pickScale(page, 'mpent');
  assert.equal(await gold(page), '0-7:1');
  assert.match(await bendText(page), /^Next · E7 → Am7 · B ↗ C · ½ step/);
  assert.deepEqual(errors, []);
  await ctx.close();
  const c2 = await seeded(golden('E7', { chips: [] }), { viewport: { width: 1280, height: 800 } });
  const p2 = await openPage(c2);
  assert.equal(await gold(p2.page), '');
  assert.match(await bendText(p2.page), /^Add a chord/);
  assert.deepEqual(p2.errors, []);
  await c2.close();
});

for (const [w, h] of [
  [343, 550],
  [390, 650],
  [844, 281],
])
  test(`Golden bend on a touch screen (${w}×${h}): taps, Details, a pan to other frets; silent and still`, async () => {
    const ctx = await seeded(golden('E7 | Am7', { bends: 'both', pguide: true, pnext: false, pbox: false }), {
      viewport: { width: w, height: h },
      hasTouch: true,
      isMobile: true,
    });
    const { page, errors } = await openPage(ctx);
    const left = () => page.$eval('.neckwrap', e => e.scrollLeft);
    // the badge is whole inside the window
    const inView = () =>
      page.evaluate(() => {
        const g = document.querySelector('#bends .gold').getBoundingClientRect(),
          n = document.querySelector('.neckwrap').getBoundingClientRect();
        return g.left >= n.left - 1 && g.right <= n.right + 1;
      });
    assert.ok(await inView());
    const first = await gold(page),
      max = await page.$eval('.neckwrap', e => (e.scrollLeft = e.scrollWidth) && e.scrollLeft);
    await page.waitForTimeout(400);
    assert.equal(await left(), max, 'the neck is not moved back');
    assert.ok(await inView());
    if (w < 700) assert.notEqual(await gold(page), first, 'another one, in view');
    assert.deepEqual(await page.evaluate(() => window.__notes), [], 'no sound');
    // a tap on an ordinary cue explains it, a tap on a note without one brings the suggestion back
    const other = await page.evaluate(() => {
      const n = document.querySelector('.neckwrap').getBoundingClientRect(),
        seen = k => {
          const r = document.querySelector(`#neck g[data-s="${k[0]}"][data-f="${k.slice(2)}"]`).getBoundingClientRect();
          return r.left > n.left && r.right < n.right;
        };
      return [...document.querySelectorAll('#bends .bendcur .bend')].map(x => x.dataset.k).find(seen);
    });
    const tap = k => page.locator(`#neck g[data-s="${k[0]}"][data-f="${k.slice(2)}"]`).tap();
    await tap(other);
    assert.doesNotMatch(await bendText(page), /Next ·/);
    await tap('5-' + other.slice(2));
    assert.match(await bendText(page), /Next · E7 → Am7/);
    if (w <= 700) {
      assert.ok(await page.isHidden('.goldwhy'));
      const b = await page.locator('#bendmore').boundingBox();
      assert.ok(b.height >= 44 && b.x + b.width <= w);
      await page.locator('#bendmore').tap();
      assert.ok(await page.isVisible('.goldwhy'));
    } else assert.ok(await page.isVisible('.goldwhy'));
    // the modes by touch
    await page.tap('#pfretbtn');
    await page.locator('#pbend button').tap();
    const l = await page.locator('#pbend [role=listbox]').boundingBox();
    assert.ok(l.x >= 0 && l.x + l.width <= w);
    await page.locator('#pbend [role=option][data-v="off"]').tap();
    assert.equal(await page.locator('#bends').count(), 0);
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= w);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

test('Bend targets on a phone: a named chip in the Fretboard popup, whole in the window both ways up, EN and FR', async () => {
  for (const [w, h] of [
    [343, 667],
    [390, 844],
    [667, 375],
    [844, 281],
  ])
    for (const lang of ['en', 'fr']) {
      const ctx = await seeded(bendState({ bends: 'off', pvoice: 'triad', lang }), {
        viewport: { width: w, height: h },
        hasTouch: true,
        isMobile: true,
      });
      const { page, errors } = await openPage(ctx),
        at = `${w}×${h} ${lang}`;
      assert.ok(await page.isHidden('#pbend'), at);
      await page.tap('#pfretbtn');
      assert.equal(await page.innerText('#pbend .sl'), lang === 'fr' ? 'Bends' : 'Bend targets');
      const inside = sel =>
        page.evaluate(sel => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
        }, sel);
      assert.ok(await inside('#pfret'), at + ': the popup');
      await page.tap('#pbend button');
      assert.ok(await inside('#pbend [role=listbox]'), at + ': the list');
      await page.tap('#pbend [role=option][data-v="gold"]');
      assert.ok(await page.isVisible('#pfret'), at + ': the popup stays open');
      assert.equal(await page.locator('#bends .gold').count(), 1, at);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
});

// ---------- Progression on a phone (brief 02B) ----------
// The acceptance chart as a saved preset, in Practice, on a phone.
const phoneChart = (extra = {}, opts = PHONE) => {
  const chips = M.chartChips(ACCEPT_CHART, 4, 9, 'min');
  return seeded(
    acceptState({
      csc: 'min',
      ct: 9,
      pview: '',
      presets: [{ name: 'A minor after hours', chips, bpb: 4, bpm: 90, t: 9, sc: 'min' }],
      psel: 0,
      pback: false,
      pclick: false,
      ...extra,
    }),
    opts,
  );
};
const landscape = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
// The strip: [place, symbol, its state] of every chord; the state is 'on' (playing or selected) or 'next' (dashed).
const strip = page =>
  page.$$eval('#pprow .pc', b =>
    b.map(x =>
      [
        x.querySelector('.pc-at').textContent,
        x.querySelector('.pc-sym').firstChild.textContent,
        x.classList.contains('on') ? 'on' : x.classList.contains('nx') ? 'next' : '',
      ]
        .join(' ')
        .trim(),
    ),
  );
const lit = async page => (await strip(page)).filter(x => / (on|next)$/.test(x));
const scrolled = page => page.evaluate(() => document.getElementById('ppscroll').scrollLeft);
// A finger drag on the strip, from its middle.
const swipe = async (page, dx, dy = 0) => {
  const r = await page.locator('#ppscroll').boundingBox(),
    x = r.x + r.width / 2 - dx / 2,
    y = r.y + 26;
  await finger(page, line([x, y], [x + dx, y + dy], 8));
};
const visible = (page, ids) =>
  page.evaluate(
    ids =>
      ids.filter(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return (
          r.width &&
          r.height &&
          r.left >= -0.5 &&
          r.right <= innerWidth + 0.5 &&
          r.top >= -0.5 &&
          r.bottom <= innerHeight + 0.5
        );
      }),
    ids,
  );

test('phone, Progression: chords, six strings, the whole box and Play on the first screen, both ways up, EN and FR', async () => {
  const sizes = [
    [343, 667],
    [390, 844],
    [430, 932],
    [667, 375],
    [844, 390],
    [844, 281],
    [852, 283], // an iPhone in Safari with its bars
  ];
  for (const [w, h] of sizes)
    for (const x of [{}, { lang: 'fr', nn: 'solf', lab: 'b', ref: 'chord' }, { cgd: -2 }]) {
      const ctx = await phoneChart(x, landscape(w, h)),
        { page, errors } = await openPage(ctx),
        at = `${w}×${h} ${JSON.stringify(x)}`;
      const ids = ['ppscroll', 'pchart', 'pmprac', 'pmedit', 'pfretbtn', 'play', 'loop', 'pbpm', 'psoundbtn'];
      // Fretboard may be a scroll away on the shortest portrait phone with long texts
      const must = h === 667 && x.lang ? ids.filter(i => i !== 'pfretbtn') : ids;
      const seen = await visible(page, ids);
      assert.deepEqual(
        must.filter(i => !seen.includes(i)),
        [],
        at,
      );
      const neck = await page.locator('#neck').boundingBox();
      assert.ok(neck.y >= 0 && neck.y + neck.height <= h, `${at}: the neck ends at ${neck.y + neck.height}`);
      if (w === 390 && !x.lang) assert.ok(neck.y <= 282, `${at}: the neck starts at ${neck.y}`);
      if (!x.cgd) {
        const [a, b] = await visFrets(page);
        assert.ok(a <= 11 && b >= 15, `${at}: frets ${a} to ${b}`); // the A box, frets 12 to 15
      }
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= w, `${at}: no sideways scroll`);
      const small = await page.$$eval('.ptop button, #tbar button', b =>
        b
          .filter(e => e.getClientRects().length && !e.disabled)
          .map(e => [e.id, e.getBoundingClientRect()])
          .filter(([id, r]) => r.height < 44 || (r.width < 44 && id !== 'cgx2'))
          .map(([id, r]) => `${id} ${r.width}×${r.height}`),
      );
      assert.deepEqual(small, [], `${at}: 44 px targets`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
});

test('phone, strip: A♭ ii–V–I in score order with and without loop, compact, no blank or repeated chord', async () => {
  const ctx = await phoneChart({ t: 8, ct: 8, sc: 'maj', csc: 'maj', psel: null, ploop: false, cg: 2 });
  const { page, errors } = await openPage(ctx);
  await page.tap('#pppick button');
  await page.tap('#pppick [role=option][data-v="b:iiVI"]');
  for (const loop of [false, true]) {
    if (loop) await page.tap('#loop');
    assert.deepEqual(await strip(page), ['1 B♭m7 on', '2 E♭7 next', '3 A♭maj7'], `loop ${loop}`);
    const [box, cs] = [
      await page.locator('#ppscroll').boundingBox(),
      await page.$$eval('#pprow > *', c =>
        c.map(x => [x.getBoundingClientRect().left, x.getBoundingClientRect().right]),
      ),
    ];
    assert.equal(cs.length, 3);
    near(cs[0][0], box.x, 1, 'the first chord at the left edge');
    assert.ok(cs[2][1] < box.x + box.width * 0.75, 'together at the left, not stretched');
  }
  // the last chord: loop on previews the first one, off nothing (on the strip and on the neck)
  await page.tap('#pprow .pc[data-k="2"]');
  assert.deepEqual(await lit(page), ['1 B♭m7 next', '3 A♭maj7 on']);
  const dashed = () => page.locator('#neck circle[stroke-dasharray]').count();
  assert.ok((await dashed()) > 0);
  await page.tap('#loop');
  assert.deepEqual(await lit(page), ['3 A♭maj7 on']);
  assert.equal(await dashed(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
  // one chord follows itself; its neighbours are not invented
  const c1 = await phoneChart({ chips: [{ d: 0, a: 0, q: 'tri', b: 4 }], psel: null }),
    p1 = await openPage(c1);
  assert.deepEqual(await strip(p1.page), ['1 Am on']);
  assert.deepEqual(p1.errors, []);
  await c1.close();
});

test('phone, strip: chords at least 62 × 46 px, four to six in view, every name whole, a long hold not wider', async () => {
  for (const [w, x, min] of [
    [390, {}, 4],
    [430, {}, 5],
    [343, { lang: 'fr', nn: 'solf' }, 3],
  ]) {
    const ctx = await phoneChart(x, landscape(w, 844)),
      { page, errors } = await openPage(ctx);
    const m = await page.evaluate(() => {
      const s = document.getElementById('ppscroll').getBoundingClientRect(),
        c = [...document.querySelectorAll('.pc')],
        r = c.map(e => e.getBoundingClientRect());
      return {
        whole: r.filter(q => q.right <= s.right + 0.5).length,
        size: r.every(q => q.width >= 60 && q.height >= 46 && q.height <= 50),
        cut: c.filter(e => e.scrollWidth > e.clientWidth).length,
        hold: r[2].width,
        end: document.getElementById('pprow').scrollWidth - r[15].right + r[0].left,
      };
    });
    assert.ok(m.whole >= min, `${w}: ${m.whole} chords whole`);
    assert.ok(m.size && !m.cut && m.hold < 110 && Math.abs(m.end) <= 1, JSON.stringify(m));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phone, strip: real touch, stopped: a swipe browses without a sound or a choice, a tap sounds once', async () => {
  const chips = M.chartChips(CANON_CHART, 4, 9, 'maj');
  const ctx = await phoneChart(
    { chips, t: 8, ct: 8, sc: 'maj', csc: 'maj', psel: null, pback: true },
    landscape(390, 650),
  );
  const { page, errors } = await openPage(ctx);
  const osc = () => page.evaluate(() => window.__osc.length);
  assert.equal((await strip(page))[0], '1 A♭ on');
  assert.equal(await scrolled(page), 0);
  await swipe(page, -180);
  await page.waitForTimeout(300);
  assert.ok((await scrolled(page)) > 100, 'the strip scrolled');
  assert.equal(await osc(), 0, 'no sound');
  assert.equal((await strip(page))[0], '1 A♭ on', 'the same chord selected');
  // another control leaves the strip where it was browsed to
  const s = await scrolled(page);
  await page.tap('#boxsw');
  near(await scrolled(page), s, 1);
  await swipe(page, 300);
  await page.waitForTimeout(300);
  assert.equal(await scrolled(page), 0);
  assert.equal(await osc(), 0);
  // up and down: the page scrolls, not the strip
  await swipe(page, 4, -90);
  assert.ok((await page.evaluate(() => scrollY)) > 40);
  assert.equal(await scrolled(page), 0);
  assert.equal(await osc(), 0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.tap('#pprow .pc[data-k="2"]');
  const one = await osc();
  assert.ok(one > 0);
  assert.deepEqual(await lit(page), ['3 Fm on', '4 Cm next']);
  // the same chord heard on its own again takes as many sounds: a tap sounds it once
  await page.waitForTimeout(400);
  await page.tap('#pprow .pc[data-k="2"]');
  assert.equal(await osc(), 2 * one);
  assert.equal(await playing(page), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, strip: real touch, playing: only a swipe that moves it holds Follow, through the loop; Follow resumes', async () => {
  const ctx = await phoneChart({ pbpm: 240 }, landscape(390, 650));
  const { page, errors } = await openPage(ctx);
  const follow = () => page.getAttribute('#ppfollow', 'aria-pressed');
  assert.equal(await page.isVisible('#ppfollow'), false, 'only while playing');
  await page.tap('#play');
  await page.tap('#pprow .pc[data-k="2"]');
  assert.ok(await playing(page));
  assert.equal((await lit(page))[0].startsWith('3 '), false, 'a tap does not move playback');
  await swipe(page, 120); // already at the start
  await swipe(page, 3, -80);
  assert.equal(await follow(), 'true');
  await page.evaluate(() => scrollTo(0, 0));
  await swipe(page, -200);
  assert.equal(await follow(), 'false');
  await page.waitForTimeout(400);
  const s = await scrolled(page);
  // it stays there while the chords change and the loop wraps
  await pos(page, /^Bar 16\b/);
  await pos(page, /^Bar 1\b/);
  near(await scrolled(page), s, 1, 'browsing is respected through the loop');
  // the button that resumes takes no row of its own and is big enough
  const f = await page.locator('#ppfollow').boundingBox(),
    p = await page.locator('#pppos').boundingBox();
  assert.ok(f.height >= 44 && f.width >= 44);
  near(f.y + f.height / 2, p.y + p.height / 2, 3);
  await page.tap('#ppfollow');
  assert.equal(await follow(), 'true');
  await page.waitForFunction(() => {
    const c = document.querySelector('.pc.on').getBoundingClientRect(),
      r = document.getElementById('ppscroll').getBoundingClientRect();
    return c.left >= r.left - 1 && c.right <= r.right + 1;
  });
  assert.deepEqual(errors, []);
  await ctx.close();
  // a chart that fits: a swipe moves nothing, Follow stays
  const c2 = await phoneChart({ chips: M.chartChips('Am | F', 4, 9, 'min'), psel: null, pbpm: 120 }),
    q = await openPage(c2);
  await q.page.tap('#play');
  await swipe(q.page, -150);
  await swipe(q.page, 150);
  assert.equal(await q.page.getAttribute('#ppfollow', 'aria-pressed'), 'true');
  assert.deepEqual(q.errors, []);
  await c2.close();
});

test('phone, strip: it follows a held chord, a split bar and the end with room ahead, and jumps back when it loops', async () => {
  const ctx = await phoneChart({ pbpm: 400 }); // faster than the slider goes: 64 beats in 10 s
  const { page, errors } = await openPage(ctx);
  await page.evaluate(() => {
    window.__log = {};
    window.__path = [];
    const sc = document.getElementById('ppscroll');
    const f = () => {
      const m = /^Bar (\d+)\.(\d)$/.exec(document.getElementById('pppos').textContent),
        c = document.querySelector('.pc.on');
      if (m && c)
        window.__log[m[1] + '.' + m[2]] ??= [
          c.querySelector('.pc-at').textContent,
          [...document.querySelectorAll('#pbeats i')].map(i => i.className[0] || '-').join(''),
          document.querySelector('.neckwrap').scrollLeft,
          document.getElementById('neck').getBoundingClientRect().top,
        ];
      if (m) window.__path.push([+m[1], Math.round(sc.scrollLeft)]);
      requestAnimationFrame(f);
    };
    f();
  });
  await page.tap('#play');
  await pos(page, /^Bar 8\b/);
  assert.equal((await lit(page))[0], '8 Fmaj7 on');
  await pos(page, /^Bar 16\.3/);
  assert.deepEqual(await lit(page), ['1 Bm7♭5 next', '16.3 B♭°7 on']);
  const [end, max] = await page.evaluate(() => {
    const s = document.getElementById('ppscroll');
    return [
      document.querySelector('.pc.on').getBoundingClientRect().right - s.getBoundingClientRect().right,
      s.scrollWidth,
    ];
  });
  assert.ok(end <= 1 && max > 0, 'the sounding last chord stays in view, whatever comes next');
  await pos(page, /^Bar 2\b/);
  await page.tap('#loop');
  const { log, path } = await page.evaluate(() => ({ log: window.__log, path: window.__path }));
  const is = (k, v) => assert.deepEqual(log[k].slice(0, 2), v, 'bar.beat ' + k);
  is('3.2', ['3', 'do--']);
  is('4.1', ['3', 'o---']); // held: the bar moves on, the chord stays
  is('14.3', ['14.3', 'ddo-']);
  is('16.2', ['15', 'do--']);
  is('16.3', ['16.3', 'ddo-']);
  assert.equal(new Set(Object.values(log).map(x => x[2] + '/' + x[3])).size, 1, 'the neck stays where it is');
  // the loop: from the end straight to the start, no position in between
  const i = path.findIndex((p, k) => k && p[0] === 1 && path[k - 1][0] === 16),
    top = path[i - 1][1];
  assert.ok(top > 500);
  assert.deepEqual(
    [...new Set(path.slice(i - 1).map(p => p[1]))].filter(x => x > 0 && x < top - 20 && x > 120),
    [],
  );
  await page.waitForFunction(() => document.getElementById('play').dataset.state === 'play', null, { timeout: 15000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, strip: the count-in shows the chord to come; Next chord off shows it on the last beat only', async () => {
  const ctx = await phoneChart({ pcount: true, pnext: false, pbpm: 120 });
  const { page, errors } = await openPage(ctx);
  assert.deepEqual(await lit(page), ['1 Bm7♭5 on']);
  await page.tap('#play');
  await pos(page, /^Count-in 2\/4/);
  assert.deepEqual(await lit(page), ['1 Bm7♭5 next']);
  assert.equal(await page.locator('#pbeats .on').count(), 0);
  await pos(page, /^Bar 1\.2/);
  assert.deepEqual(await lit(page), ['1 Bm7♭5 on']);
  await pos(page, /^Bar 1\.4/);
  await page.waitForFunction(() => document.querySelector('.pc.nx')?.dataset.k === '1');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone: Edit opens at the chord and Practice comes back to it, stopped, counting in and playing', async () => {
  const ctx = await phoneChart(
    {
      pcount: true,
      pbpm: 100,
      presets: [
        {
          name: 'A minor after hours, the long version for Sundays',
          chips: M.chartChips(ACCEPT_CHART, 4, 9, 'min'),
          bpb: 4,
          bpm: 90,
          t: 9,
          sc: 'min',
        },
      ],
    },
    landscape(320, 568),
  );
  const { page, errors } = await openPage(ctx);
  // stopped: the editor at the chord selected, and back
  await page.evaluate(() => document.querySelector('#pprow .pc[data-k="13"]').click());
  await page.waitForTimeout(400);
  const f = await midFret(page);
  await page.tap('#pmedit');
  assert.equal(await mode(page), 'edit');
  assert.equal(await page.getAttribute('#bars .chip.sel', 'data-ci'), '13');
  const inWin = await page.$eval('#bars .chip.sel', x => {
    const r = x.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= document.getElementById('tbdock').getBoundingClientRect().top;
  });
  assert.ok(inWin, 'the selected chord is in view');
  assert.equal(await playing(page), false);
  await page.evaluate(() => document.getElementById('pmprac').click());
  assert.equal(await mode(page), 'practice');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pmprac');
  assert.equal((await lit(page))[0], '14.3 E7 on');
  assert.ok(await inView(page, 13));
  near(await midFret(page), f, 0.1, 'the neck stays');
  // counting in, then playing: nothing starts, stops or starts again
  await page.evaluate(() => document.querySelector('#pprow .pc[data-k="4"]').click());
  await page.tap('#play');
  await pos(page, /^Count-in/);
  const ac = await page.evaluate(() => window.__ac.currentTime);
  await page.tap('#pmedit');
  await page.evaluate(() => document.getElementById('pmprac').click());
  assert.ok(await playing(page));
  await pos(page, /^Bar 6\b/);
  await swipe(page, 200);
  await page.tap('#pmedit');
  assert.ok(await playing(page));
  await page.waitForFunction(() => /7\/16|7 of 16|Bar 7/.test(document.getElementById('pstat').textContent));
  await page.evaluate(() => document.getElementById('pmprac').click());
  const k = await page.$eval('.pc.on', x => +x.dataset.k);
  assert.ok(k >= 5 && (await inView(page, k)), 'back at the chord sounding');
  assert.ok((await page.evaluate(() => window.__ac.currentTime)) - ac > 4, 'the same playback');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone: View, the key and label fields and the presets open at their button, inside the window, the page still', async () => {
  const check = async (page, btn, list, at) => {
    const y = await page.evaluate(() => scrollY);
    await page.tap(btn);
    const m = await page.evaluate(
      ([btn, list]) => {
        const b = document.querySelector(btn).getBoundingClientRect(),
          e = document.querySelector(list),
          p = e.getBoundingClientRect(),
          s = e.querySelector('[aria-selected=true]')?.getBoundingClientRect();
        return {
          gap: Math.min(Math.abs(p.top - b.bottom), Math.abs(b.top - p.bottom)),
          under: p.top >= b.bottom - 1,
          fits: p.left >= 0 && p.right <= innerWidth && p.top >= 0 && p.bottom <= innerHeight,
          sel: !s || (s.top >= p.top - 1 && s.bottom <= p.bottom + 1),
          focus: e.contains(document.activeElement),
          h: p.height,
        };
      },
      [btn, list],
    );
    assert.ok(m.gap <= 8 && m.fits && m.sel && m.focus && m.h >= 90, `${at} ${btn}: ${JSON.stringify(m)}`);
    if (btn.startsWith('#viewpick')) assert.ok(m.under, `${at}: View opens under its button`);
    assert.equal(await page.evaluate(() => scrollY), y, `${at} ${btn}: the page stays`);
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible(list), false);
    assert.ok(await page.evaluate(b => document.activeElement === document.querySelector(b), btn));
    assert.equal(await page.evaluate(() => scrollY), y, `${at} ${btn}: nor on closing`);
  };
  for (const [w, h] of [
    [320, 480],
    [390, 844],
    [844, 281],
  ])
    for (const view of ['map', 'one', 'run', 'prog']) {
      const ctx = await phoneChart({ view, lang: w === 320 ? 'fr' : 'en', lab: 'b' }, landscape(w, h)),
        { page, errors } = await openPage(ctx),
        at = `${w}×${h} ${view}`;
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(50);
      await check(page, '#viewpick .pk-btn', '#viewpick .pk-pop', at);
      if (view === 'prog' || view === 'map') {
        await page.tap('#keysum');
        await check(page, '#tonic .pk-btn', '#tonic .pk-pop', at);
        await check(page, '#scale .pk-btn', '#scale .pk-pop', at);
        await page.tap('#labsum');
        await check(page, '#labsel .pk-btn', '#labsel .pk-pop', at);
        await check(page, '#refsel .pk-btn', '#refsel .pk-pop', at);
        await page.tap('#labsum');
      }
      if (view === 'prog') await check(page, '#pppick button', '#pppick .mk-list', at);
      // a tap outside closes it; a choice opens the view
      await page.tap('#viewpick .pk-btn');
      await page.touchscreen.tap(w - 4, h - 4);
      assert.equal(await page.isVisible('#viewpick .pk-pop'), false, `${at}: a tap outside`);
      const to = view === 'map' ? 'one' : 'map';
      await page.tap('#viewpick .pk-btn');
      await page.tap(`#viewpick [role=option][data-v=${to}]`);
      assert.equal(await page.isVisible('#viewpick .pk-pop'), false);
      assert.equal((await saved(page)).view, to);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
});

test('short landscape: all of Play and all six strings stay in view, with a mouse too; Play and Stop move nothing', async () => {
  for (const touch of [true, false])
    for (const [w, h] of [
      [667, 375],
      [844, 390],
      [844, 281],
      [740, 320],
    ])
      for (const x of [{ cgd: -1 }, { cgd: -1, lang: 'fr', nn: 'solf', lab: 'b', ref: 'chord' }]) {
        const ctx = await phoneChart(x, touch ? landscape(w, h) : { viewport: { width: w, height: h } }),
          { page, errors } = await openPage(ctx),
          at = `${w}×${h} ${x.lang || 'en'} ${touch ? 'touch' : 'mouse'}`;
        const look = () =>
          page.evaluate(() => {
            const r = id => document.getElementById(id).getBoundingClientRect(),
              n = r('neck'),
              p = r('play');
            return {
              play: [Math.round(p.top), Math.round(p.bottom)],
              strip: Math.round(r('ppscroll').top),
              hi: Math.round(n.top),
              lo: Math.round(n.top + (n.height * 200) / 240),
              y: scrollY,
            };
          });
        const a = await look();
        assert.ok(a.play[0] >= 0 && a.play[1] <= h, `${at}: Play ${a.play}`);
        assert.ok(a.strip >= 0 && a.hi >= 0 && a.lo <= h, `${at}: ${JSON.stringify(a)}`);
        assert.equal(await page.isVisible('#keysbtn'), false);
        await page.click('#play');
        await page.waitForTimeout(250);
        assert.deepEqual(await look(), a, `${at}: playing`);
        await page.click('#play');
        await page.waitForTimeout(100);
        assert.deepEqual(await look(), a, `${at}: stopped`);
        // the shortcuts still work, the list of them too
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('l');
        assert.equal((await saved(page)).ploop, false);
        await page.keyboard.press('?');
        assert.ok(await page.isVisible('#keys'));
        await page.keyboard.press('Escape');
        // the setup opened: it scrolls in its column, Play stays
        await page.click('#keysum');
        assert.deepEqual((await look()).play[1] <= h, true, `${at}: with the key fields open`);
        assert.deepEqual(errors, []);
        await ctx.close();
      }
});

test('phone, bar overview: real bars, held and split ones; a tap selects the real start; the rest of the page is out of reach', async () => {
  const ctx = await phoneChart();
  const { page, errors } = await openPage(ctx);
  await page.tap('#pchart');
  assert.equal(await page.innerText('#chname'), 'A minor after hours');
  assert.equal(await page.innerText('#chmeta'), '16 bars · 4/4 · A minor');
  const bars = await page.$$eval('#chbars .ch-bar', b =>
    b.map(x => [...x.querySelectorAll('button')].map(s => s.innerText.replace(/\s+/g, ' ').trim()).join(' / ')),
  );
  assert.equal(bars.length, 16);
  assert.deepEqual(bars.slice(2, 5), ['3 Am7', '4 Am7 held', '5 Dm7']);
  assert.deepEqual(bars.slice(13), ['14 Esus4 / 14.3 E7', '15 Am7', '16 Am7 held / 16.3 B♭°7']);
  const tops = await page.$$eval('#chbars .ch-bar', b => b.map(x => Math.round(x.getBoundingClientRect().top)));
  assert.equal(tops.filter(t => t === tops[0]).length, 4, 'four bars across');
  // the held bar 4 is the chord of bar 3
  await page.tap('#chbars button[data-b="4"]');
  assert.equal(await page.innerText('#chsel'), 'Bar 3 · Beat 1 · Am7 · 8 beats');
  assert.equal(await page.getAttribute('#chbars [aria-current]', 'data-b'), '3');
  assert.equal(await playing(page), false);
  await page.tap('#chbars button[data-b="14"][data-k="12"]');
  assert.equal(await page.innerText('#chsel'), 'Bar 14 · Beat 1 · Esus4 · 2 beats');
  // behind the sheet nothing takes the focus; Play and Sound do. Esc closes it and the focus comes back
  const reach = await page.evaluate(() =>
    ['keysum', 'pppick', 'boxsw', 'pfretbtn', 'play', 'loop', 'psoundbtn'].map(
      id => !document.getElementById(id).closest('[inert]'),
    ),
  );
  assert.deepEqual(reach, [false, false, false, false, true, true, true]);
  // playing with the sheet open: taps change nothing, the bar follows
  await page.tap('#play');
  await page.waitForFunction(() => /^Bar 15 · Beat 1 · Am7/.test(document.getElementById('chsel').textContent), null, {
    timeout: 9000,
  });
  await page.tap('#chbars button[data-b="1"]');
  assert.match(await page.innerText('#chsel'), /^Bar 15/);
  assert.match(await page.innerText('#chhint'), /Stop/);
  const t0 = await page.evaluate(() => window.__osc.length);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#chsheet'), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pchart');
  assert.equal(await page.locator('[inert]').count(), 0);
  assert.equal(await playing(page), true, 'closing the chart does not stop the music');
  assert.equal(await page.evaluate(() => window.__osc.length), t0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, bar overview: 32 bars open at the current one; long names take fewer columns; the same on its side', async () => {
  const chips = M.chartChips(Array(8).fill('C | G | Am | F').join(' | '), 4, 0, 'maj');
  const ctx = await phoneChart({ chips, psel: null, t: 0, ct: 0, sc: 'maj', csc: 'maj' }, landscape(390, 650));
  const { page, errors } = await openPage(ctx);
  await page.evaluate(() => document.querySelector('#pprow .pc[data-k="30"]').click());
  await page.tap('#pchart');
  const inBody = () =>
    page.evaluate(() => {
      const c = document.querySelector('#chbars .on').getBoundingClientRect(),
        b = document.getElementById('chbody').getBoundingClientRect();
      return c.top >= b.top - 1 && c.bottom <= b.bottom + 1;
    });
  assert.ok(await inBody(), 'bar 31 in view');
  // on its side the chart stays open beside Play
  await rotate(page, 844, 390);
  assert.ok(await page.isVisible('#chsheet'));
  assert.ok(await inBody());
  const [sheet, play] = [await page.locator('#chsheet').boundingBox(), await page.locator('#play').boundingBox()];
  assert.ok(play.x + play.width <= sheet.x && play.y + play.height <= 390, 'Play beside the chart');
  // a tablet-sized window has the whole strip instead: the sheet goes, the choice of mode stays
  await rotate(page, 1024, 768);
  assert.equal(await page.isVisible('#chsheet'), false);
  assert.equal(await page.locator('[inert]').count(), 0);
  assert.equal(await mode(page), 'practice');
  assert.ok(await page.isVisible('#pmedit'));
  assert.equal((await saved(page)).pview, '');
  assert.deepEqual(errors, []);
  await ctx.close();
  // text zoomed: names that do not fit four across go two across, whole
  const c2 = await phoneChart({ nn: 'solf' }, landscape(343, 667)),
    p2 = await openPage(c2);
  await p2.page.addStyleTag({ content: '.ch-sym { font-size: 26px !important; }' });
  await p2.page.tap('#pchart');
  const cut = await p2.page.$$eval('.ch-sym', s => s.filter(x => x.scrollWidth > x.clientWidth + 1).length);
  assert.equal(cut, 0);
  assert.equal(await p2.page.evaluate(() => document.getElementById('chbars').style.getPropertyValue('--cols')), '2');
  assert.deepEqual(p2.errors, []);
  await c2.close();
});

test('phone, Edit: presets with Save as…, transpose, meter, share; a draft survives a rotation', async () => {
  const ctx = await phoneChart();
  const { page, errors } = await openPage(ctx);
  await page.tap('#pmedit');
  assert.equal(await page.isVisible('#preset'), false, 'the name shows once');
  await page.tap('#pbpb button');
  await page.tap('#pbpb [role=option][data-v="3"]');
  await page.tap('#ptrans button');
  await page.tap('#ptrans [role=option][data-v="2"]');
  await savePreset(page, 'In B');
  assert.equal(await page.innerText('#pppick .mk-mval'), 'In B');
  assert.match(await page.innerText('#pnote'), /In B/);
  await page.tap('#pppick button');
  assert.ok(await page.isVisible('#pppick [role=option][data-v="del"]'));
  await page.keyboard.press('Escape');
  await page.tap('#psharebtn');
  assert.match(await page.inputValue('#plink'), /#p=/);
  await page.tap('#pshclose');
  await page.tap('#preharm');
  assert.ok(await page.isVisible('#prhbox'));
  await page.tap('#rhcancel');
  await page.tap('#pmprac');
  await page.tap('#pchart');
  assert.equal(await page.innerText('#chmeta'), '22 bars · 3/4 · B minor');
  await page.tap('#chdone');
  await page.tap('#pppick button');
  assert.equal(await page.locator('#pppick [data-v="save"]').count(), 0, 'Practice picks only');
  await page.keyboard.press('Escape');
  await page.tap('#pmedit');
  await page.tap('#pchartbtn');
  await page.fill('#chart', 'Am | Xq7');
  await rotate(page, 844, 390);
  assert.equal(await page.inputValue('#chart'), 'Am | Xq7');
  await rotate(page, 390, 844);
  await page.tap('#pmprac');
  assert.equal(await mode(page), 'edit');
  assert.match(await page.innerText('#perr'), /error/);
  await page.fill('#chart', 'Am | F');
  await page.tap('#pmprac');
  assert.equal(await mode(page), 'practice');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pmprac');
  assert.deepEqual(await strip(page), ['1 Am on', '2 F next']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// A chart of n bars in 4/4 on the tonic, or the given letter chart, in A minor.
const bars = (n, extra = {}) => ({
  chips: Array.from({ length: n }, (_, i) => ({ d: i % 7, a: 0, q: '7th', b: 4 })),
  psel: null,
  ...extra,
});
const IIVI = { t: 8, ct: 8, sc: 'maj', csc: 'maj', psel: 'b:iiVI', cg: 2, ploop: false };
IIVI.chips = [
  { d: 1, a: 0, q: '7th', b: 4 },
  { d: 4, a: 0, q: '7th', b: 4 },
  { d: 0, a: 0, q: '7th', b: 8 },
];
const inline = async page => (await page.isVisible('#chbars')) && !(await page.isVisible('#chsheet'));
const cells = page =>
  page.$$eval('#chbars button', b => b.map(x => x.innerText.replace(/\s+/g, ' ').trim() + (x.ariaCurrent ? ' *' : '')));

test('phone, switch: 132 × 46 px, never moves: both languages, sizes, a long name, a later chord, counting in, playing', async () => {
  const long = 'A minor after hours, the long version for Sundays',
    chips = M.chartChips(ACCEPT_CHART, 4, 9, 'min');
  const x = {
    presets: [{ name: long, chips, bpb: 4, bpm: 90, t: 9, sc: 'min' }],
    pcount: true,
    pbpm: 100,
    pback: true,
  };
  const boxes = page =>
    page.evaluate(() =>
      ['pmsw', 'pmprac', 'pmedit'].flatMap(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [r.x + scrollX, r.y + scrollY, r.width, r.height];
      }),
    );
  for (const [w, h] of [
    [320, 480],
    [343, 550],
    [390, 676],
    [430, 932],
    [667, 375],
    [844, 281],
  ]) {
    let first = null;
    for (const lang of ['en', 'fr']) {
      const ctx = await phoneChart({ ...x, lang }, landscape(w, h)),
        { page, errors } = await openPage(ctx),
        at = `${w}×${h} ${lang}`;
      const a = await boxes(page);
      if (first) near(a[0], first[0], 1, `${at}: the same place in both languages`);
      first = a;
      near(a[2], 132, 1, at);
      near(a[3], 46, 1, at);
      const t = await page.evaluate(() => {
        const n = document.querySelector('#pppick .mk-mval'),
          s = document.getElementById('pmsw').getBoundingClientRect(),
          b = document.querySelector('#pppick button').getBoundingClientRect();
        return {
          cut: n.scrollWidth > n.clientWidth,
          apart: b.right <= s.left,
          caps: [...document.querySelectorAll('.pmsw > button')].every(e => {
            const c = e.querySelector('span').getBoundingClientRect(),
              r = e.getBoundingClientRect();
            return e.querySelector('svg').getClientRects().length && c.left >= r.left + 3 && c.right <= r.right - 3;
          }),
          wide: document.documentElement.scrollWidth,
        };
      });
      assert.ok(t.cut && t.apart && t.caps && t.wide <= w, `${at}: ${JSON.stringify(t)}`);
      const both = async why => {
        for (const id of ['pmedit', 'pmprac']) {
          await page.tap('#' + id);
          assert.equal(await page.evaluate(() => document.activeElement.id), id);
          (await boxes(page)).forEach((v, i) => near(v, a[i], 1, `${at}, ${why}, ${id}`));
        }
      };
      await both('the first chord');
      await page.evaluate(() => document.querySelector('#pprow .pc[data-k="13"]').click());
      await both('a later chord');
      await page.evaluate(() => document.querySelector('#pprow .pc[data-k="2"]').click());
      await page.tap('#play');
      const n = await page.evaluate(() => window.__osc.length);
      await both('counting in');
      assert.equal(await page.getAttribute('#play', 'data-state'), 'stop');
      if (lang === 'en' && w === 390) {
        await pos(page, /^Bar 4\b/);
        await both('a held chord playing');
        assert.equal(await page.getAttribute('#play', 'data-state'), 'stop');
      }
      assert.ok((await page.evaluate(() => window.__osc.length)) >= n);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  }
  // a wide window made narrow, and back
  for (const pview of ['edit', '']) {
    const ctx = await phoneChart({ pview }, landscape(1024, 768)),
      { page, errors } = await openPage(ctx);
    await rotate(page, 390, 844);
    assert.equal(await page.innerText('#pppick .mk-mval'), 'A minor after hours');
    if (!pview) assert.equal(await page.innerText('#pchart .pch > span'), '16 bars · 4/4');
    await rotate(page, 1024, 768);
    if (!pview) assert.equal(await page.innerText('#pppos'), '16 bars · 4/4');
    assert.deepEqual(await page.$eval('.ptop', e => [...e.children].map(c => c.id || c.className)), [
      'pmsw',
      'prac',
      'striphead',
    ]);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phone, overview in one row: A♭ ii–V–I, 3 chords in 4 bars; bar 4 selects bar 3; no playback; playing it follows', async () => {
  const ctx = await phoneChart(IIVI, landscape(390, 676));
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.getAttribute('#pchart', 'aria-label'), 'Open bar overview, 4 bars, 4/4');
  assert.equal(await page.innerText('#pppos'), '');
  await page.tap('#pchart');
  assert.ok(await inline(page));
  assert.equal(await page.isVisible('#ppscroll'), false, 'it replaces the strip');
  assert.equal(await page.getAttribute('#pchart', 'aria-expanded'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pchart');
  assert.deepEqual(await cells(page), ['1 B♭m7 *', '2 E♭7', '3 A♭maj7', '4 A♭maj7 held']);
  assert.equal(await page.locator('[inert]').count(), 0);
  const seen = await visible(
    page,
    ['pmsw', 'neck', 'play', 'psoundbtn', 'chbars'].filter(i => i !== 'neck'),
  );
  assert.equal(seen.length, 4);
  const n = await page.locator('.neckwrap').boundingBox(),
    d = await page.locator('#tbdock').boundingBox();
  assert.ok(n.y + n.height <= d.y, 'the whole neck above the bar with Play');
  const y = n.y;
  await page.tap('#chbars button[data-b="4"]');
  assert.deepEqual(await cells(page), ['1 B♭m7', '2 E♭7', '3 A♭maj7 *', '4 A♭maj7 held']);
  assert.ok(await inline(page), 'it stays open');
  assert.equal(await page.innerText('#pppos'), 'Start at bar 3');
  assert.equal(await playing(page), false);
  assert.equal((await page.locator('.neckwrap').boundingBox()).y, y, 'the neck does not move');
  // playing: the bar goes on inside the held chord, a tap changes nothing, closing stops nothing
  await page.evaluate(() => {
    const e = document.getElementById('pbpm');
    e.value = 200;
    e.dispatchEvent(new Event('input'));
  });
  await page.tap('#play');
  await page.waitForFunction(() => document.querySelector('#chbars [aria-current]')?.dataset.b === '4');
  await page.tap('#chbars button[data-b="1"]');
  assert.notEqual(await page.getAttribute('#chbars [aria-current]', 'data-b'), '1');
  await page.waitForFunction(() => document.getElementById('play').dataset.state === 'play');
  await page.tap('#pchart');
  assert.equal(await page.isVisible('#chbars'), false);
  assert.deepEqual(await lit(page), ['3 A♭maj7 on']);
  // Edit closes it, the chord stays; a preset closes it too
  await page.tap('#pchart');
  await page.tap('#pmedit');
  assert.equal(await page.getAttribute('#bars .chip.sel', 'data-ci'), '2');
  await page.tap('#pmprac');
  assert.equal(await inline(page), false);
  assert.ok(await page.isVisible('#ppscroll'));
  await page.tap('#pchart');
  await page.tap('#pppick button');
  await page.tap('#pppick [role=option][data-v="b:IVviIV"]');
  assert.equal(await inline(page), false);
  assert.equal(await page.getAttribute('#pchart', 'aria-expanded'), 'false');
  // Escape
  await page.tap('#pchart');
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#pchart', 'aria-expanded'), 'false');
  // on its side it stays, or gives the strip back; a tablet has none of it
  await page.tap('#pchart');
  await rotate(page, 844, 390);
  assert.ok(await inline(page));
  await rotate(page, 1024, 768);
  assert.equal(await page.isVisible('#chbars'), false);
  assert.ok(await page.isVisible('#ppscroll'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, overview: one row up to 4 bars, a sheet from 5; split, partial and 3/4 bars; the first and last targets', async () => {
  const letters = c => ({ chips: M.chartChips(c, 4, 9, 'min'), psel: null });
  const cases = [
    ['1 bar', bars(1), '1 bar · 4/4', true, 1],
    ['4 bars', bars(4), '4 bars · 4/4', true, 4],
    ['5 bars', bars(5), '5 bars · 4/4', false, 5],
    ['8 bars', bars(8), '8 bars · 4/4', false, 8],
    ['32 bars', bars(32), '32 bars · 4/4', false, 32],
    ['one chord over 8 bars', { chips: [{ d: 0, a: 0, q: 'tri', b: 32 }], psel: null }, '8 bars · 4/4', false, 8],
    ['six changes', letters('Am G | F E7 | Dm | E7'), '4 bars · 4/4', true, 6],
    [
      'partial last bar',
      { chips: [4, 4, 4, 2].map((b, d) => ({ d, a: 0, q: 'tri', b })), psel: null },
      '4 bars · 4/4',
      true,
      4,
    ],
    ['3/4', { ...bars(4), bpb: 3 }, '6 bars · 3/4', false, 8],
    ['four in a bar', letters('Am G F E7 | Am | F | E7'), '4 bars · 4/4', false, 7, 676],
  ];
  for (const [name, x, label, row, n, h = 844] of cases) {
    const ctx = await phoneChart(x, landscape(430, h)),
      { page, errors } = await openPage(ctx);
    assert.equal(await page.innerText('#pchart .pch > span'), label, name);
    await page.tap('#pchart');
    assert.equal(await inline(page), row, name);
    assert.equal(await page.isVisible('#chsheet'), !row, name);
    const b = page.locator('#chbars button');
    assert.equal(await b.count(), n, name);
    const m = await page.evaluate(() => ({
      small: [...document.querySelectorAll('#chbars button')].filter(e => e.offsetWidth < 44 || e.offsetHeight < 44)
        .length,
      cut: [...document.querySelectorAll('.ch-sym')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
      wide: document.documentElement.scrollWidth,
      tops: new Set([...document.querySelectorAll('.ch-bar')].map(e => e.offsetTop)).size,
    }));
    assert.deepEqual([m.small, m.cut, m.wide <= 430, !row || m.tops === 1], [0, 0, true, true], name);
    for (const i of [n - 1, 0]) {
      const k = await b.nth(i).getAttribute('data-k');
      await b.nth(i).tap();
      assert.equal(await page.getAttribute('#chbars [aria-current]', 'data-k'), k, name);
    }
    assert.equal(await playing(page), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // nothing to show: Edit, with the switch and no overview
  const ctx = await phoneChart({ chips: [], psel: null }),
    { page, errors } = await openPage(ctx);
  assert.equal(await mode(page), 'edit');
  assert.equal(await page.getAttribute('#pmprac', 'aria-disabled'), 'true');
  assert.equal(await page.isVisible('#pchart'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, overview: 16 bars, E7 at 14.3, Done, Play starts there; only looking leaves a browsed strip and Follow', async () => {
  const ctx = await phoneChart({ pcount: true, pbpm: 160, pback: true }, landscape(390, 676));
  const { page, errors } = await openPage(ctx);
  await swipe(page, -220);
  await page.waitForTimeout(400);
  const s = await scrolled(page);
  assert.ok(s > 100);
  await page.tap('#pchart');
  await page.tap('#chdone');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pchart');
  near(await scrolled(page), s, 1, 'browsed, looked, back where it was');
  await page.tap('#pchart');
  await page.tap('#chbars button[data-b="16"][data-k="14"]');
  assert.equal(await page.innerText('#chsel'), 'Bar 15 · Beat 1 · Am7 · 6 beats');
  await page.tap('#chbars button[data-b="16"][data-k="15"]');
  assert.match(await page.innerText('#chsel'), /^Bar 16 · Beat 3 · B♭°7/);
  await page.waitForTimeout(300);
  const o = await page.evaluate(() => window.__osc.length);
  await page.tap('#chbars button[data-b="14"][data-k="13"]');
  assert.equal(await page.innerText('#chsel'), 'Bar 14 · Beat 3 · E7 · 2 beats');
  const one = (await page.evaluate(() => window.__osc.length)) - o;
  assert.ok(one > 0);
  assert.ok(await page.isVisible('#chsheet'), 'it stays open');
  await page.tap('#chdone');
  assert.equal((await lit(page))[0], '14.3 E7 on');
  assert.ok(await inView(page, 13));
  assert.equal(await page.innerText('#pppos'), 'Start at 14.3');
  assert.equal(await playing(page), false);
  assert.equal(await page.evaluate(() => window.__osc.length), o + one, 'closing sounds nothing');
  await page.tap('#play');
  await pos(page, /^Bar 14\.3$/);
  // held by hand, Follow stays held through the overview; followed, the strip is at the chord sounding
  await swipe(page, 250);
  assert.equal(await page.getAttribute('#ppfollow', 'aria-pressed'), 'false');
  await page.waitForTimeout(400);
  const t = await scrolled(page);
  await page.tap('#pchart');
  assert.equal(await page.innerText('#chhint'), 'Stop to choose another place to start.');
  await page.tap('#chdone');
  near(await scrolled(page), t, 1);
  assert.equal(await page.getAttribute('#ppfollow', 'aria-pressed'), 'false');
  await page.tap('#ppfollow');
  await page.tap('#pchart');
  await pos(page, /^Bar 4\b/);
  assert.equal(await page.getAttribute('#chbars [aria-current]', 'data-b'), '4', 'the bar goes on in a held chord');
  await page.tap('#chdone');
  assert.ok(await inView(page, +(await page.getAttribute('.pc.on', 'data-k'))));
  assert.ok(await playing(page));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, the row under the strip: one line, nothing cut or moved, stopped, counting in, playing and held', async () => {
  for (const [w, h, meter] of [
    [320, 480],
    [343, 550],
    [390, 676, true],
    [430, 932, true],
    [667, 375],
    [844, 281],
  ])
    for (const lang of ['en', 'fr']) {
      const ctx = await phoneChart({ lang, pcount: true, pbpm: 200 }, landscape(w, h)),
        { page, errors } = await openPage(ctx),
        at = `${w}×${h} ${lang}`;
      const look = async why => {
        const m = await page.evaluate(() => {
          const e = ['pchart', 'pppos', 'ppfollow', 'pbeats']
            .map(id => document.getElementById(id))
            .filter(e => e.getClientRects().length)
            .map(e => [e.id, e.getBoundingClientRect()]);
          return {
            lap: e.some(([, r], i) => i && r.left < e[i - 1][1].right - 0.5),
            mid:
              Math.max(...e.map(([, r]) => (r.top + r.bottom) / 2)) -
              Math.min(...e.map(([, r]) => (r.top + r.bottom) / 2)),
            end: e.at(-1)[1].right,
            cut: document.getElementById('pppos').scrollWidth > document.getElementById('pppos').clientWidth + 1,
            pill: [e[0][1].x, e[0][1].y, e[0][1].width],
            neck: document.getElementById('neck').getBoundingClientRect().top + scrollY,
          };
        });
        assert.ok(!m.lap && !m.cut && m.mid <= 1.5 && m.end <= w, `${at} ${why}: ${JSON.stringify(m)}`);
        return [...m.pill.filter((_, i) => i !== 1), m.neck];
      };
      if (meter && lang === 'en') assert.equal(await page.innerText('#pchart .pch > span'), '16 bars · 4/4', at);
      const a = await look('stopped');
      await page.evaluate(() => document.querySelector('#pprow .pc[data-k="15"]').click());
      assert.deepEqual(await look('16.3'), a, at);
      await page.tap('#play');
      assert.deepEqual(await look('counting in'), a, at);
      await pos(page, /16\.3$/);
      await swipe(page, 150);
      assert.deepEqual(await look('held'), a, at);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
});

test('phone, Progression: the Fretboard and Sound popups open at their buttons, whole, the page still', async () => {
  for (const [w, h] of [
    [320, 568],
    [390, 664],
    [390, 844],
    [844, 281],
    [667, 375],
  ])
    for (const lang of ['en', 'fr']) {
      const ctx = await phoneChart({ lang, pvoice: 'triad' }, landscape(w, h)),
        { page, errors } = await openPage(ctx);
      for (const [btn, panel, first] of [
        ['#pfretbtn', '#pfret', '#ptones'],
        ['#psoundbtn', '#psound', '#pclick'],
      ]) {
        const at = `${w}×${h} ${lang} ${panel}`;
        if (w < 600) await page.$eval(btn, e => e.scrollIntoView({ block: 'center' }));
        const y = await page.evaluate(() => scrollY);
        await page.tap(btn);
        assert.ok(await page.isVisible(first), at);
        const m = await page.evaluate(
          ([btn, panel]) => {
            const b = document.querySelector(btn).getBoundingClientRect(),
              p = document.querySelector(panel).getBoundingClientRect(),
              n = document.querySelector('.neckwrap').getBoundingClientRect();
            return {
              gap: Math.min(Math.abs(p.top - b.bottom), Math.abs(b.top - p.bottom)),
              side: p.left <= b.right && p.right >= b.left,
              fits: p.left >= 0 && p.right <= innerWidth && p.top >= 0 && p.bottom <= innerHeight,
              out: [...document.querySelectorAll(panel + ' button')]
                .filter(e => e.getClientRects().length)
                .map(e => [e.id || e.textContent, e.getBoundingClientRect()])
                .filter(
                  ([, r]) => r.left < p.left || r.right > p.right || r.top < p.top - 0.5 || r.bottom > p.bottom + 0.5,
                )
                .map(([id, r]) => `${id} ${r.top} to ${r.bottom} in ${p.top} to ${p.bottom}`),
              neck: innerWidth < 600 || p.right <= n.left + 1,
            };
          },
          [btn, panel],
        );
        assert.ok(m.gap <= 8 && m.side && m.fits && !m.out.length && m.neck, `${at}: ${JSON.stringify(m)}`);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => scrollY), y, `${at}: the page stays`);
        assert.equal(await page.isVisible(first), false, at);
      }
      assert.deepEqual(errors, []);
      await ctx.close();
    }
});

test('phone, Progression: Fretboard and Sound popups, keys, and a pan kept through chords, panels and rotation', async () => {
  const ctx = await phoneChart({ pbpm: 200 });
  const { page, errors } = await openPage(ctx);
  assert.equal(await page.isVisible('#ptones'), false);
  await page.tap('#pfretbtn');
  await page.tap('#pvoice button');
  await page.tap('#pvoice [role=option][data-v=triad]');
  assert.ok(await page.isVisible('#pset'), 'the string set, in the open sheet');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#pvoice'), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pfretbtn');
  // the shortcuts of controls in a closed sheet work with a keyboard
  await page.keyboard.press('t');
  assert.equal((await saved(page)).ptones, true);
  await page.tap('#play');
  await page.tap('#psoundbtn');
  await page.tap('#pclick');
  assert.equal((await saved(page)).pclick, true);
  assert.equal(await playing(page), true);
  await page.tap('#psoundbtn');
  assert.equal(await page.isVisible('#pclick'), false, 'its button closes it');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'psoundbtn');
  assert.equal(await page.isVisible('#pguide'), false, 'Guide tones is in the Fretboard popup');
  await page.tap('#pfretbtn');
  await page.tap('#pguide');
  assert.equal((await saved(page)).pguide, true);
  await page.tap('#pfretbtn');
  // panned away, the neck stays there while the chords change, with panels and turned
  await panNeck(page, -300);
  const f = await midFret(page);
  await page.waitForTimeout(1500);
  await page.tap('#pchart');
  await page.tap('#chdone');
  near(await midFret(page), f, 0.1, 'the pan is kept');
  await rotate(page, 844, 390);
  near(await midFret(page), f, 0.6, 'on its side');
  await rotate(page, 390, 844);
  near(await midFret(page), f, 0.6, 'and back');
  assert.equal(await playing(page), true);
  // every control is there once, in its own place again on a wide window
  await rotate(page, 1280, 800);
  const order = await page.$$eval('#tbar [data-for~=prog]', e =>
    e.filter(x => x.getClientRects().length && x.id !== 'keysbtn').map(x => x.id),
  );
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } }),
    q = await openPage(fresh);
  await goView(q.page, 'prog', { practice: true });
  await q.page.click('#boxsw');
  await q.page.click('#pvoice button');
  await q.page.click('#pvoice [role=option][data-v=triad]');
  assert.deepEqual(
    order,
    await q.page.$$eval('#tbar [data-for~=prog]', e =>
      e.filter(x => x.getClientRects().length && x.id !== 'keysbtn').map(x => x.id),
    ),
  );
  await fresh.close();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone, Progression: Play brings the chords and the neck above the bottom bar on a short phone', async () => {
  const ctx = await phoneChart({ lang: 'fr', nn: 'solf', lab: 'b', ref: 'chord' }, landscape(390, 600));
  const { page, errors } = await openPage(ctx);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(100);
  await page.tap('#play');
  await page.waitForFunction(() => {
    const r = id => document.getElementById(id).getBoundingClientRect();
    return r('ppscroll').top >= 0 && r('neck').bottom <= r('tbdock').top + 1;
  });
  assert.deepEqual(errors, []);
  await ctx.close();
});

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
import {
  AUDIO_SPY,
  AUDIO_BLOCKED,
  AUDIO_HANGS,
  DEFAULT_RUN,
  STOP_WHILE_SCHEDULED,
  playRing,
  pickLang,
  chooseStart,
} from './support.mjs';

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
      await page.click(`#view button[data-v=${v}]`);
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
  await page.click('#nn button[data-v=solf]'); // solfège note names
  assert.match(await page.innerText('#now'), /^La /);
  assert.match(await page.innerText('#noteline'), /Do♯/);
  await page.click('#nn button[data-v=abc]');
  assert.match(await page.innerText('#now'), /^A /);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the page is called Neckster, with its tagline, in English and French', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const seen = {};
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    seen[lang] = await page.evaluate(() => ({
      h1: document.querySelector('h1').textContent,
      tagline: document.querySelector('.tagline').textContent,
      title: document.title,
    }));
  }
  assert.deepEqual(seen, {
    en: {
      h1: 'Neckster',
      tagline: 'Guitar fretboard trainer',
      title: 'Neckster – guitar fretboard trainer: scales, diagonal runs, CAGED shapes',
    },
    fr: {
      h1: 'Neckster',
      tagline: 'Entraîneur de manche de guitare',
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

test('top groups and View buttons come in the new order', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const ids = await page.$$eval('header .ctl > .grp', gs => gs.map(g => g.querySelector('.seg').id));
  assert.deepEqual(ids, ['view', 'scale', 'tonic', 'nn']);
  assert.deepEqual(await page.$$eval('#view button', bs => bs.map(b => b.dataset.v)), ['map', 'one', 'run', 'prog']);
  assert.equal(await page.locator('#lab').count(), 0, 'the Labels group is gone');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the language menu sits at the bottom left, before the footer note, and works with mouse and keyboard', async () => {
  for (const width of [1280, 700, 400]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    const { page, errors } = await openPage(ctx);
    const btn = page.locator('#langbtn'),
      menu = page.locator('#langmenu');
    // bottom left: the first thing in the footer, on the same line as the footer note, left of it
    const b = await btn.boundingBox(),
      note = await page.locator('.foot p').boundingBox(),
      last = await page.locator('section.band').last().boundingBox();
    assert.ok(b.height >= 44 && b.width >= 44, `${width}: button at least 44 px to tap`);
    assert.ok(b.x <= Math.max(0.04 * width, 16), `${width}: button at the left edge`);
    assert.ok(b.y >= last.y + last.height, `${width}: button below the rest of the page`);
    assert.ok(b.x + b.width <= note.x, `${width}: button left of the footer note`);
    assert.ok(Math.abs(b.y + b.height / 2 - (note.y + note.height / 2)) < note.height / 2 + 1, `${width}: same line`);
    const fs = sel => page.$eval(sel, e => parseFloat(getComputedStyle(e).fontSize));
    const [bf, nf] = [await fs('#langbtn'), await fs('.foot p')];
    assert.ok(bf > nf && bf <= nf + 2, `${width}: button text a bit bigger than the note (${bf} vs ${nf})`);
    assert.equal(await btn.innerText(), 'EN');
    assert.equal(await btn.getAttribute('aria-label'), 'Language: English');
    assert.equal(await btn.getAttribute('aria-haspopup'), 'menu');
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    assert.equal(await menu.isVisible(), false);
    // mouse: open, both languages listed with flag and code, the current one checked
    await btn.click();
    assert.equal(await btn.getAttribute('aria-expanded'), 'true');
    assert.equal(await menu.getAttribute('role'), 'menu');
    const items = await page.$$eval('#langmenu [role=menuitemradio]', bs =>
      bs.map(x => [
        x.dataset.v,
        x.querySelector('b').textContent,
        x.getAttribute('aria-checked'),
        !!x.querySelector('svg.flag'),
      ]),
    );
    assert.deepEqual(items, [
      ['en', 'EN', 'true', true],
      ['fr', 'FR', 'false', true],
    ]);
    for (const it of await page.$$('#langmenu [role=menuitemradio]')) {
      const r = await it.boundingBox();
      assert.ok(r.height >= 44, `${width}: menu item at least 44 px`);
      assert.ok(r.x >= 0 && r.x + r.width <= width, `${width}: menu item on screen`);
      assert.ok(r.y >= 0 && r.y + r.height <= (await btn.boundingBox()).y, `${width}: menu opens above the button`);
    }
    assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'en', 'focus on the current language');
    // a click outside closes it
    await page.click('h1');
    assert.equal(await menu.isVisible(), false);
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    await page.click('#langbtn');
    await page.click('#langmenu [data-v=fr]');
    assert.equal(await menu.isVisible(), false);
    assert.equal(await btn.innerText(), 'FR');
    assert.equal(await btn.getAttribute('aria-label'), 'Langue : Français');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr');
    assert.equal(await page.innerText('#view button[data-v=map]'), 'Plan du manche');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).lang), 'fr');
    // keyboard: Enter opens on the current language, arrows move (wrapping), Escape closes back on the button
    await page.focus('#langbtn');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'fr');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'en');
    await page.keyboard.press('Escape');
    assert.equal(await menu.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'langbtn');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr', 'Escape changes nothing');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.v), 'en');
    await page.keyboard.press('Enter');
    assert.equal(await btn.innerText(), 'EN');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'langbtn', 'focus back on the button');
    assert.equal(await page.locator('#langmenu [data-v=en]').getAttribute('aria-checked'), 'true');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('the Degrees switch shows degrees on the neck and keeps note names elsewhere', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const sw = page.locator('#degsw');
  assert.equal(await sw.getAttribute('role'), 'switch');
  assert.equal(await sw.getAttribute('aria-checked'), 'false');
  assert.ok((await sw.boundingBox()).height >= 44, 'switch is at least 44 px tall');
  assert.ok((await sw.getAttribute('data-tip')).length > 10, 'switch has a tooltip');
  const dots = () => page.$$eval('#neck g[data-s] text', ts => [...new Set(ts.map(t => t.textContent))].sort());
  const line = await page.innerText('#noteline');
  assert.deepEqual(await dots(), ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯']);
  await sw.click();
  assert.equal(await sw.getAttribute('aria-checked'), 'true');
  assert.deepEqual(await dots(), ['1', '2', '3', '4', '5', '6', '7']);
  assert.equal(await page.innerText('#noteline'), line, 'note line keeps note names');
  assert.match(await page.innerText('#now'), /^A /);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')).lab), 'd');
  await page.click('#nn button[data-v=solf]');
  assert.deepEqual(await dots(), ['1', '2', '3', '4', '5', '6', '7'], 'degrees stay on in solfège');
  assert.match(await page.innerText('#noteline'), /Do♯/);
  // keyboard: focus the switch and press Space to turn it off
  await page.focus('#degsw');
  await page.keyboard.press('Space');
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'false');
  assert.ok((await dots()).includes('Do♯'));
  await pickLang(page, 'fr');
  assert.equal(await page.innerText('#degsw'), 'Degrés');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('there is one Scale button for each scale in SC, in the same order', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const keys = await page.evaluate(() => Object.keys(window.__fn.SC));
  const buttons = await page.$$eval('#scale button', bs => bs.map(b => b.dataset.v));
  assert.deepEqual(buttons, keys);
  assert.deepEqual(await page.$$eval('#scale button', bs => bs.map(b => b.textContent)), [
    'Major',
    'Natural minor',
    'Harmonic minor',
    'Major pent.',
    'Minor pent.',
  ]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Neck map with the box on outlines the current CAGED shape, and the arrows walk along the neck', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=map]');
  await page.click('#boxsw');
  await page.click('#scale button[data-v=Mpent]');
  await page.click('#tonic button[data-v="0"]');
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
  assert.equal(await page.innerText('#cgname'), 'Forme de mi (motif 1)');
  assert.equal(await page.innerText('#cgfrets'), 'Cases 19 à 22');
  // minor scales name the shapes after the minor tonic (C minor, then A minor: the shape nearest frets 17-20)
  await page.click('#scale button[data-v=mpent]');
  await page.click('#tonic button[data-v="9"]');
  assert.equal(await page.innerText('#cgname'), 'Forme de mi (motif 1)');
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
    await page.click(`#view button[data-v=${v}]`);
    assert.equal(await sw.getAttribute('aria-pressed'), 'false', `${v}: off by default`);
    assert.ok((await sw.boundingBox()).height >= 44, 'switch is at least 44 px tall');
    assert.ok((await sw.getAttribute('data-tip')).length > 40, 'switch has a tooltip');
    assert.equal(await outline(), 0);
    assert.equal(await shown('#cgprev'), false, `${v}: no shape navigation with the box off`);
  }
  // Neck map: playback controls only with the box on
  await page.click('#view button[data-v=map]');
  for (const id of ['#play', '#loop', '#bpm', '#dir']) assert.equal(await shown(id), false, `${id} hidden`);
  await sw.click();
  assert.equal(await sw.getAttribute('aria-pressed'), 'true');
  assert.equal(await outline(), 1);
  for (const id of ['#play', '#loop', '#bpm', '#dir', '#cgprev', '#cgname', '#cgnext'])
    assert.equal(await shown(id), true, `${id} shown`);
  // the other view keeps its own setting
  await page.click('#view button[data-v=run]');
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
  await page.click('#view button[data-v=map]');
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
  await page.click('#view button[data-v=map]');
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
  await page.click('#view button[data-v=run]');
  const before = await brightNotes(page);
  await page.click('#boxsw');
  assert.equal(await page.locator('#boxshape').count(), 1);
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
  await page.click('#view button[data-v=run]');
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
  await page.click('#view button[data-v=map]');
  await page.click('#boxsw');
  while (!(await page.isDisabled('#cgprev'))) await page.click('#cgprev');
  assert.equal(await page.innerText('#cgname'), 'A shape (pattern 4)');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 0 to 2');
  const bright = await brightNotes(page);
  for (const k of ['0-0', '1-0', '3-0', '4-0', '5-0']) assert.ok(bright.includes(k), `open string ${k} in the shape`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('during chain playback the box is hidden, and it comes back when playback stops', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  await page.click('#boxsw');
  await page.click('#cadd');
  assert.equal(await page.locator('#boxshape').count(), 1);
  await page.click('#cplay');
  await page.waitForFunction(() => window.__notes.length >= 2);
  assert.equal(await page.locator('#boxshape').count(), 0, 'hidden while the chain plays');
  await page.click('#cplay');
  assert.equal(await page.locator('#boxshape').count(), 1, 'back after Stop');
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
  assert.equal(await page.getAttribute('#view button[data-v=map]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'true');
  assert.equal(await page.locator('#boxshape').count(), 1);
  assert.equal(await page.innerText('#cgname'), 'E shape (pattern 1)');
  assert.equal(await page.innerText('#cgfrets'), 'Frets 7 to 10');
  assert.equal(await page.isVisible('#play'), true);
  await page.click('#view button[data-v=run]');
  assert.equal(await page.getAttribute('#boxsw', 'aria-pressed'), 'false', 'Diagonal run keeps the box off');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('tonic buttons show one name that follows the scale', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const tonics = () => page.$$eval('#tonic button', bs => bs.map(b => b.textContent).join(' '));
  await page.click('#scale button[data-v=maj]');
  assert.equal(await tonics(), 'C D♭ D E♭ E F F♯ G A♭ A B♭ B');
  await page.click('#scale button[data-v=min]');
  assert.equal(await tonics(), 'C C♯ D E♭ E F F♯ G G♯ A B♭ B');
  await page.click('#scale button[data-v=hmin]');
  assert.equal(await tonics(), 'C C♯ D E♭ E F F♯ G G♯ A B♭ B', 'harmonic minor keeps the natural minor names');
  await page.click('#tonic button[data-v="8"]');
  assert.equal(await page.textContent('#noteline'), 'G♯  A♯  B  C♯  D♯  E  F𝄪');
  assert.equal(
    await page.innerText('#tonic button[aria-pressed=true]'),
    await page.evaluate(() => document.querySelector('#now').textContent.split(' ')[0]),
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
    await page.click(`#scale button[data-v=${sc}]`);
    for (const v of ['map', 'one', 'run', 'prog', 'map', 'one']) {
      await page.click(`#view button[data-v=${v}]`);
      const all = await pcs(false);
      assert.equal(all.length, 7, `${sc}/${v}: 7 notes on the neck, got ${all}`);
      if (sc === 'maj') assert.deepEqual(all, A_MAJOR);
      if (v === 'map' || v === 'one') assert.equal((await pcs(true)).length, 7, `${sc}/${v}: 7 bright notes`);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('tooltips show on hover', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  await page.hover('#tip-start');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('tipbox')).display), 'block');
  assert.ok((await page.innerText('#tipbox')).length > 40);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('chain of an up run and a down run loops without repeating the joining notes', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  await page.click('#scale button[data-v=mpent]');
  await page.click('#rdir button[data-v=up]');
  await chooseStart(page, 0);
  await page.click('#b3 button[data-v=next]');
  await page.click('#cadd');
  await page.click('#rdir button[data-v=down]'); // starts where the up run ended
  await page.click('#cadd');
  assert.equal(await page.locator('#chain .mk-chip').count(), 2);
  await page.fill('#bpm', '200');
  await page.dispatchEvent('#bpm', 'input');
  await page.click('#loop');
  await page.click('#cplay');
  await page.waitForFunction(() => window.__notes.length >= 36, null, { timeout: 15000 });
  await page.click('#cplay');
  const n = await page.evaluate(() => window.__notes.slice(0, 36));
  // A2 up to A5 (16 notes), down to A2 (15 more, top A not repeated), then up again from C3 (A2 not repeated)
  assert.deepEqual(n.slice(0, 16), [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81]);
  assert.deepEqual(n.slice(16, 31), [79, 76, 74, 72, 69, 67, 64, 62, 60, 57, 55, 52, 50, 48, 45]);
  assert.equal(n[31], 48);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('run notes are evenly spaced on the audio clock, even when the page is busy, and the neck follows them', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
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
  await page.click('#view button[data-v=run]');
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
  await page.click('#view button[data-v=prog]');
  await page.fill('#chart', 'A | E');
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
  await page.click('#view button[data-v=prog]');
  await page.fill('#chart', 'A | E');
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
  await page.click('#view button[data-v=prog]');
  await page.fill('#chart', 'A | E | D | E');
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

test('with a slow audio output, the page shows what is heard, not what is sent', async () => {
  const ctx = await browser.newContext();
  // Like Bluetooth headphones: sound reaches the ears 0.8 s after it is played.
  await ctx.addInitScript(() =>
    Object.defineProperty(AudioContext.prototype, 'outputLatency', { configurable: true, get: () => 0.8 }),
  );
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=prog]');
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
  await page.click('#view button[data-v=prog]');
  await page.click('#play');
  await page.waitForFunction(() => !document.getElementById('sndmsg').hidden, null, { timeout: 3000 });
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'progression stopped');
  await page.click('#view button[data-v=run]');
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
  await page.click('#view button[data-v=prog]');
  await page.click('#play');
  await page.waitForFunction(() => !document.getElementById('sndmsg').hidden, null, { timeout: 4000 });
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play', 'progression stopped');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('during chain playback the neck shows the key of the run being played, then returns to the chosen key', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  // pitch classes of the red root dots on the neck
  const roots = () =>
    page.evaluate(() => [
      ...new Set(
        [...document.querySelectorAll('#neck g[data-s]')]
          .filter(g => g.querySelector('circle[fill="#e5484d"]'))
          .map(g => ([64, 59, 55, 50, 45, 40][+g.dataset.s] + +g.dataset.f) % 12),
      ),
    ]);
  await page.click('#view button[data-v=run]');
  await page.click('#tonic button[data-v="9"]'); // A
  await page.click('#cadd');
  await page.click('#tonic button[data-v="0"]'); // then switch the app to C
  assert.deepEqual(await roots(), [0]);
  await page.click('#cplay');
  await page.waitForFunction(() => window.__notes.length >= 3);
  assert.deepEqual(await roots(), [9], 'roots of the chained A run while it plays');
  await page.click('#cplay');
  assert.deepEqual(await roots(), [0], 'back to C after Stop');
  assert.equal(await page.getAttribute('#tonic button[data-v="0"]', 'aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('progression view counts in and follows the chords', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=prog]');
  assert.equal(await page.locator('#bars .card').count(), 8);
  await page.fill('#chart', 'A | Hm');
  assert.match(await page.innerText('#perr'), /Hm/);
  await page.fill('#chart', 'A | E | F#m | C#m | D | A | D | E');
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
  'bpm',
  'pbpm',
  'pclick',
  'pback',
  'rstyle',
  'nps',
  'pick',
  'cplay',
  'cadd',
  'setupbtn',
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
    mapbox: ['boxsw', 'cgprev', 'cgname', 'cgnext', 'dir', 'play', 'loop', 'bpm'],
    one: ['str', 'dir', 'play', 'loop', 'bpm'],
    run: ['boxsw', 'rdir', 'play', 'loop', 'bpm', 'rstyle', 'pick', 'cplay', 'cadd', 'setupbtn'],
    runbox: [
      'boxsw',
      'cgprev',
      'cgname',
      'cgnext',
      'rdir',
      'play',
      'loop',
      'bpm',
      'rstyle',
      'pick',
      'cplay',
      'cadd',
      'setupbtn',
    ],
    prog: ['play', 'pbpm', 'pclick', 'pback', 'setupbtn'],
  };
  for (const v of ['map', 'one', 'run', 'prog']) {
    await page.click(`#view button[data-v=${v}]`);
    assert.deepEqual(await shownTools(page), expect[v], v);
    // each tool exists once: none of them is left in the panel below the neck
    assert.equal(await page.locator('#ctx #play, #ctx #bpm, #ctx #loop, #ctx #boxsw, #ctx #str').count(), 0);
  }
  // turning the box on adds the shape and playback tools in Neck map, and the shape tools in Diagonal run
  await page.click('#view button[data-v=map]');
  await page.click('#boxsw');
  assert.deepEqual(await shownTools(page), expect.mapbox);
  await page.click('#view button[data-v=run]');
  await page.click('#boxsw');
  assert.deepEqual(await shownTools(page), expect.runbox);
  // the notes-per-string chip shows with the Free style only
  await page.click('#rstyle button[data-v=free]');
  assert.ok((await shownTools(page)).includes('nps'));
  // Neck map and One string have no setup panel, and no tune button
  for (const v of ['map', 'one']) {
    await page.click(`#view button[data-v=${v}]`);
    assert.equal(await page.isVisible('#setup'), false, `${v}: no empty panel`);
    assert.equal(await page.isVisible('#setupbtn'), false, `${v}: no tune button`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('toolbar buttons are icon buttons at least 44 px tall, with a label and a tooltip in both languages', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    for (const v of ['map', 'one', 'run', 'prog']) {
      await page.click(`#view button[data-v=${v}]`);
      if (v === 'map' && (await page.getAttribute('#boxsw', 'aria-pressed')) === 'false') await page.click('#boxsw');
      const btns = await page.$$eval('#tbar button', bs =>
        bs
          .filter(b => b.getClientRects().length)
          .map(b => ({
            id: b.id || b.closest('[id]').id + ' ' + b.dataset.v,
            h: b.getBoundingClientRect().height,
            label: b.getAttribute('aria-label') || '',
            tip: b.dataset.tip || '',
            svg: !!b.querySelector('svg.ic') || /^[1-6]$/.test(b.textContent),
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
  await page.click('#view button[data-v=run]');
  assert.equal(await page.getAttribute('#play', 'data-tip'), 'Jouer (Espace)');
  await pickLang(page, 'en');
  assert.equal(await page.getAttribute('#play', 'data-tip'), 'Play (Space)');
  assert.equal(await page.getAttribute('#loop', 'data-tip'), 'Loop (L)');
  assert.match(await page.getAttribute('#bpmwrap', 'data-tip'), /eighth notes \(↑ ↓\)$/);
  await page.click('#view button[data-v=map]');
  assert.match(await page.getAttribute('#cgnext', 'data-tip'), /\(→\)$/);
  // toggle buttons show their state with aria-pressed
  await page.click('#view button[data-v=run]');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'false');
  await page.click('#loop');
  assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'true');
  assert.equal((await saved(page)).loop, true);
  await page.click('#view button[data-v=prog]');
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
      await page.click(`#view button[data-v=${v}]`);
      if ((v === 'map' || v === 'run') && (await page.getAttribute('#boxsw', 'aria-pressed')) === 'false')
        await page.click('#boxsw');
      if (v === 'run') await page.click('#rstyle button[data-v=free]'); // the most tools: the notes-per-string chip too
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
      // Diagonal run has the most tools: three lines at 400 px with the box on
      if (width === 400) assert.ok(r.lines <= (v === 'run' ? 3 : 2), `${width}/${v}: ${r.lines} lines`);
    }
    // the setup panel (Diagonal run with a chain, Progression): nothing wider than the page
    await page.click('#view button[data-v=run]');
    await page.click('#cadd');
    await page.click('#rdir button[data-v=up]');
    await page.click('#cadd');
    for (const v of ['run', 'prog']) {
      await page.click(`#view button[data-v=${v}]`);
      assert.equal(await page.isVisible('#setup'), true);
      const r = await page.evaluate(() => {
        const box = document.querySelector('#setup .setup-in').getBoundingClientRect(),
          out = [...document.querySelectorAll('#setup button, #setup input, #setup select, #setup .mk-chip')]
            .filter(el => el.getClientRects().length)
            .filter(el => {
              const b = el.getBoundingClientRect();
              return b.left < box.left - 0.5 || b.right > box.right + 0.5;
            })
            .map(el => el.id || el.className);
        return { page: document.documentElement.scrollWidth, w: innerWidth, out };
      });
      assert.ok(r.page <= r.w, `${width}/${v}: the page does not scroll sideways (${r.page} > ${r.w})`);
      assert.deepEqual(r.out, [], `${width}/${v}: controls inside the setup panel`);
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
  await page.click('#view button[data-v=run]');
  await page.evaluate(() => scrollTo(0, 100));
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop');
  await page.waitForFunction(() => window.__notes.length > 0);
  await key('Space');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal(await page.evaluate(() => scrollY), 100, 'Space did not scroll');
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
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'true');
  await key('d');
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'false');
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
  await page.click('#view button[data-v=map]');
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
  await page.click('#view button[data-v=one]');
  for (const n of [1, 6, 3]) {
    await key(String(n));
    assert.equal((await saved(page)).str, n - 1, `key ${n}`);
    assert.equal(await page.getAttribute(`#str button[data-v="${n - 1}"]`, 'aria-pressed'), 'true');
  }
  await key('b');
  assert.equal((await saved(page)).mbox, true, 'B does nothing in One string');
  // Progression: Space plays, ↑ ↓ change its own tempo; L, B and the string keys do nothing
  await page.click('#view button[data-v=prog]');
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
  await page.click('#view button[data-v=run]');
  await key('5');
  assert.equal((await saved(page)).str, 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('shortcuts leave typing, focused controls and browser shortcuts alone', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=prog]');
  // typing in the chord chart: no shortcut acts, the text is typed
  await page.fill('#chart', '');
  await page.focus('#chart');
  await page.keyboard.type('Dbl 1 ? ');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.inputValue('#chart'), 'Dbl 1 ? ');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal(await page.evaluate(() => document.getElementById('keys').open), false);
  const s = await saved(page);
  assert.deepEqual([s.lab, s.pbpm ?? 90], ['n', 90]);
  // the preset name field too
  await page.focus('#pname');
  await page.keyboard.type('d');
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'false');
  // a focused button keeps Space: it presses that button, not Play
  await page.click('#view button[data-v=run]');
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
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'false');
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
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'false');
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

test('the tune button opens and closes the setup panel, remembered per view', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  const open = async () => {
    const [exp, vis] = [await page.getAttribute('#setupbtn', 'aria-expanded'), await page.isVisible('#start')];
    assert.equal(exp, String(vis), 'aria-expanded says what is shown');
    return vis;
  };
  await page.click('#view button[data-v=run]');
  assert.equal(await page.getAttribute('#setupbtn', 'aria-controls'), 'setup');
  assert.equal(await open(), true, 'open by default');
  // the panel is directly under the toolbar, above the neck
  const [tb, sp, nk] = await Promise.all(['#tbar', '#setup', '#neck'].map(s => page.locator(s).boundingBox()));
  assert.ok(sp.y >= tb.y + tb.height - 1 && sp.y < tb.y + tb.height + 12 && sp.y + sp.height <= nk.y);
  await page.click('#setupbtn');
  await page.waitForTimeout(350);
  assert.equal(await open(), false);
  assert.equal(await page.evaluate(() => document.querySelector('#setup .setup-clip').inert), true, 'not in tab order');
  // Progression keeps its own setting: still open, with the chord chart
  await page.click('#view button[data-v=prog]');
  assert.equal(await page.isVisible('#chart'), true);
  assert.equal(await page.getAttribute('#setupbtn', 'aria-expanded'), 'true');
  await page.click('#view button[data-v=run]');
  assert.equal(await open(), false);
  // remembered after a reload; T opens it again
  await page.reload();
  assert.equal(await open(), false);
  assert.deepEqual((await saved(page)).setup, { run: false });
  await unfocus(page);
  await page.keyboard.press('t');
  await page.waitForTimeout(350);
  assert.equal(await open(), true);
  assert.equal(await page.getAttribute('#setupbtn', 'data-tip'), 'Exercise setup (T)');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the setup panel opens without animation when reduced motion is asked for', async () => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  await page.click('#setupbtn');
  assert.equal(await page.isVisible('#start'), false, 'closed at once');
  await page.click('#setupbtn');
  assert.equal(await page.isVisible('#start'), true, 'open at once');
  assert.equal(await page.evaluate(() => document.getElementById('setup').classList.contains('anim')), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the run start menu works with the keyboard only', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  const btn = '#start .mk-mbtn',
    active = () => page.evaluate(() => document.activeElement.textContent.trim());
  assert.equal(await page.getAttribute(btn, 'aria-haspopup'), 'listbox');
  assert.equal(await page.locator('#start select, select#start').count(), 0, 'no native select');
  assert.equal(await page.innerText(btn), 'A on string 6, fret 5');
  await page.focus(btn);
  // ↓ opens the list on the selected option
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getAttribute(btn, 'aria-expanded'), 'true');
  assert.equal(await page.getAttribute('#start [role=listbox]', 'aria-label'), 'Run starts on');
  assert.equal(await active(), 'A on string 6, fret 5');
  const opts = await page.$$eval('#start [role=option]', o => o.map(x => x.textContent.trim()));
  assert.deepEqual(opts, ['A on string 6, fret 5', 'A on string 5, fret 0', 'A on string 5, fret 12']);
  await page.keyboard.press('ArrowDown');
  assert.equal(await active(), 'A on string 5, fret 0');
  // Esc closes without a change, back on the button; other shortcuts did not act (D is a shortcut)
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#start [role=listbox]'), false);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'mk-mbtn');
  assert.equal(await page.innerText(btn), 'A on string 6, fret 5');
  // Enter opens, End and Enter pick the last one
  await page.keyboard.press('Enter');
  await page.keyboard.press('d');
  assert.equal(await page.getAttribute('#degsw', 'aria-checked'), 'false', 'a letter in the menu is not a shortcut');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal(await page.isVisible('#start [role=listbox]'), false);
  assert.equal(await page.innerText(btn), 'A on string 5, fret 12');
  assert.equal((await saved(page)).start, 2);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'mk-mbtn', 'focus stays on the button');
  // Home and Space
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Home');
  await page.keyboard.press(' ');
  assert.equal((await saved(page)).start, 0);
  // the run on the neck follows
  assert.deepEqual(await drawnRun(page), (await runNow(page)).sort());
  // in French, a letter jumps to the next option starting with it
  await pickLang(page, 'fr');
  await page.click('#view button[data-v=run]');
  await page.click('#nn button[data-v=solf]');
  await page.focus(btn);
  await page.keyboard.press('ArrowDown');
  assert.equal(await active(), 'La sur la corde 6, case 5');
  await page.keyboard.press('l');
  assert.equal(await active(), 'La sur la corde 5, case 0');
  // a click outside closes it
  await page.click('h1');
  assert.equal(await page.isVisible('#start [role=listbox]'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('pick mode sets the run start from a click on a root, and Esc cancels it', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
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
  assert.equal(await page.innerText('#start .mk-mbtn'), 'A on string 5, fret 12');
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
  await page.click('#view button[data-v=run]');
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
  await page.click('#view button[data-v=run]');
  assert.equal(await page.innerText('#nps .mk-mbtn'), '3 par corde');
  await page.click('#rstyle button[data-v=oct]');
  assert.equal(await page.isVisible('#nps'), false);
  assert.deepEqual(await runNow(page), oct);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('chain chips: add, load, remove and clear', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  const chips = () => page.$$eval('#chain .mk-chip .mk-chip-b', bs => bs.map(b => b.textContent.trim()));
  assert.equal(await page.isVisible('#chain .empty'), true, 'hint while empty');
  assert.equal(await page.isDisabled('#cplay'), true, 'nothing to play');
  assert.equal(await page.locator('#cclear').count(), 0);
  await page.click('#cadd');
  await page.click('#rdir button[data-v=down]');
  await unfocus(page);
  await page.keyboard.press('a');
  await page.click('#tonic button[data-v="0"]'); // C
  await page.click('#cadd');
  assert.deepEqual(await chips(), ['1 ↑ A · str 6 · fr 5', '2 ↓ A · str 1 · fr 17', '3 ↓ C · str 1 · fr 20']);
  assert.equal(await page.isVisible('#chain .empty'), false, 'no hint once there are runs');
  assert.equal(await page.isVisible('#cclear'), true, 'Clear all ends the row');
  assert.equal(
    await page.evaluate(() =>
      document.querySelector('#chain').lastElementChild.contains(document.getElementById('cclear')),
    ),
    true,
  );
  assert.match(
    await page.getAttribute('#chain .mk-chip:nth-child(2) .mk-chip-b', 'aria-label'),
    /Run 2: A major, down/,
  );
  // clicking a chip loads that run
  await page.click('#chain .mk-chip:nth-child(1) .mk-chip-b');
  const s = await saved(page);
  assert.deepEqual([s.t, s.rdir, s.start], [9, 'up', 0]);
  assert.equal(await page.getAttribute('#tonic button[data-v="9"]', 'aria-pressed'), 'true');
  // remove the second one
  await page.click('#chain .mk-chip:nth-child(2) .mk-chip-x');
  assert.deepEqual(await chips(), ['1 ↑ A · str 6 · fr 5', '2 ↓ C · str 1 · fr 20']);
  assert.equal((await saved(page)).chain.length, 2);
  // C plays and stops the chain; the toggle shows it
  await unfocus(page);
  await page.keyboard.press('c');
  assert.equal(await page.getAttribute('#cplay', 'aria-pressed'), 'true');
  await page.waitForFunction(() => window.__notes.length >= 2);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Stop', 'Space stops whatever plays');
  await page.keyboard.press('Space');
  assert.equal(await page.getAttribute('#cplay', 'aria-pressed'), 'false');
  // Clear all asks for a second click
  await page.click('#cclear');
  assert.equal(await chips().then(c => c.length), 2);
  assert.match(await page.innerText('#chain'), /Click again to clear/);
  await page.click('#cclear');
  assert.deepEqual(await chips(), []);
  assert.equal(await page.isVisible('#chain .empty'), true);
  assert.deepEqual((await saved(page)).chain, []);
  // chips work with the keyboard: Tab reaches them, Enter loads
  await page.click('#cadd');
  await page.focus('#chain .mk-chip-b');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'mk-chip-x');
  await page.keyboard.press('Enter');
  assert.deepEqual(await chips(), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the new shortcuts are in the tooltips and the shortcut list, in both languages', async () => {
  const ctx = await browser.newContext();
  const { page, errors } = await openPage(ctx);
  await page.click('#view button[data-v=run]');
  for (const [id, k] of [
    ['pick', 'S'],
    ['cadd', 'A'],
    ['cplay', 'C'],
    ['setupbtn', 'T'],
  ]) {
    assert.match(await page.getAttribute('#' + id, 'data-tip'), new RegExp(`\\(${k}\\)$`), id);
    assert.equal(await page.getAttribute('#' + id, 'aria-keyshortcuts'), k);
  }
  for (const lang of ['en', 'fr']) {
    await pickLang(page, lang);
    await unfocus(page);
    await page.keyboard.press('?');
    const keys = await page.$$eval('#keystab th', t => t.map(x => x.textContent));
    for (const k of ['S', 'A', 'C', 'T']) assert.ok(keys.includes(k), `${lang}: ${k} listed`);
    await page.keyboard.press('Escape');
  }
  // the shortcuts act only where their control is shown: nothing in Neck map
  await page.click('#view button[data-v=map]');
  await unfocus(page);
  for (const k of ['s', 'a', 'c', 't']) await page.keyboard.press(k);
  const s = await saved(page);
  assert.deepEqual([s.chain.length, s.setup && s.setup.map], [0, undefined]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

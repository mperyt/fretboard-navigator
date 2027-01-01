// Browser tests of the chord shapes in Progression and the scale boxes: what each control draws, the legend and the line
// that explains a missing shape. The chart is A minor after hours (Maciej's brief, 31 Dec 2026: ACCEPT_CHART), in A natural
// minor, CAGED forms, Next chord and Loop on. Run with `npm run test:browser`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { AUDIO_SPY, serve } from './support.mjs';
import { ACCEPT_CHART, ACCEPT_STATE } from './fixtures.mjs';
import * as M from '../js/music.js';

let server, browser;
before(async () => {
  server = await serve();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const CHIPS = M.chartChips(ACCEPT_CHART, 4, 9, 'min'),
  EV = M.chipEvents(CHIPS, 9, 'min', 4).events,
  WINS = M.cagedWindows(9, 'min'),
  // the chart's chords by their place: bar 7 is Cmaj7, bar 9 Bm7♭5, bar 14 Esus4 then E7, bar 16 beat 3 the diminished
  [BM, CMAJ, FMAJ, BM9, ESUS, E7, DIM] = [0, 5, 6, 7, 12, 13, 15];
// the same chart with a chord that has no CAGED form in the place of Esus4: E6
const CHIPS6 = M.chartChips(ACCEPT_CHART.replace('Esus4', 'E6'), 4, 9, 'min'),
  E6 = M.chipEvents(CHIPS6, 9, 'min', 4).events[ESUS].c;
const S = {
  ...ACCEPT_STATE,
  csc: 'min',
  ct: 9,
  chips: CHIPS,
  pview: 'practice',
  pvoice: 'caged',
  pnext: true,
  pbox: false,
};
async function open(state = {}, opts = { viewport: { width: 1440, height: 900 } }) {
  const ctx = await browser.newContext(opts),
    page = await ctx.newPage(),
    errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(AUDIO_SPY);
  await page.addInitScript(
    s => {
      if (!sessionStorage.seeded) {
        sessionStorage.seeded = '1';
        localStorage.setItem('fretnav.v1', JSON.stringify(s));
      }
    },
    { ...S, ...state },
  );
  await page.goto(server.base);
  await page.evaluate(() => document.fonts.ready);
  const done = async () => {
    assert.deepEqual(errors, []);
    await ctx.close();
  };
  return { page, done };
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
// What the neck and the legend show: outlines, how many box outlines are drawn; swatches, the boxes in the legend;
// manual, the boxes chosen; ringed and dashed, the current and the next chord's positions; line, the explanation.
const LOOK = () => {
  const q = s => [...document.querySelectorAll(s)],
    up = e => e.toUpperCase(),
    hex = c => {
      const m = c.match(/\d+/g);
      return c[0] === '#' ? up(c) : up('#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('')); // prettier-ignore
    },
    fx = n => Math.round((n - 70) / 52 + 0.5),
    sy = window.__sy || (window.__sy = q('#neck g[data-s="0"] circle')[0].getAttribute('cy') - 0),
    sp = q('#neck g[data-s="1"] circle')[0].getAttribute('cy') - sy;
  return {
    idx: window.__fn.rt.P ? window.__fn.rt.P.idx : window.__fn.rt.progSel,
    outlines: q('#neck polygon[stroke]:not(.boxline)').length,
    swatches: q('#legend .lbox').map(x => hex(x.style.borderColor)),
    manual: q('#neck #boxshape, #neck #boxshape2').map(x => x.getAttribute('points')),
    ringed: q('#neck g[data-s]')
      .filter(g => [...g.querySelectorAll('circle[r="17.5"]')].some(c => !c.getAttribute('stroke-dasharray')))
      .map(g => g.dataset.s + '-' + g.dataset.f)
      .sort(),
    dashed: q('#neck > circle[stroke-dasharray="4 3"]')
      .map(c => Math.round((c.getAttribute('cy') - sy) / sp) + '-' + fx(+c.getAttribute('cx')))
      .sort(),
    line:
      q('#shapetext').map(x => {
        const c = x.cloneNode(true);
        c.querySelectorAll('.gh').forEach(g => g.remove());
        return c.textContent.replace(/\s+/g, ' ').trim();
      })[0] || '',
    legend: document.getElementById('legend').textContent,
  };
};
const look = page => page.evaluate(LOOK);
const uniq = a => [...new Set(a)];
const pick = (page, i) => page.click(`#pprow .pc[data-k="${i}"]`);
const keys = n => uniq(n.map(([s, f]) => s + '-' + f)).sort();
const forms = i => keys(M.cagedVoicings(EV[i].c).flatMap(x => x.n));
const choose = async (page, v) => {
  await page.click('#pvoice button');
  await page.click(`#pvoice [role=option][data-v=${v}]`);
};
// The box from the letters and first frets of the windows, as the app keeps it: cg, cgd.
const M9 = M.model({ t: 9, sc: 'min' }),
  sel = i => M.boxSel({ t: 9, sc: 'min' }, M9, WINS[i]);

test('CAGED forms and Triads, box off: every shape across the neck and no scale box, nor one in the legend', async () => {
  const { page, done } = await open();
  for (const [v, shapes] of [
    ['triad', c => M.triadVoicings(c, 0)],
    ['caged', c => M.cagedVoicings(c)],
  ]) {
    await choose(page, v);
    for (const i of [CMAJ, BM9, ESUS, E7]) {
      await pick(page, i);
      const l = await look(page),
        at = v + ' ' + EV[i].c.sym;
      assert.deepEqual([l.outlines, l.swatches], [0, []], at);
      assert.doesNotMatch(l.legend, /box/i, at);
      assert.equal(l.line, '', at);
      assert.deepEqual(l.ringed, keys(shapes(EV[i].c).flatMap(x => x.n)), at);
    }
  }
  await done();
});

// Records what shows at every chord of one loop, from the first drawing of each: {idx, ...LOOK, tops}.
const RECORD = look => {
  const LOOK = eval('(' + look + ')');
  window.__rec = [];
  new MutationObserver(() => {
    const l = LOOK();
    l.tops = ['neck', 'legend', 'degh', 'play'].map(i =>
      Math.round(document.getElementById(i).getBoundingClientRect().top + scrollY),
    );
    window.__rec.push(l);
  }).observe(document.getElementById('neck'), { childList: true });
};
test('a whole loop: no scale box with the box off, manual boxes that never move, the legend in step, nothing shifts', async () => {
  const base = { pbpm: 220, pcount: true, pback: false, pclick: false },
    runs = {
      plain: {},
      pair: { pbox: true, cg: 2, cgd: 1 },
    };
  const got = Object.fromEntries(
    await Promise.all(
      Object.entries(runs).map(async ([k, s]) => {
        const { page, done } = await open({ ...base, ...s });
        await page.evaluate(RECORD, LOOK.toString());
        await page.click('#play');
        await page.waitForFunction(() => window.__fn.rt.P.idx === 15, null, { timeout: 40000 });
        await page.waitForFunction(() => window.__fn.rt.P.idx === 1, null, { timeout: 9000 });
        const rec = await page.evaluate(() => window.__rec);
        await page.click('#play');
        await done();
        return [k, rec];
      }),
    ),
  );
  for (const [k, rec] of Object.entries(got)) {
    assert.equal(uniq(rec.map(r => r.idx)).filter(i => i >= 0).length, 16, k + ': every chord');
    assert.equal(uniq(rec.map(r => String(r.tops))).length, 1, k + ': nothing on the page moves');
    assert.equal(rec[rec.length - 1].idx, 1, k + ': past the end of the loop');
  }
  for (const r of got.plain) {
    assert.deepEqual([r.outlines, r.swatches], [0, []]);
    if (r.idx >= 0) assert.deepEqual(r.ringed, forms(r.idx));
    assert.equal(r.line, '', 'every chord of the chart has forms');
  }
  const parts = [sel(2), sel(3)];
  for (const r of got.pair) {
    assert.deepEqual([r.outlines, r.swatches.length], [2, 2], 'the two boxes chosen, no other');
    assert.deepEqual(r.manual, got.pair[0].manual);
    assert.equal(r.manual.length, 2);
    if (r.idx < 0) continue;
    const c = EV[r.idx].c,
      whole = M.cagedVoicings(c).filter(x => parts.some(p => x.n.every(([s, f]) => M.inBoxAt(p, s, f))));
    assert.deepEqual(r.ringed, keys(whole.length ? whole.flatMap(x => x.n) : M.tonesInBox(c, { ...M.dualSel({ t: 9, sc: 'min' }, M9, WINS[2], WINS[3]) })), c.sym); // prettier-ignore
  }
});

test('two boxes: only shapes whole in one of them; a chord never moves the boxes', async () => {
  const { page, done } = await open({ cg: 2, cgd: 1 });
  await pick(page, CMAJ);
  await page.click('#boxsw');
  let l = await look(page);
  assert.deepEqual([l.outlines, l.manual.length, l.swatches.length], [2, 2, 2]);
  assert.match(l.legend, /E box, frets 5 to 8[\s\S]*D box, frets 7 to 10/);
  // Cmaj7 in the D box (8x998x), nothing pieced together from the two boxes
  assert.deepEqual(
    l.ringed,
    keys(M.cagedVoicings(EV[CMAJ].c).find(x => x.shape === 'E' && x.n.some(n => n[1] === 8)).n),
  );
  const box = l.manual;
  for (const i of [FMAJ, BM, ESUS]) {
    await pick(page, i);
    l = await look(page);
    assert.deepEqual(l.manual, box);
    const { cg, cgd, pbox } = await saved(page);
    assert.deepEqual([cg, cgd, pbox], [2, 1, true]);
  }
  await done();
});

test('bar 14: Esus4 shows its grips, E7 follows on beat 3; no fallback, no box, no line', async () => {
  const { page, done } = await open();
  await pick(page, ESUS);
  const sus = await look(page);
  assert.deepEqual(sus.ringed, forms(ESUS));
  // 022200 and x799(10)7 whole (string index 0 = high e)
  for (const k of ['5-0', '4-2', '3-2', '2-2', '1-0', '0-0', '4-7', '3-9', '2-9', '1-10', '0-7'])
    assert.ok(sus.ringed.includes(k), k);
  assert.ok(sus.ringed.length < M.tonesIn(EV[ESUS].c, 0, 22).length, 'not every chord tone');
  assert.deepEqual(
    sus.dashed,
    forms(E7).filter(k => !sus.ringed.includes(k)),
    'the next chord: E7, where a note does not stay',
  );
  await pick(page, E7);
  const e7 = await look(page);
  assert.deepEqual(e7.ringed, forms(E7));
  for (const k of ['5-0', '4-2', '3-0', '2-1', '1-0', '0-0', '4-7', '3-9', '2-7', '1-9', '0-7'])
    assert.ok(e7.ringed.includes(k), k);
  for (const l of [sus, e7]) {
    assert.deepEqual([l.outlines, l.swatches, l.line], [0, [], '']);
    assert.doesNotMatch(l.legend, /box/i);
  }
  await done();
});

test('no whole shape in the box, or no shape at all: chord tones of the region and one line that says which', async () => {
  for (const [lang, fit, none] of [
    [
      'en',
      'No complete shape fits here. Showing chord tones in this area.',
      'E6 · No shape available. Showing chord tones.',
    ],
    [
      'fr',
      'Aucune forme complète dans cette zone. Affichage des notes de l’accord dans cette zone.',
      'E6 · Aucune forme disponible. Affichage des notes de l’accord.',
    ],
  ]) {
    const { page, done } = await open({ lang, chips: CHIPS6, pbox: true, cg: 2, pguide: true }); // the E box, frets 5 to 8
    await pick(page, CMAJ);
    let l = await look(page);
    assert.equal(l.line, fit);
    assert.deepEqual(l.ringed, keys(M.tonesInBox(EV[CMAJ].c, sel(2))));
    assert.ok(l.ringed.every(k => +k.split('-')[1] >= 5 && +k.split('-')[1] <= 8));
    await pick(page, ESUS);
    l = await look(page);
    assert.equal(l.line, none);
    assert.deepEqual(l.ringed, keys(M.tonesInBox(E6, sel(2))));
    await pick(page, BM);
    l = await look(page);
    assert.equal(l.line, '', 'gone on the next chord with a shape');
    assert.deepEqual(l.ringed, keys(M.chordVoicings(EV[BM].c, { pvoice: 'caged' }, sel(2)).flatMap(x => x.n)));
    // box off: the missing template only, across the neck; the mode does not change
    await page.click('#boxsw');
    await pick(page, CMAJ);
    assert.equal((await look(page)).line, '');
    await pick(page, ESUS);
    l = await look(page);
    assert.equal(l.line, none);
    assert.deepEqual(l.ringed, keys(M.tonesIn(E6, 0, 22)));
    assert.equal((await saved(page)).pvoice, 'caged');
    assert.equal(await page.getAttribute('#shapeinfo', 'aria-live'), null, 'not announced');
    // No shape says nothing
    await choose(page, 'all');
    assert.ok(await page.isHidden('#shapeinfo'));
    await done();
  }
});

test('phone and small windows: the line does not move the neck', async () => {
  for (const [width, height] of [
    [1024, 768],
    [390, 650],
    [343, 550],
    [844, 390],
  ])
    for (const lang of ['en', 'fr']) {
      const at = `${width}×${height} ${lang}`,
        touch = width !== 1024;
      const { page, done } = await open(
        { lang, pbox: true, cg: 2 },
        { viewport: { width, height }, hasTouch: touch, isMobile: touch },
      );
      const tops = () =>
        page.evaluate(() =>
          ['neck', 'play', 'legend', 'degh'].map(i =>
            Math.round(document.getElementById(i).getBoundingClientRect().top + scrollY),
          ),
        );
      const press = s => (touch ? page.tap(s) : page.click(s));
      await press(`#pprow .pc[data-k="${BM}"]`);
      const y = await tops();
      for (const i of [1, 2]) {
        await press(`#pprow .pc[data-k="${i}"]`);
        assert.deepEqual(await tops(), y, at + ' ' + EV[i].c.sym);
      }
      assert.ok(await page.isVisible('#play'), at);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width, at);
      await done();
    }
});

// ---------- Smooth transitions ----------
const FLOW = { pvoice: 'flow' },
  ROUTE = (s = {}) => M.smoothRoute(EV, { pvoice: 'flow', ploop: true, ...s }, null).grips;
// the line under the neck: the grip of chord i, then chord j's (-1: none)
const grips = (R, i, j) => `Now ${EV[i].c.sym} ${R[i].tab}` + (j < 0 ? '' : ` → Next ${EV[j].c.sym} ${R[j].tab}`);
const muted = page => page.$$eval('#mutes .mute', q => q.map(g => +g.dataset.s));
const stays = page =>
  page.$$eval('#neck .stay', q => q.map(c => c.parentNode.dataset.s + '-' + c.parentNode.dataset.f).sort());

test('smooth transitions: one grip, the next one dashed, the notes that stay marked; the start by menu and by tap', async () => {
  const { page, done } = await open();
  await choose(page, 'flow');
  const check = async (R, i) => {
    const l = await look(page),
      a = keys(R[i].n),
      b = keys(R[(i + 1) % 16].n);
    assert.deepEqual(l.ringed, a, 'chord ' + i);
    assert.deepEqual(l.dashed, b.filter(k => !a.includes(k)), 'next of ' + i); // prettier-ignore
    assert.deepEqual(await stays(page), b.filter(k => a.includes(k)), 'stay ' + i); // prettier-ignore
    assert.equal(l.line, grips(R, i, (i + 1) % 16));
    assert.deepEqual(await muted(page), [0, 1, 2, 3, 4, 5].filter(s => !R[i].n.some(n => n[0] === s)), 'not played ' + i); // prettier-ignore
    assert.deepEqual([l.outlines, l.swatches], [0, []]);
  };
  let R = ROUTE();
  await check(R, 0);
  // a tap on another note of the first chord
  await page.click('#neck g[data-s="3"][data-f="7"]');
  assert.equal((await saved(page)).pstart, 'xx7767');
  R = ROUTE({ pstart: 'xx7767' });
  for (const i of [0, 1, 2, 12, 15]) {
    if (i) await pick(page, i);
    await check(R, i);
  }
  // on another chord a tap only sounds the note
  assert.equal(await page.locator('#neck [data-start]').count(), 0);
  // the menu; Automatic goes back
  await page.click('#pstart button');
  await page.click('#pstart [role=option][data-v="7x776x"]');
  await check(ROUTE({ pstart: '7x776x' }), 15);
  await page.click('#pstart button');
  await page.click('#pstart [role=option][data-v=""]');
  await check(ROUTE(), 15);
  // without loop nothing follows the last chord
  await page.click('#loop');
  assert.deepEqual([(await look(page)).dashed, await stays(page)], [[], []]);
  assert.equal((await look(page)).line, grips(ROUTE({ ploop: false }), 15, -1));
  // the first grip is the first chord's, wherever playback starts: bar 3 stays selected, both grips follow
  await page.click('#loop');
  await pick(page, 2);
  assert.ok(await page.isHidden('#griphint span:not(.gh)'));
  const name = () => page.getAttribute('#pstart button', 'aria-label');
  assert.equal(await name(), 'First grip · Bm7♭5 · x2323x (Automatic)');
  await page.click('#pstart button');
  assert.match(await page.innerText('#pstart .mk-help'), /Playback can start at any chord/);
  assert.equal(await page.getAttribute('#pstart [role=option][data-v=""]', 'aria-selected'), 'true');
  await page.click('#pstart [role=option][data-v="x(14)(15)(14)(15)x"]');
  assert.equal(await name(), 'First grip · Bm7♭5 · x(14)(15)(14)(15)x');
  await check(ROUTE({ pstart: 'x(14)(15)(14)(15)x' }), 2);
  assert.equal((await look(page)).idx, 2);
  // without Next chord only the grip to play now
  await page.click('#pnext');
  assert.equal((await look(page)).line, grips(ROUTE({ pstart: 'x(14)(15)(14)(15)x' }), 2, -1));
  // the other modes have no start menu
  await choose(page, 'caged');
  assert.ok(await page.isHidden('#pstart'));
  assert.deepEqual(await muted(page), []);
  await done();
});

test('smooth transitions: played from the middle over the turn, each preview becomes the next grip, nothing shifts', async () => {
  const { page, done } = await open({ ...FLOW, pstart: 'xx7767', pbpm: 220, pback: false, pclick: false });
  await pick(page, 12);
  await page.evaluate(RECORD, LOOK.toString());
  await page.click('#play');
  await page.waitForFunction(() => window.__fn.rt.P.idx === 2, null, { timeout: 20000 });
  const rec = (await page.evaluate(() => window.__rec)).filter(r => r.idx >= 0);
  await page.click('#play');
  const R = ROUTE({ pstart: 'xx7767' });
  assert.deepEqual(uniq(rec.map(r => r.idx)), [12, 13, 14, 15, 0, 1, 2]);
  rec.forEach((r, n) => {
    assert.deepEqual(r.ringed, keys(R[r.idx].n), EV[r.idx].c.sym);
    assert.equal(r.line, grips(R, r.idx, (r.idx + 1) % 16));
    const p = rec[n - 1];
    if (p && p.idx !== r.idx) assert.deepEqual(r.ringed.filter(k => !p.ringed.includes(k)), p.dashed); // prettier-ignore
  });
  assert.equal(uniq(rec.map(r => String(r.tops))).length, 1, 'nothing on the page moves');
  await done();
});

test('smooth transitions: a chord with no grip shows its tones and says so, the route goes on; the box holds it', async () => {
  const chips = M.chartChips(ACCEPT_CHART.replace('Esus4', 'E9'), 4, 9, 'min'),
    ev = M.chipEvents(chips, 9, 'min', 4).events;
  const { page, done } = await open({ ...FLOW, chips });
  await pick(page, ESUS);
  let l = await look(page);
  assert.equal(l.line, 'E9 · No shape available. Showing chord tones.');
  assert.deepEqual(await muted(page), [], 'no grip, no ×');
  assert.deepEqual(l.ringed, keys(M.tonesIn(ev[ESUS].c, 0, 22)));
  await pick(page, E7);
  const g = M.smoothRoute(ev, { ...FLOW, ploop: true }, null).grips[E7];
  assert.deepEqual((await look(page)).ringed, keys(g.n));
  await page.click('#boxsw');
  const { cg } = await saved(page);
  l = await look(page);
  assert.equal(l.manual.length, 1);
  assert.deepEqual(l.ringed, keys(M.smoothRoute(ev, { ...FLOW, ploop: true }, sel(cg)).grips[E7].n));
  await done();
});

test('smooth transitions on phones, in both languages: the start is in view and in reach, the neck stays put', async () => {
  for (const [width, height, lang] of [
    [390, 650, 'en'],
    [343, 550, 'fr'],
    [844, 390, 'fr'],
  ]) {
    const at = `${width}×${height} ${lang}`;
    const { page, done } = await open(
      { ...FLOW, lang, pstart: 'xx7767' },
      { viewport: { width, height }, hasTouch: true, isMobile: true },
    );
    const where = () =>
      page.evaluate(() => {
        const r = document.getElementById('neck').getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top + scrollY)];
      });
    const inView = f =>
      page.evaluate(f => {
        const r = document.querySelector(`#neck g[data-f="${f}"] circle`).getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth;
      }, f);
    assert.ok((await inView(6)) && (await inView(7)), at);
    // the nut is out of the window: the × of the strings not played stay in it
    const marks = await page.$$eval('#mutes circle', q => q.map(c => c.getBoundingClientRect()).map(r => [r.left, r.right])); // prettier-ignore
    const wl = await page.$eval('.neckwrap', w => w.getBoundingClientRect().left);
    assert.equal(marks.length, 2, at);
    assert.ok(
      marks.every(([a, b]) => a >= wl && b <= width),
      at + ' ' + marks,
    );
    // the strings, both grips and Play on the screen together once it plays; two rows, each grip whole
    const row = await page.$$eval('#shapetext .grow', q => q.map(x => [x.getBoundingClientRect().top, x.scrollWidth - x.clientWidth])); // prettier-ignore
    assert.equal(row.length, 2, at);
    assert.ok(width < 700 ? row[1][0] > row[0][0] + 15 : Math.abs(row[1][0] - row[0][0]) < 6, at + ' ' + row);
    await page.tap('#play');
    await page.waitForFunction(() => window.__fn.rt.P && window.__fn.rt.P.idx >= 0);
    await page.waitForTimeout(500);
    const seen = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(),
        dock = innerWidth < 600 ? r('#tbdock').top : innerHeight;
      return [r('#neck').top >= -1, r('#shapetext').bottom <= dock + 1, r('#play').bottom <= innerHeight];
    });
    assert.deepEqual(seen, [true, true, true], at);
    await page.tap('#play');
    await page.tap('#pprow .pc[data-k="0"]');
    const y = await where();
    await page.tap('#pprow .pc[data-k="1"]');
    assert.deepEqual(await where(), y, at);
    await page.tap('#pfretbtn');
    await page.tap('#pstart button');
    await page.tap('#pstart [role=option][data-v="xx(12)(14)(12)(13)"]');
    assert.ok((await inView(12)) && (await inView(14)), at + ': the new start');
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width, at);
    await done();
  }
});
// The grip to play now: how many of its notes are out of the neck's window; and where both lines of grips end, from
// the bar with Play (px under its top edge: 0 or less is clear of it).
const PLACE = () => {
  const r = s => document.querySelector(s).getBoundingClientRect(),
    w = r('.neckwrap');
  return {
    cut: [...document.querySelectorAll('#neck g[data-s]')]
      .filter(g => [...g.querySelectorAll('circle[r="17.5"]')].some(c => !c.getAttribute('stroke-dasharray')))
      .map(g => g.querySelector('circle').getBoundingClientRect())
      .filter(q => q.left < w.left || q.right > w.right).length,
    under: Math.max(...[...document.querySelectorAll('#shapetext .grow')].map(x => x.getBoundingClientRect().bottom)) - r('#tbdock').top, // prettier-ignore
    chords: r('#pprow').top >= 0,
    y: scrollY,
  };
};
test('smooth transitions on low phones: both grips clear of the playback bar when stopped, the player can scroll', async () => {
  for (const [width, height, lang] of [
    [343, 550, 'en'],
    [343, 550, 'fr'],
    [375, 598, 'fr'],
  ]) {
    const at = `${width}×${height} ${lang}`;
    const { page, done } = await open(
      { ...FLOW, lang, pstart: 'xx7767' },
      { viewport: { width, height }, hasTouch: true, isMobile: true },
    );
    await page.waitForTimeout(500);
    for (const k of [0, 2, 11]) {
      await page.tap(`#pprow .pc[data-k="${k}"]`);
      const p = await page.evaluate(PLACE);
      assert.ok(p.under <= 1 && p.chords && p.cut === 0, `${at} chord ${k} ${JSON.stringify(p)}`);
    }
    // the player's own scroll stays
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.evaluate(() => scrollTo(0, 5));
    await page.waitForTimeout(100);
    await page.tap('#pprow .pc[data-k="1"]');
    await page.waitForTimeout(100);
    assert.equal((await page.evaluate(PLACE)).y, 5, at);
    await done();
  }
});
test('smooth transitions: from a desktop back to a phone the neck shows the grip chosen meanwhile, and Play finds it', async () => {
  const phone = { width: 390, height: 650 },
    { page, done } = await open({ ...FLOW, pstart: 'xx7767' }, { viewport: phone });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(500);
  await page.click('#pstart button');
  await page.click('#pstart [role=option][data-v="x(14)(15)(14)(15)x"]');
  await page.setViewportSize(phone);
  await page.waitForTimeout(600);
  assert.equal((await page.evaluate(PLACE)).cut, 0);
  // panned away: a tap on a chord leaves the neck there, Play brings the grip back
  await page.hover('#neck', { position: { x: 700, y: 100 } });
  await page.mouse.wheel(-900, 0);
  await page.waitForTimeout(300);
  assert.equal((await page.evaluate(PLACE)).cut, 4);
  await pick(page, 1);
  assert.equal((await page.evaluate(PLACE)).cut, 4);
  await page.click('#play');
  await page.waitForFunction(() => window.__fn.rt.P && window.__fn.rt.P.idx >= 0);
  assert.equal((await page.evaluate(PLACE)).cut, 0);
  await done();
});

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
// What the neck and the legend show: auto, the scale boxes outlined by themselves; swatches, the boxes in the legend;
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
    auto: q('#neck .boxall').map(x => up(x.getAttribute('stroke'))),
    swatches: q('#legend .lbox').map(x => hex(x.style.borderColor)),
    manual: q('#neck #boxshape, #neck #boxshape2').map(x => x.getAttribute('points')),
    ringed: q('#neck g[data-s]')
      .filter(g => [...g.querySelectorAll('circle[r="17.5"]')].some(c => !c.getAttribute('stroke-dasharray')))
      .map(g => g.dataset.s + '-' + g.dataset.f)
      .sort(),
    dashed: q('#neck > circle[stroke-dasharray="4 3"]')
      .map(c => Math.round((c.getAttribute('cy') - sy) / sp) + '-' + fx(+c.getAttribute('cx')))
      .sort(),
    line: q('#shapetext').map(x => x.textContent)[0] || '',
    legend: document.getElementById('legend').textContent,
  };
};
const look = page => page.evaluate(LOOK);
const uniq = a => [...new Set(a)];
const pick = (page, i) => page.click(`#pprow .pc[data-k="${i}"]`);
const keys = n => uniq(n.map(([s, f]) => s + '-' + f)).sort();
const forms = i => keys(M.cagedVoicings(EV[i].c).flatMap(x => x.n));
const voicingBoxes = i => M.voicingBoxes(EV[i].c, { pvoice: 'caged' }, WINS),
  voicingLetters = i => uniq(voicingBoxes(i).map(j => WINS[j].shape)).join('');
const choose = async (page, v) => {
  await page.click('#pvoice button');
  await page.click(`#pvoice [role=option][data-v=${v}]`);
};
const scbox = async page => {
  await page.click('#prefsbtn');
  await page.click('label:has(#scbox)');
  await page.click('#prefsx');
};
// The box from the letters and first frets of the windows, as the app keeps it: cg, cgd.
const M9 = M.model({ t: 9, sc: 'min' }),
  sel = i => M.boxSel({ t: 9, sc: 'min' }, M9, WINS[i]);

test('the legend names the scale boxes on the neck, never those of an earlier chord', async () => {
  const { page, done } = await open({ pscbox: true });
  await pick(page, CMAJ);
  await choose(page, 'all');
  await choose(page, 'caged');
  for (const i of [CMAJ, ESUS, BM, CMAJ, E7]) {
    await pick(page, i);
    const l = await look(page);
    assert.deepEqual(l.swatches, uniq(l.auto), EV[i].c.sym);
  }
  // while it plays
  await page.click('#play');
  for (const i of [DIM, BM]) {
    await page.waitForFunction(i => window.__fn.rt.P.idx === i, i, { polling: 'raf', timeout: 15000 });
    const l = await look(page);
    assert.deepEqual(l.swatches, uniq(l.auto), 'playing ' + EV[l.idx].c.sym);
  }
  await done();
});

test('CAGED forms, box off: no scale box by default; Show containing scale boxes outlines them, the notes the same', async () => {
  const { page, done } = await open();
  for (const [i, n, letters] of [
    [CMAJ, 4, 'GD'],
    [BM9, 6, 'AGE'],
    [ESUS, voicingBoxes(ESUS).length, voicingLetters(ESUS)],
    [E7, 4, 'AD'],
  ]) {
    await pick(page, i);
    const off = await look(page);
    assert.deepEqual([off.auto, off.swatches, off.manual], [[], [], []], EV[i].c.sym);
    assert.doesNotMatch(off.legend, /box/i);
    assert.deepEqual(off.ringed, forms(i), 'every form across the neck');
    assert.equal(off.line, '');
    await scbox(page);
    const on = await look(page);
    assert.equal(on.auto.length, n);
    assert.equal(uniq(on.auto).length, letters.length);
    assert.match(on.legend, new RegExp(n ? `Scale boxes:${letters}$` : 'Scale boxes:$'));
    assert.deepEqual([on.ringed, on.dashed], [off.ringed, off.dashed], 'the notes do not change');
    await scbox(page);
  }
  // only CAGED forms: Triads and No shape draw none, the choice is kept
  await scbox(page);
  await pick(page, CMAJ);
  for (const [v, n] of [
    ['triad', 0],
    ['all', 0],
    ['caged', 4],
  ]) {
    await choose(page, v);
    assert.equal((await look(page)).auto.length, n, v);
  }
  assert.equal((await saved(page)).pscbox, true);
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
test('a whole loop: no scale box by default, manual boxes that never move, the legend in step, nothing shifts', async () => {
  const base = { pbpm: 220, pcount: true, pback: false, pclick: false },
    runs = {
      plain: {},
      auto: { pscbox: true },
      pair: { pscbox: true, pbox: true, cg: 2, cgd: 1 },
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
    assert.deepEqual([r.auto, r.manual, r.swatches], [[], [], []]);
    if (r.idx >= 0) assert.deepEqual(r.ringed, forms(r.idx));
    assert.equal(r.line, '', 'every chord of the chart has forms');
  }
  for (const r of got.auto) {
    const n = r.idx < 0 ? 0 : M.voicingBoxes(EV[r.idx].c, { pvoice: 'caged' }, WINS).length;
    assert.equal(r.auto.length, n, 'boxes of ' + r.idx + ', none in the count-in');
    assert.deepEqual(r.swatches, uniq(r.auto));
  }
  const parts = [sel(2), sel(3)];
  for (const r of got.pair) {
    assert.deepEqual(r.auto, [], 'the boxes chosen take the place of the others');
    assert.deepEqual(r.manual, got.pair[0].manual);
    assert.equal(r.manual.length, 2);
    if (r.idx < 0) continue;
    const c = EV[r.idx].c,
      whole = M.cagedVoicings(c).filter(x => parts.some(p => x.n.every(([s, f]) => M.inBoxAt(p, s, f))));
    assert.deepEqual(r.ringed, keys(whole.length ? whole.flatMap(x => x.n) : M.tonesInBox(c, { ...M.dualSel({ t: 9, sc: 'min' }, M9, WINS[2], WINS[3]) })), c.sym); // prettier-ignore
  }
});

test('a manual pair suspends the scale boxes and gives them back; a chord never moves the boxes', async () => {
  const { page, done } = await open({ pscbox: true, cg: 2, cgd: 1 });
  await pick(page, CMAJ);
  assert.equal((await look(page)).auto.length, 4);
  await page.click('#boxsw');
  let l = await look(page);
  assert.deepEqual([l.auto.length, l.manual.length, l.swatches.length], [0, 2, 2]);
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
  await page.click('#boxsw');
  await pick(page, CMAJ);
  assert.equal((await look(page)).auto.length, 4, 'the choice comes back with the box off');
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
    assert.deepEqual([l.auto, l.swatches, l.manual, l.line], [[], [], [], '']);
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

test('Show containing scale boxes: a labelled checkbox in Preferences, kept here, never in a chart or a link', async () => {
  const { page, done } = await open({ pview: 'edit', bpb: 4, presets: [], pshared: 'Late' });
  assert.equal((await saved(page)).pscbox, undefined, 'an older state');
  await page.click('#prefsbtn');
  const box = page.getByRole('checkbox', { name: 'Show containing scale boxes' });
  assert.equal(await box.isChecked(), false);
  assert.ok((await page.locator('label:has(#scbox)').boundingBox()).height >= 44);
  assert.equal(await page.innerText('#scboxnote'), 'Only applies to CAGED forms when Box is off.');
  assert.match(await page.getAttribute('#tip-scbox', 'data-tip'), /Cmaj7 \(x35453\) fits inside the G box/);
  await box.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'prefsbtn');
  assert.ok((await look(page)).auto.length > 0);
  // a link and a saved progression do not hold it
  await page.click('#psharebtn');
  const link = await page.inputValue('#plink');
  const r = M.shareRead(link.split('#p=')[1]).p;
  assert.deepEqual(Object.keys(r).sort(), ['bpb', 'bpm', 'chips', 'name', 'sc', 't']);
  await page.click('#psave');
  await page.fill('#pname', 'Late');
  await page.click('#pdok');
  const s = await saved(page);
  assert.deepEqual(Object.keys(s.presets[0]).sort(), ['bpb', 'bpm', 'chips', 'name', 'sc', 't']);
  await page.reload();
  assert.equal(await page.evaluate(() => document.getElementById('scbox').checked), true, 'remembered');
  // only in Progression
  await page.click('#view [data-v=map]');
  await page.click('#prefsbtn');
  assert.ok(await page.isHidden('#scboxrow'));
  await done();
});

test('phone and small windows: the choice is in reach, whole in the window, and the line does not move the neck', async () => {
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
      await press('#prefsbtn');
      await page.locator('label:has(#scbox)').scrollIntoViewIfNeeded();
      const r = await page.locator('label:has(#scbox)').boundingBox();
      assert.ok(r.x >= 0 && r.x + r.width <= width && r.y >= 0 && r.y + r.height <= height, at + JSON.stringify(r));
      await press('label:has(#scbox)');
      assert.equal((await saved(page)).pscbox, true, at);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width, at);
      await done();
    }
});

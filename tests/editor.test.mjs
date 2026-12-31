// Browser tests of Progression's editor: looking at chords while the progression plays, what stops it, a finger's taps;
// creating, saving and maintaining progressions, and unsaved work. Run with `npm run test:browser`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { AUDIO_SPY, serve, more, pickProg, savePreset } from './support.mjs';
import { shareCode } from '../js/music.js';

let server, browser;
before(async () => {
  server = await serve();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
// n bars of 4/4 in G minor, one seventh chord each: chords 1, 8, 15… are the same symbol.
const bars = (n, b = 4) => Array.from({ length: n }, (_, i) => ({ d: i % 7, a: 0, q: '7th', b }));
const G = {
  view: 'prog',
  pview: 'edit',
  t: 7,
  ct: 7,
  sc: 'min',
  csc: 'min',
  bpb: 4,
  pbpm: 120,
  pcount: false,
  psel: null,
};
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
async function open(state = {}, opts = {}) {
  const ctx = await browser.newContext(opts),
    page = await ctx.newPage(),
    errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(AUDIO_SPY);
  // counts Stop and records the state at the audio clock; the state is only put in once (a reload keeps the app's own)
  await page.addInitScript(
    s => {
      if (!sessionStorage.seeded) {
        sessionStorage.seeded = '1';
        localStorage.setItem('fretnav.v1', JSON.stringify(s));
      }
    },
    { ...G, chips: bars(16), ...state },
  );
  await page.goto(server.base);
  await page.evaluate(() => document.fonts.ready);
  const done = async () => {
    assert.deepEqual(errors, []);
    await ctx.close();
  };
  return { page, done };
}
const st = page => page.evaluate(() => JSON.parse(localStorage.getItem('fretnav.v1')));
const playing = page => page.evaluate(() => !!window.__fn.rt.P);
const rt = page => page.evaluate(() => ({ edit: window.__fn.rt.edit, sel: window.__fn.rt.progSel }));
const card = i => `#bars .card[data-ci="${i}"]`;
const pencil = i => `#bars .ced[data-ci="${i}"]`;
const heard = (page, i) => page.waitForFunction(i => window.__fn.rt.P?.idx === i, i, { polling: 'raf', timeout: 9000 });
const sounds = page => page.evaluate(() => window.__osc.length);
// The clicks of the metronome, one a beat (0.5 s at 120), are evenly spaced: playback was never touched.
const even = async page => {
  const t = await page.evaluate(() => window.__osc.filter(x => x.type === 'square').map(x => x.t));
  assert.ok(t.length > 2);
  t.slice(1).forEach((x, i) => assert.ok(Math.abs(x - t[i] - 0.5) < 0.001, `beat ${i + 1}: ${x - t[i]} s`));
};
// The transport's stops, counted: rt.P going from an object to null.
const countStops = page =>
  page.evaluate(() => {
    const r = window.__fn.rt;
    let P = r.P;
    window.__stops = 0;
    Object.defineProperty(r, 'P', {
      configurable: true,
      get: () => P,
      set: v => {
        if (P && !v) window.__stops++;
        P = v;
      },
    });
  });

test('while chord 3 plays: open chord 7, point at chord 9, change 7: one stop, chord 7 changed, no restart', async () => {
  const { page, done } = await open({ chips: bars(16, 2), bpb: 2 }, { viewport: { width: 1280, height: 900 } });
  await countStops(page);
  await page.click('#play');
  await heard(page, 2);
  const shown = i => page.$eval(pencil(i), e => getComputedStyle(e).opacity === '1');
  await page.mouse.move(5, 5);
  assert.equal(await shown(2), false, 'the chord playing shows no pencil by itself');
  const box = await page.locator(card(6)).boundingBox();
  await page.hover(card(6));
  assert.equal(await shown(6), true);
  assert.deepEqual(await page.locator(card(6)).boundingBox(), box, 'nothing moves');
  await page.hover(pencil(6));
  assert.equal(await shown(6), true, 'the pencil stays while the pointer goes to it');
  const n = await page.evaluate(() => window.__fn.rt.P.idx);
  await page.click(pencil(6));
  assert.ok((await page.evaluate(() => window.__fn.rt.P.idx)) - n <= 1, 'no seek');
  assert.match(await page.innerText('#cehead'), /^Chord 7 of 16/);
  assert.equal(await page.innerText('#ceat'), 'bar 7');
  assert.equal(await page.innerText('#cewarn'), 'Playback will stop when you make a change.');
  await page.hover(card(8));
  await heard(page, 6); // the highlight goes over the chord being looked at
  const both = await page.$eval(card(6), e => [e.classList.contains('on'), e.parentNode.classList.contains('edit')]);
  assert.deepEqual(both, [true, true]);
  await heard(page, 7);
  assert.match(await page.innerText('#cehead'), /^Chord 7 of 16/);
  // the value it already has is no change
  await page.click('#cebeats [data-v="2"]');
  await page.click('#cekind [data-v="7th"]');
  // Chromatic only opens the choice of a root and a quality: the chord is the same
  await page.click('#cekind [data-v="chr"]');
  assert.equal(await page.isVisible('#cechr'), true);
  await page.click('#ceq button');
  await page.keyboard.press('Escape');
  assert.equal(await playing(page), true);
  await even(page);
  await page.click('#cebeats [data-v="4"]');
  assert.equal(await playing(page), false);
  assert.equal(await page.evaluate(() => window.__stops), 1);
  assert.deepEqual((await st(page)).chips.map(c => c.b).join(''), '2222224222222222');
  assert.deepEqual(await rt(page), { edit: 6, sel: 6 }, 'the chord edited stays open and selected');
  assert.equal(await page.isVisible('#cewarn'), false);
  await page.waitForTimeout(300);
  assert.equal(await playing(page), false, 'it does not start again');
  // Play again with the editor open: the next change stops it again
  await page.click('#play');
  assert.equal(await page.isVisible('#cewarn'), true);
  await page.click('#cebeats [data-v="1"]');
  assert.equal(await playing(page), false);
  assert.equal((await st(page)).chips[6].b, 1);
  await done();
});

test('count-in, loop wrap and a change as the chord changes: the edit goes to the chord opened', async () => {
  // four times the same symbol: only the place tells them apart
  const chips = [0, 0, 0, 0].map(d => ({ d, a: 0, q: '7th', b: 2 }));
  const { page, done } = await open({ chips, bpb: 2, pcount: true, pbpm: 200 });
  await page.click('#play');
  await page.dblclick(card(3)); // in the count-in, a double click too
  assert.equal(await page.evaluate(() => window.__fn.rt.P.idx), -1);
  assert.deepEqual(await rt(page), { edit: 3, sel: 0 }, 'looking selects nothing');
  await heard(page, 3);
  await heard(page, 0); // the loop
  assert.match(await page.innerText('#cehead'), /^Chord 4 of 4/);
  // the change, in the very frame the chord playing changes
  await page.evaluate(
    () =>
      new Promise(res => {
        const from = window.__fn.rt.P.idx,
          f = () => {
            if (window.__fn.rt.P.idx === from) return requestAnimationFrame(f);
            document.querySelector('#cebeats [data-v="1"]').click();
            res();
          };
        f();
      }),
  );
  assert.equal(await playing(page), false);
  assert.deepEqual(
    (await st(page)).chips.map(c => c.b),
    [2, 2, 2, 1],
  );
  assert.deepEqual(await rt(page), { edit: 3, sel: 3 });
  await done();
});

test('what goes on playing and what stops it: views, panels, text, reharmonise, add, remove, move', async () => {
  const { page, done } = await open({}, { viewport: { width: 1280, height: 900 } });
  await page.click('#play');
  await heard(page, 0); // the status line gets shorter on the first beat and the cards move up: not under the click below
  await page.click('#pmprac');
  await page.click('#pmedit');
  await page.click(pencil(4), { force: true });
  await page.click('#ceclose');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.ci), '4', 'back to the card it came from');
  await page.click('#preharm');
  await page.click('#rhcancel');
  await page.click('#pchartbtn');
  await page.click('#preset button');
  await page.keyboard.press('Escape');
  assert.equal(await playing(page), true);
  await page.waitForTimeout(1300);
  await even(page);
  // text: the first change stops, even when it does not read; the chart stays as it was, and so does what is typed
  const chips = (await st(page)).chips;
  const text = await page.inputValue('#chart');
  await page.fill('#chart', text + ' | H');
  assert.equal(await playing(page), false);
  assert.deepEqual((await st(page)).chips, chips);
  assert.match(await page.innerText('#perr'), /H/);
  await page.click('#pchartbtn');
  await page.click('#pnext'); // draws the page again
  await page.click('#pchartbtn');
  assert.match(await page.inputValue('#chart'), /\| H$/, 'a text that does not read is kept');
  await page.fill('#chart', text);
  await page.click('#pchartbtn');
  const stops = async (what, f) => {
    if (!(await playing(page))) await page.click('#play');
    assert.equal(await playing(page), true, what);
    await f();
    assert.equal(await playing(page), false, what + ' stops');
  };
  await stops('remove', () => page.click('#bars .cx[data-ci="2"]'));
  assert.equal((await st(page)).chips.length, 15);
  await stops('add', () => page.click('#chipadd'));
  assert.deepEqual(await rt(page), { edit: 15, sel: 15 });
  await stops('move', async () => {
    const a = await page.locator(card(1)).boundingBox(),
      b = await page.locator(card(3)).boundingBox();
    await page.mouse.move(a.x + 20, a.y + 40);
    await page.mouse.down();
    await page.mouse.move(b.x + 10, b.y + 40, { steps: 5 });
    await page.waitForTimeout(100);
    assert.equal(await playing(page), true, 'dragging, not dropped yet');
    await page.mouse.up();
  });
  assert.deepEqual(await rt(page), { edit: 15, sel: 2 }, 'the open editor stays on its chord');
  assert.deepEqual(
    (await st(page)).chips.slice(0, 4).map(c => c.d),
    [0, 3, 1, 4],
  );
  await stops('reharmonise', async () => {
    await page.click('#preharm');
    await page.click('#rhscale button');
    await page.click('#rhscale [data-v="maj"]');
    assert.equal(await playing(page), true, 'the preview');
    await page.click('#rhapply');
  });
  await done();
});

test('keyboard: Tab reaches a named pencil while it plays, Escape closes the editor back on its card', async () => {
  const { page, done } = await open({}, { viewport: { width: 1280, height: 900 } });
  await page.click('#play');
  await page.focus(card(2));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Edit chord 3: B♭maj7, bar 3');
  assert.equal(await page.$eval(pencil(2), e => getComputedStyle(e).opacity), '1');
  await page.keyboard.press('Enter');
  assert.match(await page.innerText('#cehead'), /^Chord 3 of 16/);
  await page.focus('#cebeats [aria-pressed=true]');
  await page.keyboard.press('Shift+Tab'); // the keyboard is in use
  await page.keyboard.press('Enter');
  assert.equal(await playing(page), false);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), '3', 'the focus stays on the choice');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#chipedit'), false);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'ced');
  await done();
});

// Real touches (CDP): down, moves, up, at given times.
async function touch(page) {
  const c = await page.context().newCDPSession(page);
  const send = (type, pts) =>
    c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const at = async i => {
    const b = await page.locator(card(i)).boundingBox();
    return [b.x + 30, b.y + 40];
  };
  return {
    send,
    at,
    async tap(i, dx = 0) {
      const [x, y] = await at(i);
      await send('touchStart', [[x + dx, y]]);
      await send('touchEnd', []);
    },
  };
}
const opened = page => page.evaluate(() => (window.__fn.rt.edit < 0 ? null : window.__fn.rt.edit));

test('touch, stopped: a tap sounds on release; a double tap sounds once and opens once; other gestures do not', async () => {
  const { page, done } = await open({}, PHONE);
  const t = await touch(page);
  assert.equal(await page.isVisible('.taphint'), true);
  assert.equal(await page.$eval(pencil(0), e => getComputedStyle(e).opacity), '0');
  const [x, y] = await t.at(1);
  await t.send('touchStart', [[x, y]]);
  assert.equal(await sounds(page), 0);
  await t.send('touchEnd', []);
  assert.ok((await sounds(page)) > 0, 'at once, before a second tap could come');
  assert.deepEqual(await rt(page), { edit: -1, sel: 1 });
  await page.waitForTimeout(500);
  const strums = () => page.evaluate(() => new Set(window.__osc.map(o => Math.round(o.t * 10))).size); // one start time each
  const one = await strums(),
    n = await sounds(page);
  await t.tap(3);
  await t.tap(3);
  assert.equal(await opened(page), 3);
  await page.waitForTimeout(500);
  assert.equal(await sounds(page), n * 2, 'one more chord heard, not two');
  assert.ok((await strums()) > one);
  // the editor is in view at once above the bar with Play, its card above it
  const v = await page.evaluate(() => {
    const r = id => document.querySelector(id).getBoundingClientRect();
    return [r('#bars .card[data-ci="3"]').bottom, r('#chipedit').top, r('#chipedit').bottom, r('#tbdock').top];
  });
  assert.ok(v[0] <= v[1] && v[2] <= v[3] + 1, v.join());
  await page.tap('#ceclose');
  // two chords, one tap each: two selections
  await t.tap(1);
  await t.tap(2);
  assert.equal(await opened(page), null);
  assert.equal((await rt(page)).sel, 2);
  await page.waitForTimeout(400);
  // a scroll, a second finger or a cancelled touch between two taps: two first taps
  const between = async f => {
    await page.waitForTimeout(400);
    await t.tap(2);
    await f();
    await t.tap(2);
    assert.equal(await opened(page), null);
  };
  await between(() => page.evaluate(() => new Promise(r => (scrollBy(0, 5), setTimeout(r, 60)))));
  await between(async () => {
    const [a, b] = await t.at(2);
    await t.send('touchStart', [[a, b]]);
    await t.send('touchStart', [[a, b], [a + 60, b]]); // prettier-ignore
    await t.send('touchEnd', []);
  });
  await between(async () => {
    await t.send('touchStart', [await t.at(2)]);
    await t.send('touchCancel', []);
  });
  // × removes, whatever was tapped before
  await page.waitForTimeout(400);
  await t.tap(2);
  await page.tap('#bars .cx[data-ci="2"]');
  assert.equal((await st(page)).chips.length, 15);
  assert.equal(await opened(page), null);
  // a screen reader's press on the button that is always there (a click with no touch)
  await page.evaluate(s => document.querySelector(s).click(), pencil(5));
  assert.equal(await opened(page), 5);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'cehead');
  await done();
});

test('touch, playing or counting in: one tap does nothing, two open the editor silently, over a beat change', async () => {
  const { page, done } = await open({ pcount: true, chips: bars(32) }, PHONE);
  const t = await touch(page);
  await page.tap('#play');
  await t.tap(2);
  await page.waitForTimeout(400);
  assert.deepEqual([await opened(page), (await rt(page)).sel], [null, 0]);
  await t.tap(2);
  await t.tap(2);
  assert.equal(await opened(page), 2);
  assert.equal(await page.evaluate(() => window.__fn.rt.P.idx), -1, 'still counting in');
  await page.tap('#ceclose');
  await heard(page, 0);
  await heard(page, 1);
  // a tap just before the chord changes, one just after
  await page.waitForFunction(() => parseFloat(document.querySelector('#bars .card.on .pr').style.width) > 92, null, {
    polling: 'raf',
  });
  await t.tap(3);
  await heard(page, 2);
  await t.tap(3);
  assert.equal(await opened(page), 3);
  await heard(page, 3);
  assert.equal(await playing(page), true);
  await even(page);
  // Stop is in reach
  const top = await page.evaluate(() => {
    const r = play.getBoundingClientRect();
    return document.elementFromPoint(r.x + 10, r.y + 10).closest('button')?.id;
  });
  assert.equal(top, 'play');
  await page.tap('#ceright');
  assert.equal(await playing(page), false);
  assert.deepEqual(await rt(page), { edit: 4, sel: 4 });
  assert.deepEqual(
    (await st(page)).chips.slice(2, 6).map(c => c.d),
    [2, 4, 3, 5],
  );
  // Practice keeps its own taps: two quick ones select, and open nothing
  await page.tap('#ceclose');
  await page.tap('#pmprac');
  await page.locator('#pprow .pc').nth(5).tap();
  await page.locator('#pprow .pc').nth(5).tap();
  assert.deepEqual(await rt(page), { edit: -1, sel: 5 });
  await done();
});

test('the editor on phones, both ways up, in French: a 32-bar chart, its first and last chord, all in the window', async () => {
  for (const [width, height] of [
    [320, 480],
    [343, 550],
    [430, 932],
    [667, 375],
    [844, 281],
  ]) {
    const { page, done } = await open({ chips: bars(32), lang: 'fr' }, { ...PHONE, viewport: { width, height } });
    for (const i of [0, 31]) {
      await page.evaluate(s => document.querySelector(s).click(), pencil(i));
      const m = await page.evaluate(i => {
        const q = s => document.querySelector(s).getBoundingClientRect(),
          e = q('#chipedit'),
          c = q(`#bars .card[data-ci="${i}"]`),
          p = q('#play'),
          x = q('#ceclose');
        return {
          e: [e.left, e.top, e.right, e.bottom],
          card: c.top < e.top && c.bottom > 0,
          play: p.top >= 0 && p.bottom <= innerHeight && (p.top >= e.bottom - 1 || p.right <= e.left),
          x: Math.min(x.width, x.height),
          wide: document.documentElement.scrollWidth <= innerWidth && chipedit.scrollWidth <= chipedit.clientWidth + 1,
        };
      }, i);
      const at = `${width}×${height}, chord ${i + 1}: ${JSON.stringify(m)}`;
      assert.ok(m.e[0] >= 0 && m.e[1] >= 0 && m.e[2] <= width + 1 && m.e[3] <= height + 1, at);
      assert.ok(m.card && m.play && m.x >= 44 && m.wide, at);
      await page.click('#ceclose');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.ci), String(i));
    }
    await done();
  }
});

// ---------- Progressions as things that are kept ----------
const chip = (d, b = 4) => ({ d, a: 0, q: '7th', b });
const A = { name: 'Alpha', chips: [chip(0), chip(3)], bpb: 4, bpm: 90, t: 7, sc: 'min' };
const B = { name: 'Beta', chips: [chip(4), chip(0)], bpb: 3, bpm: 100, t: 0, sc: 'maj' };
const KEPT = { chips: A.chips, pbpm: 90, psel: 0, presets: [A, B] };
const names = async page => (await st(page)).presets.map(p => p.name).join();
const marked = page => page.$eval('#preset .mk-mbtn', b => b.classList.contains('mk-marked'));
const dialog = page => page.isVisible('#pdlg');
const noWrites = (page, on) =>
  page.evaluate(on => {
    const P = Storage.prototype;
    window.__set ??= P.setItem;
    P.setItem = on
      ? () => {
          throw new DOMException('full', 'QuotaExceededError');
        }
      : window.__set;
  }, on);

test('Midnight blues: created empty in G minor, 58 bpm, reloaded, filled, saved twice, copied, renamed, cleared, deleted', async () => {
  const { page, done } = await open({ ...KEPT, pview: 'practice', t: 9, ct: 9 });
  // from Practice; the tonic moved Alpha: it is a change, given up here
  await page.click('#pppick button');
  await page.click('#pppick [data-v=new]');
  await page.click('#pddiscard');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pname');
  await page.keyboard.type('  Midnight blues ');
  await page.click('#pftonic button');
  await page.click('#pftonic [data-v="7"]');
  assert.equal((await page.innerText('#pfmode button')).trim(), 'minor');
  await page.fill('#pfbpm', '58');
  assert.equal((await st(page)).t, 9, 'a draft until Create');
  await page.press('#pfbpm', 'Enter');
  const isNew = async () => {
    const s = await st(page);
    assert.deepEqual(s.presets[2], { name: 'Midnight blues', chips: [], bpb: 4, bpm: 58, t: 7, sc: 'min' });
    assert.deepEqual([s.psel, s.chips, s.t, s.csc, s.pbpm], [2, [], 7, 'min', 58]);
    assert.equal(await page.getAttribute('#pmedit', 'aria-pressed'), 'true');
    assert.equal((await page.innerText('#preset button')).trim(), 'Midnight blues');
    assert.equal(await marked(page), false);
    assert.equal(await page.innerText('#pstat'), 'Empty chart: 0 bars, 4/4.');
    assert.equal(await page.isDisabled('#play'), true);
    assert.equal(await page.locator('#bars .card').count(), 0);
    assert.equal(await page.innerText('#chipadd'), 'Add first chord');
  };
  await isNew();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'chipadd');
  await page.reload();
  await isNew();
  await page.click('#chipadd');
  assert.match(await page.innerText('#cehead'), /^Chord 1 of 1: i · Gm/);
  await page.click('#chipadd');
  assert.equal(await marked(page), true);
  await page.click('#psave');
  assert.equal(await marked(page), false);
  assert.equal(await page.getAttribute('#psave', 'aria-disabled'), 'true');
  await page.click('#cebeats [data-v="2"]');
  await page.click('#psave');
  assert.equal(await names(page), 'Alpha,Beta,Midnight blues', 'in place, twice');
  assert.deepEqual(
    (await st(page)).presets[2].chips.map(c => c.b),
    [4, 2],
  );
  await pickProg(page, 1);
  await pickProg(page, 2);
  assert.equal(await page.locator('#bars .card').count(), 2);
  // a copy: the original stays; the name offered is free
  await more(page, 'saveas');
  assert.equal(await page.inputValue('#pname'), 'Midnight blues (2)');
  assert.equal(await page.innerText('#pdro'), 'Saved with it: G minor, 4/4, 58 bpm.');
  await page.click('#pdok');
  assert.equal((await st(page)).psel, 3);
  // renamed with a change that is not saved: only the name is written
  await page.dblclick(card(1));
  await page.click('#cebeats [data-v="8"]');
  await more(page, 'rename');
  await page.fill('#pname', 'Late blues');
  await page.click('#pdok');
  let s = await st(page);
  assert.equal(await names(page), 'Alpha,Beta,Midnight blues,Late blues');
  assert.deepEqual([s.presets[3].chips[1].b, s.chips[1].b], [2, 8]);
  assert.equal(await marked(page), true);
  // clear, revert, clear and save empty
  await more(page, 'clear');
  assert.match(await page.innerText('#pdtext'), /Late blues/);
  await page.click('#pdok');
  s = await st(page);
  assert.deepEqual([s.chips, s.psel, s.t, s.csc, s.pbpm, s.presets[3].chips.length], [[], 3, 7, 'min', 58, 2]);
  await more(page, 'revert');
  await page.click('#pdok');
  assert.deepEqual(
    (await st(page)).chips.map(c => c.b),
    [4, 2],
  );
  assert.equal(await marked(page), false);
  await more(page, 'clear');
  await page.click('#pdok');
  await page.click('#psave');
  assert.deepEqual((await st(page)).presets[3].chips, []);
  assert.equal(await marked(page), false);
  await more(page, 'del');
  await page.click('#pdok');
  s = await st(page);
  assert.equal(await names(page), 'Alpha,Beta,Midnight blues');
  assert.deepEqual([s.psel, s.chips.length], [2, 2]);
  await done();
});

test('names: blank, taken in any case or Unicode form, a built-in in either language; the rest of the form stays', async () => {
  const { page, done } = await open({ ...KEPT, presets: [A, B, { ...A, name: 'Été' }] });
  await pickProg(page, 'new');
  await page.fill('#pfbpm', '66');
  await page.click('#pfbpb [data-v="3"]');
  for (const [n, why] of [
    ['   ', /Enter a name/],
    ['ALPHA ', /already/],
    ['e\u0301te\u0301', /already/],
    ['12-bar blues', /already/],
    ['blues 12 MESURES', /already/],
  ]) {
    await page.fill('#pname', n);
    await page.press('#pname', 'Enter');
    assert.match(await page.innerText('#pnerr'), why, n);
    assert.equal(await page.inputValue('#pname'), n);
    assert.equal(await page.getAttribute('#pname', 'aria-invalid'), 'true');
  }
  assert.equal(await page.inputValue('#pfbpm'), '66');
  await page.fill('#pname', 'Ete');
  for (const t of ['', '39', '221', '5.5']) {
    await page.fill('#pfbpm', t);
    await page.click('#pdok');
    assert.match(await page.innerText('#pfbpmerr'), /40 to 220/);
  }
  await page.fill('#pfbpm', '66');
  // an Enter that ends a composition is not the form's
  await page.$eval('#pname', e =>
    e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })),
  );
  assert.equal(await dialog(page), true);
  // Escape closes the list first, then the form; nothing was made
  await page.click('#pfmode button');
  await page.keyboard.press('Escape');
  assert.equal(await dialog(page), true);
  await page.keyboard.press('Escape');
  assert.equal(await dialog(page), false);
  assert.equal(await names(page), 'Alpha,Beta,Été');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#preset') !== null), true);
  // two Enters at once make one
  await pickProg(page, 'new');
  await page.fill('#pname', 'Ete');
  await page.evaluate(() => (pdform.requestSubmit(), pdform.requestSubmit()));
  assert.equal(await names(page), 'Alpha,Beta,Été,Ete');
  await done();
});

test('unsaved work: Save, Discard and Cancel before another progression; a built-in saves as a copy; nothing lost on the way', async () => {
  const { page, done } = await open({ ...KEPT, pcount: false });
  const edit = async () => {
    await page.evaluate(() => document.querySelector('#bars .ced[data-ci="0"]').click());
    await page.click('#cebeats [data-v="2"]');
  };
  await edit();
  await page.click('#play');
  await pickProg(page, 1);
  await page.click('#pdcancel');
  assert.equal(await playing(page), true, 'a question and Cancel leave the music alone');
  assert.deepEqual([(await st(page)).psel, (await st(page)).chips[0].b], [0, 2]);
  await pickProg(page, 1);
  assert.equal(await page.isVisible('#pdstop'), true);
  await page.click('#pdstop');
  assert.equal(await playing(page), false);
  assert.equal(await page.isVisible('#pdstop'), false);
  await page.click('#pdok'); // Save
  let s = await st(page);
  assert.deepEqual([s.psel, s.presets[0].chips[0].b, s.t, s.bpb], [1, 2, 0, 3]);
  await edit();
  await pickProg(page, 0);
  await page.click('#pddiscard');
  s = await st(page);
  assert.deepEqual([s.psel, s.presets[1].chips[0].b], [0, 4]);
  // Discard, then Cancel on the form: the change is still there
  await page.click('#play');
  await edit();
  await page.click('#cebeats [data-v="6"]');
  await pickProg(page, 'new');
  await page.click('#pddiscard');
  await page.keyboard.press('Escape');
  assert.deepEqual([(await st(page)).psel, (await st(page)).chips[0].b], [0, 6]);
  await page.click('#psave');
  // a built-in: Save opens Save as…; cancelled, the change stays; done, it goes on to what was asked
  await pickProg(page, 'b:blues');
  assert.equal(await page.innerText('#psavet'), 'Save as…');
  assert.equal(await marked(page), false);
  await edit();
  await pickProg(page, 1);
  await page.click('#pdok');
  assert.equal(await page.innerText('#pdh'), 'Save as');
  await page.keyboard.press('Escape');
  assert.deepEqual([(await st(page)).psel, (await st(page)).chips[0].b], ['b:blues', 2]);
  await pickProg(page, 1);
  await page.click('#pdok');
  assert.equal(await page.inputValue('#pname'), '12-bar blues (2)');
  await page.click('#pdok');
  s = await st(page);
  assert.deepEqual([s.psel, await names(page), s.presets[2].chips[0].b], [1, 'Alpha,Beta,12-bar blues (2)', 2]);
  // back to the first value: no asterisk, no question; the switch never asks
  await edit();
  assert.equal(await marked(page), true);
  await page.click('#pmprac');
  await page.click('#pmedit');
  assert.equal(await dialog(page), false);
  await page.click('#cebeats [data-v="4"]');
  assert.equal(await marked(page), false);
  // a text that does not read cannot be saved, and is not lost unless given up
  await page.click('#pchartbtn');
  await page.fill('#chart', 'C | H');
  await pickProg(page, 0);
  await page.click('#pdok');
  assert.match(await page.innerText('#pderr'), /error/);
  await page.click('#pdcancel');
  await page.click('#psave');
  assert.match(await page.innerText('#pserr'), /error/);
  assert.equal(await page.inputValue('#chart'), 'C | H');
  await pickProg(page, 0);
  await page.click('#pddiscard');
  assert.doesNotMatch(await page.inputValue('#chart'), /H/);
  await done();
});

test('Save, a copy and a new name leave the music alone; a new progression, clear and delete stop it', async () => {
  const { page, done } = await open({ ...KEPT, pcount: false, pbpm: 120 });
  await page.click('#play');
  await page.click('#psave'); // the tempo
  await savePreset(page, 'Copy');
  await more(page, 'rename');
  await page.keyboard.type('Copy 2');
  await page.click('#pdok');
  await more(page, 'clear');
  await page.click('#pdcancel');
  await page.waitForTimeout(1200);
  assert.equal(await playing(page), true);
  await even(page);
  assert.equal(await names(page), 'Alpha,Beta,Copy 2');
  for (const f of [
    async () => (await more(page, 'clear'), page.click('#pdok')),
    async () => (await more(page, 'del'), page.click('#pdok')),
    async () => (await pickProg(page, 'new'), await page.fill('#pname', 'N'), page.click('#pdok')),
  ]) {
    if (!(await playing(page)))
      await pickProg(page, 0)
        .then(() => dialog(page))
        .then(d => d && page.click('#pddiscard'));
    if (!(await playing(page))) await page.click('#play');
    await f();
    assert.equal(await playing(page), false);
    await page.waitForTimeout(100);
    assert.equal(await playing(page), false);
  }
  await done();
});

test('a browser that cannot write: nothing changes, and it says so', async () => {
  const { page, done } = await open({ ...KEPT, pbpm: 120, pcount: false });
  await page.click('#play');
  const before = await page.evaluate(() => localStorage['fretnav.v1']);
  await noWrites(page, true);
  await page.click('#psave');
  assert.match(await page.innerText('#pserr'), /could not save/);
  assert.equal(await marked(page), true, 'still not saved');
  for (const [go, typed] of [
    [() => more(page, 'saveas'), 'X'],
    [() => more(page, 'rename'), 'Y'],
    [() => more(page, 'del'), null],
    [() => pickProg(page, 'new').then(() => page.click('#pddiscard')), 'Z'],
  ]) {
    await go();
    if (typed) await page.fill('#pname', typed);
    await page.click('#pdok');
    assert.match(await page.innerText('#pderr'), /could not save/);
    if (typed) assert.equal(await page.inputValue('#pname'), typed);
    await page.click('#pdcancel');
  }
  assert.equal(await page.evaluate(() => localStorage['fretnav.v1']), before);
  assert.equal(await page.innerText('#preset .mk-mval'), 'Alpha');
  assert.equal(await page.locator('#bars .card').count(), 2);
  assert.equal(await playing(page), true);
  await noWrites(page, false);
  await page.click('#psave');
  assert.equal((await st(page)).presets[0].bpm, 120);
  await done();
});

test('a shared link is a draft of its own: it asks before it replaces unsaved work, and never takes a namesake’s place', async () => {
  const { page, done } = await open(KEPT);
  const go = p => page.evaluate(h => void (location.hash = h), '#p=' + shareCode(p));
  await page.evaluate(() => document.querySelector('#bars .ced[data-ci="0"]').click());
  await page.click('#cebeats [data-v="2"]');
  await go({ ...B, name: 'Alpha' });
  await page.click('#pdcancel');
  assert.deepEqual([(await st(page)).psel, (await st(page)).chips[0].b], [0, 2]);
  await go({ ...B, name: 'Alpha' });
  await page.click('#pddiscard');
  let s = await st(page);
  assert.deepEqual([s.psel, s.pshared, s.t, s.presets[0].chips.length, s.presets[0].t], [null, 'Alpha', 0, 2, 7]);
  assert.equal(await page.getAttribute('#preset .mk-mbtn', 'aria-label'), 'Preset: Alpha (not saved)');
  await page.click('#psave');
  assert.equal(await page.inputValue('#pname'), 'Alpha (2)');
  await page.click('#pdok');
  assert.equal(await names(page), 'Alpha,Beta,Alpha (2)');
  // an older state: no pshared, no csc; its records stay as they are
  await done();
  const old = await open({
    psel: 1,
    chips: B.chips,
    bpb: 3,
    pbpm: 100,
    t: 0,
    sc: 'maj',
    csc: undefined,
    presets: [A, B],
  });
  assert.equal(await marked(old.page), false);
  assert.deepEqual((await st(old.page)).presets, [A, B]);
  await old.done();
});

test('phones, the form for a new progression: everything in reach with little height, the values kept on rotation, EN and FR', async () => {
  for (const [width, height, lang] of [
    [320, 480, 'fr'],
    [320, 260, 'fr'], // the keyboard open
    [343, 550, 'en'],
    [390, 844, 'fr'],
    [430, 932, 'en'],
    [667, 375, 'fr'],
    [844, 281, 'fr'],
    [844, 160, 'en'], // the keyboard open, on its side
  ]) {
    const { page, done } = await open({ ...KEPT, lang }, { ...PHONE, viewport: { width, height } });
    const at = `${width}×${height} ${lang}`;
    await page.tap('#pppick button');
    await page.tap('#pppick [data-v=new]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'pname', at);
    await page.fill('#pname', 'Alpha');
    await page.press('#pname', 'Enter');
    const m = await page.evaluate(() => {
      const r = id => document.getElementById(id).getBoundingClientRect(),
        seen = q => q.top >= -0.5 && q.bottom <= innerHeight + 0.5 && q.left >= 0 && q.right <= innerWidth;
      return {
        name: seen(r('pname')),
        err: seen(r('pnerr')),
        ok: seen(r('pdok')),
        clear: r('pnerr').bottom <= r('pdok').top || innerHeight < 260,
        wide: pdlg.scrollWidth <= pdlg.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        small: [...pdlg.querySelectorAll('button, input')]
          .filter(b => b.getClientRects().length)
          .filter(b => b.offsetHeight < 44 || b.offsetWidth < 44)
          .map(b => b.id || b.textContent),
        font: parseFloat(getComputedStyle(pname).fontSize) >= 16,
      };
    });
    const low = height < 200; // the whole form scrolls
    const { err, ok, ...rest } = m;
    assert.deepEqual(rest, { name: true, clear: true, wide: true, small: [], font: true }, at);
    assert.ok(low || (err && ok), at + JSON.stringify(m));
    await page.fill('#pname', 'Bleu nuit');
    await page.tap('#pfbpb [data-v="6"]');
    await page.setViewportSize({ width: height < 400 ? 390 : height, height: width });
    await page.waitForTimeout(100);
    assert.equal(await page.inputValue('#pname'), 'Bleu nuit');
    await page.tap('#pdok');
    assert.equal((await st(page)).presets[2].bpb, 6);
    assert.equal(await page.$eval('#chipadd', b => b.getBoundingClientRect().bottom <= innerHeight), true, at);
    await done();
  }
});

test('Edit on phones, tablets and desktops: Save and More in reach, a long name keeps its mark, nothing overflows', async () => {
  const long = { ...A, chips: bars(32), name: 'Une progression au nom vraiment très long, pour les soirées d’hiver' };
  for (const [width, height, lang] of [
    [320, 480, 'fr'],
    [390, 844, 'en'],
    [667, 375, 'fr'],
    [844, 281, 'fr'],
    [820, 1180, 'en'],
    [1280, 800, 'fr'],
    [1440, 900, 'en'],
  ]) {
    const { page, done } = await open(
      { presets: [long], psel: 0, chips: long.chips, pbpm: 92, lang },
      { viewport: { width, height }, hasTouch: width < 1000, isMobile: width < 1000 },
    );
    const at = `${width}×${height} ${lang}`;
    const m = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(),
        host = ['#preset', '#pppick'].find(s => r(s).width),
        n = r(host);
      return {
        mark: r(host + ' .mk-mark').width > 5,
        chevron: r(host + ' .mk-mbtn > .ic').right <= n.right + 1 && n.right <= innerWidth,
        save: r('#psave').height >= 44 && r('#psave').right <= innerWidth && r('#psave').bottom <= innerHeight,
        more: r('#pmore button').width >= 44 && r('#pmore').right <= innerWidth && r('#pmore').bottom <= innerHeight,
        wide: document.documentElement.scrollWidth <= innerWidth,
      };
    });
    assert.deepEqual(m, { mark: true, chevron: true, save: true, more: true, wide: true }, at);
    await page.click('#pmore button');
    const l = await page.locator('#pmore .mk-list').boundingBox();
    assert.ok(l.x >= 0 && l.x + l.width <= width && l.y >= 0 && l.y + l.height <= height, at + JSON.stringify(l));
    await done();
  }
});

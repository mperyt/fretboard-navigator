// Browser tests of Progression's editor: looking at chords while the progression plays, what stops it, a finger's taps;
// creating, saving and maintaining progressions, and unsaved work. Run with `npm run test:browser`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { AUDIO_SPY, serve, pickLang } from './support.mjs';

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

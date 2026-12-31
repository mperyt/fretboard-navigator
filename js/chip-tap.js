// Neckster: a finger on the chord cards of Progression's editor (a mouse, a trackpad and the keyboard use the page's
// clicks). One tap selects and sounds the chord as soon as the finger leaves; a second tap on the same card right after
// opens its editor, without a second sound. While the progression plays (or counts in) the first tap does nothing. The
// double tap's time only decides what the second tap is: the first one never waits for it.
import { rt } from './state.js';

const MOVE = 8, // px: more is a drag or a scroll (the same as the drag that moves a chord)
  HOLD = 600, // ms: a longer press is no tap
  TWICE = 350, // ms between the end of a tap and the start of the next
  NEAR = 40; // px between the two

const html = document.documentElement;
// html.touchin: the last thing used was a finger, so nothing is shown on hover; on a device with both, moving the mouse
// brings the hover controls back.
html.classList.toggle('touchin', matchMedia('(hover: none)').matches);
addEventListener('pointerdown', e => html.classList.toggle('touchin', e.pointerType === 'touch'), true);
addEventListener('pointermove', e => e.pointerType !== 'touch' && html.classList.remove('touchin'), true);

let forget = () => {};
// Another view, or anything that draws the chart's controls again: the next tap is a first one.
export const resetTaps = () => forget();

// bars: the element that holds the cards (.card with data-ci). card(i): the chord of card i (the same object while it is
// the same chord of the chart); tap(i), double(i): what the taps do.
export function chipTaps(bars, { card, tap, double }) {
  let t = null, // the press: the card, its chord, where, when, and what played
    last = null; // the tap before
  forget = () => (t = last = null);
  bars.addEventListener(
    'touchstart',
    e => {
      const el = e.target.closest('.card'),
        f = e.touches[0];
      // a list open somewhere: the tap closes it, as a click
      if (!el || e.touches.length > 1 || document.querySelector('[aria-expanded=true][aria-haspopup]')) return forget();
      t = { i: +el.dataset.ci, c: card(+el.dataset.ci), x: f.clientX, y: f.clientY, at: performance.now(), P: rt.P };
    },
    { passive: true },
  );
  // a second finger, anywhere: a pinch
  document.addEventListener('touchstart', e => e.touches.length > 1 && forget(), { passive: true, capture: true });
  bars.addEventListener(
    'touchmove',
    e => t && Math.hypot(e.touches[0].clientX - t.x, e.touches[0].clientY - t.y) >= MOVE && forget(),
    { passive: true },
  );
  bars.addEventListener('touchcancel', forget);
  addEventListener('scroll', forget, { passive: true, capture: true });
  bars.addEventListener(
    'touchend',
    e => {
      const q = t,
        now = performance.now();
      t = null;
      if (!q || e.touches.length || now - q.at > HOLD || q.P !== rt.P || card(q.i) !== q.c) return forget();
      // this was the tap: no click after it
      if (e.cancelable) e.preventDefault();
      if (document.activeElement?.matches('input, textarea')) document.activeElement.blur(); // closes the keyboard
      const twice =
        last &&
        last.c === q.c &&
        last.P === q.P &&
        q.at - last.at < TWICE &&
        Math.hypot(q.x - last.x, q.y - last.y) < NEAR;
      last = twice ? null : { ...q, at: now };
      if (twice) double(q.i);
      else if (!rt.P) {
        const keep = last;
        tap(q.i);
        last = keep; // drawing the cards again is part of this tap
      }
    },
    { passive: false },
  );
}

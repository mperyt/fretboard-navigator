// Neckster: sound. Web Audio only; it knows nothing about the page or the app's state.
//
// One lookahead scheduler serves both runs and the progression: every 25 ms it asks step(time) for
// the events due in the next 120 ms and schedules their sounds at exact audio times; on each
// animation frame it calls show() with the latest event whose time has come. Timing therefore never
// depends on timers or on how long drawing takes (a browser test checks note spacing to 1 ms).
// In a hidden tab browsers run timers only about once a second, so there it plans 3 s ahead.

const LOOKAHEAD = 0.12,
  HIDDEN_LOOKAHEAD = 3,
  TICK_MS = 25,
  IDLE = 10;
const ahead = () => (document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD);
let ac = null,
  onBlocked = () => {},
  owner = null;
const running = new Set();
// The last timer tick before a tab is hidden can come late: plan ahead at once.
document.addEventListener('visibilitychange', () => {
  for (const s of running) s.tick();
  if (!document.hidden) {
    fresh();
    awake(); // the browser lets the screen lock go while the page is hidden: take it again
  }
});
window.addEventListener('focus', fresh);
// While something plays, the screen stays on (Screen Wake Lock, where the browser has it; Maciej, 21 Dec 2026).
// Taken when playback starts, let go when nothing plays any more.
let lock = null,
  asking = false;
function awake() {
  const wl = navigator.wakeLock;
  if (running.size && !lock && !asking && wl && !document.hidden) {
    asking = true;
    wl.request('screen').then(
      l => {
        asking = false;
        lock = l;
        l.addEventListener('release', () => {
          if (lock === l) lock = null;
        });
        if (!running.size) awake();
      },
      () => (asking = false),
    );
  } else if (!running.size && lock) {
    const l = lock;
    lock = null;
    l.release().catch(() => {});
  }
}
// An open AudioContext keeps the speaker in use even in silence, so the computer never goes to sleep by
// itself. So IDLE seconds after the last sound has died away, with nothing playing, it is closed; the
// next sound makes a new one, as the first sound of the visit does. (Closed, not suspended: Safari's
// resume() can stay pending for good.) Called after each sound outside playback and when playback ends.
let idle = 0,
  sounds = []; // those not yet over: { t, end, g, owner, cut } (see keep)
function rest() {
  clearTimeout(idle);
  if (!ac || running.size) return;
  const left = Math.max(0, ...sounds.map(x => x.end - heardNow()));
  idle = setTimeout(fresh, (left + IDLE) * 1000);
}
// After the user has been in another tab or app, Safari can leave the AudioContext saying 'running'
// while it stays silent; a new one plays. So when the page comes back with nothing playing, the
// next sound starts a new context.
function fresh() {
  if (!ac || running.size) return;
  clearTimeout(idle);
  const c = ac;
  ac = null;
  try {
    c.close().catch(() => {});
  } catch (e) {}
}

// fn(true) when the browser refuses to play sound, fn(false) when sound works.
export function setOnBlocked(fn) {
  onBlocked = fn;
}

// Resumes or creates the AudioContext (it can be suspended after sleep). If the browser still
// refuses 400 ms after resume() settles, or 2 s after asking (Safari's resume() can stay pending for
// good), the context is closed and every running scheduler ends (its done() is called).
export function ensureAC() {
  try {
    // On iPhone and iPad, 'playback' keeps sound on with the silent switch on. Only there: on a Mac,
    // Safari tabs that had set it could stay silent after another app used sound.
    if (navigator.audioSession && navigator.maxTouchPoints > 0) {
      try {
        navigator.audioSession.type = 'playback';
      } catch (e) {}
    }
    if (ac && ac.state === 'closed') ac = null;
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      sounds = []; // its clock starts at 0
    }
    if (ac.state !== 'running') {
      const c = ac;
      let done = false;
      const chk = () => {
        if (done || ac !== c) return;
        done = true;
        if (c.state !== 'running') {
          onBlocked(true);
          try {
            c.close();
          } catch (e) {}
          ac = null;
          for (const s of [...running]) s.finish();
        } else onBlocked(false);
      };
      const later = () => setTimeout(chk, 400);
      const p = c.resume();
      if (p && p.then) p.then(later, later);
      else later();
      setTimeout(chk, 2000);
    } else onBlocked(false);
    return true;
  } catch (e) {
    onBlocked(true);
    return false;
  }
}

// Audio time of the sound reaching the ears now: the output can be well behind currentTime
// (Bluetooth headphones), and the page follows what is heard. outputLatency: Safari 18.4+.
function heardNow() {
  const l = (ac.outputLatency || 0) + (ac.baseLatency || 0);
  return ac.currentTime - (l > 0 && l < 2 ? l : 0);
}

const mf = x => 440 * Math.pow(2, (x - 69) / 12);
// Every sound comes through here (it starts at t and ends at `end`), with the scheduler whose step() started it:
// stopping that one silences the sounds not yet heard, and fades the held ones (those with a cut()).
const keep = (t, g, end, cut) => {
  sounds = sounds.filter(x => x.end > ac.currentTime);
  const x = { t, g, end, owner, cut };
  sounds.push(x);
  if (!owner) rest();
  return x;
};
function silence(s, heldOnly) {
  if (!ac) return;
  const now = ac.currentTime;
  for (const x of sounds) {
    if (x.owner !== s || (heldOnly && !x.cut)) continue;
    if (x.t > now) {
      x.end = 0;
      try {
        x.g.disconnect();
      } catch (e) {}
    } else if (x.cut) x.cut(now);
  }
}

function tone(type, freq, t, dur, vol, att) {
  const o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + (att || 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
  keep(t, g, t + dur + 0.05);
}
// Metronome click; accent on beat 1.
export function clickAt(t, accent) {
  tone('square', accent ? 1760 : 1100, t, 0.04, accent ? 0.12 : 0.06);
}
// A held note: it fades evenly from vol to vol × left over dur seconds, however long that is, then is let go in
// RELEASE seconds, as the next chord starts. Two gains: `g` is the fade, `r` the letting go.
const RELEASE = 0.08;
function ring(freq, t, dur, vol, att, left) {
  const o = ac.createOscillator(),
    g = ac.createGain(),
    r = ac.createGain();
  o.type = 'triangle';
  o.frequency.value = freq;
  let tau = dur / Math.log(1 / left),
    off = t + dur; // when it is let go
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + att);
  g.gain.setTargetAtTime(0, t + att, tau);
  o.connect(g);
  g.connect(r);
  r.connect(ac.destination);
  o.start(t);
  const letGo = at => {
    off = at;
    r.gain.cancelScheduledValues(0);
    r.gain.setValueAtTime(1, at);
    r.gain.linearRampToValueAtTime(0, at + RELEASE);
    o.stop(at + RELEASE + 0.02);
  };
  letGo(off);
  const x = keep(t, r, off + RELEASE + 0.02, at => {
    if (at >= off) return; // already let go
    letGo(at);
    x.end = at + RELEASE + 0.02;
  });
  // From audio time `at` on, the rest of the note lasts until `end` instead (the tempo changed): the fade follows.
  return (at, end) => {
    if (Math.abs(end - off) < 0.001 || at >= off || end <= at) return;
    tau *= (end - at) / (off - at);
    g.gain.setTargetAtTime(0, at, tau);
    letGo(end);
    x.end = end + RELEASE + 0.02;
  };
}
// Backing for chord c (from parseChord) held for dur seconds: a bass note and a soft chord, which fades less, so the
// harmony is still heard at the end of a long chord. With `left`, both fade to that share of their level instead.
// Returns fn(at, end), which moves its end (see ring).
export function backAt(t, c, dur, left) {
  let b = 36 + (c.bass != null ? c.bass : c.root);
  if (b < 40) b += 12;
  const notes = [
    ring(mf(b), t, dur, 0.35, 0.01, left || 0.2),
    ...c.pcs.map(pc => ring(mf(55 + ((pc - 7 + 12) % 12)), t, dur, 0.045, 0.04, left || 0.4)),
  ];
  return (at, end) => notes.forEach(f => f(at, end));
}
// Plucked note m (MIDI): now, or at audio time t inside a scheduler's step().
export function pluck(m, t) {
  if (t == null) {
    if (!ensureAC()) return;
    t = ac.currentTime;
  }
  const f = mf(m);
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = f;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(f * 6, t);
  lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.4);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  o.connect(lp);
  lp.connect(g);
  g.connect(ac.destination);
  o.start(t);
  o.stop(t + 1);
  keep(t, g, t + 1);
}

// Starts a scheduler. Returns { stop(), hush() }, or null when sound cannot start (hush: its held sounds fade now).
//   lead:  seconds before the first event
//   step(time): schedule the sounds of the next event at audio time `time` and return
//               { dur, mark } (seconds to the following event, anything to pass to show), or null to end
//   show(mark, now, time): called on every animation frame with the latest event that has been heard
//               (now: the audio time being heard, behind currentTime by the output latency)
//   done(): called once when the sequence has ended (after its last event) or sound was lost;
//           not called after stop()
export function startScheduler({ lead = 0.05, step, show, done }) {
  if (!ensureAC()) return null;
  const s = { time: ac.currentTime + lead, end: null, marks: [], timer: 0, raf: 0, stopped: false };
  s.stop = () => {
    if (s.stopped) return;
    s.stopped = true;
    running.delete(s);
    awake();
    clearInterval(s.timer);
    cancelAnimationFrame(s.raf);
    silence(s);
    rest();
  };
  s.finish = () => {
    if (!s.stopped) {
      s.stop();
      done();
    }
  };
  const tick = () => {
    if (s.stopped) return;
    if (!ac) {
      s.finish();
      return;
    }
    const now = ac.currentTime;
    // the sequence ended (checked here too, as a hidden tab gets no animation frames)
    if (s.end != null && heardNow() >= s.end) {
      s.finish();
      return;
    }
    // after a long stall (tab asleep), carry on from now instead of playing the missed events at once
    if (s.time < now) s.time = now + 0.02;
    while (s.end == null && s.time < now + ahead()) {
      owner = s;
      let r;
      try {
        r = step(s.time);
      } finally {
        owner = null;
      }
      if (!r) {
        s.end = s.time;
        break;
      }
      s.marks.push({ t: s.time, mark: r.mark });
      s.time += r.dur;
    }
    // keep the latest event that has been heard and every one still to come
    const heard = heardNow(),
      past = s.marks.findLastIndex(m => m.t <= heard);
    if (past > 0) s.marks.splice(0, past);
  };
  const frame = () => {
    if (s.stopped) return;
    if (!ac) {
      s.finish();
      return;
    }
    const now = heardNow();
    if (s.end != null && now >= s.end) {
      s.finish();
      return;
    }
    let mk = null;
    for (const m of s.marks) {
      if (m.t <= now) mk = m;
      else break;
    }
    if (mk) show(mk.mark, now, mk.t);
    s.raf = requestAnimationFrame(frame);
  };
  s.tick = tick;
  running.add(s);
  awake();
  s.timer = setInterval(tick, TICK_MS);
  tick();
  s.raf = requestAnimationFrame(frame);
  return { stop: s.stop, hush: () => silence(s, true) };
}

// Logic tests: run with `npm test` (Node only, no browser needed).
// They import the music model (js/music.js) and the text tables (js/strings.js) and check
// scales, chords, run paths and that both languages have every text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/music.js';
import { STR } from '../js/strings.js';

const plain = x => JSON.parse(JSON.stringify(x)); // plain arrays and objects, for deepEqual

const OPEN = [64, 59, 55, 50, 45, 40]; // string index 0 = high e ... 5 = low E
const NM = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SN = ['e', 'B', 'G', 'D', 'A', 'E'];
const fmt = p => p.map(n => SN[n[0]] + n[1]).join(' ');
const st = o =>
  Object.assign(
    { t: 9, sc: 'maj', start: 0, rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', add: true, view: 'run' },
    o,
  );
const run = o => {
  const s = st(o);
  return F.runPath(s, F.model(s));
};

test('spelling: A major and keys that need flats or sharps', () => {
  assert.deepEqual(plain(F.spell(9, 'maj')), ['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
  assert.deepEqual(plain(F.spell(8, 'maj')), ['Ab', 'Bb', 'C', 'Db', 'Eb', 'F', 'G']);
  assert.deepEqual(plain(F.spell(8, 'min')), ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F#']);
});

test('tonic names: one name per button, the first note of the note line, for every scale and tonic', () => {
  for (const sc of Object.keys(F.SC))
    for (let t = 0; t < 12; t++) {
      const m = F.model(st({ t, sc })),
        name = F.tonicName(t, sc);
      assert.equal(name, m.names[m.s.idx[0]], `${sc} ${t}: button = first note of the note line`);
      assert.ok(F.TON[t].includes(name), `${sc} ${t}: ${name} is a spelling of the tonic`);
      for (const i of m.s.idx) {
        const n = m.names[i],
          double = /##|bb/.test(n);
        // Only the raised 7th of harmonic minor may need one, where it keeps the natural minor tonic.
        const allowed = sc === 'hmin' && i === 6 && F.TON[t].length > 1;
        assert.ok(!double || allowed, `${sc} ${t}: ${n} has a double sharp or flat`);
      }
    }
});

test('tonic names: harmonic minor keeps the natural minor tonic (G♯ with F𝄪)', () => {
  for (let t = 0; t < 12; t++) assert.equal(F.tonicName(t, 'hmin'), F.tonicName(t, 'min'), `tonic ${t}`);
  assert.deepEqual(plain(F.spell(8, 'hmin')), ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F##']);
  F.setNoteNames('abc');
  assert.equal(F.pretty('F##'), 'F𝄪');
});

test('tonic names: ties go to the first spelling in TON (F♯ major, E♭ minor)', () => {
  const names = sc => [1, 3, 6, 8, 10].map(t => F.tonicName(t, sc)).join(' ');
  assert.equal(names('maj'), 'Db Eb F# Ab Bb');
  assert.equal(names('Mpent'), 'Db Eb F# Ab Bb');
  assert.equal(names('min'), 'C# Eb F# G# Bb');
  assert.equal(names('mpent'), 'C# Eb F# G# Bb');
  assert.equal(names('hmin'), 'C# Eb F# G# Bb');
});

test('chords in A major', () => {
  const names = F.model(st({})).chords.map(c => c.name);
  assert.deepEqual(plain(names), ['A', 'Bm', 'C♯m', 'D', 'E', 'F♯m', 'G♯°']);
});

test('chord parser and chart parser', () => {
  assert.deepEqual(plain(F.parseChord('D/F#').notes), ['D', 'F♯', 'A']);
  assert.equal(F.parseChord('Xyz'), null);
  const p = F.parseChart('A | E | F#m | C#m | D | A | D | E', 4);
  assert.equal(p.events.length, 8);
  assert.equal(p.total, 32);
  const q = F.parseChart('A E | F#m . . C#m | D', 4);
  assert.deepEqual(plain(q.events.map(e => [e.c.sym, e.start, e.beats])), [
    ['A', 0, 2],
    ['E', 2, 2],
    ['F♯m', 4, 3],
    ['C♯m', 7, 1],
    ['D', 8, 4],
  ]);
  assert.equal(F.parseChart('', 4).err, 'e_empty');
  assert.equal(F.parseChart('. A', 4).err, 'e_hold');
  assert.equal(F.parseChart('A | Hm', 4).err, 'e_bad');
});

test('octave diagonal up, G minor pentatonic, matches the Breakthrough Guitar example', () => {
  // start on G, string 6 fret 3 (first start option for G)
  assert.equal(fmt(run({ t: 7, sc: 'mpent' })), 'E3 E6 A3 A5 D3 D5 D8 G5 G7 B6 B8 B11 e8 e10 e13 e15');
});

test('octave diagonal up, A minor pentatonic, "next string" option (Maciej\'s fingering)', () => {
  assert.equal(fmt(run({ sc: 'mpent', b3: 'next' })), 'E5 E8 A5 A7 D5 D7 G5 G7 G9 B8 B10 e8 e10 e12 e15 e17');
});

test("octave diagonal down, A minor pentatonic, root + 1 note (Maciej's descending run)", () => {
  assert.equal(
    fmt(run({ sc: 'mpent', b3: 'next', rdir: 'down' })),
    'e17 e15 e12 B15 B13 G14 G12 D14 D12 D10 A12 A10 E12 E10 E8 E5',
  );
});

// Slides: where the note is marked ~ (dashed line on the neck).
const slides = p => p.map(n => SN[n[0]] + n[1] + (n[2] ? '~' : '')).join(' ');

test('slides: the layout slides into each root, and a shift along one string is a slide', () => {
  // the top string of the last octave holds 5 notes: F to G# (3 frets) needs a shift
  assert.equal(
    slides(run({ sc: 'hmin' })),
    'E5 E7 E8 A5 A7 A8 D6 D7~ D9 D10 G7 G9 G10 B9 B10~ B12 B13 e10 e12 e13 e16~ e17~',
  );
  assert.equal(slides(run({ t: 7, sc: 'mpent' })), 'E3 E6 A3 A5 D3 D5~ D8 G5 G7 B6 B8~ B11 e8 e10 e13~ e15~');
  assert.equal(
    slides(run({ sc: 'mpent', b3: 'next', rdir: 'down' })),
    'e17 e15 e12~ B15 B13 G14 G12 D14 D12 D10~ A12 A10 E12 E10 E8 E5~',
  );
  // three notes a string within 5 frets: no slide
  assert.equal(
    slides(run({ sc: 'maj' }))
      .split(' ')
      .slice(0, 6)
      .join(' '),
    'E5 E7 E9 A5 A7 A9',
  );
});

test('slides: every run, a slide stays on one string and no hand span is wider than 5 frets', () => {
  for (const sc of SCALES)
    for (let t = 0; t < 12; t++)
      for (const rdir of ['up', 'down'])
        for (const rstyle of ['oct', 'free'])
          for (const b3 of ['root', 'next']) {
            const s = st({ t, sc, rdir, rstyle, b3 }),
              p = F.runPath(s, F.model(s)),
              what = `${NM[t]} ${sc} ${rdir} ${rstyle} ${b3}: ${slides(p)}`;
            let lo = Infinity,
              hi = -Infinity;
            p.forEach((n, i) => {
              if (n[2]) assert.ok(i > 0 && p[i - 1][0] === n[0], `slide across strings, ${what}`);
              if (n[1] === 0) return;
              if (n[2] || (i > 0 && p[i - 1][0] !== n[0] && Math.max(hi, n[1]) - Math.min(lo, n[1]) > F.HAND))
                lo = hi = n[1];
              lo = Math.min(lo, n[1]);
              hi = Math.max(hi, n[1]);
              assert.ok(hi - lo <= F.HAND, `hand span over 5 frets without a slide at ${SN[n[0]]}${n[1]}, ${what}`);
            });
          }
});

// Every scale the app defines (SC in index.html), so a new scale is checked without editing this file.
const SCALES = Object.keys(F.SC);

test('every run goes from tonic to tonic: all scales, keys, directions, styles, starts and options', () => {
  assert.ok(SCALES.length >= 5, 'scale table SC not exported by index.html');
  for (const sc of SCALES)
    for (let t = 0; t < 12; t++)
      for (const rdir of ['up', 'down']) {
        const starts = F.startOpts(st({ t, sc, rdir })).length;
        assert.ok(starts > 0, `${NM[t]} ${sc} ${rdir}: no start position`);
        for (const rstyle of ['oct', 'free'])
          for (let start = 0; start < starts; start++)
            for (const b3 of ['root', 'next'])
              for (const nps of ['auto', '3', '4']) {
                const what = `${NM[t]} ${sc} ${rdir} ${rstyle}, start ${start}, b3 ${b3}, nps ${nps}`;
                const s = st({ t, sc, rdir, rstyle, start, b3, nps }),
                  mo = F.model(s),
                  p = F.runPath(s, mo);
                assert.ok(p.length > 1, `${what}: run is empty or a single note`);
                const pcs = p.map(n => (OPEN[n[0]] + n[1]) % 12);
                assert.equal(pcs[0], t, `${what}: starts on tonic`);
                assert.equal(pcs[pcs.length - 1], t, `${what}: ends on tonic`);
                for (const pc of pcs) assert.ok(pc in mo.deg, `${what}: note ${NM[pc]} not in scale`);
                for (let i = 1; i < p.length; i++) {
                  const a = OPEN[p[i - 1][0]] + p[i - 1][1],
                    b = OPEN[p[i][0]] + p[i][1];
                  assert.ok(rdir === 'up' ? b > a : b < a, `${what}: pitch moves the wrong way at note ${i + 1}`);
                }
              }
      }
});

test('English and French text tables have the same keys, and every scale has its names', () => {
  const en = Object.keys(STR.en),
    fr = Object.keys(STR.fr);
  assert.deepEqual(
    en.filter(k => !(k in STR.fr)),
    [],
    'keys missing in French',
  );
  assert.deepEqual(
    fr.filter(k => !(k in STR.en)),
    [],
    'keys missing in English',
  );
  for (const sc of SCALES)
    for (const pre of ['sc_', 'scl_', 'scs_'])
      for (const lang of ['en', 'fr']) assert.ok(STR[lang][pre + sc], `${lang}: no ${pre + sc} for scale ${sc}`);
});

// Logic tests: run with `npm test` (Node 18+, no browser needed).
// They load the pure music model from index.html (the part of the script before the
// `if(typeof document!=='undefined')` guard) and check scales, chords and run paths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/<script>\n(\{[\s\S]*?\n\})\n<\/script>/);
assert.ok(m, 'main <script> block not found in index.html');
const ctx = { console };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const F = ctx.__fn;
const plain = x => JSON.parse(JSON.stringify(x));   // arrays from the vm context compare by value

const OPEN = [64, 59, 55, 50, 45, 40];                 // string index 0 = high e ... 5 = low E
const NM = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const SN = ['e','B','G','D','A','E'];
const fmt = p => p.map(n => SN[n[0]] + n[1]).join(' ');
const st = o => Object.assign({ t: 9, sc: 'maj', start: 0, rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', add: true, view: 'run' }, o);
const run = o => { const s = st(o); return F.runPath(s, F.model(s)); };

test('spelling: A major and keys that need flats or sharps', () => {
  assert.deepEqual(plain(F.spell(9, 'maj')), ['A','B','C#','D','E','F#','G#']);
  assert.deepEqual(plain(F.spell(8, 'maj')), ['Ab','Bb','C','Db','Eb','F','G']);
  assert.deepEqual(plain(F.spell(8, 'min')), ['G#','A#','B','C#','D#','E','F#']);
});

test('chords in A major', () => {
  const names = F.model(st({})).chords.map(c => c.name);
  assert.deepEqual(plain(names), ['A','Bm','C♯m','D','E','F♯m','G♯°']);
});

test('chord parser and chart parser', () => {
  assert.deepEqual(plain(F.parseChord('D/F#').notes), ['D','F♯','A']);
  assert.equal(F.parseChord('Xyz'), null);
  const p = F.parseChart('A | E | F#m | C#m | D | A | D | E', 4);
  assert.equal(p.events.length, 8); assert.equal(p.total, 32);
  const q = F.parseChart('A E | F#m . . C#m | D', 4);
  assert.deepEqual(plain(q.events.map(e => [e.c.sym, e.start, e.beats])), [['A',0,2],['E',2,2],['F♯m',4,3],['C♯m',7,1],['D',8,4]]);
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

test('octave diagonal down, A minor pentatonic, root + 1 note (Maciej\'s descending run)', () => {
  assert.equal(fmt(run({ sc: 'mpent', b3: 'next', rdir: 'down' })), 'e17 e15 e12 B15 B13 G14 G12 D14 D12 D10 A12 A10 E12 E10 E8 E5');
});

test('runs start and end on the tonic and every note is in the scale', () => {
  for (const sc of ['maj','min','hmin','Mpent','mpent'])
    for (const t of [0, 4, 7, 9])
      for (const rdir of ['up','down'])
        for (const rstyle of ['oct','free']) {
          const s = st({ t, sc, rdir, rstyle }), mo = F.model(s), p = F.runPath(s, mo);
          if (!p.length) continue;
          const pcs = p.map(n => (OPEN[n[0]] + n[1]) % 12);
          assert.equal(pcs[0], t, `${NM[t]} ${sc} ${rdir} ${rstyle}: starts on tonic`);
          assert.equal(pcs[pcs.length - 1], t, `${NM[t]} ${sc} ${rdir} ${rstyle}: ends on tonic`);
          for (const pc of pcs) assert.ok(pc in mo.deg, `${NM[t]} ${sc}: note ${NM[pc]} not in scale`);
          for (let i = 1; i < p.length; i++) {
            const a = OPEN[p[i-1][0]] + p[i-1][1], b = OPEN[p[i][0]] + p[i][1];
            assert.ok(rdir === 'up' ? b > a : b < a, `${NM[t]} ${sc} ${rdir} ${rstyle}: pitch moves the wrong way at ${i}`);
          }
        }
});

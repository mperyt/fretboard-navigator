// Charts shared by the tests of the progression's timeline (logic and browser tests), and by the stages that build
// on it (the phone layout, Focus). Not a test file itself.

// The acceptance chart: A natural minor, 4/4, 90 bpm, loop on, no count-in. 16 events, 16 bars, exactly 64 beats.
// Am7 in bars 3-4 is one eight-beat event; bar 14 is Esus4 then E7, two beats each; bars 15-16 are a six-beat Am7
// and a two-beat diminished seventh on bar 16, beat 3.
export const ACCEPT_CHART =
  'Bm7b5 | E7 | Am7 | . . . . | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am7 | A7 | Dm7 | Esus4 E7 | Am7 | . . A#dim7 .';
// Its key and settings in the app's state (st): A natural minor, 4/4, 90 bpm, loop on, no count-in, note names,
// the box on at the A shape, frets 12 to 15 (cg 5 among the windows of A minor). Merge it with chips: chartChips(…).
export const ACCEPT_STATE = {
  view: 'prog',
  t: 9,
  sc: 'min',
  bpb: 4,
  pbpm: 90,
  ploop: true,
  pcount: false,
  lab: 'n',
  ref: 'scale',
  pbox: true,
  cg: 5,
  cgd: 0,
  psel: null,
};
// Christmas Canon in A major, one chord per 4/4 bar: bars 2 and 8 are two separate E occurrences.
export const CANON_CHART = 'A | E | F#m | C#m | D | A | D | E';

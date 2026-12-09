// Helpers shared by the browser tests (not a test file itself).

// Records the notes played (MIDI) and the audio time each is scheduled at: the run sound uses a sawtooth oscillator.
export const AUDIO_SPY = `window.__notes=[];window.__times=[];const AC=window.AudioContext;
class Spy extends AC{createOscillator(){const o=super.createOscillator();const s=o.start.bind(o);
o.start=t=>{if(o.type==='sawtooth'){__notes.push(Math.round(12*Math.log2(o.frequency.value/440)+69));__times.push(t);}return s(t);};return o;}}
window.AudioContext=Spy;`;

// A browser that never lets audio start: resume() succeeds but the context stays suspended.
export const AUDIO_BLOCKED = `{const P=window.AudioContext.prototype,close=P.close;
Object.defineProperty(P,'state',{get(){return this.__closed?'closed':'suspended';}});
P.resume=function(){return Promise.resolve();};P.close=function(){this.__closed=true;return close.call(this);};}`;

// The default run: A major, octave diagonal, up, first start.
export const DEFAULT_RUN = () => {
  const s = { t: 9, sc: 'maj', view: 'run', rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', start: 0, add: true };
  const OPEN = [64, 59, 55, 50, 45, 40];
  return window.__fn.runPath(s, window.__fn.model(s)).map(n => OPEN[n[0]] + n[1]);
};
export const playRing = 'circle[r="18"]';   // the white ring on the note now playing

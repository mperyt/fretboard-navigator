// Helpers shared by the browser tests (not a test file itself).

// Records the notes played (MIDI) and the audio time each is scheduled at: the run sound uses a sawtooth
// oscillator. Also records every oscillator started (__osc: type, time, node), the audio context (__ac),
// and which nodes were connected (__to) and disconnected (__cut), so a test can tell which sounds were silenced.
export const AUDIO_SPY = `window.__notes=[];window.__times=[];window.__osc=[];const AC=window.AudioContext;
{const N=AudioNode.prototype,con=N.connect,dis=N.disconnect;
N.connect=function(n,...a){this.__to=n;return con.call(this,n,...a);};N.disconnect=function(...a){this.__cut=true;return dis.apply(this,a);};}
class Spy extends AC{constructor(...a){super(...a);window.__ac=this;}
createOscillator(){const o=super.createOscillator();const s=o.start.bind(o);
o.start=t=>{__osc.push({type:o.type,t,o});if(o.type==='sawtooth'){__notes.push(Math.round(12*Math.log2(o.frequency.value/440)+69));__times.push(t);}return s(t);};return o;}}
window.AudioContext=Spy;`;

// In the page: waits until a sound of this oscillator type is scheduled in the future, presses
// the button, and reports the sounds that were still in the future at that moment and how many
// of them were silenced.
export const STOP_WHILE_SCHEDULED = async ([type, button]) => {
  await new Promise(res => {
    const f = () => (__osc.some(x => x.type === type && x.t > __ac.currentTime + 0.01) ? res() : setTimeout(f, 2));
    f();
  });
  document.getElementById(button).click();
  const now = __ac.currentTime,
    silenced = n => {
      for (let x = n; x; x = x.__to) if (x.__cut) return true;
      return false;
    };
  const late = __osc.filter(x => x.t > now + 0.001);
  return { late: late.length, silenced: late.filter(x => silenced(x.o)).length };
};

// A browser that never lets audio start: resume() succeeds but the context stays suspended.
export const AUDIO_BLOCKED = `{const P=window.AudioContext.prototype,close=P.close;
Object.defineProperty(P,'state',{get(){return this.__closed?'closed':'suspended';}});
P.resume=function(){return Promise.resolve();};P.close=function(){this.__closed=true;return close.call(this);};}`;

// A browser whose resume() never settles and whose context stays suspended (seen in Safari).
export const AUDIO_HANGS = `{const P=window.AudioContext.prototype,close=P.close;
Object.defineProperty(P,'state',{get(){return this.__closed?'closed':'suspended';}});
P.resume=function(){return new Promise(()=>{});};P.close=function(){this.__closed=true;return close.call(this);};}`;

// The default run: A major, octave diagonal, up, first start.
export const DEFAULT_RUN = () => {
  const s = { t: 9, sc: 'maj', view: 'run', rstyle: 'oct', rdir: 'up', b3: 'root', nps: 'auto', start: 0 };
  const OPEN = [64, 59, 55, 50, 45, 40];
  return window.__fn.runPath(s, window.__fn.model(s)).map(n => OPEN[n[0]] + n[1]);
};
export const playRing = 'circle[r="18"]'; // the white ring on the note now playing

// Chooses a language in the corner menu: opens it and clicks the language.
export const pickLang = async (page, lang) => {
  await page.click('#langbtn');
  await page.click(`#langmenu [data-v=${lang}]`);
};

// Chooses the run start by its place among the starts (0 = first): the pin, then the ringed root on the neck.
export const chooseStart = async (page, i) => {
  await page.click('#pick');
  await page.click(`#neck g[data-pick="${i}"]`);
};

// Types a chord chart in Progression: opens the text box (Edit as text) when it is closed, then fills it.
export const fillChart = async (page, text) => {
  if (await page.isHidden('#chart')) await page.click('#pchartbtn');
  await page.fill('#chart', text);
};

// Saves the progression under a name: Preset menu, Save as…, the name, Save.
export const savePreset = async (page, name) => {
  await page.click('#preset button');
  await page.click('#preset [role=option][data-v="save"]');
  await page.fill('#pname', name);
  await page.click('#psave');
};

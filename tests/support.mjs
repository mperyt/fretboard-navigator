// Helpers shared by the browser tests (not a test file itself).

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// A small static server on the repository folder: {base, close()}.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.json': 'application/json',
  '.md': 'text/plain',
};
export async function serve() {
  const server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(r => server.listen(0, 'localhost', r));
  return { base: `http://localhost:${server.address().port}/`, close: () => server.close() };
}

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

// Opens Preferences (the gear) when it is closed, clicks a choice there and closes it again.
const inPrefs = async (page, sel) => {
  if (await page.isHidden('#prefs')) await page.click('#prefsbtn');
  await page.click(sel);
  await page.click('#prefsx');
};
// Chooses a language in Preferences.
export const pickLang = (page, lang) => inPrefs(page, `#lang button[data-v=${lang}]`);
// Chooses the note names in Preferences: 'abc' or 'solf'.
export const pickNN = (page, v) => inPrefs(page, `#nn button[data-v=${v}]`);
// Chooses in a header field (tonic, scale, labsel, refsel, viewpick): opens it and clicks the option.
// On a phone the four fields hide behind the Key and labels summaries: the summary is opened first.
export const choose = async (page, id, v) => {
  const sum = { tonic: 'keysum', scale: 'keysum', labsel: 'labsum', refsel: 'labsum' }[id];
  if (sum && !(await page.isVisible(`#${id} .pk-btn`)) && (await page.isVisible(`#${sum}`)))
    await page.click(`#${sum}`);
  await page.click(`#${id} .pk-btn`);
  await page.click(`#${id} [role=option][data-v="${v}"]`);
};
// Opens a view: its tab, or on a narrow window the View field. Progression opens in Practice with a playable chart;
// most tests use the chips and their editor, so goView goes on to Edit chart (practice: true stays in Practice).
export const goView = async (page, v, { practice = false } = {}) => {
  if (await page.isVisible('#view')) await page.click(`#view [role=tab][data-v=${v}]`);
  else await choose(page, 'viewpick', v);
  if (v === 'prog' && !practice) await editChart(page);
};
// Progression: the switch to Edit (nothing to do when the editor shows already).
export const editChart = async page => {
  if ((await page.getAttribute('#pmedit', 'aria-pressed')) !== 'true') await page.click('#pmedit');
};
export const pickScale = (page, v) => choose(page, 'scale', v);
export const pickTonic = (page, v) => choose(page, 'tonic', v);

// Chooses the run start by its place among the starts (0 = first): the pin, then the ringed root on the neck.
export const chooseStart = async (page, i) => {
  await page.click('#pick');
  await page.click(`#neck g[data-pick="${i}"]`);
};

// Opens or closes the chart as text (on a phone it is in More).
export const chartText = async page =>
  (await page.isVisible('#pchartbtn')) ? page.click('#pchartbtn') : more(page, 'text');
// Types a chord chart in Progression: opens the text box (Edit as text) when it is closed, then fills it.
export const fillChart = async (page, text) => {
  if (await page.isHidden('#chart')) await chartText(page);
  await page.fill('#chart', text);
};

// Does something from the More menu of Progression's editor (saveas, rename, revert, clear, del; on a phone also text,
// reharm and share).
export const more = async (page, what) => {
  await page.click('#pmore button');
  await page.click(`#pmore [data-v="${what}"]`);
};
// Picks a progression (or 'new') under the chart's name.
export const pickProg = async (page, v) => {
  const menu = (await page.isVisible('#preset')) ? '#preset' : '#pppick';
  await page.click(`${menu} button`);
  await page.click(`${menu} [role=option][data-v="${v}"]`);
};
// Saves the progression as a new one: Save as… (the Save button itself when the chart is not the user's own), the name.
export const savePreset = async (page, name) => {
  if (/Save as|sous/.test(await page.getAttribute('#psave', 'aria-label'))) await page.click('#psave');
  else await more(page, 'saveas');
  await page.fill('#pname', name);
  await page.click('#pdok');
};

// The part of the neck in view, in frets: [left, right] at the window's edges (fret f's space is f - 1 to f; the
// nut at 0). Mid: the middle.
export const visFrets = page =>
  page.evaluate(() => {
    const w = document.querySelector('.neckwrap'),
      r = document.getElementById('neck').getBoundingClientRect(),
      wr = w.getBoundingClientRect(),
      k = r.width / 1240,
      off = r.left - wr.left + w.scrollLeft,
      f = px => Math.round((((px - off) / k - 70) / 52) * 100) / 100;
    return [f(w.scrollLeft), f(w.scrollLeft + w.clientWidth)];
  });
export const midFret = async page => {
  const [a, b] = await visFrets(page);
  return (a + b) / 2;
};

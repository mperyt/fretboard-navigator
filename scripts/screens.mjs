// Takes screenshots of the built site for a pull request, so the layout can be seen from the PR itself.
//
//   node scripts/screens.mjs [views] [options]     capture (builds dist/ first)
//   node scripts/screens.mjs --markdown            print the Markdown for the PR description
//
// Views: map, one, run, prog (default: all four). Each view is captured at 1440 px (desktop) and
// 400 px (phone) wide, the whole page, into pr-screens/<view>-<width>.png.
//
// Options:
//   --state '{"rbox":true,"sc":"min"}'   settings merged into the saved state (keys of DEF in js/app.js)
//   --lang fr                            French UI (default en)
//   --theme dark                         dark colour scheme (default light)
//   --widths 1440,400                    page widths in px
//   --click '#pvoice button'             click this element after loading (repeat for several)
//   --name caged                         file name prefix: pr-screens/caged-map-1440.png
//   --out pr-screens                     output folder
//
// It builds dist/, serves it on 127.0.0.1 (no service worker there) with a small Node server, and opens
// it in headless Chromium (Playwright, already a development dependency). See "Screenshots in pull
// requests" in CLAUDE.md for how to put the pictures in a PR.
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { execSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { buildSite, ROOT } from './build.mjs';

const VIEWS = ['map', 'one', 'run', 'prog'];
const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    state: { type: 'string', default: '{}' },
    lang: { type: 'string', default: 'en' },
    theme: { type: 'string', default: 'light' },
    widths: { type: 'string', default: '1440,400' },
    click: { type: 'string', multiple: true, default: [] },
    name: { type: 'string', default: '' },
    out: { type: 'string', default: 'pr-screens' },
    markdown: { type: 'boolean', default: false },
  },
});
const out = join(ROOT, o.out);

if (o.markdown) {
  // The committed pictures, linked at the current commit so the links keep working after the folder is removed.
  const git = c => execSync(`git ${c}`, { cwd: ROOT, encoding: 'utf8' }).trim();
  const sha = git('rev-parse HEAD');
  const repo = git('remote get-url origin')
    .replace(/^.*github\.com[:/]/, '')
    .replace(/\.git$/, '');
  const files = git(`ls-tree --name-only HEAD ${o.out}/`)
    .split('\n')
    .filter(f => f.endsWith('.png'));
  if (!files.length) throw new Error(`no pictures committed in ${o.out}/ at HEAD: commit and push them first`);
  const url = f => `https://raw.githubusercontent.com/${repo}/${sha}/${f}`;
  // one row per picture group: desktop picture, then the phone one beside it
  const groups = new Map();
  for (const f of files) {
    const m = f.match(/([^/]*?)-(\d+)\.png$/);
    const key = m ? m[1] : f;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([m ? +m[2] : 0, f]);
  }
  const lines = ['### Screenshots', '', '| | Desktop | Phone |', '|---|---|---|'];
  for (const [key, list] of groups) {
    list.sort((a, b) => b[0] - a[0]);
    const cells = list.map(([w, f]) => `<img src="${url(f)}" width="${w >= 700 ? 480 : 200}" alt="${key} ${w} px">`);
    lines.push(`| ${key} | ${cells.join(' | ')} |`);
  }
  console.log(lines.join('\n'));
  process.exit(0);
}

const views = positionals.length ? positionals : VIEWS;
for (const v of views) if (!VIEWS.includes(v)) throw new Error(`unknown view ${v}: use ${VIEWS.join(', ')}`);
const widths = o.widths.split(',').map(Number);
const extra = JSON.parse(o.state);

const dist = buildSite();
const TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let f = join(dist, p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(dist) || !existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const { chromium } = await import('playwright');
const browser = await chromium.launch();
mkdirSync(out, { recursive: true });
const made = [];
try {
  for (const view of views)
    for (const width of widths) {
      const page = await browser.newPage({
        viewport: { width, height: width >= 700 ? 900 : 860 },
        deviceScaleFactor: width >= 700 ? 1 : 2,
        colorScheme: o.theme === 'dark' ? 'dark' : 'light',
      });
      const state = { lang: o.lang, ...extra, view };
      await page.addInitScript(s => localStorage.setItem('fretnav.v1', s), JSON.stringify(state));
      await page.goto(base, { waitUntil: 'networkidle', timeout: 20000 }).catch(() => page.waitForLoadState('load'));
      await page.evaluate(() => document.fonts.ready);
      for (const sel of o.click) await page.click(sel);
      const file = join(out, `${o.name ? o.name + '-' : ''}${view}-${width}.png`);
      await page.screenshot({ path: file, fullPage: true });
      made.push(file.slice(ROOT.length + 1));
      await page.close();
    }
} finally {
  await browser.close();
  server.close();
}
console.log(`Wrote ${made.length} pictures:\n${made.join('\n')}`);
console.log(`Total in ${o.out}/: ${readdirSync(out).length} files.`);

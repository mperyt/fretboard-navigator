// Makes og-image.png, the 1200×630 picture shown when a link to the site is shared
// (WhatsApp, Messenger, social networks). Run it again after a visible change to the neck:
//
//   node scripts/og-image.mjs
//
// It opens the single-file build in headless Chromium (Playwright, already a development
// dependency) in Neck map view, A natural minor, takes a picture of the neck from the nut to
// fret 12 and puts it on a card with the name and the tagline.
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { buildSingle, ROOT } from './build.mjs';
import { STR } from '../js/strings.js';

const W = 1200,
  H = 630;
const dir = mkdtempSync(join(tmpdir(), 'neckster-og-'));
const app = join(dir, 'app.html');
writeFileSync(app, buildSingle());
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
  });
  await page.addInitScript(() =>
    localStorage.setItem('fretnav.v1', JSON.stringify({ view: 'map', t: 9, sc: 'min', lang: 'en', nn: 'abc' })),
  );
  await page.goto(pathToFileURL(app).href);
  await page.evaluate(() => document.fonts.ready);
  // the neck from the nut to fret 12 (the 12th fret is a bit past half the 22-fret neck)
  const neck = await page.locator('#neck').boundingBox();
  const shot = await page.screenshot({
    clip: { x: neck.x, y: neck.y, width: neck.width * 0.557, height: neck.height },
  });
  const t = STR.en;
  await page.setViewportSize({ width: W, height: H });
  await page.setContent(`<!DOCTYPE html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@700&family=Barlow:wght@500&display=swap" rel="stylesheet">
<style>
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
body{background:#121110;color:#f3eee8;font-family:Barlow,system-ui,sans-serif;display:flex;flex-direction:column;justify-content:center;gap:34px;padding:0 56px;box-sizing:border-box}
h1{font-family:'Barlow Semi Condensed',Barlow,sans-serif;font-weight:700;font-size:112px;line-height:.9;letter-spacing:-.02em;margin:0}
p{font-size:40px;margin:10px 0 0;color:#b9b0a6}
img{width:100%;display:block;border-radius:10px}
</style></head><body>
<div><h1>${t.title}</h1><p>${t.tagline}: scales, diagonal runs, CAGED shapes</p></div>
<img src="data:image/png;base64,${shot.toString('base64')}">
</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.images[0].complete);
  const card = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H }, scale: 'css' });
  writeFileSync(join(ROOT, 'og-image.png'), card);
  console.log(`Wrote og-image.png (${W}×${H}, ${Math.round(card.length / 1024)} KB).`);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}

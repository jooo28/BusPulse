// Renders the PNG brand assets in frontend/public from the SVG icon and the web font.
// Run after changing the mark: node scripts/brand-assets.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = new URL('../', import.meta.url);
const read = (path, encoding) => readFileSync(new URL(path, root), encoding);
const icon = read('frontend/public/favicon.svg', 'utf8');
const font = read('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2', 'base64');
const mark = icon.match(/<g[^>]*>(.*)<\/g>/)[1];
// The first route, to scale: stop distances from migration 003.
const stops = [0, 18.3, 32.7, 37.6, 41, 42.2].map((km) => 80 + (km / 42.2) * 1040);

const social = `<style>
  @font-face { font-family: Archivo; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; font-stretch: 62% 125%; }
  body { margin: 0; width: 1200px; height: 630px; box-sizing: border-box; position: relative; background: #131b38; color: #fff; font-family: Archivo; }
  .display { position: absolute; left: 74px; font-weight: 800; font-stretch: 125%; letter-spacing: -0.04em; line-height: 0.95; }
</style>
<svg viewBox="3 4 26 23" width="84" height="84" fill="#d2f34c" style="position:absolute;left:78px;top:56px">${mark}</svg>
<div class="display" style="top:82px;left:184px;font-size:48px">BUSPULSE</div>
<div class="display" style="top:244px;font-size:97px;white-space:nowrap">EVERY BUS.<br>EVERY MOMENT.</div>
<svg width="1200" height="60" style="position:absolute;left:0;top:500px">
  <path d="M80 30H1120" stroke="#7287f5" stroke-width="7"/>
  ${stops.map((x, i) => (i === stops.length - 1 ? `<rect x="${x - 11}" y="19" width="22" height="22" fill="#fff"/>` : `<circle cx="${x}" cy="30" r="${i ? 8 : 12}" fill="${i ? '#131b38' : '#7287f5'}" stroke="#7287f5" stroke-width="5"/>`)).join('')}
</svg>
<div style="position:absolute;left:78px;right:78px;top:556px;display:flex;justify-content:space-between;font-size:26px;font-weight:600"><span>Dhaka</span><span>Narsingdi</span></div>`;

const browser = await chromium.launch();
const render = async (html, width, height, file, omitBackground = false) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: fileURLToPath(new URL(`frontend/public/${file}`, root)), omitBackground });
  await page.close();
};
await render(social, 1200, 630, 'social.png');
for (const size of [192, 512]) {
  // Square corners: phones cut their own shape.
  const square = icon.replace(' rx="8"', '').replace('<svg ', `<svg width="${size}" height="${size}" `);
  await render(`<style>body{margin:0}svg{display:block}</style>${square}`, size, size, `icon-${size}.png`);
}
await browser.close();

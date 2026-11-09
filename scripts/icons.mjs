// Renders the SVG mark to PNG with the locally installed Chrome. Output is committed to assets/icons.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'assets/icons');
mkdirSync(out, { recursive: true });

export const markSvg = (size, { trail = true } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#1d5c47"/>
  ${trail ? '<path d="M26 98 H102" stroke="#9fe0c4" stroke-width="8" stroke-linecap="round" stroke-dasharray="0.1 17" fill="none"/>' : ''}
  <path d="M32 64 L55 87 L97 35" stroke="#ffffff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const size of [16, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${markSvg(size, { trail: size > 16 })}`);
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  writeFileSync(join(out, `icon-${size}.png`), png);
  console.log(`icon-${size}.png`);
}
writeFileSync(join(out, '..', 'mark.svg'), markSvg(128).trim() + '\n');
await browser.close();

/* global chrome */
// Store screenshots (1280x800) and the small promo tile (440x280).
// Renders the real popup from dist/ with sample data, then places it in a wide frame.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { markSvg } from './mark.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = realpathSync(join(root, 'dist'));
const out = join(root, 'store/screenshots');
mkdirSync(out, { recursive: true });
const brand = JSON.parse(readFileSync(join(root, 'brand.json'), 'utf8'));

const ymd = (daysAgo) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sample = [
  ['Fernwood Health', 'Software Engineer Intern', 'careers.fernwood-health.example', 'Interviewing', 9, 7, 'Phone screen went well. Technical round on Thursday: arrays, hash maps, one system design question.'],
  ['Lumen Robotics', 'Backend Engineer, New Grad', 'jobs.lumenrobotics.example', 'Applied', 6, 5, 'Referral from Daniel in the CS club.'],
  ['Quillstack', 'Platform Engineer', 'boards.quillstack.example', 'Saved', 1, 0, ''],
  ['Brightwater Analytics', 'Data Analyst', 'brightwater.example', 'Applied', 8, 8, 'Applied through the company site. Cover letter attached.'],
  ['Harbor & Pine', 'Frontend Developer', 'harborpine.example', 'Rejected', 20, 18, 'Rejected after the online assessment.'],
  ['Tallgrass Systems', 'QA Engineer', 'jobs.tallgrass.example', 'Offer', 30, 28, 'Offer received. Reply by Friday.'],
  ['Kestrel Security', 'Security Analyst Intern', 'kestrelsec.example', 'Saved', 2, 0, ''],
  ['Orbital Foods', 'Junior Software Developer', 'careers.orbitalfoods.example', 'Applied', 11, 10, ''],
].map(([company, title, host, status, saved, applied, notes], i) => ({
  id: `sample-${i}`,
  url: `https://${host}/jobs/${1000 + i}`,
  title,
  company,
  hostname: host,
  pageTitle: `${title} at ${company}`,
  status,
  notes,
  savedDate: ymd(saved),
  appliedDate: status === 'Saved' ? '' : ymd(applied),
  updatedAt: Date.now() - i * 1000,
}));

const browser = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'applytrail-shots-')), {
  channel: 'chrome',
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--enable-unsafe-extension-debugging'],
});
const cdp = await browser.browser().newBrowserCDPSession();
const { id } = await cdp.send('Extensions.loadUnpacked', { path: dist });

// A persistent context ignores per-page options, so set size and theme on each page.
async function newPage(width, height, scheme) {
  const page = await browser.newPage();
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme: scheme });
  return page;
}

async function popupShot(scheme, steps) {
  // Zoom 2x gives a sharp image without changing the device scale factor.
  const page = await newPage(840, 1160, scheme);
  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.evaluate((jobs) => chrome.storage.local.set({ jobs }), sample);
  await page.reload();
  await page.addStyleTag({ content: 'html { zoom: 2; }' });
  await steps(page);
  await page.waitForTimeout(150);
  const png = await page.screenshot();
  await page.close();
  return png.toString('base64');
}

async function frame(name, scheme, headline, sub, popupBase64) {
  const dark = scheme === 'dark';
  const page = await newPage(1280, 800, scheme);
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { width: 1280px; height: 800px; display: flex; align-items: center; justify-content: center; gap: 96px;
      background: ${dark ? '#0f1214' : '#e8efe9'}; color: ${dark ? '#ece9e2' : '#14261f'};
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
    .copy { width: 440px; }
    .mark { margin-bottom: 28px; }
    h1 { font-size: 46px; line-height: 1.1; letter-spacing: -0.02em; margin-bottom: 18px; }
    p { font-size: 22px; line-height: 1.45; color: ${dark ? '#a7a399' : '#3c5a4e'}; }
    img.popup { width: 483px; height: 667px; border-radius: 14px;
      box-shadow: 0 24px 60px rgba(0,0,0,${dark ? '0.6' : '0.22'}), 0 0 0 1px ${dark ? '#34383d' : 'rgba(0,0,0,0.12)'}; }
  </style>
  <div class="copy"><div class="mark">${markSvg(56)}</div><h1>${headline}</h1><p>${sub}</p></div>
  <img class="popup" alt="" src="data:image/png;base64,${popupBase64}">`);
  await page.screenshot({ path: join(out, name) });
  await page.close();
  console.log(name);
}

const noop = async () => {};
await frame('01-saved-jobs.png', 'light', 'Save a job posting in one click', 'The company and job title are filled in for you. Your list stays on your computer.', await popupShot('light', noop));
await frame('02-filter-by-status.png', 'light', 'See where each application stands', 'Filter by status, or search by company, title, or your own notes.', await popupShot('light', async (p) => {
  await p.getByRole('button', { name: /^Applied/ }).click();
}));
await frame('03-notes.png', 'light', 'Keep notes with each job', 'Interview dates, referrals, what to ask next time. Edit or delete any entry.', await popupShot('light', async (p) => {
  await p.getByText('Edit and notes').first().click();
}));
await frame('04-dark-mode.png', 'dark', 'Light and dark', 'The popup follows your system theme.', await popupShot('dark', noop));
await frame('05-export.png', 'light', 'Export when you need it', 'Download your list as a CSV for a spreadsheet, or back it up as JSON.', await popupShot('light', async (p) => {
  await p.getByLabel('Search saved jobs').fill('engineer');
}));

// Small promo tile, 440x280.
const tile = await newPage(440, 280, 'light');
await tile.setContent(`<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 440px; height: 280px; display: flex; align-items: center; gap: 24px; padding: 0 36px;
    background: #1d5c47; color: #fff; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
  .mark { flex: none; filter: drop-shadow(0 6px 14px rgba(0,0,0,0.25)); }
  h1 { font-size: 40px; letter-spacing: -0.02em; line-height: 1.05; margin-bottom: 10px; }
  p { font-size: 17px; line-height: 1.35; color: #cfeee0; }
</style>
<div class="mark">${markSvg(96)}</div>
<div><h1>${brand.name}</h1><p>Save job postings.<br>Track every application.</p></div>`);
await tile.screenshot({ path: join(out, 'promo-small-440x280.png') });
console.log('promo-small-440x280.png');
await browser.close();

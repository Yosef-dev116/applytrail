import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/*
 * Chrome 137+ ignores --load-extension in branded builds, so the test loads the
 * extension through the DevTools protocol (Extensions.loadUnpacked) instead.
 *
 * Two copies are loaded:
 *  - the real dist/, to check the shipped build loads and shows its popup;
 *  - a test copy with one extra host permission for the local fixture server.
 *    A test cannot click the toolbar button, so it cannot get the "activeTab" grant.
 *    The test copy stands in for that grant. Nothing else differs.
 */

const dist = realpathSync(resolve('dist'));
const fixtureHtml = readFileSync(resolve('e2e/fixtures/job.html'), 'utf8');

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let server: Server;
let origin: string;
let context: BrowserContext;
let tmpRoot: string;
let realId: string;
let testId: string;

test.beforeAll(async () => {
  server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(fixtureHtml);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no server address');
  origin = `http://127.0.0.1:${address.port}`;

  tmpRoot = realpathSync(mkdtempSync(join(tmpdir(), 'applytrail-e2e-')));
  const testCopy = join(tmpRoot, 'ext');
  cpSync(dist, testCopy, { recursive: true });
  const manifestPath = join(testCopy, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  manifest.web_accessible_resources = [{ resources: ['popup.html'], matches: ['http://127.0.0.1/*'] }];
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  context = await chromium.launchPersistentContext(join(tmpRoot, 'profile'), {
    channel: 'chrome',
    headless: !process.env.HEADED,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging'],
    acceptDownloads: true,
  });
  const browser = context.browser();
  if (!browser) throw new Error('no browser handle');
  const cdp = await browser.newBrowserCDPSession();
  realId = (await cdp.send('Extensions.loadUnpacked' as never, { path: dist } as never) as { id: string }).id;
  testId = (await cdp.send('Extensions.loadUnpacked' as never, { path: testCopy } as never) as { id: string }).id;
});

test.afterAll(async () => {
  await context?.close();
  server?.close();
  if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
});

/** Open the fixture page and embed the popup in it, so the popup sees the fixture as its active tab. */
async function openFixtureWithPopup(path: string): Promise<{ page: Page; popup: ReturnType<Page['frameLocator']> }> {
  const page = await context.newPage();
  await page.goto(`${origin}${path}`);
  await page.evaluate((id) => {
    const frame = document.createElement('iframe');
    frame.src = `chrome-extension://${id}/popup.html`;
    frame.style.cssText = 'position:fixed;top:0;right:0;width:420px;height:580px;border:1px solid #888;background:white;z-index:99999';
    document.body.append(frame);
  }, testId);
  return { page, popup: page.frameLocator('iframe') };
}

test('save a job from a page, track it, export it', async () => {
  // 1. The shipped dist/ loads and its popup renders with the empty state.
  const real = await context.newPage();
  await real.goto(`chrome-extension://${realId}/popup.html`);
  await expect(real.getByRole('heading', { name: 'ApplyTrail', level: 1 })).toBeVisible();
  await expect(real.getByText('Nothing saved yet')).toBeVisible();
  // Outside a web page there is nothing to save, and the popup says so.
  await real.getByRole('button', { name: 'Save this page' }).click();
  await expect(real.getByRole('status')).toContainText('cannot be saved');
  await real.close();

  // 2. Save from the fixture page. Company and title come from its JSON-LD.
  const first = await openFixtureWithPopup('/jobs/backend');
  await first.popup.getByRole('button', { name: 'Save this page' }).click();
  await expect(first.popup.getByRole('status')).toHaveText('Saved: Northwind Labs, Backend Engineer, Platform');
  const cards = first.popup.getByRole('listitem');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Northwind Labs');
  await expect(first.popup.getByRole('button', { name: /^Saved\s*1$/ })).toHaveAttribute('aria-pressed', 'false');

  // 3. Change the status. Applied sets the applied date. Counts update.
  await first.popup.getByLabel('Status for Northwind Labs, Backend Engineer, Platform').selectOption('Applied');
  await expect(first.popup.getByRole('button', { name: /^Applied\s*1$/ })).toBeVisible();
  await expect(first.popup.getByRole('button', { name: /^Saved\s*0$/ })).toBeVisible();
  await expect(cards.first()).toContainText(`Applied`);

  // 4. Add a note that would be a spreadsheet formula and needs CSV quoting.
  await first.popup.getByText('Edit and notes').click();
  await first.popup.getByLabel('Notes').fill('=1+1, call "Sam" Tuesday');
  await first.popup.getByRole('button', { name: 'Save changes' }).click();
  await expect(first.popup.getByRole('status')).toContainText('Saved changes');
  await first.page.close();

  // 5. Duplicate guard: the same posting with tracking junk updates, it does not add.
  const second = await openFixtureWithPopup('/jobs/backend/?utm_source=linkedin&utm_medium=x#apply');
  await expect(second.popup.getByRole('listitem')).toHaveCount(1);
  await second.popup.getByRole('button', { name: 'Save this page' }).click();
  await expect(second.popup.getByRole('status')).toContainText('Already saved');
  await expect(second.popup.getByRole('listitem')).toHaveCount(1);
  await expect(second.popup.getByRole('button', { name: /^Applied\s*1$/ })).toBeVisible();

  // 6. Search and filter.
  await second.popup.getByLabel('Search saved jobs').fill('zzz');
  await expect(second.popup.getByText('No matches')).toBeVisible();
  await second.popup.getByLabel('Search saved jobs').fill('northwind');
  await expect(second.popup.getByRole('listitem')).toHaveCount(1);

  // 7. Export CSV and check the content.
  const downloadPromise = second.page.waitForEvent('download');
  await second.popup.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^applytrail-jobs-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = readFileSync((await download.path()) as string, 'utf8');
  const today = localToday();
  expect(csv).toBe(
    '﻿Company,Job title,Status,Saved,Applied,URL,Notes\r\n' +
      `Northwind Labs,"Backend Engineer, Platform",Applied,${today},${today},${origin}/jobs/backend,"'=1+1, call ""Sam"" Tuesday"\r\n`,
  );

  // 8. Delete needs a second click, then the list is empty again.
  await second.popup.getByLabel('Search saved jobs').fill('');
  await second.popup.getByText('Edit and notes').click();
  await second.popup.getByRole('button', { name: 'Delete' }).click();
  await second.popup.getByRole('button', { name: /Confirm delete/ }).click();
  await expect(second.popup.getByText('Nothing saved yet')).toBeVisible();
});

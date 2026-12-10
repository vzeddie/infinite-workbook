'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const artifact = resolve(process.env.WORKBOOK_ARTIFACT || 'dist/infinite-workbook-v0.3.0.html');
// Managed Chromium blocks file: URLs. Serve the same bytes through a route
// in that environment, with no network connection to the synthetic origin.
const url = process.env.CHROMIUM_PATH
  ? 'http://127.0.0.1:4317/infinite-workbook/'
  : pathToFileURL(artifact).href;
async function openArtifact(page) {
  if (process.env.CHROMIUM_PATH) {
    await page.route(url, route => route.fulfill({ path: artifact, contentType: 'text/html' }));
  }
  await page.goto(url);
}
const version = artifact.match(/-(v\d+\.\d+\.\d+)\.html$/)[1];
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

test('offline build supports the complete tutorial, probation promotion, and replay', { timeout: 30000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url()) && request.url() !== url) requests.push(request.url()); });
    await openArtifact(page);
    assert.match(await page.title(), /Infinite Workbook — v\d+\.\d+\.\d+/);
    const lesson = page.locator('#lesson');
    const next = page.locator('#lessonNext');
    const cell = address => page.locator('[data-a="' + address + '"]');
    const input = page.getByRole('textbox', { name: 'Cell formula' });
    const apply = page.getByRole('button', { name: 'Apply', exact: true });
    const edit = async text => { await input.fill(text); await apply.click(); };
    assert.equal(await page.locator('#stats').isVisible(), false);
    await page.getByRole('button', { name: 'Open training workbook' }).click();
    await cell('B2').click();
    assert.equal(await input.isDisabled(), true);
    assert.equal(await page.locator('#cellType').textContent(), 'Read-only');
    await cell('B2').press('ArrowRight');
    await cell('C2').press('Enter');
    await input.fill('5');
    await input.press('Enter');
    assert.equal(await next.isDisabled(), true);
    await edit('6');
    await next.click();
    assert.equal(await next.isDisabled(), true, 'a hardcoded number does not respond to changing demand');
    await edit('=B2+0');
    await next.click();
    await edit('8');
    assert.equal(await next.isDisabled(), true);
    await edit('=MIN(B2,D2)');
    assert.equal(await cell('C2').textContent(), '8');
    await next.click();
    assert.equal(await cell('C2').textContent(), '4');
    await page.reload();
    assert.equal(await cell('C2').textContent(), '4');
    assert.equal(await input.inputValue(), '=MIN(B2,D2)');
    await next.click();
    await edit('=MIN(F2,D7/C2)');
    await next.click();
    await page.getByRole('button', { name: 'Complete first shift' }).click();
    assert.match(await lesson.innerText(), /Your team completed \d+ requests/);
    await page.getByRole('button', { name: 'Start probation' }).click();
    assert.equal(await page.locator('#stats').isVisible(), true);
    assert.match(await page.locator('#report').innerText(), /Cases closed:/);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next shift' }).click();
    await page.getByRole('button', { name: 'Accept promotion' }).click();
    assert.equal(await page.locator('#pause').innerText(), 'Run');
    assert.match(await lesson.innerText(), /New assignment: Compliance/);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export', exact: true }).click(),
    ]);
    const saved = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.deepEqual(saved.build, { version, commit });
    assert.equal(saved.level, 1);
    await page.getByRole('button', { name: 'About', exact: true }).click();
    const about = page.getByRole('dialog', { name: 'About Infinite Workbook' });
    assert.ok((await about.innerText()).includes(commit));
    assert.match(await about.innerText(), /Build date \d{4}-\d\d-\d\d/);
    assert.ok((await about.innerText()).includes(version));
    assert.match(await about.innerText(), /for commercial purposes/);
    assert.doesNotMatch(await about.innerText(), /@@[A-Z]+@@/);
    await about.getByRole('button', { name: 'Replay training' }).click();
    await next.click();
    await edit('6');
    await page.getByRole('button', { name: 'Return to workbook' }).click();
    assert.match(await lesson.innerText(), /New assignment: Compliance/);
    await page.reload();
    assert.match(await lesson.innerText(), /New assignment: Compliance/);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser.close();
  }
});

test('mobile training uses touch and preserves incompatible saves', { timeout: 15000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
    await page.addInitScript(() => {
      localStorage.setItem('infinite-workbook-v03', '{"version":99}');
    });
    await openArtifact(page);
    await page.getByRole('button', { name: 'Open training workbook' }).tap();
    await page.locator('[data-a="C2"]').tap();
    await page.getByRole('textbox', { name: 'Cell formula' }).fill('6');
    await page.getByRole('button', { name: 'Apply', exact: true }).tap();
    assert.equal(await page.locator('[data-a="C2"]').textContent(), '6');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const data = await page.evaluate(() => ({
      original: localStorage.getItem('infinite-workbook-v03'),
      recovery: JSON.parse(localStorage.getItem('infinite-workbook-v03-recovery-1')),
    }));
    assert.equal(data.original, '{"version":99}');
    assert.equal(data.recovery.cells.Training.C2, '6');
  } finally {
    await browser.close();
  }
});

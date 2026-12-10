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
const storyArtifact = resolve(process.env.WORKBOOK_STORY_ARTIFACT || 'dist/infinite-workbook-story-v0.3.0.html');
const storyUrl = process.env.CHROMIUM_PATH ? url + 'story/' : pathToFileURL(storyArtifact).href;
async function openArtifact(page, prototype = true, story = false) {
  const target = (story ? storyUrl : url) + (prototype ? '?prototype=1' : '');
  if (process.env.CHROMIUM_PATH) {
    await page.route(target, route => route.fulfill({ path: story ? storyArtifact : artifact, contentType: 'text/html' }));
  }
  await page.goto(target);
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
    page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith(url)) requests.push(request.url()); });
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
    const inline = page.getByRole('textbox', { name: 'Edit C2' });
    await inline.fill('5');
    await inline.press('Enter');
    assert.equal(await next.isDisabled(), true);
    await cell('C2').click();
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
    assert.match(await page.locator('#plan').innerText(), /h processing.*h review.*h available/);
    assert.match(await page.locator('#report').innerText(), /Hours used:/);
    const menu = label => page.locator('nav summary').getByText(label, { exact: true });
    await menu('View').click();
    await page.getByRole('button', { name: 'Hide shift panel' }).click();
    assert.equal(await page.locator('#report').isVisible(), false);
    await menu('View').click();
    await page.getByRole('button', { name: 'Show shift panel' }).click();
    assert.equal(await page.locator('#report').isVisible(), true);
    await menu('Settings').click();
    await page.getByRole('button', { name: 'Speed: 3s / shift' }).click();
    await menu('File').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export', exact: true }).click(),
    ]);
    const saved = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.deepEqual(saved.build, { version, commit });
    assert.equal(saved.level, 1);
    assert.equal(saved.speed, 1000);
    await menu('File').click();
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
    await page.locator('nav summary').getByText('Edit', { exact: true }).tap();
    await page.getByRole('button', { name: 'Edit cell' }).tap();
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

test('ExL dispatches a formula-driven company, closes and saves a week, and opens recurring work', { timeout: 35000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    await openArtifact(page, false);
    const cell = address => page.locator('[data-a="' + address + '"]');
    const input = page.getByRole('textbox', { name: 'Cell formula' });
    const choose = name => page.getByRole('button', { name, exact: true }).click();
    const edit = async (address, value) => {
      await cell(address).click();
      await input.fill(value);
      await choose('Apply');
    };
    const close = async () => { await choose('Dispatch'); await choose('End Day'); };
    assert.match(await page.locator('#dayLabel').innerText(), /Day 1.*Monday/);
    assert.equal(await cell('Z100').count(), 1);
    await cell('B2').click();
    assert.equal(await input.isDisabled(), true);
    await edit('E10', '7');
    assert.equal(await cell('D2').innerText(), '7');
    assert.equal(await cell('D3').innerText(), '7');
    await choose('Dispatch');
    assert.equal(await input.isDisabled(), true);
    await choose('Pause');
    const progress = await page.locator('#dayProgress').evaluate(el => el.value);
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#dayProgress').evaluate(el => el.value), progress);
    await choose('End Day');
    await page.reload();
    assert.match(await page.locator('#dayLabel').innerText(), /Day 2.*Tuesday/);
    assert.equal(await cell('D2').innerText(), '7');
    await page.getByRole('button', { name: /^Emails/ }).click();
    await page.getByRole('button', { name: /Monday close/ }).click();
    assert.match(await page.locator('#messageFrom').innerText(), /Nora/);
    assert.match(await page.locator('#messageBody').innerText(), /5 reviewed cases/);
    const inbox = page.getByRole('dialog', { name: 'Emails' });
    const move = page.getByRole('button', { name: 'Move email window' });
    const before = await inbox.boundingBox();
    const title = await move.boundingBox();
    await page.mouse.move(title.x + 15, title.y + title.height / 2);
    await page.mouse.down();
    await page.mouse.move(title.x - 65, title.y + title.height / 2 - 55, { steps: 5 });
    await page.mouse.up();
    const moved = await inbox.boundingBox();
    assert.ok(moved.x < before.x && moved.y < before.y);
    const resize = page.getByRole('button', { name: 'Resize email window' });
    await resize.press('ArrowRight');
    assert.ok((await inbox.boundingBox()).width > moved.width);
    await edit('E10', '6');
    assert.equal(await inbox.isVisible(), true);
    await close();
    await page.getByRole('button', { name: /Two-day document review/ }).click();
    assert.match(await page.locator('#messageBody').innerText(), /18 reviewed cases/);
    await edit('D2', '9');
    assert.match(await page.locator('#plan').innerText(), /Capacity: 9 cases/);
    await choose('Close');
    await close();
    await close();
    await edit('D2', '=$E$10');
    await edit('E10', '8');
    await close();
    await choose('Clients');
    assert.equal(await cell('F3').innerText(), 'Awarded');
    await choose('Payroll');
    assert.equal(await cell('D2').innerText(), '0');
    await edit('G2', '=VLOOKUP(A2,Employees!A2:F4,6,FALSE)');
    assert.equal(await cell('G2').innerText(), '18');
    await page.locator('nav summary').getByText('Settings', { exact: true }).click();
    await choose('Hire Alex · $150');
    await choose('Employees');
    assert.equal(await cell('B4').innerText(), 'Alex Chen');
    await edit('D4', '10');
    await close();
    await choose('Payroll');
    assert.equal(await cell('B7').innerText(), '60');
    await choose('Dispatch');
    await page.clock.fastForward(12500);
    assert.match(await page.locator('#dayLabel').innerText(), /Day 8.*Wednesday/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('midnight preserves the company workbook and ends by inspection or timer', { timeout: 35000 }, async () => {
  const Company = require('../src/company');
  const Story = require('../src/story');
  const state = Story.restore(Company.create());
  state.cells.Employees.E10 = '8';
  for (let day = 1; day <= 8; day++) {
    Company.closeDay(state, Company.dispatchPlan(state, cell =>
      cell === 'C2' ? 'Processing' : cell === 'C3' ? 'Review' : day === 3 || day === 4 ? 9 : 8));
    Story.afterDay(state);
  }

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const exit of ['inspections', 'timer']) {
      const page = await browser.newPage({ offline: true });
      await page.clock.install();
      await page.addInitScript(seed => {
        if (!localStorage.getItem('infinite-workbook-exl-v1')) {
          localStorage.setItem('infinite-workbook-exl-v1', JSON.stringify(seed));
        }
      }, state);
      await openArtifact(page, false, true);
      const cell = address => page.locator('[data-a="' + address + '"]');
      const click = name => page.getByRole('button', { name, exact: true }).click();
      await click('Dispatch');
      await click('End Day');
      assert.equal(await page.locator('#dayLabel').innerText(), '12:00 AM');
      await page.reload();
      assert.equal(await page.locator('#dayLabel').innerText(), '12:00 AM');
      assert.equal(await cell('D2').textContent(), '-10');
      assert.equal(await page.getByRole('textbox', { name: 'Cell formula' }).isDisabled(), true);
      if (exit === 'inspections') {
        await click('Payroll');
        assert.equal(await cell('B2').textContent(), '-10');
        for (let i = 0; i < 8; i++) await cell('B2').click();
        assert.equal(await page.locator('#status').innerText(), 'Read-only');
        await click('Employees');
      } else {
        await page.clock.fastForward(30100);
      }
      assert.equal(await page.locator('#status').innerText(), 'Midnight closed');
      await page.clock.fastForward(750);
      assert.match(await page.locator('#dayLabel').innerText(), /Day 10.*Friday/);
      assert.equal(await cell('B2').textContent(), 'Jo Rivera');
      assert.equal(await cell('D2').textContent(), '8');
      assert.equal(await page.getByRole('textbox', { name: 'Cell formula' }).isDisabled(), false);
      await page.reload();
      assert.match(await page.locator('#dayLabel').innerText(), /Day 10.*Friday/);
      await page.getByRole('button', { name: /^Emails/ }).click();
      await page.getByRole('button', { name: /Week 2 · Thursday close/ }).click();
      assert.match(await page.locator('#messageBody').innerText(), /pest control/);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test('both Pages editions load independently and the simulator artifact omits the story', { timeout: 15000 }, async () => {
  const [simulator, story] = await Promise.all([readFile(artifact, 'utf8'), readFile(storyArtifact, 'utf8')]);
  assert.doesNotMatch(simulator, /I\. Voss|midnight|pest control|Anonymous reviewer/i);
  assert.match(story, /Midnight closed/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true });
    const Company = require('../src/company');
    const prior = Company.create();
    prior.cells.Employees.E10 = '8';
    prior.day = 10;
    prior.successfulDays = 7;
    prior.midnight = 'pending';
    // Reopening the old save in the story edition must not start a scene in the simulator.
    await page.addInitScript(seed => {
      if (!localStorage.getItem('infinite-workbook-exl-v1')) {
        localStorage.setItem('infinite-workbook-exl-v1', JSON.stringify(seed));
      }
    }, prior);
    await openArtifact(page, false);
    assert.match(await page.locator('#dayLabel').innerText(), /Day 1/);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    await page.getByRole('button', { name: 'End Day', exact: true }).click();
    const sim = await page.evaluate(() => JSON.parse(localStorage.getItem('infinite-workbook-exl-simulator-v1')));
    assert.equal(sim.edition, 'simulator');
    assert.equal(sim.day, 2);
    assert.equal(Object.hasOwn(sim, 'midnight'), false);
    await openArtifact(page, false, true);
    assert.equal(await page.locator('#dayLabel').innerText(), '12:00 AM');
  } finally {
    await browser.close();
  }
});

test('scrolling to the last worksheet row leaves every control bar in view', { timeout: 20000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 360, height: 780 }, { width: 667, height: 375 }]) {
      const page = await browser.newPage({ viewport, hasTouch: viewport.width < 760, offline: true });
      await openArtifact(page, false);
      const bars = ['header', '.formula', '#tabs', '.status-bar', '#dayClock'];
      const positions = () => page.evaluate(selectors => selectors.map(selector => {
        const { top, bottom } = document.querySelector(selector).getBoundingClientRect();
        return { top, bottom };
      }), bars);
      const initial = await positions();
      for (const { top, bottom } of initial) {
        assert.ok(top >= 0 && bottom <= viewport.height && bottom > top, JSON.stringify({ viewport, top, bottom }));
      }
      const grid = page.locator('.gridwrap');
      const edge = await grid.evaluate(el => {
        el.scrollTo(el.scrollWidth, el.scrollHeight);
        return {
          top: el.scrollTop, left: el.scrollLeft,
          maxTop: el.scrollHeight - el.clientHeight,
          maxLeft: el.scrollWidth - el.clientWidth,
        };
      });
      assert.ok(edge.maxTop > 0 && Math.abs(edge.top - edge.maxTop) <= 1);
      assert.ok(edge.maxLeft > 0 && Math.abs(edge.left - edge.maxLeft) <= 1);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      assert.deepEqual(await positions(), initial);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test('drag and Shift select ranges, and direct cell edits commit or cancel like the formula bar', { timeout: 20000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true });
    await openArtifact(page, false);
    const cell = address => page.locator('[data-a="' + address + '"]');
    const selectedRange = () => page.locator('.in-range').evaluateAll(cells => cells.map(cell => cell.dataset.a));
    const first = await cell('B3').boundingBox();
    const last = await cell('A2').boundingBox();
    await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
    await page.mouse.down();
    await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 5 });
    await page.mouse.up();
    assert.deepEqual(await selectedRange(), ['A2', 'B2', 'A3', 'B3']);
    await cell('B3').press('Shift+ArrowUp');
    assert.deepEqual(await selectedRange(), ['A1', 'B1', 'A2', 'B2', 'A3', 'B3']);
    await cell('D2').click();
    await cell('D2').press('9');
    let input = page.getByRole('textbox', { name: 'Edit D2' });
    assert.equal(await input.inputValue(), '9');
    assert.equal(await page.getByRole('textbox', { name: 'Cell formula' }).inputValue(), '9');
    await input.press('Enter');
    assert.equal(await cell('D2').innerText(), '9');
    assert.equal(await page.locator('#address').innerText(), 'D3');
    await cell('D2').dblclick();
    input = page.getByRole('textbox', { name: 'Edit D2' });
    assert.equal(await input.inputValue(), '9');
    await input.fill('12');
    await input.press('Escape');
    assert.equal(await cell('D2').innerText(), '9');
    await cell('D2').press('F2');
    await input.fill('=3*2');
    await input.press('Tab');
    assert.equal(await cell('D2').innerText(), '6');
    await cell('B2').dblclick();
    await cell('B2').press('x');
    assert.equal(await page.locator('.cell-editor').count(), 0);
    assert.equal(await cell('B2').innerText(), 'Jo Rivera');
    await page.reload();
    assert.equal(await cell('D2').innerText(), '6');
    await cell('D2').click();
    assert.equal(await page.getByRole('textbox', { name: 'Cell formula' }).inputValue(), '=3*2');
  } finally {
    await browser.close();
  }
});

test('the inbox closes explicitly and highlights unread tutorial and daily mail', { timeout: 15000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true, reducedMotion: 'no-preference' });
    await openArtifact(page, false);
    const email = page.locator('#email');
    const inbox = page.getByRole('dialog', { name: 'Emails' });
    const animation = () => email.evaluate(button => getComputedStyle(button).animationName);
    assert.equal(await email.textContent(), 'Emails (1)');
    assert.equal(await animation(), 'unread-pulse');

    await email.click();
    await inbox.getByRole('button', { name: 'Close', exact: true }).click();
    await inbox.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'email' &&
      document.querySelector('#email').getAttribute('aria-expanded') === 'false');
    assert.equal(await animation(), 'unread-pulse');

    await email.click();
    await inbox.getByRole('button', { name: /Monday dispatch/ }).click();
    assert.equal(await email.textContent(), 'Emails');
    assert.equal(await animation(), 'none');
    await inbox.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    await page.getByRole('button', { name: 'End Day', exact: true }).click();
    assert.equal(await email.textContent(), 'Emails (1)');
    assert.equal(await animation(), 'unread-pulse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await animation(), 'none');
    assert.ok(await email.evaluate(button => button.classList.contains('has-unread')));
  } finally {
    await browser.close();
  }
});

// Exercise the actual shell in Chrome without sharing a build directory or port.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

const server = await createServer({
  configFile: fileURLToPath(new URL('../viewer/vite.config.mjs', import.meta.url)),
  server: { host: '127.0.0.1', port: 0, strictPort: false },
  logLevel: 'error',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: process.env.WEB_TEST_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const controls =
    '.workspace-main, .mobile-bar, .toolbar, .view-controls, .sheet, .chronological-list, .list-row';
  async function assertFits() {
    const clipped = await page
      .locator(controls)
      .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className));
    assert.deepEqual(clipped, [], `Controls clipped at ${page.viewportSize().width}px: ${clipped}`);
  }
  const input = page.getByLabel('Choose NDJSON files', { exact: true });
  const importText = (buffer) =>
    input.setInputFiles({ name: 'fixture.ndjson', mimeType: 'application/x-ndjson', buffer });
  await page.goto(server.resolvedUrls.local[0]);
  await importText(Buffer.from([0xc3, 0x28]));
  await expect(page.getByRole('alert')).toContainText('not valid UTF-8');
  await button('Open sample').click();
  await page.locator('.import-session').first().getByRole('button', { name: 'Open', exact: true }).click();
  await page.locator('.nll-seq-svg').waitFor();
  await page.evaluate(() => document.fonts.ready);

  const sizes = [
    [1440, 900],
    [1100, 620],
    [1024, 620],
    [960, 540],
    [800, 400],
    [720, 400],
    [719, 400],
    [520, 320],
    [390, 844],
    [350, 520],
    [320, 480],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(button('Download SVG')).toBeVisible();
    await expect(button('Compare with…')).toBeVisible();
    await expect(button('Filters')).toBeVisible();
    await assertFits();
    const diagram = await page.locator('.diagram-host').boundingBox();
    assert.ok(diagram.height > height / 2, `Diagram only ${diagram.height}px at ${width}×${height}`);
  }

  await button('Filters').click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect(button('Done')).toBeFocused();
  await assertFits();
  await sheet.getByRole('button', { name: 'HTTP only', exact: true }).click();
  await sheet
    .getByRole('button', { name: /^Origin / })
    .first()
    .click();
  await page.keyboard.press('Escape');
  await expect(button('Filters')).toBeFocused();
  await button('List').click();
  const rows = page.locator('.list-row');
  await expect(rows.first()).toBeVisible();
  await assertFits();
  await rows.first().click();
  await expect(page.getByRole('dialog', { name: 'Request and invocation details' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rows.first()).toBeFocused();

  await page.setViewportSize({ width: 1100, height: 620 });
  await button('Clear filters').click();
  await rows.first().click();
  const separator = page.getByRole('separator', { name: 'Resize inspector' });
  await separator.press('End');
  await assertFits();
  assert.ok((await page.locator('.workspace-main').boundingBox()).width >= 430);
  await separator.press('Home');
  await expect(separator).toHaveAttribute('aria-valuenow', '320');
  await page.keyboard.press('Escape');

  // Exercise pagination with multiple recordings and more origins than can fit inline.
  const fixture = await readFile(new URL('../examples/success.ndjson', import.meta.url), 'utf8');
  const many = Array.from({ length: 72 }, (_, index) =>
    fixture
      .replaceAll('recording-success', `recording-${index}`)
      .replaceAll('7339c32ced1db8a969b69aa0330fe53c', (index + 1).toString(16).padStart(32, '0'))
      .replaceAll('api.example', `api-${index}.example`),
  ).join('');
  await button('Import…').click();
  await importText(Buffer.from(many));
  const session = page.locator('.import-session').filter({ hasText: 'success' });
  await session.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(rows).toHaveCount(200);
  await button('Next').click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 480 });
  await button('Filters').click();
  await expect(sheet.getByRole('button', { name: /^Origin / })).toHaveCount(72);
  await assertFits();
  await sheet.getByRole('button', { name: 'HTTP only', exact: true }).click();
  await button('Done').click();
  await expect(rows).toHaveCount(72);
  await assertFits();
  assert.deepEqual(errors, []);
  console.log(
    `PASS Chrome ${browser.version()} · ${sizes.length} viewport sizes, filters, focus, inspector resizing, list pagination, UTF-8 import`,
  );
} finally {
  await browser?.close();
  await server.close();
}

// Viewer screenshots from committed schema 1.3 examples. No UI/data edits.
import { build, preview } from 'vite';
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile } from 'node:fs/promises';
import { importFiles } from '../viewer/src/model.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../docs/screenshots/', import.meta.url);
const configFile = fileURLToPath(new URL('../viewer/vite.config.mjs', import.meta.url));
await mkdir(output, { recursive: true });
await build({ configFile, logLevel: 'error' });
const server = await preview({ configFile, preview: { port: 0, host: '127.0.0.1', strictPort: false }, logLevel: 'error' });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.WEB_TEST_CHANNEL || 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  async function open(...files) {
    const inputs = await Promise.all(files.map(async name => ({
      name, text: await readFile(root + name, 'utf8'),
    })));
    const capture = importFiles(inputs);
    if (!capture.valid || !capture.sessions.length) {
      throw new Error(`Cannot import ${files.join(', ')}: ${JSON.stringify(capture.diagnostics)}`);
    }
    await page.goto(origin);
    await page.getByLabel('Choose NDJSON files', { exact: true }).setInputFiles(files.map(file => root + file));
    await page.locator('.import-session').first().getByRole('button', { name: 'Open', exact: true }).click();
    await page.locator('.nll-sequence').waitFor();
    await page.evaluate(() => document.fonts.ready);
  }
  async function save(name) {
    const { width, height } = page.viewportSize();
    await page.mouse.move(width - 1, height - 1);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)), animations: 'disabled' });
    console.log(`Captured ${name}.png`);
  }
  await open('examples/multi-session.ndjson');
  await save('desktop-multi-server');

  await open('examples/handler-http.ndjson');
  await page.getByRole('button', { name: /Local call from SDK/ }).first().click();
  await page.getByText(/^Local method invocation\./).waitFor();
  await save('desktop-handler');

  await open('examples/retry.ndjson');
  await page.getByRole('button', { name: /503.*Select exchange/ }).first().click();
  await page.getByRole('tab', { name: 'Response', exact: true }).click();
  await save('desktop-retry');

  await open('examples/stream-read-timeout.ndjson');
  await page.getByRole('button', { name: /200.*Select exchange/ }).first().click();
  await page.getByRole('tab', { name: 'Response', exact: true }).click();
  await save('desktop-body-timeout');
  await open('examples/retry.ndjson', 'examples/success.ndjson');
  await page.getByRole('button', { name: 'Compare with…', exact: true }).click();
  await page.locator('.comparison-session-option').first().click();
  await page.locator('.nll-cmp-layout-scroll').waitFor();
  await save('desktop-comparison');

  await page.setViewportSize({ width: 390, height: 844 });
  await open('examples/viewer-three-origin.ndjson');
  await save('phone-sequence');
  await page.locator('.nll-seq-target[aria-label*="/sdk/0"]').first().click();
  await page.getByRole('tab', { name: 'Response', exact: true }).click();
  await save('phone-inspector');

  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser?.close();
  await new Promise(resolve => { server.httpServer.close(resolve); server.httpServer.closeAllConnections(); });
}

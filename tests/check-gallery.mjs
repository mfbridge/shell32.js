import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { project, serve } from '../tools/serve.mjs';
import { checkStandalone } from './standalone.mjs';
import { checkDocumentation } from './documentation.mjs';
import { checkApplication } from './application.mjs';
import { checkGallery } from './gallery.mjs';
import { checkInteractions } from './interactions.mjs';
import { checkSheets, checkStates } from './originals.mjs';

const { values } = parseArgs({
  options: {
    help: { type: 'boolean', short: 'h' },
    channel: { type: 'string', default: 'chrome' },
    output: { type: 'string' },
    references: { type: 'string' },
    fetch: { type: 'boolean' }
  }
});
if (values.help) {
  console.log(`Usage: npm test -- [options]

  --channel NAME    Installed Chromium channel (default: chrome)
  --output DIR      Save screenshots and comparison reports
  --references DIR  Compare the five original PNGs in this directory
  --fetch           Download missing originals into --references`);
  process.exit(0);
}
const { channel, output, references } = values;
if (values.fetch && !references) throw Error('--fetch needs a --references directory');
if (output) mkdirSync(output, { recursive: true });

const { server, baseURL } = await serve(project);
let browser;
async function withPage(check, options = {}) {
  const page = await browser.newPage({
    baseURL, viewport: { width: 900, height: 540 }, deviceScaleFactor: 1, ...options
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  try {
    const result = await check(page);
    assert.deepEqual(errors, []);
    return result;
  } finally {
    await page.close();
  }
}

try {
  // Real scrollbar geometry is part of the reference captures.
  browser = await chromium.launch({ channel, ignoreDefaultArgs: ['--hide-scrollbars'] });
  await checkStandalone(withPage);
  const api = await withPage(page => checkDocumentation(page, 'source'));
  for (const variant of ['bundled', 'minified']) {
    assert.deepEqual(await withPage(page => checkDocumentation(page, variant)), api, variant);
  }
  await withPage(checkApplication);
  await withPage(page => checkGallery(page, output));
  await withPage(page => checkInteractions(page, output));
  await checkSheets(withPage, values);
  await withPage(page => checkStates(page, output));
} finally {
  server.close();
  await browser?.close();
}

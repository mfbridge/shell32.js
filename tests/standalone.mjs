import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { join } from 'node:path';
import { project } from '../tools/serve.mjs';
import { themes } from './pixels.mjs';

// Dispatch directly to Chromium so Playwright cannot intercept the native resize grip.
async function resize(page) {
  const main = page.locator('main');
  const box = await main.boundingBox();
  let x = box.x + box.width - 6, y = box.y + box.height - 6;
  const mouse = await page.context().newCDPSession(page);
  try {
    for (const type of ['mousePressed', 'mouseMoved', 'mouseReleased']) {
      await mouse.send('Input.dispatchMouseEvent', {
        type, x, y, button: 'left', buttons: Number(type !== 'mouseReleased'), clickCount: 1
      });
      if (type === 'mousePressed') {
        x += 32;
        y += 12;
      }
    }
  } finally {
    await mouse.detach();
  }
  assert.equal((await main.boundingBox()).width, box.width + 32);
}

async function checkControls(page) {
  const main = page.locator('main');
  await expect(main).toHaveCSS('resize', 'both');
  await expect(page.locator('.win-tab-panel:visible')).toHaveCount(1);
  await page.locator('nav summary').first().press('Enter');
  await expect(page.locator('nav details[open]')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(page.locator('nav button[type=reset]')).toBeFocused();
  assert.equal(await page.evaluate("getComputedStyle(document.activeElement).outlineStyle"), 'dotted');
  await page.locator('nav summary').last().click();
  await expect(page.locator('nav details[open]')).toHaveCount(1);
  await page.locator('nav summary').last().click();

  await page.locator('.message label').click();
  await expect(page.locator('.message')).toBeHidden();
  await page.locator('#appearance').press('ArrowRight');
  await expect(page.locator('#controls')).toBeChecked();
  await expect(page.locator('#options')).toBeVisible();
  await expect(page.locator('#display')).toBeHidden();
  await page.getByLabel('Player name').fill('Ada');
  await page.getByLabel('Music').uncheck();
  await page.locator('label[for=folders]').click();
  await page.getByText('Games', { exact: true }).click();
  await expect(page.getByText('Save 01')).toBeVisible();
  await page.locator('.win-list').selectOption(['Readme.txt', 'Hills.bmp']);
  await expect(page.locator('.win-list option:checked')).toHaveCount(2);

  const reset = page.locator('.win-actions [type=reset]');
  await reset.hover();
  assert.equal(await reset.evaluate(b => getComputedStyle(b,'::before').content), '"Restore all defaults"');
  await reset.click();
  await expect(page.locator('#appearance')).toBeChecked();
  await expect(page.locator('.win-theme')).toHaveValue('98');
  await expect(page.locator('.message')).toBeVisible();
  await expect(page.locator('input[name=player]')).toHaveValue('Guest');
  await page.locator('.win-actions [popovertarget]').click();
  await expect(page.locator('#tips')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#tips')).toBeHidden();
  const about = page.locator('.win-actions [commandfor=about]');
  await about.click();
  await expect(page.locator('#about:modal')).toBeVisible();
  await page.locator('#about .win-close').click();
  await expect(about).toBeFocused();
  await about.click();
  await page.keyboard.press('Enter');
  await expect(page.locator('#about')).toBeHidden();

  await resize(page);
  const normal = await main.boundingBox();
  await page.locator('.win-maximize').check();
  assert.equal((await main.boundingBox()).width, 900);
  await page.locator('.win-minimize').check();
  await expect(page.locator('#preferences')).toBeHidden();
  await page.locator('.win-minimize').uncheck();
  assert.equal((await main.boundingBox()).width, 900);
  await page.locator('.win-maximize').uncheck();
  assert.deepEqual(await main.boundingBox(), normal);
  await page.setViewportSize({ width: 320, height: 420 });
  for (const tab of ['appearance', 'controls', 'folders']) {
    await page.click('label[for=' + tab + ']');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator('#preferences').evaluate(form => form.scrollWidth <= form.clientWidth));
  }
}

async function checkIconPicker(page) {
  const kinds = ['win-computer', 'win-folder', 'win-document', 'win-document win-large-example',
    'win-document win-large-css', 'win-document win-large-js'];
  const rows = kinds.map(kind => `<tr><td><i class="${kind}"></i></td></tr>`).join('');
  const options = themes.map(theme => `<option value="${theme}">${theme}</option>`).join('');
  await page.setContent(`<!doctype html>
    <link rel="stylesheet" href="../src/shell32.css">
    <link rel="stylesheet" href="../src/shell32-desktop.css">
    <main class="shell32">
      <select class="win-theme">${options}</select>
      <div class="win-report"><table>${rows}</table></div>
      <div class="win-report" data-win-view="icons"><table>${rows}</table></div>
    </main>`);
  const root = page.locator('main');
  const drawings = () => root.locator('i').evaluateAll(items =>
    items.map(item => getComputedStyle(item).backgroundImage));
  for (const theme of themes) {
    await root.evaluate(el => el.removeAttribute('data-win-theme'));
    await page.selectOption('select', theme);
    const picked = await drawings();
    for (const view of [picked.slice(0, kinds.length), picked.slice(kinds.length)]) {
      assert(!view.includes('none'));
      assert.equal(new Set(view).size, kinds.length, theme);
    }
    await root.evaluate((el, theme) => el.dataset.winTheme = theme, theme);
    await page.selectOption('select', theme === '98' ? 'xp-classic' : '98');
    assert.deepEqual(await drawings(), picked, theme);
  }
}

async function checkUpgrade(page) {
  await page.goto('/examples/no-js.html');
  await resize(page);
  const main = page.locator('main');
  const { width } = await main.boundingBox();
  await page.locator('.win-maximize').check();
  await page.evaluate(async () => {
    const { mountShell, bindWindow } = await import('../src/shell32.js');
    const root = document.documentElement;
    const shell = mountShell(root);
    if (mountShell(root) !== shell) throw Error('double mount');
    const app = bindWindow(document.querySelector('main'), {}, shell.signal);
    window.test = { shell, app };
  });
  assert.equal(await page.evaluate(() => window.test.app.state), 'maximized');
  await page.locator('.win-maximize').uncheck();
  assert.equal((await main.boundingBox()).width, width);
  await expect(main).toHaveCSS('resize', 'none');
  await expect(page.locator('[data-win-resize]')).toHaveCount(8);
  await main.dispatchEvent('win-size');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal((await main.boundingBox()).width, width + 16);

  await page.evaluate(() => window.test.shell.refreshPixels());
  const strip = () => page.locator('main > .win-caption').evaluate(node => node.style.getPropertyValue('--win-strip'));
  const before = await strip();
  await page.selectOption('.win-theme', 'nt');
  assert.notEqual(await strip(), before);
  const reset = page.locator('.win-actions [type=reset]');
  await reset.click();
  await expect.poll(strip).toBe(before);
  await reset.hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  assert.equal(await reset.evaluate(b => getComputedStyle(b, '::before').content), 'none');
  await page.click('label[for=controls]');
  await page.locator('#controls').press('ArrowRight');
  await expect(page.locator('#folders')).toBeChecked();
  await page.locator('#folders').press('Alt+h');
  await page.keyboard.press('a');
  await expect(page.locator('#about:modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.win-maximize').check();
  await page.evaluate(() => window.test.shell.destroy());
  await expect(page.locator('[data-win-resize]')).toHaveCount(0);
  await page.locator('.win-maximize').uncheck();
  assert.equal((await main.boundingBox()).width, width + 16);
  await expect(main).toHaveCSS('resize', 'both');
}

export async function checkStandalone(withPage) {
  const baseline = new Map();
  for (const bundle of [null, 'shell32.css', 'shell32.min.css']) {
    await withPage(async page => {
      const unexpected = [];
      await page.route('**/*', route => {
        const path = new URL(route.request().url()).pathname;
        if (bundle && path === '/src/shell32.css') {
          return route.fulfill({ path: join(project, 'dist', bundle), contentType: 'text/css' });
        }
        if (path.endsWith('.js') || (bundle && !['/examples/no-js.html', '/examples/no-js.css'].includes(path))) {
          unexpected.push(path);
          return route.abort();
        }
        return route.continue();
      });
      await page.goto('/examples/no-js.html', { waitUntil: 'networkidle' });
      await expect(page.locator('script')).toHaveCount(0);
      for (const theme of themes) {
        await page.selectOption('.win-theme', theme);
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        const png = await page.screenshot();
        if (bundle) assert(png.equals(baseline.get(theme)), bundle + ' ' + theme);
        else baseline.set(theme, png);
      }
      if (!bundle) {
        assert.equal(new Set([...baseline.values()].map(data => data.toString('base64'))).size, themes.length);
        await checkControls(page);
        await checkIconPicker(page);
      }
      assert.deepEqual(unexpected, []);
    }, { javaScriptEnabled: false });
  }
  await withPage(checkUpgrade);
  console.log('Passed script-free controls, single-file stylesheets and optional JavaScript upgrade.');
}

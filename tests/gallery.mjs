import assert from 'node:assert/strict';
import { capture, crop, digest, palette, pixel, rect } from './pixels.mjs';

export async function checkGallery(page, output) {
  await page.goto('/examples/shell-gallery.html');
  await page.waitForFunction(() => document.querySelector('progress').value === 65);
  const bounds = selector => rect(page.locator(selector).first());
  const shot = name => capture(page, { output, name });
  let image, samples = 0;

  // Sample relative to the widget so the surrounding layout can change.
  async function sample(selector, expected, box) {
    const [x, y, w, h] = await bounds(selector);
    const [dx, dy, width, height] = box ?? [0, 0, w, h];
    const pixels = crop(image, x + dx, y + dy, width, height);
    assert.equal(digest(pixels).slice(0, 16), expected, selector);
    samples++;
  }

  for (const theme of ['server-2003', 'xp-classic', 'me', 'nt', '98']) {
    await page.selectOption('#theme', theme);
    image = await shot(theme);
    assert.equal(await page.locator('html').getAttribute('data-win-theme'), theme);
    assert.deepEqual((await bounds('#reset')).slice(2), [75, 23]);
    for (const [selector, height] of Object.entries({
      header: 18, '#basic': 22, '#editing': 18, '.win-combo': 21, '.win-progress': 16, '.win-taskbar': 28
    })) assert.equal((await bounds(selector))[3], height, selector);
    assert.equal(pixel(image, 0, 0), palette(theme).desktop);
    if (theme === 'xp-classic') {
      await sample('main .win-close', '4c3e3db3893eed12');
      await sample('#theme', 'fe4dab31c810dc15', [(await bounds('#theme'))[2] - 18, 2, 16, 17]);
    }
    if (theme === 'server-2003') {
      await page.click('#max');
      image = await shot('maximized');
      assert.deepEqual((await bounds('header')).slice(0, 2), [0, 0]);
      await sample('#max', '13bc20fa78fa3303');
      await page.click('#max');
    }
  }

  // GUIDEBOOK Windows 98 SE, My Computer and Desktop.
  await sample('#min', '9d46a65cef9ab004');
  await sample('#max', 'f0bfc8f6803379a0');
  await sample('main .win-close', 'cae55821ebdba368');
  await sample('.win-tree summary .win-folder', '0e2d632d2984c5c1');
  // Find, Mouse Properties, Open, Keyboard Properties.
  await sample('input[type=checkbox]', 'f32935554bbceec7');
  await sample('input[type=radio]:checked', 'd285d00853a0600c');
  await sample('#theme', 'd0101f2d96886fde', [(await bounds('#theme'))[2] - 18, 2, 16, 17]);
  const thumbX = Math.round(((await bounds('.win-range'))[2] - 11) * .65);
  await sample('.win-range', '03f8a7c0be1ac155', [thumbX, 2, 11, 21]);
  // Display Properties. Include the two pixels where the selected tab meets the panel.
  await sample('#basic', '22082395e82f92ed', [0, 0, 5, 20]);
  await sample('#basic', '1c07ca223fe547d1', [(await bounds('#basic'))[2] - 5, 0, 5, 22]);
  await sample('#reset', 'd6c857173fdce5c2', [0, 0, 10, 23]);
  await page.click('#general [data-about]');
  image = await shot('dialog');
  await sample('dialog', '08da44e37d0fccc4', [0, 0, 3, 3]);
  await sample('dialog .win-default', '72fbd0b072b30fae');
  assert.equal(await page.locator('main[data-win-inactive]').count(), 1);
  await page.locator('dialog .win-window-controls').evaluate(controls => {
    const help = document.createElement('button');
    help.className = 'win-help';
    help.setAttribute('aria-label', 'Help');
    controls.prepend(help);
  });
  image = await shot('caption-help');
  await sample('.win-help', 'b8054ee11abd8d99');
  await page.click('dialog .win-close');
  await page.waitForSelector('main:not([data-win-inactive])');

  await page.locator('.win-range').press('End');
  assert.equal(await page.locator('progress').evaluate(p => p.value), 100);
  await page.click('#reset');
  assert.equal(await page.locator('output').innerText(), '65%');
  await page.locator('#basic').press('ArrowRight');
  assert(await page.locator('#text').isVisible() && await page.locator('#general').isHidden());
  await shot('editing');
  await page.locator('#editing').press('Home');
  await page.click('[data-win-open=files]');
  image = await shot('list');
  const [, , w, h] = await bounds('.win-report');
  await sample('.win-report', '336cf39efc4cb0ba', [w - 18, 2, 16, 16]);
  await sample('.win-report', 'f932167291aebcf1', [w - 18, h - 18, 16, 16]);
  await page.locator('.win-report table').evaluate(table => table.style.minWidth = '800px');
  image = await shot('scrollbars');
  await sample('.win-report', 'e5ec2180e91cf501', [2, h - 18, 16, 16]);
  await sample('.win-report', 'ff86558640b06944', [w - 34, h - 18, 16, 16]);
  await page.click('nav details:nth-child(2) summary');
  await page.locator('#folders').press('Escape');
  assert.equal(await page.locator('nav summary:focus').innerText(), 'View');
  for (const enabled of [false, true]) {
    await page.click('nav details:nth-child(2) summary');
    await page.click('#pixels');
    assert.equal(await page.locator('#pixels').getAttribute('aria-pressed'), String(enabled));
    assert.equal(await page.locator('header').evaluate(h => !!h.style.getPropertyValue('--win-strip')), enabled);
  }
  await page.click('#toggle');
  assert(await page.locator('.win-tree').isHidden());
  await page.click('#toggle');
  await page.click('[data-win-open=windows]');
  await page.click('[data-win-system-button]');
  await shot('system-menu');
  await page.keyboard.press('Escape');
  assert(await page.locator('#system').isHidden());
  const origin = await bounds('main');
  await page.locator('header').press('Alt+Shift+ArrowRight');
  assert.equal((await bounds('main'))[0], origin[0] + 1);
  await page.locator('header').press('Alt+Home');
  assert.deepEqual(await bounds('main'), origin);
  // Starting from fractional layout coordinates must still land on the
  // CSS pixel grid after both pointer motion and keyboard cancellation.
  await page.locator('main').evaluate(el => el.style.marginLeft = '58.5px');
  const [x, y] = await bounds('header');
  await page.mouse.move(x + 90, y + 8);
  await page.mouse.down();
  await page.mouse.move(x + 109, y + 19);
  await page.mouse.up();
  assert(await page.locator('main').evaluate(el => {
    const { x, y } = el.getBoundingClientRect();
    return Number.isInteger(x) && Number.isInteger(y);
  }));
  const moved = await bounds('main');
  await page.locator('main').dispatchEvent('win-move');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await bounds('main'))[0], moved[0] - 16);
  await page.keyboard.press('Escape');
  assert.deepEqual(await bounds('main'), moved);
  await page.locator('main').evaluate(el => el.style.removeProperty('margin-left'));
  await page.locator('header').press('Alt+Home');
  assert.deepEqual(await bounds('main'), origin);
  await page.click('#min');
  assert(await page.locator('main').isHidden());
  await page.click('#task');
  await page.click('[data-win-open=controls]');
  for (const width of [320, 375, 621, 901]) {
    await page.setViewportSize({ width, height: 720 });
    assert(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'));
    assert(await page.evaluate("document.querySelector('main').getBoundingClientRect().x % 1 === 0"));
    if (width === 375) await shot('narrow');
  }
  console.log(`Passed ${samples} reference crops, five schemes, gallery interactions and layout checks.`);
}

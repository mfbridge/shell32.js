import assert from 'node:assert/strict';
import { join } from 'node:path';
import { colors, crop, decode, digest } from './pixels.mjs';

export async function checkKeyboard(page) {
  await page.focus('#toggle');
  await page.keyboard.press('Alt+v');
  assert(await page.locator('#folders:focus').count());
  for (const [press, expected] of [['ArrowUp', 'pixels'], ['ArrowDown', 'folders'], ['End', 'pixels'], ['Home', 'folders']]) {
    await page.keyboard.press(press);
    assert(await page.locator('#' + expected + ':focus').count(), press);
  }
  await page.keyboard.press('ArrowRight');
  assert(await page.locator('#references:focus').count());
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('nav [data-about]:focus').innerText(), 'About Widget Explorer...');
  await page.keyboard.press('ArrowUp');
  assert(await page.locator('#exit:focus').count());
  await page.keyboard.press('ArrowLeft');
  assert(await page.locator('#references:focus').count());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('nav summary:focus').innerText(), 'Help');
  assert(!await page.locator('nav details[open]').count());
  await page.keyboard.press('Escape');
  assert(await page.locator('#toggle:focus').count());
  for (const enter of ['Alt', 'F10']) {
    await page.keyboard.press(enter);
    assert.equal(await page.locator('nav summary:focus').innerText(), 'File');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    assert(await page.locator('#folders:focus').count());
    await page.keyboard.press('Enter');
    assert(!await page.locator('nav details[open]').count());
    assert.equal(await page.locator('.win-tree').isHidden(), enter === 'Alt');
  }
  await page.keyboard.press('Alt+v');
  await page.keyboard.press('p');
  assert(!await page.locator('html[data-win-pixels]').count());
  await page.keyboard.press('Alt+v');
  await page.keyboard.press('p');
  assert(await page.locator('html[data-win-pixels]').count());
  await page.keyboard.press('Alt+h');
  await page.keyboard.press('a');
  assert(await page.locator('dialog:modal').isVisible());
  await page.keyboard.press('Alt+f');
  assert(!await page.locator('nav details[open]').count());
  await page.keyboard.press('Escape');
  await page.waitForSelector('main:not([data-win-inactive])');
  await page.focus('header');
  await page.keyboard.press('Alt+Space');
  assert(await page.locator('#system [data-win-command=Move]:focus').count());
  await page.keyboard.press('ArrowUp');
  assert(await page.locator('#system [data-win-command=Close]:focus').count());
  await page.keyboard.press('Escape');
  assert(await page.locator('#system').isHidden());
}

export async function checkReport(page) {
  await page.click('[data-win-open=files]');
  for (const width of [713, 375, 900, 901]) {
    if (width === 901) {
      await page.keyboard.press('Alt+v');
      await page.keyboard.press('p');
    }
    await page.setViewportSize({ width, height: 540 });
    await page.evaluate(() => document.fonts.ready);
    assert(await page.locator('.win-report table').evaluate(table => {
      const cells = [...table.tHead.rows[0].cells].map(cell => cell.getBoundingClientRect());
      return cells.every(({ x, width }) => Number.isInteger(x) && Number.isInteger(width)) &&
        [...table.tBodies[0].rows].every(row => [...row.cells].every((cell, index) => {
          const rect = cell.getBoundingClientRect();
          return rect.x === cells[index].x && rect.width === cells[index].width;
        }));
    }), String(width));
  }
  await page.keyboard.press('Alt+v');
  await page.keyboard.press('p');
  await page.setViewportSize({ width: 900, height: 540 });
  const rows = page.locator('tbody tr');
  await rows.nth(0).click();
  await rows.nth(2).click({ modifiers: ['Control'] });
  await rows.nth(0).click({ button: 'right' });
  assert.equal(await page.locator('tr[aria-selected=true]').count(), 2);
  assert(await page.locator('.win-context button').first().isDisabled());
  await page.keyboard.press('Escape');
  await rows.nth(3).click({ button: 'right' });
  assert.equal(await page.locator('tr[aria-selected=true]').count(), 1);
  assert.equal(await rows.nth(3).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Escape');
  assert(await page.locator('tbody tr:focus').count());
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator('.win-context button:focus').innerText(), 'Properties');
  await page.keyboard.press('Escape');
  await rows.nth(3).click({ button: 'right' });
  const menu = page.locator('.win-context');
  await menu.getByRole('menuitem', { name: 'Arrange Icons by' }).hover();
  assert(await menu.locator('details[open]').count());
  await page.keyboard.press('ArrowRight');
  assert.equal(await menu.locator('details button:focus').innerText(), 'Name');
  await page.keyboard.press('ArrowLeft');
  assert(await menu.locator('summary:focus').count() && !await menu.locator('details[open]').count());
  await page.keyboard.press('a');
  assert(!await menu.count());
  assert.equal(await page.locator('tbody tr[aria-selected=true]').count(), await rows.count());
  const header = page.locator('th').first();
  for (const visible of [false, true]) {
    await header.click({ button: 'right' });
    await menu.getByRole('menuitemcheckbox', { name: 'Location' }).click();
    assert.equal(await page.locator('th').last().isVisible(), visible);
    assert.equal(await rows.first().locator('td').last().isVisible(), visible);
  }
  await page.click('[data-win-open=controls]');
}

export async function checkContext(page, theme, output) {
  const popup = page.locator('.win-context');
  assert(await page.evaluate(() => ['legend','output','label','time','.win-title','.win-status span'].every(
    selector => getComputedStyle(document.querySelector(selector)).cursor === 'default')));
  await page.mouse.click(897, 508, { button: 'right' });
  assert(await popup.getByText('Properties', { exact: true }).isVisible());
  assert(await popup.evaluate(p => p.getBoundingClientRect().right <= innerWidth && p.getBoundingClientRect().bottom <= innerHeight));
  await page.keyboard.press('Escape');
  await page.click('.win-tree summary', { button: 'right' });
  await popup.getByText('Collapse', { exact: true }).click();
  assert(await page.locator('.win-tree button').first().isHidden());
  await page.click('.win-tree summary', { button: 'right' });
  await popup.getByText('Expand', { exact: true }).click();
  await page.click('.win-toolbar', { button: 'right' });
  assert.equal(await popup.getByRole('menuitemcheckbox', { name: 'Folders' }).getAttribute('aria-checked'), 'true');
  await page.mouse.click(0, 0);
  assert(!await popup.count());
  await page.click('#task', { button: 'right' });
  await popup.getByText('Minimize', { exact: true }).click();
  assert(await page.locator('main').isHidden());
  await page.click('#task', { button: 'right' });
  await popup.getByText('Restore', { exact: true }).click();
  await page.click('.win-taskbar', { button: 'right' });
  assert(await popup.getByText('Properties', { exact: true }).isVisible());
  await page.keyboard.press('Escape');
  await page.click('time', { button: 'right' });
  if (output) await page.screenshot({ path: join(output, 'clock-menu-' + theme + '.png') });
  await page.keyboard.press('a');
  assert.equal(await page.locator('dialog:modal .win-title').innerText(), 'Date and Time Properties');
  await page.keyboard.press('Escape');
  await page.waitForSelector('main:not([data-win-inactive])');
  await page.click('#editing');
  const field = page.locator('#text input:enabled');
  assert.equal(await field.evaluate(el => getComputedStyle(el).cursor), 'text');
  await field.selectText();
  await field.click({ button: 'right' });
  assert(await popup.getByText('Cut', { exact: true }).isEnabled());
  await popup.getByText('Delete', { exact: true }).click();
  assert.equal(await field.inputValue(), '');
  await page.keyboard.press('Shift+F10');
  assert(await popup.getByText('Copy', { exact: true }).isDisabled());
  await page.keyboard.press('u');
  assert.equal(await field.inputValue(), 'My Documents');
  // Exercise the user-initiated Paste path without reading the host clipboard.
  await page.evaluate(() => {
    window.clipboardReads = 0;
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
      readText: async () => { window.clipboardReads++; return 'Pictures' }
    }});
  });
  try {
    await field.evaluate(el => el.setSelectionRange(3, el.value.length));
    await page.keyboard.press('Shift+F10');
    assert.equal(await page.evaluate('window.clipboardReads'), 0);
    await page.keyboard.press('p');
    assert.equal(await field.inputValue(), 'My Pictures');
    assert.equal(await page.evaluate('window.clipboardReads'), 1);
    await page.keyboard.press('Control+z');
    assert.equal(await field.inputValue(), 'My Documents');
  } finally {
    await page.evaluate(() => { delete navigator.clipboard; delete window.clipboardReads });
  }
  const notes = page.locator('textarea');
  await notes.focus();
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('a');
  assert(await notes.evaluate(el => el.selectionStart === 0 && el.selectionEnd === el.value.length));
  await page.click('#basic');
}

function countPixels({ data }, matches) {
  let count = 0;
  for (let i = 0; i < data.length; i += 3) {
    if (matches(data[i], data[i + 1], data[i + 2])) count++;
  }
  return count;
}

async function checkItemIcons(report, theme, mode) {
  const size = mode === 'icons' ? 32 : 16;
  const label = theme + ' ' + mode;
  assert(await report.locator('tbody tr').evaluateAll((rows, size) => rows.every(row => {
    const icon = row.querySelector('td:first-child > i');
    const { x, y, width, height } = icon.getBoundingClientRect();
    const image = getComputedStyle(icon).backgroundImage;
    const selected = row.getAttribute('aria-selected') === 'true';
    return Number.isInteger(x) && Number.isInteger(y) && width === size && height === size &&
      image !== 'none' && (!selected || getComputedStyle(icon, '::after').maskImage === image);
  }), size), label);

  // A valid SVG URL can paint nothing if its fragment is missing. Inspect the
  // window, ruled page, blue hash and gold JS badge below the sticky header.
  const top = await report.evaluate(el => el.scrollTop);
  await report.evaluate(el => el.scrollTop = el.scrollHeight);
  async function pixels(extension) {
    const icon = report.locator(`td:has(.win-icon-name[data-extension="${extension}"]) > i`).last();
    const image = decode(await icon.screenshot());
    assert.deepEqual([image.width, image.height], [size, size], label + ' ' + extension);
    return image;
  }
  const example = await pixels('');
  const document = await pixels('.md');
  const css = await pixels('.css');
  const script = await pixels('.js');
  await report.evaluate((el, top) => el.scrollTop = top, top);
  const y = Math.floor(size / 3);
  const middle = crop(document, size / 4, y, size / 2, size * 7 / 8 - y);
  assert(colors(example).has(0xff0000), label + ' example');
  assert(countPixels(middle, (r, g, b) => Math.max(r, g, b) < 200) >= size, label + ' document');
  assert(countPixels(css, (r, g, b) => b - r > 120) >= size, label + ' CSS');
  assert(countPixels(script, (r, g, b) => r - b > 120) >= size, label + ' JS');
}

export async function checkShellViews(page, theme, output) {
  const hash = async selector => digest(decode(await page.locator(selector).screenshot())).slice(0, 16);
  const start = page.locator('#start');
  const popup = page.locator('.win-start-menu');
  await page.mouse.click(860, 32);
  assert(!await page.locator('.win-icon[aria-selected=true]').count());
  const original = { nt: 'e229d924493e3a90', '98': 'd26406aba000aec7' }[theme];
  if (theme !== 'me') assert.equal(await hash('#start i'), original ? '1a78a0ee4accbf1d' : '10c5a7933fc48e43', theme);
  if (original) assert.equal(await hash('[data-icon=computer] i'), original, theme);
  await start.click();
  const bounds = await popup.boundingBox();
  const expected = { nt: [164, 239], '98': [194, 342], me: [194, 271],
    'xp-classic': [194, 270], 'server-2003': [380, 404] };
  assert.deepEqual([bounds.width, bounds.height], expected[theme]);
  assert.equal(bounds.x, 0);
  assert.equal(bounds.y + bounds.height, (await start.boundingBox()).y);
  assert.equal(await start.getAttribute('aria-expanded'), 'true');
  if (original) assert.equal(await hash('.win-start-menu .start-programs'), '45e7ddb71922282b');
  if (output) await page.screenshot({ path: join(output, 'start-' + theme + '.png') });
  await start.click();
  assert(!await popup.count());
  await page.keyboard.press('Control+Escape');
  await page.keyboard.press('p');
  await page.keyboard.press('u');
  assert.equal(await popup.locator('details[open]').count(), 2);
  assert.equal(await popup.locator('button:focus').innerText(), 'Controls');
  // A flyout in the left pane must paint above the other pane and footer.
  assert(await popup.locator('button:focus').evaluate(button => {
    const r = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.x + 6, r.y + 6));
  }));
  await page.keyboard.press('Escape');
  assert.equal(await popup.locator('details[open]').count(), 1);
  await page.keyboard.press('ArrowLeft');
  assert(!await popup.locator('details[open]').count());
  await page.keyboard.press('Escape');
  assert(!await popup.count());
  await page.click('#min');
  const computer = page.locator('[data-icon=computer]');
  await computer.click();
  assert.equal(await computer.getAttribute('aria-selected'), 'true');
  if (original) assert.notEqual(await hash('[data-icon=computer] i'), original, theme);
  const origin = await computer.boundingBox();
  await page.mouse.down();
  await page.mouse.move(235, 207, { steps: 4 });
  await page.mouse.up();
  const moved = await computer.boundingBox();
  assert(moved.x !== origin.x && Number.isInteger(moved.x));
  await page.mouse.down();
  await page.mouse.move(299, 90, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual(await computer.boundingBox(), moved);
  await page.mouse.click(640, 380, { button: 'right' });
  await page.locator('.win-context').getByText('Line Up Icons').click();
  assert.deepEqual(await computer.boundingBox(), origin);
  await computer.click();
  await page.keyboard.press('Enter');
  const report = page.locator('.win-report');
  assert(await report.isVisible());
  assert.equal(await report.getAttribute('data-win-view'), 'icons');
  const rows = report.locator('tbody tr');
  await rows.first().click();
  await page.keyboard.press('ArrowRight');
  assert.equal(await rows.nth(1).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('ArrowDown');
  assert.equal(await rows.nth(8).getAttribute('aria-selected'), 'true');
  for (const [letter, mode] of Object.entries({ m: 'small', l: 'list', g: 'icons', d: 'details' })) {
    await page.keyboard.press('Alt+v');
    await page.keyboard.press('v');
    assert.equal(await page.locator('#folder-views [aria-checked=true]').count(), 1);
    await page.keyboard.press(letter);
    assert.equal(await report.getAttribute('data-win-view'), mode);
    assert.equal(await rows.nth(8).getAttribute('aria-selected'), 'true');
    assert.equal(await report.locator('thead').isVisible(), mode === 'details');
    await checkItemIcons(report, theme, mode);
    assert(await report.locator('.win-icon-name').evaluateAll(names => names.every(el => {
      const { x, y } = el.getBoundingClientRect();
      return Number.isInteger(x) && Number.isInteger(y);
    })), theme + ' ' + mode);
    if (output) await page.screenshot({ path: join(output, mode + '-' + theme + '.png') });
  }

  for (const x of [100, 539]) {
    await rows.first().click({ button: 'right', position: { x, y: 8 } });
    const menu = page.locator('.win-context');
    const branch = menu.getByRole('menuitem', { name: 'Arrange Icons by' });
    await branch.hover();
    const target = menu.locator('details[open] button').last();
    const rect = await target.boundingBox();
    assert(rect.x >= 0 && rect.x + rect.width <= 900);
    assert.equal(rect.x < (await branch.boundingBox()).x, x === 539);
    // The diagonal intersects the next command before entering the child.
    await page.mouse.move(rect.x + rect.width / 2, rect.y + 8, { steps: 16 });
    assert(await target.isVisible() && await target.evaluate(button => button.matches(':hover')));
    await page.keyboard.press('Escape');
    assert(!await menu.locator('details[open]').count());
    await page.keyboard.press('Escape');
  }
  await page.click('[data-win-open=controls]');
}

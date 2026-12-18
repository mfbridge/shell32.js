import assert from 'node:assert/strict';
import { capture, colors, crop, digest, gray, palette, pixel, rect, region, themes, white } from './pixels.mjs';
import { checkContext, checkKeyboard, checkReport, checkShellViews } from './menus.mjs';

async function checkCombo(page, theme) {
  const combo = page.locator('#theme');
  for (const pixels of [true, false]) {
    assert.equal(await page.locator('html').evaluate(el => el.hasAttribute('data-win-pixels')), pixels);
    await combo.click();
    await page.waitForSelector('#theme:open');
    await page.evaluate(() => document.fonts.ready);
    const [x, y, width, height] = await rect(combo);
    assert.equal(height, 21, theme);
    // OS popups leave the control unchanged but expose no layout boxes.
    const rows = await combo.locator('option').evaluateAll(options => options.map(option => {
      const { x, y, width, height } = option.getBoundingClientRect();
      return [x, y, width, height];
    }));
    assert.deepEqual(rows, Array.from({ length: 5 }, (_, i) => [x + 1, y + height + 1 + i * 13, width - 2, 13]));
    await page.keyboard.press('Escape');
    assert.equal(await combo.inputValue(), theme);
    await page.click('nav details:nth-child(2) summary');
    await page.click('#pixels');
  }
}

async function checkMenus(page, theme, output) {
  const { face, highlight } = palette(theme);
  const [file, view, help] = await page.locator('nav > details > summary').all();
  const folders = page.locator('#folders'), pixels = page.locator('#pixels');
  const shot = name => capture(page, { name, output, hover: true });

  async function move(locator) {
    const [x, y, w, h] = await rect(locator);
    await page.mouse.move(x + Math.floor(w / 2), y + Math.floor(h / 2), { steps: 4 });
  }

  async function opened(...names) {
    assert.deepEqual(await page.locator('nav > details[open] > summary').allInnerTexts(), names, theme);
  }

  async function checkTick(image, button, checked, hot = false) {
    assert.equal(await button.getAttribute('aria-pressed'), String(checked));
    // Inspect the full 15x17 XP Explorer gutter to catch half-pixel offsets.
    const rows = ['......#', '.....##', '#...###', '##.###.', '#####..', '.###...', '..#....'];
    const item = await region(image, button);
    assert.equal(item.height, 17);
    for (let y = 0; y < 17; y++) {
      for (let x = 0; x < 15; x++) {
        const ink = checked && rows[y - 6]?.[x - 4] === '#';
        const expected = ink ? (hot ? white : 0) : (hot ? highlight : face);
        assert.equal(pixel(item, x, y), expected, `${theme} ${button} at ${x},${y}`);
      }
    }
  }

  await move(file);
  await opened();
  await page.mouse.down();
  await opened('File');
  await move(view);
  await opened('View');
  await move(help);
  await page.mouse.up();
  await opened('Help');
  await move(view);
  await opened('View');
  await move(folders);
  let image = await shot('checks-' + theme);
  await checkTick(image, folders, true, true);
  await checkTick(image, pixels, true);
  await view.click();
  await opened();

  // A single gesture can cross headings and select a command on release.
  await move(file);
  await page.mouse.down();
  await move(view);
  await move(folders);
  await page.mouse.up();
  await opened();
  assert(await page.locator('.win-tree').isHidden());
  assert.equal(await page.locator('#toggle').getAttribute('aria-pressed'), 'false');
  await view.click();
  await move(pixels);
  image = await shot();
  await checkTick(image, folders, false);
  await checkTick(image, pixels, true, true);
  await page.mouse.down();
  await page.mouse.up();
  await opened();
  await page.click('#toggle');
  assert(await page.locator('.win-tree').isVisible());
  await view.press('Enter');
  await opened('View');
  await move(pixels);
  image = await shot('checks-no-pixels-' + theme);
  await checkTick(image, folders, true);
  await checkTick(image, pixels, false, true);
  await pixels.press('Space');
  await opened();
  assert.equal(await page.locator('html[data-win-pixels]').count(), 1);

  await move(view);
  await page.mouse.down();
  await move(page.locator('nav button:disabled'));
  await page.mouse.up();
  await opened('View');
  await page.keyboard.press('Escape');
  await opened();
  assert.equal(await page.locator('nav summary:focus').innerText(), 'View');
  await move(file);
  await page.mouse.down();
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await opened();
  await file.click();
  await page.mouse.click(0, 0);
  await opened();
}

async function checkEdges(page, theme, output) {
  const { face } = palette(theme);
  // Menu separators have two adjacent strokes with no face-colored gap.
  for (const [button, rule, name] of [
    ['nav details:first-child summary', 'nav hr', 'menu-' + theme],
    ['[data-win-system-button]', '#system hr']
  ]) {
    await page.click(button);
    const bar = await region(await capture(page, { name, output }), page.locator(rule));
    assert.equal(bar.height, 2);
    if (name) assert(bar.width > 100);
    for (let x = 0; x < bar.width; x++) {
      assert.equal(pixel(bar, x, 0), gray);
      assert.equal(pixel(bar, x, 1), white);
    }
    await page.keyboard.press('Escape');
  }
  const image = await capture(page);
  const divider = await region(image, page.locator('.win-toolbar hr'));
  assert.deepEqual([divider.width, divider.height], [2, 18]);
  assert.equal(digest(divider).slice(0, 16), '50d3935921167296');
  for (const legend of await page.locator('fieldset > legend').all()) {
    const [x, y, w, h] = await rect(legend);
    for (const [offset, color] of [gray, white].entries()) {
      const line = y + Math.floor(h / 2) + offset;
      assert.equal(pixel(image, x - 1, line), color);
      assert.equal(pixel(image, x + w, line), color);
      for (const value of colors(crop(image, x, line, w, 1))) assert(value === face || value === 0, theme);
    }
  }
  // Include the intersection of the grip and the status pane border.
  const frame = await region(image, page.locator('main'));
  const corner = crop(frame, frame.width - 22, frame.height - 20, 22, 20);
  const expected = ['nt', '98'].includes(theme) ? 'ea2ba37e3c87d33d' : '53d5037d18ef3b6d';
  assert.equal(digest(corner).slice(0, 16), expected, theme);
}

async function checkSelection(page, theme, output) {
  const { face, highlight } = palette(theme);
  await page.click('[data-win-open=files]');
  const rows = page.locator('.win-report tbody tr');
  const selected = page.locator('tbody [aria-selected=true]');
  const indices = () => selected.evaluateAll(els => els.map(el => el.sectionRowIndex));
  await rows.nth(1).click();
  assert.deepEqual(await indices(), [1]);
  await rows.nth(3).click({ modifiers: ['Control'] });
  assert.deepEqual(await indices(), [1, 3]);
  await rows.nth(5).click({ modifiers: ['Shift'] });
  assert.deepEqual(await indices(), [3, 4, 5]);
  const image = await capture(page, { name: 'selection-' + theme, output });
  const row = await region(image, rows.nth(5));
  assert.equal(pixel(row, row.width - 4, 8), highlight);
  assert.equal(pixel(row, 1, 0), white ^ highlight);
  assert.equal(pixel(await region(image, rows.nth(1)), 1, 8), white);
  assert((await page.innerText('#status')).startsWith('3 '));
  await page.keyboard.press('Control+ArrowDown');
  assert.deepEqual(await indices(), [3, 4, 5]);
  assert(await rows.nth(6).evaluate(r => r === document.activeElement));
  await page.keyboard.press('Control+Space');
  assert.deepEqual(await indices(), [3, 4, 5, 6]);
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  assert.deepEqual(await indices(), [0, 1]);
  await page.keyboard.press('Control+a');
  const count = await rows.count();
  assert.equal((await indices()).length, count);
  await page.keyboard.press('End');
  assert.deepEqual(await indices(), [count - 1]);
  const report = page.locator('.win-report');
  assert(await report.evaluate(r => r.scrollTop + r.clientHeight === r.scrollHeight));
  await page.keyboard.press('PageUp');
  const [index] = await indices();
  assert(index > 0 && index < count - 1);
  await page.keyboard.press('Home');
  assert(await report.evaluate(r => r.scrollTop === 0));
  await page.keyboard.press('m');
  assert.equal(await page.locator('tr:focus td').first().innerText(), 'Menus');
  await page.locator('#toggle').focus();
  const faded = await region(await capture(page), selected);
  assert.equal(pixel(faded, 1, 8), face);
  await page.click('[data-win-open=controls]');
}

async function checkResize(page, output) {
  const frame = page.locator('main');
  const origin = await rect(frame);
  await page.click('[data-win-open=windows]');
  const child = page.locator('[data-win-page=windows] .win-resizable');
  const [cx, cy, cw, ch] = await rect(child);
  await page.mouse.move(cx + cw - 10, cy + ch - 10);
  await page.mouse.down();
  await page.mouse.move(cx + cw - 30, cy + ch + 5);
  await page.mouse.up();
  assert.deepEqual(await rect(child), [cx, cy, cw - 20, ch + 15]);
  assert.deepEqual(await rect(frame), origin);
  await page.click('[data-win-open=controls]');
  for (const side of ['se', 'n', 'e', 's', 'w', 'nw', 'sw', 'ne']) {
    const [x, y, w, h] = await rect(frame);
    const dx = side.includes('w') ? -4 : side.includes('e') ? 4 : 0;
    const dy = side.includes('n') ? -4 : side.includes('s') ? 4 : 0;
    // Use the grip itself in the lower right, clear of the outer edge.
    const inset = side === 'se' ? 10 : 2;
    const px = x + (dx > 0 ? w - inset : dx < 0 ? inset : Math.floor(w / 2));
    const py = y + (dy > 0 ? h - inset : dy < 0 ? inset : Math.floor(h / 2));
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dataset.winResize, [px, py]), side);
    await page.mouse.move(px, py);
    await page.mouse.down();
    await page.mouse.move(px + dx, py + dy, { steps: 2 });
    await page.mouse.up();
    assert.deepEqual(await rect(frame),
      [x + Math.min(dx, 0), y + Math.min(dy, 0), w + Math.abs(dx), h + Math.abs(dy)], side);
  }
  const sized = await rect(frame);
  const [x, y, w, h] = sized;
  assert.notDeepEqual(sized, origin);
  await capture(page, { name: 'resized', output });
  await page.click('#max');
  assert.equal(await page.locator('main > .win-resize:visible').count(), 0);
  await page.click('[data-win-system-button]');
  assert(await page.locator('[data-win-command=Size]').isDisabled());
  await page.keyboard.press('Escape');
  await page.click('#max');
  assert.deepEqual(await rect(frame), sized);
  await page.click('[data-win-system-button]');
  await page.click('[data-win-command=Size]');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('ArrowUp');
  assert.deepEqual(await rect(frame), [x, y, w - 1, h - 16]);
  await page.keyboard.press('Escape');
  assert.deepEqual(await rect(frame), sized);
  await page.mouse.move(x + w - 10, y + h - 10);
  await page.mouse.down();
  await page.mouse.move(x + 50, y + 60);
  assert.deepEqual((await rect(frame)).slice(2), [300, 210]);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual(await rect(frame), sized);
  await page.setViewportSize({ width: 375, height: 540 });
  await page.waitForFunction(() => document.querySelector('main').getBoundingClientRect().right <= innerWidth);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

export async function checkInteractions(page, output) {
  await page.goto('/examples/shell-gallery.html');
  for (const theme of themes) {
    await page.selectOption('#theme', theme);
    await checkCombo(page, theme);
    await checkMenus(page, theme, output);
    await checkKeyboard(page);
    await checkContext(page, theme, output);
    await checkReport(page);
    await checkEdges(page, theme, output);
    await checkSelection(page, theme, output);
    await checkShellViews(page, theme, output);
  }
  await checkResize(page, output);
  console.log('Passed combo boxes, menus, cursors, separators, legends, reports, icons in all four views, selection and resizing.');
}

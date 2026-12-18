import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { project } from '../tools/serve.mjs';

const assets = JSON.parse(readFileSync(join(project, 'assets.json'), 'utf8'));

export async function checkDocumentation(page, variant) {
  const examples = new Map();
  for (const name of ['README.md', 'docs/EXAMPLES.md']) {
    const guide = readFileSync(join(project, name), 'utf8');
    for (const [, html] of guide.matchAll(/^\x60{3}html\r?\n([\s\S]*?)^\x60{3}$/gm)) {
      const [, title] = html.match(/<title>(.*?)<\/title>/);
      assert(!examples.has(title), title);
      examples.set(title, html);
    }
  }
  const directory = variant === 'source' ? 'src' : 'dist';
  const demo = directory + '/demo.html';
  let html, allowed;
  const unexpected = [];
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (path === demo) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (!allowed.has(path)) {
      unexpected.push(path);
      return route.abort();
    }
    if (variant === 'minified') {
      const file = path.replace(/\.(css|js)$/, '.min.$1');
      return route.fulfill({ path: join(project, file) });
    }
    return route.continue();
  });

  async function load(title) {
    html = examples.get(title);
    assert(examples.delete(title), title);
    if (variant === 'source') {
      allowed = new Set([...assets.app, ...(title === 'Desktop' ? assets.desktop : [])]);
    } else {
      allowed = new Set(['dist/shell32.css', 'dist/shell32.js']);
      if (title === 'Desktop') allowed.add('dist/shell32-desktop.css');
    }
    await page.goto('/' + demo);
    assert.equal(await page.title(), title);
    assert.deepEqual(unexpected, []);
  }

  const dialog = page.locator('dialog:modal');
  const status = page.locator('[role=status]');

  await load('Display settings');
  const scale = page.getByLabel('Scale to fit');
  await scale.uncheck();
  await page.getByRole('button', { name: 'Reset' }).click();
  assert(await scale.isChecked());

  await load('Notes');
  await page.keyboard.press('Alt+h');
  await page.keyboard.press('a');
  await dialog.waitFor();
  await page.keyboard.press('Enter');
  await page.locator('dialog').waitFor({ state: 'detached' });
  await page.locator('.win-close').click();
  assert(await page.locator('body > textarea').isVisible());

  await load('Game canvas');
  await page.keyboard.press('Alt+v');
  await page.keyboard.press('a');
  const screen = page.locator('canvas');
  assert.equal((await screen.boundingBox()).width, 320);
  await screen.click({ position: { x: 20, y: 15 } });
  assert.equal(await status.innerText(), 'Pixel 20, 15');
  assert.equal(await screen.evaluate(el => el.getContext('2d').getImageData(20,15,1,1).data[0]), 255);

  await load('Confirm close');
  await page.getByRole('textbox', { name: 'Draft' }).fill('Keep this');
  await page.locator('.win-close').click();
  await dialog.getByText('Cancel').click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.locator('textarea').inputValue(), 'Keep this');
  await page.locator('.win-close').click();
  await dialog.getByText('Discard', { exact: true }).click();
  await page.getByText('Draft closed').waitFor();

  await load('Settings');
  await page.locator('.win-toolbar button').click();
  await dialog.getByRole('textbox', { name: 'Player' }).fill('   ');
  await dialog.getByText('OK').click();
  assert.equal(await dialog.getByRole('alert').innerText(), 'Enter a player name.');
  await dialog.getByRole('textbox', { name: 'Player' }).fill('Ada');
  await dialog.getByRole('tab', { name: 'Audio' }).click();
  await dialog.getByLabel('Volume').press('End');
  await dialog.getByText('Apply').click();
  await dialog.getByLabel('Volume').press('Home');
  await dialog.getByText('Cancel').click();
  assert((await page.locator('.win-client').innerText()).includes('Ada'));
  assert((await page.locator('.win-client').innerText()).includes('100%'));

  await load('Custom form');
  await page.locator('.win-toolbar button').click();
  await dialog.getByLabel('Seat').fill('2');
  await dialog.getByText('Join', { exact: true }).click();
  assert.equal(await dialog.getByRole('alert').innerText(), 'Solo has only one seat.');
  await dialog.getByRole('combobox').selectOption('Co-op');
  await dialog.getByText('Join', { exact: true }).click();
  await page.getByText('Co-op, seat 2').waitFor();

  await load('Session files');
  await page.locator('textarea').fill('Second draft');
  await page.locator('.win-toolbar button').last().click();
  await dialog.getByLabel('File name').fill('Second');
  await page.keyboard.press('Enter');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await status.innerText(), 'Second.txt');
  await page.keyboard.press('Alt+f');
  await page.keyboard.press('o');
  await dialog.getByRole('listbox').selectOption('Welcome.txt');
  await dialog.getByRole('button', { name: 'Open', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.locator('textarea').inputValue(), 'First draft');

  await load('Progress');
  await page.locator('.win-toolbar button').click();
  await dialog.getByText('Cancel').click();
  await page.getByText('Canceled').waitFor();
  await page.locator('.win-toolbar button').click();
  await page.getByText('Complete').waitFor({ timeout: 6000 });
  await page.locator('dialog').waitFor({ state: 'detached' });

  await load('Existing window');
  await page.keyboard.press('Alt+f');
  await page.keyboard.press('r');
  await dialog.getByLabel('Window title').fill('Room 2');
  await page.keyboard.press('Enter');
  const task = page.locator('footer button');
  await page.locator('.win-minimize').click();
  assert.equal(await task.innerText(), 'Room 2');
  assert(await page.locator('main').isHidden());
  await task.click({ button: 'right' });
  await page.locator('.win-context [data-win-command=Restore]').click();
  assert(await page.locator('main').isVisible());

  await load('Reports and tabs');
  const rows = page.locator('tbody tr');
  await rows.first().click();
  await rows.last().click({ modifiers: ['Shift'] });
  assert.equal(await status.innerText(), '2 selected');
  await page.keyboard.press('Enter');
  assert.equal(await status.innerText(), 'Opening Echo');
  await page.getByRole('tab', { name: 'Games' }).press('ArrowRight');
  assert(await page.locator('#help').isVisible());

  await load('Desktop');
  await page.locator('.win-icon').dblclick();
  assert.equal(await page.locator('.win-title').innerText(), 'Note 1');
  await page.locator('.win-close').click();
  await page.locator('.win-start').click();
  await page.locator('.win-start-menu button').click();
  assert.equal(await page.locator('.win-title').innerText(), 'Note 2');

  assert.deepEqual([...examples.keys()], []);
  assert.deepEqual(unexpected, []);
  const names = await page.evaluate(async () => {
    const api = await import('./shell32.js');
    return Object.keys(api).filter(name => typeof api[name] === 'function');
  });
  console.log('Passed all documented examples with ' + variant + ' files (' + names.length + ' exports).');
  return names;
}

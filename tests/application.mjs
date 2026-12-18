import assert from 'node:assert/strict';

export async function checkApplication(page) {
  await page.goto('/examples/');
  await page.waitForSelector('.win-app canvas');
  const dialog = page.locator('dialog:modal').last();
  const canvas = page.locator('canvas');
  const focus = () => page.evaluate(() => document.activeElement.tagName);

  assert.equal(await focus(), 'CANVAS');
  await canvas.evaluate(c => { window.released = []; c.addEventListener('keyup', e => released.push(e.key)) });
  assert.equal((await canvas.boundingBox()).width, 640);
  await page.locator('.win-maximize').click();
  assert.equal(await focus(), 'CANVAS');
  await page.locator('.win-minimize').click();
  assert(await canvas.isHidden());
  await page.locator('[data-win-minimized] .win-restore').click();
  assert.equal(await page.locator('[data-win-maximized]').count(), 1);
  assert.equal(await focus(), 'CANVAS');
  await page.locator('.win-restore').click();
  assert.equal((await canvas.boundingBox()).width, 640);
  await page.keyboard.press('Alt+f');
  assert(await page.locator('[data-win-status-hint]').isVisible());
  await page.keyboard.press('s');
  await dialog.locator('input').fill('Example');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog', { state: 'detached' });
  assert((await page.locator('[role=status]').innerText()).includes('Example.bmp'));
  await page.keyboard.press('Control+s');
  await dialog.locator('input').press('Enter');
  await page.waitForSelector('dialog:modal + dialog:modal');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.win-feedback:not(:empty)');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog', { state: 'detached' });
  assert.equal(await focus(), 'CANVAS');
  await page.keyboard.press('Control+o');
  assert.equal(await dialog.locator('option').count(), 2);
  await dialog.locator('select').press('Enter');
  await page.waitForSelector('dialog', { state: 'detached' });
  await page.keyboard.press('Alt+v');
  await page.keyboard.press('p');
  await dialog.locator('[name=size]').fill('4');
  await dialog.getByText('Apply').click();
  assert(await dialog.getByRole('button', { name: 'Apply' }).isDisabled());
  await dialog.getByRole('tab', { name: 'View' }).click();
  assert.equal(await page.locator('.win-app[data-win-inactive]').count(), 1);
  await dialog.getByLabel('Actual size').check();
  await dialog.getByText('OK').click();
  await page.waitForSelector('dialog', { state: 'detached' });
  assert.equal((await canvas.boundingBox()).width, 320);
  assert.equal(await focus(), 'CANVAS');
  assert(!await page.evaluate("released.some(key => ['s','p','Enter','Escape'].includes(key))"));
  await page.keyboard.press('F11');
  await page.waitForFunction('!!document.fullscreenElement');
  await page.keyboard.press('F11');
  await page.waitForFunction('!document.fullscreenElement');
  await page.locator('.win-toolbar button').first().hover();
  await page.waitForSelector('[role=tooltip]');
  await page.keyboard.press('Escape');
  assert(!await page.locator('[role=tooltip]').count());
  await page.locator('.win-close').click();
  assert(!await page.locator('.win-host').count());

  await page.evaluate(async () => {
    const { createWindow, mountShell } = await import('../src/shell32.js');
    const surface = document.createElement('canvas');
    surface.width = 160;
    surface.height = 100;
    document.body.append(surface);
    window.calls = [];
    window.allowClose = false;
    window.app = createWindow({
      title:'Viewer', content:surface, width:400, height:300, scaling:'integer',
      onMenuChange:open => calls.push(open),
      onClose:() => allowClose
    });
    const command = { label:'Rock && &Roll', checked:() => calls.includes('run'),
      run:() => calls.push('run'), shortcut:'Ctrl+K' };
    app.setMenu([{ label:'&File', children:[command] }]);
    app.setToolbar([command]);
    window.mount = mountShell;
  });
  assert.equal((await canvas.boundingBox()).width, 320);
  await page.keyboard.press('Alt+f');
  assert((await page.locator('.items button').innerText()).includes('Rock & Roll'));
  await page.keyboard.press('r');
  assert.deepEqual(await page.evaluate('calls'), [true, 'run', false]);
  assert.equal(await page.locator('.win-toolbar button').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Control+k');
  assert.deepEqual(await page.evaluate('calls'), [true, 'run', false, 'run']);
  await page.evaluate("app.setScaling('fit')");
  assert.equal((await canvas.boundingBox()).width, 400);
  await page.evaluate("app.setScaling('native')");
  assert.equal((await canvas.boundingBox()).width, 160);
  await page.evaluate(() => { window.answer = app.dialogs.prompt('Name', { value:'Alice' }) });
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate('answer'), 'Alice');
  await page.evaluate(() => { window.answer = app.dialogs.error('Bad file') });
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate('answer'), true);
  await page.evaluate(() => {
    const field = document.createElement('input');
    field.name = 'width';
    window.commits = [];
    window.sheet = app.dialogs.properties({
      initial:99, pages:[{ label:'Size', content:field }],
      onApply(values, page) {
        if (!values.get('width')) throw Error('Width is required');
        commits.push([values.get('width'), page]);
      }
    });
  });
  await dialog.getByText('OK', { exact: true }).click();
  assert.equal(await dialog.getByRole('alert').innerText(), 'Width is required');
  await dialog.locator('input').fill('42');
  await dialog.getByText('Apply').click();
  await dialog.getByText('OK', { exact: true }).click();
  assert.equal(await page.evaluate('sheet.then(result => result.page)'), 0);
  assert.deepEqual(await page.evaluate('commits'), [['42', 0]]);
  await page.evaluate(() => { window.job = app.dialogs.progress(); job.update(42, 'Working') });
  assert.equal(await page.locator('progress').evaluate(el => el.value), 42);
  await page.keyboard.press('Escape');
  await page.waitForFunction('job.signal.aborted');
  await page.evaluate(() => { window.job = app.dialogs.progress({cancel:false}) });
  await page.keyboard.press('Escape');
  assert(await dialog.isVisible());
  await page.evaluate("job.close()");
  await page.waitForSelector('dialog', { state: 'detached' });
  assert(!await page.evaluate('job.signal.aborted'));
  await page.evaluate("app.close()");
  assert.equal(await page.evaluate("app.state"), 'normal');
  await page.evaluate(() => { window.pending = app.dialogs.confirm('Continue?'); allowClose = true; app.close() });
  assert.equal(await page.evaluate("pending"), false);
  assert.equal(await page.evaluate("app.state"), 'closed');
  assert(await canvas.evaluate(el => el.parentElement === document.body && !el.hasAttribute('tabindex')));

  await page.evaluate(() => {
    document.body.innerHTML = '<input id="outside"><div class="shell32"><section class="win-window win-resizable"><nav class="win-menu-bar"></nav><input id="inside"></section></div>';
    const root = document.querySelector('.shell32');
    window.shell = mount(root);
    if (mount(root) !== shell) throw Error('Repeated mount');
    document.querySelector('nav').innerHTML = '<details><summary>File</summary><div class="items"><button>Test</button></div></details>';
    shell.refresh();
  });
  assert.equal(await page.locator('[data-win-resize]').count(), 8);
  await page.locator('#outside').press('F10');
  assert.equal(await focus(), 'INPUT');
  await page.locator('#inside').press('F10');
  assert.equal(await focus(), 'SUMMARY');
  await page.evaluate("document.querySelector('nav').style.cssText='position:fixed;right:0;bottom:0'");
  await page.keyboard.press('ArrowDown');
  const rect = await page.locator('.items').boundingBox();
  assert(rect.x + rect.width <= 900 && rect.y + rect.height <= 540);
  await page.evaluate('shell.destroy()');
  assert.equal(await page.locator('[data-win-resize]').count(), 0);
  await page.locator('#inside').press('F10');
  assert.equal(await focus(), 'INPUT');
  console.log('Passed windows, canvas scaling, focus, dialogs, commands, hints and teardown.');
}

# Shell32.js examples

[Quick start](../README.md) · [API reference](API.md) · [Themes](VISUALS.md)

Save an example as `demo.html` beside `shell32.css` and `shell32.js` from [dist](../dist/). Desktop also needs `shell32-desktop.css`. From the repository root, run `npm start -- path/to/that/folder` and open [demo.html](http://127.0.0.1:8096/demo.html). For HTML alone, see the [CSS guide](CSS.md).

- [Game canvas](#game-canvas) — resize a low-resolution surface, map clicks and toggle fullscreen
- [Confirm close](#confirm-close) — wait for a decision before discarding edits
- [Settings](#settings) — validate fields on two pages and apply changes
- [Custom form](#custom-form) — return typed values after validation
- [Session files](#session-files) — use one command from the menu and toolbar
- [Progress](#progress) — stop work on cancellation
- [Existing window](#existing-window) — wire a custom caption, task button and context menu
- [Reports and tabs](#reports-and-tabs) — select rows and handle activation
- [Desktop](#desktop) — launch the same action from an icon and Start

## Game canvas

Click to draw. The 320 × 200 buffer stays fixed. Use the displayed rectangle to map pointer coordinates after scaling or scrolling.

```html
<!doctype html>
<meta charset="utf-8">
<title>Game canvas</title>
<link rel="stylesheet" href="./shell32.css">
<script type="module">
  import { createWindow } from './shell32.js';

  const screen = document.createElement('canvas');
  screen.width = 320;
  screen.height = 200;
  screen.setAttribute('aria-label', 'Drawing surface');
  const paint = screen.getContext('2d');
  paint.fillStyle = '#102440';
  paint.fillRect(0, 0, screen.width, screen.height);
  paint.fillStyle = '#ffd56b';

  let mode = 'integer';
  const app = createWindow({
    title: 'Game canvas', content: screen, theme: 'server-2003',
    width: 640, height: 400, scaling: mode, status: 'Click to draw'
  });
  const choices = [['native', '&Actual size'], ['fit', '&Fit'], ['integer', '&Integer']];
  const sizes = choices.map(([value, label]) => ({
    label, radio: true, checked: () => mode === value,
    run() {
      mode = value;
      app.setScaling(mode);
    }
  }));
  const fullscreen = {
    label: 'Full &screen', shortcut: 'F11',
    enabled: () => document.fullscreenEnabled,
    checked: () => document.fullscreenElement === app.root,
    async run() {
      try {
        await app.fullscreen();
      } catch (error) {
        app.setStatus(error.message);
      }
    }
  };
  app.setMenu([{ label: '&View', children: [...sizes, null, fullscreen] }],
    { returnFocus: screen });

  screen.addEventListener('pointerdown', event => {
    const rect = screen.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) * screen.width / rect.width);
    const y = Math.floor((event.clientY - rect.top) * screen.height / rect.height);
    paint.fillRect(x - 2, y - 2, 5, 5);
    app.setStatus('Pixel ' + x + ', ' + y);
  }, { signal: app.signal });
</script>
```

Set `accelerators: false` beside `returnFocus` to handle shortcuts in the game. Use `onMenuChange(open)` to pause input while a menu is open. Commands start before the menu closes.

## Confirm close

Click Close. Cancel keeps your edits. Discard destroys the window. Return `false` immediately from `onClose` while awaiting confirmation.

```html
<!doctype html>
<meta charset="utf-8">
<title>Confirm close</title>
<link rel="stylesheet" href="./shell32.css">
<p role="status">Editing a draft</p>
<script type="module">
  import { createWindow } from './shell32.js';

  const draft = document.createElement('textarea');
  draft.className = 'win-edit';
  draft.setAttribute('aria-label', 'Draft');
  draft.style.cssText = 'width:100%;height:100%;box-sizing:border-box';
  const app = createWindow({
    title: 'Draft', content: draft, width: 360, height: 140, status: null,
    onClose() {
      if (!draft.value) return;
      app.dialogs.confirm('Discard this draft?', { ok: 'Discard' }).then(discard => {
        if (discard) app.destroy();
      });
      return false;
    }
  });
  app.signal.addEventListener('abort', () => {
    document.querySelector('p').textContent = 'Draft closed';
  });
</script>
```

## Settings

Apply commits both tabs. Cancel keeps the last applied values. Try entering only spaces for the name.

```html
<!doctype html>
<meta charset="utf-8">
<title>Settings</title>
<link rel="stylesheet" href="./shell32.css">
<script type="module">
  import { createWindow } from './shell32.js';

  const settings = { name: 'Guest', volume: 50 };
  const preview = document.createElement('p');
  function render() {
    preview.textContent = settings.name + ' — volume ' + settings.volume + '%';
  }
  function edit() {
    const player = document.createElement('label');
    player.innerHTML = 'Player <input class="win-edit" name="player" required>';
    player.querySelector('input').value = settings.name;
    const audio = document.createElement('label');
    audio.innerHTML = 'Volume <input class="win-range" type="range" name="volume" min="0" max="100">';
    audio.querySelector('input').value = settings.volume;
    return app.dialogs.properties({
      title: 'Properties',
      pages: [{ label: 'Player', content: player }, { label: 'Audio', content: audio }],
      onApply(values) {
        const name = values.get('player').trim();
        if (!name) throw new Error('Enter a player name.');
        settings.name = name;
        settings.volume = Number(values.get('volume'));
        render();
      }
    });
  }
  const app = createWindow({
    title: 'Settings', content: preview, width: 360, height: 100,
    toolbar: [{ label: '&Properties...', run: edit }]
  });
  render();
</script>
```

## Custom form

The browser checks the seat number. The submit handler checks the room limit. Try seat 2 in Solo.

```html
<!doctype html>
<meta charset="utf-8">
<title>Custom form</title>
<link rel="stylesheet" href="./shell32.css">
<template id="fields">
  <div>
    <label class="win-field">Room
      <span class="win-combo"><select name="room"><option>Solo</option><option>Co-op</option></select></span>
    </label>
    <label class="win-field">Seat
      <input class="win-edit" name="seat" type="number" min="1" max="2" value="1" required>
    </label>
  </div>
</template>
<script type="module">
  import { createWindow } from './shell32.js';

  async function join() {
    const fields = document.querySelector('#fields').content.cloneNode(true);
    const result = await app.dialogs.form({
      title: 'Join room', body: fields, ok: 'Join',
      submit(form) {
        const values = new FormData(form);
        const room = values.get('room');
        const seat = Number(values.get('seat'));
        if (room === 'Solo' && seat !== 1) throw new Error('Solo has only one seat.');
        return { room, seat };
      }
    });
    if (result) app.setStatus(result.room + ', seat ' + result.seat);
  }
  const app = createWindow({
    title: 'Lobby', width: 320, height: 80, status: 'Choose a room',
    toolbar: [{ label: '&Join...', run: join }]
  });
</script>
```

## Session files

Save `Second` to create `Second.txt`, then open `Welcome.txt`. Replace the in-memory map with your own storage.

```html
<!doctype html>
<meta charset="utf-8">
<title>Session files</title>
<link rel="stylesheet" href="./shell32.css">
<script type="module">
  import { createWindow } from './shell32.js';

  const files = new Map([['Welcome.txt', 'First draft']]);
  const editor = document.createElement('textarea');
  editor.className = 'win-edit';
  editor.setAttribute('aria-label', 'Text');
  editor.style.cssText = 'width:100%;height:100%;box-sizing:border-box';
  let current = 'Welcome.txt';
  editor.value = files.get(current);

  async function choose(save) {
    const options = { files: [...files.keys()], extensions: ['.txt'] };
    const name = save
      ? await app.dialogs.saveFile({ ...options, name: current })
      : await app.dialogs.openFile(options);
    if (name === null) return;
    if (save) files.set(name, editor.value);
    else editor.value = files.get(name);
    current = name;
    app.setStatus(current);
  }
  const commands = [
    { label: '&Open...', icon: 'win-folder', run: () => choose(false) },
    { label: '&Save As...', icon: 'win-document', run: () => choose(true) }
  ];
  const app = createWindow({
    title: 'Session files', content: editor, width: 400, height: 160,
    status: current, toolbar: commands, menu: [{ label: '&File', children: commands }]
  });
</script>
```

## Progress

Start the timer, then cancel it. For real work, pass `job.signal` to the operation and call `job.close()` on completion.

```html
<!doctype html>
<meta charset="utf-8">
<title>Progress</title>
<link rel="stylesheet" href="./shell32.css">
<script type="module">
  import { createWindow } from './shell32.js';

  async function start() {
    const job = app.dialogs.progress({ title: 'Index', message: 'Starting', max: 10 });
    let step = 0;
    job.signal.addEventListener('abort', () => {
      if (!app.signal.aborted) app.setStatus('Canceled');
    }, { once: true });
    const timer = setInterval(() => {
      step += 1;
      job.update(step, 'Item ' + step + ' of 10');
      if (step === 10) {
        app.setStatus('Complete');
        job.close();
      }
    }, 250);
    await job.done;
    clearInterval(timer);
  }
  const app = createWindow({
    title: 'Progress', width: 320, height: 80, status: 'Ready',
    toolbar: [{ label: '&Start', run: start }]
  });
</script>
```

## Existing window

Try **File → Rename**, minimize, then right-click the task button. The caption and taskbar share one set of commands.

```html
<!doctype html>
<html class="shell32" data-win-theme="me" data-win-pixels>
<meta charset="utf-8">
<title>Existing window</title>
<link rel="stylesheet" href="./shell32.css">
<style>
  main { width: min(400px, 100%); min-height: 120px; --win-bottom-inset: 28px }
  main[data-win-maximized] { position: fixed; inset: 0 0 28px; width: auto }
  footer { position: fixed; inset: auto 0 0 }
</style>
<main class="win-window win-resizable" data-win-draggable>
  <header class="win-caption" tabindex="0" data-win-drag-handle>
    <button class="win-system-button" data-win-system-button aria-label="Window menu"
      aria-haspopup="menu" aria-controls="system" aria-expanded="false"><i class="win-computer"></i></button>
    <div id="system" class="win-system-menu" data-win-system-menu role="menu" tabindex="-1" hidden></div>
    <span class="win-title">Lobby</span>
    <div class="win-window-controls">
      <button class="win-minimize" aria-label="Minimize"></button>
      <button class="win-maximize" aria-label="Maximize"></button>
      <button class="win-close" aria-label="Close"></button>
    </div>
  </header>
  <nav class="win-menu-bar" aria-label="Lobby menu"></nav>
  <p>Choose File to rename this window.</p>
</main>
<footer class="win-taskbar"><button class="win-button" aria-pressed="true">Lobby</button></footer>
<script type="module">
  import { mountShell, bindWindow, createDialogs, bindContextMenu, windowMenuItems } from './shell32.js';

  const shell = mountShell(document.documentElement);
  const frame = document.querySelector('main');
  const caption = frame.querySelector('header');
  const task = document.querySelector('footer button');
  const controller = bindWindow(frame, { task, focusTarget: caption }, shell.signal);
  const dialogs = createDialogs(frame, caption, shell.signal);
  const bar = shell.menu(frame.querySelector('nav'));
  async function rename() {
    const name = await dialogs.prompt('Window title', { value: task.textContent, required: true });
    if (name !== null) {
      task.textContent = name;
      frame.querySelector('.win-title').textContent = name;
    }
  }
  bar.setMenu([{ label: '&File', children: [
    { label: '&Rename...', run: rename }, null, { label: '&Close', run: controller.close }
  ] }]);
  bindContextMenu(document.documentElement, target => {
    if (task.contains(target)) return windowMenuItems(controller.getCommands());
  }, shell.signal);
  frame.addEventListener('win-close', () => {
    task.remove();
    shell.destroy();
  }, { once: true });
  caption.focus();
</script>
</html>
```

## Reports and tabs

Shift+click to extend a selection, then press Enter. The report emits `win-activate`. Your handler decides what to open.

```html
<!doctype html>
<meta charset="utf-8">
<title>Reports and tabs</title>
<link rel="stylesheet" href="./shell32.css">
<main class="shell32">
  <div class="win-window">
    <div class="win-tab-list" role="tablist" aria-label="Sessions">
      <button id="list" class="win-tab" role="tab" aria-selected="true" aria-controls="games">Games</button>
      <button id="info" class="win-tab" role="tab" aria-controls="help">Help</button>
    </div>
    <div id="games" class="win-tab-panel" role="tabpanel" aria-labelledby="list">
      <div class="win-report" data-win-selectable="multiple">
        <table aria-label="Saved sessions">
          <thead><tr><th>Name</th><th>Turn</th></tr></thead>
          <tbody>
            <tr><td>Delta</td><td>4</td></tr>
            <tr><td>Echo</td><td>7</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <div id="help" class="win-tab-panel" role="tabpanel" aria-labelledby="info" hidden>
      Select a game and press Enter.
    </div>
    <footer class="win-status"><span role="status">Ready</span></footer>
  </div>
</main>
<script type="module">
  import { mountShell, bindTabs } from './shell32.js';

  const shell = mountShell(document.querySelector('main'));
  bindTabs(document.querySelector('[role=tablist]'), shell.signal);
  const report = document.querySelector('.win-report');
  const status = document.querySelector('[role=status]');
  report.addEventListener('change', () => {
    const selected = report.querySelectorAll('tr[aria-selected=true]');
    status.textContent = selected.length + ' selected';
  }, { signal: shell.signal });
  report.addEventListener('win-activate', event => {
    status.textContent = 'Opening ' + event.target.cells[0].textContent;
  }, { signal: shell.signal });
</script>
```

## Desktop

Double-click the icon or choose **Start → New note**. Both run `newNote`.

```html
<!doctype html>
<html class="shell32" data-win-theme="98" data-win-pixels>
<meta charset="utf-8">
<title>Desktop</title>
<link rel="stylesheet" href="./shell32.css">
<link rel="stylesheet" href="./shell32-desktop.css">
<style>
  body { background: var(--win-desktop) }
  footer { position: fixed; inset: auto 0 0 }
</style>
<div class="win-desktop" aria-label="Desktop">
  <div class="win-icon"><i class="win-large-text"></i><span>New note</span></div>
</div>
<footer class="win-taskbar">
  <button class="win-button win-start"><i></i>Start</button>
</footer>
<script type="module">
  import { createWindow, mountShell, bindDesktop, bindStartMenu } from './shell32.js';

  const shell = mountShell(document.documentElement);
  const desktop = document.querySelector('.win-desktop');
  const start = document.querySelector('.win-start');
  let count = 0;
  function newNote() {
    const note = document.createElement('textarea');
    note.className = 'win-edit';
    note.setAttribute('aria-label', 'Note text');
    note.style.cssText = 'width:100%;height:100%;box-sizing:border-box';
    createWindow({ title: 'Note ' + ++count, content: note, width: 320, height: 160 });
  }
  bindDesktop(desktop, shell.signal);
  desktop.addEventListener('win-activate', newNote, { signal: shell.signal });
  bindStartMenu(start, () => ({
    edition: '98',
    items: [{ label: '&New note', icon: 'win-document', run: newNote }]
  }), shell.signal);
</script>
</html>
```

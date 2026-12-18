import { listeners, emit, focusVisible } from './win-events.js';
import { mountShell } from './win-mount.js';
import { bindWindowMenu } from './win-menu.js';
import { commandButton, syncCommand } from './win-popup.js';
import { bindCanvas, checkScaling } from './win-canvas.js';
import { createDialogs } from './win-dialogs.js';

let nextId = 0;
let layer = 0;

// This controller also works on hand-authored frames, including Widget Explorer.
export function bindWindow(frame, { focusTarget, task, onClose, onStateChange } = {}, signal) {
  const on = listeners(signal);
  const caption = frame.querySelector(':scope > .win-caption');
  const minimizeButton = caption.querySelector('.win-minimize');
  const maximizeButton = caption.querySelector('.win-maximize');
  const closeButton = caption.querySelector('.win-close');
  let previous = maximizeButton?.checked ? 'maximized' : 'normal';
  let state = minimizeButton?.checked ? 'minimized' : previous;

  function updateButton(button, command) {
    if (!button) return;
    if (button.type === 'checkbox') {
      button.checked = command === 'Restore';
      return;
    }
    button.classList.remove('win-minimize', 'win-maximize', 'win-restore');
    button.classList.add('win-' + command.toLowerCase());
    button.setAttribute('aria-label', command);
  }
  function sync() {
    const minimized = state === 'minimized';
    const maximized = state === 'maximized';
    frame.toggleAttribute('data-win-maximized', maximized);
    frame.toggleAttribute('data-win-minimized', minimized);
    if (task) {
      frame.hidden = minimized;
      task.setAttribute('aria-pressed', !minimized);
    }
    updateButton(maximizeButton, maximized ? 'Restore' : 'Maximize');
    updateButton(minimizeButton, minimized && !task ? 'Restore' : 'Minimize');
  }
  function change(next) {
    if (next === state) return;
    if (next === 'minimized') previous = state;
    state = next;
    sync();
    onStateChange?.(state);
    emit(frame, 'win-state', { state });
    if (state === 'minimized') focusVisible(task, minimizeButton);
    else focusVisible(focusTarget, caption);
  }
  const minimize = () => change('minimized');
  const maximize = () => change('maximized');
  const restore = () => change(state === 'minimized' ? previous : 'normal');
  const toggleMaximize = () => state === 'maximized' ? restore() : maximize();

  function close() {
    if (closeButton?.disabled || !frame.dispatchEvent(new Event('win-before-close', { cancelable:true }))) return;
    if (onClose?.() === false) return;
    frame.hidden = true;
    emit(frame, 'win-close');
  }
  function getCommands() {
    const normal = state === 'normal';
    const commands = {
      Restore:normal ? null : restore,
      Move:normal && frame.hasAttribute('data-win-draggable') ? () => frame.dispatchEvent(new Event('win-move')) : null
    };
    if (frame.classList.contains('win-resizable')) {
      commands.Size = normal ? () => frame.dispatchEvent(new Event('win-size')) : null;
    }
    if (minimizeButton) commands.Minimize = state === 'minimized' ? null : minimize;
    if (maximizeButton) commands.Maximize = state === 'maximized' ? null : maximize;
    if (closeButton) commands.Close = closeButton.disabled ? null : close;
    return commands;
  }
  if (state !== 'normal') sync();
  // Hand native switches back to CSS without leaving controller flags behind.
  if (minimizeButton?.type === 'checkbox' || maximizeButton?.type === 'checkbox') {
    signal?.addEventListener('abort', () => {
      if (minimizeButton?.type === 'checkbox') {
        minimizeButton.checked = state === 'minimized';
        frame.removeAttribute('data-win-minimized');
        if (task && state === 'minimized') frame.hidden = false;
      }
      if (maximizeButton?.type === 'checkbox') {
        maximizeButton.checked = (state === 'minimized' ? previous : state) === 'maximized';
        frame.removeAttribute('data-win-maximized');
      }
    }, { once:true });
  }
  const toggleMinimize = () => state === 'minimized' ? restore() : minimize();
  if (task) on(task, 'click', toggleMinimize);
  if (minimizeButton) on(minimizeButton, 'click', toggleMinimize);
  if (maximizeButton) on(maximizeButton, 'click', toggleMaximize);
  if (closeButton) on(closeButton, 'click', close);
  if (caption.querySelector('[data-win-system-button]')) {
    bindWindowMenu(frame, { getCommands, toggleMaximize }, signal);
  }
  return { minimize, maximize, restore, close, getCommands, get state() { return state; } };
}

export function createWindow({
  title = 'Application', content, parent = document.body, focusTarget = content,
  width = 640, height = 480, theme = '98', pixels = true, resizable = true,
  scaling = 'fit', onResize, onClose, onStateChange, onMenuChange, menu = [], toolbar = [], status = ''
} = {}) {
  if (content?.tagName === 'CANVAS') checkScaling(scaling);
  const doc = parent.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'shell32 win-host';
  root.dataset.winTheme = theme;
  root.toggleAttribute('data-win-pixels', pixels);
  const menuId = 'win-system-' + ++nextId;
  root.innerHTML = `
    <section class="win-window win-app" data-win-draggable>
      <header class="win-caption" data-win-drag-handle tabindex="0">
        <button type="button" class="win-system-button" data-win-system-button aria-label="Window menu"
          aria-haspopup="menu" aria-expanded="false" aria-controls="${menuId}"><i class="win-computer"></i></button>
        <div class="win-system-menu" id="${menuId}" data-win-system-menu role="menu" tabindex="-1" hidden></div>
        <span class="win-title"></span>
        <div class="win-window-controls">
          <button type="button" class="win-minimize" aria-label="Minimize"></button>
          <button type="button" class="win-maximize" aria-label="Maximize"></button>
          <button type="button" class="win-close" aria-label="Close"></button>
        </div>
      </header>
      <nav class="win-menu-bar" aria-label="Application menu" hidden></nav>
      <div class="win-toolbar" role="toolbar" hidden></div>
      <div class="win-client" tabindex="-1"></div>
      <footer class="win-status" hidden><span><span data-win-status-hint hidden></span><span role="status"></span></span></footer>
    </section>`;
  const frame = root.firstElementChild;
  const find = selector => frame.querySelector(selector);
  const bar = find('nav');
  const tools = find('.win-toolbar');
  const client = find('.win-client');
  const footer = find('footer');
  frame.classList.toggle('win-resizable', resizable);
  footer.classList.toggle('win-grip', resizable);
  frame.style.setProperty('--client-width', width + 'px');
  frame.style.setProperty('--client-height', height + 'px');
  find('.win-title').textContent = title;
  frame.setAttribute('aria-label', title);
  const origin = content?.parentNode;
  const sibling = content?.nextSibling;
  const needsTabIndex = content?.tagName === 'CANVAS' && !content.hasAttribute('tabindex');
  if (needsTabIndex) content.tabIndex = 0;
  if (content) client.append(content);
  parent.append(root);
  const shell = mountShell(root);
  const { signal } = shell;
  const on = listeners(signal);
  const menuBar = shell.menu(bar);
  const target = focusTarget?.matches('[tabindex],input,textarea,select,button,a[href],[contenteditable]') ? focusTarget : client;
  const controller = bindWindow(frame, { focusTarget:target, onStateChange, onClose }, signal);
  const dialogs = createDialogs(frame, target, signal);
  const canvas = content?.tagName === 'CANVAS' ? bindCanvas(content, { scaling, onResize }) : null;

  function activate() {
    if (!frame.hasAttribute('data-win-inactive') && root.style.zIndex) return;
    root.style.zIndex = ++layer;
    frame.removeAttribute('data-win-inactive');
  }
  function track(event) {
    if (!root.contains(event.target)) frame.setAttribute('data-win-inactive', '');
    else if (!root.querySelector('dialog:modal')) activate();
  }
  on(doc, 'pointerdown', track, true);
  on(doc, 'focusin', track, true);
  on(bar, 'win-menu', event => onMenuChange?.(event.detail.open));
  on(frame, 'win-close', destroy);
  on(frame, 'win-state', () => menuBar.close());
  on(doc, 'fullscreenchange', refresh);
  function refresh() {
    menuBar.refresh();
    for (const button of tools.querySelectorAll('button')) syncCommand(button);
  }
  function setToolbar(items) {
    tools.replaceChildren(...items.map(item => item
      ? commandButton(doc, item, () => focusVisible(target, client), true)
      : doc.createElement('hr')));
    tools.hidden = !items.length;
  }
  function setStatus(text) {
    footer.hidden = text == null;
    footer.querySelector('[role=status]').textContent = text ?? '';
  }
  // After the command runs, mirror any changed checkmarks on both surfaces.
  on(frame, 'click', event => {
    if (event.target.closest('.win-toolbar button,.win-menu-bar button')) refresh();
  });
  function destroy() {
    if (signal.aborted) return;
    canvas?.destroy();
    shell.destroy();
    if (content && client.contains(content)) {
      if (needsTabIndex) content.removeAttribute('tabindex');
      if (origin) origin.insertBefore(content, sibling?.parentNode === origin ? sibling : null);
      else content.remove();
    }
    root.remove();
  }
  async function fullscreen() {
    if (controller.state === 'minimized') controller.restore();
    if (doc.fullscreenElement === root) await doc.exitFullscreen();
    else await root.requestFullscreen();
    focusVisible(target, client);
  }
  menuBar.setMenu(menu);
  setToolbar(toolbar);
  setStatus(status);
  activate();
  focusVisible(target, client);
  return {
    frame, root, client, dialogs, signal, setMenu:menuBar.setMenu, setToolbar, setStatus, refresh,
    setScaling:canvas?.setScaling, fullscreen, destroy,
    minimize:controller.minimize, maximize:controller.maximize, restore:controller.restore, close:controller.close,
    get state() { return signal.aborted ? 'closed' : controller.state; }
  };
}

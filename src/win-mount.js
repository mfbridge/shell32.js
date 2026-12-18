import { enableWindowDrag } from './win-drag.js';
import { bindPixelRendering } from './win-pixels.js';
import { bindReport } from './win-report.js';
import { bindMenuBar } from './win-menu.js';
import { bindHints } from './win-hints.js';
import { listeners } from './win-events.js';

const shells = new WeakMap();

// A command may close a dialog or menu on keydown. Don't send the matching
// keyup to the game canvas that just regained focus.
function guardKeyReleases(root, signal) {
  const on = listeners(signal);
  const held = new Set();
  on(root, 'keydown', event => {
    if (event.repeat) return;
    const key = event.code || event.key;
    if (event.target.closest('dialog,.win-menu-bar,.win-context,.win-caption,.win-toolbar')) held.add(key);
    else held.delete(key);
  }, true);
  on(root, 'keyup', event => {
    if (held.delete(event.code || event.key) && event.target.matches('canvas')) {
      event.stopPropagation();
    }
  }, true);
  on(root.ownerDocument.defaultView, 'blur', () => held.clear());
}

// Give each widget a lifetime so refreshing a dynamic shell can also release
// detached widgets, including their document-level keyboard handlers.
export function mountShell(root) {
  if (shells.has(root)) return shells.get(root);
  if (!root.matches('.shell32')) throw new TypeError('Expected a .shell32 root');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const widgets = new Map();
  const owned = node => node.closest('.shell32') === root;
  const find = selector => [...root.querySelectorAll(selector)].filter(owned);
  const refreshPixels = bindPixelRendering(root, signal);
  bindHints(root, signal);
  guardKeyReleases(root, signal);

  function openPage(name) {
    const pages = find('[data-win-page]');
    const active = pages.find(page => page.dataset.winPage === name);
    if (!active) return false;
    for (const page of pages) page.hidden = page !== active;
    for (const link of find('button[data-win-open]')) {
      if (link.dataset.winOpen === name) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    root.dataset.winPageType = active.dataset.winType || 'window';
    return true;
  }

  function refresh() {
    if (signal.aborted) return;
    const next = new Map();
    function collect(selector, bind) {
      for (const node of find(selector)) {
        if (!node.closest('[inert]')) next.set(node, bind);
      }
    }
    collect('.win-menu-bar', bindMenuBar);
    collect('.win-report[data-win-selectable]', bindReport);
    collect('.win-window:is([data-win-draggable],.win-resizable)', enableWindowDrag);
    for (const [node, binding] of widgets) {
      if (next.has(node)) continue;
      binding.controller.abort();
      widgets.delete(node);
    }
    for (const [node, bind] of next) {
      if (widgets.has(node)) continue;
      const controller = new AbortController();
      widgets.set(node, { controller, api:bind(node, controller.signal) });
    }
    const pages = find('[data-win-page]');
    if (pages.length) openPage((pages.find(page => !page.hidden) || pages[0]).dataset.winPage);
    refreshPixels();
  }

  function destroy() {
    lifetime.abort();
    for (const { controller } of widgets.values()) controller.abort();
    widgets.clear();
    if (shells.get(root) === shell) shells.delete(root);
  }

  root.addEventListener('click', event => {
    const link = event.target.closest('button[data-win-open]');
    if (link && owned(link)) openPage(link.dataset.winOpen);
  }, { signal });
  const shell = { openPage, refresh, refreshPixels, menu:bar => widgets.get(bar)?.api, signal, destroy };
  shells.set(root, shell);
  refresh();
  return shell;
}

import { emit, focusVisible, listeners } from './win-events.js';
import { commandLabel, syncCommand, bindPopupTracking, focusCommand, mnemonic, navigatePopup, renderPopup, windowMenuItems } from './win-popup.js';

function matchesShortcut(event, shortcut) {
  const parts = shortcut.toLowerCase().split('+').map(part => part.trim());
  const key = parts.pop();
  return key === event.key.toLowerCase() &&
    event.ctrlKey === parts.includes('ctrl') && event.altKey === parts.includes('alt') &&
    event.shiftKey === parts.includes('shift') && event.metaKey === parts.includes('meta');
}

function placeDropdown(summary) {
  const popup = summary.nextElementSibling;
  if (!popup) return;
  const viewport = summary.ownerDocument.documentElement;
  const anchor = summary.getBoundingClientRect();
  popup.toggleAttribute('data-scroll', popup.scrollHeight > viewport.clientHeight);
  popup.style.translate = '';
  const rect = popup.getBoundingClientRect();
  const dx = Math.max(-rect.left, Math.min(0, viewport.clientWidth - rect.right));
  const above = anchor.top - rect.height;
  const top = rect.bottom <= viewport.clientHeight ? rect.top :
    Math.max(0, above >= 0 ? above : viewport.clientHeight - rect.height);
  popup.style.translate = Math.round(dx) + 'px ' + Math.round(top - rect.top) + 'px';
}

export function bindMenuBar(bar, signal) {
  const on = listeners(signal);
  const document = bar.ownerDocument;
  const active = () => bar.querySelector(':scope > details[open]');
  const command = target => target.closest('.items > button:enabled, .items > a[href]');
  let press;
  let altPending = false;
  let previousFocus;
  bindPopupTracking(bar, signal);
  bar.setAttribute('data-win-menu-bound', '');
  const root = bar.closest('.shell32') || bar.parentElement;
  const frame = bar.closest('.win-window');
  const belongs = target => root.contains(target) && !target.closest('.win-context,[data-win-system-menu]') &&
    (!frame || !target.closest('.win-window') || frame.contains(target)) &&
    (!target.closest('.shell32') || target.closest('.shell32') === root);
  let shortcuts = [];
  let generated = false;
  let focusTarget;
  let opened = false;
  function notify(next) {
    if (opened === next) return;
    opened = next;
    emit(bar, 'win-menu', { open:next });
  }
  function refresh() {
    for (const button of bar.querySelectorAll('.items button')) syncCommand(button);
  }
  function close(restore = false) {
    const target = previousFocus;
    previousFocus = null;
    cancel();
    if (restore) focusVisible(focusTarget, target);
  }
  function setMenu(items, { accelerators = true, returnFocus } = {}) {
    close(bar.contains(document.activeElement));
    focusTarget = returnFocus;
    generated = true;
    bar.replaceChildren();
    shortcuts = [];
    for (const item of items) {
      const group = document.createElement('details');
      const summary = document.createElement('summary');
      summary.append(commandLabel(document, item.label));
      const popup = document.createElement('div');
      renderPopup(popup, item.children);
      group.append(summary, popup);
      bar.append(group);
    }
    if (accelerators) {
      shortcuts = [...bar.querySelectorAll('.menu-key')].map(key => ({
        button:key.parentElement, shortcut:key.textContent
      }));
    }
    bar.hidden = !items.length;
  }
  signal?.addEventListener('abort', () => {
    close();
    bar.removeAttribute('data-win-menu-bound');
    if (generated) bar.replaceChildren();
    shortcuts = [];
  }, { once:true });
  on(document.defaultView, 'resize', () => {
    const group = active();
    if (group) placeDropdown(group.firstElementChild);
  });
  on(bar, 'toggle', event => {
    if (event.target.parentElement !== bar) return;
    const menu = active();
    if (menu) placeDropdown(menu.firstElementChild);
    notify(Boolean(menu));
  }, true);

  function heading(target) {
    const summary = target.closest('summary');
    return summary?.parentElement.parentElement === bar ? summary : null;
  }

  function closeMenus() {
    for (const menu of bar.querySelectorAll('details[open]')) menu.open = false;
  }

  function hideMenus() {
    press = null;
    bar.removeAttribute('data-win-keyboard');
    closeMenus();
  }

  function cancel() {
    hideMenus();
    notify(false);
  }

  function open(summary) {
    if (!bar.contains(document.activeElement)) previousFocus = document.activeElement;
    refresh();
    closeMenus();
    summary.parentElement.open = true;
    placeDropdown(summary);
    notify(true);
    summary.focus({ preventScroll:true });
  }

  // Mouse menus open on press. Once open, track other headings even after
  // the button is released. Taps and keyboard activation go through click.
  on(bar, 'pointerdown', event => {
    altPending = false;
    bar.removeAttribute('data-win-keyboard');
    if (!bar.contains(document.activeElement)) previousFocus = document.activeElement;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const summary = heading(event.target);
    if (!summary && !active()) return;
    if (!event.target.closest('details')) return cancel();
    press = { id:event.pointerId, item:command(event.target), closeOnRelease:summary?.parentElement.open };
    if (summary && !press.closeOnRelease) open(summary);
  });
  on(bar, 'pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const summary = heading(event.target);
    if (summary && !summary.parentElement.open && active()) {
      if (press) press.closeOnRelease = false;
      open(summary);
    }
  });
  on(bar, 'dragstart', event => event.preventDefault());
  on(document, 'pointerup', event => {
    if (press?.id !== event.pointerId) return;
    const { item, closeOnRelease } = press;
    press = null;
    if (!bar.contains(event.target) || (heading(event.target) && closeOnRelease)) {
      close(true);
      return;
    }
    // A press and release on the same command already produces a native click.
    const target = command(event.target);
    if (target && target !== item) target.click();
  });
  on(bar, 'click', event => {
    const summary = heading(event.target);
    if (summary) {
      // Prevent the disclosure's default click from undoing the pointerdown.
      event.preventDefault();
      if (event.pointerType !== 'mouse' || !event.detail) {
        if (summary.parentElement.open) cancel();
        else open(summary);
      }
    } else if (!active()) notify(false);
  });
  // Restore the invoker before a command opens a dialog. Release the host
  // only after its command handler runs, so a paused app receives it first.
  on(bar, 'click', event => {
    if (!command(event.target)) return;
    const target = previousFocus;
    previousFocus = null;
    hideMenus();
    if (bar.contains(document.activeElement)) focusVisible(focusTarget, target);
  }, true);
  function dismissOutside(event) {
    if (!bar.contains(event.target)) {
      previousFocus = null;
      altPending = false;
      if (active()) cancel();
    }
  }
  on(document, 'pointerdown', dismissOutside);
  on(document, 'focusin', dismissOutside);
  // A window move or resize may consume an Alt chord before it bubbles.
  on(document, 'keydown', event => {
    if (event.key !== 'Alt') altPending = false;
  }, true);
  const headings = () => [...bar.querySelectorAll(':scope > details > summary')]
    .filter(item => item.getClientRects().length && item.getAttribute('aria-disabled') !== 'true');

  function toggleBar() {
    if (bar.contains(document.activeElement)) {
      cancel();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll:true });
      else document.activeElement.blur();
      previousFocus = null;
    } else {
      previousFocus = document.activeElement;
      headings()[0]?.focus({ preventScroll:true });
    }
  }

  function openKeyboard(summary, last = false) {
    open(summary);
    bar.setAttribute('data-win-keyboard', '');
    focusCommand(summary.parentElement.querySelector(':scope > .items'), last);
  }

  on(document, 'keydown', event => {
    const { key, target } = event;
    altPending = false;
    if (event.defaultPrevented || event.isComposing || !belongs(target) || !bar.getClientRects().length ||
        !bar.children.length || document.querySelector('dialog:modal')?.contains(bar) === false) return;
    if (!target.closest('input,textarea,select,[contenteditable]')) {
      const accelerator = shortcuts.find(entry => matchesShortcut(event, entry.shortcut));
      if (accelerator) {
        syncCommand(accelerator.button);
        if (!accelerator.button.disabled) {
          event.preventDefault();
          if (!event.repeat) accelerator.button.click();
          return;
        }
      }
    }
    if (event.ctrlKey || event.metaKey) return;
    if (key === 'Alt') {
      altPending = !event.repeat;
      event.preventDefault();
      return;
    }
    if (event.altKey && key.length === 1) {
      const match = headings().find(item => mnemonic(item) === key.toLowerCase());
      if (!match) return;
      openKeyboard(match);
    } else if (key === 'F10' && !event.shiftKey) {
      toggleBar();
    } else {
      const menu = active();
      if (!menu && !bar.contains(target)) return;
      const popup = menu?.querySelector(':scope > .items');
      if (popup && navigatePopup(event, bar, popup)) return;
      const current = menu?.querySelector('summary') || heading(target);
      if (!current) return;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const items = headings();
        const next = items[(items.indexOf(current) + (key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
        if (menu) openKeyboard(next);
        else next.focus();
      } else if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) {
        openKeyboard(current, key === 'ArrowUp');
      } else if (key === 'Tab' && menu) {
        cancel();
        current.focus({ preventScroll:true });
        return;
      } else if (key === 'Escape') {
        if (focusTarget) close(true);
        else if (!menu) toggleBar();
        else {
          cancel();
          current.focus({ preventScroll:true });
        }
      } else return;
    }
    event.preventDefault();
  });
  on(document, 'keyup', event => {
    if (event.key !== 'Alt' || !altPending) return;
    altPending = false;
    event.preventDefault();
    toggleBar();
  });
  on(document, 'pointercancel', event => {
    if (press?.id === event.pointerId) cancel();
  });
  on(document.defaultView, 'blur', () => {
    altPending = false;
    cancel();
  });
  return { setMenu, refresh, close };
}

export function bindWindowMenu(frame, { getCommands, toggleMaximize }, signal) {
  const on = listeners(signal);
  const caption = frame.querySelector('.win-caption');
  const trigger = caption.querySelector('[data-win-system-button]');
  const menu = caption.querySelector('[data-win-system-menu]');
  const document = frame.ownerDocument;
  let previousFocus;
  bindPopupTracking(caption, signal);

  signal?.addEventListener('abort', () => close(), { once:true });
  function close(restoreFocus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) (previousFocus?.isConnected ? previousFocus : trigger).focus({ preventScroll:true });
  }

  function open(point) {
    previousFocus = document.activeElement;
    renderPopup(menu, windowMenuItems(getCommands()), close);
    menu.hidden = false;
    menu.toggleAttribute('data-scroll', menu.scrollHeight > menu.clientHeight);
    const bounds = caption.getBoundingClientRect();
    const viewport = document.documentElement;
    const x = Math.min(point?.clientX ?? bounds.left, viewport.clientWidth - menu.offsetWidth);
    const y = point?.clientY ?? bounds.bottom;
    const top = y + menu.offsetHeight <= viewport.clientHeight ? y :
      Math.max(0, (point?.clientY ?? bounds.top) - menu.offsetHeight);
    menu.style.left = Math.round(Math.max(0, x) - bounds.left) + 'px';
    menu.style.top = Math.round(Math.max(0, top) - bounds.top) + 'px';
    trigger.setAttribute('aria-expanded', 'true');
    caption.toggleAttribute('data-win-keyboard', !point);
    menu.focus({ preventScroll:true });
    if (!point) focusCommand(menu);
  }

  on(trigger, 'click', () => menu.hidden ? open() : close(true));
  on(caption, 'contextmenu', event => {
    if (event.target.closest('[data-win-system-menu],.win-window-controls')) return;
    event.preventDefault();
    if (menu.hidden) open(event.button === 2 ? event : undefined);
  });
  on(caption, 'dblclick', event => {
    if (!event.target.closest('button,[data-win-system-menu]')) {
      close(true);
      toggleMaximize();
    }
  });
  on(frame, 'keydown', event => {
    if ((event.altKey && event.code === 'Space' && !event.repeat) ||
        (caption.contains(event.target) && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')))) {
      event.preventDefault();
      if (menu.hidden) open();
    }
  });
  on(menu, 'keydown', event => {
    if (navigatePopup(event, caption, menu)) return;
    if (event.key === 'Tab') {
      close(true);
      return;
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      close(true);
      event.preventDefault();
    }
  });
  on(document, 'pointerdown', event => {
    if (!menu.contains(event.target) && !trigger.contains(event.target)) close();
  });
  on(caption, 'focusout', event => {
    if (!caption.contains(event.relatedTarget)) close();
  });
}

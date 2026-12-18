import { listeners } from './win-events.js';
import { bindPopupTracking, focusCommand, navigatePopup, renderPopup } from './win-popup.js';

// Restore the selection after menu focus. Browser editing commands preserve
// the input's native undo history. Read the clipboard only on an explicit Paste.
export function editCommands(field, onDenied) {
  const document = field.ownerDocument;
  const start = field.selectionStart;
  const end = field.selectionEnd;
  if (start == null || field.disabled) return;
  const selected = start !== end;
  const editable = !field.readOnly;
  const copyable = selected && field.type !== 'password';
  function restore() {
    field.focus({ preventScroll:true });
    field.setSelectionRange(start, end);
  }
  function command(name, enabled) {
    if (!enabled) return;
    return () => {
      restore();
      if (!document.execCommand(name)) onDenied?.(name);
    };
  }
  async function paste() {
    try {
      restore();
      const text = await document.defaultView.navigator.clipboard.readText();
      if (!text || !field.isConnected || document.activeElement !== field) return;
      restore();
      if (!document.execCommand('insertText', false, text)) onDenied?.('paste');
    } catch {
      onDenied?.('paste');
    }
  }
  return [
    { label:'&Undo', run:command('undo', editable && document.queryCommandEnabled('undo')) },
    null,
    { label:'Cu&t', run:command('cut', editable && copyable) },
    { label:'&Copy', run:command('copy', copyable) },
    { label:'&Paste', run:editable && document.defaultView.navigator.clipboard?.readText && paste },
    { label:'&Delete', run:command('delete', editable && selected) },
    null,
    { label:'Select &All', run:field.value && (() => { field.focus(); field.select(); }) }
  ];
}

// Return no commands for targets that should keep their browser context menu.
export function bindContextMenu(root, getItems, signal) {
  const on = listeners(signal);
  const document = root.ownerDocument;
  const view = document.defaultView;
  const popup = document.createElement('div');
  popup.className = 'win-context';
  bindPopupTracking(popup, signal);
  let previousFocus;
  let origin;
  let menu;

  signal?.addEventListener('abort', () => close(), { once:true });
  function close(restore = false) {
    if (!popup.isConnected) return;
    popup.remove();
    origin.removeAttribute('data-win-context');
    origin = null;
    if (restore && previousFocus?.isConnected) previousFocus.focus({ preventScroll:true });
    previousFocus = null;
  }

  function show(event, keyboard) {
    if (event.defaultPrevented) return;
    const target = event.target;
    if (popup.contains(target)) {
      event.preventDefault();
      return;
    }
    close();
    const items = getItems(target, event);
    if (!items?.length) return;
    event.preventDefault();
    previousFocus = document.activeElement;
    origin = target;
    origin.setAttribute('data-win-context', '');
    popup.toggleAttribute('data-win-keyboard', keyboard);
    menu = document.createElement('div');
    renderPopup(menu, items, close);
    popup.replaceChildren(menu);
    const parent = target.closest('dialog:modal') || (root === document.documentElement ? document.body : root);
    popup.style.left = popup.style.top = '0px';
    parent.append(popup);
    if (menu.scrollHeight > menu.clientHeight) menu.setAttribute('data-scroll', '');
    const bounds = target.getBoundingClientRect();
    const x = keyboard ? bounds.left + 8 : event.clientX;
    const y = keyboard ? bounds.bottom : event.clientY;
    const { clientWidth, clientHeight } = document.documentElement;
    const left = Math.min(x, clientWidth - popup.offsetWidth);
    const top = y + popup.offsetHeight > clientHeight ? y - popup.offsetHeight : y;
    popup.style.left = Math.max(0, Math.round(left)) + 'px';
    popup.style.top = Math.max(0, Math.round(Math.min(top, clientHeight - popup.offsetHeight))) + 'px';
    menu.focus({ preventScroll:true });
    if (keyboard) focusCommand(menu);
  }

  on(root, 'contextmenu', event => show(event, !event.clientX && !event.clientY && event.button !== 2));
  on(root, 'keydown', event => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) show(event, true);
  });
  on(popup, 'keydown', event => {
    if (navigatePopup(event, popup, menu)) return;
    if (['Escape', 'Tab', 'Alt', 'F10'].includes(event.key)) {
      event.preventDefault();
      close(true);
    }
  });
  function outside(event) {
    if (popup.isConnected && !popup.contains(event.target)) close();
  }
  on(document, 'pointerdown', outside, true);
  on(document, 'focusin', outside);
  on(view, 'blur', () => close());
  on(view, 'resize', () => close(true));
}

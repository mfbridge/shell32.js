import { listeners } from './win-events.js';
export function commandLabel(document, text) {
  const span = document.createElement('span');
  for (const part of text.split('\t')[0].match(/&&|&.|[^&]+|&/g) || []) {
    if (part === '&&') span.append('&');
    else if (part.length === 2 && part[0] === '&') {
      const key = document.createElement('u');
      key.textContent = part[1];
      span.append(key);
    } else span.append(part);
  }
  return span;
}

const commandsByNode = new WeakMap();
const value = option => typeof option === 'function' ? option() : option;

export function syncCommand(node) {
  const item = commandsByNode.get(node);
  if (!item) return;
  node.disabled = !item.run || value(item.enabled) === false;
  if (item.checked !== undefined) {
    node.setAttribute(node.role ? 'aria-checked' : 'aria-pressed', Boolean(value(item.checked)));
  }
}

function itemLabel(document, item) {
  const label = commandLabel(document, item.label);
  if (item.icon) {
    const icon = document.createElement('i');
    icon.className = item.icon;
    icon.setAttribute('aria-hidden', 'true');
    label.prepend(icon);
  }
  return label;
}

export function commandButton(document, item, close, toolbar = false) {
  const button = document.createElement('button');
  button.type = 'button';
  commandsByNode.set(button, item);
  if (toolbar) button.className = 'win-button';
  else {
    button.tabIndex = -1;
    button.role = item.radio ? 'menuitemradio' : item.checked === undefined ? 'menuitem' : 'menuitemcheckbox';
  }
  if (item.id !== undefined) button.dataset.command = item.id;
  if (item.command) button.dataset.winCommand = item.command;
  if (item.default) button.setAttribute('data-default', '');
  if (item.hint) button.dataset.winHint = item.hint;
  if (item.tooltip) button.dataset.winTip = item.tooltip;
  button.append(itemLabel(document, item));
  const shortcut = item.shortcut || item.label.split('\t')[1];
  if (shortcut && !toolbar) {
    const key = document.createElement('span');
    key.className = 'menu-key';
    key.textContent = shortcut;
    button.append(key);
  }
  syncCommand(button);
  button.addEventListener('click', () => {
    syncCommand(button);
    if (button.disabled) return;
    close?.(true);
    item.run();
    syncCommand(button);
  });
  return button;
}

export function windowMenuItems(commands) {
  const items = [];
  for (const [name, run] of Object.entries(commands)) {
    if (name === 'Close' && items.length) items.push(null);
    const label = name === 'Minimize' ? 'Mi&nimize' : name === 'Maximize' ? 'Ma&ximize' : '&' + name;
    items.push({ command:name, label, run, default:name === 'Close' });
  }
  return items;
}

export function renderPopup(list, items, close) {
  const document = list.ownerDocument;
  list.replaceChildren();
  list.classList.add('items');
  list.role = 'menu';
  list.tabIndex = -1;
  for (const item of items) {
    if (!item) {
      list.append(document.createElement('hr'));
      continue;
    }
    if (item.children) {
      const branch = document.createElement('details');
      const summary = document.createElement('summary');
      summary.append(itemLabel(document, item));
      summary.role = 'menuitem';
      summary.tabIndex = -1;
      summary.setAttribute('aria-haspopup', 'menu');
      const nested = document.createElement('div');
      renderPopup(nested, item.children, close);
      branch.append(summary, nested);
      list.append(branch);
      continue;
    }
    list.append(commandButton(document, item, close));
  }
}

// The same commands and submenus work in a menu bar and a context popup.
const commands = menu => [...menu.querySelectorAll(
  ':scope > button:enabled, :scope > a[href], :scope > details > summary'
)].filter(item => item.getClientRects().length && item.getAttribute('aria-disabled') !== 'true');

export function mnemonic(item) {
  return (item.querySelector('u')?.textContent || item.textContent.trim()).charAt(0).toLowerCase();
}

function closeBranches(menu, except) {
  for (const branch of menu.querySelectorAll(':scope > details[open]')) {
    if (branch !== except) {
      branch.open = false;
      for (const nested of branch.querySelectorAll('details[open]')) nested.open = false;
    }
  }
}

function expand(summary) {
  const branch = summary.parentElement;
  closeBranches(branch.parentElement, branch);
  branch.open = true;
  const popup = branch.querySelector(':scope > .items');
  const viewport = branch.ownerDocument.documentElement;
  popup.style.translate = '';
  const rect = popup.getBoundingClientRect();
  const left = branch.getBoundingClientRect().left - rect.width + 3;
  const x = rect.right <= viewport.clientWidth ? 0 :
    left >= 0 || branch.getBoundingClientRect().left > viewport.clientWidth - rect.left
      ? Math.max(0, left) - rect.left : viewport.clientWidth - rect.right;
  const bottom = branch.closest('.win-start-menu')?.getBoundingClientRect().bottom ?? viewport.clientHeight;
  const y = Math.max(-rect.top, Math.min(0, bottom - rect.bottom));
  popup.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
  return popup;
}

export function bindPopupTracking(host, signal) {
  const on = listeners(signal);
  signal?.addEventListener('abort', clearPending, { once:true });
  let timer;
  let lastX;
  function clearPending() {
    clearTimeout(timer);
    host.removeAttribute('data-win-crossing');
  }
  for (const type of ['pointerleave', 'pointerdown', 'keydown']) on(host, type, clearPending);
  on(host, 'pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    clearPending();
    host.removeAttribute('data-win-keyboard');
    const dx = event.clientX - lastX;
    lastX = event.clientX;
    const menu = event.target.closest('.items');
    if (!menu) return;
    const item = event.target.closest('button:enabled,a[href],summary');
    const summary = event.target.closest('.items > details > summary');
    const branch = menu.querySelector(':scope > details[open]');
    function follow() {
      clearPending();
      if (!menu.isConnected || !menu.getClientRects().length) return;
      for (const panel of host.querySelectorAll(':scope > .items:has(> details[open])')) {
        if (!panel.contains(menu)) closeBranches(panel);
      }
      if (item && item !== host.ownerDocument.activeElement) item.focus({ preventScroll:true });
      if (summary) {
        if (!summary.parentElement.open) expand(summary);
      } else if (event.target.closest('button,a,hr')) closeBranches(menu);
    }
    // Allow a diagonal path over sibling commands on the way to a flyout.
    // Entering the child cancels the pending switch, even if it opens left.
    if (branch && !branch.contains(event.target)) {
      const bounds = branch.querySelector('.items').getBoundingClientRect();
      const toward = dx > 0 ? event.clientX < bounds.left : dx < 0 && event.clientX > bounds.right;
      if (toward) {
        host.setAttribute('data-win-crossing', '');
        timer = setTimeout(follow, 280);
        return;
      }
    }
    follow();
  });
  on(host, 'click', event => {
    const summary = event.target.closest('.items > details > summary');
    if (!summary) return;
    event.preventDefault();
    expand(summary);
  });
}

export function focusCommand(menu, last = false) {
  if (menu) commands(menu).at(last ? -1 : 0)?.focus({ preventScroll:true });
}

export function navigatePopup(event, host, root) {
  const { key, target } = event;
  const menu = target.closest('.items') || root;
  const items = commands(menu);
  const index = items.indexOf(target);
  let next;
  if (key === 'ArrowDown') next = (index + 1) % items.length;
  else if (key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1;
  else if (key === 'Home') next = 0;
  else if (key === 'End') next = items.length - 1;
  else if ((key === 'ArrowLeft' || key === 'Escape') && target.matches('.items details[open] > summary')) {
    closeBranches(menu);
  } else if ((key === 'ArrowLeft' || key === 'Escape') && menu !== root) {
    const branch = menu.parentElement;
    closeBranches(branch.parentElement);
    branch.querySelector('summary').focus({ preventScroll:true });
  } else {
    let item;
    if (['Enter', ' '].includes(key) || (key === 'ArrowRight' && target.matches('.items summary'))) {
      item = items[index];
    } else if (key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      item = items.find(candidate => mnemonic(candidate) === key.toLowerCase());
    }
    if (!item) return false;
    if (item.matches('summary')) focusCommand(expand(item));
    else item.click();
  }
  if (next !== undefined) {
    closeBranches(menu);
    items[next]?.focus();
  }
  host.setAttribute('data-win-keyboard', '');
  event.preventDefault();
  return true;
}

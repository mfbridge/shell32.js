import { listeners } from './win-events.js';
import { bindPopupTracking, focusCommand, mnemonic, navigatePopup, renderPopup } from './win-popup.js';

// A classic banner and one command list, or the two-pane Server layout.
export function bindStartMenu(trigger, getMenu, signal) {
  const on = listeners(signal);
  const document = trigger.ownerDocument;
  const viewport = document.defaultView;
  const host = document.createElement('div');
  host.className = 'win-context win-start-menu';
  host.id = trigger.getAttribute('aria-controls') || 'win-start-menu';
  trigger.setAttribute('aria-controls', host.id);
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  bindPopupTracking(host, signal);
  let previous;
  let groups;
  let pressed;
  let openedAt;

  signal?.addEventListener('abort', () => close(), { once:true });
  function close(restore = false) {
    if (!host.isConnected) return;
    pressed = null;
    host.remove();
    trigger.setAttribute('aria-expanded', 'false');
    if (restore) (previous?.isConnected ? previous : trigger).focus({ preventScroll:true });
  }

  function open(keyboard) {
    previous = document.activeElement;
    const description = getMenu();
    openedAt = [viewport.innerWidth, viewport.innerHeight];
    const panels = document.documentElement.clientWidth >= 380 && viewport.innerHeight >= 432 && description.panels;
    host.toggleAttribute('data-panels', !!panels);
    host.toggleAttribute('data-win-keyboard', keyboard);
    host.removeAttribute('data-win-crossing');
    host.replaceChildren();
    const banner = document.createElement('div');
    banner.className = 'win-start-banner';
    const brand = document.createElement('strong');
    brand.textContent = panels ? description.user : 'Windows';
    banner.append(brand, panels ? '' : description.edition);
    host.append(banner);
    groups = (panels || [description.items]).map(items => {
      const menu = document.createElement('div');
      renderPopup(menu, items, close);
      host.append(menu);
      return menu;
    });
    const anchor = trigger.getBoundingClientRect();
    host.style.bottom = Math.round(viewport.innerHeight - anchor.top) + 'px';
    host.style.left = Math.max(0, Math.round(anchor.left - 2)) + 'px';
    const shell = trigger.closest('.shell32');
    (shell && shell !== document.documentElement ? shell : document.body).append(host);
    trigger.setAttribute('aria-expanded', 'true');
    groups[0].focus({ preventScroll:true });
    if (keyboard) focusCommand(groups[0]);
  }

  function toggle(keyboard) {
    if (host.isConnected) close(true);
    else open(keyboard);
  }

  on(trigger, 'pointerdown', event => {
    if (event.button !== 0 || event.pointerType !== 'mouse') return;
    event.preventDefault();
    toggle(false);
    if (host.isConnected) pressed = event.pointerId;
  });
  on(trigger, 'click', event => {
    if (event.pointerType !== 'mouse' || !event.detail) toggle(!event.detail);
  });
  on(document, 'pointerup', event => {
    if (pressed !== event.pointerId) return;
    pressed = null;
    if (host.contains(event.target)) event.target.closest('button:enabled')?.click();
    else if (!trigger.contains(event.target)) close();
  });
  on(document, 'keydown', event => {
    const shell = trigger.closest('.shell32');
    if (shell && !shell.contains(event.target)) return;
    if (event.ctrlKey && event.key === 'Escape' && !event.repeat && !document.querySelector('dialog:modal')) {
      event.preventDefault();
      toggle(true);
    }
  }, true);
  on(host, 'keydown', event => {
    if (event.defaultPrevented) return;
    const group = groups.find(menu => menu.contains(event.target));
    if (!group) return;
    const keys = ['ArrowLeft','ArrowRight'];
    if (groups.length > 1 && event.target.closest('.items') === group) {
      if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey) {
        const other = groups.find(panel => [...panel.querySelectorAll(':scope > button:enabled,:scope > details > summary')]
          .some(item => mnemonic(item) === event.key.toLowerCase()));
        if (other && other !== group) {
          other.focus();
          const command = [...other.querySelectorAll(':scope > button:enabled,:scope > details > summary')]
            .find(item => mnemonic(item) === event.key.toLowerCase());
          command.click();
          if (command.matches('summary')) focusCommand(command.nextElementSibling);
          event.preventDefault();
          return;
        }
      }
      const buttons = [...group.querySelectorAll(':scope > button:enabled,:scope > details > summary')];
      const last = event.target === buttons.at(-1);
      const first = event.target === buttons[0];
      const index = groups.indexOf(group);
      let next;
      if (keys.includes(event.key) && !event.target.matches('summary')) next = index === 0 ? 1 : 0;
      if (last && event.key === 'ArrowDown') next = index === 2 ? 0 : 2;
      if (first && event.key === 'ArrowUp') next = index === 2 ? 1 : 2;
      if (next !== undefined) {
        host.setAttribute('data-win-keyboard', '');
        focusCommand(groups[next], event.key === 'ArrowUp');
        event.preventDefault();
        return;
      }
    }
    if (navigatePopup(event, host, group)) return;
    if (['Escape','Tab','Alt','F10'].includes(event.key)) {
      event.preventDefault();
      close(true);
    }
  });
  function outside(event) {
    if (!host.contains(event.target) && !trigger.contains(event.target)) close();
  }
  on(document, 'pointerdown', outside, true);
  on(document, 'focusin', outside);
  on(viewport, 'resize', () => {
    if (host.isConnected && (viewport.innerWidth !== openedAt[0] || viewport.innerHeight !== openedAt[1])) close(true);
  });
  on(viewport, 'blur', () => close());
  return { close, open };
}

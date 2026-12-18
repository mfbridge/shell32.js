import { listeners } from './win-events.js';
import { bindSelection } from './win-report.js';

export function bindDesktop(desktop, signal) {
  const on = listeners(signal);
  desktop.setAttribute('role', 'listbox');
  bindSelection(desktop, desktop, '.win-icon', true, signal);
  let drag;
  let dragged = false;
  function finish(cancel) {
    if (!drag) return;
    if (cancel) {
      for (const { icon, initial } of drag.icons) icon.style.translate = initial;
    }
    if (drag.origin.hasPointerCapture(drag.id)) drag.origin.releasePointerCapture(drag.id);
    drag = null;
  }
  on(desktop, 'pointerdown', event => {
    dragged = false;
    const icon = event.target.closest('.win-icon');
    if (!icon || !event.isPrimary || event.button !== 0) return;
    const selected = desktop.querySelectorAll('.win-icon[aria-selected=true]');
    const items = [...selected].includes(icon) ? [...selected] : [icon];
    drag = {
      id:event.pointerId, x:event.clientX, y:event.clientY, origin:icon,
      icons:items.map(icon => ({ icon, initial:icon.style.translate, rect:icon.getBoundingClientRect() }))
    };
    icon.setPointerCapture(event.pointerId);
  });
  on(desktop, 'pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    let dx = event.clientX - drag.x;
    let dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
      drag.moving = true;
      if (drag.origin.getAttribute('aria-selected') !== 'true') drag.origin.click();
      dragged = true;
    }
    const bounds = desktop.getBoundingClientRect();
    for (const { rect } of drag.icons) {
      dx = Math.max(bounds.left - rect.left, Math.min(dx, bounds.right - rect.right));
      dy = Math.max(bounds.top - rect.top, Math.min(dy, bounds.bottom - rect.bottom));
    }
    for (const { icon, rect } of drag.icons) {
      const x = rect.left - bounds.left - icon.offsetLeft + desktop.scrollLeft + dx;
      const y = rect.top - bounds.top - icon.offsetTop + desktop.scrollTop + dy;
      icon.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
    }
  });
  on(desktop, 'pointerup', event => {
    if (drag?.id === event.pointerId) finish(false);
  });
  on(desktop, 'pointercancel', () => finish(true));
  for (const type of ['click','dblclick']) on(desktop, type, event => {
    if (dragged && event.detail) event.stopImmediatePropagation();
  }, true);
  on(desktop.ownerDocument, 'keydown', event => {
    if (event.key === 'Escape' && drag) finish(true);
  });
  on(desktop.ownerDocument.defaultView, 'resize', () => {
    finish(true);
    for (const icon of desktop.querySelectorAll('.win-icon')) {
      const rect = icon.getBoundingClientRect();
      const bounds = desktop.getBoundingClientRect();
      if (rect.right > bounds.right || rect.bottom > bounds.bottom) icon.style.translate = '';
    }
  });
}

import { listeners } from './win-events.js';

let nextTooltip = 0;

export function bindHints(root, signal) {
  const on = listeners(signal);
  const doc = root.ownerDocument;
  root.setAttribute('data-win-hints', '');
  const tip = doc.createElement('div');
  tip.role = 'tooltip';
  tip.id = 'win-tip-' + ++nextTooltip;
  tip.className = 'win-tooltip';
  let timer, current, status, description;

  function hide() {
    clearTimeout(timer);
    tip.remove();
    if (current) {
      if (description) current.setAttribute('aria-describedby', description);
      else current.removeAttribute('aria-describedby');
    }
    if (status) status.hidden = true;
    status = current = null;
  }

  function show(event) {
    const item = event.target.closest('[data-win-tip],[data-win-hint]');
    if (!item || item === current || item.closest('.shell32') !== root) return;
    hide();
    current = item;
    description = item.getAttribute('aria-describedby');
    status = item.closest('.win-window')?.querySelector('[data-win-status-hint]');
    if (status && item.dataset.winHint) {
      status.textContent = item.dataset.winHint;
      status.hidden = false;
    }
    if (!item.dataset.winTip) return;
    timer = setTimeout(() => {
      if (!item.getClientRects().length) return;
      tip.textContent = item.dataset.winTip;
      item.setAttribute('aria-describedby', [description, tip.id].filter(Boolean).join(' '));
      (item.closest('dialog:modal') || (root === doc.documentElement ? doc.body : root)).append(tip);
      const rect = item.getBoundingClientRect();
      const { clientWidth, clientHeight } = doc.documentElement;
      tip.style.left = Math.max(0, Math.min(rect.left, clientWidth - tip.offsetWidth)) + 'px';
      tip.style.top = Math.max(0, rect.bottom + 4 + tip.offsetHeight > clientHeight
        ? rect.top - tip.offsetHeight - 4 : rect.bottom + 4) + 'px';
    }, 500);
  }

  for (const type of ['pointerover','focusin']) on(root, type, show);
  for (const type of ['pointerout','focusout']) on(root, type, event => {
    if (current?.contains(event.target) && !current.contains(event.relatedTarget)) hide();
  });
  on(root, 'pointerdown', hide, true);
  on(root, 'keydown', event => { if (event.key === 'Escape') hide(); }, true);
  on(root, 'win-menu', hide);
  signal.addEventListener('abort', () => {
    hide();
    root.removeAttribute('data-win-hints');
  }, { once:true });
}

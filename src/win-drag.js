import { listeners } from './win-events.js';
import { enableWindowResize } from './win-resize.js';

function clamp(value, min, max) {
  return Math.min(Math.max(min, max), Math.max(min, value));
}

export function enableWindowDrag(frame, signal) {
  const on = listeners(signal);
  const handle = Array.from(frame.querySelectorAll('[data-win-drag-handle]'))
    .find(element => element.closest('.win-window') === frame);
  const draggable = frame.hasAttribute('data-win-draggable') && handle;
  if (!draggable && !frame.classList.contains('win-resizable')) return;

  const viewport = frame.ownerDocument.defaultView;
  let x = 0;
  let y = 0;
  let drag;
  let keyboardOrigin;

  function canMove() {
    return !frame.matches('[data-win-maximized],[data-win-minimized]') && !frame.closest(':fullscreen') && frame.getClientRects().length &&
      viewport.getComputedStyle(frame).getPropertyValue('--win-draggable').trim() !== '0';
  }

  function move(nextX, nextY) {
    if (!canMove()) return;
    const bounds = frame.getBoundingClientRect();
    const caption = handle?.getBoundingClientRect();
    const width = frame.ownerDocument.documentElement.clientWidth;
    const height = frame.ownerDocument.documentElement.clientHeight;
    if (frame.closest('.shell32')?.hasAttribute('data-win-pixels')) {
      // Snap the resulting frame, including a fractional centering offset.
      nextX += Math.round(bounds.left - x + nextX) - (bounds.left - x + nextX);
      nextY += Math.round(bounds.top - y + nextY) - (bounds.top - y + nextY);
    }
    x = clamp(nextX, x - bounds.left, x + width - bounds.right);
    const inset = parseFloat(viewport.getComputedStyle(frame).getPropertyValue('--win-bottom-inset')) || 0;
    const bottom = (frame.hasAttribute('data-win-sized') ? bounds.bottom : caption?.bottom ?? bounds.bottom) + inset;
    y = clamp(nextY, y - bounds.top, y + height - bottom);
    frame.style.setProperty('--win-x', x + 'px');
    frame.style.setProperty('--win-y', y + 'px');
  }

  const fit = () => move(x, y);
  const observer = new ResizeObserver(fit);
  observer.observe(frame);
  signal.addEventListener('abort', () => observer.disconnect(), { once:true });
  on(viewport, 'resize', fit);
  if (frame.classList.contains('win-resizable')) {
    enableWindowResize(frame, handle, (left, top) => {
      const bounds = frame.getBoundingClientRect();
      move(x + left - bounds.left, y + top - bounds.top);
    }, signal);
  }
  if (!draggable) return;

  on(handle, 'pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 || !canMove() ||
        event.target.closest('button,a,input,select,textarea,summary,[contenteditable]')) return;
    drag = { id: event.pointerId, x: x - event.clientX, y: y - event.clientY };
    handle.setPointerCapture(event.pointerId);
  });
  on(handle, 'pointermove', event => {
    if (drag?.id === event.pointerId) move(drag.x + event.clientX, drag.y + event.clientY);
  });
  on(handle, 'lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  on(frame, 'win-move', () => {
    if (!canMove()) return;
    handle.focus({ preventScroll:true });
    keyboardOrigin = { x, y };
  });
  on(handle, 'blur', () => { keyboardOrigin = undefined; });
  on(handle, 'keydown', event => {
    if (event.defaultPrevented || event.target !== handle || !(event.altKey || keyboardOrigin) || !canMove()) return;
    const step = event.shiftKey ? 1 : 16;
    switch (event.key) {
      case 'ArrowLeft': move(x - step, y); break;
      case 'ArrowRight': move(x + step, y); break;
      case 'ArrowUp': move(x, y - step); break;
      case 'ArrowDown': move(x, y + step); break;
      case 'Home': move(0, 0); break;
      case 'Escape':
        if (!keyboardOrigin) return;
        move(keyboardOrigin.x, keyboardOrigin.y);
        keyboardOrigin = undefined;
        break;
      case 'Enter':
        if (!keyboardOrigin) return;
        keyboardOrigin = undefined;
        break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
}

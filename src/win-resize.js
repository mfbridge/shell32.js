import { listeners } from './win-events.js';
// Frame offsets are owned by win-drag. Re-anchor after layout so CSS min/max
// constraints and changes in auto margins cannot move the opposite edge.
export function enableWindowResize(frame, handle, place, signal) {
  const on = listeners(signal);
  const doc = frame.ownerDocument;
  const edges = doc.createElement('div');
  edges.className = 'win-resize';
  edges.setAttribute('aria-hidden', 'true');
  for (const side of ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']) {
    const edge = doc.createElement('span');
    edge.dataset.winResize = side;
    edges.append(edge);
  }
  frame.append(edges);

  signal.addEventListener('abort', () => {
    finish();
    edges.remove();
  }, { once:true });
  // Use the same inline dimensions as the browser's resize handle.
  let sizing;
  function begin(side) {
    if (sizing || frame.matches('[data-win-maximized],[data-win-minimized]') || frame.closest(':fullscreen') || !frame.getClientRects().length) return false;
    sizing = {
      side, bounds:frame.getBoundingClientRect(),
      width:frame.style.width,
      height:frame.style.height,
      sized:frame.hasAttribute('data-win-sized')
    };
    return true;
  }

  function resize(dx, dy) {
    const { side, bounds } = sizing;
    const left = side.includes('w');
    const top = side.includes('n');
    const limit = parseFloat(getComputedStyle(frame).getPropertyValue('--win-bottom-inset')) || 0;
    const maxWidth = left ? bounds.right : doc.documentElement.clientWidth - bounds.left;
    const maxHeight = top ? bounds.bottom : doc.documentElement.clientHeight - limit - bounds.top;
    let width = bounds.width;
    let height = bounds.height;
    if (left || side.includes('e')) width = Math.min(maxWidth, width + (left ? -dx : dx));
    if (top || side.includes('s')) height = Math.min(maxHeight, height + (top ? -dy : dy));
    frame.style.width = Math.round(Math.max(80, width)) + 'px';
    frame.style.height = Math.round(Math.max(32, height)) + 'px';
    frame.setAttribute('data-win-sized', '');
    const actual = frame.getBoundingClientRect();
    place(left ? bounds.right - actual.width : bounds.left, top ? bounds.bottom - actual.height : bounds.top);
  }

  function finish(cancel = false) {
    if (!sizing) return;
    const { bounds, width, height, sized, pointer, grip } = sizing;
    sizing = undefined;
    doc.removeEventListener('keydown', cancelPointer, true);
    if (grip?.hasPointerCapture(pointer)) grip.releasePointerCapture(pointer);
    if (cancel) {
      frame.style.width = width;
      frame.style.height = height;
      frame.toggleAttribute('data-win-sized', sized);
      place(bounds.left, bounds.top);
    }
  }

  function cancelPointer(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    finish(true);
  }

  on(edges, 'pointerdown', event => {
    const side = event.target.dataset.winResize;
    if (!side || !event.isPrimary || event.button !== 0 || !begin(side)) return;
    event.preventDefault();
    sizing.pointer = event.pointerId;
    sizing.x = event.clientX;
    sizing.y = event.clientY;
    sizing.grip = event.target;
    sizing.grip.setPointerCapture(event.pointerId);
    doc.addEventListener('keydown', cancelPointer, true);
  });
  on(edges, 'pointermove', event => {
    if (sizing?.pointer !== event.pointerId) return;
    resize(event.clientX - sizing.x, event.clientY - sizing.y);
  });
  on(edges, 'lostpointercapture', event => {
    if (sizing?.pointer === event.pointerId) finish();
  });
  on(edges, 'pointercancel', event => {
    if (sizing?.pointer === event.pointerId) finish(true);
  });

  if (!handle) return;
  on(frame, 'win-size', () => {
    if (!begin('se')) return;
    sizing.x = sizing.y = 0;
    handle.focus({ preventScroll:true });
  });
  on(handle, 'blur', () => {
    if (sizing && sizing.pointer === undefined) finish();
  });
  on(handle, 'keydown', event => {
    if (!sizing || sizing.pointer !== undefined || event.target !== handle) return;
    const step = event.shiftKey ? 1 : 16;
    switch (event.key) {
      case 'ArrowLeft': sizing.x -= step; break;
      case 'ArrowRight': sizing.x += step; break;
      case 'ArrowUp': sizing.y -= step; break;
      case 'ArrowDown': sizing.y += step; break;
      case 'Enter': finish(); break;
      case 'Escape': finish(true); break;
      default: return;
    }
    if (sizing) resize(sizing.x, sizing.y);
    event.preventDefault();
    event.stopPropagation();
  });
}

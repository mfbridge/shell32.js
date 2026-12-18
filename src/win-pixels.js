import { listeners } from './win-events.js';
// One source pixel per logical pixel. The browser can replicate the row at
// integer device scales without resampling CSS gradients or adding dithering.
function captionStrip(canvas, width, origin, end, first, last, paired) {
  canvas.width = width;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently:true });
  function rgb(color) {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data;
  }
  const from = rgb(first);
  const to = rgb(last);
  const row = context.createImageData(width, 1);
  const length = Math.max(1, end - origin);
  // The 9x captions sample pairs from the center of a 16px-aligned strip.
  // NT 5.x interpolates individual columns at higher fixed-point precision.
  const span = paired ? Math.ceil(length / 16) * 16 : length;
  const padding = Math.floor((span - length) / 2);
  const unit = paired ? 256 : 16777216;
  const step = [0, 1, 2].map(i => Math.trunc((to[i] - from[i]) * unit / span));
  for (let x = 0; x < width; x++) {
    const offset = x - origin;
    const sample = paired ? Math.floor((offset + padding) / 2) * 2 : offset;
    for (let i = 0; i < 3; i++) {
      row.data[x * 4 + i] = x < origin ? from[i] : x >= end ? to[i] :
        from[i] + Math.floor(step[i] * sample / unit);
    }
    row.data[x * 4 + 3] = 255;
  }
  context.putImageData(row, 0, 0);
  return 'url("' + canvas.toDataURL() + '") left top / 100% 100%';
}

// The list box page size is a whole number of rows. Chromium normally sets
// a 17px minimum thumb, which can occupy most of a short classic list.
function rowThumb(canvas, list) {
  const count = Number(list.dataset.winRows);
  const visible = Math.floor(list.clientHeight * count / list.scrollHeight);
  const track = list.clientHeight - 32;
  const length = Math.max(8, Math.round(track * visible / count));
  if (!Number.isFinite(count) || count <= 0 || track < 17 || !visible ||
      length >= 17 || list.scrollHeight <= list.clientHeight) return;
  canvas.width = 16;
  canvas.height = length;
  const ctx = canvas.getContext('2d');
  const css = getComputedStyle(list);
  function layer(color, x, y, width, height) {
    ctx.fillStyle = css.getPropertyValue('--' + color).trim();
    ctx.fillRect(x, y, width, height);
  }
  layer('dark', 0, 0, 16, length);
  layer('win-edge', 0, 0, 15, length - 1);
  layer('shade', 1, 1, 14, length - 2);
  layer('light', 1, 1, 13, length - 3);
  layer('face', 2, 2, 12, length - 4);
  return 'url("' + canvas.toDataURL() + '")';
}

export function bindPixelRendering(root, signal) {
  const on = listeners(signal);
  const canvas = root.ownerDocument.createElement('canvas');
  const watched = new Map();
  const lists = new Set();
  const belongs = element => root.contains(element) && element.closest('.shell32') === root;
  function positionThumb(list) {
    const value = list.scrollTop / (list.scrollHeight - list.clientHeight);
    list.style.setProperty('--win-row-position', (value || 0) * 100 + '%');
  }
  function clearThumb(list) {
    list.removeAttribute('data-win-short-thumb');
    list.style.removeProperty('--win-row-thumb');
    list.style.removeProperty('--win-row-position');
  }
  function paintList(list) {
    const thumb = rowThumb(canvas, list);
    list.toggleAttribute('data-win-short-thumb', !!thumb);
    if (thumb) {
      list.style.setProperty('--win-row-thumb', thumb);
      positionThumb(list);
    } else {
      list.style.removeProperty('--win-row-thumb');
      list.style.removeProperty('--win-row-position');
    }
  }
  on(root, 'scroll', event => {
    if (lists.has(event.target) && event.target.hasAttribute('data-win-short-thumb')) {
      positionThumb(event.target);
    }
  }, true);
  function paint(caption) {
    const width = caption.offsetWidth;
    if (!width || !watched.has(caption)) return;
    const style = getComputedStyle(caption);
    const property = name => style.getPropertyValue('--win-' + name).trim();
    const start = parseInt(property('caption-origin'), 10) || 0;
    const end = width - (parseInt(property('caption-cut'), 10) || 0);
    const args = [width, start, end, property('caption-start'), property('caption-end'),
      property('caption-pairs') === '1'];
    const key = args.join('|');
    if (watched.get(caption) === key) return;
    caption.style.setProperty('--win-strip', captionStrip(canvas, ...args));
    watched.set(caption, key);
  }
  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (lists.has(target)) paintList(target);
      else paint(target);
    }
  });
  function refresh() {
    const active = root.hasAttribute('data-win-pixels');
    for (const list of lists) {
      if (!active || !belongs(list) || !list.hasAttribute('data-win-rows')) {
        sizes.unobserve(list);
        lists.delete(list);
        clearThumb(list);
      }
    }
    for (const caption of watched.keys()) {
      if (!active || !belongs(caption) || !caption.matches('.win-caption')) {
        sizes.unobserve(caption);
        watched.delete(caption);
        caption.style.removeProperty('--win-strip');
      }
    }
    if (!active) return;
    for (const list of root.querySelectorAll('[data-win-rows]')) {
      if (!belongs(list)) continue;
      if (!lists.has(list)) {
        lists.add(list);
        sizes.observe(list);
      }
      paintList(list);
    }
    for (const caption of root.querySelectorAll('.win-caption')) {
      if (!belongs(caption)) continue;
      if (!watched.has(caption)) {
        watched.set(caption, null);
        sizes.observe(caption);
      }
      paint(caption);
    }
  }
  // :checked changes the computed palette without mutating an attribute.
  on(root, 'input', event => {
    if (event.target.matches('select.win-theme') && belongs(event.target)) refresh();
  });
  on(root, 'reset', () => requestAnimationFrame(() => { if (!signal.aborted) refresh(); }));
  // Ignore changes to unrelated content (clock ticks, table rows, etc.).
  const changes = new MutationObserver(records => {
    if (!root.hasAttribute('data-win-pixels') && !watched.size && !lists.size) return;
    for (const { target, type, addedNodes, removedNodes, oldValue } of records) {
      if (target === root || lists.has(target) || target.closest('.win-caption,[data-win-rows]') ||
          (type === 'attributes' && (watched.has(target) ||
            target.matches('.win-window') || oldValue?.split(' ').includes('win-window'))) ||
          [...addedNodes, ...removedNodes].some(node => node.nodeType === 1 &&
            (node.matches('.win-caption,[data-win-rows]') || node.querySelector('.win-caption,[data-win-rows]')))) {
        refresh();
        break;
      }
    }
  });
  changes.observe(root, { subtree:true, childList:true, attributeOldValue:true, attributeFilter:[
    'data-win-theme', 'data-win-pixels', 'data-win-inactive', 'data-win-rows', 'class'
  ] });
  signal.addEventListener('abort', () => {
    changes.disconnect();
    sizes.disconnect();
    for (const caption of watched.keys()) caption.style.removeProperty('--win-strip');
    for (const list of lists) clearThumb(list);
    watched.clear();
    lists.clear();
  }, { once:true });
  refresh();
  return refresh;
}

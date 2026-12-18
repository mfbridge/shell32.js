import { emit } from './win-events.js';

// Only change the display size. The application owns the drawing buffer.
export function checkScaling(mode) {
  if (!['native', 'fit', 'integer'].includes(mode)) throw new RangeError('Unknown scaling mode: ' + mode);
  return mode;
}

export function bindCanvas(canvas, { scaling = 'fit', onResize } = {}) {
  const surface = canvas.parentElement;
  const mode = surface.dataset.winScaling;
  const original = [canvas.style.width, canvas.style.height];
  let previous;
  function layout() {
    const width = surface.clientWidth, height = surface.clientHeight;
    const w = canvas.width, h = canvas.height;
    if (!width || !height || !w || !h) return;
    const fit = Math.min(width / w, height / h);
    const scale = scaling === 'native' ? 1 : scaling === 'integer' && fit >= 1 ? Math.floor(fit) : fit;
    const size = { width, height, scale, displayWidth:Math.round(w * scale), displayHeight:Math.round(h * scale) };
    if (previous && Object.keys(size).every(key => size[key] === previous[key])) return;
    previous = size;
    canvas.style.width = size.displayWidth + 'px';
    canvas.style.height = size.displayHeight + 'px';
    emit(canvas, 'win-resize', size);
    onResize?.(size);
  }
  function setScaling(mode) {
    scaling = checkScaling(mode);
    surface.dataset.winScaling = mode;
    layout();
  }
  setScaling(scaling);
  const bounds = new ResizeObserver(layout);
  bounds.observe(surface);
  const source = new MutationObserver(layout);
  source.observe(canvas, { attributeFilter:['width','height'] });
  function destroy() {
    bounds.disconnect();
    source.disconnect();
    if (mode === undefined) delete surface.dataset.winScaling;
    else surface.dataset.winScaling = mode;
    [canvas.style.width, canvas.style.height] = original;
  }
  return { setScaling, destroy };
}

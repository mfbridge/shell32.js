/*! Shell32.js | Generated from src/shell32.js by tools/build.mjs */

// src/win-events.js
function listeners(signal) {
  return (target, type, handler, capture = false) => {
    target.addEventListener(type, handler, { capture, signal });
  };
}
function emit(target, type, detail) {
  target.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
}
function focusVisible(...targets) {
  for (const node of targets) {
    if (!node?.isConnected || node.disabled || !node.getClientRects().length || node.closest("[inert]")) continue;
    node.focus({ preventScroll: true });
    if (node.ownerDocument.activeElement === node) return;
  }
}

// src/win-resize.js
function enableWindowResize(frame, handle, place, signal) {
  const on = listeners(signal);
  const doc = frame.ownerDocument;
  const edges = doc.createElement("div");
  edges.className = "win-resize";
  edges.setAttribute("aria-hidden", "true");
  for (const side of ["n", "s", "w", "e", "nw", "ne", "sw", "se"]) {
    const edge = doc.createElement("span");
    edge.dataset.winResize = side;
    edges.append(edge);
  }
  frame.append(edges);
  signal.addEventListener("abort", () => {
    finish();
    edges.remove();
  }, { once: true });
  let sizing;
  function begin(side) {
    if (sizing || frame.matches("[data-win-maximized],[data-win-minimized]") || frame.closest(":fullscreen") || !frame.getClientRects().length) return false;
    sizing = {
      side,
      bounds: frame.getBoundingClientRect(),
      width: frame.style.width,
      height: frame.style.height,
      sized: frame.hasAttribute("data-win-sized")
    };
    return true;
  }
  function resize(dx, dy) {
    const { side, bounds } = sizing;
    const left = side.includes("w");
    const top = side.includes("n");
    const limit = parseFloat(getComputedStyle(frame).getPropertyValue("--win-bottom-inset")) || 0;
    const maxWidth = left ? bounds.right : doc.documentElement.clientWidth - bounds.left;
    const maxHeight = top ? bounds.bottom : doc.documentElement.clientHeight - limit - bounds.top;
    let width = bounds.width;
    let height = bounds.height;
    if (left || side.includes("e")) width = Math.min(maxWidth, width + (left ? -dx : dx));
    if (top || side.includes("s")) height = Math.min(maxHeight, height + (top ? -dy : dy));
    frame.style.width = Math.round(Math.max(80, width)) + "px";
    frame.style.height = Math.round(Math.max(32, height)) + "px";
    frame.setAttribute("data-win-sized", "");
    const actual = frame.getBoundingClientRect();
    place(left ? bounds.right - actual.width : bounds.left, top ? bounds.bottom - actual.height : bounds.top);
  }
  function finish(cancel = false) {
    if (!sizing) return;
    const { bounds, width, height, sized, pointer, grip } = sizing;
    sizing = void 0;
    doc.removeEventListener("keydown", cancelPointer, true);
    if (grip?.hasPointerCapture(pointer)) grip.releasePointerCapture(pointer);
    if (cancel) {
      frame.style.width = width;
      frame.style.height = height;
      frame.toggleAttribute("data-win-sized", sized);
      place(bounds.left, bounds.top);
    }
  }
  function cancelPointer(event) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    finish(true);
  }
  on(edges, "pointerdown", (event) => {
    const side = event.target.dataset.winResize;
    if (!side || !event.isPrimary || event.button !== 0 || !begin(side)) return;
    event.preventDefault();
    sizing.pointer = event.pointerId;
    sizing.x = event.clientX;
    sizing.y = event.clientY;
    sizing.grip = event.target;
    sizing.grip.setPointerCapture(event.pointerId);
    doc.addEventListener("keydown", cancelPointer, true);
  });
  on(edges, "pointermove", (event) => {
    if (sizing?.pointer !== event.pointerId) return;
    resize(event.clientX - sizing.x, event.clientY - sizing.y);
  });
  on(edges, "lostpointercapture", (event) => {
    if (sizing?.pointer === event.pointerId) finish();
  });
  on(edges, "pointercancel", (event) => {
    if (sizing?.pointer === event.pointerId) finish(true);
  });
  if (!handle) return;
  on(frame, "win-size", () => {
    if (!begin("se")) return;
    sizing.x = sizing.y = 0;
    handle.focus({ preventScroll: true });
  });
  on(handle, "blur", () => {
    if (sizing && sizing.pointer === void 0) finish();
  });
  on(handle, "keydown", (event) => {
    if (!sizing || sizing.pointer !== void 0 || event.target !== handle) return;
    const step = event.shiftKey ? 1 : 16;
    switch (event.key) {
      case "ArrowLeft":
        sizing.x -= step;
        break;
      case "ArrowRight":
        sizing.x += step;
        break;
      case "ArrowUp":
        sizing.y -= step;
        break;
      case "ArrowDown":
        sizing.y += step;
        break;
      case "Enter":
        finish();
        break;
      case "Escape":
        finish(true);
        break;
      default:
        return;
    }
    if (sizing) resize(sizing.x, sizing.y);
    event.preventDefault();
    event.stopPropagation();
  });
}

// src/win-drag.js
function clamp(value2, min, max) {
  return Math.min(Math.max(min, max), Math.max(min, value2));
}
function enableWindowDrag(frame, signal) {
  const on = listeners(signal);
  const handle = Array.from(frame.querySelectorAll("[data-win-drag-handle]")).find((element) => element.closest(".win-window") === frame);
  const draggable = frame.hasAttribute("data-win-draggable") && handle;
  if (!draggable && !frame.classList.contains("win-resizable")) return;
  const viewport = frame.ownerDocument.defaultView;
  let x = 0;
  let y = 0;
  let drag;
  let keyboardOrigin;
  function canMove() {
    return !frame.matches("[data-win-maximized],[data-win-minimized]") && !frame.closest(":fullscreen") && frame.getClientRects().length && viewport.getComputedStyle(frame).getPropertyValue("--win-draggable").trim() !== "0";
  }
  function move(nextX, nextY) {
    if (!canMove()) return;
    const bounds = frame.getBoundingClientRect();
    const caption = handle?.getBoundingClientRect();
    const width = frame.ownerDocument.documentElement.clientWidth;
    const height = frame.ownerDocument.documentElement.clientHeight;
    if (frame.closest(".shell32")?.hasAttribute("data-win-pixels")) {
      nextX += Math.round(bounds.left - x + nextX) - (bounds.left - x + nextX);
      nextY += Math.round(bounds.top - y + nextY) - (bounds.top - y + nextY);
    }
    x = clamp(nextX, x - bounds.left, x + width - bounds.right);
    const inset = parseFloat(viewport.getComputedStyle(frame).getPropertyValue("--win-bottom-inset")) || 0;
    const bottom = (frame.hasAttribute("data-win-sized") ? bounds.bottom : caption?.bottom ?? bounds.bottom) + inset;
    y = clamp(nextY, y - bounds.top, y + height - bottom);
    frame.style.setProperty("--win-x", x + "px");
    frame.style.setProperty("--win-y", y + "px");
  }
  const fit = () => move(x, y);
  const observer = new ResizeObserver(fit);
  observer.observe(frame);
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  on(viewport, "resize", fit);
  if (frame.classList.contains("win-resizable")) {
    enableWindowResize(frame, handle, (left, top) => {
      const bounds = frame.getBoundingClientRect();
      move(x + left - bounds.left, y + top - bounds.top);
    }, signal);
  }
  if (!draggable) return;
  on(handle, "pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0 || !canMove() || event.target.closest("button,a,input,select,textarea,summary,[contenteditable]")) return;
    drag = { id: event.pointerId, x: x - event.clientX, y: y - event.clientY };
    handle.setPointerCapture(event.pointerId);
  });
  on(handle, "pointermove", (event) => {
    if (drag?.id === event.pointerId) move(drag.x + event.clientX, drag.y + event.clientY);
  });
  on(handle, "lostpointercapture", (event) => {
    if (drag?.id === event.pointerId) drag = void 0;
  });
  on(frame, "win-move", () => {
    if (!canMove()) return;
    handle.focus({ preventScroll: true });
    keyboardOrigin = { x, y };
  });
  on(handle, "blur", () => {
    keyboardOrigin = void 0;
  });
  on(handle, "keydown", (event) => {
    if (event.defaultPrevented || event.target !== handle || !(event.altKey || keyboardOrigin) || !canMove()) return;
    const step = event.shiftKey ? 1 : 16;
    switch (event.key) {
      case "ArrowLeft":
        move(x - step, y);
        break;
      case "ArrowRight":
        move(x + step, y);
        break;
      case "ArrowUp":
        move(x, y - step);
        break;
      case "ArrowDown":
        move(x, y + step);
        break;
      case "Home":
        move(0, 0);
        break;
      case "Escape":
        if (!keyboardOrigin) return;
        move(keyboardOrigin.x, keyboardOrigin.y);
        keyboardOrigin = void 0;
        break;
      case "Enter":
        if (!keyboardOrigin) return;
        keyboardOrigin = void 0;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
}

// src/win-pixels.js
function captionStrip(canvas, width, origin, end, first, last, paired) {
  canvas.width = width;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  function rgb(color) {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data;
  }
  const from = rgb(first);
  const to = rgb(last);
  const row = context.createImageData(width, 1);
  const length = Math.max(1, end - origin);
  const span = paired ? Math.ceil(length / 16) * 16 : length;
  const padding = Math.floor((span - length) / 2);
  const unit = paired ? 256 : 16777216;
  const step = [0, 1, 2].map((i) => Math.trunc((to[i] - from[i]) * unit / span));
  for (let x = 0; x < width; x++) {
    const offset = x - origin;
    const sample = paired ? Math.floor((offset + padding) / 2) * 2 : offset;
    for (let i = 0; i < 3; i++) {
      row.data[x * 4 + i] = x < origin ? from[i] : x >= end ? to[i] : from[i] + Math.floor(step[i] * sample / unit);
    }
    row.data[x * 4 + 3] = 255;
  }
  context.putImageData(row, 0, 0);
  return 'url("' + canvas.toDataURL() + '") left top / 100% 100%';
}
function rowThumb(canvas, list) {
  const count = Number(list.dataset.winRows);
  const visible = Math.floor(list.clientHeight * count / list.scrollHeight);
  const track = list.clientHeight - 32;
  const length = Math.max(8, Math.round(track * visible / count));
  if (!Number.isFinite(count) || count <= 0 || track < 17 || !visible || length >= 17 || list.scrollHeight <= list.clientHeight) return;
  canvas.width = 16;
  canvas.height = length;
  const ctx = canvas.getContext("2d");
  const css = getComputedStyle(list);
  function layer2(color, x, y, width, height) {
    ctx.fillStyle = css.getPropertyValue("--" + color).trim();
    ctx.fillRect(x, y, width, height);
  }
  layer2("dark", 0, 0, 16, length);
  layer2("win-edge", 0, 0, 15, length - 1);
  layer2("shade", 1, 1, 14, length - 2);
  layer2("light", 1, 1, 13, length - 3);
  layer2("face", 2, 2, 12, length - 4);
  return 'url("' + canvas.toDataURL() + '")';
}
function bindPixelRendering(root, signal) {
  const on = listeners(signal);
  const canvas = root.ownerDocument.createElement("canvas");
  const watched = /* @__PURE__ */ new Map();
  const lists = /* @__PURE__ */ new Set();
  const belongs = (element) => root.contains(element) && element.closest(".shell32") === root;
  function positionThumb(list) {
    const value2 = list.scrollTop / (list.scrollHeight - list.clientHeight);
    list.style.setProperty("--win-row-position", (value2 || 0) * 100 + "%");
  }
  function clearThumb(list) {
    list.removeAttribute("data-win-short-thumb");
    list.style.removeProperty("--win-row-thumb");
    list.style.removeProperty("--win-row-position");
  }
  function paintList(list) {
    const thumb = rowThumb(canvas, list);
    list.toggleAttribute("data-win-short-thumb", !!thumb);
    if (thumb) {
      list.style.setProperty("--win-row-thumb", thumb);
      positionThumb(list);
    } else {
      list.style.removeProperty("--win-row-thumb");
      list.style.removeProperty("--win-row-position");
    }
  }
  on(root, "scroll", (event) => {
    if (lists.has(event.target) && event.target.hasAttribute("data-win-short-thumb")) {
      positionThumb(event.target);
    }
  }, true);
  function paint(caption) {
    const width = caption.offsetWidth;
    if (!width || !watched.has(caption)) return;
    const style = getComputedStyle(caption);
    const property = (name) => style.getPropertyValue("--win-" + name).trim();
    const start = parseInt(property("caption-origin"), 10) || 0;
    const end = width - (parseInt(property("caption-cut"), 10) || 0);
    const args = [
      width,
      start,
      end,
      property("caption-start"),
      property("caption-end"),
      property("caption-pairs") === "1"
    ];
    const key = args.join("|");
    if (watched.get(caption) === key) return;
    caption.style.setProperty("--win-strip", captionStrip(canvas, ...args));
    watched.set(caption, key);
  }
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (lists.has(target)) paintList(target);
      else paint(target);
    }
  });
  function refresh() {
    const active = root.hasAttribute("data-win-pixels");
    for (const list of lists) {
      if (!active || !belongs(list) || !list.hasAttribute("data-win-rows")) {
        sizes.unobserve(list);
        lists.delete(list);
        clearThumb(list);
      }
    }
    for (const caption of watched.keys()) {
      if (!active || !belongs(caption) || !caption.matches(".win-caption")) {
        sizes.unobserve(caption);
        watched.delete(caption);
        caption.style.removeProperty("--win-strip");
      }
    }
    if (!active) return;
    for (const list of root.querySelectorAll("[data-win-rows]")) {
      if (!belongs(list)) continue;
      if (!lists.has(list)) {
        lists.add(list);
        sizes.observe(list);
      }
      paintList(list);
    }
    for (const caption of root.querySelectorAll(".win-caption")) {
      if (!belongs(caption)) continue;
      if (!watched.has(caption)) {
        watched.set(caption, null);
        sizes.observe(caption);
      }
      paint(caption);
    }
  }
  on(root, "input", (event) => {
    if (event.target.matches("select.win-theme") && belongs(event.target)) refresh();
  });
  on(root, "reset", () => requestAnimationFrame(() => {
    if (!signal.aborted) refresh();
  }));
  const changes = new MutationObserver((records) => {
    if (!root.hasAttribute("data-win-pixels") && !watched.size && !lists.size) return;
    for (const { target, type, addedNodes, removedNodes, oldValue } of records) {
      if (target === root || lists.has(target) || target.closest(".win-caption,[data-win-rows]") || type === "attributes" && (watched.has(target) || target.matches(".win-window") || oldValue?.split(" ").includes("win-window")) || [...addedNodes, ...removedNodes].some((node) => node.nodeType === 1 && (node.matches(".win-caption,[data-win-rows]") || node.querySelector(".win-caption,[data-win-rows]")))) {
        refresh();
        break;
      }
    }
  });
  changes.observe(root, { subtree: true, childList: true, attributeOldValue: true, attributeFilter: [
    "data-win-theme",
    "data-win-pixels",
    "data-win-inactive",
    "data-win-rows",
    "class"
  ] });
  signal.addEventListener("abort", () => {
    changes.disconnect();
    sizes.disconnect();
    for (const caption of watched.keys()) caption.style.removeProperty("--win-strip");
    for (const list of lists) clearThumb(list);
    watched.clear();
    lists.clear();
  }, { once: true });
  refresh();
  return refresh;
}

// src/win-report.js
function bindReport(report, signal) {
  const table = report.querySelector("table");
  if (!table) return;
  table.setAttribute("role", "grid");
  bindSelection(report, table, "tbody tr", report.dataset.winSelectable === "multiple", signal);
}
function bindSelection(report, table, selector, multiple, signal) {
  const on = listeners(signal);
  const desktop = report === table;
  table.setAttribute("aria-multiselectable", multiple);
  let current;
  let anchor;
  let prefix = "";
  let lastTyped = 0;
  const allRows = () => desktop ? [...table.querySelectorAll(selector)] : Array.from(table.tBodies).flatMap((body) => Array.from(body.rows));
  const enabled = (row) => !row.hidden && row.getAttribute("aria-disabled") !== "true";
  const rows = () => allRows().filter(enabled);
  const selected = (row) => row.getAttribute("aria-selected") === "true";
  function refresh() {
    const items = rows();
    if (!items.includes(current)) current = items.find(selected) || items[0];
    if (!items.includes(anchor)) anchor = current;
    for (const row of allRows()) {
      if (desktop) row.setAttribute("role", "option");
      row.tabIndex = row === current ? 0 : -1;
      if (!enabled(row) || !row.hasAttribute("aria-selected")) row.setAttribute("aria-selected", "false");
    }
  }
  refresh();
  const observer = new MutationObserver(refresh);
  signal?.addEventListener("abort", () => observer.disconnect(), { once: true });
  observer.observe(table, {
    childList: true,
    subtree: true,
    attributeFilter: ["hidden", "aria-disabled"]
  });
  function select(items, predicate) {
    let changed = false;
    for (const row of items) {
      const on2 = predicate(row);
      if (selected(row) === on2) continue;
      row.setAttribute("aria-selected", on2);
      changed = true;
    }
    if (changed) report.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function focus(row) {
    if (current) current.tabIndex = -1;
    current = row;
    row.tabIndex = 0;
    row.focus({ preventScroll: true });
    const bounds = report.getBoundingClientRect();
    const top = bounds.top + report.clientTop + (table.tHead?.offsetHeight || 0);
    const bottom = bounds.top + report.clientTop + report.clientHeight;
    const rect = row.getBoundingClientRect();
    if (rect.top < top) report.scrollTop += rect.top - top;
    else if (rect.bottom > bottom) report.scrollTop += rect.bottom - bottom;
    if (desktop || report.dataset.winView === "list") {
      const left = bounds.left + report.clientLeft;
      if (rect.left < left) report.scrollLeft += rect.left - left;
      if (rect.right > left + report.clientWidth) report.scrollLeft += rect.right - left - report.clientWidth;
    }
  }
  function choose(items, row, event, moving = false) {
    const ctrl = multiple && (event.ctrlKey || event.metaKey);
    focus(row);
    if (multiple && event.shiftKey) {
      const a = items.indexOf(anchor);
      const b = items.indexOf(row);
      const range = new Set(items.slice(Math.min(a, b), Math.max(a, b) + 1));
      select(items, (item) => range.has(item) || ctrl && selected(item));
    } else if (!ctrl || !moving) {
      anchor = row;
      select(items, (item) => item === row ? !ctrl || !selected(item) : ctrl && selected(item));
    }
  }
  const interactive = "a,button,input,select,textarea,[contenteditable]";
  function selectContextRow(event) {
    if (event.target.closest(interactive)) return;
    const row = event.target.closest(selector);
    const items = rows();
    if (!items.includes(row)) return;
    if (selected(row)) focus(row);
    else choose(items, row, {});
  }
  on(report, "contextmenu", selectContextRow);
  on(report, "keydown", (event) => {
    if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") selectContextRow(event);
  });
  on(report, "click", (event) => {
    if (event.target.closest(interactive)) return;
    const items = rows();
    const row = event.target.closest(selector);
    if (items.includes(row)) choose(items, row, event);
    else if (event.target === report || event.target === table || event.target.matches("tbody")) select(items, () => false);
  });
  function activate(row) {
    if (row && enabled(row)) row.dispatchEvent(new CustomEvent("win-activate", { bubbles: true }));
  }
  on(table, "dblclick", (event) => {
    if (!event.target.closest(interactive)) activate(event.target.closest(selector));
  });
  on(table, "keydown", (event) => {
    if (event.altKey || event.target !== current) return;
    const items = rows();
    const index = items.indexOf(current);
    if (index < 0) return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (event.key === "Enter") {
      activate(current);
    } else if (multiple && ctrl && event.key.toLowerCase() === "a") {
      select(items, () => true);
    } else if (event.key === " ") {
      choose(items, current, event);
    } else {
      const grid = desktop || ["icons", "small", "list"].includes(report.dataset.winView);
      const vertical = desktop || report.dataset.winView === "list";
      const axis = vertical ? "offsetLeft" : "offsetTop";
      const wrap = grid ? items.findIndex((item) => item[axis] !== items[0][axis]) : 1;
      const stride = wrap === -1 ? items.length : wrap;
      const step = vertical ? 1 : stride;
      const page = step * Math.max(1, Math.floor((report.clientHeight - (table.tHead?.offsetHeight || 0)) / current.offsetHeight) - 1);
      let next;
      switch (event.key) {
        case "ArrowUp":
          next = index - step;
          break;
        case "ArrowDown":
          next = index + step;
          break;
        case "ArrowLeft":
          if (!grid) return;
          next = index - (vertical ? stride : 1);
          break;
        case "ArrowRight":
          if (!grid) return;
          next = index + (vertical ? stride : 1);
          break;
        case "Home":
          next = 0;
          break;
        case "End":
          next = items.length - 1;
          break;
        case "PageUp":
          next = index - page;
          break;
        case "PageDown":
          next = index + page;
          break;
        default: {
          if (ctrl || event.key.length !== 1) return;
          const key = event.key.toLocaleLowerCase();
          prefix = event.timeStamp - lastTyped < 750 && prefix !== key ? prefix + key : key;
          lastTyped = event.timeStamp;
          for (let i = prefix.length === 1 ? 1 : 0; i <= items.length; i++) {
            const candidate = (index + i) % items.length;
            const label = desktop ? items[candidate] : items[candidate].cells[0];
            if (label?.textContent.trim().toLocaleLowerCase().startsWith(prefix)) {
              next = candidate;
              break;
            }
          }
          if (next === void 0) return;
        }
      }
      choose(items, items[Math.max(0, Math.min(next, items.length - 1))], event, true);
    }
    event.preventDefault();
  });
}

// src/win-popup.js
function commandLabel(document2, text) {
  const span = document2.createElement("span");
  for (const part of text.split("	")[0].match(/&&|&.|[^&]+|&/g) || []) {
    if (part === "&&") span.append("&");
    else if (part.length === 2 && part[0] === "&") {
      const key = document2.createElement("u");
      key.textContent = part[1];
      span.append(key);
    } else span.append(part);
  }
  return span;
}
var commandsByNode = /* @__PURE__ */ new WeakMap();
var value = (option) => typeof option === "function" ? option() : option;
function syncCommand(node) {
  const item = commandsByNode.get(node);
  if (!item) return;
  node.disabled = !item.run || value(item.enabled) === false;
  if (item.checked !== void 0) {
    node.setAttribute(node.role ? "aria-checked" : "aria-pressed", Boolean(value(item.checked)));
  }
}
function itemLabel(document2, item) {
  const label = commandLabel(document2, item.label);
  if (item.icon) {
    const icon = document2.createElement("i");
    icon.className = item.icon;
    icon.setAttribute("aria-hidden", "true");
    label.prepend(icon);
  }
  return label;
}
function commandButton(document2, item, close, toolbar = false) {
  const button = document2.createElement("button");
  button.type = "button";
  commandsByNode.set(button, item);
  if (toolbar) button.className = "win-button";
  else {
    button.tabIndex = -1;
    button.role = item.radio ? "menuitemradio" : item.checked === void 0 ? "menuitem" : "menuitemcheckbox";
  }
  if (item.id !== void 0) button.dataset.command = item.id;
  if (item.command) button.dataset.winCommand = item.command;
  if (item.default) button.setAttribute("data-default", "");
  if (item.hint) button.dataset.winHint = item.hint;
  if (item.tooltip) button.dataset.winTip = item.tooltip;
  button.append(itemLabel(document2, item));
  const shortcut = item.shortcut || item.label.split("	")[1];
  if (shortcut && !toolbar) {
    const key = document2.createElement("span");
    key.className = "menu-key";
    key.textContent = shortcut;
    button.append(key);
  }
  syncCommand(button);
  button.addEventListener("click", () => {
    syncCommand(button);
    if (button.disabled) return;
    close?.(true);
    item.run();
    syncCommand(button);
  });
  return button;
}
function windowMenuItems(commands2) {
  const items = [];
  for (const [name, run] of Object.entries(commands2)) {
    if (name === "Close" && items.length) items.push(null);
    const label = name === "Minimize" ? "Mi&nimize" : name === "Maximize" ? "Ma&ximize" : "&" + name;
    items.push({ command: name, label, run, default: name === "Close" });
  }
  return items;
}
function renderPopup(list, items, close) {
  const document2 = list.ownerDocument;
  list.replaceChildren();
  list.classList.add("items");
  list.role = "menu";
  list.tabIndex = -1;
  for (const item of items) {
    if (!item) {
      list.append(document2.createElement("hr"));
      continue;
    }
    if (item.children) {
      const branch = document2.createElement("details");
      const summary = document2.createElement("summary");
      summary.append(itemLabel(document2, item));
      summary.role = "menuitem";
      summary.tabIndex = -1;
      summary.setAttribute("aria-haspopup", "menu");
      const nested = document2.createElement("div");
      renderPopup(nested, item.children, close);
      branch.append(summary, nested);
      list.append(branch);
      continue;
    }
    list.append(commandButton(document2, item, close));
  }
}
var commands = (menu) => [...menu.querySelectorAll(
  ":scope > button:enabled, :scope > a[href], :scope > details > summary"
)].filter((item) => item.getClientRects().length && item.getAttribute("aria-disabled") !== "true");
function mnemonic(item) {
  return (item.querySelector("u")?.textContent || item.textContent.trim()).charAt(0).toLowerCase();
}
function closeBranches(menu, except) {
  for (const branch of menu.querySelectorAll(":scope > details[open]")) {
    if (branch !== except) {
      branch.open = false;
      for (const nested of branch.querySelectorAll("details[open]")) nested.open = false;
    }
  }
}
function expand(summary) {
  const branch = summary.parentElement;
  closeBranches(branch.parentElement, branch);
  branch.open = true;
  const popup = branch.querySelector(":scope > .items");
  const viewport = branch.ownerDocument.documentElement;
  popup.style.translate = "";
  const rect = popup.getBoundingClientRect();
  const left = branch.getBoundingClientRect().left - rect.width + 3;
  const x = rect.right <= viewport.clientWidth ? 0 : left >= 0 || branch.getBoundingClientRect().left > viewport.clientWidth - rect.left ? Math.max(0, left) - rect.left : viewport.clientWidth - rect.right;
  const bottom = branch.closest(".win-start-menu")?.getBoundingClientRect().bottom ?? viewport.clientHeight;
  const y = Math.max(-rect.top, Math.min(0, bottom - rect.bottom));
  popup.style.translate = Math.round(x) + "px " + Math.round(y) + "px";
  return popup;
}
function bindPopupTracking(host, signal) {
  const on = listeners(signal);
  signal?.addEventListener("abort", clearPending, { once: true });
  let timer;
  let lastX;
  function clearPending() {
    clearTimeout(timer);
    host.removeAttribute("data-win-crossing");
  }
  for (const type of ["pointerleave", "pointerdown", "keydown"]) on(host, type, clearPending);
  on(host, "pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    clearPending();
    host.removeAttribute("data-win-keyboard");
    const dx = event.clientX - lastX;
    lastX = event.clientX;
    const menu = event.target.closest(".items");
    if (!menu) return;
    const item = event.target.closest("button:enabled,a[href],summary");
    const summary = event.target.closest(".items > details > summary");
    const branch = menu.querySelector(":scope > details[open]");
    function follow() {
      clearPending();
      if (!menu.isConnected || !menu.getClientRects().length) return;
      for (const panel of host.querySelectorAll(":scope > .items:has(> details[open])")) {
        if (!panel.contains(menu)) closeBranches(panel);
      }
      if (item && item !== host.ownerDocument.activeElement) item.focus({ preventScroll: true });
      if (summary) {
        if (!summary.parentElement.open) expand(summary);
      } else if (event.target.closest("button,a,hr")) closeBranches(menu);
    }
    if (branch && !branch.contains(event.target)) {
      const bounds = branch.querySelector(".items").getBoundingClientRect();
      const toward = dx > 0 ? event.clientX < bounds.left : dx < 0 && event.clientX > bounds.right;
      if (toward) {
        host.setAttribute("data-win-crossing", "");
        timer = setTimeout(follow, 280);
        return;
      }
    }
    follow();
  });
  on(host, "click", (event) => {
    const summary = event.target.closest(".items > details > summary");
    if (!summary) return;
    event.preventDefault();
    expand(summary);
  });
}
function focusCommand(menu, last = false) {
  if (menu) commands(menu).at(last ? -1 : 0)?.focus({ preventScroll: true });
}
function navigatePopup(event, host, root) {
  const { key, target } = event;
  const menu = target.closest(".items") || root;
  const items = commands(menu);
  const index = items.indexOf(target);
  let next;
  if (key === "ArrowDown") next = (index + 1) % items.length;
  else if (key === "ArrowUp") next = index <= 0 ? items.length - 1 : index - 1;
  else if (key === "Home") next = 0;
  else if (key === "End") next = items.length - 1;
  else if ((key === "ArrowLeft" || key === "Escape") && target.matches(".items details[open] > summary")) {
    closeBranches(menu);
  } else if ((key === "ArrowLeft" || key === "Escape") && menu !== root) {
    const branch = menu.parentElement;
    closeBranches(branch.parentElement);
    branch.querySelector("summary").focus({ preventScroll: true });
  } else {
    let item;
    if (["Enter", " "].includes(key) || key === "ArrowRight" && target.matches(".items summary")) {
      item = items[index];
    } else if (key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      item = items.find((candidate) => mnemonic(candidate) === key.toLowerCase());
    }
    if (!item) return false;
    if (item.matches("summary")) focusCommand(expand(item));
    else item.click();
  }
  if (next !== void 0) {
    closeBranches(menu);
    items[next]?.focus();
  }
  host.setAttribute("data-win-keyboard", "");
  event.preventDefault();
  return true;
}

// src/win-menu.js
function matchesShortcut(event, shortcut) {
  const parts = shortcut.toLowerCase().split("+").map((part) => part.trim());
  const key = parts.pop();
  return key === event.key.toLowerCase() && event.ctrlKey === parts.includes("ctrl") && event.altKey === parts.includes("alt") && event.shiftKey === parts.includes("shift") && event.metaKey === parts.includes("meta");
}
function placeDropdown(summary) {
  const popup = summary.nextElementSibling;
  if (!popup) return;
  const viewport = summary.ownerDocument.documentElement;
  const anchor = summary.getBoundingClientRect();
  popup.toggleAttribute("data-scroll", popup.scrollHeight > viewport.clientHeight);
  popup.style.translate = "";
  const rect = popup.getBoundingClientRect();
  const dx = Math.max(-rect.left, Math.min(0, viewport.clientWidth - rect.right));
  const above = anchor.top - rect.height;
  const top = rect.bottom <= viewport.clientHeight ? rect.top : Math.max(0, above >= 0 ? above : viewport.clientHeight - rect.height);
  popup.style.translate = Math.round(dx) + "px " + Math.round(top - rect.top) + "px";
}
function bindMenuBar(bar, signal) {
  const on = listeners(signal);
  const document2 = bar.ownerDocument;
  const active = () => bar.querySelector(":scope > details[open]");
  const command = (target) => target.closest(".items > button:enabled, .items > a[href]");
  let press;
  let altPending = false;
  let previousFocus;
  bindPopupTracking(bar, signal);
  bar.setAttribute("data-win-menu-bound", "");
  const root = bar.closest(".shell32") || bar.parentElement;
  const frame = bar.closest(".win-window");
  const belongs = (target) => root.contains(target) && !target.closest(".win-context,[data-win-system-menu]") && (!frame || !target.closest(".win-window") || frame.contains(target)) && (!target.closest(".shell32") || target.closest(".shell32") === root);
  let shortcuts = [];
  let generated = false;
  let focusTarget;
  let opened = false;
  function notify(next) {
    if (opened === next) return;
    opened = next;
    emit(bar, "win-menu", { open: next });
  }
  function refresh() {
    for (const button of bar.querySelectorAll(".items button")) syncCommand(button);
  }
  function close(restore = false) {
    const target = previousFocus;
    previousFocus = null;
    cancel();
    if (restore) focusVisible(focusTarget, target);
  }
  function setMenu(items, { accelerators = true, returnFocus } = {}) {
    close(bar.contains(document2.activeElement));
    focusTarget = returnFocus;
    generated = true;
    bar.replaceChildren();
    shortcuts = [];
    for (const item of items) {
      const group = document2.createElement("details");
      const summary = document2.createElement("summary");
      summary.append(commandLabel(document2, item.label));
      const popup = document2.createElement("div");
      renderPopup(popup, item.children);
      group.append(summary, popup);
      bar.append(group);
    }
    if (accelerators) {
      shortcuts = [...bar.querySelectorAll(".menu-key")].map((key) => ({
        button: key.parentElement,
        shortcut: key.textContent
      }));
    }
    bar.hidden = !items.length;
  }
  signal?.addEventListener("abort", () => {
    close();
    bar.removeAttribute("data-win-menu-bound");
    if (generated) bar.replaceChildren();
    shortcuts = [];
  }, { once: true });
  on(document2.defaultView, "resize", () => {
    const group = active();
    if (group) placeDropdown(group.firstElementChild);
  });
  on(bar, "toggle", (event) => {
    if (event.target.parentElement !== bar) return;
    const menu = active();
    if (menu) placeDropdown(menu.firstElementChild);
    notify(Boolean(menu));
  }, true);
  function heading(target) {
    const summary = target.closest("summary");
    return summary?.parentElement.parentElement === bar ? summary : null;
  }
  function closeMenus() {
    for (const menu of bar.querySelectorAll("details[open]")) menu.open = false;
  }
  function hideMenus() {
    press = null;
    bar.removeAttribute("data-win-keyboard");
    closeMenus();
  }
  function cancel() {
    hideMenus();
    notify(false);
  }
  function open(summary) {
    if (!bar.contains(document2.activeElement)) previousFocus = document2.activeElement;
    refresh();
    closeMenus();
    summary.parentElement.open = true;
    placeDropdown(summary);
    notify(true);
    summary.focus({ preventScroll: true });
  }
  on(bar, "pointerdown", (event) => {
    altPending = false;
    bar.removeAttribute("data-win-keyboard");
    if (!bar.contains(document2.activeElement)) previousFocus = document2.activeElement;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const summary = heading(event.target);
    if (!summary && !active()) return;
    if (!event.target.closest("details")) return cancel();
    press = { id: event.pointerId, item: command(event.target), closeOnRelease: summary?.parentElement.open };
    if (summary && !press.closeOnRelease) open(summary);
  });
  on(bar, "pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const summary = heading(event.target);
    if (summary && !summary.parentElement.open && active()) {
      if (press) press.closeOnRelease = false;
      open(summary);
    }
  });
  on(bar, "dragstart", (event) => event.preventDefault());
  on(document2, "pointerup", (event) => {
    if (press?.id !== event.pointerId) return;
    const { item, closeOnRelease } = press;
    press = null;
    if (!bar.contains(event.target) || heading(event.target) && closeOnRelease) {
      close(true);
      return;
    }
    const target = command(event.target);
    if (target && target !== item) target.click();
  });
  on(bar, "click", (event) => {
    const summary = heading(event.target);
    if (summary) {
      event.preventDefault();
      if (event.pointerType !== "mouse" || !event.detail) {
        if (summary.parentElement.open) cancel();
        else open(summary);
      }
    } else if (!active()) notify(false);
  });
  on(bar, "click", (event) => {
    if (!command(event.target)) return;
    const target = previousFocus;
    previousFocus = null;
    hideMenus();
    if (bar.contains(document2.activeElement)) focusVisible(focusTarget, target);
  }, true);
  function dismissOutside(event) {
    if (!bar.contains(event.target)) {
      previousFocus = null;
      altPending = false;
      if (active()) cancel();
    }
  }
  on(document2, "pointerdown", dismissOutside);
  on(document2, "focusin", dismissOutside);
  on(document2, "keydown", (event) => {
    if (event.key !== "Alt") altPending = false;
  }, true);
  const headings = () => [...bar.querySelectorAll(":scope > details > summary")].filter((item) => item.getClientRects().length && item.getAttribute("aria-disabled") !== "true");
  function toggleBar() {
    if (bar.contains(document2.activeElement)) {
      cancel();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      else document2.activeElement.blur();
      previousFocus = null;
    } else {
      previousFocus = document2.activeElement;
      headings()[0]?.focus({ preventScroll: true });
    }
  }
  function openKeyboard(summary, last = false) {
    open(summary);
    bar.setAttribute("data-win-keyboard", "");
    focusCommand(summary.parentElement.querySelector(":scope > .items"), last);
  }
  on(document2, "keydown", (event) => {
    const { key, target } = event;
    altPending = false;
    if (event.defaultPrevented || event.isComposing || !belongs(target) || !bar.getClientRects().length || !bar.children.length || document2.querySelector("dialog:modal")?.contains(bar) === false) return;
    if (!target.closest("input,textarea,select,[contenteditable]")) {
      const accelerator = shortcuts.find((entry) => matchesShortcut(event, entry.shortcut));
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
    if (key === "Alt") {
      altPending = !event.repeat;
      event.preventDefault();
      return;
    }
    if (event.altKey && key.length === 1) {
      const match = headings().find((item) => mnemonic(item) === key.toLowerCase());
      if (!match) return;
      openKeyboard(match);
    } else if (key === "F10" && !event.shiftKey) {
      toggleBar();
    } else {
      const menu = active();
      if (!menu && !bar.contains(target)) return;
      const popup = menu?.querySelector(":scope > .items");
      if (popup && navigatePopup(event, bar, popup)) return;
      const current = menu?.querySelector("summary") || heading(target);
      if (!current) return;
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const items = headings();
        const next = items[(items.indexOf(current) + (key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
        if (menu) openKeyboard(next);
        else next.focus();
      } else if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
        openKeyboard(current, key === "ArrowUp");
      } else if (key === "Tab" && menu) {
        cancel();
        current.focus({ preventScroll: true });
        return;
      } else if (key === "Escape") {
        if (focusTarget) close(true);
        else if (!menu) toggleBar();
        else {
          cancel();
          current.focus({ preventScroll: true });
        }
      } else return;
    }
    event.preventDefault();
  });
  on(document2, "keyup", (event) => {
    if (event.key !== "Alt" || !altPending) return;
    altPending = false;
    event.preventDefault();
    toggleBar();
  });
  on(document2, "pointercancel", (event) => {
    if (press?.id === event.pointerId) cancel();
  });
  on(document2.defaultView, "blur", () => {
    altPending = false;
    cancel();
  });
  return { setMenu, refresh, close };
}
function bindWindowMenu(frame, { getCommands, toggleMaximize }, signal) {
  const on = listeners(signal);
  const caption = frame.querySelector(".win-caption");
  const trigger = caption.querySelector("[data-win-system-button]");
  const menu = caption.querySelector("[data-win-system-menu]");
  const document2 = frame.ownerDocument;
  let previousFocus;
  bindPopupTracking(caption, signal);
  signal?.addEventListener("abort", () => close(), { once: true });
  function close(restoreFocus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) (previousFocus?.isConnected ? previousFocus : trigger).focus({ preventScroll: true });
  }
  function open(point) {
    previousFocus = document2.activeElement;
    renderPopup(menu, windowMenuItems(getCommands()), close);
    menu.hidden = false;
    menu.toggleAttribute("data-scroll", menu.scrollHeight > menu.clientHeight);
    const bounds = caption.getBoundingClientRect();
    const viewport = document2.documentElement;
    const x = Math.min(point?.clientX ?? bounds.left, viewport.clientWidth - menu.offsetWidth);
    const y = point?.clientY ?? bounds.bottom;
    const top = y + menu.offsetHeight <= viewport.clientHeight ? y : Math.max(0, (point?.clientY ?? bounds.top) - menu.offsetHeight);
    menu.style.left = Math.round(Math.max(0, x) - bounds.left) + "px";
    menu.style.top = Math.round(Math.max(0, top) - bounds.top) + "px";
    trigger.setAttribute("aria-expanded", "true");
    caption.toggleAttribute("data-win-keyboard", !point);
    menu.focus({ preventScroll: true });
    if (!point) focusCommand(menu);
  }
  on(trigger, "click", () => menu.hidden ? open() : close(true));
  on(caption, "contextmenu", (event) => {
    if (event.target.closest("[data-win-system-menu],.win-window-controls")) return;
    event.preventDefault();
    if (menu.hidden) open(event.button === 2 ? event : void 0);
  });
  on(caption, "dblclick", (event) => {
    if (!event.target.closest("button,[data-win-system-menu]")) {
      close(true);
      toggleMaximize();
    }
  });
  on(frame, "keydown", (event) => {
    if (event.altKey && event.code === "Space" && !event.repeat || caption.contains(event.target) && (event.key === "ContextMenu" || event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      if (menu.hidden) open();
    }
  });
  on(menu, "keydown", (event) => {
    if (navigatePopup(event, caption, menu)) return;
    if (event.key === "Tab") {
      close(true);
      return;
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      close(true);
      event.preventDefault();
    }
  });
  on(document2, "pointerdown", (event) => {
    if (!menu.contains(event.target) && !trigger.contains(event.target)) close();
  });
  on(caption, "focusout", (event) => {
    if (!caption.contains(event.relatedTarget)) close();
  });
}

// src/win-hints.js
var nextTooltip = 0;
function bindHints(root, signal) {
  const on = listeners(signal);
  const doc = root.ownerDocument;
  root.setAttribute("data-win-hints", "");
  const tip = doc.createElement("div");
  tip.role = "tooltip";
  tip.id = "win-tip-" + ++nextTooltip;
  tip.className = "win-tooltip";
  let timer, current, status, description;
  function hide() {
    clearTimeout(timer);
    tip.remove();
    if (current) {
      if (description) current.setAttribute("aria-describedby", description);
      else current.removeAttribute("aria-describedby");
    }
    if (status) status.hidden = true;
    status = current = null;
  }
  function show(event) {
    const item = event.target.closest("[data-win-tip],[data-win-hint]");
    if (!item || item === current || item.closest(".shell32") !== root) return;
    hide();
    current = item;
    description = item.getAttribute("aria-describedby");
    status = item.closest(".win-window")?.querySelector("[data-win-status-hint]");
    if (status && item.dataset.winHint) {
      status.textContent = item.dataset.winHint;
      status.hidden = false;
    }
    if (!item.dataset.winTip) return;
    timer = setTimeout(() => {
      if (!item.getClientRects().length) return;
      tip.textContent = item.dataset.winTip;
      item.setAttribute("aria-describedby", [description, tip.id].filter(Boolean).join(" "));
      (item.closest("dialog:modal") || (root === doc.documentElement ? doc.body : root)).append(tip);
      const rect = item.getBoundingClientRect();
      const { clientWidth, clientHeight } = doc.documentElement;
      tip.style.left = Math.max(0, Math.min(rect.left, clientWidth - tip.offsetWidth)) + "px";
      tip.style.top = Math.max(0, rect.bottom + 4 + tip.offsetHeight > clientHeight ? rect.top - tip.offsetHeight - 4 : rect.bottom + 4) + "px";
    }, 500);
  }
  for (const type of ["pointerover", "focusin"]) on(root, type, show);
  for (const type of ["pointerout", "focusout"]) on(root, type, (event) => {
    if (current?.contains(event.target) && !current.contains(event.relatedTarget)) hide();
  });
  on(root, "pointerdown", hide, true);
  on(root, "keydown", (event) => {
    if (event.key === "Escape") hide();
  }, true);
  on(root, "win-menu", hide);
  signal.addEventListener("abort", () => {
    hide();
    root.removeAttribute("data-win-hints");
  }, { once: true });
}

// src/win-mount.js
var shells = /* @__PURE__ */ new WeakMap();
function guardKeyReleases(root, signal) {
  const on = listeners(signal);
  const held = /* @__PURE__ */ new Set();
  on(root, "keydown", (event) => {
    if (event.repeat) return;
    const key = event.code || event.key;
    if (event.target.closest("dialog,.win-menu-bar,.win-context,.win-caption,.win-toolbar")) held.add(key);
    else held.delete(key);
  }, true);
  on(root, "keyup", (event) => {
    if (held.delete(event.code || event.key) && event.target.matches("canvas")) {
      event.stopPropagation();
    }
  }, true);
  on(root.ownerDocument.defaultView, "blur", () => held.clear());
}
function mountShell(root) {
  if (shells.has(root)) return shells.get(root);
  if (!root.matches(".shell32")) throw new TypeError("Expected a .shell32 root");
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const widgets = /* @__PURE__ */ new Map();
  const owned = (node) => node.closest(".shell32") === root;
  const find = (selector) => [...root.querySelectorAll(selector)].filter(owned);
  const refreshPixels = bindPixelRendering(root, signal);
  bindHints(root, signal);
  guardKeyReleases(root, signal);
  function openPage(name) {
    const pages = find("[data-win-page]");
    const active = pages.find((page) => page.dataset.winPage === name);
    if (!active) return false;
    for (const page of pages) page.hidden = page !== active;
    for (const link of find("button[data-win-open]")) {
      if (link.dataset.winOpen === name) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    root.dataset.winPageType = active.dataset.winType || "window";
    return true;
  }
  function refresh() {
    if (signal.aborted) return;
    const next = /* @__PURE__ */ new Map();
    function collect(selector, bind) {
      for (const node of find(selector)) {
        if (!node.closest("[inert]")) next.set(node, bind);
      }
    }
    collect(".win-menu-bar", bindMenuBar);
    collect(".win-report[data-win-selectable]", bindReport);
    collect(".win-window:is([data-win-draggable],.win-resizable)", enableWindowDrag);
    for (const [node, binding] of widgets) {
      if (next.has(node)) continue;
      binding.controller.abort();
      widgets.delete(node);
    }
    for (const [node, bind] of next) {
      if (widgets.has(node)) continue;
      const controller = new AbortController();
      widgets.set(node, { controller, api: bind(node, controller.signal) });
    }
    const pages = find("[data-win-page]");
    if (pages.length) openPage((pages.find((page) => !page.hidden) || pages[0]).dataset.winPage);
    refreshPixels();
  }
  function destroy() {
    lifetime.abort();
    for (const { controller } of widgets.values()) controller.abort();
    widgets.clear();
    if (shells.get(root) === shell) shells.delete(root);
  }
  root.addEventListener("click", (event) => {
    const link = event.target.closest("button[data-win-open]");
    if (link && owned(link)) openPage(link.dataset.winOpen);
  }, { signal });
  const shell = { openPage, refresh, refreshPixels, menu: (bar) => widgets.get(bar)?.api, signal, destroy };
  shells.set(root, shell);
  refresh();
  return shell;
}

// src/win-canvas.js
function checkScaling(mode) {
  if (!["native", "fit", "integer"].includes(mode)) throw new RangeError("Unknown scaling mode: " + mode);
  return mode;
}
function bindCanvas(canvas, { scaling = "fit", onResize } = {}) {
  const surface = canvas.parentElement;
  const mode = surface.dataset.winScaling;
  const original = [canvas.style.width, canvas.style.height];
  let previous;
  function layout() {
    const width = surface.clientWidth, height = surface.clientHeight;
    const w = canvas.width, h = canvas.height;
    if (!width || !height || !w || !h) return;
    const fit = Math.min(width / w, height / h);
    const scale = scaling === "native" ? 1 : scaling === "integer" && fit >= 1 ? Math.floor(fit) : fit;
    const size = { width, height, scale, displayWidth: Math.round(w * scale), displayHeight: Math.round(h * scale) };
    if (previous && Object.keys(size).every((key) => size[key] === previous[key])) return;
    previous = size;
    canvas.style.width = size.displayWidth + "px";
    canvas.style.height = size.displayHeight + "px";
    emit(canvas, "win-resize", size);
    onResize?.(size);
  }
  function setScaling(mode2) {
    scaling = checkScaling(mode2);
    surface.dataset.winScaling = mode2;
    layout();
  }
  setScaling(scaling);
  const bounds = new ResizeObserver(layout);
  bounds.observe(surface);
  const source = new MutationObserver(layout);
  source.observe(canvas, { attributeFilter: ["width", "height"] });
  function destroy() {
    bounds.disconnect();
    source.disconnect();
    if (mode === void 0) delete surface.dataset.winScaling;
    else surface.dataset.winScaling = mode;
    [canvas.style.width, canvas.style.height] = original;
  }
  return { setScaling, destroy };
}

// src/win-tabs.js
function bindTabs(list, signal) {
  const on = listeners(signal);
  const tabs = [...list.querySelectorAll("[role=tab]")];
  const panels = tabs.map((tab) => list.ownerDocument.getElementById(tab.getAttribute("aria-controls")));
  if (panels.some((panel) => !panel)) throw new Error("Missing tab panel");
  function select(tab, notify = true) {
    tabs.forEach((item, index) => {
      const active = item === tab;
      item.tabIndex = active ? 0 : -1;
      item.setAttribute("aria-selected", String(active));
      panels[index].hidden = !active;
    });
    if (notify) emit(list, "win-tab", { index: tabs.indexOf(tab), tab });
  }
  for (const tab of tabs) {
    on(tab, "click", () => select(tab));
    on(tab, "keydown", (event) => {
      const enabled = tabs.filter((item) => !item.disabled);
      const index = enabled.indexOf(tab);
      const next = {
        Home: enabled[0],
        End: enabled.at(-1),
        ArrowRight: enabled[(index + 1) % enabled.length],
        ArrowLeft: enabled.at(index - 1)
      }[event.key];
      if (!next) return;
      event.preventDefault();
      select(next);
      next.focus();
    });
  }
  select(tabs.find((t) => !t.disabled && t.getAttribute("aria-selected") === "true") || tabs.find((t) => !t.disabled), false);
}

// src/win-dialogs.js
var serial = 0;
function createDialogs(owner, focusTarget, signal) {
  const doc = owner.ownerDocument;
  const root = owner.closest(".shell32");
  const host = root === doc.documentElement ? doc.body : root;
  const stack = [];
  function make(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== void 0) node.textContent = text;
    return node;
  }
  function showModal(dialog) {
    if (signal?.aborted) throw new Error("The window has been destroyed");
    if (stack.includes(dialog)) throw new Error("The dialog is already open");
    const parent = stack.at(-1) || owner;
    const previous = doc.activeElement;
    dialog.showModal();
    parent.setAttribute("data-win-inactive", "");
    stack.push(dialog);
    return new Promise((resolve) => {
      dialog.addEventListener("close", () => {
        stack.splice(stack.indexOf(dialog), 1);
        const active = stack.at(-1) || owner;
        if (active === parent || active === owner) {
          active.removeAttribute("data-win-inactive");
          if (!signal?.aborted) focusVisible(previous, focusTarget, active);
        }
        resolve(dialog.returnValue);
      }, { once: true });
    });
  }
  signal?.addEventListener("abort", () => {
    for (const dialog of [...stack].reverse()) dialog.close();
  }, { once: true });
  function open({ title, body, ok = "OK", cancel = true, apply, submit, setup, icon }) {
    const dialog = make("dialog", "win-window win-dialog-box");
    const id = "win-dialog-" + ++serial;
    dialog.setAttribute("aria-labelledby", id);
    const header = make("header", "win-caption");
    const heading = make("span", "win-title", title);
    heading.id = id;
    const controls = make("div", "win-window-controls");
    const close = make("button", "win-close");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.disabled = !ok && !cancel;
    close.onclick = () => dialog.close();
    controls.append(close);
    header.append(heading, controls);
    const form = make("form");
    form.method = "dialog";
    const fields = make("div", "win-dialog-body");
    if (icon) {
      const glyph = make("i", "win-" + icon);
      glyph.setAttribute("aria-hidden", "true");
      fields.append(glyph);
      fields.classList.add("win-message");
    }
    fields.append(body);
    const feedback = make("div", "win-feedback");
    feedback.role = "alert";
    const actions = make("footer", "win-actions");
    function action(label, type = "button") {
      const button = make("button", "win-button");
      button.append(make("span", "win-label", label));
      button.type = type;
      actions.append(button);
      return button;
    }
    if (ok) {
      const primary = action(ok, "submit");
      primary.classList.add("win-default");
      primary.autofocus = !fields.querySelector("[autofocus]");
    }
    if (cancel) action("Cancel").onclick = () => dialog.close();
    const applyButton = apply && action("Apply", "submit");
    if (applyButton) {
      applyButton.disabled = true;
      form.oninput = () => {
        applyButton.disabled = false;
      };
    }
    form.append(fields, feedback, actions);
    dialog.append(header, form);
    let busy = false;
    let result = null;
    dialog.oncancel = (event) => {
      if (busy || !ok && !cancel) event.preventDefault();
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (busy || !ok) return;
      const applying = Boolean(applyButton && event.submitter === applyButton);
      let success = false;
      feedback.textContent = "";
      busy = true;
      fields.inert = true;
      const enabled = [...dialog.querySelectorAll(".win-actions button:enabled, .win-close:enabled")];
      for (const button of enabled) button.disabled = true;
      form.setAttribute("aria-busy", "true");
      try {
        const value2 = submit ? await submit(form, applying) : true;
        success = true;
        if (!applying) {
          result = value2;
          dialog.close("ok");
        }
      } catch (error2) {
        feedback.textContent = error2.message || String(error2);
      } finally {
        busy = false;
        fields.inert = false;
        form.removeAttribute("aria-busy");
        for (const button of enabled) button.disabled = false;
        if (success && applying) applyButton.disabled = true;
      }
    };
    host.append(dialog);
    try {
      setup?.(form, dialog);
      const done = showModal(dialog).then(() => result).finally(() => dialog.remove());
      return { dialog, done };
    } catch (error2) {
      dialog.remove();
      throw error2;
    }
  }
  function messageBox(message, { title = "Information", icon = "info", cancel = false, ok = "OK" } = {}) {
    return open({ title, body: make("div", "", message), icon, cancel, ok }).done;
  }
  const confirm = async (text, options) => Boolean(await messageBox(text, {
    title: "Confirm",
    icon: "question",
    ...options,
    cancel: true
  }));
  const error = (text, title = "Error") => messageBox(text, { title, icon: "error" });
  function prompt(message, { title = "Input", value: value2 = "", required = false, validate } = {}) {
    const label = make("label", "win-field", message);
    const input = make("input", "win-edit");
    input.value = value2;
    input.required = required;
    input.autofocus = true;
    label.append(input);
    return open({ title, body: label, submit: async () => {
      await validate?.(input.value);
      return input.value;
    } }).done;
  }
  function properties({ title = "Properties", pages, initial = 0, onApply, onTab }) {
    if (!pages?.length) throw new TypeError("Expected at least one property page");
    let active = Number.isInteger(initial) && initial >= 0 && initial < pages.length ? initial : 0;
    let applied = false;
    const sheet = make("div", "win-sheet");
    const list = make("div", "win-tab-list");
    list.role = "tablist";
    list.setAttribute("aria-label", title);
    sheet.append(list);
    const buttons = pages.map(({ label, content }, index) => {
      const button = make("button", "win-tab", label);
      button.role = "tab";
      button.id = "win-tab-" + ++serial;
      button.type = "button";
      button.setAttribute("aria-selected", index === active);
      button.autofocus = index === active;
      const panel = make("div", "win-tab-panel");
      panel.id = button.id + "-panel";
      panel.role = "tabpanel";
      panel.setAttribute("aria-labelledby", button.id);
      button.setAttribute("aria-controls", panel.id);
      panel.append(content);
      list.append(button);
      sheet.append(panel);
      return button;
    });
    return open({
      title,
      body: sheet,
      apply: Boolean(onApply),
      setup(form) {
        bindTabs(list);
        form.addEventListener("input", () => {
          applied = false;
        });
        list.addEventListener("win-tab", (event) => {
          active = event.detail.index;
          onTab?.(active);
        });
        form.addEventListener("invalid", (event) => {
          const panel = event.target.closest("[role=tabpanel]");
          if (panel?.hidden) buttons.find((tab) => tab.getAttribute("aria-controls") === panel.id)?.click();
        }, true);
        form.addEventListener("keydown", (event) => {
          if (event.ctrlKey && event.key === "Tab") {
            event.preventDefault();
            const next = buttons[(active + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length];
            next.click();
            next.focus();
          }
        });
      },
      async submit(form) {
        const values = new FormData(form);
        const page = active;
        if (!applied && onApply) {
          await onApply(values, page);
          applied = true;
        }
        return { values, page };
      }
    }).done;
  }
  function progress({ title = "Progress", message = "", max = 100, cancel = true } = {}) {
    if (!(max > 0 && Number.isFinite(max))) throw new RangeError("Expected a positive maximum");
    const body = make("div");
    const label = make("div", "", message);
    label.role = "status";
    const meter = make("div", "win-progress");
    const bar = make("progress");
    bar.setAttribute("aria-label", title);
    bar.max = max;
    bar.value = 0;
    meter.append(bar);
    body.append(label, meter);
    const { dialog, done } = open({ title, body, ok: null, cancel });
    const controller = new AbortController();
    dialog.addEventListener("close", () => {
      if (dialog.returnValue !== "complete") controller.abort();
    }, { once: true });
    return {
      signal: controller.signal,
      done,
      update(value2, text) {
        bar.value = value2;
        meter.style.setProperty("--win-progress", bar.position * 100 + "%");
        if (text !== void 0) label.textContent = text;
      },
      close() {
        dialog.close("complete");
      }
    };
  }
  function filePicker(save, { files, title = save ? "Save As" : "Open", name = "", extensions = [] }) {
    const body = make("div", "win-file-picker");
    const list = make("select", "win-list");
    list.size = 8;
    list.setAttribute("aria-label", "Files");
    const matches = (file) => !extensions.length || extensions.some((ext) => file.toLowerCase().endsWith(ext.toLowerCase()));
    for (const file of files.filter(matches)) list.append(make("option", "", file));
    const label = make("label", "win-field", "File name");
    const input = make("input", "win-edit");
    input.value = name;
    input.autofocus = save;
    input.required = true;
    list.autofocus = !save;
    list.onchange = () => {
      input.value = list.value;
    };
    if (name) list.value = name;
    else if (!save && list.length) {
      list.selectedIndex = 0;
      list.onchange();
    }
    label.append(input);
    body.append(list, label);
    if (extensions.length) body.append(make("div", "", "Files of type  " + extensions.join(", ")));
    return open({
      title,
      body,
      ok: save ? "Save" : "Open",
      setup(form) {
        list.ondblclick = () => {
          if (list.value) form.requestSubmit();
        };
        list.onkeydown = (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            form.requestSubmit();
          }
        };
      },
      async submit() {
        let file = input.value.trim();
        if (!file || /[\\/:*?"<>|\x00-\x1f]/.test(file) || file === "." || file.endsWith(".")) {
          throw Error("Enter a file name without a path.");
        }
        if (!file.includes(".") && extensions.length) file += extensions[0];
        if (!matches(file)) throw Error("Choose a file ending in " + extensions.join(" or ") + ".");
        const existing = files.find((item) => item.toLowerCase() === file.toLowerCase());
        if (!save && !existing) throw Error("File not found.");
        if (save && existing && !await confirm("Replace " + existing + "?", { title, ok: "Replace" })) {
          throw Error("Choose another name to keep both files.");
        }
        return existing || file;
      }
    }).done;
  }
  return {
    showModal,
    messageBox,
    confirm,
    error,
    prompt,
    properties,
    progress,
    form: (options) => open(options).done,
    openFile: (options) => filePicker(false, options),
    saveFile: (options) => filePicker(true, options)
  };
}

// src/win-app.js
var nextId = 0;
var layer = 0;
function bindWindow(frame, { focusTarget, task, onClose, onStateChange } = {}, signal) {
  const on = listeners(signal);
  const caption = frame.querySelector(":scope > .win-caption");
  const minimizeButton = caption.querySelector(".win-minimize");
  const maximizeButton = caption.querySelector(".win-maximize");
  const closeButton = caption.querySelector(".win-close");
  let previous = maximizeButton?.checked ? "maximized" : "normal";
  let state = minimizeButton?.checked ? "minimized" : previous;
  function updateButton(button, command) {
    if (!button) return;
    if (button.type === "checkbox") {
      button.checked = command === "Restore";
      return;
    }
    button.classList.remove("win-minimize", "win-maximize", "win-restore");
    button.classList.add("win-" + command.toLowerCase());
    button.setAttribute("aria-label", command);
  }
  function sync() {
    const minimized = state === "minimized";
    const maximized = state === "maximized";
    frame.toggleAttribute("data-win-maximized", maximized);
    frame.toggleAttribute("data-win-minimized", minimized);
    if (task) {
      frame.hidden = minimized;
      task.setAttribute("aria-pressed", !minimized);
    }
    updateButton(maximizeButton, maximized ? "Restore" : "Maximize");
    updateButton(minimizeButton, minimized && !task ? "Restore" : "Minimize");
  }
  function change(next) {
    if (next === state) return;
    if (next === "minimized") previous = state;
    state = next;
    sync();
    onStateChange?.(state);
    emit(frame, "win-state", { state });
    if (state === "minimized") focusVisible(task, minimizeButton);
    else focusVisible(focusTarget, caption);
  }
  const minimize = () => change("minimized");
  const maximize = () => change("maximized");
  const restore = () => change(state === "minimized" ? previous : "normal");
  const toggleMaximize = () => state === "maximized" ? restore() : maximize();
  function close() {
    if (closeButton?.disabled || !frame.dispatchEvent(new Event("win-before-close", { cancelable: true }))) return;
    if (onClose?.() === false) return;
    frame.hidden = true;
    emit(frame, "win-close");
  }
  function getCommands() {
    const normal = state === "normal";
    const commands2 = {
      Restore: normal ? null : restore,
      Move: normal && frame.hasAttribute("data-win-draggable") ? () => frame.dispatchEvent(new Event("win-move")) : null
    };
    if (frame.classList.contains("win-resizable")) {
      commands2.Size = normal ? () => frame.dispatchEvent(new Event("win-size")) : null;
    }
    if (minimizeButton) commands2.Minimize = state === "minimized" ? null : minimize;
    if (maximizeButton) commands2.Maximize = state === "maximized" ? null : maximize;
    if (closeButton) commands2.Close = closeButton.disabled ? null : close;
    return commands2;
  }
  if (state !== "normal") sync();
  if (minimizeButton?.type === "checkbox" || maximizeButton?.type === "checkbox") {
    signal?.addEventListener("abort", () => {
      if (minimizeButton?.type === "checkbox") {
        minimizeButton.checked = state === "minimized";
        frame.removeAttribute("data-win-minimized");
        if (task && state === "minimized") frame.hidden = false;
      }
      if (maximizeButton?.type === "checkbox") {
        maximizeButton.checked = (state === "minimized" ? previous : state) === "maximized";
        frame.removeAttribute("data-win-maximized");
      }
    }, { once: true });
  }
  const toggleMinimize = () => state === "minimized" ? restore() : minimize();
  if (task) on(task, "click", toggleMinimize);
  if (minimizeButton) on(minimizeButton, "click", toggleMinimize);
  if (maximizeButton) on(maximizeButton, "click", toggleMaximize);
  if (closeButton) on(closeButton, "click", close);
  if (caption.querySelector("[data-win-system-button]")) {
    bindWindowMenu(frame, { getCommands, toggleMaximize }, signal);
  }
  return { minimize, maximize, restore, close, getCommands, get state() {
    return state;
  } };
}
function createWindow({
  title = "Application",
  content,
  parent = document.body,
  focusTarget = content,
  width = 640,
  height = 480,
  theme = "98",
  pixels = true,
  resizable = true,
  scaling = "fit",
  onResize,
  onClose,
  onStateChange,
  onMenuChange,
  menu = [],
  toolbar = [],
  status = ""
} = {}) {
  if (content?.tagName === "CANVAS") checkScaling(scaling);
  const doc = parent.ownerDocument;
  const root = doc.createElement("div");
  root.className = "shell32 win-host";
  root.dataset.winTheme = theme;
  root.toggleAttribute("data-win-pixels", pixels);
  const menuId = "win-system-" + ++nextId;
  root.innerHTML = `
    <section class="win-window win-app" data-win-draggable>
      <header class="win-caption" data-win-drag-handle tabindex="0">
        <button type="button" class="win-system-button" data-win-system-button aria-label="Window menu"
          aria-haspopup="menu" aria-expanded="false" aria-controls="${menuId}"><i class="win-computer"></i></button>
        <div class="win-system-menu" id="${menuId}" data-win-system-menu role="menu" tabindex="-1" hidden></div>
        <span class="win-title"></span>
        <div class="win-window-controls">
          <button type="button" class="win-minimize" aria-label="Minimize"></button>
          <button type="button" class="win-maximize" aria-label="Maximize"></button>
          <button type="button" class="win-close" aria-label="Close"></button>
        </div>
      </header>
      <nav class="win-menu-bar" aria-label="Application menu" hidden></nav>
      <div class="win-toolbar" role="toolbar" hidden></div>
      <div class="win-client" tabindex="-1"></div>
      <footer class="win-status" hidden><span><span data-win-status-hint hidden></span><span role="status"></span></span></footer>
    </section>`;
  const frame = root.firstElementChild;
  const find = (selector) => frame.querySelector(selector);
  const bar = find("nav");
  const tools = find(".win-toolbar");
  const client = find(".win-client");
  const footer = find("footer");
  frame.classList.toggle("win-resizable", resizable);
  footer.classList.toggle("win-grip", resizable);
  frame.style.setProperty("--client-width", width + "px");
  frame.style.setProperty("--client-height", height + "px");
  find(".win-title").textContent = title;
  frame.setAttribute("aria-label", title);
  const origin = content?.parentNode;
  const sibling = content?.nextSibling;
  const needsTabIndex = content?.tagName === "CANVAS" && !content.hasAttribute("tabindex");
  if (needsTabIndex) content.tabIndex = 0;
  if (content) client.append(content);
  parent.append(root);
  const shell = mountShell(root);
  const { signal } = shell;
  const on = listeners(signal);
  const menuBar = shell.menu(bar);
  const target = focusTarget?.matches("[tabindex],input,textarea,select,button,a[href],[contenteditable]") ? focusTarget : client;
  const controller = bindWindow(frame, { focusTarget: target, onStateChange, onClose }, signal);
  const dialogs = createDialogs(frame, target, signal);
  const canvas = content?.tagName === "CANVAS" ? bindCanvas(content, { scaling, onResize }) : null;
  function activate() {
    if (!frame.hasAttribute("data-win-inactive") && root.style.zIndex) return;
    root.style.zIndex = ++layer;
    frame.removeAttribute("data-win-inactive");
  }
  function track(event) {
    if (!root.contains(event.target)) frame.setAttribute("data-win-inactive", "");
    else if (!root.querySelector("dialog:modal")) activate();
  }
  on(doc, "pointerdown", track, true);
  on(doc, "focusin", track, true);
  on(bar, "win-menu", (event) => onMenuChange?.(event.detail.open));
  on(frame, "win-close", destroy);
  on(frame, "win-state", () => menuBar.close());
  on(doc, "fullscreenchange", refresh);
  function refresh() {
    menuBar.refresh();
    for (const button of tools.querySelectorAll("button")) syncCommand(button);
  }
  function setToolbar(items) {
    tools.replaceChildren(...items.map((item) => item ? commandButton(doc, item, () => focusVisible(target, client), true) : doc.createElement("hr")));
    tools.hidden = !items.length;
  }
  function setStatus(text) {
    footer.hidden = text == null;
    footer.querySelector("[role=status]").textContent = text ?? "";
  }
  on(frame, "click", (event) => {
    if (event.target.closest(".win-toolbar button,.win-menu-bar button")) refresh();
  });
  function destroy() {
    if (signal.aborted) return;
    canvas?.destroy();
    shell.destroy();
    if (content && client.contains(content)) {
      if (needsTabIndex) content.removeAttribute("tabindex");
      if (origin) origin.insertBefore(content, sibling?.parentNode === origin ? sibling : null);
      else content.remove();
    }
    root.remove();
  }
  async function fullscreen() {
    if (controller.state === "minimized") controller.restore();
    if (doc.fullscreenElement === root) await doc.exitFullscreen();
    else await root.requestFullscreen();
    focusVisible(target, client);
  }
  menuBar.setMenu(menu);
  setToolbar(toolbar);
  setStatus(status);
  activate();
  focusVisible(target, client);
  return {
    frame,
    root,
    client,
    dialogs,
    signal,
    setMenu: menuBar.setMenu,
    setToolbar,
    setStatus,
    refresh,
    setScaling: canvas?.setScaling,
    fullscreen,
    destroy,
    minimize: controller.minimize,
    maximize: controller.maximize,
    restore: controller.restore,
    close: controller.close,
    get state() {
      return signal.aborted ? "closed" : controller.state;
    }
  };
}

// src/win-context.js
function editCommands(field, onDenied) {
  const document2 = field.ownerDocument;
  const start = field.selectionStart;
  const end = field.selectionEnd;
  if (start == null || field.disabled) return;
  const selected = start !== end;
  const editable = !field.readOnly;
  const copyable = selected && field.type !== "password";
  function restore() {
    field.focus({ preventScroll: true });
    field.setSelectionRange(start, end);
  }
  function command(name, enabled) {
    if (!enabled) return;
    return () => {
      restore();
      if (!document2.execCommand(name)) onDenied?.(name);
    };
  }
  async function paste() {
    try {
      restore();
      const text = await document2.defaultView.navigator.clipboard.readText();
      if (!text || !field.isConnected || document2.activeElement !== field) return;
      restore();
      if (!document2.execCommand("insertText", false, text)) onDenied?.("paste");
    } catch {
      onDenied?.("paste");
    }
  }
  return [
    { label: "&Undo", run: command("undo", editable && document2.queryCommandEnabled("undo")) },
    null,
    { label: "Cu&t", run: command("cut", editable && copyable) },
    { label: "&Copy", run: command("copy", copyable) },
    { label: "&Paste", run: editable && document2.defaultView.navigator.clipboard?.readText && paste },
    { label: "&Delete", run: command("delete", editable && selected) },
    null,
    { label: "Select &All", run: field.value && (() => {
      field.focus();
      field.select();
    }) }
  ];
}
function bindContextMenu(root, getItems, signal) {
  const on = listeners(signal);
  const document2 = root.ownerDocument;
  const view = document2.defaultView;
  const popup = document2.createElement("div");
  popup.className = "win-context";
  bindPopupTracking(popup, signal);
  let previousFocus;
  let origin;
  let menu;
  signal?.addEventListener("abort", () => close(), { once: true });
  function close(restore = false) {
    if (!popup.isConnected) return;
    popup.remove();
    origin.removeAttribute("data-win-context");
    origin = null;
    if (restore && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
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
    previousFocus = document2.activeElement;
    origin = target;
    origin.setAttribute("data-win-context", "");
    popup.toggleAttribute("data-win-keyboard", keyboard);
    menu = document2.createElement("div");
    renderPopup(menu, items, close);
    popup.replaceChildren(menu);
    const parent = target.closest("dialog:modal") || (root === document2.documentElement ? document2.body : root);
    popup.style.left = popup.style.top = "0px";
    parent.append(popup);
    if (menu.scrollHeight > menu.clientHeight) menu.setAttribute("data-scroll", "");
    const bounds = target.getBoundingClientRect();
    const x = keyboard ? bounds.left + 8 : event.clientX;
    const y = keyboard ? bounds.bottom : event.clientY;
    const { clientWidth, clientHeight } = document2.documentElement;
    const left = Math.min(x, clientWidth - popup.offsetWidth);
    const top = y + popup.offsetHeight > clientHeight ? y - popup.offsetHeight : y;
    popup.style.left = Math.max(0, Math.round(left)) + "px";
    popup.style.top = Math.max(0, Math.round(Math.min(top, clientHeight - popup.offsetHeight))) + "px";
    menu.focus({ preventScroll: true });
    if (keyboard) focusCommand(menu);
  }
  on(root, "contextmenu", (event) => show(event, !event.clientX && !event.clientY && event.button !== 2));
  on(root, "keydown", (event) => {
    if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") show(event, true);
  });
  on(popup, "keydown", (event) => {
    if (navigatePopup(event, popup, menu)) return;
    if (["Escape", "Tab", "Alt", "F10"].includes(event.key)) {
      event.preventDefault();
      close(true);
    }
  });
  function outside(event) {
    if (popup.isConnected && !popup.contains(event.target)) close();
  }
  on(document2, "pointerdown", outside, true);
  on(document2, "focusin", outside);
  on(view, "blur", () => close());
  on(view, "resize", () => close(true));
}

// src/win-desktop.js
function bindDesktop(desktop, signal) {
  const on = listeners(signal);
  desktop.setAttribute("role", "listbox");
  bindSelection(desktop, desktop, ".win-icon", true, signal);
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
  on(desktop, "pointerdown", (event) => {
    dragged = false;
    const icon = event.target.closest(".win-icon");
    if (!icon || !event.isPrimary || event.button !== 0) return;
    const selected = desktop.querySelectorAll(".win-icon[aria-selected=true]");
    const items = [...selected].includes(icon) ? [...selected] : [icon];
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: icon,
      icons: items.map((icon2) => ({ icon: icon2, initial: icon2.style.translate, rect: icon2.getBoundingClientRect() }))
    };
    icon.setPointerCapture(event.pointerId);
  });
  on(desktop, "pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    let dx = event.clientX - drag.x;
    let dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
      drag.moving = true;
      if (drag.origin.getAttribute("aria-selected") !== "true") drag.origin.click();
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
      icon.style.translate = Math.round(x) + "px " + Math.round(y) + "px";
    }
  });
  on(desktop, "pointerup", (event) => {
    if (drag?.id === event.pointerId) finish(false);
  });
  on(desktop, "pointercancel", () => finish(true));
  for (const type of ["click", "dblclick"]) on(desktop, type, (event) => {
    if (dragged && event.detail) event.stopImmediatePropagation();
  }, true);
  on(desktop.ownerDocument, "keydown", (event) => {
    if (event.key === "Escape" && drag) finish(true);
  });
  on(desktop.ownerDocument.defaultView, "resize", () => {
    finish(true);
    for (const icon of desktop.querySelectorAll(".win-icon")) {
      const rect = icon.getBoundingClientRect();
      const bounds = desktop.getBoundingClientRect();
      if (rect.right > bounds.right || rect.bottom > bounds.bottom) icon.style.translate = "";
    }
  });
}

// src/win-start.js
function bindStartMenu(trigger, getMenu, signal) {
  const on = listeners(signal);
  const document2 = trigger.ownerDocument;
  const viewport = document2.defaultView;
  const host = document2.createElement("div");
  host.className = "win-context win-start-menu";
  host.id = trigger.getAttribute("aria-controls") || "win-start-menu";
  trigger.setAttribute("aria-controls", host.id);
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  bindPopupTracking(host, signal);
  let previous;
  let groups;
  let pressed;
  let openedAt;
  signal?.addEventListener("abort", () => close(), { once: true });
  function close(restore = false) {
    if (!host.isConnected) return;
    pressed = null;
    host.remove();
    trigger.setAttribute("aria-expanded", "false");
    if (restore) (previous?.isConnected ? previous : trigger).focus({ preventScroll: true });
  }
  function open(keyboard) {
    previous = document2.activeElement;
    const description = getMenu();
    openedAt = [viewport.innerWidth, viewport.innerHeight];
    const panels = document2.documentElement.clientWidth >= 380 && viewport.innerHeight >= 432 && description.panels;
    host.toggleAttribute("data-panels", !!panels);
    host.toggleAttribute("data-win-keyboard", keyboard);
    host.removeAttribute("data-win-crossing");
    host.replaceChildren();
    const banner = document2.createElement("div");
    banner.className = "win-start-banner";
    const brand = document2.createElement("strong");
    brand.textContent = panels ? description.user : "Windows";
    banner.append(brand, panels ? "" : description.edition);
    host.append(banner);
    groups = (panels || [description.items]).map((items) => {
      const menu = document2.createElement("div");
      renderPopup(menu, items, close);
      host.append(menu);
      return menu;
    });
    const anchor = trigger.getBoundingClientRect();
    host.style.bottom = Math.round(viewport.innerHeight - anchor.top) + "px";
    host.style.left = Math.max(0, Math.round(anchor.left - 2)) + "px";
    const shell = trigger.closest(".shell32");
    (shell && shell !== document2.documentElement ? shell : document2.body).append(host);
    trigger.setAttribute("aria-expanded", "true");
    groups[0].focus({ preventScroll: true });
    if (keyboard) focusCommand(groups[0]);
  }
  function toggle(keyboard) {
    if (host.isConnected) close(true);
    else open(keyboard);
  }
  on(trigger, "pointerdown", (event) => {
    if (event.button !== 0 || event.pointerType !== "mouse") return;
    event.preventDefault();
    toggle(false);
    if (host.isConnected) pressed = event.pointerId;
  });
  on(trigger, "click", (event) => {
    if (event.pointerType !== "mouse" || !event.detail) toggle(!event.detail);
  });
  on(document2, "pointerup", (event) => {
    if (pressed !== event.pointerId) return;
    pressed = null;
    if (host.contains(event.target)) event.target.closest("button:enabled")?.click();
    else if (!trigger.contains(event.target)) close();
  });
  on(document2, "keydown", (event) => {
    const shell = trigger.closest(".shell32");
    if (shell && !shell.contains(event.target)) return;
    if (event.ctrlKey && event.key === "Escape" && !event.repeat && !document2.querySelector("dialog:modal")) {
      event.preventDefault();
      toggle(true);
    }
  }, true);
  on(host, "keydown", (event) => {
    if (event.defaultPrevented) return;
    const group = groups.find((menu) => menu.contains(event.target));
    if (!group) return;
    const keys = ["ArrowLeft", "ArrowRight"];
    if (groups.length > 1 && event.target.closest(".items") === group) {
      if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey) {
        const other = groups.find((panel) => [...panel.querySelectorAll(":scope > button:enabled,:scope > details > summary")].some((item) => mnemonic(item) === event.key.toLowerCase()));
        if (other && other !== group) {
          other.focus();
          const command = [...other.querySelectorAll(":scope > button:enabled,:scope > details > summary")].find((item) => mnemonic(item) === event.key.toLowerCase());
          command.click();
          if (command.matches("summary")) focusCommand(command.nextElementSibling);
          event.preventDefault();
          return;
        }
      }
      const buttons = [...group.querySelectorAll(":scope > button:enabled,:scope > details > summary")];
      const last = event.target === buttons.at(-1);
      const first = event.target === buttons[0];
      const index = groups.indexOf(group);
      let next;
      if (keys.includes(event.key) && !event.target.matches("summary")) next = index === 0 ? 1 : 0;
      if (last && event.key === "ArrowDown") next = index === 2 ? 0 : 2;
      if (first && event.key === "ArrowUp") next = index === 2 ? 1 : 2;
      if (next !== void 0) {
        host.setAttribute("data-win-keyboard", "");
        focusCommand(groups[next], event.key === "ArrowUp");
        event.preventDefault();
        return;
      }
    }
    if (navigatePopup(event, host, group)) return;
    if (["Escape", "Tab", "Alt", "F10"].includes(event.key)) {
      event.preventDefault();
      close(true);
    }
  });
  function outside(event) {
    if (!host.contains(event.target) && !trigger.contains(event.target)) close();
  }
  on(document2, "pointerdown", outside, true);
  on(document2, "focusin", outside);
  on(viewport, "resize", () => {
    if (host.isConnected && (viewport.innerWidth !== openedAt[0] || viewport.innerHeight !== openedAt[1])) close(true);
  });
  on(viewport, "blur", () => close());
  return { close, open };
}
export {
  bindCanvas,
  bindContextMenu,
  bindDesktop,
  bindMenuBar,
  bindReport,
  bindStartMenu,
  bindTabs,
  bindWindow,
  commandLabel,
  createDialogs,
  createWindow,
  editCommands,
  mountShell,
  windowMenuItems
};

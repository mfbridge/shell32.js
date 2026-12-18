import { listeners } from './win-events.js';
// Keep a single Tab stop in the grid. Ctrl+arrows can move the focus
// rectangle independently of the selection, as in Explorer.
export function bindReport(report, signal) {
  const table = report.querySelector('table');
  if (!table) return;
  table.setAttribute('role', 'grid');
  bindSelection(report, table, 'tbody tr', report.dataset.winSelectable === 'multiple', signal);
}

export function bindSelection(report, table, selector, multiple, signal) {
  const on = listeners(signal);
  const desktop = report === table;
  table.setAttribute('aria-multiselectable', multiple);
  let current;
  let anchor;
  let prefix = '';
  let lastTyped = 0;

  const allRows = () => desktop ? [...table.querySelectorAll(selector)] :
    Array.from(table.tBodies).flatMap(body => Array.from(body.rows));
  const enabled = row => !row.hidden && row.getAttribute('aria-disabled') !== 'true';
  const rows = () => allRows().filter(enabled);
  const selected = row => row.getAttribute('aria-selected') === 'true';

  function refresh() {
    const items = rows();
    if (!items.includes(current)) current = items.find(selected) || items[0];
    if (!items.includes(anchor)) anchor = current;
    for (const row of allRows()) {
      if (desktop) row.setAttribute('role', 'option');
      row.tabIndex = row === current ? 0 : -1;
      if (!enabled(row) || !row.hasAttribute('aria-selected')) row.setAttribute('aria-selected', 'false');
    }
  }
  refresh();
  const observer = new MutationObserver(refresh);
  signal?.addEventListener('abort', () => observer.disconnect(), { once:true });
  observer.observe(table, {
    childList:true, subtree:true, attributeFilter:['hidden', 'aria-disabled']
  });

  function select(items, predicate) {
    let changed = false;
    for (const row of items) {
      const on = predicate(row);
      if (selected(row) === on) continue;
      row.setAttribute('aria-selected', on);
      changed = true;
    }
    if (changed) report.dispatchEvent(new Event('change', { bubbles:true }));
  }

  function focus(row) {
    if (current) current.tabIndex = -1;
    current = row;
    row.tabIndex = 0;
    row.focus({ preventScroll:true });
    const bounds = report.getBoundingClientRect();
    const top = bounds.top + report.clientTop + (table.tHead?.offsetHeight || 0);
    const bottom = bounds.top + report.clientTop + report.clientHeight;
    const rect = row.getBoundingClientRect();
    if (rect.top < top) report.scrollTop += rect.top - top;
    else if (rect.bottom > bottom) report.scrollTop += rect.bottom - bottom;
    if (desktop || report.dataset.winView === 'list') {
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
      select(items, item => range.has(item) || (ctrl && selected(item)));
    } else if (!ctrl || !moving) {
      anchor = row;
      select(items, item => item === row ? !ctrl || !selected(item) : ctrl && selected(item));
    }
  }

  const interactive = 'a,button,input,select,textarea,[contenteditable]';
  function selectContextRow(event) {
    if (event.target.closest(interactive)) return;
    const row = event.target.closest(selector);
    const items = rows();
    if (!items.includes(row)) return;
    if (selected(row)) focus(row);
    else choose(items, row, {});
  }
  on(report, 'contextmenu', selectContextRow);
  on(report, 'keydown', event => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) selectContextRow(event);
  });
  on(report, 'click', event => {
    if (event.target.closest(interactive)) return;
    const items = rows();
    const row = event.target.closest(selector);
    if (items.includes(row)) choose(items, row, event);
    else if (event.target === report || event.target === table || event.target.matches('tbody')) select(items, () => false);
  });
  function activate(row) {
    if (row && enabled(row)) row.dispatchEvent(new CustomEvent('win-activate', { bubbles:true }));
  }
  on(table, 'dblclick', event => {
    if (!event.target.closest(interactive)) activate(event.target.closest(selector));
  });
  on(table, 'keydown', event => {
    if (event.altKey || event.target !== current) return;
    const items = rows();
    const index = items.indexOf(current);
    if (index < 0) return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (event.key === 'Enter') {
      activate(current);
    } else if (multiple && ctrl && event.key.toLowerCase() === 'a') {
      select(items, () => true);
    } else if (event.key === ' ') {
      choose(items, current, event);
    } else {
      const grid = desktop || ['icons', 'small', 'list'].includes(report.dataset.winView);
      const vertical = desktop || report.dataset.winView === 'list';
      // Measure the actual wrap point after a resize, including scrollbar space.
      const axis = vertical ? 'offsetLeft' : 'offsetTop';
      const wrap = grid ? items.findIndex(item => item[axis] !== items[0][axis]) : 1;
      const stride = wrap === -1 ? items.length : wrap;
      const step = vertical ? 1 : stride;
      const page = step * Math.max(1, Math.floor((report.clientHeight - (table.tHead?.offsetHeight || 0)) /
        current.offsetHeight) - 1);
      let next;
      switch (event.key) {
        case 'ArrowUp': next = index - step; break;
        case 'ArrowDown': next = index + step; break;
        case 'ArrowLeft': if (!grid) return; next = index - (vertical ? stride : 1); break;
        case 'ArrowRight': if (!grid) return; next = index + (vertical ? stride : 1); break;
        case 'Home': next = 0; break;
        case 'End': next = items.length - 1; break;
        case 'PageUp': next = index - page; break;
        case 'PageDown': next = index + page; break;
        default: {
          if (ctrl || event.key.length !== 1) return;
          const key = event.key.toLocaleLowerCase();
          prefix = event.timeStamp - lastTyped < 750 && prefix !== key ? prefix + key : key;
          lastTyped = event.timeStamp;
          // A repeated initial cycles through matching names.
          for (let i = prefix.length === 1 ? 1 : 0; i <= items.length; i++) {
            const candidate = (index + i) % items.length;
            const label = desktop ? items[candidate] : items[candidate].cells[0];
            if (label?.textContent.trim().toLocaleLowerCase().startsWith(prefix)) {
              next = candidate;
              break;
            }
          }
          if (next === undefined) return;
        }
      }
      choose(items, items[Math.max(0, Math.min(next, items.length - 1))], event, true);
    }
    event.preventDefault();
  });
}

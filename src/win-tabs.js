import { emit, listeners } from './win-events.js';
/** Bind one horizontal tablist to panels identified by aria-controls. */
export function bindTabs(list, signal) {
  const on = listeners(signal);
  const tabs = [...list.querySelectorAll('[role=tab]')];
  const panels = tabs.map(tab => list.ownerDocument.getElementById(tab.getAttribute('aria-controls')));
  if (panels.some(panel => !panel)) throw new Error('Missing tab panel');
  function select(tab, notify = true) {
    tabs.forEach((item, index) => {
      const active = item === tab;
      item.tabIndex = active ? 0 : -1;
      item.setAttribute('aria-selected', String(active));
      panels[index].hidden = !active;
    });
    if (notify) emit(list, 'win-tab', { index:tabs.indexOf(tab), tab });
  }
  for (const tab of tabs) {
    on(tab, 'click', () => select(tab));
    on(tab, 'keydown', event => {
      const enabled = tabs.filter(item => !item.disabled);
      const index = enabled.indexOf(tab);
      const next = {
        Home: enabled[0], End: enabled.at(-1),
        ArrowRight: enabled[(index + 1) % enabled.length],
        ArrowLeft: enabled.at(index - 1)
      }[event.key];
      if (!next) return;
      event.preventDefault();
      select(next);
      next.focus();
    });
  }
  select(tabs.find(t => !t.disabled && t.getAttribute('aria-selected') === 'true') ||
    tabs.find(t => !t.disabled), false);
}

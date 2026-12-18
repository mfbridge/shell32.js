import { bindContextMenu, editCommands, windowMenuItems } from '../src/shell32.js';
import { bindGalleryDesktop, folderViews, openFile } from './shell-desktop.js';

const $ = selector => document.querySelector(selector);
const frame = $('main');
const report = $('.win-report');
const tray = $('time');

async function showProperties(dialogs, title, description, controls = '', apply) {
  const body = document.createElement('div');
  body.className = 'gallery-properties';
  body.innerHTML = '<div class="description"></div>' + controls;
  body.firstElementChild.textContent = description;
  const fields = await dialogs.form({
    title, body, cancel:Boolean(apply), submit:form => form.elements
  });
  if (fields) apply?.(fields);
}

// Clock settings belong to this gallery session.
let offset = 0;
function clock() {
  const date = new Date(Date.now() + offset);
  tray.textContent = date.toLocaleTimeString([], { hour:'numeric', minute:'2-digit' });
  tray.title = date.toLocaleDateString([], { dateStyle:'full' });
}
function adjustClock(properties) {
  const date = new Date(Date.now() + offset);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();
  properties('Date and Time Properties', 'Set the date and time shown in Widget Explorer.',
    `<label>Date<input class="win-edit" type="date" name="day" required value="${local.slice(0,10)}"></label>
     <label>Time<input class="win-edit" type="time" name="hour" required value="${local.slice(11,16)}"></label>`,
    fields => {
      offset = new Date(fields.day.value + 'T' + fields.hour.value).getTime() - Date.now();
      clock();
    });
}

function taskbarProperties(properties) {
  properties('Taskbar Properties', 'Notification area',
    `<label class="win-check"><input type="checkbox" name="clock" ${tray.hidden ? '' : 'checked'}><span>Show the clock</span></label>`,
    fields => { tray.hidden = !fields.clock.checked; });
}

function toolbarItems() {
  return [
    { label:'Standard &Buttons', checked:!$('.win-toolbar').hidden, run:() => $('.win-toolbar').toggleAttribute('hidden') },
    { label:'&Folders', checked:!$('.win-tree').hidden, run:() => $('#folders').click() },
    { label:'&Status Bar', checked:!$('footer').hidden, run:() => $('footer').toggleAttribute('hidden') }
  ];
}

function treeItems(target, properties) {
  const node = target.closest('summary,button');
  if (!node) return toolbarItems();
  const branch = node.matches('summary');
  return [
    { label:branch ? node.parentElement.open ? '&Collapse' : '&Expand' : '&Open',
      default:true, run:() => node.click() },
    null,
    { label:'P&roperties', run:() => properties(node.textContent + ' Properties',
      branch ? 'Folder\n' + node.textContent : 'Widget Explorer\nDesktop / UI Kit / ' + node.textContent) }
  ];
}

function sortBy(column, descending = false) {
  const body = report.querySelector('tbody');
  const rows = [...body.rows];
  const text = row => row.cells[column].textContent;
  rows.sort((a, b) => text(a).localeCompare(text(b)) * (descending ? -1 : 1));
  body.append(...rows);
  for (const header of report.querySelectorAll('th')) header.removeAttribute('aria-sort');
  report.querySelectorAll('th')[column].setAttribute('aria-sort', descending ? 'descending' : 'ascending');
  report.scrollTop = 0;
}

function reportItems(target, properties) {
  const header = target.closest('th');
  if (header) return [
    { label:'Sort &Ascending', run:() => sortBy(header.cellIndex) },
    { label:'Sort &Descending', run:() => sortBy(header.cellIndex, true) },
    null,
    { label:'&Name', checked:true },
    ...['Type', 'Location'].map(name => {
      const flag = 'hide-' + name.toLowerCase();
      return { label:'&' + name, checked:!report.classList.contains(flag), run:() => report.classList.toggle(flag) };
    })
  ];
  const selected = [...report.querySelectorAll('tbody tr[aria-selected=true]')];
  const row = target.closest('tbody tr');
  const columns = [...report.querySelectorAll('th')];
  const items = [
    { label:'Arrange Icons &by', children:columns.map(th => ({
      label:'&' + th.textContent, checked:th.hasAttribute('aria-sort'), run:() => sortBy(th.cellIndex)
    })) },
    { label:'&View', children:folderViews() },
    { label:'Select &All', shortcut:'Ctrl+A', run:() => {
      for (const item of report.querySelectorAll('tbody tr')) item.setAttribute('aria-selected', 'true');
      report.dispatchEvent(new Event('change'));
    } }
  ];
  if (!row) return items;
  const [name, type, location] = [...row.cells].map(cell => cell.textContent);
  const summary = selected.length > 1 ? selected.length + ' objects selected' : [name, type, location].join('\n');
  return [
    { label:'&Open', default:true, run:selected.length === 1 && (() => openFile(row)) },
    null,
    { label:'&Copy', run:navigator.clipboard && (async () => {
      try {
        await navigator.clipboard.writeText(selected.map(item => item.innerText).join('\r\n'));
      } catch {
        $('#status').textContent = 'Clipboard access denied.';
      }
    }) },
    ...items,
    null,
    { label:'P&roperties', run:() => properties('Properties', summary) }
  ];
}

export function bindGalleryMenus({ shell, getCommands, show, dialogs }) {
  const properties = showProperties.bind(null, dialogs);
  const showTaskbar = () => taskbarProperties(properties);
  const showClock = () => adjustClock(properties);
  const desktopItems = bindGalleryDesktop({ show, properties, taskbarProperties:showTaskbar, shell });
  clock();
  tray.ondblclick = showClock;
  const timer = setInterval(clock, 10000);
  shell.signal.addEventListener('abort', () => clearInterval(timer), { once:true });
  bindContextMenu(document.documentElement, target => {
    const field = target.closest('.win-edit');
    if (field) return editCommands(field, command => {
      $('#status').textContent = command === 'paste' ? 'Paste unavailable. Press Ctrl+V.' : 'Clipboard access denied.';
    });
    const caption = target.closest('.win-caption');
    if (caption && !target.closest('button,.items')) {
      const owner = caption.closest('.win-window');
      if (owner.matches('dialog')) return windowMenuItems({ Close:() => owner.close() });
      if (owner.matches('[data-win-draggable]')) return windowMenuItems({
        Move:() => owner.dispatchEvent(new Event('win-move')),
        Size:() => owner.dispatchEvent(new Event('win-size'))
      });
    }
    if (target.closest('dialog')) return;
    if (target.closest('.win-tree')) return treeItems(target, properties);
    if (target.closest('.win-report')) return reportItems(target, properties);
    if (target.closest('.win-desktop') || target === document.body || target === document.documentElement) return desktopItems(target);
    if (target.closest('.win-toolbar, .win-status, .win-menu-bar') && !target.closest('.items')) return toolbarItems();
    if (target.closest('#task')) return windowMenuItems(getCommands());
    if (target.closest('#start')) return [
      { label:'&Open', run:() => $('#start').click() },
      { label:'&Explore', run:() => { show(true); $('[data-win-open=files]').click(); } },
      null, { label:'P&roperties', run:showTaskbar }
    ];
    const modern = ['server-2003','xp-classic'].includes(document.documentElement.dataset.winTheme);
    if (target.closest('.win-taskbar')) {
      const desktop = modern ? 'Show the &Desktop' : '&Minimize All Windows';
      return [
        ...(target.closest('time') ? [{ label:'&Adjust Date/Time', run:showClock }, null] : []),
        { label:'&Cascade Windows' }, { label:'Tile Windows &Horizontally' }, { label:'Tile Windows &Vertically' },
        { label:frame.hidden ? '&Undo ' + desktop.replace('&', '') : desktop, run:() => show(frame.hidden) },
        null, { label:'P&roperties', run:showTaskbar }
      ];
    }
  }, shell.signal);
}

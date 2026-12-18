import { bindStartMenu, bindDesktop } from '../src/shell32.js';
import { renderPopup } from '../src/win-popup.js';

const $ = selector => document.querySelector(selector);
const report = $('.win-report');
const desktop = $('.win-desktop');
const theme = () => document.documentElement.dataset.winTheme;
const modes = { icons:'Lar&ge Icons', small:'S&mall Icons', list:'&List', details:'&Details' };

function changeView(mode) {
  report.dataset.winView = mode;
  report.scrollLeft = report.scrollTop = 0;
  const current = report.querySelector('tbody [tabindex="0"]');
  if (current && !report.hidden) {
    current.scrollIntoView({ block:'nearest', inline:'nearest' });
    if (mode === 'details') report.scrollTop = Math.max(0, report.scrollTop - $('thead').offsetHeight);
  }
  for (const [index, button] of [...$('#folder-views').children].entries()) {
    button.setAttribute('aria-checked', Object.keys(modes)[index] === mode);
  }
}

export function folderViews() {
  return Object.entries(modes).map(([mode, label]) => ({
    label, radio:true, checked:mode === (report.dataset.winView || 'details'), run:() => changeView(mode)
  }));
}

export function openFile(row) {
  if (row.dataset.file) {
    window.location.assign(row.dataset.file);
    return;
  }
  const name = row.cells[0].textContent;
  const page = ['Windows', 'Drag'].includes(name) ? 'windows' : 'controls';
  $('[data-win-open=' + page + ']').click();
  if (page === 'controls') $(name === 'Scrollbars' ? '#editing' : '#basic').click();
}

export function bindGalleryDesktop({ show, properties, taskbarProperties, shell }) {
  bindDesktop(desktop, shell.signal);
  renderPopup($('#folder-views'), folderViews());
  const updateViews = () => {
    for (const item of document.querySelectorAll('.view-only')) item.hidden = report.hidden;
  };
  new MutationObserver(updateViews).observe(report, { attributeFilter:['hidden'] });
  updateViews();
  report.addEventListener('win-activate', event => openFile(event.target));

  function visit(page, mode) {
    show(true);
    $('[data-win-open=' + page + ']').click();
    if (mode) changeView(mode);
    if (page === 'files') report.querySelector('tbody [tabindex="0"]')?.focus({ preventScroll:true });
  }
  const explorer = () => visit('files', 'details');
  const documents = () => visit('files', 'icons');
  const display = () => $('#references').click();
  const about = () => $('#general [data-about]').click();
  const notepad = () => {
    visit('controls');
    $('#editing').click();
    $('textarea').focus();
  };
  const controls = () => { visit('controls'); $('#basic').click(); };
  const actions = {
    computer:documents, documents, folder:controls, briefcase:explorer,
    network:() => properties('Network Neighborhood', 'No computers are connected.'),
    bin:() => properties('Recycle Bin', 'The Recycle Bin is empty.')
  };
  const labels = {
    computer:'My Computer', documents:'My Documents', network:'Network Neighborhood',
    bin:'Recycle Bin', briefcase:'My Briefcase', folder:'UI Kit'
  };
  let order = 'desktop';
  let iconsVisible = true;
  function arrange() {
    const names = {
      nt:['computer','network','bin','briefcase','folder'],
      '98':['computer','documents','network','bin','folder'],
      me:['documents','computer','network','bin','folder'],
      'xp-classic':['documents','computer','folder','bin'],
      'server-2003':['computer','documents','folder','bin']
    }[theme()];
    desktop.toggleAttribute('data-sorted', order === 'name');
    if (order === 'name') names.sort((a, b) => labels[a].localeCompare(labels[b]));
    desktop.replaceChildren(...names.map(name => {
      const item = document.createElement('div');
      item.className = 'win-icon';
      item.dataset.icon = name;
      const text = name === 'network' && theme() === 'me' ? 'My Network Places' : labels[name];
      const icon = document.createElement('i');
      icon.className = 'win-large-' + name;
      item.append(icon);
      const wrap = name === 'network' || (name === 'documents' && ['xp-classic','server-2003'].includes(theme()));
      const words = wrap ? text.split(/ (?=[^ ]+$)/) : [text];
      for (const word of words) {
        const line = document.createElement('span');
        line.textContent = word;
        if (item.lastElementChild !== icon) item.append(' ');
        item.append(line);
      }
      item.hidden = !iconsVisible;
      return item;
    }));
  }
  arrange();
  $('#theme').addEventListener('change', arrange);
  desktop.addEventListener('win-activate', event => actions[event.target.dataset.icon]());

  function search() {
    properties('Find Files', 'Find a file in Desktop / UI Kit.',
      '<label>Named<input class="win-edit" name="query" autofocus required></label>', fields => {
        const query = fields.query.value.trim().toLowerCase();
        const match = [...$('tbody').rows].find(row => row.cells[0].textContent.toLowerCase().includes(query));
        explorer();
        if (match) match.click();
        else $('#status').textContent = 'No matching files.';
      });
  }
  function run() {
    properties('Run', 'Type explorer, notepad, control or winver.',
      '<label>Open<input class="win-edit" name="command" autofocus required></label>', fields => {
        const command = fields.command.value.trim().toLowerCase().replace(/\.exe$/, '');
        const commands = new Map([['explorer', explorer], ['notepad', notepad], ['control', display], ['winver', about]]);
        if (commands.has(command)) commands.get(command)();
        else properties('Run', 'Widget Explorer cannot find “' + command + '”.');
      });
  }
  const finish = title => () => properties(title, 'Close Widget Explorer and return to the desktop?', '', () => show(false));
  bindStartMenu($('#start'), () => {
    const nt = theme() === 'nt';
    const modern = ['xp-classic','server-2003'].includes(theme());
    const apps = [
      { label:'&Accessories', icon:'win-folder', children:[
        { label:'&Notepad', icon:'win-document', run:notepad },
        { label:'&Windows Explorer', icon:'win-computer', run:explorer }
      ] },
      { label:'&UI Kit', icon:'win-folder', children:[
        { label:'&Controls', icon:'win-folder', run:controls },
        { label:'&List view', icon:'win-folder', run:explorer },
        { label:'&Windows', icon:'win-folder', run:() => visit('windows') }
      ] },
      { label:'Windows &Explorer', icon:'win-computer', run:explorer }
    ];
    const settings = [
      { label:'&Control Panel', icon:'win-computer', run:display },
      { label:'&Taskbar and Start Menu...', icon:'win-document', run:taskbarProperties }
    ];
    const program = { label:'&Programs', icon:'start-programs', children:apps };
    const docs = { label:'&Documents', icon:'start-documents', children:[
      { label:'&My Documents', icon:'win-folder', run:documents },
      { label:'&Notes', icon:'win-document', run:notepad }
    ] };
    const find = { label:nt || theme() === '98' ? '&Find' : 'Sear&ch', icon:'start-find',
      children:[{ label:'For &Files or Folders...', icon:'win-folder', run:search }] };
    const help = { label:'&Help', icon:'start-help', run:about };
    const execute = { label:'&Run...', icon:'start-run', run };
    const logout = { label:'&Log Off User...', icon:'start-logoff', run:finish('Log Off Windows') };
    const shutdown = { label:'Sh&ut Down...', icon:'start-shutdown', run:finish('Shut Down Windows') };
    return {
      edition:({ nt:'NT Workstation', '98':'98', me:' Me Millennium Edition',
        'xp-classic':' XP Professional', 'server-2003':' Server 2003' })[theme()],
      user:'Administrator',
      items:[
        ...(theme() === '98' ? [{ label:'Windows &Update', icon:'start-update' }, null] : []),
        program,
        ...(theme() === '98' ? [{ label:'F&avorites', icon:'start-favorites', children:apps.slice(1) }] : []),
        docs, { label:'&Settings', icon:'start-settings', children:settings }, find, help, execute, null,
        ...(nt ? [] : [logout]), shutdown
      ],
      panels:theme() === 'server-2003' && [
        [{ label:'Windows &Explorer', icon:'win-folder', run:explorer }, null,
          { label:'UI &Kit', icon:'win-computer', run:controls }, { label:'&Notepad', icon:'win-document', run:notepad },
          null, { label:'All &Programs', children:apps }],
        [{ label:'My &Computer', icon:'win-computer', run:documents }, null,
          { label:'Con&trol Panel', icon:'start-settings', children:settings },
          { label:'&Administrative Tools', icon:'start-admin', children:apps },
          { label:'Printers and &Faxes', icon:'start-printer' }, null,
          { ...help, label:'&Help and Support' }, { label:'&Search', icon:'start-find', run:search }, execute],
        [{ ...logout, label:'&Log Off' }, { ...shutdown, label:'Sh&ut Down' }]
      ]
    };
  }, shell.signal);

  return target => {
    const icon = target.closest('.win-icon');
    if (icon) return [
      { label:'&Open', default:true, run:actions[icon.dataset.icon] },
      { label:'E&xplore', run:explorer }, null,
      { label:'P&roperties', run:() => properties(icon.textContent + ' Properties', 'Desktop / ' + icon.textContent) }
    ];
    return [
      { label:'Arrange &Icons By', children:[
        { label:'&Name', checked:order === 'name', radio:true, run:() => { order = 'name'; arrange(); } },
        { label:'&Default Order', checked:order === 'desktop', radio:true, run:() => { order = 'desktop'; arrange(); } },
        null, { label:'Show Desktop &Icons', checked:iconsVisible, run:() => { iconsVisible = !iconsVisible; arrange(); } }
      ] },
      { label:'Line &Up Icons', run:arrange },
      { label:'&Refresh', run:() => shell.refreshPixels() },
      null, { label:'&Paste' }, { label:'Paste &Shortcut' },
      null, { label:'P&roperties', run:display }
    ];
  };
}

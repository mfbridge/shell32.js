import { mountShell, bindTabs, bindWindow, createDialogs } from '../src/shell32.js';
import { bindGalleryMenus } from './shell-context.js';

const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const frame = $('main');
const shell = mountShell(root);
bindTabs($('[role=tablist]'), shell.signal);
$('#theme').onchange = event => root.dataset.winTheme = event.target.value;
$('#references').onclick = event => {
  event.currentTarget.href = './reference-gallery.html?theme=' + root.dataset.winTheme;
};
$('#pixels').onclick = event => {
  const enabled = root.toggleAttribute('data-win-pixels');
  event.currentTarget.setAttribute('aria-pressed', enabled);
};
for (const link of document.querySelectorAll('[data-win-open]')) {
  link.addEventListener('click', () => $('#status').textContent = link.textContent);
}
const app = bindWindow(frame, {
  task:$('#task'), focusTarget:$('header'),
  onClose() { app.minimize(); return false; }
}, shell.signal);
const show = visible => {
  if (!visible) app.minimize();
  else if (app.state === 'minimized') app.restore();
};
const { getCommands } = app;
$('#exit').onclick = app.close;
const dialogs = createDialogs(frame, $('header'), shell.signal);
const dialog = $('dialog');
$('dialog .win-close').onclick = () => dialog.close();
for (const button of document.querySelectorAll('[data-about]')) {
  button.onclick = () => dialogs.showModal(dialog);
}
$('#toggle').onclick = $('#folders').onclick = () => {
  const hidden = $('.win-tree').toggleAttribute('hidden');
  $('#toggle').setAttribute('aria-pressed', !hidden);
  $('#folders').setAttribute('aria-pressed', !hidden);
};
const slider = $('.win-range');
function update() {
  $('progress').value = slider.value;
  $('output').value = slider.value + '%';
  $('.win-progress').style.setProperty('--win-progress', slider.value + '%');
}
slider.oninput = update;
$('#reset').onclick = () => {
  for (const input of document.querySelectorAll('#general input')) {
    if (input === slider) input.value = input.defaultValue;
    else input.checked = input.defaultChecked;
  }
  update();
};
update();
function updateSelection() {
  const count = $('.win-report').querySelectorAll('tr[aria-selected=true]').length;
  $('#status').textContent = count ? count + ' object(s) selected' : $('tbody').rows.length + ' object(s)';
}
$('.win-report').addEventListener('change', updateSelection);
$('[data-win-open=files]').addEventListener('click', updateSelection);

const fileIcons = { '':'example', '.md':'text', '.css':'css', '.js':'js' };
function addItem(name, type, file = '') {
  const row = $('tbody').insertRow();
  if (file) row.dataset.file = file;
  const extension = file ? file.slice(file.lastIndexOf('.')) : '';
  const cell = row.insertCell();
  const icon = document.createElement('i');
  icon.className = 'win-document win-large-' + fileIcons[extension];
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'win-icon-name';
  label.dataset.extension = extension;
  label.textContent = name;
  cell.append(icon, label);
  row.insertCell().textContent = type;
  row.insertCell().textContent = 'Desktop / UI Kit / ' + name;
}

for (const name of ['Themes','Windows','Menus','Controls','Scrollbars','Views','Tabs','Drag']) {
  const source = ['Tabs','Drag'].includes(name) ? '.js' : '.css';
  addItem(name, 'Example');
  addItem(name, 'Documentation', '../README.md');
  addItem(name, 'Source', '../src/win-' + name.toLowerCase() + source);
}
bindGalleryMenus({ shell, getCommands, show, dialogs });

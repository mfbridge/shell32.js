import { mountShell } from '../src/shell32.js';

const scheme = document.querySelector('#scheme');
const panel = document.querySelector('.win-tab-panel');
const tabs = document.querySelector('.win-tab-list');
const editions = {
  nt: 'winnt40', '98': 'win98se', me: 'winme', 'server-2003': 'winserv2003web',
  'xp-classic': 'https://cdn.wallpapersafari.com/7/54/Q8lbEM.png'
};
const position = (x, y, width, height) => 'left:' + x + 'px;top:' + y + 'px;' +
  (width ? 'width:' + width + 'px;' : '') + (height ? 'height:' + height + 'px;' : '');
// The specimen is a measurement fixture. Only the XP theme picker is live.
const box = (x, y, content, type = '', w, h) =>
  `<div inert class="at ${type}" style="${position(x,y,w,h)}">${content}</div>`;
const action = (x, y, text, w = 75, disabled = false) =>
  `<button inert class="win-button at" style="${position(x,y,w)}" ${disabled ? 'disabled' : ''}><span class="win-label">${text}</span></button>`;
// Fieldset layout starts half a legend above the etched border.
const group = (x, y, w, h, label) =>
  `<fieldset inert class="at win-group" style="${position(x,y-6,w,h+6)}"><legend>${label}</legend></fieldset>`;
const combo = (x, y, text) => box(x, y, '<select disabled><option>' + text + '</option></select>', 'win-combo', 75);
const monitor = (y = 60) => box(110, y, '', 'monitor');
const paperNames = ['1stboot', 'Black Thatch', 'Blue Rivets', 'Bubbles', 'Carved Stone', 'Circles', 'Clouds'];
function list(x, y, w, h, names, { patterns = false, focus = true, count = 20 } = {}) {
  const rows = ['(None)', ...names].map((label, i) => {
    const icon = patterns ? '' : `<i class="${i ? 'paper' : 'none'}"></i>`;
    const state = i ? '' : 'selected' + (focus ? ' win-focus focused' : '');
    return `<div>${icon}<span class="${state}">${label}</span></div>`;
  });
  // Reserve the unseen rows so native scrollbar thumbs scale with the list.
  rows.push(`<aside style="height:${(count - rows.length) * (patterns ? 13 : 17)}px"></aside>`);
  return `<div inert data-win-rows="${count}" class="at win-list paper-list${patterns ? ' patterns' : ''}"
    style="${position(x,y,w,h)}">${rows.join('')}</div>`;
}
function background(theme) {
  if (theme === 'nt') {
    const radio = (x, name, on) => box(x, 370,
      `<input disabled type="radio" ${on ? 'checked' : ''}><span><u>${name[0]}</u>${name.slice(1)}</span>`, 'win-check');
    return monitor() + group(24, 249, 172, 143, '<u>P</u>attern') +
      list(33, 262, 155, 68, ['50% Gray', 'Boxes', 'Critters', 'Diamonds'], { patterns:true, count:14 }) +
      action(96, 335, '<u>E</u>dit Pattern...', 92, true) +
      group(207, 249, 172, 143, '<u>W</u>allpaper') +
      list(216, 262, 155, 68, ['Blue Lace 16', 'Blue Monday', 'Blue Monday 16', 'Coffee Bean'],
        { patterns:true, focus:false, count:16 }) +
      action(279, 335, '<u>B</u>rowse...', 92) + box(216, 370, '<u>D</u>isplay:', 'embossed') +
      radio(269, 'Tile', false) + radio(322, 'Center', true);
  }
  if (theme === '98') {
    return monitor() + group(24, 249, 356, 144, 'Wallpaper') +
      box(33, 266, '<u>S</u>elect an HTML Document or a picture:') +
      list(34, 285, 249, 96, paperNames, { count:22 }) +
      action(294, 285, '<u>B</u>rowse...') + action(294, 314, '<u>P</u>attern...') +
      box(294, 345, '<u>D</u>isplay:') + combo(294, 361, 'Center');
  }
  if (theme === 'me') {
    const names = paperNames.slice();
    names.splice(3, 0, 'Boiling Point');
    return monitor(64) + box(24, 264, '<u>S</u>elect a background picture or HTML document as Wallpaper:') +
      list(24, 280, 272, 114, names, { count:43 }) + action(306, 282, '<u>B</u>rowse...') +
      box(306, 318, 'Picture <u>D</u>isplay:', 'embossed') + combo(306, 334, 'Center') +
      action(306, 368, '<u>P</u>attern...');
  }
  return box(114, 69, '', 'lcd') + box(24, 238, 'Bac<u>k</u>ground:') +
    list(24, 257, 272, 114, ['Ascent', 'Autumn', 'Azul', 'Bliss', 'Blue Lace 16', 'Coffee Bean'], { count:31 }) +
    action(306, 257, '<u>B</u>rowse...') + box(306, 292, '<u>P</u>osition:', 'embossed') +
    combo(306, 308, 'Stretch') + box(306, 339, '<u>C</u>olor:') + box(306, 355, '', 'color-well', 75, 21) +
    action(24, 376, 'Customize <u>D</u>esktop...', 135);
}
function themes() {
  return box(24, 59, 'A theme is a background plus a set of sounds, icons, and other elements<br>to help you personalize your computer with one click.') +
    '<label for="xp-picker" class="at" style="left:24px;top:101px">Theme:</label>' +
    `<div class="at win-combo" style="left:24px;top:119px;width:192px"><select id="xp-picker">
      <option>My Current Theme</option><option>Windows XP</option><option selected>Windows Classic</option>
      <option>More themes online...</option><option>Browse...</option>
    </select></div>` + action(223, 116, 'Save As...') + action(304, 116, 'Delete', 75, true) +
    box(27, 168, `<div class="win-window win-resizable">
      <div class="win-caption">Active Window<div class="win-window-controls">
        <button class="win-minimize"></button><button class="win-maximize"></button><button class="win-close"></button>
      </div></div>
      <div class="win-menu-bar">Normal <span class="embossed">Disabled</span> Selected</div>
      <div class="win-report">Window Text</div>
    </div><i class="bin"></i>`, 'preview', 351, 223);
}
function render() {
  const theme = scheme.value;
  const xp = theme === 'xp-classic';
  const modern = xp || theme === 'server-2003';
  document.documentElement.dataset.winTheme = theme;
  const labels = modern ? ['Themes', 'Desktop', 'Screen Saver', 'Appearance', 'Settings'] :
    ['Background', 'Screen Saver', 'Appearance', ...(theme === 'nt' ? ['Plus!'] : ['Effects', 'Web']), 'Settings'];
  tabs.innerHTML = labels.map((name, i) =>
    `<button class="win-tab" aria-selected="${i === (theme === 'server-2003' ? 1 : 0)}">${name}</button>`).join('');
  panel.innerHTML = xp ? themes() : background(theme);
  document.querySelector('#source').href = xp ? editions[theme] :
    'https://guidebookgallery.org/pics/gui/settings/appearance/' + editions[theme] + '-1-1.png';
  document.querySelector('#hint').textContent = xp ? 'Open the Theme list to match the screenshot. ' : '';
}
const requested = new URLSearchParams(location.search).get('theme');
scheme.value = Object.hasOwn(editions, requested) ? requested : '98';
scheme.onchange = () => {
  render();
  history.replaceState(null, '', '?theme=' + scheme.value);
};
render();
mountShell(document.documentElement);

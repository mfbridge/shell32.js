import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { capture, colors, crop, decode, digest, gray, palette, pixel, themes, white } from './pixels.mjs';

const expected = JSON.parse(readFileSync(new URL('./original-rgb.json', import.meta.url)));
const GUIDE = 'https://guidebookgallery.org/pics/gui/';
const SHEETS = {
  'nt': ['nt', 'winnt40', '206fd0d3af2650120f16ab0ad71314f6733ae27637a293b42ad2739abbeb786e'],
  '98': ['98', 'win98se', 'a71d872994000f5c957c1aad40f4e533139a8b77f1de52e1638d07e21c558821'],
  'me': ['me', 'winme', '148446cf18cfb79f94823e2118755a8352bdc4d47a8c6a14af0d910ca37ba2ba'],
  'xp-classic': ['xp-theme', 'https://cdn.wallpapersafari.com/7/54/Q8lbEM.png',
           '33066acd7540055673b332511adaba67247d89245bc91428057ee9d0e5686a17'],
  'server-2003': ['server', 'winserv2003web',
          'b45d6db5fca841236afffdfc2a90e60cd328f05251109b13a1707260a4162943'],
};
// XP uses LCD subpixel smoothing in this capture. Check every pixel outside
// its text runs and shaded Recycle Bin. The full-image report includes them.
const EXCEPTIONS = {
  'xp-classic': [
    [5, 7, 109, 18], [17, 34, 56, 44], [67, 35, 110, 47], [118, 35, 185, 47],
    [195, 35, 256, 47], [265, 35, 306, 47], [24, 61, 367, 72], [24, 74, 277, 86],
    [24, 103, 61, 112], [27, 125, 109, 134], [236, 122, 286, 131],
    [26, 143, 130, 204], [56, 209, 142, 219], [60, 227, 202, 238], [59, 248, 134, 258],
    [324, 348, 356, 380], [187, 421, 205, 430], [259, 421, 294, 430],
  ],
  'server-2003': [[114, 69, 291, 228], [30, 259, 46, 369]],  // monitor and six thumbnail cells
};
// name, theme, original URL suffix, caption origin, width, window title.
// The menu icon can be omitted from the comparison when it is specific to
// another application. Include the entire gradient row and the control group.
const CAPTIONS = [
  ['winnt40-filemanager', 'nt', 'system/managers/filemanager/winnt40.png', 4, 4, 407, 'My Computer'],
  ['index-filemanager', '98', 'system/managers/filemanager/win98se.png', 4, 4, 544, 'My Computer'],
  ['winme-filemanager', 'me', 'system/managers/filemanager/winme.png', 4, 4, 672, 'My Computer'],
  ['server-filemanager', 'server-2003', 'system/managers/filemanager/winserv2003web.png', 0, 0, 800, 'My Computer'],
  ['index-notepad', '98', 'applications/office/notepad/win98.png', 4, 4, 472, 'General - Notepad'],
  ['winme-notepad', 'me', 'applications/office/notepad/winme.png', 4, 4, 592, 'GENERAL - Notepad'],
  ['index-search', '98', 'system/features/search/win98se-1-1.png', 4, 4, 431, 'Find: All Files'],
  ['server-search', 'server-2003', 'system/features/search/winserv2003web.png', 4, 4, 592, 'Search Results'],
  ['index-run', '98', 'system/features/run/win98.png', 3, 3, 341, 'Run'],
  ['index-full', '98', 'desktop/full/win98se.png', 252, 11, 380, 'Folder Options'],
  ['server-full', 'server-2003', 'desktop/full/winserv2003web.png', 260, 9, 524,
   'This computer - Terminal Services Manager'],
];

async function loadSheet(theme, folder, download) {
  const [name, edition, hash] = SHEETS[theme];
  const url = edition.startsWith('https:') ? edition : GUIDE + 'settings/appearance/' + edition + '-1-1.png';
  const path = join(folder, name + '.png');
  const missing = download && !existsSync(path);
  let data;
  if (missing) {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Shell32.js reference tests/1.0', Accept: 'image/png' },
      signal: AbortSignal.timeout(25000)
    });
    if (!response.ok) throw Error(`${url} returned ${response.status}`);
    data = Buffer.from(await response.arrayBuffer());
  } else {
    data = readFileSync(path);
  }
  const image = decode(data);
  assert.equal(digest(image), hash, `${path} does not match ${url}`);
  if (missing) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(path, data, { flag: 'wx' });
  }
  return theme === 'xp-classic' ? crop(image, 237, 94, 404, 448) : image;
}

function mask(image, theme, scale = 1) {
  const data = Buffer.from(image.data);
  for (const [left, top, right, bottom] of EXCEPTIONS[theme] ?? []) {
    for (let y = top * scale; y < bottom * scale; y++) {
      const start = y * image.width;
      data.fill(0, (start + left * scale) * 3, (start + right * scale) * 3);
    }
  }
  return { ...image, data };
}

function compare(image, original, theme, output) {
  const { width, height, data } = image;
  assert.deepEqual([original.width, original.height], [width, height]);
  const triptych = output && new PNG({ width: width * 3, height });
  let left = width, top = height, right = 0, bottom = 0, changed = 0, error = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const delta = Math.abs(data[i] - original.data[i])
        + Math.abs(data[i + 1] - original.data[i + 1]) + Math.abs(data[i + 2] - original.data[i + 2]);
      if (delta) {
        changed++;
        error += delta;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
      if (triptych) {
        const offset = (y * triptych.width + x) * 4;
        const shade = Math.floor(Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 3);
        const diff = delta ? 0xff4137 : shade * 0x010101;
        for (const [column, color] of [pixel(original, x, y), pixel(image, x, y), diff].entries()) {
          triptych.data.writeUInt32BE(color * 256 + 255, offset + column * width * 4);
        }
      }
    }
  }
  if (output) writeFileSync(join(output, theme + '-comparison.png'), PNG.sync.write(triptych));
  const total = width * height;
  const mean = error / data.length;
  console.log(`${theme}: ${changed} of ${total} pixels differ across the complete dialog.`);
  // Bound errors even within the masked artwork, allowing for GPU antialiasing.
  const [maxCount, maxMean] = { 'xp-classic': [9600, 5.9], 'server-2003': [9700, 1] }[theme] ?? [0, 0];
  assert(changed <= maxCount && mean <= maxMean, `${theme} changed ${changed} pixels, mean error ${mean}`);
  return { changed, total, bounds: changed ? [left, top, right, bottom] : null,
    mean_absolute_channel_error: Number(mean.toFixed(4)) };
}

function writeReport(output, report) {
  writeFileSync(join(output, 'comparison.json'), JSON.stringify(report, null, 2) + '\n');
  const names = { nt: 'Windows NT 4.0', '98': 'Windows 98 SE', me: 'Windows Me',
    'xp-classic': 'Windows XP Classic', 'server-2003': 'Windows Server 2003' };
  const sections = themes.map(theme => {
    const { changed, total, mean_absolute_channel_error: mean } = report[theme];
    return `<section id="${theme}">
      <h2>${names[theme]}</h2>
      <p>${changed.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} pixels differ.
        Mean absolute channel error is ${mean.toFixed(4)} on a 0–255 scale.</p>
      <figure>
        <figcaption><span>Original</span><span>Browser</span><span>Changed pixels</span></figcaption>
        <img alt="${names[theme]} original, browser and difference" src="${theme}-comparison.png">
      </figure>
    </section>`;
  });
  writeFileSync(join(output, 'comparison.html'), `<!doctype html>
    <html lang="en"><meta charset="utf-8"><title>Display Properties comparisons</title>
    <style>
      body { margin:24px; font:14px/1.5 system-ui,sans-serif; color:#202832 }
      section { padding-block:4px 24px; overflow:auto }
      figure { margin:0; width:max-content }
      figcaption { display:grid; grid-template-columns:repeat(3,1fr); font-weight:600 }
      img { display:block; image-rendering:pixelated }
    </style>
    <h1>Display Properties at 96 dpi</h1>
    <p>Every RGB difference is marked in red. The counts include all text and artwork.</p>
    ${sections.join('\n')}</html>`);
}

function checkReplication(actual, baseline, scale, theme) {
  for (let y = 0; y < actual.height; y++) {
    for (let x = 0; x < actual.width; x++) {
      if (pixel(actual, x, y) !== pixel(baseline, Math.floor(x / scale), Math.floor(y / scale))) {
        assert.fail(`${theme} at ${scale}x diverges from integer replication at ${x},${y}`);
      }
    }
  }
}

export async function checkSheets(withPage, { output, references, fetch }) {
  const report = {}, baseline = {};
  for (const scale of [1, 2, 3]) {
    await withPage(async page => {
      const properties = name => capture(page, { selector: '#properties', output, name });
      for (const theme of themes) {
        await page.goto('/examples/reference-gallery.html?theme=' + theme);
        assert.equal(await page.inputValue('#scheme'), theme);
        if (theme === 'xp-classic') {
          await page.click('#xp-picker');
          await page.waitForSelector('#xp-picker:open');
        }
        const image = await properties(`properties-${theme}-${scale}x`);
        assert.deepEqual([image.width, image.height], [(theme === 'nt' ? 406 : 404) * scale, 448 * scale]);
        const tested = mask(image, theme, scale);
        if (scale > 1) {
          checkReplication(tested, baseline[theme], scale, theme);
          continue;
        }
        if (references) {
          const original = await loadSheet(theme, references, fetch);
          report[theme] = compare(image, original, theme, output);
          assert.equal(digest(mask(original, theme)), expected[theme]);
        }
        assert.equal(digest(tested), expected[theme], theme + ' original pixels changed');
        baseline[theme] = tested;
        if (theme === '98') {
          // Changing the scheme must clear stale bitmap positions.
          await page.locator('.paper-list').evaluate(list => list.scrollTop = list.scrollHeight);
          await page.waitForFunction(() =>
            document.querySelector('.paper-list').style.getPropertyValue('--win-row-position') === '100%');
          for (const scheme of ['nt', '98']) {
            await page.selectOption('#scheme', scheme);
            assert.equal(digest(await properties()), expected[scheme]);
          }
        }
      }
    }, { deviceScaleFactor: scale });
  }
  if (output && references) writeReport(output, report);
  console.log('Passed five Display Properties references at 1x, 2x and 3x.');
}

export async function checkStates(page, output) {
  const shot = (selector, name) => capture(page, { selector, output, name });
  await page.goto('/tests/states.html');
  await page.keyboard.press('Tab');
  // The pointer obscures the bottom of the NT Permissions button.
  assert.equal(digest(crop(await shot('#permission'), 0, 0, 75, 14)), expected['nt-focus']);
  const grip = await shot('.win-grip span');
  assert.equal(digest(crop(grip, grip.width - 13, grip.height - 13, 12, 12)), expected.grip);
  assert.equal(digest(await shot('.win-info')), expected.info);
  for (const [name, theme, , , , width, title] of CAPTIONS) {
    await page.evaluate(args => caption(args), [name, theme, width, title]);
    const image = await shot('header', name + '-caption');
    assert.deepEqual([image.width, image.height], [width, 18]);
    const boxes = [[0, 0, width, 1], [width - 54, 0, 54, 18], [18, 0, width - 18, 18]];
    if (['winnt40-filemanager', 'index-filemanager', 'winme-filemanager', 'index-full', 'index-run'].includes(name)) boxes.push([0, 0, width, 18]);
    assert.deepEqual(boxes.map(box => digest(crop(image, ...box)).slice(0, 16)), expected[name].slice(0, boxes.length), name);
  }
  console.log(`Passed ${CAPTIONS.length} caption layouts, NT keyboard focus, grip and information icon.`);
  await checkMenusAndIcons(page, shot);
  for (const theme of themes) {
    await page.evaluate(theme => caption(['window', theme, 500, 'My Computer']), theme);
    await checkButtons(page, palette(theme));
    await checkPicker(page, theme, output);
  }
  console.log('Passed hover, press, disabled, indeterminate, keyboard and popup states in all five themes.');
}

async function checkButtons(page, { face, dark }) {
  const shot = selector => capture(page, { selector, hover: true });
  const corner = async selector => pixel(await shot(selector), 0, 0);
  await page.mouse.move(0, 0);
  assert.equal(await corner('#tool'), face);
  await page.hover('#tool');
  assert.equal(await corner('#tool'), white);
  await page.mouse.down();
  assert.equal(await corner('#tool'), gray);
  await page.mouse.up();
  assert.equal(await corner('#action'), white);
  await page.hover('#action');
  await page.mouse.down();
  assert.equal(await corner('#action'), dark);
  await page.mouse.up();
  assert.equal(await corner('#action'), white);
  const disabled = colors(crop(await shot('#disabled'), 4, 4, 67, 15));
  assert(disabled.has(gray) && disabled.has(white));
  const symbol = await shot('.win-toolbar .win-close');
  assert.equal(pixel(symbol, 4, 3), gray);
  assert.equal(pixel(symbol, 8, 8), white);
  await page.hover('header .win-minimize');
  await page.mouse.down();
  const pressed = await shot('header .win-minimize');
  assert.equal(pixel(pressed, 0, 0), gray);
  assert.equal(pixel(pressed, 4, 9), face);
  assert.equal(pixel(pressed, 5, 10), 0);
  await page.mouse.up();
  const check = page.locator('#check');
  await check.uncheck();
  await check.hover();
  await page.mouse.down();
  assert.equal(pixel(await shot('#check'), 3, 3), face);
  await page.mouse.up();
  assert(await check.isChecked());
  assert.equal(pixel(await shot('#check'), 3, 3), white);
  await check.evaluate(box => box.indeterminate = true);
  assert.deepEqual(colors(crop(await shot('#check'), 2, 2, 9, 9)), new Set([face, white]));
  await check.evaluate(box => box.indeterminate = false);
}

async function checkPicker(page, theme, output) {
  await page.selectOption('#choose', { label: 'First' });
  await page.click('#choose');
  await page.waitForSelector('#choose:open');
  await page.mouse.move(0, 0);
  const picker = await page.locator('#choose').boundingBox();
  const rows = await page.locator('#choose option').evaluateAll(rows =>
    rows.map(r => r.getBoundingClientRect().toJSON()));
  assert.equal(rows[0].y, picker.y + 22);
  assert(rows.every(row => row.height === 13));
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#choose option:focus').innerText(), 'Third');
  const popup = await capture(page, { name: 'states-' + theme, output });
  const x = Math.floor(rows[0].x + rows[0].width - 3);
  assert.deepEqual(rows.map(row => pixel(popup, x, Math.floor(row.y) + 2)), [white, white, palette(theme).highlight]);
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('#choose'), 'Third');
  await page.click('#choose');
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#choose'), 'Third');
  assert.equal(await page.locator('#choose:open').count(), 0);
}

async function checkMenusAndIcons(page, shot) {
  // Include accelerator underlines in the Notepad and Distributed File System menus.
  for (const theme of ['nt', '98', 'me', 'server-2003']) {
    const labels = theme === 'server-2003' ? ['File', 'Action', 'View', 'Help'] : ['File', 'Edit', 'Search', 'Help'];
    await page.evaluate(([theme, labels]) => {
      document.documentElement.dataset.winTheme = theme;
      document.querySelector('nav').innerHTML = labels.map(s =>
        '<details><summary><u>' + s[0] + '</u>' + s.slice(1) + '</summary></details>').join('');
    }, [theme, labels]);
    assert.equal(digest(crop(await shot('nav'), 0, 0, 200, 19)).slice(0, 16), expected['menu-' + theme], theme);
  }

  // Server 2003 IIS window, on white.
  for (const name of ['folder', 'document']) {
    assert.equal(digest(await shot('#icons .win-' + name)).slice(0, 16), expected[name + '-xp']);
  }
  const widths = { help: 20, httpadm: 39, Images: 35, logs: 19, mastersettings: 70,
    'about.asp': 48, 'autoconfiglang.asp': 89 };
  await page.locator('#labels').evaluate((el, names) => el.innerText = names.join('\n'), Object.keys(widths));
  const labels = await shot('#labels');
  for (const [i, [name, width]] of Object.entries(widths).entries()) {
    assert.equal(digest(crop(labels, 0, i * 13, width, 13)).slice(0, 16), expected[name], name);
  }
  console.log('Passed four menu bars, two shell icons and seven file labels.');
}

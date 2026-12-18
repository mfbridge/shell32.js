import { createWindow } from '../src/shell32.js';

// A tiny canvas client. The host owns drawing and session storage.
const canvas = document.createElement('canvas');
canvas.width = 320;
canvas.height = 200;
canvas.setAttribute('aria-label', 'Drawing area');
const ctx = canvas.getContext('2d');
const launcher = document.querySelector('#launcher');
const files = new Map();
const snapshot = () => ctx.getImageData(0, 0, canvas.width, canvas.height);
let name = 'Summit.bmp';
let ink = '#101838';
let size = 2;
let scaling = 'integer';
let undo;
let app;

function rectangle(color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function landscape() {
  const sky = ['#21326a','#3e5394','#5f75b1','#819bcb','#abaed2','#efb69e','#ffd591'];
  sky.forEach((color, i) => rectangle(color, 0, i * 20, 320, 20));
  for (let y = -20; y <= 20; ++y) {
    const r = Math.round(Math.sqrt(400 - y*y));
    rectangle('#fff1b9', 226 - r, 79 + y, 2*r + 1, 1);
  }
  for (let x = 0; x < 320; ++x) {
    const edge = 38 + Math.floor(Math.abs(x - 99) * 0.82 + 3 * Math.sin(x * 0.4));
    const peak = Math.min(edge, 65 + Math.floor(Math.abs(x - 163) * 0.95));
    const ridge = Math.min(peak, 82 + Math.floor(Math.abs(x - 287) * 0.7));
    rectangle('#475593', x, ridge, 1, 150);
    if (peak < 76) rectangle('#f9decd', x, peak, 1, Math.floor((76 - peak) * (0.48 + 0.34 * Math.sin(x * 0.39))));
    const hill = 104 + Math.round(13 * Math.sin(x / 41) + 3 * Math.sin(x / 8));
    rectangle('#2b3964', x, hill, 1, 96);
    rectangle('#526e9c', x, 132, 1, 68);
    if (x % 6 === 0) rectangle('#acbdd3', x, 135 + x % 37, x % 16, 1);
  }
  for (let y = 0; y < 64; y += 3) rectangle('#ffce94', 212 + y % 9, 134 + y, 28 - y % 14, 1);
  for (let x = 0; x < 320; x += 6) {
    const base = Math.round(143 + 66 * Math.sin(x / 110));
    rectangle('#101838', x, base, 6, 80);
    const h = 12 + (x * 13) % 32;
    if (base < 194) for (let y = 0; y < h; y++) {
      const r = Math.floor(y / 6);
      rectangle('#101838', x - r, base - h + y, 2*r + 1, 1);
    }
  }
}
landscape();
files.set(name, snapshot());

let last;
canvas.onpointerdown = event => {
  if (event.button !== 0 || !event.isPrimary) return;
  canvas.setPointerCapture(event.pointerId);
  undo = snapshot();
  app.refresh();
  draw(event);
};
canvas.onpointermove = event => { if (canvas.hasPointerCapture(event.pointerId)) draw(event); };
canvas.onlostpointercapture = () => { last = null; };
function draw(event) {
  const bounds = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width);
  const y = Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height);
  const dx = x - (last?.x ?? x), dy = y - (last?.y ?? y);
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let i = 0; i <= steps; i++) {
    rectangle(ink, x - Math.round(dx*i/steps), y - Math.round(dy*i/steps), size, size);
  }
  last = { x, y };
}

function status() { app.setStatus(name + '     320 × 200     Session drawings'); }
async function choose(save) {
  const options = { files:[...files.keys()], extensions:['.bmp'], name };
  const selected = await (save ? app.dialogs.saveFile(options) : app.dialogs.openFile(options));
  if (!selected) return;
  if (save) files.set(selected, snapshot());
  else {
    undo = snapshot();
    ctx.putImageData(files.get(selected), 0, 0);
  }
  name = selected;
  app.refresh();
  status();
}
function preferences() {
  const pen = document.createElement('div');
  pen.innerHTML = `<label class="win-field">Ink color<input type="color" name="ink"></label>
    <label class="win-field">Width in pixels<input class="win-edit" type="number" name="size" min="1" max="20" required></label>`;
  pen.querySelector('[name=ink]').value = ink;
  pen.querySelector('[name=size]').value = size;
  const view = document.createElement('div');
  for (const [value, label] of [['native','Actual size'],['fit','Fit to window'],['integer','Integer scaling']]) {
    const radio = document.createElement('label');
    radio.className = 'win-check';
    const input = document.createElement('input');
    Object.assign(input, { type:'radio', name:'scale', value, checked:value === scaling });
    radio.append(input, label);
    view.append(radio);
  }
  return app.dialogs.properties({
    pages:[{ label:'Pen', content:pen }, { label:'View', content:view }],
    onApply(values) {
      ink = values.get('ink');
      size = Number(values.get('size'));
      scaling = values.get('scale');
      app.setScaling(scaling);
    }
  });
}

function launch() {
  launcher.hidden = true;
  const open = { label:'&Open...', shortcut:'Ctrl+O', icon:'win-folder', tooltip:'Open (Ctrl+O)',
    hint:'Open a drawing from this session', run:() => choose(false) };
  const save = { label:'&Save As...', shortcut:'Ctrl+S', icon:'win-document', tooltip:'Save As (Ctrl+S)',
    hint:'Keep a copy in this browser session', run:() => choose(true) };
  const revert = { label:'&Undo', shortcut:'Ctrl+Z', hint:'Undo the last edit', enabled:() => !!undo, run() {
    ctx.putImageData(undo, 0, 0);
    undo = null;
  }};
  const settings = { label:'&Properties...', hint:'Change the pen or display size', run:preferences };
  app = createWindow({
    title:'Sketchpad', content:canvas, width:640, height:400, scaling,
    onClose() { launcher.hidden = false; },
    toolbar:[open, save, null, revert, settings],
    menu:[
      { label:'&File', children:[open, save, null, { label:'E&xit', run:() => app.close() }] },
      { label:'&Edit', children:[revert, { label:'&Clear', run:async () => {
        if (!await app.dialogs.confirm('Clear the drawing?')) return;
        undo = snapshot();
        rectangle('#fff', 0, 0, 320, 200);
        app.refresh();
      }}] },
      { label:'&View', children:[settings, { label:'&Full screen', shortcut:'F11',
        enabled:() => document.fullscreenEnabled, checked:() => !!document.fullscreenElement,
        run:() => app.fullscreen().catch(error => app.dialogs.error(error.message)) }] },
      { label:'&Help', children:[
        { label:'&Widget Explorer', run:() => window.open('./shell-gallery.html', '_blank', 'noopener') },
        { label:'HTML and &CSS gallery', run:() => window.open('./no-js.html', '_blank', 'noopener') },
        { label:'&About Sketchpad...', run:() => app.dialogs.messageBox(
          'Sketchpad\nShell32.js canvas example\n\nDrawings last until this page reloads.', { title:'About Sketchpad' }) }
      ] }
    ]
  });
  status();
}
launcher.querySelector('button').onclick = launch;
launch();

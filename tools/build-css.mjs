import { readFileSync } from 'node:fs';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

const sprites = new Map();
const src = new URL('../src/', import.meta.url);
const text = name => readFileSync(new URL(name, src), 'utf8').replaceAll('\r\n', '\n');

function icon(filename, id) {
  if (!sprites.has(filename)) {
    const doc = new DOMParser().parseFromString(text(filename).replace(/<!--[\s\S]*?-->/g, ''), 'image/svg+xml');
    sprites.set(filename, doc);
  }
  const doc = sprites.get(filename);
  const root = doc.documentElement;
  const group = doc.getElementById(id);
  if (group?.parentNode !== root || group.localName !== 'g') {
    throw new Error('Unknown sprite fragment ' + filename + '#' + id);
  }

  // Copy just this drawing and the definitions it uses, including nested references.
  const image = root.cloneNode(false);
  const defs = doc.createElementNS(root.namespaceURI, 'defs');
  image.appendChild(defs);
  const pending = [group];
  const seen = new Set();
  function append(parent, node) {
    parent.appendChild(node.cloneNode(true));
    if (node.nextSibling?.nodeType === 3) parent.appendChild(node.nextSibling.cloneNode());
  }
  while (pending.length) {
    const node = pending.pop();
    for (const child of [node, ...node.getElementsByTagName('*')]) {
      const refs = [...child.attributes].flatMap(attr =>
        Array.from(attr.value.matchAll(/url\(#([^)]+)\)/g), match => match[1]));
      const href = child.getAttribute('href');
      if (href?.startsWith('#')) refs.push(href.slice(1));
      for (const ref of refs) {
        if (seen.has(ref)) continue;
        const def = doc.getElementById(ref);
        if (def?.parentNode.localName !== 'defs') throw new Error('Unknown SVG definition ' + ref);
        seen.add(ref);
        append(defs, def);
        pending.push(def);
      }
    }
  }
  append(image, group);
  return Buffer.from(new XMLSerializer().serializeToString(image).replaceAll('/>', ' />'));
}

function inlineAssets(entry) {
  const css = text(entry)
    .replace(/@import "\.\/([^"]+)";/g, (_, name) => text(name).trim())
    .replace(/url\("\.\/([^"]+)"\)/g, (_, url) => {
      const [name, id] = url.split('#');
      const svg = name.endsWith('.svg');
      if (!svg && !name.endsWith('.woff2')) throw new Error('Unexpected asset ' + name);
      const data = svg ? icon(name, id) : readFileSync(new URL(name, src));
      return 'url("data:' + (svg ? 'image/svg+xml' : 'font/woff2') + ';base64,' + data.toString('base64') + '")';
    });
  if (/@import|url\((?!["']?data:)/.test(css)) throw new Error(entry + ' still references an external asset');
  return css;
}

function compact(css) {
  // Preserve quoted strings, descendant selectors and math operators.
  const tokens = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*.*?\*\/|\s*([{},;>])\s*|\s+/gs;
  return css.replace(tokens, (value, punctuation) => {
    if (/^["']/.test(value)) return value;
    return value.startsWith('/*') ? '' : punctuation ?? ' ';
  }).trim() + '\n';
}

export function stylesheets() {
  const files = new Map();
  for (const stem of ['shell32', 'shell32-desktop']) {
    const css = inlineAssets(stem + '.css');
    let header = '/*! Generated from src/' + stem + '.css by tools/build-css.mjs.\n';
    if (stem === 'shell32') header += text('win-grid-OFL.txt').trim() + '\n';
    header += '*/\n';
    files.set(stem + '.css', header + css);
    files.set(stem + '.min.css', header + compact(css));
  }
  return files;
}

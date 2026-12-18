// Rebuild both pixel families from the original W95F.otf.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import opentype from 'opentype.js';
import woff2 from 'wawoff2';
import { modernCell } from './grid-modern.mjs';

const { positionals, values: { check } } = parseArgs({
  options: { check: { type: 'boolean' } },
  allowPositionals: true
});
if (positionals.length !== 1) throw new Error('Usage: npm run fonts -- path/to/W95F.otf [--check]');
const source = opentype.parse(Uint8Array.from(readFileSync(positionals[0])).buffer);
if (source.names.windows?.fontFamily?.en !== 'W95FA') throw Error('Expected the W95FA source font (W95F.otf)');

const capitals = [7,7,7,8,7,6,8,8,3,5,7,6,9,8,8,7,8,8,7,7,8,7,11,7,7,7];
const widths = new Map(capitals.map((width, i) => [String.fromCharCode(65 + i), width]));
for (const digit of '0123456789') widths.set(digit, 6);
widths.set('.', 3);

// W95FA uses an 80-unit grid. Count signed edge crossings at the cell center.
// The tiny curved corner of the section sign falls between sample points.
function inside(commands, x, y) {
  let start, from, winding = 0;
  for (const command of commands) {
    if (command.type === 'M') {
      start = from = command;
      continue;
    }
    const to = command.type === 'Z' ? start : command;
    if ((from.y > y) !== (to.y > y)) {
      const edge = from.x + (to.x - from.x) * (y - from.y) / (to.y - from.y);
      if (edge > x) winding += to.y > from.y ? 1 : -1;
    }
    from = to;
  }
  return winding !== 0;
}

function raster(glyph, char) {
  const advance = widths.get(char) ?? Math.round(glyph.advanceWidth / 80);
  const rows = new Map();
  if (char === '-') return { advance: 3, rows: new Map([[3, 6]]) };
  const { x1, y1, x2, y2 } = glyph.getBoundingBox();
  const columns = Math.round((x2 - x1) / 80);
  if (columns > 28) throw Error('Unexpected W95FA glyph width for ' + char);
  const bearing = columns < advance ? 1 : 0;
  for (let y = Math.round(y1 / 80); y < Math.round(y2 / 80); y++) {
    let row = 0;
    for (let x = 0; x < columns; x++) {
      if (inside(glyph.path.commands, x1 + 80 * x + 40, 80 * y + 40)) row |= 1 << (x + bearing);
    }
    if (row) rows.set('()'.includes(char) ? y - 1 : y, row);
  }
  return { advance, rows };
}

// Emit one clockwise contour per horizontal run of ink.
function outline(rows) {
  const path = new opentype.Path();
  for (const [y, row] of rows) {
    for (let x = 0; row >>> x;) {
      if (!(row & (1 << x))) {
        x++;
        continue;
      }
      const start = x;
      while (row & (1 << x)) x++;
      path.moveTo(100 * start, 100 * y);
      path.lineTo(100 * start, 100 * (y + 1));
      path.lineTo(100 * x, 100 * (y + 1));
      path.lineTo(100 * x, 100 * y);
      path.close();
    }
  }
  return path;
}

// Aliases such as y and ÿ share the first character's spacing and bitmap.
const codes = new Map();
for (const [code, id] of Object.entries(source.tables.cmap.glyphIndexMap)) {
  if (!codes.has(id)) codes.set(id, []);
  codes.get(id).push(Number(code));
}
const cells = Array.from(codes, ([id, unicodes]) => {
  const glyph = source.glyphs.get(id);
  const char = String.fromCodePoint(unicodes[0]);
  return { name: glyph.name, char, unicodes, ...raster(glyph, char) };
});
cells.unshift({ name: '.notdef', unicodes: [], char: '', advance: 6, rows: new Map() });

function makeFont(modern, bold) {
  const glyphs = cells.map(cell => {
    let { advance, rows } = cell;
    if (modern) ({ advance, rows } = modernCell(cell, bold));
    else if (bold) {
      advance += cell.char === ':' ? 2 : 1;
      rows = new Map(Array.from(rows, ([y, row]) => [y, row | (row << 1)]));
    }
    const path = outline(rows);
    return new opentype.Glyph({
      name: cell.name, unicode: cell.unicodes[0], unicodes: cell.unicodes,
      advanceWidth: 100 * advance, leftSideBearing: path.getBoundingBox().x1, path
    });
  });

  // A foreground color layer keeps pixel outlines out of LCD text smoothing.
  const baseGlyphRecords = [], layerRecords = [];
  glyphs.forEach((glyph, glyphID) => {
    if (!glyph.path.commands.length) return;
    baseGlyphRecords.push({ glyphID, firstLayerIndex: layerRecords.length, numLayers: 1 });
    layerRecords.push({ glyphID, paletteIndex: 0xffff });
  });
  const font = new opentype.Font({
    familyName: modern ? 'Classic UI Modern' : 'Classic UI Grid',
    styleName: bold ? 'Bold' : 'Regular', weightClass: bold ? 700 : 400,
    unitsPerEm: 1100, ascender: 1100, descender: -200,
    designer: 'Based on W95FA by FontsArena.com / Alina Sava',
    license: 'SIL Open Font License 1.1', createdTimestamp: source.tables.head.created,
    glyphs, tables: {
      os2: { usWinAscent: 1100, usWinDescent: 200 },
      cpal: { version: 0, numPaletteEntries: 1, colorRecords: [255], colorRecordIndices: [0] },
      colr: { version: 0, baseGlyphRecords, layerRecords }
    }
  });
  // opentype.js stamps the current time. Restore the source timestamp before
  // WOFF2 encoding, which recalculates the table checksums.
  const tables = font.toTables();
  const head = tables.fields.find(field => field.name === 'head table').value;
  head.modified = head.created;
  return Uint8Array.from(tables.encode());
}

for (const modern of [false, true]) {
  for (const bold of [false, true]) {
    const name = 'win-' + (modern ? 'modern' : 'grid') + (bold ? '-bold' : '-regular') + '.woff2';
    const path = new URL('../src/' + name, import.meta.url);
    const data = await woff2.compress(makeFont(modern, bold));
    if (!check) writeFileSync(path, data);
    else if (!readFileSync(path).equals(data)) throw new Error(name + ' is stale');
    console.log(name + ' (' + data.length + ' bytes)');
  }
}

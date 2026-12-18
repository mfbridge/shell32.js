import { build } from 'esbuild-wasm';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { stylesheets } from './build-css.mjs';

const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });
const dist = new URL('../dist/', import.meta.url);
const files = stylesheets();

for (const minify of [false, true]) {
  const { outputFiles: [file] } = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: ['src/shell32.js'],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    minify,
    write: false,
    banner: { js: '/*! Shell32.js | Generated from src/shell32.js by tools/build.mjs */' }
  });
  files.set(minify ? 'shell32.min.js' : 'shell32.js', file.contents);
}

if (!check) mkdirSync(dist, { recursive: true });
for (const [name, content] of files) {
  const path = new URL(name, dist);
  const data = Buffer.from(content);
  if (!check) writeFileSync(path, data);
  else if (!existsSync(path) || !readFileSync(path).equals(data)) {
    throw new Error(name + ' is missing or stale. Run npm run build.');
  }
  console.log(name + ' (' + data.length + ' bytes)');
}

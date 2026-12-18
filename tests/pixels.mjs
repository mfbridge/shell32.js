import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { PNG } from 'pngjs';

export const themes = ['nt', '98', 'me', 'xp-classic', 'server-2003'];
export const white = 0xffffff, gray = 0x808080;

export function palette(theme) {
  return ['nt', '98'].includes(theme)
    ? { face: 0xc0c0c0, highlight: 0x000080, dark: 0, desktop: 0x008080 }
    : { face: 0xd4d0c8, highlight: 0x0a246a, dark: 0x404040, desktop: 0x3a6ea5 };
}

// The reference hashes cover row-major RGB bytes, with no PNG metadata or alpha.
export function decode(buffer) {
  const { width, height, data } = PNG.sync.read(buffer);
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    rgb[j++] = data[i];
    rgb[j++] = data[i + 1];
    rgb[j++] = data[i + 2];
  }
  return { width, height, data: rgb };
}

export function digest(image) {
  return createHash('sha256').update(image.data).digest('hex');
}

export function pixel(image, x, y) {
  return image.data.readUIntBE((y * image.width + x) * 3, 3);
}

export function colors(image) {
  const values = new Set();
  for (let i = 0; i < image.data.length; i += 3) values.add(image.data.readUIntBE(i, 3));
  return values;
}

export function crop(image, x, y, width, height) {
  assert(x >= 0 && y >= 0 && x + width <= image.width && y + height <= image.height,
    `Crop ${[x, y, width, height]} outside ${image.width}x${image.height}`);
  const data = Buffer.alloc(width * height * 3);
  for (let row = 0; row < height; row++) {
    const offset = ((y + row) * image.width + x) * 3;
    image.data.copy(data, row * width * 3, offset, offset + width * 3);
  }
  return { width, height, data };
}

export async function rect(locator) {
  const box = await locator.boundingBox();
  assert(box, locator.toString());
  // Chromium rounds positive half pixels up, including centered dialogs.
  return [box.x, box.y, box.width, box.height].map(Math.round);
}

export async function region(image, locator) {
  return crop(image, ...await rect(locator));
}

export async function capture(page, { selector, hover, output, name } = {}) {
  if (!hover) await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  const target = selector ? page.locator(selector) : page;
  return decode(await target.screenshot({
    animations: 'disabled',
    path: output && name ? join(output, name + '.png') : undefined
  }));
}

// Saving an image the app was given (pasted or dropped in) as a file in a prototype.
// Part of the dev server's file layer (src/platform/node/build/vite-files-plugin.js).
import fs from 'node:fs';
import path from 'node:path';
import { canonicalDirectory } from '../../lib/safe-paths.js';

/** The folder at a prototype's top that images go in when no module keeps files outside Git. */
export const IMAGE_FOLDER = 'images';
// The most a request may carry, wherever the image goes.
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

// What an image is, from its own first bytes, whatever its name says. Null for anything that isn't one of these.
export function imageExtension(bytes) {
  const ascii = (from, to) => bytes.toString('latin1', from, to);
  if (bytes.length < 12) return null;
  if (bytes.readUInt32BE(0) === 0x89504e47) return 'png';
  if (bytes.readUIntBE(0, 3) === 0xffd8ff) return 'jpg';
  if (ascii(0, 4) === 'GIF8') return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 8) === 'ftyp' && /^avi[fs]$/.test(ascii(8, 12))) return 'avif';
  return null;
}

// "Screenshot 2026-12-27 at 10.03.png" → "screenshot-2026-12-27-at-10-03"
const baseName = name =>
  String(name ?? '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '') || 'image';

/** Writes `bytes` into `dir`'s own `folder` under a name made from `name`, and returns its path in `dir`. An image that's
 * already there is used again, and one is never replaced. Throws a message to show. */
export function saveImage(dir, { folder, name, bytes, limitKB }) {
  const extension = imageExtension(bytes);
  if (!extension) throw new Error('This isn’t an image Studio can keep. Use a PNG, JPEG, WebP, GIF or AVIF.');
  if (bytes.length > limitKB * 1024)
    throw new Error(
      `This image is ${Math.ceil(bytes.length / 1024).toLocaleString('en-US')} KB, and this studio keeps files under ${limitKB.toLocaleString('en-US')} KB. Make it smaller and add it again.`,
    );
  const target = path.join(dir, folder);
  fs.mkdirSync(target, { recursive: true });
  if (!canonicalDirectory(target, dir)) throw new Error(`${folder} isn’t a folder in this prototype.`);
  const base = baseName(name);
  for (let n = 1; ; n++) {
    const file = `${base}${n > 1 ? `-${n}` : ''}.${extension}`;
    const absolute = path.join(target, file);
    try {
      fs.writeFileSync(absolute, bytes, { flag: 'wx' });
      return `${folder}/${file}`;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (fs.lstatSync(absolute).isFile() && fs.readFileSync(absolute).equals(bytes)) return `${folder}/${file}`;
    }
  }
}

#!/usr/bin/env node
/**
 * Packs the built web bundle for in-app updates (run by CI after `npm run build:standalone`).
 *
 *   node apps/web/scripts/pack-update.mjs <dist dir> <updates dir> <version> [notes]
 *
 * Writes into the dist dir:
 *   bundle.json            every file of the bundle and its size (the app checks its folder against it)
 * Writes into the updates dir:
 *   <version>.zip          the complete bundle (art, effects and fonts first; code and the page last)
 *   <version>-core.zip     just the page, the code and the logo, for apps up to 1.0.51: their
 *                          updater could delete a download still being written, so they get a small
 *                          one that saves in a moment, starts, and then fetches the complete zip itself
 *   latest.json            { version, url: core zip, checksum, size, full: { url, checksum, size }, date, notes }
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const [dist, out, version, notes = ''] = process.argv.slice(2);
if (!dist || !out || !version) {
  console.error('usage: pack-update.mjs <dist dir> <updates dir> <version> [notes]');
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

const names = walk(dist)
  .map((p) => relative(dist, p).split(sep).join('/'))
  .filter((n) => n !== 'bundle.json')
  .sort();
if (!names.includes('index.html')) throw new Error('no index.html in ' + dist);

// Code and the page last: an interrupted write loses the least important files first.
const rank = (n) => (n === 'index.html' ? 3 : /^assets\/.*\.(js|css)$/.test(n) ? 2 : 1);
names.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

const sizes = Object.fromEntries(names.map((n) => [n, statSync(join(dist, n)).size]));
const manifest = JSON.stringify({ version, files: sizes });
writeFileSync(join(dist, 'bundle.json'), manifest);

/** Zip the files in exactly this order (bundle.json last), with the zip tool CI already has. */
function pack(list, file) {
  rmSync(file, { force: true });
  execFileSync('zip', ['-q', '-X', '-D', file, '-@'], { cwd: dist, input: [...list, 'bundle.json'].join('\n') });
  return readFileSync(file);
}

const core = names.filter((n) => rank(n) > 1 || n === 'brand/logo.png');
mkdirSync(out, { recursive: true });
const result = {};
for (const [key, list, file] of [
  ['full', names, `${version}.zip`],
  ['core', core, `${version}-core.zip`],
]) {
  const zip = pack(list, resolve(out, file));
  result[key] = { url: `updates/${file}`, checksum: createHash('sha256').update(zip).digest('hex'), size: zip.length };
}

const latest = {
  version,
  url: result.core.url,
  checksum: result.core.checksum,
  size: result.core.size,
  full: result.full,
  date: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  notes: notes.slice(0, 140),
};
writeFileSync(join(out, 'latest.json'), JSON.stringify(latest) + '\n');
console.log(JSON.stringify(latest));
console.log(`files: ${names.length} · full ${(result.full.size / 1e6).toFixed(2)} MB · core ${core.length} files ${(result.core.size / 1e6).toFixed(2)} MB`);

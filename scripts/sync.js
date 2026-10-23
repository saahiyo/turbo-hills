#!/usr/bin/env node
/* Syncs the game (root = source of truth) into the deploy targets:
 *   public/  -> Cloudflare Pages (index.html = landing page, play.html = game)
 *   www/     -> Capacitor Android webDir (index.html = game)
 * Usage: npm run sync
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIRS = ['css', 'js', 'assets'];
// Marketing-only media never needed inside the Android bundle.
const WWW_SKIP = /^assets[\\/](gameplay.*\.(mp4|webm)|preview-.*|between\..*|icon-copy\..*)$/;
const BEACON = '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token": "7dc07ff84016469dbc54803e78a263bb"}\'></script>';

function copyDir(src, dst, skip, base) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    const rel = path.relative(base, s);
    if (skip && skip.test(rel)) continue;
    if (e.isDirectory()) copyDir(s, d, skip, base);
    else fs.copyFileSync(s, d);
  }
}

function pruneStale(dst, src) {
  if (!fs.existsSync(dst)) return;
  for (const e of fs.readdirSync(dst, { withFileTypes: true })) {
    const d = path.join(dst, e.name);
    const s = path.join(src, e.name);
    if (!fs.existsSync(s)) { fs.rmSync(d, { recursive: true, force: true }); continue; }
    if (e.isDirectory()) pruneStale(d, s);
  }
}

const game = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const landing = fs.readFileSync(path.join(ROOT, 'landing.html'), 'utf8');

for (const target of ['public', 'www']) {
  const out = path.join(ROOT, target);
  const skip = target === 'www' ? WWW_SKIP : null;
  for (const d of DIRS) {
    copyDir(path.join(ROOT, d), path.join(out, d), skip, ROOT);
    // remove files deleted from the source (e.g. old PNGs after WebP conversion)
    pruneStale(path.join(out, d), path.join(ROOT, d));
  }
}

fs.writeFileSync(path.join(ROOT, 'www', 'index.html'), game);
fs.writeFileSync(path.join(ROOT, 'public', 'index.html'), landing);
fs.writeFileSync(path.join(ROOT, 'public', 'play.html'), game.includes('cloudflareinsights') ? game : game.replace('</body>', `  ${BEACON}\n</body>`));

console.log('Synced root -> public/ and www/');

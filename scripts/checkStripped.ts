/**
 * Proves the dev-only "Force verdict" code is not in a preview or production
 * build (runbook S24 item 2, D-59). Run it before every EAS preview build.
 *
 * Usage: npm run check:stripped
 *
 * Exports the Android bundle twice: once as a dev bundle (the markers must be
 * there, which proves the search works) and once as a release bundle, which
 * is what preview and production builds use (the markers must be absent).
 * Hermes bytecode keeps its strings, so a plain byte search is enough.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
// S33 (D-71): atlas-dev-recheck-due is the dev "Make re-check due now" call.
// S38: atlas-dev-data-meter is the data and speed meter. S39: atlas-dev-queue-view, the offline queue view.
const MARKERS = ['atlas-dev-force-panel', 'atlas-dev-force-check', 'atlas-dev-keyboard-line', 'atlas-dev-recheck-due', 'atlas-dev-data-meter', 'atlas-dev-queue-view'];
// S41 (D-79): words seen only on dev screens (the gallery, the data meter, the dev sign-out),
// so the dev screens themselves are proven gone from preview and production builds, not only their markers.
const DEV_SCREEN_TEXT = ['Reduced motion is', 'Board video test', 'Make re-check due now', 'Reset the counters', 'Sign out (dev only)', 'Component gallery'];
// S34 (D-72): the web dashboard. It must be in neither Android bundle, dev or release.
const WEB_ONLY = ['atlas-admin-shell'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

function exportBundle(dev: boolean, platform: 'android' | 'web' = 'android'): string {
  const out = mkdtempSync(join(tmpdir(), dev ? 'atlas-dev-bundle-' : `atlas-release-${platform}-bundle-`));
  const args = ['expo', 'export', '--platform', platform, '--output-dir', out, ...(dev ? ['--dev'] : [])];
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', args, { cwd: root, stdio: 'ignore', shell: process.platform === 'win32' });
  return out;
}

function found(dir: string): Record<string, boolean> {
  const bundles = files(dir).filter((f) => /\.(hbc|js)$/.test(f));
  const text = bundles.map((f) => readFileSync(f).toString('latin1')).join('\n');
  return Object.fromEntries([...MARKERS, ...DEV_SCREEN_TEXT, ...WEB_ONLY].map((m) => [m, text.includes(m)]));
}

let failures = 0;
function check(name: string, ok: boolean, detail: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`);
}

const devDir = exportBundle(true);
const releaseDir = exportBundle(false);
const webDir = exportBundle(false, 'web');
try {
  const dev = found(devDir);
  const release = found(releaseDir);
  const web = found(webDir);
  check('The web export has the dashboard (the search for it works)', WEB_ONLY.every((m) => web[m]), JSON.stringify(web));
  check('The dev bundle has the force panel, keyboard line, re-check trigger, data meter and queue view (the search works)', MARKERS.every((m) => dev[m]), JSON.stringify(dev));
  check('The release bundle (preview, production) has no force panel, force code, keyboard line, re-check trigger, data meter or queue view', MARKERS.every((m) => !release[m]), JSON.stringify(release));
  check('The dev bundle has the dev screens (the search for them works)', DEV_SCREEN_TEXT.every((m) => dev[m]), JSON.stringify(dev));
  check('The release bundle has none of the dev screens (gallery, data meter, queue view, dev sign-out)', DEV_SCREEN_TEXT.every((m) => !release[m]), JSON.stringify(release));
  check('Neither Android bundle has the web dashboard (/admin is not in the app)', WEB_ONLY.every((m) => !dev[m] && !release[m]), JSON.stringify({ dev, release }));
} finally {
  rmSync(devDir, { recursive: true, force: true });
  rmSync(releaseDir, { recursive: true, force: true });
  rmSync(webDir, { recursive: true, force: true });
}
console.log(failures === 0 ? '\nAll PASS' : `\n${failures} FAIL`);
process.exit(failures === 0 ? 0 : 1);

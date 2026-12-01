/**
 * Runbook S41 item 3 (D-79): every check question the quality gate marked
 * tap-only has tapOnly true in content/materials.json, and no other does.
 *
 * Usage: npm run check:taponly
 *        npm run check:taponly -- --list <path>
 *
 * The list is content-work/pilot/tap-only.txt by default: one question per
 * line as <part>-<try> (for example 1B-2), written by the content reviewer
 * from the 7 Dec gate results; # starts a comment. Reads files only: no
 * network, no database. Exit 0 when they match.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { compareTapOnly, parseTapOnlyList } from './lib/tapOnly.ts';

const root = join(import.meta.dirname, '..');
const at = process.argv.indexOf('--list');
const listPath = at >= 0 && process.argv[at + 1] ? process.argv[at + 1]! : join(root, 'content-work', 'pilot', 'tap-only.txt');

if (!existsSync(listPath)) {
  console.error(`No tap-only list at ${listPath}. After the quality gate, write one question per line (for example 1B-2), or an empty file if none.`);
  process.exit(1);
}
const { keys, bad } = parseTapOnlyList(readFileSync(listPath, 'utf8'));
const content = JSON.parse(readFileSync(join(root, 'content', 'materials.json'), 'utf8')) as Parameters<typeof compareTapOnly>[0];
const r = compareTapOnly(content, keys);

console.log(`Tap-only list: ${keys.length} question(s) (${listPath})`);
for (const b of bad) console.log(`FAIL  Cannot read the line "${b}" (write it as 1B-2)`);
for (const k of r.unknown) console.log(`FAIL  ${k} is not a check question in content/materials.json`);
for (const k of r.notMarked) console.log(`FAIL  ${k} is on the gate list but has no "tapOnly": true in content/materials.json`);
for (const k of r.notInList) console.log(`FAIL  ${k} has "tapOnly": true but is not on the gate list`);
const ok = r.ok && bad.length === 0;
console.log(ok ? 'PASS  The content matches the gate list.' : '\nNot matching: fix the content (content reviewer, then content:import) or the list.');
process.exit(ok ? 0 : 1);

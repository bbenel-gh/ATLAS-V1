/**
 * Makes the exam's stop-work sound (runbook S29 item 7; D-67):
 * assets/sounds/stop-work.wav, two soft bell-like tones, 1.4 seconds.
 * Made from plain sine waves by this script, so it is the ATLAS team's own
 * sound with no licence to track (docs/sounds.md). Usage: npm run sound:stop
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 22_050;
const SECONDS = 1.4;
const n = Math.round(RATE * SECONDS);
const samples = new Int16Array(n);
// Two tones (E5 then A5), each with a quick rise and a long soft fall, like a small bell.
const tones = [
  { hz: 659.25, start: 0, length: 0.8 },
  { hz: 880, start: 0.45, length: 0.95 },
];
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  let v = 0;
  for (const tone of tones) {
    const local = t - tone.start;
    if (local < 0 || local > tone.length) continue;
    const rise = Math.min(1, local / 0.01);
    const fall = Math.exp(-local * 4.5);
    v += Math.sin(2 * Math.PI * tone.hz * local) * rise * fall * 0.35;
    v += Math.sin(2 * Math.PI * tone.hz * 2 * local) * rise * fall * 0.06;
  }
  samples[i] = Math.max(-1, Math.min(1, v)) * 32_767;
}

const data = Buffer.from(samples.buffer);
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(data.length, 40);

const dir = join(import.meta.dirname, '..', 'assets', 'sounds');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'stop-work.wav'), Buffer.concat([header, data]));
console.log(`Wrote assets/sounds/stop-work.wav (${SECONDS} s, ${Math.round((44 + data.length) / 1024)} KB)`);

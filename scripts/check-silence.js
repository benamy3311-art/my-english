#!/usr/bin/env node
'use strict';
/* Detecta clips mudos o casi mudos (el tamaño del mp3 no lo delata).
   Usa afconvert (macOS) para decodificar. node scripts/check-silence.js [--quiet-below 6000]
   Sale con error si encuentra alguno. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {collect, ROOT} = require('./lib/content');

const args = process.argv.slice(2);
const i = args.indexOf('--quiet-below');
const QUIET = i >= 0 ? Number(args[i + 1]) : 7000;
const OUT = process.env.AUDIO_OUT_DIR || path.join(ROOT, 'audio', 'en');
const manifest = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'me-sil-'));
let bad = 0;
for(const c of collect().clips){
  const f = manifest[c.key];
  if(!f) continue;
  const wav = path.join(tmp, 'x.wav');
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', '-c', '1', path.join(OUT, f), wav]);
  const b = fs.readFileSync(wav);
  let peak = 0, voiced = 0;
  const d = b.indexOf('data') + 8; // afconvert mete chunks extra: no hay cabecera fija
  for(let o = d; o + 1 < b.length; o += 2){ const v = Math.abs(b.readInt16LE(o)); if(v > peak) peak = v; if(v > 1500) voiced++; }
  const secs = voiced / 22050;
  if(peak < QUIET || secs < 0.03){ console.log('MUDO/BAJO', JSON.stringify(c.key), 'pico', peak, 'voz', secs.toFixed(2) + 's'); bad++; }
}
fs.rmSync(tmp, {recursive: true, force: true});
console.log(bad ? bad + ' clips mudos o muy bajos.' : 'Ningún clip mudo.');
process.exit(bad ? 1 : 0);

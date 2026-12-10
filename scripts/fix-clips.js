#!/usr/bin/env node
'use strict';
/* Rehace clips que la transcripción marcó como dudosos.
     node scripts/fix-clips.js --min 0.8 --skip "clave1,clave2"
   Toma de scripts/out/stt.json los clips con parecido < --min (menos los de
   --skip, p. ej. homófonos que la transcripción no puede distinguir), genera
   hasta 5 tomas nuevas con contexto inglés y se queda con la primera que la
   transcripción confirma; si ninguna llega al umbral, con la de mayor parecido
   (y solo si mejora la actual). Gasta créditos: pide --yes para generar. */
const fs = require('fs');
const path = require('path');
const {collect, ROOT} = require('./lib/content');
const eleven = require('./lib/eleven');
const {norm, similarity, transcribe, CACHE} = require('./check-stt');

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const MIN = Number(opt('min') || 0.8);
const SKIP = new Set((opt('skip') || '').split(',').map(s => s.trim()).filter(Boolean));
const TAKES = Number(opt('takes') || 5);
const ONLY = opt('only') ? new Set(opt('only').split('|').map(s => s.trim())) : null; // claves separadas por "|"
const OUT = process.env.AUDIO_OUT_DIR || path.join(ROOT, 'audio', 'en');
const voice = process.env.ELEVENLABS_VOICE_ID;

(async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'));
  const cache = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
  const score = (c, t) => similarity(norm(c.tts), norm(t));
  const todo = collect().clips.filter(c => cache[c.key] && !SKIP.has(c.key) && (!ONLY || ONLY.has(c.key)) && score(c, cache[c.key].text) < MIN);
  console.log(todo.length + ' clips por rehacer (hasta ' + TAKES + ' tomas cada uno).');
  if(!args.includes('--yes')){ todo.forEach(c => console.log('  ' + c.key)); console.log('Simulación. Agrega --yes.'); return; }

  let fixed = 0;
  for(const c of todo){
    const file = path.join(OUT, manifest[c.key]);
    let best = {sim: score(c, cache[c.key].text), text: cache[c.key].text, buf: null};
    const tried = [];
    for(let i = 0; i < TAKES && best.sim < MIN; i++){
      const buf = await eleven.tts(voice, c.tts, c.context);
      const text = await transcribe(writeTmp(buf));
      const sim = score(c, text);
      tried.push(JSON.stringify(text));
      if(sim > best.sim) best = {sim, text, buf};
    }
    if(best.buf){ fs.writeFileSync(file, best.buf); cache[c.key] = {file: manifest[c.key], text: best.text}; }
    if(best.sim >= MIN) fixed++;
    console.log((best.sim >= MIN ? 'OK  ' : 'MAL ') + best.sim.toFixed(2) + '  ' + JSON.stringify(c.key) + '  ' + tried.join(' '));
    fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1));
  }
  console.log('Confirmados: ' + fixed + ' de ' + todo.length + '.');
})().catch(e => { console.error(e.message); process.exit(1); });

function writeTmp(buf){
  const p = path.join(ROOT, 'scripts', 'out', 'tmp-take.mp3');
  fs.writeFileSync(p, buf);
  return p;
}

#!/usr/bin/env node
'use strict';
/* Verifica los clips con transcripción (ElevenLabs Scribe, inglés forzado):
   cada mp3 se transcribe y se compara con el texto que debía decir.
     node scripts/check-stt.js              → transcribe lo que falta y muestra los dudosos
     node scripts/check-stt.js --only "a|b" → solo esas claves (vuelve a transcribirlas)
     node scripts/check-stt.js --min 0.8    → umbral de parecido (0 a 1)
   Guarda las transcripciones en scripts/out/stt.json (se reanuda sin repetir).
   Necesita el permiso speech_to_text en la clave. */
const fs = require('fs');
const path = require('path');
const {collect, ROOT} = require('./lib/content');
require('./lib/eleven'); // carga .env.local

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const MIN = Number(opt('min') || 0.8);
// Claves separadas por "|" (muchas claves llevan comas).
const ONLY = opt('only') ? new Set(opt('only').split('|').map(s => s.trim())) : null;
const OUT = process.env.AUDIO_OUT_DIR || path.join(ROOT, 'audio', 'en');
const CACHE = path.join(ROOT, 'scripts', 'out', 'stt.json');
const BASE = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen',
  'fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const num = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ONES[n % 10] : '');
// Las contracciones se pasan a su forma larga (la voz dice "I'm", Scribe puede escribir "I am").
function norm(t){
  return t.toLowerCase().replace(/[’‘`´]/g, "'")
    .replace(/\bcan't\b/g, 'cannot').replace(/\bwon't\b/g, 'will not').replace(/\blet's\b/g, 'let us')
    .replace(/n't\b/g, ' not').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would').replace(/'s\b/g, ' is')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(\d{1,2})\b/g, (m, n) => num(Number(n)))
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, '');
}
function similarity(a, b){
  if(a === b) return 1;
  const m = a.length, n = b.length;
  if(!m || !n) return 0;
  let prev = Array.from({length: n + 1}, (_, j) => j);
  for(let i = 1; i <= m; i++){
    const cur = [i];
    for(let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

async function transcribe(file){
  const fd = new FormData();
  fd.append('model_id', 'scribe_v1');
  fd.append('language_code', 'eng');
  fd.append('tag_audio_events', 'false');
  fd.append('file', new Blob([fs.readFileSync(file)], {type: 'audio/mpeg'}), 'clip.mp3');
  for(let attempt = 1; ; attempt++){
    const r = await fetch(BASE + '/v1/speech-to-text', {method: 'POST', headers: {'xi-api-key': process.env.ELEVENLABS_API_KEY}, body: fd});
    if(r.ok) return (await r.json()).text || '';
    const body = (await r.text()).slice(0, 200);
    if(r.status === 401 || r.status === 402 || attempt >= 4) throw Object.assign(new Error(r.status + ' ' + body), {status: r.status});
    await new Promise(res => setTimeout(res, 1500 * attempt));
  }
}

if(require.main !== module){ module.exports = {norm, similarity, transcribe, CACHE}; return; }

(async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'));
  const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  // El abecedario ya se verificó letra por letra al generarlo (ver content.js).
  const clips = collect().clips.filter(c => manifest[c.key] && !c.sources.has('ALPHABET') && (!ONLY || ONLY.has(c.key)));
  const save = () => { fs.mkdirSync(path.dirname(CACHE), {recursive: true}); fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1)); };

  const queue = clips.filter(c => ONLY || !cache[c.key] || cache[c.key].file !== manifest[c.key]);
  console.log(clips.length + ' clips; por transcribir: ' + queue.length);
  let n = 0, stop = false;
  const worker = async () => {
    while(queue.length && !stop){
      const c = queue.shift();
      try{
        cache[c.key] = {file: manifest[c.key], text: await transcribe(path.join(OUT, manifest[c.key]))};
        if(++n % 50 === 0){ save(); console.log('  ' + n); }
      }catch(e){
        console.error('ERROR ' + c.key + ': ' + e.message);
        if(e.status === 401 || e.status === 402) stop = true;
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  save();

  const bad = clips.map(c => ({c, t: (cache[c.key] || {}).text}))
    .filter(x => x.t !== undefined)
    .map(x => ({...x, sim: similarity(norm(x.c.tts), norm(x.t))}))
    .filter(x => x.sim < MIN)
    .sort((a, b) => a.sim - b.sim);
  bad.forEach(x => console.log(x.sim.toFixed(2) + '  ' + JSON.stringify(x.c.key) + '  →  ' + JSON.stringify(x.t)));
  console.log(bad.length ? bad.length + ' clips por debajo de ' + MIN + '.' : 'Todos los clips coinciden.');
  process.exit(stop ? 1 : 0);
})();

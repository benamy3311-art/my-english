#!/usr/bin/env node
'use strict';
/* Genera los mp3 en inglés (en-US) con ElevenLabs. Gasta créditos: sin --yes solo cuenta.
     node scripts/generate-audio.js                → solo cuenta (no gasta nada)
     node scripts/generate-audio.js --yes          → genera lo que falta
     node scripts/generate-audio.js --verify       → revisa los mp3 existentes
     node scripts/generate-audio.js --yes --limit 20   → prueba con 20 clips
   Reanudable: un clip ya generado y válido nunca se vuelve a pedir.
   Voz: ELEVENLABS_VOICE_ID en .env.local o --voice <id>. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {collect, ROOT} = require('./lib/content');
const eleven = require('./lib/eleven');
const mp3 = require('./lib/mp3');

const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };

const OUT = process.env.AUDIO_OUT_DIR || path.join(ROOT, 'audio', 'en');
const MANIFEST = path.join(OUT, 'manifest.json');
const voice = opt('voice') || process.env.ELEVENLABS_VOICE_ID;
const fileFor = (key, voiceId) => crypto.createHash('sha1').update(voiceId + '\0' + key).digest('hex').slice(0, 16) + '.mp3';

function readManifest(){ try{ return JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); }catch(e){ return {}; } }
function writeManifest(m){
  const sorted = Object.fromEntries(Object.keys(m).sort().map(k => [k, m[k]]));
  fs.writeFileSync(MANIFEST + '.tmp', JSON.stringify(sorted, null, 1) + '\n');
  fs.renameSync(MANIFEST + '.tmp', MANIFEST);
}

async function main(){
  fs.mkdirSync(OUT, {recursive: true});
  const {clips} = collect();
  const manifest = readManifest();

  if(flag('verify')){
    let bad = 0;
    for(const c of clips){
      const f = manifest[c.key];
      if(!f){ console.log('FALTA   ', c.key); bad++; continue; }
      const p = path.join(OUT, f);
      if(!fs.existsSync(p)){ console.log('SIN ARCHIVO', c.key); bad++; continue; }
      const why = mp3.check(fs.readFileSync(p), c.tts);
      if(why){ console.log('MAL     ', c.key, '→', why); bad++; }
    }
    console.log(bad ? bad + ' clips con problemas (de ' + clips.length + ').' : 'Los ' + clips.length + ' clips están bien.');
    process.exit(bad ? 1 : 0);
  }

  if(!voice){ console.error('Falta la voz: ELEVENLABS_VOICE_ID en .env.local o --voice <id>.'); process.exit(1); }

  const todo = clips.filter(c => {
    const f = fileFor(c.key, voice), p = path.join(OUT, f);
    if(manifest[c.key] === f && fs.existsSync(p) && !mp3.check(fs.readFileSync(p), c.tts)) return false;
    return true;
  });
  const chars = todo.reduce((n, c) => n + c.tts.length, 0);
  console.log(clips.length + ' clips en total; faltan ' + todo.length + ' (' + chars + ' caracteres = créditos).');
  if(!flag('yes')){ console.log('Modo simulación. Agrega --yes para generar.'); return; }

  // Aviso de créditos (necesita permiso user_read; si no lo hay, se sigue).
  try{
    const s = await (await eleven.api('/v1/user/subscription')).json();
    const left = s.character_limit - s.character_count;
    console.log('Créditos restantes: ' + left);
    const need = todo.slice(0, Number(opt('limit')) || Infinity).reduce((n, c) => n + c.tts.length, 0);
    if(left < need){ console.error('No alcanzan los créditos. Usa --limit o espera al próximo ciclo.'); process.exit(1); }
  }catch(e){ console.log('(No pude leer los créditos: ' + e.message.slice(0, 60) + ')'); }

  const queue = todo.slice(0, Number(opt('limit')) || Infinity);
  let done = 0, failed = 0, stop = false;
  const worker = async () => {
    while(queue.length && !stop){
      const c = queue.shift();
      for(let attempt = 1; attempt <= 4; attempt++){
        try{
          const buf = await eleven.tts(voice, c.tts, c.context);
          const why = mp3.check(buf, c.tts);
          if(why) throw new Error(why);
          const f = fileFor(c.key, voice);
          fs.writeFileSync(path.join(OUT, f), buf);
          manifest[c.key] = f;
          writeManifest(manifest); // guarda tras cada clip: si se corta, se reanuda
          done++;
          if(done % 25 === 0) console.log('  ' + done + ' / ' + (done + queue.length + failed));
          break;
        }catch(e){
          if(e.status === 401 || e.status === 402 || (e.status === 403)){
            console.error('\n' + e.message + '\nRevisa permisos de la clave (text_to_speech) o los créditos. Detenido.');
            stop = true; break;
          }
          if(attempt === 4){ console.error('FALLÓ "' + c.key + '": ' + e.message); failed++; }
          else await new Promise(r => setTimeout(r, e.status === 429 ? 3000 * attempt : 1000 * attempt));
        }
      }
    }
  };
  await Promise.all([worker(), worker()]); // el plan Starter admite 3 peticiones a la vez

  console.log('Generados: ' + done + '. Fallidos: ' + failed + '. Pendientes: ' + (todo.length - done - failed));
  if(flag('prune')){
    const used = new Set(Object.values(manifest));
    fs.readdirSync(OUT).filter(f => f.endsWith('.mp3') && !used.has(f)).forEach(f => fs.unlinkSync(path.join(OUT, f)));
  }
  process.exit(stop || failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });

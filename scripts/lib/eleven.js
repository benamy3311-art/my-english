'use strict';
/* Cliente mínimo de ElevenLabs (sin dependencias). La clave se lee de
   .env.local (ELEVENLABS_API_KEY) o del entorno; nunca va en el repo. */
const fs = require('fs');
const path = require('path');
const {ROOT} = require('./content');

function loadEnv(){
  const f = path.join(ROOT, '.env.local');
  if(!fs.existsSync(f)) return;
  fs.readFileSync(f, 'utf8').split('\n').forEach(line => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if(m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  });
}
loadEnv();

const BASE = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';
// Modelo multilingüe (el más natural en inglés). El idioma lo fija el texto y el
// contexto inglés (previous_text) que añade lib/content.js. Se puede cambiar con ELEVENLABS_MODEL.
const MODEL = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const FORMAT = process.env.ELEVENLABS_FORMAT || 'mp3_44100_128'; // 128 kbps ≈ 16 KB/s (~22 MB cada 1.300 clips)

class ApiError extends Error {
  constructor(status, body){ super('ElevenLabs ' + status + ': ' + body); this.status = status; this.body = body; }
}

function key(){
  const k = process.env.ELEVENLABS_API_KEY;
  if(!k){ console.error('Falta ELEVENLABS_API_KEY (ponla en .env.local).'); process.exit(1); }
  return k;
}

async function api(pathname, opts = {}){
  const res = await fetch(BASE + pathname, {...opts, headers: {'xi-api-key': key(), ...(opts.headers || {})}});
  if(!res.ok) throw new ApiError(res.status, (await res.text()).slice(0, 300));
  return res;
}

async function tts(voiceId, text, context){
  const res = await api('/v1/text-to-speech/' + encodeURIComponent(voiceId) + '?output_format=' + FORMAT, {
    method: 'POST',
    headers: {'content-type': 'application/json', accept: 'audio/mpeg'},
    body: JSON.stringify({text, ...(context || {}), model_id: MODEL, voice_settings: {stability: 0.55, similarity_boost: 0.75, style: 0, use_speaker_boost: true}})
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const expected = Number(res.headers.get('content-length'));
  if(expected && expected !== buf.length) throw new Error('Descarga cortada (' + buf.length + '/' + expected + ' bytes)');
  return buf;
}

module.exports = {api, tts, ApiError, MODEL, FORMAT, BYTES_PER_SEC: Number(FORMAT.split('_')[2]) * 125};

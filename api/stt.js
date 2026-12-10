'use strict';
/* Función de Vercel: transcribe una grabación corta en inglés con ElevenLabs
   Scribe. Existe para que la clave no viaje al navegador: se lee de la
   variable de entorno ELEVENLABS_API_KEY del proyecto en Vercel.
   La usa el botón "Dilo tú" de Shadowing (ver recordShadow en js/app.js).

   Solo la usan las cuentas autorizadas: el navegador manda el token de sesión
   de Firebase (Authorization: Bearer …), aquí se valida contra Google y se
   comprueba que el correo esté en la variable STT_ALLOWED_EMAILS (correos
   separados por comas, en Vercel; sin ella no se autoriza a nadie).
   GET responde {allowed} para que la app sepa si mostrar el botón.

   Protecciones (el endpoint es público y gasta créditos):
   - cuenta autorizada y, además, solo desde la propia web (Origin = este dominio);
   - grabaciones de hasta ~600 KB (unos 15 s);
   - tope de peticiones por IP y por instancia (freno básico, no un muro).
   Lo más seguro es usar aquí una clave aparte con permiso solo de
   speech_to_text y con límite de créditos puesto en ElevenLabs. */
const MAX_BYTES = 600 * 1024;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 40;
const hits = new Map();   // ip → [timestamps]

function limited(ip){
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if(hits.size > 5000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

/* Valida el token de Firebase preguntando a Google de quién es y devuelve el
   correo (verificado) o null. La clave web de Firebase es pública: es la misma
   que lleva js/app.js. */
const FIREBASE_WEB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyDSp-qZJ1cVfSYOhM6zz5RvWwGinJO-c1c';
const tokenCache = new Map();   // token → {email, until}
async function emailFromToken(req){
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  if(!m) return null;
  const token = m[1].trim();
  const hit = tokenCache.get(token);
  if(hit && hit.until > Date.now()) return hit.email;
  try{
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_WEB_KEY, {
      method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({idToken: token})});
    if(!r.ok) return null;
    const u = ((await r.json()).users || [])[0];
    const email = u && u.emailVerified && u.email ? String(u.email).toLowerCase() : null;
    if(tokenCache.size > 500) tokenCache.clear();
    tokenCache.set(token, {email, until: Date.now() + 5 * 60 * 1000});
    return email;
  }catch(e){ return null; }
}
async function isAllowed(req){
  const allowed = String(process.env.STT_ALLOWED_EMAILS || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
  if(!allowed.length) return false;
  const email = await emailFromToken(req);
  return !!email && allowed.includes(email);
}

function readBody(req){
  if(Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if(size > MAX_BYTES){ reject(Object.assign(new Error('too large'), {status: 413})); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, obj){
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
  const key = process.env.ELEVENLABS_API_KEY;
  if(req.method === 'GET') return send(res, 200, {allowed: !!key && await isAllowed(req)});
  if(req.method !== 'POST') return send(res, 405, {error: 'method'});
  if(!key) return send(res, 501, {error: 'no-key'});

  const origin = req.headers.origin;
  if(origin){
    let ok = false;
    try{ ok = new URL(origin).host === req.headers.host; }catch(e){}
    if(!ok) return send(res, 403, {error: 'origin'});
  }
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  if(limited(ip)) return send(res, 429, {error: 'rate'});
  if(!await isAllowed(req)) return send(res, 403, {error: 'forbidden'});

  let audio;
  try{ audio = await readBody(req); }
  catch(e){ return send(res, e.status || 400, {error: 'body'}); }
  if(!audio.length || audio.length > MAX_BYTES) return send(res, audio.length ? 413 : 400, {error: 'size'});

  // El navegador manda el tipo real aparte (el cuerpo va como octet-stream).
  const type = /^audio\/[a-z0-9.+-]+/i.test(req.headers['x-audio-type'] || '') ? req.headers['x-audio-type'].split(';')[0] : 'audio/webm';
  const ext = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : type.includes('mpeg') ? 'mp3' : type.includes('wav') ? 'wav' : 'webm';
  const fd = new FormData();
  fd.append('model_id', 'scribe_v1');
  fd.append('language_code', 'eng');
  fd.append('tag_audio_events', 'false');
  fd.append('file', new Blob([audio], {type}), 'voice.' + ext);
  try{
    const base = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';
    const r = await fetch(base + '/v1/speech-to-text', {method: 'POST', headers: {'xi-api-key': key}, body: fd});
    if(!r.ok) return send(res, r.status === 401 || r.status === 402 ? 503 : 502, {error: 'upstream', status: r.status});
    const j = await r.json();
    return send(res, 200, {text: j.text || ''});
  }catch(e){
    return send(res, 502, {error: 'network'});
  }
};

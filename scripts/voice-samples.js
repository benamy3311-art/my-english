#!/usr/bin/env node
'use strict';
/* Elegir la voz.
     node scripts/voice-samples.js --list              → candidatas inglesas en-US (tu cuenta + biblioteca)
     node scripts/voice-samples.js --add <id> ...      → agrega voces de la biblioteca a tu cuenta
     node scripts/voice-samples.js --ids <id,id,...>   → genera la misma frase con cada una
   Las muestras quedan en scripts/out/samples/ con un index.html para escucharlas.
   Cada muestra cuesta ~100 créditos. */
const fs = require('fs');
const path = require('path');
const {ROOT} = require('./lib/content');
const eleven = require('./lib/eleven');

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const PHRASE = opt('text') || "Hi, my name is Emma. I live in Denver and I've been learning English for two months. Could you tell me where the subway station is, please?";
const OUT = path.join(ROOT, 'scripts', 'out', 'samples');

async function list(){
  const seen = new Set();
  const show = v => {
    if(seen.has(v.voice_id)) return; seen.add(v.voice_id);
    const l = v.labels || {};
    console.log([v.voice_id, v.name, l.gender || v.gender, l.accent || v.accent, l.descriptive || v.descriptive,
      l.use_case || v.use_case, v.public_owner_id ? 'biblioteca owner=' + v.public_owner_id : 'tuya'].filter(Boolean).join(' | '));
  };
  try{
    const mine = await (await eleven.api('/v2/voices?page_size=100')).json();
    (mine.voices || []).filter(v => /\ben\b|english|american/i.test(JSON.stringify(v.verified_languages || v.labels || ''))).forEach(show);
  }catch(e){ console.error('Tus voces:', e.message); }
  try{
    const lib = await (await eleven.api('/v1/shared-voices?language=en&accent=american&page_size=40')).json();
    (lib.voices || []).forEach(show);
  }catch(e){ console.error('Biblioteca:', e.message); }
}

async function addVoices(ids){
  const lib = await (await eleven.api('/v1/shared-voices?language=en&accent=american&page_size=100')).json();
  for(const id of ids){
    const v = (lib.voices || []).find(x => x.voice_id === id);
    if(!v){ console.error(id + ': no está entre las voces inglesas (en-US) de la biblioteca'); continue; }
    await eleven.api('/v1/voices/add/' + v.public_owner_id + '/' + id, {
      method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({new_name: v.name})
    });
    console.log('Agregada: ' + v.name);
  }
}

async function samples(ids){
  fs.mkdirSync(OUT, {recursive: true});
  const rows = [];
  for(const id of ids){
    try{
      const buf = await eleven.tts(id, PHRASE);
      fs.writeFileSync(path.join(OUT, id + '.mp3'), buf);
      rows.push(id);
      console.log('OK  ' + id);
    }catch(e){ console.error('ERR ' + id + ': ' + e.message); }
  }
  fs.writeFileSync(path.join(OUT, 'index.html'),
    '<!doctype html><meta charset="utf-8"><title>Muestras</title><body style="font:16px system-ui;max-width:640px;margin:2rem auto"><p>' + PHRASE + '</p>' +
    rows.map(id => '<p><code>' + id + '</code><br><audio controls src="' + id + '.mp3"></audio></p>').join(''));
  console.log('Abre ' + path.join(OUT, 'index.html'));
}

(async () => {
  if(args.includes('--list')) return list();
  if(args.includes('--add')) return addVoices(args.slice(args.indexOf('--add') + 1).filter(a => !a.startsWith('--')));
  if(opt('ids')) return samples(opt('ids').split(',').map(s => s.trim()).filter(Boolean));
  console.log('Usa --list, --add <id> o --ids <id,id,...>');
})().catch(e => { console.error(e.message); process.exit(1); });

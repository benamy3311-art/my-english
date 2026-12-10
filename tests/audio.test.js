'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawn} = require('child_process');
const {collect, load, ROOT} = require('../scripts/lib/content');

test('recolecta el contenido, sin duplicados y con claves normalizadas', () => {
  const {clips, audioKey} = collect();
  assert.ok(clips.length > 300, 'clips: ' + clips.length);
  assert.strictEqual(new Set(clips.map(c => c.key)).size, clips.length);
  clips.forEach(c => assert.strictEqual(audioKey(c.key), c.key));
  const keys = new Set(clips.map(c => c.key));
  // Las cinco personas de be, las letras por su nombre y las contracciones de Básicos.
  for(const k of ['i am', 'she is', 'they are', 'ay', 'jee', 'double you', "don't", "it's"])
    assert.ok(keys.has(k), 'falta ' + k);
  assert.strictEqual(audioKey('  It’s  Here '), "it's here");
});

test('conjDisplay y conjSay: sin elisión y sin barras en lo que se oye', () => {
  const D = load();
  assert.deepStrictEqual(Array.from(D.CONJ_PRONOUNS), ['I', 'you', 'he/she', 'we', 'they']);
  assert.strictEqual(D.conjDisplay(0, 'am'), 'I am');
  assert.strictEqual(D.conjDisplay(2, 'goes'), 'he/she goes');
  assert.strictEqual(D.conjSay(2, 'goes'), 'she goes');
  assert.strictEqual(D.letterSay('G'), 'jee');
});

test('todas las fr y exFr de SEED tienen clip', () => {
  const {clips} = collect();
  const D = load();
  const keys = new Set(clips.map(c => c.key));
  D.SEED.forEach(c => {
    assert.ok(keys.has(D.audioKey(c.fr)), c.fr);
    if(c.exFr && c.exFr !== '—') assert.ok(keys.has(D.audioKey(c.exFr)), c.exFr);
  });
});

function mockServer(){
  const log = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      if(req.headers['xi-api-key'] !== 'test-key'){ res.writeHead(401).end('no'); return; }
      if(req.url.startsWith('/v1/user/subscription')){ res.end(JSON.stringify({character_limit: 1000000, character_count: 0})); return; }
      const {text} = JSON.parse(body);
      log.push(text);
      const buf = Buffer.alloc(Math.max(4000, Math.round(text.length * 0.07 * 16000)));
      buf[0] = 0xFF; buf[1] = 0xFB;
      res.writeHead(200, {'content-type': 'audio/mpeg', 'content-length': buf.length}).end(buf);
    });
  });
  return new Promise(r => server.listen(0, () => r({server, log, port: server.address().port})));
}

function run(args, env){
  return new Promise(resolve => {
    const p = spawn('node', [path.join(ROOT, 'scripts/generate-audio.js'), ...args], {env: {...process.env, ...env}});
    let out = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', code => resolve({code, out}));
  });
}

test('generación reanudable: no repite clips y rehace los dañados', async () => {
  const {server, log, port} = await mockServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'me-audio-'));
  const env = {AUDIO_OUT_DIR: dir, ELEVENLABS_BASE_URL: 'http://localhost:' + port, ELEVENLABS_API_KEY: 'test-key', ELEVENLABS_VOICE_ID: 'v1'};
  try{
    const r0 = await run([], env); assert.strictEqual(r0.code, 0, r0.out);
    assert.strictEqual(log.length, 0, 'sin --yes no gasta nada');

    const ry = await run(['--yes', '--limit', '5'], env); assert.strictEqual(ry.code, 0, ry.out);
    assert.strictEqual(log.length, 5);
    const ry2 = await run(['--yes', '--limit', '5'], env); assert.strictEqual(ry2.code, 0, ry2.out);
    assert.strictEqual(log.length, 10);
    assert.strictEqual(new Set(log).size, 10, 'ningún texto se pidió dos veces');

    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const firstFile = Object.values(manifest)[0];
    fs.writeFileSync(path.join(dir, firstFile), Buffer.alloc(100)); // archivo cortado
    assert.notStrictEqual((await run(['--verify'], env)).code, 0);

    const bad = await run(['--yes', '--limit', '1'], {...env, ELEVENLABS_API_KEY: 'otra'});
    assert.notStrictEqual(bad.code, 0);
    assert.match(bad.out, /permisos|401/);
  }finally{
    server.close(); fs.rmSync(dir, {recursive: true, force: true});
  }
});

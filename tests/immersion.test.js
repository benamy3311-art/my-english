'use strict';
/* Catálogo de inmersión (js/immersion.js, inglés): que los datos encajen entre
   sí, que existan los ids de ESPEC §4 (los citan los deberes de las clases) y
   que en cualquier nivel haya algo que proponer de cada tipo. */
const test = require('node:test');
const assert = require('node:assert');
const {RESOURCES, RES_TYPES, BLOCKS, BLOCK_KINDS, SUBS_TIP} = require('../js/immersion.js');

const fits = (x, lvl) => (x.from || 0) <= lvl && (x.to == null ? 9 : x.to) >= lvl;
const both = v => typeof v === 'string' || (v && typeof v.es === 'string' && typeof v.en === 'string');

test('ids únicos', () => {
  for(const list of [RESOURCES, BLOCKS]){
    const ids = list.map(x => x.id);
    assert.strictEqual(new Set(ids).size, ids.length);
  }
});

test('cada recurso tiene tipo conocido, nota en es y en, y enlace seguro si lo lleva', () => {
  const types = new Set(RES_TYPES.map(t => t.id));
  for(const r of RESOURCES){
    assert.ok(types.has(r.type), r.id + ': tipo');
    assert.ok(both(r.name), r.id + ': nombre');
    assert.ok(r.n && r.n.es && r.n.en, r.id + ': nota');
    if(r.url) assert.match(r.url, /^https:\/\//, r.id + ': url');
  }
});

test('cada bloque tiene tipo, minutos, textos en es y en, y recursos que existen', () => {
  const res = new Set(RESOURCES.map(r => r.id));
  for(const b of BLOCKS){
    assert.ok(BLOCK_KINDS[b.kind], b.id + ': tipo');
    assert.ok(b.mins > 0, b.id + ': minutos');
    assert.ok(both(b.t) && both(b.d), b.id + ': título y detalle');
    assert.ok(b.steps.length >= 2 && b.steps.every(s => s.es && s.en), b.id + ': pasos');
    for(const id of b.res) assert.ok(res.has(id), b.id + ': recurso ' + id);
  }
});

test('en cada nivel hay al menos dos bloques de cada tipo (para poder cambiar)', () => {
  for(let lvl = 0; lvl <= 2; lvl++){
    for(const kind of Object.keys(BLOCK_KINDS)){
      const n = BLOCKS.filter(b => b.kind === kind && fits(b, lvl)).length;
      assert.ok(n >= 2, 'nivel ' + lvl + ', ' + kind + ': ' + n);
    }
  }
});

test('los bloques con recursos tienen alguno de cada nivel', () => {
  const byId = Object.fromEntries(RESOURCES.map(r => [r.id, r]));
  for(const b of BLOCKS){
    if(!b.res.length) continue;
    for(let lvl = 0; lvl <= 2; lvl++){
      if(!fits(b, lvl)) continue;
      assert.ok(b.res.some(id => fits(byId[id], lvl)), b.id + ' sin recursos en el nivel ' + lvl);
    }
  }
});

test('hay consejo de subtítulos para los tres niveles', () => {
  assert.strictEqual(SUBS_TIP.length, 3);
});

test('existen los ids de recursos de ESPEC §4 y cada uno en su tipo', () => {
  const want = {
    pod:['bbc6','voa','allears','luke','bizpod','ted'],
    vid:['rachel','lucy','vanessa','bbcle','easyen','mmm'],
    mus:['lyr','s-imagine','s-letitbe','s-perfect','s-countonme','s-yellow','s-someone'],
    cine:['peppa','extr','friends','office','tedlasso','known'],
    libro:['bookworms','penguin','murphy','wonder'],
    web:['lebc','bne','bbcweb','exam'],
    tool:['cambridge','wr','youglish','lr','jw','forvo']
  };
  const byId = Object.fromEntries(RESOURCES.map(r => [r.id, r]));
  for(const [type, ids] of Object.entries(want)){
    for(const id of ids){
      assert.ok(byId[id], id + ': falta');
      assert.strictEqual(byId[id].type, type, id + ': tipo');
    }
  }
});

test('cada recurso se puede abrir: url https o búsqueda q, salvo libros y películas por nombre', () => {
  for(const r of RESOURCES){
    if(r.url || r.q) continue;
    assert.ok(r.type === 'libro' || r.type === 'cine', r.id + ': sin enlace ni búsqueda');
  }
  for(const r of RESOURCES.filter(r => r.type === 'mus' && r.id !== 'lyr')) assert.ok(r.url || r.q, r.id);
});

test('niveles bien puestos: from/to entre 0 y 2 y from <= to', () => {
  for(const x of [...RESOURCES, ...BLOCKS]){
    const f = x.from || 0, t = x.to == null ? 2 : x.to;
    assert.ok(f >= 0 && t <= 2 && f <= t, x.id);
  }
  for(let lvl = 0; lvl <= 2; lvl++){
    for(const ty of RES_TYPES) assert.ok(RESOURCES.some(r => r.type === ty.id && fits(r, lvl)), 'nivel ' + lvl + ', ' + ty.id);
  }
});

test('sin emojis ni palabras prohibidas (ESPEC §0)', () => {
  const all = JSON.stringify([RESOURCES, BLOCKS, SUBS_TIP]);
  const bad = /job interview|get a job|hiring|linkedin|currículum|reclutador|entrevista de trabajo|conseguir trabajo|encontrar empleo|\bCV\b/i;
  assert.ok(!bad.test(all));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all));
});

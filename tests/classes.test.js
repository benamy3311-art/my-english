'use strict';
/* Las clases del Camino (js/classes.js): una por cada paso de cada unidad,
   con título donde no hay lección, objetivo y deberes en es y en, y
   recursos que existen en el catálogo de inmersión. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const ctx = vm.createContext({});
['js/data.js', 'js/lessons.js', 'js/lessons2.js', 'js/immersion.js', 'js/classes.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, {filename: f}));
const {PHASES, LESSONS, RESOURCES, PATH_EXTRA, CLASSES} = vm.runInContext('({PHASES, LESSONS, RESOURCES, PATH_EXTRA, CLASSES})', ctx);

const SESSIONS_PER_WEEK = 5;
const units = [];
PHASES.forEach(ph => ph.weeks.forEach(w => { if(w.span) units.push({w, n: (w.span[1] - w.span[0] + 1) * SESSIONS_PER_WEEK}); }));
const pair = x => Array.isArray(x) && x.length === 2 && x.every(s => typeof s === 'string' && s.trim().length > 0);

test('cada unidad del Camino tiene una clase por paso (120 en total)', () => {
  let total = 0;
  units.forEach(u => {
    assert.ok(CLASSES[u.w.id], u.w.id + ': sin clases');
    assert.strictEqual(CLASSES[u.w.id].length, u.n, u.w.id + ': número de clases');
    total += u.n;
  });
  assert.strictEqual(total, 120);
  assert.deepStrictEqual(Object.keys(CLASSES).sort(), units.map(u => u.w.id).sort());
});

test('las lecciones de cada unidad existen y no caen en el control', () => {
  units.forEach(u => {
    const ls = (PATH_EXTRA[u.w.id] || {}).lessons || [];
    assert.ok(ls.length < u.n, u.w.id + ': la última clase es el control');
    ls.forEach(k => { if(k) assert.ok(LESSONS[k], u.w.id + ': lección ' + k); });
  });
});

test('título donde no hay lección, objetivo y deberes en es y en', () => {
  const pillars = new Set(['CO', 'CE', 'PO', 'PE']);
  const res = new Set(RESOURCES.map(r => r.id));
  units.forEach(u => {
    const ls = (PATH_EXTRA[u.w.id] || {}).lessons || [];
    CLASSES[u.w.id].forEach((c, i) => {
      const id = u.w.id + '[' + i + ']';
      if(!ls[i]) assert.ok(pair(c.t), id + ': título');
      else assert.ok(c.t == null || pair(c.t), id + ': título');
      assert.ok(pair(c.g), id + ': objetivo');
      assert.ok(pair(c.hw), id + ': deberes');
      assert.ok(Number.isInteger(c.m) && c.m >= 5 && c.m <= 60, id + ': minutos');
      assert.ok(pillars.has(c.p), id + ': competencia');
      (c.r || []).forEach(r => assert.ok(res.has(r), id + ': recurso ' + r));
    });
  });
});

test('ningún texto lleva comillas rectas dobles ni emojis', () => {
  const emoji = /\p{Extended_Pictographic}/u;
  Object.values(CLASSES).flat().forEach(c => [c.t, c.g, c.hw].filter(Boolean).flat().forEach(s => {
    assert.ok(!s.includes('"'), s);
    assert.ok(!emoji.test(s), s);
  }));
});

test('ningún texto menciona la búsqueda de empleo (ESPEC §0)', () => {
  const banned = ['entrevista de trabajo', 'currículum', 'conseguir trabajo', 'job interview', 'get a job', 'linkedin', 'recruiter', 'reclutador'];
  Object.values(CLASSES).flat().forEach(c => [c.t, c.g, c.hw].filter(Boolean).flat().forEach(s => {
    const low = s.toLowerCase();
    banned.forEach(b => assert.ok(!low.includes(b), b + ' en: ' + s));
  }));
});

test('los deberes que citan «clase N» apuntan a una clase anterior', () => {
  const flat = Object.keys(CLASSES).flatMap(id => CLASSES[id].map((c, i) => ({id, i, c})));
  flat.forEach((x, pos) => x.c.hw.forEach(s => {
    for(const m of s.matchAll(/\b(?:clase|class) (\d+)\b/g)) assert.ok(+m[1] >= 1 && +m[1] <= pos, 'clase ' + (pos + 1) + ' cita la ' + m[1]);
  }));
});

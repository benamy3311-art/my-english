'use strict';
/* Frases en contexto (js/phrases.js, inglés): que cada frase se pueda jugar
   (verbo marcado, formas incorrectas de sobra, explicación en es y en), que
   haya repertorio en cada contexto y en cada tiempo, y que existan los diez
   tiempos de ESPEC §4 con su semana. */
const test = require('node:test');
const assert = require('node:assert');
const {PHRASES, PHRASE_CTX, PHRASE_TENSES} = require('../js/phrases.js');

test('cada frase tiene un solo verbo marcado y formas incorrectas distintas', () => {
  PHRASES.forEach((p, i) => {
    const marks = p.fr.match(/\*([^*]+)\*/g) || [];
    assert.strictEqual(marks.length, 1, i + ': ' + p.fr);
    const verb = marks[0].slice(1, -1);
    assert.ok(Array.isArray(p.x) && p.x.length >= 2, i + ': x');
    p.x.forEach(w => assert.notStrictEqual(w.trim(), verb, i + ': distractor igual al verbo'));
    assert.strictEqual(new Set(p.x).size, p.x.length, i + ': distractores repetidos');
  });
});

test('contexto y tiempo conocidos, textos en es y en', () => {
  const ctx = new Set(PHRASE_CTX.map(c => c.id));
  PHRASES.forEach((p, i) => {
    assert.ok(ctx.has(p.c), i + ': contexto');
    assert.ok(PHRASE_TENSES[p.t], i + ': tiempo');
    assert.ok(p.es && p.en, i + ': traducción');
    assert.ok(Array.isArray(p.e) && p.e[0] && p.e[1], i + ': explicación');
  });
  Object.values(PHRASE_TENSES).forEach(tn => assert.ok(tn.name.es && tn.name.en && tn.how.es && tn.how.en && tn.w));
});

test('repertorio: al menos 5 frases por contexto y 3 por tiempo, sin frases repetidas', () => {
  PHRASE_CTX.forEach(c => assert.ok(PHRASES.filter(p => p.c === c.id).length >= 5, c.id));
  Object.keys(PHRASE_TENSES).forEach(k => assert.ok(PHRASES.filter(p => p.t === k).length >= 3, k));
  const plain = PHRASES.map(p => p.fr.replace(/\*/g, ''));
  assert.strictEqual(new Set(plain).size, plain.length);
});

test('los diez tiempos de ESPEC con su semana', () => {
  const want = {ps:'w1', pc:'w4', past:'w5', going:'w6', will:'w6', pcont:'w7', pperf:'w7', if1:'w9', if2:'w9', pass:'w10'};
  assert.deepStrictEqual(Object.keys(PHRASE_TENSES).sort(), Object.keys(want).sort());
  Object.entries(want).forEach(([k, w]) => assert.strictEqual(PHRASE_TENSES[k].w, w, k));
});

test('el verbo marcado se puede jugar: pieza contigua y sin signos pegados', () => {
  PHRASES.forEach((p, i) => {
    assert.match(p.fr, /\*[^*\s][^*]*[^*\s]\*(?=\s|[.?!]*$)/, i + ': ' + p.fr);
    assert.ok(!/\*[^*]*\*[,;:]/.test(p.fr), i + ': signo pegado al verbo');
    assert.ok(!/[“”‘’]/.test(p.fr), i + ': comillas tipográficas en el inglés (apóstrofo recto)');
    assert.ok(!/\*/.test(p.en) && !/\*/.test(p.es), i + ': asteriscos en la traducción');
  });
});

test('sin emojis ni palabras prohibidas (ESPEC §0)', () => {
  const bad = /job interview|get a job|hiring|linkedin|currículum|reclutador|entrevista de trabajo|conseguir trabajo|encontrar empleo|\bCV\b/i;
  const all = JSON.stringify([PHRASES, PHRASE_CTX, PHRASE_TENSES]);
  assert.ok(!bad.test(all));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all));
});

test('hay frases en presente para quien empieza (semana 1)', () => {
  assert.ok(PHRASES.filter(p => PHRASE_TENSES[p.t].w === 'w1').length >= 15);
});

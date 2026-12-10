'use strict';
/* Recolecta todo el texto en inglés que la app pasa a speak().
   Carga los archivos de datos (data, words, lessons, lessons2, phrases) en un
   contexto aislado y reutiliza audioKey(), letterSay(), conjDisplay() y
   conjSay() directamente de js/app.js (se extraen del código fuente), así el
   script y la app no pueden desincronizarse. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function extractFunction(src, name){
  const start = src.indexOf('function ' + name + '(');
  if(start < 0) throw new Error('No encuentro ' + name + '() en js/app.js');
  const end = src.indexOf('\n}\n', start);
  return src.slice(start, end + 2);
}

function load(){
  const ctx = vm.createContext({});
  vm.runInContext(read('js/data.js'), ctx, {filename: 'data.js'});
  vm.runInContext(read('js/words.js'), ctx, {filename: 'words.js'});
  vm.runInContext(read('js/lessons.js'), ctx, {filename: 'lessons.js'});
  // Las lecciones del módulo 3 se suman a LESSONS (si el archivo existe).
  if(fs.existsSync(path.join(ROOT, 'js/lessons2.js'))) vm.runInContext(read('js/lessons2.js'), ctx, {filename: 'lessons2.js'});
  vm.runInContext(read('js/phrases.js'), ctx, {filename: 'phrases.js'});
  const app = read('js/app.js');
  const fns = ['audioKey', 'letterSay', 'conjDisplay', 'conjSay'].map(n => extractFunction(app, n)).join('\n');
  // BUILDER_SENTENCES ya no lo usa la app (ahora son las frases de phrases.js): es opcional.
  return vm.runInContext(fns + `;({audioKey, letterSay, conjDisplay, conjSay, SEED, SHADOW_SENTENCES,
    BUILDER_SENTENCES: typeof BUILDER_SENTENCES !== 'undefined' ? BUILDER_SENTENCES : [],
    IMAGIER, VERBS, ALPHABET, ACCENTS, LIAISONS, BASIC_QUESTIONS, PRONOUNS_INFO, ARTICLES,
    NEW_SOUNDS, CONJ_PRONOUNS, CONJ_TENSES, lessonAudioTexts, PHRASES})`, ctx);
}

/* Lo que se le manda a la voz. Casi siempre es el propio texto; solo se
   ajusta lo que una voz leería mal ("he/she" → "he, she"). */
function ttsText(text){
  return text.replace(/\s*\/\s*/g, ', ');
}

/* Una letra suelta le da muy poco contexto a la voz: salía muda o con acento
   de otro idioma. Se manda el nombre inglés de la letra (letterSay, de app.js:
   "ay", "bee", "see"...) y, aparte, una frase inglesa de contexto
   (previous_text/next_text) que la voz usa pero no lee. La clave del clip es
   el propio nombre ("ay"), que es lo que la app busca en el manifest.
   Conviene comprobar las letras a mano al generarlas. */
/* Contexto inglés para el resto de clips: con palabras sueltas la voz a veces
   detectaba otro idioma. Solo contexto previo: con palabras de una sílaba, la
   frase posterior se colaba en el audio. */
const EN_CONTEXT = {previous_text: 'Here is a word in English:'};
const LETTER_CONTEXT = {
  previous_text: 'Here is the English alphabet, letter by letter.',
  next_text: 'And now, the next letter.'
};

function collect(){
  const D = load();
  const set = new Map(); // clave normalizada → {text, tts, src:Set}
  const add = (raw, src, tts, context) => {
    if(typeof raw !== 'string') return;
    const text = raw.trim();
    if(!text || text === '—') return;
    const key = D.audioKey(text);
    if(!key) return;
    if(!set.has(key)) set.set(key, {key, tts: tts || ttsText(text), context: context || EN_CONTEXT, sources: new Set()});
    set.get(key).sources.add(src);
  };

  D.SEED.forEach(c => { add(c.fr, 'SEED.fr'); add(c.exFr, 'SEED.exFr'); });
  D.SHADOW_SENTENCES.forEach(s => add(s.fr, 'SHADOW'));
  D.BUILDER_SENTENCES.forEach(s => add(s.pieces.join(' '), 'BUILDER'));
  D.IMAGIER.forEach(cat => cat.words.forEach(w => add(w.fr, 'IMAGIER')));
  D.VERBS.forEach(v => Object.keys(v.forms).forEach(tense =>
    v.forms[tense].forEach((f, i) => add(D.conjSay(i, f), 'VERBS'))));
  D.ALPHABET.forEach(a => add(D.letterSay(a.l), 'ALPHABET', D.letterSay(a.l) + '.', LETTER_CONTEXT));
  D.ACCENTS.forEach(a => Object.values(a.ex).forEach(ex => add(ex.split(',')[0].replace(/\s*\(.*?\)/g, ''), 'ACCENTS')));
  D.LIAISONS.forEach(l => add(l.fr, 'LIAISONS'));
  D.BASIC_QUESTIONS.forEach(q => add(q.fr, 'QUESTIONS'));
  D.PRONOUNS_INFO.forEach(p => add(p.fr.replace(/ \/ .*/, ''), 'PRONOUNS'));
  D.ARTICLES.forEach(a => Object.values(a.ex).forEach(ex => add(ex.split('—')[0], 'ARTICLES')));
  D.NEW_SOUNDS.forEach(s => { add(s.say, 'NEW_SOUNDS'); add(s.exSay || s.ex, 'NEW_SOUNDS'); });
  // data-say escritos a mano en renderBasicos() (contracciones).
  ['I’m', 'don’t', 'it’s', 'you’re'].forEach(t => add(t, 'CONTRACTIONS'));
  // Lecciones activas del camino (ejemplos y respuestas).
  D.lessonAudioTexts().forEach(t => add(t, 'LESSONS'));
  // Frases en contexto (se dicen enteras al terminar cada una).
  D.PHRASES.forEach(p => add(p.fr.replace(/\*/g, ''), 'PHRASES'));
  return {clips: [...set.values()], audioKey: D.audioKey};
}

module.exports = {collect, load, ROOT};

# Especificación de contenido — My English

Referencia del currículo y de los ids compartidos entre archivos de datos
(lecciones, clases, frases, recursos). Si algo de aquí choca con el código,
manda el código.

## 0. Texto visible
El trabajo puede aparecer como un contexto más (reuniones, llamadas, correos,
como viajar o los amigos), nunca como la meta de la app: no se habla de
buscar empleo, entrevistas de trabajo, CV ni reclutadores.

## 1. Decisiones globales
- **Nombre:** My English. Logo "me." (igual que "mf.", fondo amarillo
  `#FFD84A`, letras tinta `#16130F`, punto rojo `#E0352B` en vez de azul).
- **Inglés de referencia:** americano (ortografía y voz en-US). Las pistas de
  pronunciación (`pron`) son respellings fáciles para hispanohablantes
  ("water" → "UÁ-der", "schedule" → "SKÉ-yul", "thank you" → "THÉNK-iu"):
  cortas y consistentes, sílaba tónica en MAYÚSCULAS, "th" se escribe "th".
- **Idioma de la interfaz:** español por defecto; inglés disponible (el mismo
  conmutador es/en de siempre). En la app de inglés la interfaz en inglés es
  un **modo inmersión**: los textos `en` son explicaciones en inglés sencillo
  (B1), no traducciones para anglohablantes.
- **Pares [es, en] y {es, en}:** se conservan en todo el contenido. `es` =
  explicación en español (con el contraste con el español, que es la clave
  pedagógica). `en` = la misma idea en inglés sencillo.
- **Campos con nombre heredado:** en tarjetas y datos, el campo `fr` (y
  `exFr`, `cc-fr`, etc.) contiene **el texto en inglés** (la lengua que se
  aprende). No se renombran: el motor los usa en muchos sitios. Cada archivo
  de datos lo explica en su comentario de cabecera.
  - Tarjetas: `fr` = palabra o expresión en inglés; `pron` = pista;
    `es` = significado en español; `en` = definición breve en inglés sencillo
    (para el modo inmersión); `exFr` = ejemplo en inglés; `exEs` = su
    traducción; `exEn` se OMITE (el motor cae a `exEs`); `ctx`/`ctxEn` = nota
    de uso; `falseAmi`/`falseAmiEn` = falso amigo inglés–español cuando lo hay
    (actually, embarrassed, carpet, library, sensible, realize, assist,
    attend, career, exit, eventually, fabric, success…); `theme`.
- **Nivel:** módulo 1 = A1→A2 rápido (al hispanohablante le suena mucho
  inglés), módulo 2 = A2→B1, módulo 3 = B1→B2. Modo examen = últimas 8
  semanas antes de un examen B2 (genérico: B2 First de Cambridge, IELTS,
  TOEIC o Linguaskill; el usuario pone fecha y sede).
- **Audio:** no se generan mp3 (cuesta créditos). La app usa la voz del
  sistema en `en-US`; el manifest pasa a `audio/en/manifest.json` (si no
  existe, se usa la voz del sistema). Los scripts de ElevenLabs se adaptan al
  inglés para usarlos más adelante, pero **no se ejecutan**.
- **Firebase:** mismo proyecto que Mon Français, pero la app de inglés
  guarda en **campos propios** del mismo documento `users/{uid}`:
  `enParcours`, `enProgress`, `enCustom`, `enRetos` (y cualquier otro campo
  que el código use, con prefijo `en`). Nunca lee ni escribe los campos del
  francés. Toda escritura con `{merge:true}`.
- **localStorage:** claves `me-data`, `me-lang`, `me-onboarded`.
- **Service worker:** `CACHE = 'me-shell-v1'`, `AUDIO_CACHE = 'me-audio-v1'`.
- **Puerto local:** 8100 (`node scripts/dev-server.js 8100`).
- Sin emojis en ningún sitio. Español neutro, de tú. Inglés correcto y
  natural.

## 2. Archivos de contenido
`js/data.js` (plan, temas, básicos, verbos, primeras tarjetas), `js/words.js`
(resto de tarjetas), `js/lessons.js` (lecciones de los módulos 1 y 2),
`js/lessons2.js` (módulo 3: `Object.assign(LESSONS, {...})`, se carga justo
después de `js/lessons.js`), `js/phrases.js`, `js/immersion.js`,
`js/classes.js`.

## 3. El camino: PATH_EXTRA exacto (va en `js/classes.js`)
```js
const PATH_EXTRA = {
  w1:{lessons:['snd','abc','q'],            games:['quiz','shadow','quiz','builder','shadow']},
  w2:{lessons:['acc','pron','verb'],        games:['conj','quiz','shadow','conj','builder']},
  w3:{lessons:['lia','eli','art','num'],    games:['dictee','builder','quiz','shadow','dictee']},
  w4:{lessons:['tense','pres','cont','neg'],games:['conj','dictee','quiz','builder','shadow']},
  w5:{lessons:['ps1',null,'ps2',null,'ps3',null,'cafe']},
  w6:{lessons:['fut',null,'dir',null,'prep',null,'qst']},
  w7:{lessons:['pcont',null,'narr',null,'rout',null,'pperf']},
  w8:{lessons:['obj',null,'tell',null,'poss',null,'comp']},
  w9:{lessons:['opin',null,'agree',null,'conn',null,'cond',null,'must',null,'if1',null,'if2',null,'ppps',null,'ppc']},
  w10:{lessons:['rel',null,'pass',null,'rep',null,'phr',null,'fam',null,'ger',null,'ded',null,'quant',null,'used']},
  w11:{lessons:['mono',null,'msg',null,'call',null,'meet',null,'exp',null,'pres2',null,'small',null,'indq',null,'nego']}
};
```
Unidades (mismas `span` que el francés): w1–w4 = 5 clases, w5–w8 = 10,
w9–w11 = 20. Total 120. La última clase de cada unidad es el control.
57 lecciones en total.

### Fases y semanas (`PHASES` en `js/data.js`)
- `l1` **Sonido y supervivencia** / Sound and survival — "Semanas 1–4 · el oído primero" / "Weeks 1–4 · ear first"
  - `w1` Semana 1 · El sonido / Week 1 · The sound — que el inglés hablado deje de sonar a ruido.
  - `w2` Semana 2 · La base / Week 2 · The basics — acento de palabra, pronombres y to be / to have sin dudar.
  - `w3` Semana 3 · El inglés conectado / Week 3 · Connected English — entender por qué el inglés hablado "se pega".
  - `w4` Semana 4 · Primera estación / Week 4 · First checkpoint — el presente automatizado y tu primer texto propio.
- `l2` **Base A2 → B1** / A2 → B1 foundation — "Semanas 5–12 · construir el motor"
  - `w5` Semanas 5–6 · El pasado / The past — contar lo que hiciste ayer.
  - `w6` Semanas 7–8 · En ruta / On the road — planes, direcciones y preguntas.
  - `w7` Semanas 9–10 · Contar historias / Telling stories — describir y narrar el pasado; desde cuándo.
  - `w8` Semanas 11–12 · Cierre de la base / Closing the foundation — pronombres, posesivos y comparar.
- `l3` **Hacia B2** / Towards B2 — "Meses 4–6 · despegue"
  - `w9` Mes 4 · La opinión / Month 4 · Opinions — opinar, matizar, condicionales.
  - `w10` Mes 5 · La inmersión / Month 5 · Immersion — el inglés de verdad: pasiva, estilo indirecto, phrasal verbs.
  - `w11` Mes 6 · Con soltura / Month 6 · Fluency — reuniones, llamadas, correos, presentar y hablar de tu experiencia.
- `ld` **Modo examen — recta final** / Exam mode — final stretch — mismos `daysLeft`; tareas para un examen B2 genérico.

### Las 57 lecciones (clave → título es / en · foco)
Módulo 1 (las claves `snd abc q acc pron verb lia eli art tense` son también
temas de Básicos: la lección ofrece "ver todo el tema" con lo que pinta
`basicBodies()`/`grammarBodies()` de app.js con los datos de data.js).
- `snd` Los sonidos que el español no tiene / The sounds Spanish doesn't have · ship/sheep (vocal corta y larga), la schwa, th, la h aspirada. Preguntas de oído con pares mínimos.
- `abc` El abecedario: las letras que engañan / The alphabet: the tricky letters · nombres de A, E, I, G, J; deletrear nombres y correos (at, dot).
- `q` Frases de supervivencia / Survival phrases · hello, please, could I have…, sorry?, I don't understand.
- `acc` El acento de las palabras / Word stress · PHO-to / pho-TO-gra-pher, sílabas débiles.
- `pron` Los pronombres y el sujeto que nunca falta / Pronouns and the subject you never drop · I, you, he, she, it, we, they; "It's raining".
- `verb` To be y to have / To be and to have · am, is, are; have, has.
- `lia` Inglés conectado: por qué las palabras se juntan / Connected English: why words run together · turn it off, formas débiles (to, and, of).
- `eli` Las contracciones / Contractions · I'm, don't, it's, you're.
- `art` Los artículos: a, an, the… o ninguno / Articles: a, an, the… or none · an hour, I like dogs.
- `num` Números que engañan: 13 o 30 / Tricky numbers: 13 or 30 · thirteen/thirty, fechas, precios, teléfonos.
- `tense` Presente, pasado y futuro de un vistazo / Present, past and future at a glance.
- `pres` El presente simple: la -s de he, she, it / Present simple: the -s for he, she, it.
- `cont` El presente continuo: lo que pasa ahora / Present continuous: what's happening now.
- `neg` Decir que no y preguntar: don't, doesn't, do you…? / Saying no and asking: don't, doesn't, do you…?

Módulo 2:
- `ps1` El pasado regular y cómo suena la -ed / The regular past and how -ed sounds · /t/ /d/ /ɪd/.
- `ps2` Los pasados irregulares más usados / The most common irregular pasts · went, had, saw, got.
- `ps3` Preguntar y negar en pasado: did / Questions and negatives in the past: did.
- `cafe` En el café: pedir con cortesía / At the café: ordering politely · could I have…, I'd like.
- `fut` El futuro: going to y will / The future: going to and will.
- `dir` Perdido en la ciudad: direcciones / Lost in the city: directions.
- `prep` in, on, at: lugares y horas / in, on, at: places and times.
- `qst` Hacer preguntas: el orden que cambia / Asking questions: the word order that changes.
- `pcont` El pasado continuo: what were you doing? / Past continuous: what were you doing?
- `narr` Pasado simple o continuo: el decorado y la acción / Past simple or continuous: the scene and the action.
- `rout` Tu rutina con verbos de partícula / Your routine with phrasal verbs · get up, go out, pick up.
- `pperf` For y since: desde hace / For and since: how long · I've lived here for…
- `obj` me, him, her, them: no repetir el nombre / me, him, her, them: not repeating the noun.
- `tell` say o tell, y a quién se lo das / say or tell, and who gets it · give me, send him.
- `poss` his, her, their: la trampa del «su» / his, her, their: the "su" trap.
- `comp` Comparar: bigger, more, the best / Comparing: bigger, more, the best.

Módulo 3 (en `js/lessons2.js`):
- `opin` Dar tu opinión / Giving your opinion · I think, in my view, I'd say.
- `agree` Estar de acuerdo o no, con tacto / Agreeing and disagreeing politely · I see your point, but…
- `conn` Conectar ideas: however, although, so / Linking ideas: however, although, so.
- `cond` Sonar amable: would, could, would you mind / Sounding polite: would, could, would you mind.
- `must` Consejos y obligaciones: should, have to, must / Advice and obligation: should, have to, must.
- `if1` Si pasa, pasará: el primer condicional / If it happens, it will: the first conditional.
- `if2` Si pasara: el segundo condicional / If it happened: the second conditional.
- `ppps` Present perfect o pasado simple / Present perfect or past simple.
- `ppc` I've been working: el present perfect continuo / I've been working: the present perfect continuous.
- `rel` who, which, that: unir dos frases / who, which, that: joining two sentences.
- `pass` La pasiva: it was made, it's being done / The passive: it was made, it's being done.
- `rep` Contar lo que dijo otro / Reporting what someone said · he said that…, she asked if…
- `phr` Phrasal verbs de cada día / Everyday phrasal verbs · set up, find out, look forward to.
- `fam` El inglés de verdad: lo que oyes en series / Real English: what you hear in series · gonna, wanna, kinda.
- `ger` -ing o to: I enjoy working, I want to work / -ing or to: I enjoy working, I want to work.
- `ded` Suponer: must be, might be, can't be / Guessing: must be, might be, can't be.
- `quant` much, many, a lot of, a few, a little.
- `used` used to y be used to / used to and be used to.
- `mono` Hablar un minuto seguido / Speaking for a full minute · first, then, finally.
- `msg` Escribir un correo: pedir, agradecer, disculparse / Writing an email: asking, thanking, apologising.
- `call` Llamadas y videollamadas / Phone and video calls · can you hear me?, could you repeat that?
- `meet` En una reunión: interrumpir, aclarar, resumir / In a meeting: interrupting, clarifying, summing up.
- `exp` Hablar de tu experiencia / Talking about your experience · I've been…, I was in charge of…
- `pres2` Presentar algo / Presenting something · today I'll talk about…, moving on…
- `small` La charla de cortesía / Small talk.
- `indq` Preguntas indirectas: could you tell me where…? / Indirect questions: could you tell me where…?
- `nego` Proponer y llegar a un acuerdo / Suggesting and reaching agreement · how about…?, that works for me.

## 4. Datos compartidos entre archivos
### THEMES (ids exactos)
En `data.js` (define TODOS los temas y tiene las tarjetas de los tres
primeros): `surv` Supervivencia, `freq` Frecuentes, `people` Personas y familia.
En `words.js` (solo estos temas): `work` Trabajo y oficina, `comm`
Comunicación (correos, llamadas, reuniones), `time` Tiempo y fechas, `food`
Comida, `home` Casa, `travel` Viajes y transporte, `city` Ciudad y compras,
`tech` Tecnología, `money` Dinero, `health` Salud, `feel` Emociones y
opiniones, `false` Falsos amigos, `phr` Phrasal verbs.

### PHRASE_TENSES (ids y `w` exactos, en `phrases.js`)
`ps` Present simple (w1) · `pc` Present continuous (w4) · `past` Past simple
(w5) · `going` Going to (w6) · `will` Will (w6) · `pcont` Past continuous (w7)
· `pperf` Present perfect (w7) · `if1` First conditional (w9) · `if2` Second
conditional (w9) · `pass` Passive (w10).

### Verbos del ejercicio "Verbos" (antes "Conjugar", en `data.js`)
`CONJ_PRONOUNS = ['I','you','he/she','we','they']` (5). `CONJ_TENSES` ids:
`present` (Present simple), `past` (Past simple), `perfect` (Present perfect),
`future` (Future with will). `VERBS`: 10 verbos, los dos primeros con
`inf:'be'` y `inf:'have'` (los pinta Básicos); `forms` con 5 formas por tiempo
sin el pronombre (`['am','are','is','are','are']`).

### Recursos de inmersión (ids fijos que citan los deberes de las clases)
pod: `bbc6` (6 Minute English, BBC Learning English), `voa` (VOA Learning
English), `allears` (All Ears English), `luke` (Luke's English Podcast),
`bizpod` (Business English Pod), `ted` (TED Talks Daily).
vid: `rachel` (Rachel's English), `lucy` (English with Lucy), `vanessa`
(Speak English with Vanessa), `bbcle` (BBC Learning English en YouTube),
`easyen` (Easy English), `mmm` (mmmEnglish).
mus: `lyr` (LyricsTraining), `s-imagine`, `s-letitbe`, `s-perfect`,
`s-countonme`, `s-yellow`, `s-someone`.
cine: `peppa`, `extr` (Extr@ English), `friends`, `office` (The Office US),
`tedlasso`, `known` (una película que ya te sepas, en versión original).
libro: `bookworms` (Oxford Bookworms), `penguin` (Penguin Readers), `murphy`
(Grammar in Use, Raymond Murphy), `wonder` (Wonder, R. J. Palacio).
web: `lebc` (British Council LearnEnglish), `bne` (Breaking News English),
`bbcweb` (BBC Learning English, web), `exam` (exámenes B2 de muestra
oficiales).
tool: `cambridge` (Cambridge Dictionary), `wr` (WordReference inglés–español),
`youglish`, `lr` (Language Reactor), `jw` (JustWatch), `forvo`.

## 5. Al editar contenido
- Mantén nombres de variables, formas de datos y líneas `module.exports`.
- Respeta las reglas de CONTEXTO.md (orden de SEED, de frases, de clases y de `qs`).
- Ejecuta `node --test tests/*.test.js`.
- Sin comillas dobles rectas dentro de textos que vayan entre comillas dobles;
  en español usa «» o comillas tipográficas.

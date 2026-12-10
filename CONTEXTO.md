# Contexto para seguir trabajando — My English

My English es una PWA estática (HTML/CSS/JS puros, sin build) para aprender
inglés siendo hispanohablante. Interfaz en español (por defecto) y en inglés
(el inglés es un "modo inmersión": explicaciones en inglés sencillo, no una
traducción). Una clase al día con sus deberes, repaso espaciado, práctica y
recursos de inmersión. Camino de 120 clases hacia el B2 (módulo 1 A1→A2,
módulo 2 A2→B1, módulo 3 B1→B2) y un modo examen para las últimas 8 semanas
antes de un examen B2 genérico (B2 First, IELTS, TOEIC o Linguaskill).

Vercel publica `master`. Más detalle de configuración en README.md y TRASPASO.md.
La especificación de contenido (currículo, ids compartidos) está en ESPEC.md.

## Probar en local
```
node scripts/dev-server.js 8100      →  http://localhost:8100
```
Sirve la app y monta `api/stt.js` como Vercel (lee `.env.local`).
`.claude/launch.json` ya tiene esta configuración (`my-english`, puerto 8100).
`python3 -m http.server` también sirve la app, pero sin `/api` (sin "Dilo tú").
Tests: `node --test tests/*.test.js`.

## Reglas que no se rompen
1. El progreso de cada tarjeta va por su posición en SEED (`seedv2-<índice>`):
   nunca reordenar ni borrar; las nuevas, al final de `js/words.js`. Lo mismo
   con las frases de `js/phrases.js` (`planState.phSeen`), las clases de
   `js/classes.js` (los deberes se guardan por posición) y el orden de `qs`
   dentro de cada lección (los fallos se guardan por índice).
2. Si cambia un archivo del shell: subir `CACHE` en `sw.js` (hoy
   `me-shell-v1`) y el ejemplo en TRASPASO.md. Archivos nuevos del shell van a
   la lista `SHELL` (incluye `js/lessons2.js`) y a `index.html`.
3. Si se regeneran mp3 ya publicados (mismo nombre): subir `AUDIO_CACHE` en
   `sw.js` (hoy `me-audio-v1`).
4. Claves i18n siempre en `es` y en `en` (`js/i18n.js`), mismas claves en los dos.
5. La clave de ElevenLabs solo en `.env.local` (ignorado por git).
6. El usuario pide commit y push explícitamente; no hacerlo sin que lo diga.
7. **Claves propias de My English** (para no pisar la app hermana de francés,
   que comparte proyecto de Firebase):
   - Firestore, documento `users/{uid}`: solo `enParcours`, `enProgress`,
     `enCustom`, `enRetos` (y cualquier campo nuevo, con prefijo `en`). Nunca
     leer ni escribir los campos del francés. Toda escritura con `{merge:true}`.
   - localStorage: `me-data`, `me-lang`, `me-onboarded`; sessionStorage:
     `me-merge-pending`. Service worker: `me-shell-vN`, `me-audio-vN`.
   - No renombrar nada de esto: se perdería el progreso local de quien ya usa la app.
8. Sin emojis en ningún texto. El trabajo puede salir como un contexto más
   (reuniones, llamadas, correos), pero nunca como la meta de la app (ver
   ESPEC.md §0).

## Decisiones de diseño (ESPEC §1)
- Nombre My English; logo "me." (fondo `#FFD84A`, letras `#16130F`, punto
  rojo `#E0352B`). Fuente en `scripts/icon.html`; PNG con `scripts/make-icons.sh`.
- Inglés americano (ortografía y voz `en-US`). Las pistas de pronunciación
  (`pron`) son respellings para hispanohablantes ("water" → "UÁ-der"), sílaba
  tónica en MAYÚSCULAS.
- **Campos con nombre heredado:** en tarjetas y datos, `fr` (y `exFr`) contiene
  el texto en inglés (la lengua que se aprende). No se renombran: el motor los
  usa en muchos sitios. `es` = significado/explicación en español, `en` = lo
  mismo en inglés sencillo, `exEn` se omite (el motor cae a `exEs`).
- Pares `[es, en]` y `{es, en}` en todo el contenido; se leen con `L()`/`P()`/`EN()`.
- Audio: no hay mp3 generados todavía. `speak()` usa la voz del sistema en
  `en-US` (`pickEnglishVoice`: Samantha, "Google US English", cualquier en-US,
  cualquier en-*). Si algún día existe `audio/en/manifest.json`, se usa el mp3
  y, si no está el texto, la voz del sistema. Los scripts de ElevenLabs están
  adaptados al inglés pero no se han ejecutado (gastan créditos).
- Los pronombres de "Verbos" (antes "Conjugar") son 5:
  `CONJ_PRONOUNS = ['I','you','he/she','we','they']`. `conjDisplay` junta
  pronombre y forma sin elisión ("he/she goes"); `conjSay` es lo que oye la
  voz ("she goes", sin "slash").
- Abecedario: suena por el nombre de la letra (`letterSay`: "ay", "bee"…),
  para que la voz no lea la "a" como artículo.
- Contracciones: el tema `eli` enseña I'm, don't, it's, you're. Al corregir
  lo escrito o lo dicho (`checkTyped`, `normalizeDictee`, `compareSpoken`,
  frases en contexto), la contracción vale como la forma larga ("I'm" = "I
  am", "don't" = "do not") y el apóstrofo recto y el tipográfico son lo mismo.
  Los artículos iniciales a/an/the no cuentan en el repaso escrito.

## Estructura de archivos
- `index.html`, `styles.css`, `js/app.js` (todo el motor), `js/i18n.js`
  (textos `STR.es` / `STR.en`, `t()`, `tf()`, `L()`), `js/fx.js` (animaciones).
- Datos: `js/data.js` (fases y semanas, temas, tarjetas base, Básicos, verbos,
  retos, shadowing), `js/words.js` (vocabulario por temas), `js/lessons.js`
  (lecciones de los módulos 1 y 2) y **`js/lessons2.js`** (módulo 3; hace
  `Object.assign(LESSONS, {...})`, se carga justo después de `lessons.js`),
  `js/phrases.js` (frases en contexto), `js/immersion.js` (recursos y bloques),
  `js/classes.js` (`PATH_EXTRA` y las 120 clases con objetivo y deberes).
- `sw.js` (service worker), `manifest.json`, iconos PNG.
- `api/stt.js`: función de Vercel para "Dilo tú" (ElevenLabs Scribe, `eng`).
- `scripts/`: `dev-server.js`, `generate-audio.js`, `voice-samples.js`,
  `check-stt.js`, `check-silence.js`, `fix-clips.js`, `lib/` (`content.js`
  recolecta todo lo que pasa por `speak()` reutilizando funciones de app.js,
  `eleven.js`, `mp3.js`), `icon.html`, `make-icons.sh`.
- `tests/`: `audio.test.js`, `classes.test.js`, `immersion.test.js`,
  `phrases.test.js`.

## Cómo funciona el motor (resumen)
- **Hoy = la clase del día** (`coreTasks`, en orden): calentamiento (`_r`) →
  lo nuevo (lección, `_l`) → práctica o control (`_g`) → palabras. "Empezar la
  clase" (`startClass`) hace seguidos los pasos que faltan. Una clase al día,
  numerada (Clase N de 120); si un día no se estudia, al siguiente sigue la misma.
- **Camino = temario**: módulo (fase) → tema (unidad) → clases. La clase N es
  el paso N (`pathSteps`, `dayGivesStep`). `PATH_EXTRA` (en `js/classes.js`)
  fija qué lección y qué ejercicios trae cada clase; la última clase de cada
  unidad es el control (mini-test de 10 preguntas, `planState.unitTests`).
- **Deberes**: uno por clase, fuera de la app. `planState.hw[pos]` = día en
  que se hizo; ese día lleva `_h[pos]` = minutos. En Hoy salen los de la clase
  de hoy y, si quedaron sin hacer, los de la anterior.
- **Marcas en `dailyLog[día]`** (claves con `_`, no cuentan como tareas): `_l`
  lección, `_g` ejercicio, `_r` calentamiento, `_ses` día completo, `_h`
  deberes, `_b` bloques de inmersión. La racha tiene perdón: un día suelto
  cada 7 no la rompe (`streakInfo()`).
- **Lecciones activas** (`js/lessons.js`, `js/lessons2.js`, 57 en total):
  adivinar antes → ejemplos con audio → regla + contraste con el español →
  3 preguntas (la última escrita). Las de las semanas 1–4 comparten clave con
  los temas de Básicos y ofrecen "ver todo el tema".
- **Frases en contexto**: el ejercicio "Frases" (`builder`) ordena o escribe
  frases con el verbo marcado entre `*asteriscos*` (`js/phrases.js`,
  `PHRASE_TENSES`).
- **Dilo tú** (Shadowing): `recordShadow()` graba con MediaRecorder, manda el
  audio a `api/stt.js` y marca qué palabras se entendieron (`compareSpoken`).
  El botón solo aparece con sesión iniciada en una cuenta de
  `STT_ALLOWED_EMAILS` (`checkMicAccess`).
- **Nube**: `cloudReady` impide escribir en Firestore hasta haberla leído bien;
  la copia local guarda el `uid` y se fusiona con la nube al entrar (`mergeDay`,
  `newerCard`). Un reinicio de progreso deja `planState.resetAt`.
- **Modo examen** (`ld`): va por la fecha del examen, no por clases; el usuario
  pone fecha y sede en Camino.

## Lo que hay que hacer fuera del código
- **Firebase → Authentication → Settings → Authorized domains**: añadir el
  dominio nuevo de la app (el de Vercel y el propio, si hay). Sin esto el
  inicio de sesión con Google falla en el dominio nuevo. El proyecto de
  Firebase es el mismo que el de la app de francés (misma `firebaseConfig`);
  las reglas de Firestore ya valen (cada usuario lee y escribe su documento).
- **Vercel → Project → Settings → Environment Variables**: `ELEVENLABS_API_KEY`
  (clave con permiso solo de speech_to_text y límite de créditos) y
  `STT_ALLOWED_EMAILS` (correos autorizados, separados por comas) para que
  funcione "Dilo tú". Volver a desplegar tras añadirlas.

## Pendiente / ideas
- Generar el audio con ElevenLabs cuando se decida gastar créditos: elegir voz
  en-US con `scripts/voice-samples.js`, luego `generate-audio.js` (primero sin
  `--yes` para contar caracteres), verificar con `check-stt.js` y
  `check-silence.js`, y subir `AUDIO_CACHE` si se regeneran clips publicados.
- Comprobar las letras del abecedario a mano tras generarlas.
- Probar en iPhone real: fluidez de la barra al encogerse y audio.

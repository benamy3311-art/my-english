# Guía de traspaso — My English

Guía para el nuevo dueño de la app: qué es, cómo ponerla en marcha con tu propia
infraestructura y qué tocar (y qué no) si quieres personalizarla.

## 1. Qué es

Una PWA estática: HTML, CSS y JavaScript puros, **sin build ni dependencias que
instalar**. Se sirve desde cualquier hosting de archivos estáticos (Firebase
Hosting, Netlify, GitHub Pages, tu propio servidor).

Para probarla en local:

```
node scripts/dev-server.js 8100
```

y abrir `http://localhost:8100`. (`python -m http.server` también sirve la app,
pero no monta `/api`, así que el "Dilo tú" no aparece.)

La app funciona completa **sin cuenta** ("modo local"): el progreso de cada
usuario se guarda en su dispositivo (localStorage). Iniciar sesión con Google
solo sirve para sincronizar el progreso entre dispositivos — y para eso hace
falta Firebase (punto 2).

## 2. Crear tu propio proyecto de Firebase

La configuración actual apunta al proyecto Firebase del vendedor (el mismo que
usa la app hermana de francés; My English guarda en campos propios del documento
`users/{uid}`: `enParcours`, `enProgress`, `enCustom`, `enRetos`). Para que la
sincronización y el login queden bajo tu control:

1. Entra a [console.firebase.google.com](https://console.firebase.google.com) y crea un proyecto nuevo.
2. Agrega una **app Web** al proyecto y copia el objeto `firebaseConfig` que te da.
3. Pégalo en **`js/app.js`, líneas 4–11**, reemplazando el objeto existente.
4. En **Authentication → Sign-in method**: habilita el proveedor **Google**.
5. En **Authentication → Settings → Authorized domains**: agrega el dominio
   donde vayas a publicar la app (p. ej. `tuapp.web.app` o tu dominio propio).
   Sin esto, el inicio de sesión con Google falla en un dominio nuevo.
6. En **Firestore Database**: crea la base (modo producción) y pon estas reglas:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

Cada usuario solo puede leer y escribir su propio documento. No hay más
colecciones ni lógica de servidor.

## 3. Renombrar la marca (opcional)

"My English" aparece en:

- `index.html`: `<title>`, `apple-mobile-web-app-title`, splash, pantalla de
  login y sidebar (busca "My English").
- `manifest.json`: `name` y `short_name`.
- Iconos: `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (se regeneran
  con `scripts/make-icons.sh` desde `scripts/icon.html`; necesita Google Chrome).
- `sw.js`: el prefijo del nombre del cache (`me-shell`).

**NO renombres** las claves de localStorage `me-data`, `me-lang` y
`me-onboarded`: los usuarios que ya usen la app perderían su progreso local, su
idioma y la guía de bienvenida. Lo mismo con los campos `en…` de Firestore.

## 4. Fecha y sede del examen

No hay fecha ni sede por defecto: cada alumno configura la suya en la vista
"Camino" (tarjeta "Tu plan · examen B2", para un examen B2 genérico: B2 First,
IELTS, TOEIC, Linguaskill…). El contador de días aparece solo cuando hay fecha
puesta, y se puede borrar para ocultarlo.

## 5. Al publicar cualquier cambio

Sube el número de versión del cache en `sw.js` (la constante `CACHE`):
`me-shell-v1` → `me-shell-v2` → … Sin esto, los usuarios con la app instalada
pueden quedarse viendo la versión vieja cacheada.

## 6. Voces en inglés (ElevenLabs, opcional)

Hoy la app lee en voz alta con la voz del sistema (`en-US`). Si más adelante se
quiere audio de calidad, se pregeneran mp3 en `audio/en/` con un
`manifest.json` (texto normalizado → archivo). `speak()` usa el mp3 si existe
y, si no, la voz del navegador (si `audio/en/manifest.json` no existe, sigue
con la voz del sistema sin errores). **Generar audio gasta créditos de
ElevenLabs**: los scripts están adaptados al inglés pero no se han ejecutado.
La clave vive solo en `.env.local` (fuera del repo):

```
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_ID=...
```

- Elegir voz: `node scripts/voice-samples.js --list`, luego `--ids a,b,c` y
  abrir `scripts/out/samples/index.html`.
- Generar: `node scripts/generate-audio.js` (solo cuenta) y luego `--yes`.
  Es reanudable; `--verify` revisa que ningún mp3 esté vacío o cortado.
- Si agregas texto nuevo con `speak()`, vuelve a correr el script: solo pide los
  clips que faltan. No cambies la voz después sin querer regenerar todo.
- Los mp3 se cachean bajo demanda (`me-audio-v1`), no entran en `SHELL`.
  Si regeneras clips que ya estaban publicados (mismo nombre de archivo), sube
  esa versión (`me-audio-v1` → `me-audio-v2`) para que los teléfonos borren
  los audios viejos que ya tenían guardados.
- Tests: `node --test tests/*.test.js`.

## 7. Reconocimiento de voz ("Dilo tú" en Shadowing)

El botón graba unos segundos y los manda a `api/stt.js`, una función de Vercel
que llama a ElevenLabs Scribe (en inglés) y devuelve el texto. La clave no va en el
navegador: hay que ponerla en Vercel → Project → Settings → Environment
Variables como `ELEVENLABS_API_KEY` y volver a desplegar.

- Usa una clave aparte, con permiso solo de `speech_to_text` y un límite de
  créditos: el endpoint es público y cada transcripción gasta saldo.
- La función solo acepta peticiones de la propia web, grabaciones de hasta
  ~15 s y un tope de peticiones por IP.
- Solo funciona para las cuentas de Google autorizadas: pon sus correos
  (separados por comas) en la variable `STT_ALLOWED_EMAILS`. La función valida
  el token de sesión de Firebase y compara el correo; sin esa variable no se
  autoriza a nadie. El botón solo aparece con sesión iniciada en una de esas
  cuentas.
- Sin `ELEVENLABS_API_KEY`, la función responde 501 y el botón no aparece.
- Fuera de Vercel (otro hosting estático) no hay `/api`: el botón se oculta.
- Probar en local: `node scripts/dev-server.js 8100` (lee `.env.local`).

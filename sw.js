/* Service worker de My English.
   Cachea el "app shell" (HTML/CSS/JS/iconos) para que la app abra al
   instante y funcione sin conexión. Los datos (auth + Firestore) siguen
   yendo a la red; Firestore maneja su propio cache offline aparte. */
const CACHE = 'me-shell-v1';
// Audio en inglés (audio/en/*.mp3): no se precachea (son muchos archivos);
// se guarda bajo demanda la primera vez que suena. Cache aparte y sin versión
// del shell, para que las subidas de versión no obliguen a bajarlos de nuevo.
const AUDIO_CACHE = 'me-audio-v1';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './js/i18n.js',
  './js/data.js',
  './js/lessons.js',
  './js/lessons2.js',
  './js/classes.js',
  './js/phrases.js',
  './js/words.js',
  './js/immersion.js',
  './js/fx.js',
  './js/app.js',
  './manifest.json',
  './fonts/bricolage-500.woff2',
  './fonts/bricolage-700.woff2',
  './fonts/bricolage-800.woff2',
  './fonts/dm-sans-400.woff2',
  './fonts/dm-sans-500.woff2',
  './fonts/dm-sans-600.woff2',
  './fonts/dm-sans-700.woff2',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (e)=>{
  e.waitUntil(
    caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate', (e)=>{
  e.waitUntil(
    caches.keys().then(keys=>Promise.all(
      keys.filter(k=>k!==CACHE && k!==AUDIO_CACHE).map(k=>caches.delete(k))
    )).then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch', (e)=>{
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);

  // Solo gestionamos peticiones del mismo origen (el app shell). Todo lo
  // externo (Firebase, Google auth, etc.) pasa directo a la red.
  if(url.origin !== self.location.origin) return;
  // Las funciones del servidor (api/) nunca se cachean.
  if(url.pathname.includes('/api/')) return;

  const audioPath = new URL('./audio/en/', self.location).pathname;
  if(url.pathname.startsWith(audioPath)){
    e.respondWith(url.pathname.endsWith('.mp3') ? audioClip(req) : audioManifest(req));
    return;
  }

  // App shell: cache-first, con actualización en segundo plano.
  e.respondWith(
    caches.match(req).then(cached=>{
      const network = fetch(req).then(res=>{
        if(res && res.status === 200){
          const copy = res.clone();
          caches.open(CACHE).then(c=>c.put(req, copy));
        }
        return res;
      }).catch(()=>cached);
      return cached || network;
    })
  );
});

// El manifest cambia al generar más clips: red primero, caché si no hay conexión.
async function audioManifest(req){
  const cache = await caches.open(AUDIO_CACHE);
  try{
    const res = await fetch(req);
    if(res.ok) cache.put(req, res.clone());
    return res;
  }catch(err){
    return (await cache.match(req)) || new Response('{}', {headers:{'content-type':'application/json'}});
  }
}

// Clips mp3: cache-first. Safari pide los medios con Range y la Cache API no
// guarda respuestas 206, así que se baja el archivo entero y se recorta aquí.
async function audioClip(req){
  const cache = await caches.open(AUDIO_CACHE);
  const key = new Request(req.url);
  let res = await cache.match(key);
  if(!res){
    res = await fetch(key);
    if(!res.ok) return res;
    cache.put(key, res.clone());
  }
  const range = req.headers.get('range');
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
  if(!m) return res;
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if(start >= size) return new Response(null, {status:416, headers:{'content-range':'bytes */'+size}});
  return new Response(buf.slice(start, end + 1), {status:206, headers:{
    'content-type':'audio/mpeg', 'accept-ranges':'bytes',
    'content-range':'bytes '+start+'-'+end+'/'+size, 'content-length':String(end - start + 1)}});
}

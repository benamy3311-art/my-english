/* ==================================================
   FIREBASE + STORAGE
================================================== */
const firebaseConfig = {
  apiKey: "AIzaSyDSp-qZJ1cVfSYOhM6zz5RvWwGinJO-c1c",
  authDomain: "projet-francais-8f1b2.firebaseapp.com",
  projectId: "projet-francais-8f1b2",
  storageBucket: "projet-francais-8f1b2.firebasestorage.app",
  messagingSenderId: "869378336731",
  appId: "1:869378336731:web:c78718e898bb6687fce9fe"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
let currentUid = null;
let userFirstName = '';
let appEntered = false;   // la app ya se renderizó al menos una vez
let onboardingChecked = false;

// Primer nombre a partir del displayName de Google, o del correo si no hay.
function firstNameFrom(user){
  let token = '';
  if(user && user.displayName && user.displayName.trim()){
    token = user.displayName.trim().split(/\s+/)[0];
  } else if(user && user.email){
    token = user.email.split('@')[0].split(/[._\-\d]+/)[0];
  }
  if(!token) return '';
  return token.charAt(0).toUpperCase() + token.slice(1);
}

// Cache offline de Firestore: al reabrir la app sin conexión (o con conexión
// mala) los datos del último uso siguen disponibles. Puede fallar si hay
// varias pestañas abiertas; en ese caso simplemente seguimos sin persistencia.
if(db.enablePersistence){
  db.enablePersistence({synchronizeTabs:true}).catch(()=>{});
}

// Registro del service worker (PWA: instalable + carga offline del app shell).
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('sw.js').catch(err=>console.warn('SW no registrado:', err));
  });
}

const DEFAULT_EXAM_DATE = '';
const DEFAULT_EXAM_PLACE = '';
let planState = { dailyLog:{}, tasks:{}, examDate: DEFAULT_EXAM_DATE, examPlace: DEFAULT_EXAM_PLACE };
let wordProgress = {};
let customWords = [];
let retosDone = {};

function userDoc(){ return db.collection('users').doc(currentUid); }

/* ---------- Persistencia local (sin cuenta) ----------
   La app funciona sin iniciar sesión: el progreso se guarda en este
   dispositivo (localStorage). Al iniciar sesión, ese progreso local se
   fusiona con la cuenta en la nube para no perder nada. */
const LOCAL_KEY = 'me-data';

// Vuelca los datos (nube o local) del formato del documento al estado en memoria.
function applyDoc(data){
  if(!data) return;
  if(data.enParcours){
    planState = JSON.parse(data.enParcours);
    if(!planState.examDate) planState.examDate = DEFAULT_EXAM_DATE;
    if(!planState.examPlace) planState.examPlace = DEFAULT_EXAM_PLACE;
    if(!planState.dailyLog) planState.dailyLog = {};
    if(!planState.tasks) planState.tasks = {};
  }
  if(data.enProgress) wordProgress = migrateWordProgress(JSON.parse(data.enProgress));
  if(data.enCustom) customWords = JSON.parse(data.enCustom);
  if(data.enRetos) retosDone = JSON.parse(data.enRetos);
}
function currentDoc(){
  return {
    enParcours: JSON.stringify(planState),
    enProgress: JSON.stringify(wordProgress),
    enCustom: JSON.stringify(customWords),
    enRetos: JSON.stringify(retosDone)
  };
}
/* La copia local recuerda de qué cuenta es (`uid`): así, al entrar con esa
   cuenta, lo hecho en este dispositivo se fusiona con la nube en vez de
   perderse (sin conexión, o si Firebase tardó y la app arrancó en local). */
let localOwner = null;
function saveLocal(){
  try{ localStorage.setItem(LOCAL_KEY, JSON.stringify({...currentDoc(), uid: currentUid || localOwner})); }catch(e){}
}
function readLocal(){
  try{ const raw = localStorage.getItem(LOCAL_KEY); return raw ? JSON.parse(raw) : null; }catch(e){ return null; }
}
function loadLocal(){
  const doc = readLocal();
  if(!doc) return;
  localOwner = doc.uid || null;
  try{ applyDoc(doc); }catch(e){}
}
// El estado de un documento (nube o local) como objetos, sin tocar la memoria.
function docState(doc){
  const out = {planState:{dailyLog:{}, tasks:{}}, wordProgress:{}, customWords:[], retosDone:{}};
  try{
    if(doc.enParcours){ out.planState = JSON.parse(doc.enParcours); out.planState.dailyLog = out.planState.dailyLog || {}; out.planState.tasks = out.planState.tasks || {}; }
    if(doc.enProgress) out.wordProgress = migrateWordProgress(JSON.parse(doc.enProgress));
    if(doc.enCustom) out.customWords = JSON.parse(doc.enCustom);
    if(doc.enRetos) out.retosDone = JSON.parse(doc.enRetos);
  }catch(e){}
  return out;
}

/* Hasta que la nube se lee bien, nada se escribe en ella: antes, una lectura
   fallida (sin conexión) dejaba el estado vacío y el siguiente guardado
   sobrescribía todo el historial de la cuenta con el día de hoy. */
let cloudReady = false;
async function loadAll(){
  if(!currentUid) return false;
  try{
    const snap = await userDoc().get();
    applyDoc(snap.data() || {});
    return true;
  }catch(e){ console.error('loadAll', e); return false; }
}

// Empuja todo el estado a la nube (tras fusionar el progreso local al entrar).
async function pushAllToCloud(){
  if(!currentUid || !cloudReady) return;
  await userDoc().set(currentDoc(), {merge:true}).catch(console.error);
}

// Fusiona el estado local (loc) en el actual (recién cargado de la nube):
// la nube gana en conflictos; las palabras y claves que solo existían en local
// se conservan, para no perder el trabajo hecho sin cuenta.
// Une dos registros del mismo día sin perder nada: lo hecho en cualquiera de
// los dos queda hecho; en números se queda el mayor; en objetos, la unión.
function mergeDay(a, b){
  if(!a) return b;
  if(!b) return a;
  const out = {...a};
  Object.keys(b).forEach(k=>{
    const x = a[k], y = b[k];
    if(x == null || x === false || x === '') out[k] = y;
    else if(typeof x === 'number' && typeof y === 'number') out[k] = Math.max(x, y);
    else if(x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) out[k] = mergeDay(x, y);
  });
  return out;
}
// De dos estados de una misma tarjeta, el más reciente (o el más avanzado
// en tarjetas anteriores a la marca de tiempo).
function newerCard(a, b){
  if(!a) return b;
  if(!b) return a;
  if(a.at || b.at) return (b.at || 0) > (a.at || 0) ? b : a;
  if((b.reps || 0) !== (a.reps || 0)) return (b.reps || 0) > (a.reps || 0) ? b : a;
  return (b.due || '') > (a.due || '') ? b : a;
}
function mergeLocalInto(loc){
  const ids = new Set(customWords.map(c=>c.id));
  loc.customWords.forEach(c=>{ if(!ids.has(c.id)) customWords.push(c); });
  const wp = {...wordProgress};
  Object.keys(loc.wordProgress || {}).forEach(id=>{ wp[id] = newerCard(wordProgress[id], loc.wordProgress[id]); });
  wordProgress = wp;
  retosDone    = Object.assign({}, loc.retosDone, retosDone);
  planState.tasks    = Object.assign({}, loc.planState.tasks, planState.tasks);
  const dl = {...planState.dailyLog};
  Object.keys(loc.planState.dailyLog || {}).forEach(day=>{ dl[day] = mergeDay(planState.dailyLog[day], loc.planState.dailyLog[day]); });
  planState.dailyLog = dl;
  if(planState.examDate===DEFAULT_EXAM_DATE && loc.planState.examDate) planState.examDate = loc.planState.examDate;
  if(planState.examPlace===DEFAULT_EXAM_PLACE && loc.planState.examPlace) planState.examPlace = loc.planState.examPlace;
  if(!planState.startDate && loc.planState.startDate) planState.startDate = loc.planState.startDate;
  planState.unitTests = Object.assign({}, loc.planState.unitTests, planState.unitTests);
  planState.lmiss     = Object.assign({}, loc.planState.lmiss, planState.lmiss);
  planState.tierByDow = Object.assign({}, loc.planState.tierByDow, planState.tierByDow);
  planState.hw        = Object.assign({}, loc.planState.hw, planState.hw);
}

/* Convierte el viejo formato binario ('review'/'mastered') al formato SRS */
function migrateWordProgress(raw){
  const out = {};
  Object.keys(raw).forEach(id=>{
    const v = raw[id];
    if(typeof v === 'string'){
      out[id] = v==='mastered'
        ? {ease:2.5, interval:21, reps:2, due:TODAY}
        : {ease:2.5, interval:1, reps:1, due:TODAY};
    } else if(v && typeof v==='object'){
      out[id] = v;
    }
  });
  return out;
}

let saveTimer = null;
function savePlan(){
  saveLocal();
  if(!currentUid || !cloudReady) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>{
    userDoc().set({ enParcours: JSON.stringify(planState) }, {merge:true}).catch(console.error);
  }, 250);
}
async function saveWordProgress(){
  saveLocal();
  if(!currentUid || !cloudReady) return;
  await userDoc().set({ enProgress: JSON.stringify(wordProgress) }, {merge:true}).catch(console.error);
}
async function saveCustomWords(){
  saveLocal();
  if(!currentUid || !cloudReady) return;
  await userDoc().set({ enCustom: JSON.stringify(customWords) }, {merge:true}).catch(console.error);
}
async function saveRetos(){
  saveLocal();
  if(!currentUid || !cloudReady) return;
  await userDoc().set({ enRetos: JSON.stringify(retosDone) }, {merge:true}).catch(console.error);
}

/* ==================================================
   HELPERS
================================================== */
function dateKey(d){
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
let TODAY = dateKey(new Date());
const dailyById = Object.fromEntries(DAILIES.map(d=>[d.id,d]));

/* En el teléfono (sobre todo como PWA instalada) la app vive días en memoria:
   al volver a estar visible, si cambió la fecha, los checks y el repaso SRS
   deben aplicar al día nuevo. */
document.addEventListener('visibilitychange', ()=>{
  if(document.visibilityState !== 'visible' || !appEntered) return;
  const now = dateKey(new Date());
  if(now !== TODAY){
    // Una sesión que quedó abierta de ayer se cierra: sus pasos eran de otro día.
    if(session) closeSession();
    TODAY = now;
    renderEverything();
  } else {
    renderTodayLabel(); // refresca saludo y bloque "Ahora" según la hora
  }
});

/* Escapa texto que viene del usuario antes de insertarlo con innerHTML */
function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* Elige entre dos campos hermanos (es/en planos) según el idioma;
   cae al español si falta la variante inglesa. */
function EN(enVal, esVal){ return (LANG==='en' && enVal != null) ? enVal : esVal; }

function shuffle(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

/* ==================================================
   SRS — repetición espaciada (SM-2 simplificado)
   grade: 0 Otra vez · 1 Difícil · 2 Bien · 3 Fácil
================================================== */
const NEW_CARDS_PER_DAY = 10;

function nextInterval(entry, grade){
  let ease = entry.ease || 2.5;
  let interval = entry.interval || 0;
  let reps = entry.reps || 0;
  if(grade===0){
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
  } else if(grade===1){
    ease = Math.max(1.3, ease - 0.15);
    interval = reps===0 ? 1 : Math.max(1, Math.round(interval*1.2));
    reps += 1;
  } else if(grade===2){
    interval = reps===0 ? 1 : reps===1 ? 6 : Math.round(interval*ease);
    reps += 1;
  } else {
    ease = ease + 0.15;
    interval = reps===0 ? 4 : reps===1 ? 8 : Math.round(interval*ease*1.3);
    reps += 1;
  }
  return {ease, interval, reps};
}

async function gradeCard(id, grade){
  const prev = wordProgress[id];
  const entry = prev || {ease:2.5, interval:0, reps:0, due:TODAY};
  const {ease, interval, reps} = nextInterval(entry, grade);
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate()+interval);
  // "first" = día en que la palabra se vio por primera vez. Con eso el cupo de
  // palabras nuevas es de verdad diario (ver newAllowance). Las fichas
  // anteriores a este campo no lo tienen y no consumen cupo.
  const first = prev ? prev.first : TODAY;
  wordProgress[id] = {ease, interval, reps, due: dateKey(dueDate), at: Date.now(), ...(first ? {first} : {})};
  await saveWordProgress();
}

function isDueToday(id){
  const e = wordProgress[id];
  if(!e) return true;
  return e.due <= TODAY;
}

// Cuántas palabras nunca vistas quedan por presentar hoy: el cupo diario
// menos las que ya se vieron por primera vez hoy.
function newAllowance(){
  const seenToday = Object.values(wordProgress).filter(e=>e && e.first===TODAY).length;
  return Math.max(0, NEW_CARDS_PER_DAY - seenToday);
}

// Desglose del día: palabras por aprender vs palabras ya aprendidas que toca
// repasar. "Aprender" = las nunca vistas que entran en el cupo de hoy más las
// vistas que aún no se superan (marcadas "Otra vez"). Al calificarlas salen de
// la cuenta, así que el pendiente baja hasta cero.
function dueBreakdown(){
  const due = allCards().filter(c=>isDueToday(c.id));
  const review = due.filter(c=>wordProgress[c.id] && wordProgress[c.id].reps).length;
  const relearn = due.filter(c=>wordProgress[c.id] && !wordProgress[c.id].reps).length;
  const unseen = due.filter(c=>!wordProgress[c.id]).length;
  const learn = relearn + Math.min(newAllowance(), unseen);
  return {learn, review, total: learn+review, unseen};
}
function dueCountToday(){
  return dueBreakdown().total;
}

function intervalLabel(days){
  if(days<=0) return t('int.today');
  if(days===1) return t('int.day');
  if(days<30) return tf('int.days', {n: days});
  const months = Math.round(days/30);
  return tf(months===1 ? 'int.month' : 'int.months', {n: months});
}

/* Cuándo cuenta un día para la racha.
   - 'done': la sesión guiada de Hoy terminada (dailyLog[día]._ses) → día
             completo. Los días anteriores a la sesión guiada siguen contando
             como completos con las 3 esenciales de la rutina.
   - 'min':  el repaso de vocabulario del día (unos 5 minutos) → el día ya
             cuenta. Vale terminar la sesión o calificar REVIEW_MIN tarjetas,
             para que una cola larga tras varios días sin entrar no deje el
             día en cero.
   El repaso se anota en dailyLog[día] con claves que empiezan por "_", que
   las métricas de la rutina ignoran. */
const REVIEW_MIN = 10;
function reviewDone(log){
  return !!(log && (log._revDone || (log._rev || 0) >= REVIEW_MIN));
}
function dayStatus(key){
  const log = planState.dailyLog[key];
  if(!log) return 'none';
  // Día completo: sesión guiada terminada (o, en días antiguos, las 3 esenciales).
  if(log._ses || DAILIES.filter(d=>d.core).every(d=>log[d.id])) return 'done';
  // Cualquier tarea hecha, dentro o fuera de la app, mantiene la racha.
  const any = reviewDone(log) || log._l || log._r || log._g || log._n || log._wn || log._wr || log._w ||
    (log._b && Object.keys(log._b).length) || (log._h && Object.keys(log._h).length);
  return any ? 'min' : 'none';
}
function dayCounts(key){
  return dayStatus(key) !== 'none';
}
function logReview(sessionFinished){
  const log = planState.dailyLog[TODAY] || {};
  log._rev = (log._rev || 0) + 1;
  if(sessionFinished){ log._revDone = true; log.anki = true; }
  planState.dailyLog[TODAY] = log;
  savePlan();
}

/* ==================================================
   AUDIO
================================================== */
let speechRate = 1;
let enVoice = null;
// Voz inglesa del sistema: prefiere en-US de buena calidad (Samantha en
// iOS/macOS, "Google US English" en Chrome), luego cualquier en-US y, si no
// hay, cualquier en-*. Dentro de cada grupo, las voces locales primero: en iOS
// las "enhanced/premium" a veces no están descargadas y fallan en silencio.
function pickEnglishVoice(){
  const voices = speechSynthesis.getVoices();
  if(!voices.length) return;
  const lang = v=>String(v.lang || '').toLowerCase().replace('_','-');
  const en = voices.filter(v=>lang(v)==='en' || lang(v).startsWith('en-'));
  if(!en.length){
    const warn = document.getElementById('audio-warn');
    if(warn) warn.textContent = t('audio.noVoice');
    return;
  }
  const us = en.filter(v=>lang(v)==='en-us');
  enVoice = us.find(v=>/samantha/i.test(v.name))
    || us.find(v=>/google us english/i.test(v.name))
    || us.find(v=>v.localService)
    || us[0]
    || en.find(v=>v.localService)
    || en[0];
}
if('speechSynthesis' in window){
  pickEnglishVoice();
  speechSynthesis.onvoiceschanged = pickEnglishVoice;
  // No avisamos de forma proactiva: muchos navegadores cargan las voces tarde
  // y el aviso salía como falso positivo. Si un audio realmente no arranca,
  // noAudioFeedback() lo informa en el momento (ver speak()).
}
// El switch de silencio del iPhone corta el audio de speechSynthesis en
// Safari; mostramos un recordatorio fijo solo en iOS, donde eso aplica.
if(/iPhone|iPad|iPod/i.test(navigator.userAgent)){
  const iosHint = document.getElementById('ios-audio-hint');
  if(iosHint) iosHint.style.display = 'block';
}
function noAudioFeedback(){
  showToast(detectedInAppBrowser
    ? tf('audio.noPlayInApp', {app: detectedInAppBrowser})
    : t('audio.noPlay'));
}
// iOS Safari solo "desbloquea" el motor de voz si el primer speak() de la
// sesión ocurre dentro del primerísimo toque del usuario en la página.
// Sin este desbloqueo previo, speak() puede quedar mudo más adelante.
let speechUnlocked = false;
// Mismo desbloqueo para el <audio>: un wav mudo de 1 muestra dentro del primer gesto.
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function unlockClipPlayer(){
  // iOS desbloquea cada elemento por separado: hay que usar clipPlayer mismo.
  // Si el primer gesto ya fue un speak() con clip (src puesto), no se toca.
  if(clipPlayer.src) return;
  try{
    clipPlayer.src = SILENT_WAV;
    clipPlayer.muted = true;
    const p = clipPlayer.play();
    const unmute = ()=>{ clipPlayer.muted = false; };
    if(p && p.then) p.then(unmute, unmute); else unmute();
  }catch(e){}
}
function unlockSpeech(){
  if(speechUnlocked) return;
  speechUnlocked = true;
  unlockClipPlayer();
  if(!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}
document.addEventListener('touchstart', unlockSpeech, {once:true, passive:true});
document.addEventListener('click', unlockSpeech, {once:true});

/* ---- Audio pregenerado (ElevenLabs) ----------------------------------
   audio/en/manifest.json mapea el texto normalizado → mp3. Si el texto no
   está (p. ej. palabras que agrega el usuario) o el mp3 falla, se usa la voz
   del navegador como antes. Los mp3 se cachean bajo demanda en sw.js.
   audioKey() se reutiliza tal cual en scripts/ para generar el manifest. */
// Nombre inglés de cada letra, escrito como se lee: una "a" suelta la voz la
// leería como el artículo. El abecedario suena (y se busca en el manifest) con
// este nombre; scripts/ lo reutiliza para generar el audio.
function letterSay(l){
  const names = {a:'ay', b:'bee', c:'see', d:'dee', e:'ee', f:'eff', g:'jee', h:'aitch', i:'eye', j:'jay', k:'kay', l:'el', m:'em',
    n:'en', o:'oh', p:'pee', q:'cue', r:'are', s:'ess', t:'tee', u:'you', v:'vee', w:'double you', x:'ex', y:'why', z:'zee'};
  return names[String(l).toLowerCase()] || String(l);
}
function audioKey(text){
  return String(text).normalize('NFC').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}
let audioManifest = {};
fetch('audio/en/manifest.json').then(r=>r.ok ? r.json() : {}).then(m=>{ audioManifest = m || {}; }).catch(()=>{});

// Un único elemento <audio> reutilizado: una vez desbloqueado en un gesto del
// usuario (iOS), puede reproducir cualquier clip posterior.
const clipPlayer = new Audio();
clipPlayer.preload = 'auto';
function stopSpeech(){ if('speechSynthesis' in window) speechSynthesis.cancel(); }

function speakWithBrowserVoice(text, rate){
  if(!('speechSynthesis' in window)){ showToast(t('audio.noSupport')); return; }
  // cancel() + speak() se disparan en el mismo tick del click a propósito:
  // iOS Safari exige que la llamada quede dentro del gesto síncrono del
  // usuario, así que no hay que meter un setTimeout entre medio.
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  if(enVoice) u.voice = enVoice;
  u.rate = rate !== undefined ? rate : speechRate;
  let started = false;
  u.onstart = ()=>{ started = true; };
  u.onerror = noAudioFeedback;
  speechSynthesis.speak(u);
  setTimeout(()=>{ if(!started) noAudioFeedback(); }, 1200);
}

function speak(text, rate){
  const r = rate !== undefined ? rate : speechRate;
  const file = audioManifest[audioKey(text)];
  if(!file){ clipPlayer.pause(); speakWithBrowserVoice(text, r); return; }
  // src, playbackRate y play() van en el mismo tick del click (gesto de iOS).
  stopSpeech();
  clipPlayer.muted = false;
  clipPlayer.src = 'audio/en/' + file;
  clipPlayer.defaultPlaybackRate = r;
  clipPlayer.playbackRate = r;
  const fallback = ()=>{ if(clipPlayer.dataset.cur === file){ delete clipPlayer.dataset.cur; speakWithBrowserVoice(text, r); } };
  clipPlayer.dataset.cur = file;
  clipPlayer.onerror = fallback;
  const p = clipPlayer.play();
  if(p && p.catch) p.catch(e=>{
    if(e && e.name === 'AbortError') return; // otro clip lo interrumpió
    if(e && e.name === 'NotAllowedError'){ noAudioFeedback(); return; }
    fallback();
  });
}
const SPEAKER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5.5L6.5 9H3.5v6h3L11 18.5v-13z" fill="currentColor" stroke="none"/><path d="M15 9.3a4 4 0 010 5.4M17.8 6.8a8 8 0 010 10.4"/></svg>';

/* ==================================================
   RECOMPENSAS — animaciones al lograr algo (ver js/fx.js)
================================================== */
// Tras repintar una lista, anima la fila que se acaba de marcar.
function rewardCheck(selector){
  const row = document.querySelector(selector);
  if(!row) return;
  row.classList.add('just-checked');
  FX.burst(row.querySelector('.cbox'));
  FX.buzz(12);
}
// El día acaba de subir de nivel (nada → cuenta → completo): se celebra.
const DAY_RANK = {none:0, min:1, done:2};
function celebrateDay(before){
  const after = dayStatus(TODAY);
  if(DAY_RANK[after] <= DAY_RANK[before]) return;
  FX.pop(document.getElementById('hoy-streak'), 'fx-bump');
  FX.pop(document.querySelector('.wd.today .wd-dot'));
  if(after==='done'){ FX.celebrate(); FX.buzz([18, 50, 28]); }
  else { FX.confetti(document.querySelector('.view.active .streak-card')); FX.buzz(18); }
}
// Fin de una ronda de práctica: confeti según el resultado.
function celebrateRound(score, total){
  if(!total) return;
  if(score===total){ FX.celebrate(); FX.buzz([18, 50, 28]); }
  else if(score/total >= 0.7) FX.confetti();
}

/* ==================================================
   HOY: la clase del día
   Hoy es la clase del día, como con un profesor: calentamiento, lo nuevo,
   práctica y palabras (el NÚCLEO: hace que el día cuente y avance el
   Camino), y debajo sus deberes fuera de la app. Cada paso se puede hacer
   suelto o todos seguidos con "Empezar la clase"; nada caduca. Con "Tengo
   más tiempo" se suman, escalón a escalón: repaso de la noche, bloques de
   inmersión (js/immersion.js) y, en días largos, adelantar la clase de mañana.

   Marcas en dailyLog[día] (con "_": no cuentan como tareas en las métricas):
     _t   escalón de tiempo (15/30/60/120)   _short versión corta del núcleo
     _wn/_wr palabras nuevas / repaso hechos  _w  palabras de la versión corta
     _wx  tanda extra de palabras nuevas      _gs [aciertos,total] del ejercicio
     _r   calentamiento hecho                 _h  {posClase: minutos} deberes
     _n   repaso de la noche                  _m  misión semanal (días antiguos)
     _adv sesión del Camino adelantada; _l2/_g2 su lección y su ejercicio
     _b   {idBloque: minutos} bloques hechos  _bs {hueco: idBloque}
     _sw  {hueco: n} veces que se pidió cambiar   _x bloques añadidos a mano
================================================== */
const TIERS = [15, 30, 60, 120];
function todayLog(){ return planState.dailyLog[TODAY] || {}; }
function patchToday(fn){
  const log = planState.dailyLog[TODAY] || {};
  fn(log);
  planState.dailyLog[TODAY] = log;
  savePlan();
  return log;
}
// Tiempo del día: cada día empieza con la clase y sus deberes; "Tengo más
// tiempo" sube un escalón y suma actividades opcionales.
function dayTier(){ return todayLog()._t || TIERS[0]; }
function setTier(v){ patchToday(log=>{ log._t = v; }); }
function dayNumber(){ return Math.floor(dayStart().getTime() / 864e5); }
function rotate(arr, n){ if(!arr.length) return arr; const k = ((n % arr.length) + arr.length) % arr.length; return arr.slice(k).concat(arr.slice(0, k)); }

/* ---------- Inmersión: recursos y bloques ---------- */
const resById = Object.fromEntries(RESOURCES.map(r=>[r.id, r]));
const blockById = Object.fromEntries(BLOCKS.map(b=>[b.id, b]));
// Fase del Camino en la que va el usuario: decide qué recursos son de su nivel.
function pathLevel(){
  const here = pathAt(sessionsDone());
  return here ? Math.min(2, Math.max(0, PHASES.indexOf(here.unit.ph))) : 2;
}
function fitsLevel(x, lvl){ return (x.from || 0) <= lvl && (x.to == null ? 9 : x.to) >= lvl; }
function resUrl(r){ return r.url || (r.q ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(r.q) : ''); }
function resChip(r){
  const url = resUrl(r), label = esc(L(r.name)) + (r.by ? ' · ' + esc(r.by) : '');
  return url ? '<a class="res-chip" href="'+esc(url)+'" target="_blank" rel="noopener">'+label+'</a>'
             : '<span class="res-chip plain">'+label+'</span>';
}

// Práctica por competencia en los 7 días anteriores a hoy (hoy no cuenta,
// para que la propuesta del día no cambie mientras se van marcando cosas).
let needCache = null;
function pillarNeed(){
  if(needCache && needCache.day === TODAY) return needCache.per;
  const per = {CO:0, CE:0, PO:0, PE:0};
  const now = new Date();
  for(let i=1;i<=7;i++) countDay(planState.dailyLog[dateKey(addDays(now, -i))], (p)=>{ per[p]++; });
  needCache = {day:TODAY, per};
  return per;
}
function kindsByNeed(kinds){
  const per = pillarNeed();
  return [...kinds].sort((a,b)=>per[BLOCK_KINDS[a].pillar] - per[BLOCK_KINDS[b].pillar]);
}
// Huecos de inmersión del día según el tiempo elegido. Con 1 h: algo para
// entender y algo para producir, empezando por la competencia más floja.
// Con 2 h o más: además la otra forma de producir, algo para ver y música.
const EXTRA_KINDS = ['leer','escuchar','ver','hablar','musica','escribir'];
function daySlots(){
  const tier = dayTier(), log = todayLog(), slots = [];
  if(tier >= 30) slots.push({slot:'m', kinds:['musica']});
  if(tier >= 60){
    slots.push({slot:'a', kinds:kindsByNeed(['escuchar','leer'])});
    slots.push({slot:'b', kinds:kindsByNeed(['escribir','hablar'])});
  }
  if(tier >= 120){
    slots.push({slot:'c', kinds:kindsByNeed(['escribir','hablar']).reverse()});
    slots.push({slot:'d', kinds:['ver']});
    if(!slots.some(s=>s.slot==='m')) slots.push({slot:'e', kinds:['musica']});
  }
  for(let i=0;i<(log._x || 0);i++) slots.push({slot:'x'+i, kinds:[EXTRA_KINDS[(i + dayNumber()) % EXTRA_KINDS.length]]});
  return slots;
}
// Qué bloque ocupa cada hueco: el ya marcado, o el que toca hoy (rota con
// los días; "cambiar" salta al siguiente candidato). Sin repetir bloque.
function dayBlocks(){
  const log = todayLog(), lvl = pathLevel(), used = new Set(), out = [];
  const frozen = log._bs || {}, sw = log._sw || {}, slots = daySlots();
  slots.forEach(s=>{ if(frozen[s.slot] && blockById[frozen[s.slot]]) used.add(frozen[s.slot]); });
  slots.forEach((s, si)=>{
    let block = blockById[frozen[s.slot]];
    if(!block){
      let cands = [];
      s.kinds.forEach(k=>{ cands = cands.concat(rotate(BLOCKS.filter(b=>b.kind===k && fitsLevel(b, lvl)), dayNumber() + si)); });
      const free = cands.filter(b=>!used.has(b.id));
      const list = free.length ? free : cands;
      block = list[(sw[s.slot] || 0) % (list.length || 1)];
    }
    if(!block) return;
    used.add(block.id);
    out.push({slot:s.slot, block, done: frozen[s.slot]===block.id && !!log._b && log._b[block.id] != null});
  });
  return out;
}
function toggleBlock(slot, id){
  const block = blockById[id];
  if(!block) return false;
  let nowDone = false;
  patchToday(log=>{
    log._b = log._b || {}; log._bs = log._bs || {};
    if(log._bs[slot]===id && log._b[id] != null){ delete log._b[id]; delete log._bs[slot]; }
    else { log._b[id] = block.mins; log._bs[slot] = id; nowDone = true; }
  });
  return nowDone;
}

/* ---------- Minutos en inglés ----------
   Dentro de la app se estiman por tarea hecha; fuera, lo que dice el bloque. */
function dayMinutes(log){
  if(!log) return 0;
  let m = Math.round((log._rev || 0) * 0.3);
  if(log._l) m += 4;
  if(log._r) m += 2;
  if(log._g) m += log._g==='shadow' ? 4 : 3;
  if(log._n) m += 2;
  if(log._adv) m += 8;
  Object.values(log._b || {}).forEach(v=>{ m += (+v || 0); });
  Object.values(log._h || {}).forEach(v=>{ m += (+v || 0); });
  return m;
}
function weekMinutes(){   // de lunes a hoy
  const now = dayStart(), dow = (now.getDay() + 6) % 7;
  let m = 0;
  for(let i=0;i<=dow;i++) m += dayMinutes(planState.dailyLog[dateKey(addDays(now, -i))]);
  return m;
}
function fmtMins(m){
  if(m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  return h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : '');
}

function renderHeatmap(){
  const hm = document.getElementById('heatmap');
  hm.innerHTML = '';
  const now = new Date();
  for(let i=27;i>=0;i--){
    const d = new Date(now); d.setDate(now.getDate()-i);
    const key = dateKey(d);
    const st = dayStatus(key);
    const cell = document.createElement('div');
    cell.className = 'hm-cell' + (st==='done'?' done': st==='min'?' min':'') + (key===TODAY?' today':'');
    cell.title = key;
    hm.appendChild(cell);
  }
}

/* Racha con perdón: un día suelto sin estudiar no la rompe, como mucho una
   vez cada 7 días y solo si el día anterior sí contó. El día perdonado no
   suma; simplemente no corta. Devuelve la racha y los días perdonados. */
const STREAK_GRACE_EVERY = 7;
function streakInfo(){
  const saved = new Set();
  const now = new Date();
  let streak = 0, lastSave = -99;
  for(let i = dayCounts(TODAY) ? 0 : 1; i<3650; i++){
    const key = dateKey(addDays(now, -i));
    if(dayCounts(key)){ streak++; continue; }
    if(i - lastSave >= STREAK_GRACE_EVERY && dayCounts(dateKey(addDays(now, -(i+1))))){
      saved.add(key); lastSave = i; continue;
    }
    break;
  }
  return {streak, saved};
}
function renderTopStats(){
  const todayStatus = dayStatus(TODAY);
  const {streak, saved} = streakInfo();
  document.getElementById('hoy-streak').textContent = streak;
  document.getElementById('streak-label').textContent = t(streak===1 ? 'streak.one' : 'streak.many');
  const yesterdaySaved = saved.has(dateKey(addDays(new Date(), -1)));
  const subKey = todayStatus==='done' ? 'streak.full' : todayStatus==='min' ? 'streak.done'
    : yesterdaySaved ? 'streak.saved' : 'streak.pending';
  document.getElementById('streak-sub').textContent = t(subKey);
  document.getElementById('eb-streak').textContent = streak;
  document.getElementById('stat-days').textContent =
    Object.keys(planState.dailyLog).filter(dayCounts).length;

  document.getElementById('stat-plan').textContent = Math.min(100, Math.round(sessionsDone()/PATH_TOTAL*100))+'%';
  renderWeekStrip();
}

/* Los últimos 7 días de un vistazo, junto a la racha */
function renderWeekStrip(){
  const fmt = new Intl.DateTimeFormat(LANG==='es' ? 'es-ES' : 'en-US', {weekday:'narrow'});
  const now = new Date();
  const {saved} = streakInfo();
  let html = '';
  for(let i=6;i>=0;i--){
    const d = new Date(now); d.setDate(now.getDate()-i);
    const key = dateKey(d);
    const st = dayStatus(key);
    html += '<div class="wd'+(st==='done'?' done': st==='min'?' min':'')+(saved.has(key)?' saved':'')+(key===TODAY?' today':'')+'">' +
      '<span class="wd-dot"></span><span class="wd-l">'+fmt.format(d).toUpperCase()+'</span></div>';
  }
  document.getElementById('week-strip').innerHTML = html;
}

/* Últimos 7 días: conteo por pilar y por input/output */
// Qué competencia trabaja cada ejercicio de la sesión (shadowing ya marca su tarea).
const SESSION_PILLAR = {quiz:['CE','in'], dictee:['CO','in'], conj:['PE','out'], builder:['PE','out']};
function last7Counts(){
  const perPillar = {CO:0, CE:0, PO:0, PE:0};
  let input=0, output=0;
  const now = new Date();
  const add = (p, io)=>{ perPillar[p]++; if(io==='in') input++; else output++; };
  for(let i=0;i<7;i++){
    const d = new Date(now); d.setDate(now.getDate()-i);
    countDay(planState.dailyLog[dateKey(d)], add);
  }
  return {perPillar, input, output};
}
// Lo que un día aporta a cada competencia: tareas marcadas, lo hecho dentro
// de la app y los bloques de inmersión de fuera.
function countDay(log, add){
  if(!log) return;
  Object.keys(log).forEach(id=>{
    const def = log[id] && dailyById[id];
    if(def) add(def.pillar, def.io);
  });
  if(log._l) add('CE', 'in');            // lección: leer y entender
  if(log._l2) add('CE', 'in');
  if(log._r) add('PE', 'out');           // repaso relámpago: producir de memoria
  if(log._n) add('PE', 'out');
  [log._g, log._g2].forEach(k=>{ const g = SESSION_PILLAR[k]; if(g) add(g[0], g[1]); });
  Object.keys(log._b || {}).forEach(id=>{
    const k = blockById[id] && BLOCK_KINDS[blockById[id].kind];
    if(k) add(k.pillar, k.io);
  });
  Object.keys(log._h || {}).forEach(pos=>{   // deberes de la clase
    const c = classAt(+pos);
    if(c && c.hw) add(c.hw.p, PILLAR_IO[c.hw.p]);
  });
}

function renderPillars(){
  const {perPillar} = last7Counts();
  const max = Math.max(7, ...Object.values(perPillar));
  const wrap = document.getElementById('pillars');
  wrap.innerHTML = '';
  // Ordenar: el más bajo primero (atacar debilidades)
  const sorted = [...PILLARS].sort((a,b)=>perPillar[a.id]-perPillar[b.id]);
  sorted.forEach((p,idx)=>{
    const count = perPillar[p.id];
    const row = document.createElement('div');
    row.className='pillar-row';
    row.innerHTML =
      '<div class="pillar-top"><span class="pillar-label"><i style="background:'+p.color+'"></i>'+L(p.name)+'</span>' +
      (idx===0 ? '<span class="weak">'+t('pillars.weak')+'</span>':'') +
      '<span class="pillar-count">'+count+'</span></div>' +
      '<div class="bar"><div style="background:'+p.color+';width:'+Math.round(count/max*100)+'%"></div></div>';
    wrap.appendChild(row);
  });
}

function renderIO(){
  const {input, output} = last7Counts();
  const total = input + output;
  const inPct = total ? Math.round(input/total*100) : 50;
  const outPct = 100 - inPct;
  document.getElementById('io-meter').innerHTML =
    '<div class="io-in" style="width:'+inPct+'%"></div><div class="io-out" style="width:'+outPct+'%"></div>';
  document.getElementById('io-in-pct').textContent = total ? inPct+'%' : '—';
  document.getElementById('io-out-pct').textContent = total ? outPct+'%' : '—';
  const tip = document.getElementById('io-tip');
  if(!total){
    tip.className='io-tip warn';
    tip.textContent = t('io.tipNone');
  } else if(outPct < 30){
    tip.className='io-tip warn';
    tip.textContent = tf('io.tipWarn', {pct: outPct});
  } else {
    tip.className='io-tip ok';
    tip.textContent = t('io.tipOk');
  }
}

function renderCountdown(){
  document.getElementById('exam-date').value = planState.examDate || '';
  document.getElementById('exam-place').value = planState.examPlace || '';
  // Sin fecha configurada no hay cuenta regresiva: se ocultan el contador de la
  // tarjeta del examen, el de Progreso y la mención en Hoy.
  const hasDate = !!planState.examDate;
  const countWrap = document.getElementById('exam-count-wrap');
  const hoyExam = document.getElementById('hoy-exam');
  document.getElementById('stat-exam').style.display = hasDate ? '' : 'none';
  countWrap.style.display = hasDate ? '' : 'none';
  hoyExam.textContent = '';
  if(!hasDate) return;
  const target = new Date(planState.examDate + 'T00:00:00');
  const now = new Date(); now.setHours(0,0,0,0);
  const days = Math.round((target - now)/86400000);
  const txt = isNaN(days) ? '–' : (days > 0 ? days : (days===0 ? t('exam.today') : t('exam.done')));
  document.getElementById('eb-days').textContent = txt;
  document.getElementById('exam-count').textContent = txt;
  // "días restantes" solo acompaña a un número
  const numeric = !isNaN(days) && days > 0;
  countWrap.classList.toggle('no-unit', !numeric);
  document.getElementById('stat-exam').classList.toggle('no-unit', !numeric);
  if(!isNaN(days) && days >= 0){
    hoyExam.textContent = ' · ' + (days===0 ? t('exam.isToday') : days===1 ? t('exam.inOne') : tf('exam.inDays', {n:days}));
  }
}

function renderTodayLabel(){
  const d = new Date();
  const label = new Intl.DateTimeFormat(LANG==='es' ? 'es-ES' : 'en-US',
    {weekday:'long', day:'numeric', month:'long'}).format(d);
  document.getElementById('today-label').textContent = label.charAt(0).toUpperCase()+label.slice(1);
  const h = d.getHours();
  const salut = h<12 ? 'Good morning' : h<19 ? 'Good afternoon' : 'Good evening';
  document.getElementById('greeting').textContent = salut + (userFirstName ? ', '+userFirstName : '') + '.';
}

/* ==================================================
   PLAN
================================================== */
/* ==================================================
   BÁSICOS
================================================== */
function speakBtnHtml(){ return '<button class="speak-btn small basic-say" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button>'; }
const CHEV_SVG = '<svg class="chev" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M4 2l4 4-4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// Tabla de un verbo en presente (para be / have), con audio por fila.
function presentTable(inf){
  const v = VERBS.find(x=>x.inf===inf);
  if(!v) return '';
  const rows = v.forms.present.map((f,i)=>{
    const disp = conjDisplay(i, f);
    return '<div class="conj-cell" data-say="'+conjSay(i, f)+'"><span class="cc-fr">'+disp+'</span>'+speakBtnHtml()+'</div>';
  }).join('');
  return '<div class="conj-table-title">'+v.inf+' <span>('+L(v.es)+')</span></div><div class="conj-table">'+rows+'</div>';
}

/* Básicos es un índice de temas plegables: se ve de un vistazo qué hay y se
   abre solo lo que se quiere estudiar. Los temas abiertos se recuerdan al
   volver a pintar (p. ej. al cambiar de idioma). */
const openTopics = new Set();
let topicCounter = 0;
function topic(key, body){
  topicCounter++;
  return '<details class="topic" data-topic="'+key+'"'+(openTopics.has(key)?' open':'')+'>' +
    '<summary><span class="topic-n">'+topicCounter+'</span><span class="topic-t">'+t('b.'+key+'.title')+'</span>'+CHEV_SVG+'</summary>' +
    '<div class="topic-body"><p class="topic-sub">'+t('b.'+key+'.sub')+'</p>'+body+'</div></details>';
}
function topicGroup(labelKey, topics){
  return '<div class="group-label">'+t(labelKey)+'</div><div class="panel list-panel">'+topics+'</div>';
}

function grammarBodies(){
  const pron = PRONOUNS_INFO.map(p=>
    '<div class="gram-row" data-say="'+p.fr.replace(/ \/ .*/,'')+'"><span class="gram-fr">'+p.fr+'</span><span class="gram-es">'+EN(p.en,p.es)+'</span>'+speakBtnHtml()+'</div>'
  ).join('');

  const arts = ARTICLES.map(a=>
    '<div class="gram-row" data-say="'+L(a.ex).split('—')[0].trim()+'"><span class="gram-fr">'+a.fr+'</span>'+
    '<span class="gram-es">'+EN(a.en,a.es)+'<span class="gram-ex">'+L(a.ex)+'</span></span>'+speakBtnHtml()+'</div>'
  ).join('');

  const tenses = CONJ_TENSES.map(tn=>
    '<div class="tense-row"><div class="tense-name">'+tn.name+'</div>'+
    '<div class="tense-use">'+L(tn.use)+'</div>'+
    '<div class="tense-how">'+L(tn.how)+'</div></div>'
  ).join('');

  return {
    pron:'<div class="gram-list">'+pron+'</div>',
    art:'<div class="gram-list">'+arts+'</div>',
    verb:presentTable('be')+presentTable('have'),
    tense:tenses
  };
}
function grammarTopics(){
  const G = grammarBodies();
  return topic('pron', G.pron) + topic('art', G.art) + topic('verb', G.verb) + topic('tense', G.tense);
}

function bindSay(root){
  root.querySelectorAll('[data-say]').forEach(el=>{
    el.addEventListener('click', (e)=>{
      e.stopPropagation();
      speak(el.dataset.say);
    });
  });
}

let activeImagier = IMAGIER[0].id;
function renderImagier(){
  const root = document.getElementById('imagier-body');
  if(!root) return;
  const cat = IMAGIER.find(c=>c.id===activeImagier) || IMAGIER[0];

  const chips = IMAGIER.map(c=>
    '<button class="pill" data-cat="'+c.id+'" aria-pressed="'+(c.id===cat.id)+'">'+
    '<span class="dot" style="background:'+c.color+'"></span>'+L(c.name)+'</button>'
  ).join('');

  const cards = cat.words.map(w=>{
    const say = w.fr.replace(/"/g,'&quot;');
    if(cat.isColor){
      return '<button class="imagier-card im-color" data-say="'+say+'">'+
        '<span class="im-swatch" style="background:'+w.hex+'"></span>'+
        '<span class="im-fr">'+w.fr+'</span>'+
        '<span class="im-pron">'+w.pron+'</span>'+
        '<span class="im-es">'+EN(w.en,w.es)+'</span></button>';
    }
    return '<button class="imagier-card" data-say="'+say+'">'+
      '<span class="im-say">'+SPEAKER_SVG+'</span>'+
      '<span class="im-fr">'+w.fr+'</span>'+
      '<span class="im-pron">'+w.pron+'</span>'+
      '<span class="im-es">'+EN(w.en,w.es)+'</span></button>';
  }).join('');

  root.innerHTML = '<div class="chips">'+chips+'</div>' +
    '<div class="imagier-grid'+(cat.isColor?' im-color-grid':'')+'">'+cards+'</div>';

  root.querySelectorAll('[data-cat]').forEach(b=>{
    b.addEventListener('click', ()=>{ activeImagier = b.dataset.cat; renderImagier(); });
  });
  bindSay(root);
}

function basicBodies(){
  const alphabet = ALPHABET.map(a=>
    '<button class="abc-cell" data-say="'+letterSay(a.l)+'"><span class="abc-l">'+a.l+'</span><span class="abc-p">'+a.p+'</span></button>'
  ).join('');

  const accents = ACCENTS.map(a=>
    '<div class="basic-row"><div class="basic-sym">'+a.sym+'</div>'+
    '<div class="basic-txt"><div class="basic-t">'+a.name+'</div>'+
    '<div class="basic-d">'+L(a.desc)+'</div>'+
    '<div class="basic-ex" data-say="'+L(a.ex).split(',')[0].replace(/\s*\(.*?\)/g,'').trim()+'">'+L(a.ex)+' '+speakBtnHtml()+'</div></div></div>'
  ).join('');

  const sounds = NEW_SOUNDS.map(s=>
    '<div class="basic-row"><div class="basic-txt"><div class="basic-t" data-say="'+s.say+'">'+L(s.t)+' '+speakBtnHtml()+'</div>'+
    '<div class="basic-d">'+L(s.desc)+'</div>'+
    '<div class="basic-ex" data-say="'+(s.exSay||s.ex)+'">'+t('b.snd.ex')+s.ex+' '+speakBtnHtml()+'</div></div></div>'
  ).join('');

  const liaisons = LIAISONS.map(l=>
    '<div class="basic-line" data-say="'+l.fr+'"><b>'+l.fr+'</b> '+speakBtnHtml()+'<span class="basic-note">'+L(l.note)+'</span></div>'
  ).join('');

  const questions = BASIC_QUESTIONS.map(q=>
    '<div class="basic-q" data-say="'+q.fr.replace(/"/g,'&quot;')+'"><div class="bq-fr">'+q.fr+' '+speakBtnHtml()+'</div><div class="bq-es">'+EN(q.en,q.es)+'</div></div>'
  ).join('');

  // Contracciones: la forma larga, la corta y su audio (el mismo diseño que tenía la rejilla).
  const contr = [['I am', 'I’m'], ['do not', 'don’t'], ['it is', 'it’s'], ['you are', 'you’re']];
  const elision =
    '<p class="basic-prose">'+t('b.eli.prose')+'</p>'+
    '<div class="elision-grid">'+
      contr.map(c=>'<div class="eli"><span class="eli-bad eli-long">'+c[0]+'</span><span class="eli-arrow">→</span><span class="eli-good" data-say="'+c[1]+'">'+c[1]+' '+speakBtnHtml()+'</span></div>').join('')+
    '</div>';

  return {abc:'<div class="abc-grid">'+alphabet+'</div>', eli:elision, acc:accents, snd:sounds, lia:liaisons, q:questions};
}
function renderBasicos(){
  const root = document.getElementById('basicos-body');
  if(!root) return;
  topicCounter = 0;
  const B = basicBodies();
  root.innerHTML =
    topicGroup('b.group.sound',
      topic('snd', B.snd) + topic('abc', B.abc) + topic('acc', B.acc) + topic('lia', B.lia) + topic('eli', B.eli)) +
    topicGroup('b.group.gram', grammarTopics()) +
    topicGroup('b.group.talk', topic('q', B.q));

  root.querySelectorAll('details.topic').forEach(det=>{
    det.addEventListener('toggle', ()=>{
      if(det.open) openTopics.add(det.dataset.topic); else openTopics.delete(det.dataset.topic);
    });
  });
  bindSay(root);
}

/* --- El plan en el calendario ---
   Con la fecha de inicio (planState.startDate) cada bloque tiene sus fechas y
   la app sabe cuál toca ahora. En los 60 días previos al examen manda el
   "modo examen", que se cuenta hacia atrás desde la fecha del examen. */
function dayStart(key){ const d = key ? new Date(key+'T00:00:00') : new Date(); d.setHours(0,0,0,0); return d; }
function addDays(d, n){ const x = new Date(d); x.setDate(x.getDate()+n); return x; }

// Fechas [desde, hasta] de un bloque, o null si falta la fecha de la que depende.
function blockDates(w){
  if(w.span && planState.startDate){
    const start = dayStart(planState.startDate);
    if(!isNaN(start)) return [addDays(start, (w.span[0]-1)*7), addDays(start, w.span[1]*7-1)];
  }
  if(w.daysLeft && planState.examDate){
    const exam = dayStart(planState.examDate);
    if(!isNaN(exam)) return [addDays(exam, -w.daysLeft[0]), addDays(exam, -w.daysLeft[1])];
  }
  return null;
}
function blockDatesLabel(w){
  const r = blockDates(w);
  if(!r) return '';
  const fmt = new Intl.DateTimeFormat(LANG==='es' ? 'es-ES' : 'en-US', {day:'numeric', month:'short'});
  return fmt.format(r[0]) + ' – ' + fmt.format(r[1]);
}
function blockProgress(w){
  const total = w.tasks.length;
  const done = w.tasks.filter((_,i)=> planState.tasks[w.id+'-'+i]).length;
  return {done, total};
}

/* ==================================================
   EL CAMINO
   Una clase al día, numerada. Se avanza por clases dadas, no por calendario:
   si un día no se estudia, al siguiente sigue la misma clase. Las semanas
   del plan son los temas (unidades); las fases, los módulos. Cada tema
   trae 5 clases por semana de plan y cierra con un control.
   Qué lección, objetivo y deberes trae cada clase: js/classes.js.
   El "modo examen" queda aparte: va por fecha de examen y solo tiene tareas.
================================================== */
const SESSIONS_PER_WEEK = 5;
function lessonTitle(key){ return LESSONS[key] ? P(LESSONS[key].t) : t('b.'+key+'.title'); }
const PATH_UNITS = [];
PHASES.forEach(ph=>ph.weeks.forEach(w=>{
  if(!w.span) return;
  const prev = PATH_UNITS[PATH_UNITS.length-1];
  const x = PATH_EXTRA[w.id] || {};
  PATH_UNITS.push({w, ph, n:(w.span[1]-w.span[0]+1)*SESSIONS_PER_WEEK,
    start: prev ? prev.start+prev.n : 0, lessons:x.lessons||[], games:x.games||null, cls:CLASSES[w.id]||[]});
}));
const PATH_TOTAL = PATH_UNITS.reduce((a,u)=>a+u.n, 0);
const unitByWeek = Object.fromEntries(PATH_UNITS.map(u=>[u.w.id,u]));
// Módulos = fases con temas del Camino (sin el modo examen).
const PATH_MODULES = PHASES.filter(ph=>ph.weeks.some(w=>w.span)).map((ph, k)=>{
  const units = PATH_UNITS.filter(u=>u.ph===ph);
  return {ph, no:k+1, units, start:units[0].start, n:units.reduce((a,u)=>a+u.n, 0)};
});
function moduleOf(pos){ return PATH_MODULES.find(m=>pos < m.start+m.n) || null; }
// "Semana 1 · El sonido" → "El sonido"; "Semanas 1–4 · el oído primero" → "el oído primero".
function afterDot(s){ const i = s.lastIndexOf(' · '); return i >= 0 ? s.slice(i+3) : s; }
const PILLAR_IO = {CO:'in', CE:'in', PO:'out', PE:'out'};

/* La clase en la posición `pos` (0 = clase 1): qué trae y cómo se llama.
   kind: 'lesson' (lección nueva), 'practice' (repaso y práctica) o 'test'
   (el control que cierra el tema). */
function classAt(pos){
  const at = pathAt(pos);
  if(!at) return null;
  const u = at.unit, c = u.cls[at.i] || {};
  const lesson = u.lessons[at.i] || null, test = at.i === u.n-1;
  return {pos, n:pos+1, unit:u, i:at.i, lesson, kind: lesson ? 'lesson' : test ? 'test' : 'practice',
    title: c.t ? P(c.t) : lesson ? lessonTitle(lesson) : t('cls.practice'),
    goal: c.g ? P(c.g) : '',
    hw: c.hw ? {text:P(c.hw), mins:c.m || 10, p:c.p || 'CO', res:c.r || []} : null};
}
// La clase de hoy: la siguiente a las ya dadas antes de hoy (fija durante el día).
function todayClass(){ return classAt(pathSteps(TODAY)); }
// Lecciones activas de las clases anteriores a `pos`, en orden.
function lessonsBefore(pos){
  const seen = [];
  PATH_UNITS.forEach(u=>u.lessons.forEach((k,i)=>{ if(k && LESSONS[k] && u.start+i < pos) seen.push(k); }));
  return seen;
}

/* ---------- Deberes ----------
   Uno por clase, fuera de la app. planState.hw[pos] = día en que se hizo;
   ese día lleva _h[pos] = minutos (cuentan para la racha, los minutos y la
   competencia de los deberes en Progreso). En Hoy salen los de la clase de
   hoy y, si quedaron sin hacer, solo los de la clase anterior. */
function hwDone(pos){ return !!(planState.hw && planState.hw[pos]); }
function toggleHw(pos){
  const c = classAt(pos);
  if(!c || !c.hw) return false;
  planState.hw = planState.hw || {};
  const day = planState.hw[pos];
  if(day){
    delete planState.hw[pos];
    const log = planState.dailyLog[day];
    if(log && log._h){ delete log._h[pos]; if(!Object.keys(log._h).length) delete log._h; }
    savePlan();
    return false;
  }
  planState.hw[pos] = TODAY;
  patchToday(log=>{ log._h = log._h || {}; log._h[pos] = c.hw.mins; });
  return true;
}
function hwToday(){
  const base = pathSteps(TODAY), out = [];
  const c = classAt(base);
  if(c && c.hw) out.push({c, done:hwDone(c.pos)});
  const prev = base > 0 ? classAt(base-1) : null;
  if(prev && prev.hw && (!hwDone(prev.pos) || planState.hw[prev.pos]===TODAY)) out.push({c:prev, done:hwDone(prev.pos), late:true});
  return out;
}

/* Pasos del Camino dados. Un día da su paso cuando se hace lo propio de ese
   paso, aunque no se termine el núcleo entero:
   - paso con lección: al ver esa lección (_l);
   - último paso de la unidad: al hacer el mini-test (_g);
   - paso sin lección: con el repaso relámpago o el ejercicio (_r / _g).
   El núcleo completo (_ses) también lo da, como antes. Una sesión adelantada
   (_adv) suma uno más. Antes solo contaba _ses: quien veía la lección pero no
   terminaba las palabras volvía a tener la misma lección al día siguiente.
   `until` (clave de día) cuenta solo los días anteriores. */
function pathSteps(until){
  let pos = 0;
  Object.keys(planState.dailyLog).sort().forEach(day=>{
    if(until && day >= until) return;
    const log = planState.dailyLog[day];
    if(!log) return;
    if(dayGivesStep(log, pos)) pos++;
    if(log._adv) pos++;
  });
  return pos;
}
function dayGivesStep(log, pos){
  if(log._ses) return true;
  const at = pathAt(pos);
  if(!at) return false;
  const key = at.unit.lessons[at.i];
  if(key) return log._l === key;
  if(at.i === at.unit.n-1) return !!log._g;
  return !!(log._r || log._g);
}
function sessionsDone(){ return pathSteps(); }
// Unidad y paso que corresponden a la posición `pos` (0 = primera sesión).
function pathAt(pos){
  const unit = PATH_UNITS.find(u=>pos < u.start+u.n);
  return unit ? {unit, i: pos-unit.start} : null;
}
// La sesión de hoy: la siguiente a las ya terminadas (sin contar la de hoy).
function pathToday(){
  const log = planState.dailyLog[TODAY] || {};
  return pathAt(pathSteps(TODAY));
}
function unitDone(u){ return Math.max(0, Math.min(u.n, sessionsDone() - u.start)); }
function examCurrent(w){
  const r = blockDates(w), today = dayStart();
  return !!(w.daysLeft && r && today >= r[0] && today <= r[1]);
}
// Temas y clases abiertos en el Camino: se conservan al repintar; el tema
// de hoy y la clase de hoy se abren solos.
const openWeeks = new Set();
const openClasses = new Set();
let planAutoOpened = null;

/* Una fila del temario: número, título y, al abrirla, objetivo y deberes.
   Los deberes se pueden marcar desde la clase de hoy hacia atrás. */
function classRowHtml(c, todayPos, donePos){
  const done = c.pos < donePos, today = c.pos === todayPos, ahead = c.pos > todayPos;
  const hwOk = hwDone(c.pos);
  const ut = c.kind==='test' ? (planState.unitTests || {})[c.unit.w.id] : null;
  const kindL = t(c.kind==='lesson' ? 'cls.kLesson' : c.kind==='test' ? 'cls.kTest' : 'cls.kPractice');
  const right = ut && done ? '<span class="cls-note">'+ut.s+'/'+ut.t+'</span>'
    : hwOk ? '<span class="cls-note">'+t('cls.hwDoneShort')+'</span>' : '';
  let body = c.goal ? '<p class="cls-goal">'+esc(c.goal)+'</p>' : '';
  if(c.hw){
    const h = c.hw, res = h.res.map(id=>resById[id]).filter(Boolean).slice(0, 3);
    body += '<div class="unit-label">'+t('day.hw')+' · '+fmtMins(h.mins)+'</div>' + (ahead
      ? '<p class="cls-hw">'+esc(h.text)+'</p>'
      : '<button class="check-row mission" role="checkbox" aria-checked="'+(hwOk ? 'true' : 'false')+'" data-act="hw" data-pos="'+c.pos+'">' +
          '<span class="cbox" aria-hidden="true"></span><span class="ctxt"><span class="ct-title">'+esc(h.text)+'</span></span></button>') +
      (res.length && !hwOk ? '<div class="blk-res">'+res.map(resChip).join('')+'</div>' : '');
  }
  return '<details class="cls'+(done ? ' done' : '')+(today ? ' today' : '')+(ahead ? ' ahead' : '')+'" data-pos="'+c.pos+'"'+(openClasses.has(c.pos) ? ' open' : '')+'>' +
    '<summary><span class="cls-n" aria-hidden="true">'+(done ? '' : c.n)+'</span>' +
    '<span class="cls-txt"><span class="cls-t">'+esc(c.title)+'</span><span class="cls-k">'+(today ? '<span class="now-tag">'+t('cls.today')+'</span>' : '')+tf('cls.short', {n:c.n, t:kindL})+'</span></span>' +
    right + CHEV_SVG + '</summary><div class="cls-body">'+body+'</div></details>';
}

function renderParcours(){
  const root = document.getElementById('parcours');
  root.innerHTML = '';
  const donePos = sessionsDone(), todayPos = pathSteps(TODAY);
  const here = pathAt(todayPos);                   // tema de la clase de hoy
  const curId = here ? here.unit.w.id : null;
  if(curId && planAutoOpened !== TODAY+':'+todayPos){
    openWeeks.add(curId); openClasses.add(todayPos); planAutoOpened = TODAY+':'+todayPos;
  }

  PHASES.forEach(ph=>{
    const mod = PATH_MODULES.find(m=>m.ph===ph);
    const sec = document.createElement('section');
    sec.className = 'phase panel list-panel';
    if(mod){
      // Módulo del Camino: sus temas, y dentro las clases una a una.
      const modDone = Math.max(0, Math.min(mod.n, donePos - mod.start));
      sec.innerHTML = '<div class="phase-head"><span class="phase-dot" style="background:'+ph.color+'"></span>'+
        '<h3>'+L(ph.name)+'<span class="dur">'+tf('cls.moduleDur', {n:mod.no, a:mod.start+1, b:mod.start+mod.n, d:afterDot(L(ph.dur))})+'</span></h3>'+
        '<span class="phase-prog">'+modDone+'/'+mod.n+'</span></div>';
      mod.units.forEach(u=>{
        const w = u.w, done = unitDone(u), complete = done===u.n, current = w.id===curId;
        const det = document.createElement('details');
        det.className = 'week unit' + (complete ? ' complete' : '') + (current ? ' current' : '') + (!complete && !current ? ' ahead' : '');
        det.setAttribute('data-w', w.id);
        det.open = openWeeks.has(w.id);
        const C = 2*Math.PI*11;
        det.innerHTML =
          '<summary><span class="unit-ring" aria-hidden="true"><svg viewBox="0 0 28 28"><circle class="ur-track" cx="14" cy="14" r="11"/>'+
            '<circle class="ur-fill" cx="14" cy="14" r="11" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-done/u.n))+'"/></svg></span>'+
          '<span class="wk-name">'+afterDot(L(w.name))+'<span class="wk-dates">'+tf('cls.range', {a:u.start+1, b:u.start+u.n})+'</span></span>' +
          '<span class="wk-prog">'+done+'/'+u.n+'</span>'+ CHEV_SVG + '</summary>';
        det.addEventListener('toggle', ()=>{ if(det.open) openWeeks.add(w.id); else openWeeks.delete(w.id); });
        const body = document.createElement('div');
        body.className = 'week-body';
        let html = '<div class="week-goal">'+L(w.goal)+'</div><div class="cls-list">';
        for(let i=0;i<u.n;i++) html += classRowHtml(classAt(u.start+i), todayPos, donePos);
        body.innerHTML = html + '</div>';
        det.appendChild(body);
        sec.appendChild(det);
      });
      root.appendChild(sec);
      return;
    }
    // Modo examen: va por la fecha del examen y solo tiene tareas.
    let phTotal = 0, phDone = 0;
    ph.weeks.forEach(w=>{ const p = blockProgress(w); phTotal += p.total; phDone += p.done; });
    sec.innerHTML = '<div class="phase-head"><span class="phase-dot" style="background:'+ph.color+'"></span>'+
      '<h3>'+L(ph.name)+'<span class="dur">'+L(ph.dur)+'</span></h3>'+
      '<span class="phase-prog">'+phDone+'/'+phTotal+'</span></div>';
    ph.weeks.forEach(w=>{
      const tp = blockProgress(w), complete = tp.done===tp.total, current = examCurrent(w), dates = blockDatesLabel(w);
      const det = document.createElement('details');
      det.className = 'week unit' + (complete?' complete':'') + (current?' current':'');
      det.setAttribute('data-w', w.id);
      det.open = openWeeks.has(w.id);
      const C = 2*Math.PI*11;
      det.innerHTML =
        '<summary><span class="unit-ring" aria-hidden="true"><svg viewBox="0 0 28 28"><circle class="ur-track" cx="14" cy="14" r="11"/>'+
          '<circle class="ur-fill" cx="14" cy="14" r="11" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-tp.done/tp.total))+'"/></svg></span>'+
        '<span class="wk-name">'+L(w.name)+
          (current ? '<span class="now-tag">'+t('ctx.now')+'</span>' : '') +
          (dates ? '<span class="wk-dates">'+dates+'</span>' : '') +'</span>' +
        '<span class="wk-prog">'+tp.done+'/'+tp.total+'</span>'+ CHEV_SVG + '</summary>';
      det.addEventListener('toggle', ()=>{ if(det.open) openWeeks.add(w.id); else openWeeks.delete(w.id); });
      const body = document.createElement('div');
      body.className = 'week-body';
      body.innerHTML = '<div class="week-goal">'+L(w.goal)+'</div><div class="unit-label">'+t('path.missions')+' · '+tp.done+'/'+tp.total+'</div>';
      w.tasks.forEach((task,i)=>{
        const id = w.id+'-'+i;
        const btn = document.createElement('button');
        btn.className = 'check-row';
        btn.setAttribute('role','checkbox');
        btn.setAttribute('aria-checked', planState.tasks[id]?'true':'false');
        btn.innerHTML = '<span class="cbox" aria-hidden="true"></span><span class="ctxt">'+L(task)+'</span>';
        btn.dataset.task = id;
        btn.addEventListener('click', ()=>{
          planState.tasks[id] = !planState.tasks[id];
          savePlan();
          renderParcours();
          if(planState.tasks[id]) rewardCheck('.check-row[data-task="'+id+'"]');
        });
        body.appendChild(btn);
      });
      det.appendChild(body);
      sec.appendChild(det);
    });
    const note = document.createElement('p');
    note.className = 'phase-note';
    note.textContent = t(planState.examDate ? 'path.examNote' : 'path.examNoDate');
    sec.querySelector('.phase-head').after(note);
    root.appendChild(sec);
  });
  renderHoyPlan();
}
// Clases del temario: recordar cuáles están abiertas y marcar deberes.
document.getElementById('parcours').addEventListener('toggle', e=>{
  const d = e.target;
  if(!d.classList || !d.classList.contains('cls')) return;
  if(d.open) openClasses.add(+d.dataset.pos); else openClasses.delete(+d.dataset.pos);
}, true);
document.getElementById('parcours').addEventListener('click', e=>{
  const el = e.target.closest('[data-act="hw"]');
  if(!el) return;
  const before = dayStatus(TODAY), pos = el.dataset.pos;
  const on = toggleHw(+pos);
  renderParcours(); refreshToday(before);
  if(on){ FX.pop(document.querySelector('#parcours [data-act="hw"][data-pos="'+pos+'"] .cbox')); FX.buzz(12); }
});

/* Fila "Tu camino" de Hoy: el módulo en curso y por qué clase vas. */
function renderHoyPlan(){
  const el = document.getElementById('hoy-plan');
  const pos = sessionsDone(), mod = moduleOf(pos);
  let title, sub, pct;
  if(mod){
    const d = pos - mod.start;
    title = tf('cls.module', {n:mod.no})+' · '+L(mod.ph.name);
    sub = tf('cls.ofModule', {n:d, total:mod.n}) + ' · ' + tf('cls.of', {n:Math.min(pathSteps(TODAY)+1, PATH_TOTAL), total:PATH_TOTAL});
    pct = d / mod.n;
  } else {
    title = t('plan.finished'); sub = t('plan.finishedSub'); pct = 1;
  }
  el.classList.remove('setup');
  el.innerHTML = '<span class="hp-txt"><span class="hp-eyebrow">'+t('plan.nowLabel')+'</span>' +
    '<span class="hp-title">'+title+'</span><span class="hp-sub">'+sub+'</span>' +
    '<span class="hp-bar"><i style="width:'+Math.round(pct*100)+'%"></i></span></span>' + CHEV_SVG;
}

/* ==================================================
   PALABRAS
================================================== */
function allCards(){
  const seedWithIds = SEED.map((c,i)=>({...c, id:'seedv2-'+i}));
  return [...seedWithIds, ...customWords];
}
let activeTheme = 'all';
let activeStatus = 'all';
let activeSearch = '';
let flippedIds = new Set();
function isCustom(id){ return typeof id==='string' && id.startsWith('custom-'); }
function statusOf(id){
  const e = wordProgress[id];
  if(!e || !e.reps) return 'new';
  return e.interval >= 21 ? 'mastered' : 'review';
}

function renderThemeTabs(){
  const wrap = document.getElementById('theme-tabs');
  wrap.innerHTML = '';
  const allTab = document.createElement('button');
  allTab.className='pill'; allTab.setAttribute('aria-pressed', activeTheme==='all');
  allTab.textContent = t('words.all');
  allTab.onclick=()=>{activeTheme='all'; renderWords();};
  wrap.appendChild(allTab);
  THEMES.forEach(th=>{
    const b = document.createElement('button');
    b.className='pill'; b.setAttribute('aria-pressed', activeTheme===th.id);
    b.innerHTML = '<span class="dot" style="background:'+th.color+'"></span>'+L(th.name);
    b.onclick=()=>{activeTheme=th.id; renderWords();};
    wrap.appendChild(b);
  });
}
function renderStatusFilters(){
  const wrap = document.getElementById('status-filters');
  wrap.innerHTML = '';
  const opts = [['all',t('filter.all')],['new',t('filter.new')],['review',t('filter.review')],['mastered',t('filter.mastered')]];
  opts.forEach(([id,label])=>{
    const b = document.createElement('button');
    b.className='seg-btn'; b.setAttribute('aria-pressed', activeStatus===id);
    b.textContent = label;
    b.onclick=()=>{activeStatus=id; renderWords();};
    wrap.appendChild(b);
  });
}

function renderGrid(){
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  let cards = allCards();
  if(activeTheme !== 'all') cards = cards.filter(c=>c.theme===activeTheme);
  if(activeStatus !== 'all') cards = cards.filter(c=>statusOf(c.id)===activeStatus);
  if(activeSearch){
    const q = activeSearch;
    cards = cards.filter(c=>[c.fr,c.es,c.en,c.pron,c.exFr,c.exEs,c.ctx]
      .some(v=>v && v.toLowerCase().includes(q)));
  }

  const count = document.getElementById('grid-count');
  if(count) count.textContent = cards.length + ' ' + (cards.length===1 ? t('words.card') : t('words.cards'));

  if(cards.length===0){
    grid.innerHTML = '<div class="empty">'+(activeSearch
      ? tf('words.emptySearch', {q: esc(activeSearch)})
      : t('words.empty'))+'</div>';
    return;
  }

  /* Cada palabra es una fila compacta (inglés + pronunciación) que se
     despliega al tocarla: el significado queda oculto hasta entonces, igual
     que al dar vuelta una tarjeta, pero sin alto fijo ni scroll interno. */
  cards.forEach(c=>{
    const theme = themeById[c.theme] || THEMES[0];
    const st = statusOf(c.id);
    const open = flippedIds.has(c.id);
    const card = document.createElement('div');
    card.className = 'wcard' + (open ? ' open' : '');
    card.innerHTML =
      '<div class="wcard-head">' +
        '<button class="wcard-toggle" aria-expanded="'+open+'" aria-label="'+esc(c.fr)+' — '+t('card.more')+'">' +
          '<span class="fr-word">'+esc(c.fr)+'</span>' +
          '<span class="pron">'+esc(c.pron)+'</span>' +
        '</button>' +
        (st!=='new' ? '<span class="badge '+st+'">'+(st==='mastered'?t('badge.mastered'):t('badge.review'))+'</span>' : '') +
        '<button class="speak-btn" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button>' +
      '</div>' +
      '<div class="wcard-body"></div>';
    grid.appendChild(card);

    const body = card.querySelector('.wcard-body');
    const fillBody = ()=>{
      if(body.firstChild) return;
      body.innerHTML =
        '<div class="meanings">' +
          '<div><div class="row-label">'+t('card.labelEs')+'</div><div class="meaning-val">'+esc(c.es)+'</div></div>' +
          '<div><div class="row-label">'+t('card.labelEn')+'</div><div class="meaning-val">'+esc(c.en)+'</div></div>' +
        '</div>' +
        '<div class="example">' +
          '<div class="txts"><div class="fr">'+esc(c.exFr)+'</div><div class="es">'+esc(EN(c.exEn,c.exEs))+'</div></div>' +
          '<button class="speak-btn small" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button>' +
        '</div>' +
        '<div class="context">'+esc(EN(c.ctxEn,c.ctx))+'</div>' +
        (c.falseAmi ? '<div class="false-ami">'+t('card.falseFriend')+' '+esc(EN(c.falseAmiEn,c.falseAmi))+'</div>' : '') +
        '<div class="srs-line">' +
          '<span class="theme-chip"><span class="dot" style="background:'+theme.color+'"></span>'+esc(L(theme.name))+'</span>' +
          '<span class="srs-info">'+srsLine(c.id)+'</span>' +
        '</div>' +
        (isCustom(c.id) ?
          '<div class="card-edit">' +
            '<button class="ce-btn" data-act="edit">'+t('card.edit')+'</button>' +
            '<button class="ce-btn del" data-act="delete">'+t('card.delete')+'</button>' +
          '</div>' : '');
      body.querySelector('.speak-btn').addEventListener('click', ()=>speak(c.exFr));
      body.querySelectorAll('.ce-btn').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          if(btn.dataset.act==='edit') openEditModal(c.id);
          else deleteCustomWord(c.id);
        });
      });
    };
    if(open) fillBody();

    const toggle = card.querySelector('.wcard-toggle');
    toggle.addEventListener('click', ()=>{
      const nowOpen = !flippedIds.has(c.id);
      if(nowOpen){ flippedIds.add(c.id); fillBody(); } else flippedIds.delete(c.id);
      card.classList.toggle('open', nowOpen);
      toggle.setAttribute('aria-expanded', nowOpen);
    });
    card.querySelector('.wcard-head .speak-btn').addEventListener('click', ()=>speak(c.fr));
  });
}

function srsLine(id){
  const st = statusOf(id);
  if(st==='new') return '<span class="srs-tag new">'+t('srs.new')+'</span> '+t('srs.newInfo');
  const e = wordProgress[id];
  const label = st==='mastered' ? t('srs.mastered') : t('srs.learning');
  const days = Math.round((new Date(e.due+'T00:00:00') - new Date(TODAY+'T00:00:00'))/86400000);
  return '<span class="srs-tag '+st+'">'+label+'</span> '+t('srs.next')+' '+(days<=0 ? t('int.today') : intervalLabel(days));
}

function renderPareto(){
  const cards = allCards();
  const mastered = cards.filter(c=>statusOf(c.id)==='mastered').length;
  document.getElementById('pareto-count').innerHTML = tf('pareto.count', {n:mastered, total:cards.length});
  document.getElementById('pareto-bar').style.width = (cards.length ? mastered/cards.length*100 : 0)+'%';
  document.getElementById('pareto-note').textContent = tf('pareto.note', {total:cards.length});
}

function renderWords(){
  renderThemeTabs();
  renderStatusFilters();
  renderGrid();
  renderPareto();
  renderDueWidgets();
}

// Frase que distingue aprender (nuevas) de repasar (vistas), para no decirle
// "repasá" a un principiante que nunca vio la palabra.
function dueSubText(b){
  if(b.learn && b.review) return tf('due.newAndReview', {learn:b.learn, review:b.review});
  if(b.learn) return tf(b.learn===1 ? 'due.learnOne' : 'due.learnMany', {learn:b.learn});
  return tf(b.review===1 ? 'due.reviewOne' : 'due.reviewMany', {review:b.review});
}

function renderDueWidgets(){
  const b = dueBreakdown();
  const n = b.total;
  ['nav-due-badge','tab-due-badge'].forEach(id=>{
    const badge = document.getElementById(id);
    if(badge) badge.textContent = n>0 ? n : '';
  });
  renderSessionCard();
}

/* ==================================================
   REPASO — sesión de repetición espaciada
================================================== */
let reviewQueue = [];
let reviewIdx = 0;
let reviewFlipped = false;
let reviewTyped = null;      // resultado de lo escrito en modo inverso: {ok, close, given}
let reviewEnter = false;     // la tarjeta que se va a pintar es nueva: entra deslizándose
let reviewStats = {reviewed:0};

// extra=true: tanda adicional de palabras nuevas pedida por el usuario al
// terminar, por encima del cupo diario.
// reviewMode (lo fija la tarea de Hoy): 'new' = nuevas y las que aún no se
// superan; 'review' = las ya aprendidas que vencen; 'extra' = solo una tanda
// de nuevas por encima del cupo. Sin modo, todo junto (práctica libre).
let reviewMode = null;
function buildReviewQueue(extra){
  const due = allCards().filter(c=>isDueToday(c.id));
  const isRev = c=>wordProgress[c.id] && wordProgress[c.id].reps;
  let learning = shuffle(due.filter(c=>wordProgress[c.id]));
  let fresh = shuffle(due.filter(c=>!wordProgress[c.id])).slice(0, (extra || reviewMode==='extra') ? NEW_CARDS_PER_DAY : newAllowance());
  if(reviewMode==='new') learning = learning.filter(c=>!isRev(c));
  else if(reviewMode==='review'){ learning = learning.filter(isRev); fresh = []; }
  else if(reviewMode==='extra') learning = [];
  reviewQueue = shuffle([...learning, ...fresh]);
  reviewIdx = 0;
  reviewFlipped = false;
  reviewTyped = null;
  reviewEnter = true;
  reviewStats = {reviewed:0};
}

function renderReview(){
  const panel = document.getElementById('review-panel');
  sessionTick();
  if(reviewIdx >= reviewQueue.length){
    // Lo de hoy está hecho; si quedan palabras sin ver, se puede adelantar otra tanda.
    const more = Math.min(NEW_CARDS_PER_DAY, dueBreakdown().unseen);
    panel.innerHTML =
      '<div class="review-end">' +
        '<div class="review-end-title">'+(reviewStats.reviewed ? t('review.endTitle') : t('review.endTitleNone'))+'</div>' +
        '<div class="review-end-sub">'+(reviewStats.reviewed
          ? tf(reviewStats.reviewed===1 ? 'review.endSubOne' : 'review.endSubMany', {n: reviewStats.reviewed})
          : t(more ? 'review.endSubDone' : 'review.endSubNone')) +'</div>' +
        (more ? '<button class="sc-btn sc-sec review-more" id="review-more">'+tf(more===1 ? 'review.moreOne' : 'review.more', {n: more})+'</button>' : '') +
      '</div>';
    if(sessionStepEnd('words', panel)) return;
    if(more) document.getElementById('review-more').addEventListener('click', ()=>{ buildReviewQueue(true); renderReview(); });
    return;
  }
  const c = reviewQueue[reviewIdx];
  const theme = themeById[c.theme] || THEMES[0];
  const entry = wordProgress[c.id] || {ease:2.5, interval:0, reps:0};
  const previews = [0,1,2,3].map(g=>nextInterval(entry, g));
  // Las palabras ya superadas dos veces se piden al revés: se ve el
  // significado y hay que escribir el inglés (producir, no solo reconocer).
  const reverse = (entry.reps || 0) >= REVERSE_FROM_REPS;
  const chip = '<span class="theme-chip"><span class="dot" style="background:'+theme.color+'"></span>'+esc(L(theme.name))+'</span>';
  const cardCls = 'review-card' + (reviewEnter ? ' enter' : '');
  reviewEnter = false;
  const counter = '<div class="review-counter">'+tf('review.counter', {n: reviewIdx+1, total: reviewQueue.length})+'</div>';

  if(reverse && !reviewFlipped){
    panel.innerHTML = counter +
      '<div class="'+cardCls+'">' + chip +
        '<div class="rev-prompt">'+esc(cardMeaning(c))+'</div>' +
        '<label class="rev-ask" for="rev-input">'+t('rev.ask')+'</label>' +
        '<input type="text" id="rev-input" class="dictee-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="en">' +
        '<button class="sc-btn sc-primary review-show" id="rev-check">'+t('dictee.check')+'</button>' +
        '<button class="link-btn" id="review-show">'+t('rev.skip')+'</button>' +
      '</div>';
    const input = document.getElementById('rev-input');
    const check = ()=>{
      if(!input.value.trim()){ input.focus(); return; }
      reviewTyped = checkTyped(input.value, c.fr);
      reviewFlipped = true;
      speak(c.fr);
      renderReview();
      if(reviewTyped.ok){ FX.burst(panel.querySelector('.station'), 26); FX.buzz(15); }
      else FX.buzz([30, 40, 30]);
    };
    input.addEventListener('keydown', e=>{ if(e.key==='Enter') check(); });
    document.getElementById('rev-check').addEventListener('click', check);
    document.getElementById('review-show').addEventListener('click', ()=>{
      reviewTyped = null; reviewFlipped = true; renderReview();
    });
    return;
  }

  // Tras escribir mal solo tiene sentido "Otra vez" o "Difícil" (por si fue un error de dedo).
  const grades = (reviewTyped && !reviewTyped.ok) ? [0,1] : [0,1,2,3];
  const gradeCls = ['grade-again','grade-hard','grade-good','grade-easy'];
  const gradeKey = ['grade.again','grade.hard','grade.good','grade.easy'];
  const typedBanner = !reviewTyped ? '' :
    '<div class="rev-result '+(reviewTyped.ok ? (reviewTyped.close ? 'close' : 'ok') : 'bad')+'">' +
      (reviewTyped.ok ? t(reviewTyped.close ? 'rev.close' : 'dictee.correct')
                      : tf('rev.wrong', {given: esc(reviewTyped.given)})) + '</div>';

  panel.innerHTML = counter +
    '<div class="'+cardCls+'">' + chip +
      '<div class="station'+(reviewTyped ? (reviewTyped.ok ? ' win' : ' miss') : '')+'">' +
        '<div class="word-row"><div class="fr-word">'+esc(c.fr)+'</div><button class="speak-btn" id="rev-speak" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button></div>' +
        '<div class="pron">'+esc(c.pron)+'</div>' +
      '</div>' + typedBanner +
      (reviewFlipped ?
        '<div class="review-back">' +
          '<div class="meanings">' +
            '<div><div class="row-label">'+t('card.labelEs')+'</div><div class="meaning-val">'+esc(c.es)+'</div></div>' +
            '<div><div class="row-label">'+t('card.labelEn')+'</div><div class="meaning-val">'+esc(c.en)+'</div></div>' +
          '</div>' +
          '<div class="example"><div class="txts"><div class="fr">'+esc(c.exFr)+'</div><div class="es">'+esc(EN(c.exEn,c.exEs))+'</div></div>' +
          '<button class="speak-btn small" id="rev-speak-ex" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button></div>' +
          '<div class="context">'+esc(EN(c.ctxEn,c.ctx))+'</div>' +
        '</div>'
        : '<button class="sc-btn sc-primary review-show" id="review-show">'+t('review.show')+'</button>') +
    '</div>' +
    (reviewFlipped ?
      '<div class="review-grades'+(grades.length===2 ? ' two' : '')+'">' +
        grades.map(g=>'<button class="grade-btn '+gradeCls[g]+'" data-g="'+g+'">'+t(gradeKey[g])+'<span>'+intervalLabel(previews[g].interval)+'</span></button>').join('') +
      '</div>' : '');

  document.getElementById('rev-speak').addEventListener('click', ()=>speak(c.fr));
  if(reviewFlipped){
    document.getElementById('rev-speak-ex').addEventListener('click', ()=>speak(c.exFr));
    panel.querySelectorAll('.grade-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>handleReviewGrade(parseInt(btn.dataset.g, 10)));
    });
  } else {
    document.getElementById('review-show').addEventListener('click', ()=>{
      reviewFlipped = true;
      renderReview();
    });
  }
}

/* --- Comparar lo escrito con la tarjeta ---
   Tolerante con lo que no es saber la palabra: mayúsculas, puntuación,
   guiones, el tipo de apóstrofo y el artículo inicial (a, an, the, to).
   Las tarjetas con variantes ("color / colour") aceptan cualquiera. La
   contracción vale como la forma larga ("I'm" = "I am", "don't" = "do not").
   Si solo fallan el apóstrofo (dont) o los acentos (café) se da por
   buena, pero avisando. */
const REVERSE_FROM_REPS = 2;
function normAnswer(str){
  return String(str).toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.,;:!?…«»"\-]/g, ' ')
    .replace(/\s*'\s*/g, "'")
    .replace(/\s+/g, ' ').trim();
}
function stripArticle(str){
  return str.replace(/^(the |an |a )/, '');
}
/* Contracciones del inglés → forma larga, para comparar sin penalizar cuál
   se escribió o se dijo. Ambos lados se expanden igual. */
const CONTRACTIONS = {"can't":['can','not'], "cannot":['can','not'], "won't":['will','not'], "shan't":['shall','not'],
  "ain't":['is','not'], "let's":['let','us'], "gonna":['going','to'], "wanna":['want','to'], "gotta":['got','to'], "y'all":['you','all']};
const CONTRACTION_ENDS = {ll:'will', re:'are', ve:'have', m:'am', d:'would', s:'is'};
function expandContraction(word){
  const w = String(word).toLowerCase().replace(/[’‘`´]/g, "'");
  if(CONTRACTIONS[w]) return CONTRACTIONS[w];
  let m = /^(.+)n't$/.exec(w);
  if(m) return [m[1], 'not'];
  m = /^(.+)'(ll|re|ve|m|d|s)$/.exec(w);
  if(m) return [m[1], CONTRACTION_ENDS[m[2]]];
  return [w];
}
function expandText(str){
  return str.split(' ').flatMap(expandContraction).join(' ');
}
function looseAnswer(str){ return stripAccents(str).replace(/'/g, ''); }
function stripAccents(str){
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
}
function checkTyped(given, fr){
  const g = stripArticle(normAnswer(given));
  const variants = [fr, ...fr.split('/')].map(v=>stripArticle(normAnswer(v))).filter(Boolean);
  const res = {ok:false, close:false, given:String(given).trim()};
  if(!g) return res;
  if(variants.includes(g)) res.ok = true;
  else if(variants.map(expandText).includes(expandText(g))) res.ok = true;
  // Sin apóstrofo (dont, im) o sin acentos (cafe): vale, pero avisando.
  else if(variants.map(looseAnswer).includes(looseAnswer(g))){ res.ok = true; res.close = true; }
  return res;
}

async function handleReviewGrade(grade){
  if(grade > 0) sessionReward(document.querySelector('#review-panel .station'));
  const c = reviewQueue[reviewIdx];
  const dayBefore = dayStatus(TODAY);
  await gradeCard(c.id, grade);
  reviewStats.reviewed++;
  reviewFlipped = false;
  reviewTyped = null;
  reviewEnter = true;
  if(grade===0){
    const item = reviewQueue.splice(reviewIdx, 1)[0];
    const insertAt = Math.min(reviewQueue.length, reviewIdx+3);
    reviewQueue.splice(insertAt, 0, item);
  } else {
    reviewIdx++;
  }
  // El repaso del día mantiene la racha (ver dayStatus)
  const finished = reviewIdx >= reviewQueue.length;
  logReview(finished);
  renderReview();
  renderDueWidgets();
  renderTopStats();
  renderHeatmap();
  // Terminar la sesión se celebra a lo grande; si el día empieza a contar
  // a mitad de una cola larga, también hay confeti.
  // (dentro de la sesión guiada la fiesta grande se guarda para el cierre)
  if(finished && session){ FX.confetti(); FX.buzz(18); }
  else if(finished){ FX.celebrate(); FX.buzz([18, 50, 28]); }
  else if(DAY_RANK[dayStatus(TODAY)] > DAY_RANK[dayBefore]){ FX.confetti(); FX.buzz(18); }
  else if(grade > 0) FX.buzz(8);
}

/* ==================================================
   PRÁCTICA — Quiz rápido
================================================== */
const QUIZ_LEN = 10;
let quizQueue = [];
let quizIdx = 0;
let quizScore = 0;
let quizCurrentOptions = [];
let quizSelected = null;
let quizMissed = 0;          // palabras falladas que volvieron al repaso

function practiceFeedback(score, total){
  if(!total) return '';
  const pct = score/total;
  if(pct===1) return t('practice.perfect');
  if(pct>=0.7) return t('practice.good');
  return t('practice.keep');
}
/* Significado de una tarjeta en el idioma de la interfaz (para quiz) */
function cardMeaning(c){ return (LANG==='en' && c.en && c.en!=='—') ? c.en : c.es; }

/* El quiz pregunta solo palabras que ya pasaron por el Repaso, primero las
   que aún no están aprendidas. Lo que se falla vuelve a la cola de hoy. */
function buildQuiz(){
  const seen = allCards().filter(c=>wordProgress[c.id]);
  const learning = shuffle(seen.filter(c=>statusOf(c.id)!=='mastered'));
  const mastered = shuffle(seen.filter(c=>statusOf(c.id)==='mastered'));
  quizQueue = shuffle([...learning, ...mastered].slice(0, QUIZ_LEN));
  quizIdx = 0;
  quizScore = 0;
  quizMissed = 0;
  startQuizQuestion();
}

function startQuizQuestion(){
  quizSelected = null;
  const card = quizQueue[quizIdx];
  if(card){
    const ans = cardMeaning(card);
    const distractors = shuffle(allCards().filter(c=>c.id!==card.id && cardMeaning(c)!==ans)).slice(0,3).map(cardMeaning);
    quizCurrentOptions = shuffle([ans, ...distractors]);
  }
  renderQuiz();
}

function renderQuiz(){
  const wrap = document.getElementById('quiz-body');
  sessionTick();
  const goReview = ()=>switchView('palabras','repaso');
  if(!quizQueue.length){
    wrap.innerHTML =
      '<div class="review-end">' +
        '<div class="review-end-sub">'+t('quiz.empty')+'</div>' +
        '<button class="sc-btn sc-primary review-more" id="quiz-go-review">'+t('quiz.goReview')+'</button>' +
      '</div>';
    document.getElementById('quiz-go-review').addEventListener('click', goReview);
    return;
  }
  if(quizIdx >= quizQueue.length){
    wrap.innerHTML =
      '<div class="review-end">' +
        '<div class="review-end-title">'+tf('quiz.result', {score:quizScore, total:quizQueue.length})+'</div>' +
        '<div class="review-end-sub">'+(quizMissed
          ? tf(quizMissed===1 ? 'quiz.missedOne' : 'quiz.missedMany', {n:quizMissed})
          : practiceFeedback(quizScore, quizQueue.length))+'</div>' +
        '<div class="end-actions">' +
          (quizMissed ? '<button class="sc-btn sc-primary" id="quiz-go-review">'+t('quiz.reviewNow')+'</button>' : '') +
          '<button class="sc-btn '+(quizMissed ? 'sc-sec' : 'sc-primary')+'" id="quiz-again">'+t('again')+'</button>' +
        '</div>' +
      '</div>';
    if(sessionStepEnd('quiz', wrap, quizScore, quizQueue.length)) return;
    document.getElementById('quiz-again').addEventListener('click', buildQuiz);
    if(quizMissed) document.getElementById('quiz-go-review').addEventListener('click', goReview);
    return;
  }
  const card = quizQueue[quizIdx];
  const ans = cardMeaning(card);
  wrap.innerHTML =
    '<div class="review-counter">'+tf('quiz.counter', {n:quizIdx+1, total:quizQueue.length, score:quizScore})+'</div>' +
    '<div class="quiz-word"><div class="fr-word">'+esc(card.fr)+'</div>' +
      '<button class="speak-btn" id="quiz-speak" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button></div>' +
    '<div class="quiz-options">' +
      quizCurrentOptions.map((opt, i)=>{
        let cls = 'quiz-opt';
        if(quizSelected!==null){
          if(opt===ans) cls += ' correct';
          else if(opt===quizSelected) cls += ' wrong';
        }
        return '<button class="'+cls+'" data-i="'+i+'" '+(quizSelected!==null?'disabled':'')+'>'+esc(opt)+'</button>';
      }).join('') +
    '</div>' +
    (quizSelected!==null && quizSelected!==ans ? '<div class="quiz-note">'+t('quiz.back')+'</div>' : '') +
    (quizSelected!==null ? '<button class="sc-btn sc-primary quiz-next" id="quiz-next">'+t('next')+'</button>' : '');

  document.getElementById('quiz-speak').addEventListener('click', ()=>speak(card.fr));
  wrap.querySelectorAll('.quiz-opt').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(quizSelected!==null) return;
      quizSelected = quizCurrentOptions[parseInt(btn.dataset.i, 10)];
      if(quizSelected===ans) quizScore++;
      else {
        quizMissed++;
        gradeCard(card.id, 0).then(()=>{ renderDueWidgets(); renderTopStats(); });
      }
      renderQuiz();
      if(quizSelected===ans){ FX.burst(wrap.querySelector('.quiz-opt.correct')); FX.buzz(12); sessionReward(wrap.querySelector('.quiz-opt.correct')); }
      else FX.buzz([30, 40, 30]);
    });
  });
  if(quizSelected!==null){
    document.getElementById('quiz-next').addEventListener('click', ()=>{
      quizIdx++;
      startQuizQuestion();
      if(quizIdx >= quizQueue.length) celebrateRound(quizScore, quizQueue.length);
    });
  }
}

/* ==================================================
   PRÁCTICA — Dictée
================================================== */
const DICTEE_LEN = 10;
let dicteeQueue = [];
let dicteeIdx = 0;
let dicteeScore = 0;
let dicteeChecked = false;
let dicteeLastCorrect = false;

function dicteePool(){
  const fromCards = allCards()
    .filter(c=>wordProgress[c.id] && c.exFr && c.exFr!=='—')
    .map(c=>({fr:c.exFr, es:c.exEs, en:c.exEn}));
  const seen = new Set();
  const pool = [];
  [...SHADOW_SENTENCES, ...fromCards].forEach(s=>{
    if(!seen.has(s.fr)){ seen.add(s.fr); pool.push(s); }
  });
  return pool;
}

function buildDictee(){
  const pool = shuffle(dicteePool());
  dicteeQueue = pool.slice(0, Math.min(DICTEE_LEN, pool.length));
  dicteeIdx = 0;
  dicteeScore = 0;
  startDicteeQuestion();
}

function startDicteeQuestion(){
  dicteeChecked = false;
  renderDictee();
}

// Mayúsculas, puntuación y apóstrofos no cuentan, y la contracción vale como
// la forma larga ("I'm" = "I am"). Los guiones valen como espacio.
function normalizeDictee(s){
  return String(s).toLowerCase().replace(/-/g, ' ').replace(/[^\p{L}\p{N}'’‘`´\s]/gu, '').trim().split(/\s+/)
    .flatMap(expandContraction).map(w=>w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean).join(' ');
}

function checkDictee(){
  const item = dicteeQueue[dicteeIdx];
  const val = document.getElementById('dictee-input').value;
  dicteeLastCorrect = normalizeDictee(val)===normalizeDictee(item.fr);
  if(dicteeLastCorrect) dicteeScore++;
  dicteeChecked = true;
  renderDictee();
  if(dicteeLastCorrect){ FX.burst(document.querySelector('#dictee-body .dictee-result'), 22); FX.buzz(15); sessionReward(document.querySelector('#dictee-body .dictee-result')); }
  else FX.buzz([30, 40, 30]);
}

function renderDictee(){
  const wrap = document.getElementById('dictee-body');
  sessionTick();
  if(!dicteeQueue.length){
    wrap.innerHTML = '<div class="empty">'+t('dictee.empty')+'</div>';
    return;
  }
  if(dicteeIdx >= dicteeQueue.length){
    wrap.innerHTML =
      '<div class="review-end">' +
        '<div class="review-end-title">'+tf('dictee.result', {score:dicteeScore, total:dicteeQueue.length})+'</div>' +
        '<div class="review-end-sub">'+practiceFeedback(dicteeScore, dicteeQueue.length)+'</div>' +
        '<button class="sc-btn sc-primary" id="dictee-again" style="margin-top:16px">'+t('again')+'</button>' +
      '</div>';
    if(sessionStepEnd('dictee', wrap, dicteeScore, dicteeQueue.length)) return;
    document.getElementById('dictee-again').addEventListener('click', buildDictee);
    return;
  }
  const item = dicteeQueue[dicteeIdx];
  wrap.innerHTML =
    '<div class="review-counter">'+tf('dictee.counter', {n:dicteeIdx+1, total:dicteeQueue.length, score:dicteeScore})+'</div>' +
    '<div class="dictee-controls">' +
      '<button class="sc-btn sc-sec" id="dictee-slow">'+t('dictee.slow')+'</button>' +
      '<button class="sc-btn sc-primary" id="dictee-normal">'+t('dictee.normal')+'</button>' +
    '</div>' +
    '<input type="text" id="dictee-input" class="dictee-input" placeholder="'+t('dictee.ph')+'" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="en" '+(dicteeChecked?'disabled':'')+'>' +
    (!dicteeChecked ?
      '<button class="sc-btn sc-primary" id="dictee-check">'+t('dictee.check')+'</button>' :
      '<div class="dictee-result '+(dicteeLastCorrect?'ok':'bad')+'">' +
        (dicteeLastCorrect ? t('dictee.correct') : t('dictee.wrong')) +
        (!dicteeLastCorrect ? '<div class="dictee-correct">'+esc(item.fr)+'</div>' : '') +
        '<div class="dictee-es">'+esc(EN(item.en,item.es))+'</div>' +
      '</div>' +
      '<button class="sc-btn sc-sec" id="dictee-next">'+t('next')+'</button>'
    );

  document.getElementById('dictee-slow').addEventListener('click', ()=>speak(item.fr, 0.6));
  document.getElementById('dictee-normal').addEventListener('click', ()=>speak(item.fr, 1));
  if(!dicteeChecked){
    const input = document.getElementById('dictee-input');
    input.focus();
    input.addEventListener('keydown', e=>{ if(e.key==='Enter') checkDictee(); });
    document.getElementById('dictee-check').addEventListener('click', checkDictee);
  } else {
    document.getElementById('dictee-next').addEventListener('click', ()=>{
      dicteeIdx++;
      startDicteeQuestion();
      if(dicteeIdx >= dicteeQueue.length) celebrateRound(dicteeScore, dicteeQueue.length);
    });
  }
}

/* ==================================================
   PRÁCTICA — Conjugar verbos
================================================== */
const CONJ_LEN = 10;
let conjQueue = [];
let conjIdx = 0;
let conjScore = 0;
let conjOptions = [];
let conjSelected = null;

// En inglés el pronombre y la forma van siempre separados, sin elisión:
// "I am", "he/she goes".
function conjDisplay(pronounIdx, form){
  return CONJ_PRONOUNS[pronounIdx]+' '+form;
}
// Lo que se le dice a la voz: "he/she" se leería "he slash she".
function conjSay(pronounIdx, form){
  return conjDisplay(pronounIdx, form).replace(/^he\/she /, 'she ');
}

function buildConj(){
  const questions = [];
  VERBS.forEach(v=>{
    CONJ_TENSES.forEach(t=>{
      CONJ_PRONOUNS.forEach((_,pi)=>{
        questions.push({verb:v, tense:t, pi});
      });
    });
  });
  conjQueue = shuffle(questions).slice(0, CONJ_LEN);
  conjIdx = 0;
  conjScore = 0;
  startConjQuestion();
}

function startConjQuestion(){
  conjSelected = null;
  const q = conjQueue[conjIdx];
  if(q){
    const answer = q.verb.forms[q.tense.id][q.pi];
    // Distractores: otras formas del MISMO verbo (otros tiempos/personas),
    // que es lo que de verdad confunde; completamos con otros verbos si falta.
    const sameVerb = [];
    CONJ_TENSES.forEach(t=>q.verb.forms[t.id].forEach(f=>sameVerb.push(f)));
    let pool = [...new Set(sameVerb)].filter(f=>f!==answer);
    if(pool.length < 3){
      VERBS.forEach(v=>{ if(v!==q.verb) v.forms[q.tense.id].forEach(f=>{ if(f!==answer) pool.push(f); }); });
      pool = [...new Set(pool)];
    }
    const distractors = shuffle(pool).slice(0,3);
    conjOptions = shuffle([answer, ...distractors]);
  }
  renderConj();
}

function renderConj(){
  const wrap = document.getElementById('conj-body');
  sessionTick();
  if(conjIdx >= conjQueue.length){
    wrap.innerHTML =
      '<div class="review-end">' +
        '<div class="review-end-title">'+tf('conj.result', {score:conjScore, total:conjQueue.length})+'</div>' +
        '<div class="review-end-sub">'+practiceFeedback(conjScore, conjQueue.length)+'</div>' +
        '<button class="sc-btn sc-primary" id="conj-again" style="margin-top:16px">'+t('again')+'</button>' +
      '</div>';
    if(sessionStepEnd('conj', wrap, conjScore, conjQueue.length)) return;
    document.getElementById('conj-again').addEventListener('click', buildConj);
    return;
  }
  const q = conjQueue[conjIdx];
  const answer = q.verb.forms[q.tense.id][q.pi];
  wrap.innerHTML =
    '<div class="review-counter">'+tf('conj.counter', {n:conjIdx+1, total:conjQueue.length, score:conjScore})+'</div>' +
    '<div class="conj-prompt">' +
      '<div class="conj-verb">'+q.verb.inf+'</div>' +
      '<div class="conj-meta">'+L(q.verb.es)+' · <b>'+q.tense.name+'</b></div>' +
      '<div class="conj-blank">'+CONJ_PRONOUNS[q.pi]+' <span>___</span></div>' +
    '</div>' +
    // Explicador del tiempo: plegado, para el que no sabe qué es.
    '<details class="tense-help"><summary>'+tf('conj.whatIs', {tense:q.tense.name})+'</summary>' +
      '<div class="th-use">'+L(q.tense.use)+'</div><div class="th-how">'+L(q.tense.how)+'</div></details>' +
    '<div class="quiz-options">' +
      conjOptions.map((opt,i)=>{
        let cls = 'quiz-opt';
        if(conjSelected!==null){
          if(opt===answer) cls += ' correct';
          else if(opt===conjSelected) cls += ' wrong';
        }
        return '<button class="'+cls+'" data-i="'+i+'" '+(conjSelected!==null?'disabled':'')+'>'+conjDisplay(q.pi, opt)+'</button>';
      }).join('') +
    '</div>' +
    // Al responder, mostramos la respuesta correcta y cómo se forma el tiempo.
    (conjSelected!==null ?
      '<div class="conj-explain">' +
        '<div class="ce-answer">'+(conjSelected===answer?t('conj.right'):t('conj.answer'))+'<b>'+conjDisplay(q.pi, answer)+'</b></div>' +
        '<div class="ce-how">'+L(q.tense.how)+'</div>' +
      '</div>' +
      '<button class="sc-btn sc-primary quiz-next" id="conj-next">'+t('next')+'</button>' : '');

  wrap.querySelectorAll('.quiz-opt').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(conjSelected!==null) return;
      conjSelected = conjOptions[parseInt(btn.dataset.i, 10)];
      if(conjSelected===answer) conjScore++;
      speak(conjSay(q.pi, answer));
      renderConj();
      if(conjSelected===answer){ FX.burst(wrap.querySelector('.quiz-opt.correct')); FX.buzz(12); sessionReward(wrap.querySelector('.quiz-opt.correct')); }
      else FX.buzz([30, 40, 30]);
    });
  });
  if(conjSelected!==null){
    document.getElementById('conj-next').addEventListener('click', ()=>{
      conjIdx++;
      startConjQuestion();
      if(conjIdx >= conjQueue.length) celebrateRound(conjScore, conjQueue.length);
    });
  }
}

/* ==================================================
   PRÁCTICA — Frases en contexto (js/phrases.js)
   Conjugar dentro de una frase real: se ordenan las piezas (el verbo
   conjugado va en una sola pieza y hay formas incorrectas de sobra) o se
   escribe la frase entera. Al terminar, por qué va ese tiempo y cómo se
   forma. En la sesión de Hoy solo salen los tiempos ya vistos en el Camino
   y las últimas frases se escriben; en Práctica se elige contexto y modo.
   Se recuerda cuándo se vio cada frase (planState.phSeen) para no repetir.
================================================== */
const BUILDER_LEN = 8;
let builderQueue = [];       // [{i: índice en PHRASES, mode:'order'|'write'}]
let builderIdx = 0;
let builderScore = 0;
let builderBuilt = [];       // piezas ya colocadas (texto)
let builderPool = [];        // [{text, used, verb}]
let builderMistake = false;
let builderHint = false;     // tras fallar el verbo se muestra el tiempo como pista
let builderTyped = null;     // resultado al escribir: {ok, close, verbOk, given}
let phCtx = 'all';           // filtro de contexto en Práctica
let phMode = 'order';        // modo en Práctica: order | write

// Piezas de una frase: palabras sueltas y el verbo (*…*) en una sola pieza.
function phraseParts(fr){
  const end = (fr.match(/\s*[.?!]+$/) || [''])[0];
  const body = fr.slice(0, fr.length - end.length);
  const tokens = (body.match(/\*[^*]+\*|\S+/g) || []).map(tok=>
    tok[0]==='*' ? {text:tok.slice(1,-1), verb:true} : {text:tok, verb:false});
  return {tokens, end: end.trim()};
}
function phrasePlain(fr){ return fr.replace(/\*/g, ''); }
function phraseHtml(fr){ return esc(fr).replace(/\*([^*]+)\*/g, '<mark class="hl">$1</mark>'); }
function phNorm(s, keepAccents, expand){
  let x = normAnswer(s);
  if(expand) x = expandText(x);
  return keepAccents ? x : stripAccents(x);
}
// Tiempos que ya salieron en el Camino (para la sesión de Hoy).
function phAllowedTenses(){
  const here = pathToday();
  const at = here ? PATH_UNITS.indexOf(here.unit) : PATH_UNITS.length;
  return Object.keys(PHRASE_TENSES).filter(k=>{
    const ui = PATH_UNITS.findIndex(u=>u.w.id===PHRASE_TENSES[k].w);
    return ui < 0 || ui <= at;
  });
}
// Elige frases: primero las nunca vistas o vistas hace más tiempo, mezclando
// contextos; `prefer` (tiempo más reciente) ocupa como mucho la mitad.
function pickPhrases(list, n, prefer){
  const seen = planState.phSeen || {};
  const order = shuffle(list).sort((a,b)=>(seen[a] || '') < (seen[b] || '') ? -1 : (seen[a] || '') > (seen[b] || '') ? 1 : 0);
  const out = [];
  if(prefer){ order.filter(i=>PHRASES[i].t===prefer).slice(0, Math.ceil(n/2)).forEach(i=>out.push(i)); }
  const usedCtx = new Set(out.map(i=>PHRASES[i].c));
  for(const pass of [true, false]){
    for(const i of order){
      if(out.length >= n) break;
      if(out.includes(i)) continue;
      if(pass && usedCtx.has(PHRASES[i].c)) continue;
      out.push(i); usedCtx.add(PHRASES[i].c);
    }
  }
  return shuffle(out);
}
function buildBuilder(){
  const idx = PHRASES.map((_,i)=>i).filter(i=>phCtx==='all' || PHRASES[i].c===phCtx);
  builderQueue = pickPhrases(idx, Math.min(BUILDER_LEN, idx.length)).map(i=>({i, mode:phMode}));
  builderIdx = 0; builderScore = 0;
  renderPhraseControls();
  startBuilderRound();
}
// Ronda de la sesión: tiempos ya vistos; las primeras se ordenan y las
// últimas se escriben (producir cuesta más y fija mejor).
function buildBuilderSession(n){
  const allowed = new Set(phAllowedTenses());
  const idx = PHRASES.map((_,i)=>i).filter(i=>allowed.has(PHRASES[i].t));
  const newest = [...allowed].sort((a,b)=>
    PATH_UNITS.findIndex(u=>u.w.id===PHRASE_TENSES[b].w) - PATH_UNITS.findIndex(u=>u.w.id===PHRASE_TENSES[a].w))[0];
  const picked = pickPhrases(idx, n, newest);
  const write = n >= 4 ? 2 : 1;
  builderQueue = picked.map((i,k)=>({i, mode: k >= picked.length - write ? 'write' : 'order'}));
  builderIdx = 0; builderScore = 0;
  startBuilderRound();
}
function startBuilderRound(){
  builderBuilt = []; builderMistake = false; builderHint = false; builderTyped = null;
  const q = builderQueue[builderIdx];
  if(q){
    const p = PHRASES[q.i], parts = phraseParts(p.fr);
    builderPool = shuffle([
      ...parts.tokens.map(tk=>({text:tk.text, verb:tk.verb, used:false})),
      ...p.x.map(text=>({text, verb:true, wrong:true, used:false}))
    ]);
  }
  renderBuilder();
}
function markPhraseSeen(){
  const q = builderQueue[builderIdx];
  if(!q) return;
  planState.phSeen = planState.phSeen || {};
  planState.phSeen[q.i] = TODAY;
  savePlan();
}

// Contexto y modo (solo en Práctica, no dentro de la sesión).
function renderPhraseControls(){
  const box = document.getElementById('ph-controls');
  if(!box) return;
  const chip = (id, label)=>'<button class="pill" data-ctx="'+id+'" aria-pressed="'+(phCtx===id)+'">'+esc(label)+'</button>';
  box.innerHTML =
    '<div class="segment ph-mode" role="group">' +
      '<button class="seg-btn" data-mode="order" aria-pressed="'+(phMode==='order')+'">'+t('ph.order')+'</button>' +
      '<button class="seg-btn" data-mode="write" aria-pressed="'+(phMode==='write')+'">'+t('ph.write')+'</button>' +
    '</div>' +
    '<div class="chips ph-ctx">' + chip('all', t('ph.all')) + PHRASE_CTX.map(c=>chip(c.id, L(c.name))).join('') + '</div>';
  box.querySelectorAll('[data-ctx]').forEach(b=>b.addEventListener('click', ()=>{ phCtx = b.dataset.ctx; buildBuilder(); }));
  box.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click', ()=>{ phMode = b.dataset.mode; buildBuilder(); }));
}

function renderBuilder(){
  const wrap = document.getElementById('builder-body');
  sessionTick();
  if(builderIdx >= builderQueue.length){
    wrap.innerHTML =
      '<div class="review-end">' +
        '<div class="review-end-title">'+tf('builder.result', {score:builderScore, total:builderQueue.length})+'</div>' +
        '<div class="review-end-sub">'+practiceFeedback(builderScore, builderQueue.length)+'</div>' +
        '<button class="sc-btn sc-primary" id="builder-again" style="margin-top:16px">'+t('again')+'</button>' +
      '</div>';
    if(sessionStepEnd('builder', wrap, builderScore, builderQueue.length)) return;
    document.getElementById('builder-again').addEventListener('click', buildBuilder);
    return;
  }
  const q = builderQueue[builderIdx], p = PHRASES[q.i], parts = phraseParts(p.fr);
  const ctx = PHRASE_CTX.find(c=>c.id===p.c), tn = PHRASE_TENSES[p.t];
  const done = q.mode==='order' ? builderBuilt.length === parts.tokens.length : !!builderTyped;
  const head =
    '<div class="review-counter">'+tf('builder.counter', {n:builderIdx+1, total:builderQueue.length, score:builderScore})+'</div>' +
    '<div class="ph-prompt">' +
      '<div class="ph-tags"><span class="ph-tag">'+esc(L(ctx.name))+'</span>' +
        ((builderHint || done) ? '<span class="ph-tag tense">'+esc(L(tn.name))+'</span>' : '') + '</div>' +
      '<div class="ph-es">'+esc(EN(p.en, p.es))+'</div>' +
      '<div class="ph-ask">'+t(q.mode==='order' ? 'ph.askOrder' : 'ph.askWrite')+'</div>' +
    '</div>';

  // Explicación al terminar: la frase, por qué y cómo.
  const explain = !done ? '' :
    '<div class="ph-done">' +
      '<div class="ph-result '+(builderMistake ? 'miss' : 'ok')+'">'+(
        q.mode==='write'
          ? (builderTyped.ok ? t(builderTyped.close ? 'rev.close' : 'builder.ok')
             : builderTyped.verbOk ? t('ph.verbOkOrder') : t('ph.verbWrong'))
          : t(builderMistake ? 'ph.mistake' : 'builder.ok')) + '</div>' +
      (q.mode==='write' && !builderTyped.ok && builderTyped.given ? '<div class="ph-given">'+t('ph.youWrote')+' <s>'+esc(builderTyped.given)+'</s></div>' : '') +
      '<div class="ph-sentence"><span>'+phraseHtml(p.fr)+'</span>'+speakBtnHtml()+'</div>' +
      '<div class="ph-why"><div class="les-label">'+t('ph.why')+'</div>'+esc(P(p.e))+'</div>' +
      '<div class="ph-how"><div class="les-label">'+esc(L(tn.name))+'</div>'+esc(L(tn.how))+'</div>' +
      '<button class="sc-btn sc-primary" id="builder-next">'+t('next')+'</button>' +
    '</div>';

  let body = '';
  if(q.mode==='order'){
    const filled = builderBuilt.map((x,k)=>'<span class="builder-slot filled'+(k===builderBuilt.length-1 && !done ? ' new' : '')+(parts.tokens[k].verb ? ' verb' : '')+'">'+esc(x)+'</span>');
    const empty = parts.tokens.slice(builderBuilt.length).map(tk=>'<span class="builder-slot'+(tk.verb ? ' verb' : '')+'"></span>');
    body = done ? '' :
      '<div class="builder-target">'+filled.join('')+empty.join('')+(parts.end ? '<span class="ph-end">'+esc(parts.end)+'</span>' : '')+'</div>' +
      (builderHint ? '<div class="ph-hint">'+tf('ph.hint', {tense: esc(L(tn.name))})+'</div>' : '') +
      '<div class="builder-pool">' +
        builderPool.map((piece,k)=> piece.used ? '' : '<button class="builder-tile'+(piece.verb ? ' verb' : '')+'" data-i="'+k+'">'+esc(piece.text)+'</button>').join('') +
      '</div>';
  } else if(!done){
    body =
      '<input type="text" id="ph-input" class="dictee-input ph-input" autocomplete="off" autocapitalize="sentences" autocorrect="off" spellcheck="false" lang="en" placeholder="'+t('ph.placeholder')+'">' +
      '<div class="ph-actions">' +
        '<button class="sc-btn sc-primary" id="ph-check">'+t('dictee.check')+'</button>' +
        '<button class="link-btn" id="ph-pieces">'+t('ph.usePieces')+'</button>' +
      '</div>';
  }
  wrap.innerHTML = '<div class="ph">'+head+body+explain+'</div>';

  const finish = ok=>{
    if(ok) builderScore++;
    markPhraseSeen();
    speak(phrasePlain(p.fr));
    renderBuilder();
    const el = wrap.querySelector('.ph-sentence');
    if(ok){ FX.burst(el, 26); sessionReward(el); FX.buzz(14); } else FX.buzz([30, 40, 30]);
  };

  if(!done && q.mode==='order'){
    wrap.querySelectorAll('.builder-tile').forEach(btn=>btn.addEventListener('click', ()=>{
      const piece = builderPool[+btn.dataset.i];
      const expected = parts.tokens[builderBuilt.length].text;
      if(!piece.wrong && piece.text === expected){
        piece.used = true;
        builderBuilt.push(piece.text);
        if(builderBuilt.length === parts.tokens.length) finish(!builderMistake);
        else { renderBuilder(); FX.buzz(10); }
      } else {
        builderMistake = true;
        // Una forma mal conjugada enseña el tiempo como pista.
        if(piece.verb && !builderHint){ builderHint = true; renderBuilder(); FX.buzz([30, 40, 30]); return; }
        FX.buzz([30, 40, 30]);
        btn.classList.add('wrong');
        setTimeout(()=>btn.classList.remove('wrong'), 350);
      }
    }));
  } else if(!done){
    const input = document.getElementById('ph-input');
    const check = ()=>{
      const given = input.value.trim();
      if(!given){ input.focus(); return; }
      const want = phrasePlain(p.fr), verb = (p.fr.match(/\*([^*]+)\*/) || [,''])[1];
      const exact = phNorm(given, true) === phNorm(want, true);
      const close = !exact && (phNorm(given) === phNorm(want) || phNorm(given, true, true) === phNorm(want, true, true));
      const verbOk = (' '+phNorm(given, false, true)+' ').includes(' '+phNorm(verb, false, true)+' ');
      builderTyped = {ok: exact || close, close, verbOk, given};
      builderMistake = !builderTyped.ok;
      finish(builderTyped.ok);
    };
    input.addEventListener('keydown', e=>{ if(e.key==='Enter') check(); });
    document.getElementById('ph-check').addEventListener('click', check);
    // Pasar a piezas cuenta como ayuda: la frase ya no suma como perfecta.
    document.getElementById('ph-pieces').addEventListener('click', ()=>{ q.mode = 'order'; builderMistake = true; startBuilderRoundKeep(); });
    if(!session || window.matchMedia('(hover:hover)').matches) input.focus();
  }
  if(done){
    wrap.querySelector('.ph-sentence .speak-btn').addEventListener('click', ()=>speak(phrasePlain(p.fr)));
    document.getElementById('builder-next').addEventListener('click', ()=>{
      builderIdx++;
      startBuilderRound();
      if(builderIdx >= builderQueue.length) celebrateRound(builderScore, builderQueue.length);
    });
  }
}
// Cambia a piezas sin perder la marca de error ni reiniciar la pista.
function startBuilderRoundKeep(){
  const miss = builderMistake;
  startBuilderRound();
  builderMistake = miss;
  renderBuilder();
}

/* ==================================================
   SHADOWING
================================================== */
let shadowIdx = 0;
function renderShadow(){
  sessionTick();
  const s = SHADOW_SENTENCES[shadowIdx];
  const inSes = sessionGameIs('shadow');
  document.getElementById('shadow-counter').textContent = inSes
    ? tf('shadow.counter', {n: session.shadowN+1, total: SESSION_SHADOW_LEN})
    : tf('shadow.counter', {n: shadowIdx+1, total: SHADOW_SENTENCES.length});
  document.getElementById('shadow-fr').textContent = s.fr;
  document.getElementById('shadow-es').textContent = EN(s.en, s.es);
  resetShadowSay();
}

/* ---------- Dilo tú: reconocimiento de voz en Shadowing ----------
   Graba unos segundos, los manda a /api/stt (ElevenLabs Scribe, ver
   api/stt.js) y marca en la frase qué palabras entendió el reconocedor.
   Mide si se te entiende, no la calidad fina de cada sonido, y nunca
   bloquea: es una ayuda para repetir. Si el navegador no puede grabar o el
   servicio no está, el botón se oculta. */
const MIC_MAX_MS = 9000;
const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
let micState = 'idle';       // idle | rec | wait
let micRec = null, micTimer = null;
// El botón solo aparece para las cuentas autorizadas en el servidor
// (STT_ALLOWED_EMAILS, ver api/stt.js); se pregunta al iniciar sesión.
let micAvailable = false;
async function micToken(){
  try{ return auth.currentUser ? await auth.currentUser.getIdToken() : null; }catch(e){ return null; }
}
async function checkMicAccess(){
  let ok = false;
  const token = canRecord ? await micToken() : null;
  if(token){
    try{
      const r = await fetch('api/stt', {headers:{authorization:'Bearer '+token}});
      ok = r.ok && (await r.json()).allowed === true;
    }catch(e){}
  }
  micAvailable = ok;
  if(micState !== 'rec') resetShadowSay();
}
// Cifras a palabras (0–99), como las escribe el reconocedor: 21 → "twenty one".
const SAY_ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen',
  'fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const SAY_TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function sayNumber(n){
  if(n < 20) return SAY_ONES[n];
  return SAY_TENS[Math.floor(n/10)] + (n % 10 ? ' ' + SAY_ONES[n % 10] : '');
}
function sayNorm(w){
  return w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}
// Una palabra → sus componentes comparables: contracciones expandidas, cifras
// y guiones en palabras sueltas ("don't" → do not; "twenty-one" → twenty one).
function sayExpand(word){
  return String(word).replace(/\b(\d{1,2})\b/g, (m, n)=>sayNumber(+n)).replace(/-/g, ' ')
    .replace(/[^\p{L}\p{N}'’‘`´\s]/gu, '').split(/\s+/)
    .flatMap(expandContraction).map(sayNorm).filter(Boolean);
}
function sayTokens(text){
  return String(text).split(/\s+/).flatMap(sayExpand);
}
// Parecido suficiente para dar una palabra por entendida (una letra de margen en las largas).
function sayClose(a, b){
  if(a === b) return true;
  if(Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while(i < a.length && j < b.length){
    if(a[i] === b[j]){ i++; j++; continue; }
    if(++diff > 1) return false;
    if(a.length > b.length) i++; else if(b.length > a.length) j++; else { i++; j++; }
  }
  return true;
}
/* Qué palabras de `expected` aparecen, en orden, en lo que se oyó (LCS).
   Se compara por componentes: una palabra con contracción solo cuenta si se
   oyeron todos ("I'm" se da por buena con "I am"). */
function compareSpoken(expected, heard){
  const words = String(expected).split(/\s+/).filter(w=>sayNorm(w));
  const a = [], owner = [];
  words.forEach((w, wi)=>{ sayExpand(w).forEach(tk=>{ a.push(tk); owner.push(wi); }); });
  const b = sayTokens(heard);
  const n = a.length, m = b.length;
  const dp = Array.from({length:n+1}, ()=>new Array(m+1).fill(0));
  for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--)
    dp[i][j] = sayClose(a[i], b[j]) ? dp[i+1][j+1] + 1 : Math.max(dp[i+1][j], dp[i][j+1]);
  const hit = new Array(n).fill(false);
  let i = 0, j = 0;
  while(i < n && j < m){
    if(sayClose(a[i], b[j])){ hit[i] = true; i++; j++; }
    else if(dp[i+1][j] >= dp[i][j+1]) i++; else j++;
  }
  const ok = words.map((_, wi)=>a.every((_, k)=>owner[k] !== wi || hit[k]));
  return {words, ok, score: words.length ? ok.filter(Boolean).length / words.length : 0};
}
function setMic(state){
  micState = state;
  const btn = document.getElementById('sh-mic');
  btn.classList.toggle('rec', state==='rec');
  btn.disabled = state==='wait';
  document.getElementById('sh-mic-label').textContent = t(state==='rec' ? 'mic.stop' : state==='wait' ? 'mic.wait' : 'mic.say');
}
function resetShadowSay(){
  if(micRec && micState==='rec'){ try{ micRec.onstop = null; micRec.stop(); micRec.stream.getTracks().forEach(tr=>tr.stop()); }catch(e){} }
  clearTimeout(micTimer); micRec = null;
  document.getElementById('shadow-say').style.display = micAvailable ? '' : 'none';
  document.getElementById('shadow-heard').innerHTML = '';
  setMic('idle');
}
async function recordShadow(){
  if(micState==='rec'){ clearTimeout(micTimer); micRec.stop(); return; }
  if(micState!=='idle') return;
  const target = SHADOW_SENTENCES[shadowIdx].fr;
  let stream;
  try{ stream = await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){ showToast(t('mic.denied')); return; }
  stopSpeech(); clipPlayer.pause();
  const chunks = [];
  micRec = new MediaRecorder(stream);
  micRec.ondataavailable = e=>{ if(e.data && e.data.size) chunks.push(e.data); };
  micRec.onstop = async ()=>{
    stream.getTracks().forEach(tr=>tr.stop());
    const blob = new Blob(chunks, {type: micRec.mimeType || 'audio/webm'});
    if(blob.size < 1200){ setMic('idle'); return; }          // toque accidental
    setMic('wait');
    try{
      const r = await fetch('api/stt', {method:'POST', headers:{'content-type':'application/octet-stream',
        'x-audio-type': blob.type || 'audio/webm', authorization:'Bearer '+(await micToken() || '')}, body: blob});
      if([401, 403, 404, 405, 501].includes(r.status)){ micAvailable = false; resetShadowSay(); showToast(t('mic.unavailable')); return; }
      if(!r.ok) throw new Error(r.status);
      const heard = (await r.json()).text || '';
      if(SHADOW_SENTENCES[shadowIdx].fr === target) showSpoken(target, heard);
    }catch(e){ showToast(t('mic.error')); }
    setMic('idle');
  };
  micRec.start();
  setMic('rec');
  micTimer = setTimeout(()=>{ if(micState==='rec') micRec.stop(); }, MIC_MAX_MS);
}
function showSpoken(target, heard){
  const res = compareSpoken(target, heard);
  // La propia frase muestra el resultado: lo entendido queda igual, lo demás se marca.
  let k = 0;
  document.getElementById('shadow-fr').innerHTML = target.split(/(\s+)/).map(part=>{
    if(!sayNorm(part)) return esc(part);
    return '<span class="sw '+(res.ok[k++] ? 'ok' : 'miss')+'">'+esc(part)+'</span>';
  }).join('');
  const all = res.score === 1, most = res.score >= .5;
  document.getElementById('shadow-heard').innerHTML =
    '<div class="sh-verdict '+(all ? 'ok' : most ? 'mid' : 'low')+'">'+t(all ? 'mic.all' : most ? 'mic.most' : 'mic.low')+'</div>' +
    (heard.trim() ? '<div class="sh-heard-txt">'+t('mic.heard')+' «'+esc(heard.trim())+'»</div>' : '<div class="sh-heard-txt">'+t('mic.nothing')+'</div>');
  if(all){ FX.burst(document.getElementById('shadow-fr'), 26); FX.buzz(15); sessionReward(document.getElementById('shadow-fr')); }
  else FX.buzz(most ? 10 : [30, 40, 30]);
}
document.getElementById('sh-mic').addEventListener('click', recordShadow);
document.getElementById('sh-slow').addEventListener('click', ()=>speak(SHADOW_SENTENCES[shadowIdx].fr, 0.6));
document.getElementById('sh-normal').addEventListener('click', ()=>speak(SHADOW_SENTENCES[shadowIdx].fr, 1));
document.getElementById('sh-next').addEventListener('click', ()=>{
  shadowIdx = (shadowIdx+1) % SHADOW_SENTENCES.length;
  if(sessionGameIs('shadow') && ++session.shadowN >= SESSION_SHADOW_LEN){ sessionNext(); return; }
  renderShadow();
});

/* ==================================================
   RETOS
================================================== */
function renderRetos(){
  const wrap = document.getElementById('retos-list');
  wrap.innerHTML = '';
  RETOS.forEach(r=>{
    const btn = document.createElement('button');
    btn.className = 'check-row reto';
    btn.setAttribute('role','checkbox');
    btn.setAttribute('aria-checked', retosDone[r.id] ? 'true':'false');
    btn.innerHTML =
      '<span class="cbox" aria-hidden="true"></span>' +
      '<span class="ctxt"><span class="reto-when">'+L(r.when)+'</span>' +
      '<span class="ct-title">'+L(r.title)+'</span>' +
      '<span class="ct-meta">'+L(r.desc)+'</span></span>';
    btn.dataset.reto = r.id;
    btn.addEventListener('click', async ()=>{
      retosDone[r.id] = !retosDone[r.id];
      await saveRetos();
      renderRetos();
      if(retosDone[r.id]){
        showToast(t('toast.reto'));
        rewardCheck('.check-row[data-reto="'+r.id+'"]');
        FX.confetti(document.querySelector('.check-row[data-reto="'+r.id+'"] .cbox'), 30);
      }
    });
    wrap.appendChild(btn);
  });
  const done = RETOS.filter(r=>retosDone[r.id]).length;
  document.getElementById('retos-count').textContent = done+'/'+RETOS.length;
}

/* ==================================================
   NAV / MODAL / TOAST
================================================== */
/* Cinco destinos; tres de ellos agrupan sub-secciones con pestañas:
   Aprender (Básicos, Imagier), Palabras (Repaso, Tarjetas),
   Práctica (los cinco ejercicios) y Plan (Ruta, Retos, Progreso). */
const subState = {aprender:'basicos', palabras:'repaso', practica:'quiz', plan:'ruta'};

function setSub(group, sub){
  subState[group] = sub;
  document.querySelectorAll('.subtabs[data-group="'+group+'"] .subtab').forEach(b=>{
    b.setAttribute('aria-selected', b.dataset.sub===sub ? 'true':'false');
  });
  document.querySelectorAll('.subview[data-group="'+group+'"]').forEach(v=>{
    v.classList.toggle('active', v.dataset.sub===sub);
  });
  if(group==='aprender'){ if(sub==='basicos') renderBasicos(); else renderImagier(); }
  if(group==='palabras' && sub==='repaso'){ buildReviewQueue(); renderReview(); }
}
document.querySelectorAll('.subtabs').forEach(tabs=>{
  tabs.querySelectorAll('.subtab').forEach(btn=>{
    btn.addEventListener('click', ()=>setSub(tabs.dataset.group, btn.dataset.sub));
  });
});

function switchView(view, sub){
  // Palabras, Aprender y Práctica viven dentro de Biblioteca.
  const navView = ['aprender','palabras','practica','inmersion'].includes(view) ? 'biblio' : view;
  document.querySelectorAll('.nav-item').forEach(b=>b.setAttribute('aria-selected', b.dataset.view===navView ? 'true':'false'));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+view).classList.add('active');
  window.scrollTo({top:0});
  if(view==='practica'){ buildQuiz(); buildDictee(); buildConj(); buildBuilder(); renderShadow(); }
  if(view==='inmersion') renderImmersion();
  if(subState[view]) setSub(view, sub || subState[view]);
}
document.querySelectorAll('.nav-item').forEach(btn=>{
  btn.addEventListener('click', ()=>switchView(btn.dataset.view));
});
document.querySelectorAll('.lib-card').forEach(btn=>btn.addEventListener('click', ()=>switchView(btn.dataset.go)));
document.querySelectorAll('.lib-back').forEach(btn=>btn.addEventListener('click', ()=>switchView('biblio')));
/* ==================================================
   SESIÓN GUIADA — el camino de cada día
   Hoy tiene un solo botón. La app arma la sesión (palabras que tocan + un
   ejercicio que va rotando) y lleva de un paso al siguiente reutilizando el
   Repaso y los juegos de Práctica; al final, pantalla de cierre.
   En dailyLog[día]: `_g` = ejercicio hecho hoy, `_ses` = sesión terminada
   (las claves con "_" no cuentan como tareas en las métricas).
================================================== */
const SESSION_GAMES = ['quiz','builder','dictee','conj','shadow'];
const SESSION_GAME_LEN = 6;
const SESSION_SHADOW_LEN = 5;
const SESSION_TEST_LEN = 10;      // mini-test al cerrar una unidad
const SESSION_SHORT_WORDS = 8;    // sesión corta: tarjetas
const SESSION_SHORT_GAME = 3;     // sesión corta: preguntas del ejercicio
const SESSION_BACKLOG = 15;       // con más palabras pendientes que estas se ofrece la versión corta
let session = null;   // {steps:[{type:'words'|'game', game}], idx, extra, words, score, total, shadowN}

// El ejercicio lo fija la unidad del camino; si no dice nada, rota con cada
// sesión terminada. El quiz necesita palabras ya vistas.
function nextSessionGame(hasWords){
  const here = pathToday();
  const pos = pathSteps(TODAY);        // fijo durante el día: el ejercicio no cambia al hacer la lección
  const g = unitTestToday() ? 'quiz'
    : (here && here.unit.games) ? here.unit.games[here.i % here.unit.games.length]
    : SESSION_GAMES[pos % SESSION_GAMES.length];
  const seen = allCards().some(c=>wordProgress[c.id]);
  return (g==='quiz' && !seen && !hasWords) ? 'builder' : g;
}
function renderLesson(key){
  const root = document.getElementById('lesson-body');
  if(LESSONS[key]){ lessonRun = {key, stage:'pre', sel:null}; drawLesson(); return; }
  // Lecciones de Básicos: formato de lectura.
  const body = {...basicBodies(), ...grammarBodies()}[key];
  root.innerHTML =
    '<div class="lesson">' +
      '<div class="eyebrow">'+t('ses.lesson')+'</div>' +
      '<h1 class="lesson-title">'+t('b.'+key+'.title')+'</h1>' +
      '<p class="lesson-sub">'+t('b.'+key+'.sub')+'</p>' +
      '<div class="panel list-panel"><details class="topic" open><summary></summary><div class="topic-body">'+body+'</div></details></div>' +
      '<button class="sc-btn sc-primary ses-continue" id="lesson-next">'+t('ses.lessonDone')+'</button>' +
    '</div>';
  bindSay(root);
  document.getElementById('lesson-next').addEventListener('click', sessionNext);
}

/* ---------- Lección activa (js/lessons.js) ----------
   Tres pantallas: adivinar antes de la explicación, ver el patrón con su
   regla, y sacar la respuesta de la memoria. */
let lessonRun = null;   // {key, stage:'pre'|'learn', sel}
function hl(s){ return esc(s).replace(/\*(.+?)\*/g, '<mark class="hl">$1</mark>'); }
function setSessionFrac(f){ if(session){ session.frac = f; sessionTick(); } }

function drawLesson(){
  const root = document.getElementById('lesson-body');
  const Lx = LESSONS[lessonRun.key];
  if(lessonRun.stage==='pre'){
    const pre = Lx.pre, sel = lessonRun.sel;
    setSessionFrac(sel===null ? .05 : .18);
    root.innerHTML =
      '<div class="lesson">' +
        '<div class="eyebrow">'+t('les.preEyebrow')+'</div>' +
        '<h1 class="lesson-title">'+esc(P(pre.q))+'</h1>' +
        '<p class="lesson-sub">'+t('les.preSub')+'</p>' +
        '<div class="quiz-options les-opts">' +
          pre.o.map((o,i)=>'<button class="quiz-opt'+(sel!==null ? (i===pre.a ? ' correct' : i===sel ? ' wrong' : '') : '')+'" data-i="'+i+'" '+(sel!==null?'disabled':'')+'>'+esc(P(o))+'</button>').join('') +
        '</div>' +
        (sel===null ? '' :
          '<div class="les-why"><b>'+t(sel===pre.a ? 'les.preOk' : 'les.preMiss')+'</b> '+esc(P(pre.y))+'</div>' +
          '<button class="sc-btn sc-primary ses-continue" id="lesson-go">'+t('les.toLearn')+'</button>') +
      '</div>';
    root.querySelectorAll('.quiz-opt').forEach(btn=>btn.addEventListener('click', ()=>{
      lessonRun.sel = +btn.dataset.i;
      drawLesson();
      FX.buzz(lessonRun.sel===pre.a ? 12 : 8);
    }));
    const go = document.getElementById('lesson-go');
    if(go) go.addEventListener('click', ()=>{ lessonRun.stage = 'learn'; drawLesson(); window.scrollTo({top:0}); });
    return;
  }
  setSessionFrac(.35);
  // Las lecciones que comparten clave con Básicos ofrecen el tema completo.
  const full = {...basicBodies(), ...grammarBodies()}[lessonRun.key];
  root.innerHTML =
    '<div class="lesson">' +
      '<div class="eyebrow">'+t('ses.lesson')+'</div>' +
      '<h1 class="lesson-title">'+esc(P(Lx.t))+'</h1>' +
      '<div class="les-label">'+t('les.look')+'</div>' +
      '<div class="les-exs">' +
        Lx.ex.map(e=>'<div class="les-ex" data-say="'+esc(lessonSay(e[0]))+'"><div class="les-ex-txt"><div class="les-fr">'+hl(e[0])+'</div>' +
          '<div class="les-tr">'+esc(LANG==='en' ? e[2] : e[1])+'</div></div>'+speakBtnHtml()+'</div>').join('') +
      '</div>' +
      '<div class="les-rule"><div class="les-label">'+t('les.rule')+'</div>'+esc(P(Lx.rule))+'</div>' +
      '<div class="les-tip"><div class="les-label">'+t('les.tip')+'</div>'+esc(P(Lx.tip))+'</div>' +
      (full ? '<details class="les-more"><summary>'+t('les.more')+CHEV_SVG+'</summary><div class="panel list-panel"><details class="topic" open><summary></summary><div class="topic-body">'+full+'</div></details></div></details>' : '') +
      '<button class="sc-btn sc-primary ses-continue" id="lesson-go">'+t('les.toPractice')+'</button>' +
    '</div>';
  bindSay(root);
  document.getElementById('lesson-go').addEventListener('click', ()=>{
    startQuestions(Lx.qs.map((_,qi)=>({key:lessonRun.key, qi})), {base:.35, label:t('les.practice'), last:t('ses.lessonDone')});
  });
}

/* ---------- Preguntas de lección (práctica y repaso relámpago) ----------
   Los fallos se anotan en planState.lmiss ("lección:índice") para que el
   repaso relámpago los traiga primero; al acertar se borran. */
let qRun = null;   // {items:[{key,qi}], i, order, sel, typed, opts}
function startQuestions(items, opts){
  qRun = {items, i:0, sel:null, typed:null, order:null, opts, fresh:true};
  drawQuestion();
  window.scrollTo({top:0});
}
function markLessonAnswer(it, ok){
  const id = it.key+':'+it.qi;
  planState.lmiss = planState.lmiss || {};
  if(ok) delete planState.lmiss[id]; else planState.lmiss[id] = 1;
  savePlan();
}
function drawQuestion(){
  const root = document.getElementById('lesson-body');
  const it = qRun.items[qRun.i], Lx = LESSONS[it.key], q = Lx.qs[it.qi];
  const n = qRun.items.length, last = qRun.i === n-1;
  const answered = qRun.sel !== null || qRun.typed !== null;
  const say = lessonAnswerText(q);
  const meaning = esc(LANG==='en' ? q.en : q.es);
  setSessionFrac(qRun.opts.base + (1-qRun.opts.base) * ((qRun.i + (answered ? 1 : 0)) / n));
  if(!q.w && !qRun.order) qRun.order = shuffle(q.o.map((_,i)=>i));
  const head = '<div class="review-counter">'+qRun.opts.label+' · '+tf('les.qCounter', {n:qRun.i+1, total:n})+'</div>' +
    (qRun.opts.recall ? '<div class="les-from">'+esc(P(Lx.t))+'</div>' : '');
  const nextBtn = '<button class="sc-btn sc-primary ses-continue" id="q-next">'+(last ? qRun.opts.last : t('next'))+'</button>';
  const sayBtn = say ? '<button class="speak-btn small" id="q-say" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button>' : '';
  let html;
  if(q.w){
    const r = qRun.typed;
    html = head +
      '<div class="rev-prompt les-prompt">'+meaning+'</div>' +
      '<label class="rev-ask" for="q-input">'+t('rev.ask')+'</label>' +
      '<input type="text" id="q-input" class="dictee-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="en" '+(r ? 'disabled value="'+esc(r.given)+'"' : '')+'>' +
      (!r ? '<button class="sc-btn sc-primary ses-continue" id="q-check">'+t('dictee.check')+'</button>' +
            '<button class="link-btn les-skip" id="q-skip">'+t('rev.skip')+'</button>'
          : '<div class="les-why '+(r.ok ? 'ok' : 'bad')+'"><b>'+t(r.ok ? (r.close ? 'rev.close' : 'dictee.correct') : 'les.answerIs')+'</b>' +
              '<div class="les-answer">'+esc(q.w)+' '+sayBtn+'</div>'+esc(P(q.y))+'</div>' + nextBtn);
  } else if(q.l){
    const sel = qRun.sel;
    html = head +
      '<div class="rev-prompt les-prompt les-listen"><button class="speak-btn" id="q-say" aria-label="'+t('aria.listen')+'">'+SPEAKER_SVG+'</button>' +
        '<div><div class="les-stem">'+t('les.listen')+'</div><div class="les-tr">'+t('les.listenSub')+'</div></div></div>' +
      '<div class="quiz-options les-opts">' +
        qRun.order.map(i=>'<button class="quiz-opt'+(sel!==null ? (i===q.a ? ' correct' : i===sel ? ' wrong' : '') : '')+'" data-i="'+i+'" '+(sel!==null?'disabled':'')+'>'+esc(P(q.o[i]))+'</button>').join('') +
      '</div>' +
      (sel===null ? '' : '<div class="les-why '+(sel===q.a ? 'ok' : 'bad')+'">'+esc(P(q.y))+'</div>' + nextBtn);
  } else {
    const sel = qRun.sel;
    const stem = esc(P(q.f)).replace('___', sel===null ? '<span class="les-blank">___</span>' : '<mark class="hl">'+esc(q.o[q.a])+'</mark>');
    html = head +
      '<div class="rev-prompt les-prompt"><div class="les-stem">'+stem+' '+(sel!==null ? sayBtn : '')+'</div><div class="les-tr">'+meaning+'</div></div>' +
      '<div class="quiz-options les-opts">' +
        qRun.order.map(i=>'<button class="quiz-opt'+(sel!==null ? (i===q.a ? ' correct' : i===sel ? ' wrong' : '') : '')+'" data-i="'+i+'" '+(sel!==null?'disabled':'')+'>'+esc(P(q.o[i]))+'</button>').join('') +
      '</div>' +
      (sel===null ? '' : '<div class="les-why '+(sel===q.a ? 'ok' : 'bad')+'">'+esc(P(q.y))+'</div>' + nextBtn);
  }
  root.innerHTML = '<div class="lesson les-q">'+html+'</div>';
  // De oído: suena sola al aparecer (el toque anterior ya desbloqueó el audio).
  if(q.l && !answered && qRun.fresh){ qRun.fresh = false; speak(q.l); }

  const settle = ok=>{
    markLessonAnswer(it, ok);
    drawQuestion();
    if(say && !(q.l && ok)) speak(say);
    if(ok){ const el = root.querySelector('.quiz-opt.correct, .les-why'); FX.burst(el, 22); FX.buzz(12); sessionReward(el); }
    else FX.buzz([30, 40, 30]);
  };
  if(q.w && !qRun.typed){
    const input = document.getElementById('q-input');
    const check = ()=>{
      if(!input.value.trim()){ input.focus(); return; }
      qRun.typed = checkTyped(input.value, q.w);
      settle(qRun.typed.ok);
    };
    input.addEventListener('keydown', e=>{ if(e.key==='Enter') check(); });
    document.getElementById('q-check').addEventListener('click', check);
    document.getElementById('q-skip').addEventListener('click', ()=>{ qRun.typed = {ok:false, close:false, given:''}; settle(false); });
  } else if(!q.w && qRun.sel===null){
    root.querySelectorAll('.quiz-opt').forEach(btn=>btn.addEventListener('click', ()=>{
      qRun.sel = +btn.dataset.i;
      settle(qRun.sel===q.a);
    }));
  }
  const sb = document.getElementById('q-say');
  if(sb) sb.addEventListener('click', ()=>speak(say));
  const nx = document.getElementById('q-next');
  if(nx) nx.addEventListener('click', ()=>{
    if(last){ sessionNext(); return; }
    qRun.i++; qRun.sel = null; qRun.typed = null; qRun.order = null; qRun.fresh = true;
    drawQuestion();
  });
}

/* Calentamiento de la clase: preguntas de lecciones ya vistas, falladas
   primero, más una fallada de antes (repaso espaciado). Cuántas y de qué
   depende de la clase:
   - con lección nueva: 3, de la última lección vista ("lo de ayer");
   - de práctica: 4, de las lecciones de este tema;
   - control: 6, de todas las lecciones del tema.
   Sin clase (Camino terminado): 3 de todo lo visto. */
const RECALL_LEN = 3;
const WARM_LEN = {lesson:3, practice:4, test:6};
function warmItems(){
  const base = pathSteps(TODAY), c = classAt(base);
  const seen = lessonsBefore(base);
  if(!seen.length) return [];
  let focus = seen;
  if(c && c.kind==='lesson') focus = seen.slice(-1);
  else if(c){
    const mine = c.unit.lessons.filter((k,i)=>k && LESSONS[k] && i < c.i);
    focus = c.kind==='test' ? mine : mine.slice(-2);
    if(!focus.length) focus = seen.slice(-2);
  }
  const len = c ? WARM_LEN[c.kind] : RECALL_LEN;
  const miss = planState.lmiss || {};
  const missed = x=>!!miss[x.key+':'+x.qi];
  const qsOf = keys=>{ const out = []; keys.forEach(k=>LESSONS[k].qs.forEach((_,qi)=>out.push({key:k, qi}))); return out; };
  const order = list=>shuffle(list.filter(missed)).concat(shuffle(list.filter(x=>!missed(x))));
  const older = seen.filter(k=>!focus.includes(k));
  const oldMiss = shuffle(qsOf(older).filter(missed));
  const out = order(qsOf(focus)).slice(0, len - (oldMiss.length ? 1 : 0));
  if(oldMiss.length) out.push(oldMiss[0]);
  for(const x of order(qsOf(older))){
    if(out.length >= len) break;
    if(!out.some(o=>o.key===x.key && o.qi===x.qi)) out.push(x);
  }
  return shuffle(out);
}
function sessionGameIs(game){
  const step = session && session.steps[session.idx];
  return !!(step && step.type==='game' && step.game===game);
}
function gameDetail(game){
  return tf('ses.gd.'+game, {n: game==='shadow' ? SESSION_SHADOW_LEN : SESSION_GAME_LEN});
}
// Palabras que esperan mañana: las que vencen + el cupo de nuevas.
function dueTomorrowCount(){
  const tm = dateKey(addDays(new Date(), 1));
  let due = 0, unseen = 0;
  allCards().forEach(c=>{
    const e = wordProgress[c.id];
    if(!e) unseen++; else if(e.due <= tm) due++;
  });
  return due + Math.min(NEW_CARDS_PER_DAY, unseen);
}

/* ---------- La clase del día ----------
   Núcleo: lo que hace que el día cuente, en el orden de una clase:
   calentamiento → lo nuevo → práctica (o control) → palabras. Cada paso
   lleva su id, lo que se ve en la fila y, si está pendiente, los minutos y
   el pastel de su tipo. */
const TASK_TINT = {words:'--lilac', quiz:'--sky', builder:'--peach', dictee:'--sky', conj:'--blush', shadow:'--peach'};
function coreTasks(){
  const log = todayLog(), b = dueBreakdown(), tasks = [];
  const c = todayClass(), kind = c ? c.kind : 'practice';
  // 1. Calentamiento (en el control: preguntas de las lecciones del tema)
  const warmT = t(kind==='test' ? 'cls.testQs' : kind==='practice' ? 'cls.review' : 'cls.warm');
  const warm = log._r ? null : warmItems();
  const warmD = n=>tf(kind==='test' ? 'cls.testQsD' : kind==='practice' ? 'cls.reviewD' : 'cls.warmD', {n});
  if(log._r) tasks.push({id:'recall', title:warmT, detail:t('ses.wordsDone'), done:true});
  else if(!log._ses && warm.length) tasks.push({id:'recall', title:warmT, detail:warmD(warm.length), mins:warm.length > 3 ? 3 : 2, tint:'--sky'});
  // 2. Lo nuevo
  if(c && c.lesson && log._l !== c.lesson && !log._ses)
    tasks.push({id:'lesson', key:c.lesson, title:t('cls.new'), detail:lessonTitle(c.lesson), mins:5, tint:'--mint'});
  else if(log._l) tasks.push({id:'lesson', title:t('cls.new'), detail:lessonTitle(log._l), done:true});
  // 3. Práctica o control
  if(log._g) tasks.push({id:'game', title:t(log._test ? 'cls.test' : 'cls.practiceStep'),
    detail:log._test ? tf('ses.gd.test', {n:SESSION_TEST_LEN}) : t('tab.'+log._g)+' · '+gameDetail(log._g), done:true});
  else if(!log._ses){
    const g = nextSessionGame(false), test = !!unitTestToday() && g==='quiz';
    tasks.push({id:'game', game:g, title:t(test ? 'cls.test' : 'cls.practiceStep'), mins:test ? 5 : 3, tint:test ? '--yellow' : TASK_TINT[g],
      detail:test ? tf('ses.gd.test', {n:SESSION_TEST_LEN}) : t('tab.'+g)+' · '+gameDetail(g)});
  }
  // 4. Palabras
  if(log._short){
    // Versión corta: una sola tanda de palabras, primero las que vencen.
    if(log._w || (!b.total && log._rev)) tasks.push({id:'words', title:t('ses.words'), detail:t('ses.wordsDone'), done:true});
    else if(b.total) tasks.push({id:'words', title:t('ses.words'), mins:3, tint:'--lilac',
      detail:tf('ses.wordsShort', {n:Math.min(b.total, SESSION_SHORT_WORDS), total:b.total})});
  } else {
    // Una tanda terminada queda hecha aunque después vuelvan palabras a la
    // cola (las falladas en un ejercicio): esas se ofrecen aparte, sin reabrir el núcleo.
    const seenToday = Object.values(wordProgress).some(e=>e && e.first===TODAY);
    if(log._wn || (!b.learn && seenToday)) tasks.push({id:'wnew', title:t('ses.wordsNew'), detail:t('ses.wordsDone'), done:true});
    else if(b.learn) tasks.push({id:'wnew', title:t('ses.wordsNew'), tint:'--lilac', mins:Math.max(2, Math.round(b.learn*0.4)),
      detail:tf(b.learn===1 ? 'ses.wnOne' : 'ses.wnMany', {n:b.learn})});
    if(log._wr) tasks.push({id:'wrev', title:t('ses.wordsRev'), detail:t('ses.wordsDone'), done:true});
    else if(b.review) tasks.push({id:'wrev', title:t('ses.wordsRev'), tint:'--lilac', mins:Math.max(1, Math.round(b.review*0.25)),
      detail:tf(b.review===1 ? 'ses.wrOne' : 'ses.wrMany', {n:b.review})});
  }
  return tasks;
}
// Sesión siguiente del Camino, para adelantarla en un día largo.
function advInfo(){
  const log = todayLog();
  const base = pathSteps(TODAY);
  const at = pathAt(base + 1);
  if(!at) return null;
  const u = at.unit, last = at.i === u.n-1;
  return {unit:u, i:at.i, lesson:u.lessons[at.i] || null, test:last,
    game: last ? 'quiz' : u.games ? u.games[at.i % u.games.length] : SESSION_GAMES[(base+1) % SESSION_GAMES.length]};
}
// Repaso de la noche: preguntas de la lección de hoy, horas después de verla
// (recuperar espaciado). Si hoy no hubo lección, de las dos últimas vistas.
function nightItems(){
  const log = todayLog(), miss = planState.lmiss || {};
  let keys = [log._l, log._l2].filter(k=>k && LESSONS[k]);
  if(!keys.length){
    const pos = sessionsDone(), seen = [];
    PATH_UNITS.forEach(u=>u.lessons.forEach((k,i)=>{ if(k && LESSONS[k] && u.start+i < pos) seen.push(k); }));
    keys = seen.slice(-2);
  }
  const pool = [];
  keys.forEach(k=>LESSONS[k].qs.forEach((_,qi)=>pool.push({key:k, qi})));
  const missed = shuffle(pool.filter(x=>miss[x.key+':'+x.qi]));
  const rest = shuffle(pool.filter(x=>!miss[x.key+':'+x.qi]));
  return missed.concat(rest).slice(0, RECALL_LEN);
}
// Tareas dentro de la app que se suman con más tiempo.
function extraTasks(){
  const log = todayLog(), tier = dayTier(), tasks = [];
  if(tier >= 30){
    if(log._n) tasks.push({id:'night', group:'fix', title:t('ses.night'), detail:t('ses.wordsDone'), done:true});
    else if(nightItems().length) tasks.push({id:'night', group:'fix', title:t('ses.night'), detail:t('ses.nightD'), mins:2, tint:'--sky'});
  }
  if(tier >= 60 && !log._short){
    const unseen = allCards().some(c=>!wordProgress[c.id]);
    if(log._wx) tasks.push({id:'wmore', group:'more', title:t('ses.wordsMore'), detail:t('ses.wordsDone'), done:true});
    else if(log._ses && unseen && !dueBreakdown().learn) tasks.push({id:'wmore', group:'more', title:t('ses.wordsMore'), detail:t('ses.wordsMoreD'), mins:4, tint:'--lilac'});
  }
  if(tier >= 120){
    const a = advInfo();
    if(log._adv) tasks.push({id:'adv', group:'more', title:t('ses.adv'), detail:log._l2 ? lessonTitle(log._l2) : t('ses.wordsDone'), done:true});
    else if(a){
      // Se abre con el núcleo hecho y algo distinto en medio (espaciado).
      const open = !!log._ses && !!(log._n || Object.keys(log._b || {}).length);
      tasks.push({id:'adv', group:'more', title:t('ses.adv'), mins:8, tint:'--mint', locked:!open,
        detail: !open ? t('ses.advLocked') : tf('cls.short', {n: pathSteps(TODAY)+2, t: classAt(pathSteps(TODAY)+1).title})});
    }
  }
  return tasks;
}
// Si el núcleo quedó hecho por fuera de Hoy (p. ej. repasando en Biblioteca),
// el día se marca igual, sin fiesta.
function ensureCoreMark(){
  const log = todayLog();
  if(session || log._ses) return false;
  const core = coreTasks();
  if(!core.length || !core.every(x=>x.done)) return false;
  patchToday(l=>{ l._ses = true; });
  return true;
}

function taskRowHtml(x, isNext){
  return '<li><button class="ses-step'+(x.done ? ' done' : '')+(x.locked ? ' locked' : '')+(isNext ? ' next' : '')+'" data-task="'+x.id+'"'+
      (x.tint && !x.done ? ' style="--tint:var('+x.tint+')"' : '')+(x.done ? ' disabled' : '')+(x.locked ? ' aria-disabled="true"' : '')+'>' +
    '<span class="ses-n" aria-hidden="true"></span>' +
    '<span class="ses-step-txt"><b>'+x.title+'</b><span>'+x.detail+'</span></span>' +
    (x.done ? '<span class="ses-min">'+t('ses.stepDone')+'</span>' : x.mins ? '<span class="ses-min">'+x.mins+' min</span>' : '') +
    '</button></li>';
}
const openBlocks = new Set();
function blockRowHtml(x, lvl){
  const b = x.block, kind = BLOCK_KINDS[b.kind], p = pillarById[kind.pillar];
  const res = rotate((b.res || []).map(id=>resById[id]).filter(r=>r && fitsLevel(r, lvl)), dayNumber()).slice(0, 4);
  const subs = L(SUBS_TIP[lvl]);
  return '<div class="blk'+(x.done ? ' done' : '')+'" data-slot="'+x.slot+'">' +
    '<button class="blk-check" role="checkbox" aria-checked="'+(x.done ? 'true' : 'false')+'" data-act="block" data-slot="'+x.slot+'" data-id="'+b.id+'" aria-label="'+esc(L(b.t))+'"><span class="cbox" aria-hidden="true"></span></button>' +
    '<details class="blk-body" data-slot="'+x.slot+'"'+(openBlocks.has(x.slot) ? ' open' : '')+'>' +
      '<summary><span class="blk-txt"><span class="blk-t">'+esc(L(b.t))+'</span><span class="blk-d">'+esc(L(b.d))+'</span>' +
        '<span class="blk-meta"><span class="ct-mins">'+fmtMins(b.mins)+'</span><span class="ct-pillar"><i style="background:'+p.color+'"></i>'+L(kind.name)+'</span></span></span>'+CHEV_SVG+'</summary>' +
      '<ol class="blk-steps">'+b.steps.map(s=>'<li>'+esc(L(s).replace('{subs}', subs))+'</li>').join('')+'</ol>' +
      (res.length ? '<div class="blk-res">'+res.map(resChip).join('')+'</div>' : '') +
      (x.done ? '' : '<button class="link-btn blk-swap" data-act="swap" data-slot="'+x.slot+'">'+t('blk.swap')+'</button>') +
    '</details></div>';
}

/* Deberes en Hoy: casilla, el texto y, debajo, los recursos que ayudan. */
function hwRowHtml(x){
  const h = x.c.hw, p = pillarById[h.p];
  const res = h.res.map(id=>resById[id]).filter(Boolean).slice(0, 3);
  return '<div class="hw-item'+(x.done ? ' done' : '')+'">' +
    '<button class="check-row mission" role="checkbox" aria-checked="'+(x.done ? 'true' : 'false')+'" data-act="hw" data-pos="'+x.c.pos+'">' +
      '<span class="cbox" aria-hidden="true"></span><span class="ctxt"><span class="ct-title">'+esc(h.text)+'</span>' +
      '<span class="ct-detail">'+(x.late ? tf('cls.hwLate', {n:x.c.n})+' · ' : '')+fmtMins(h.mins)+' · '+L(p.name)+'</span></span></button>' +
    (res.length && !x.done ? '<div class="blk-res hw-res">'+res.map(resChip).join('')+'</div>' : '') +
    '</div>';
}

/* Tarjeta de Hoy: la clase del día, sus deberes y, si sobra tiempo, más. */
function renderSessionCard(){
  const card = document.getElementById('session-card');
  if(!card) return;
  if(ensureCoreMark()){ renderTopStats(); renderHeatmap(); renderParcours(); }
  const log = todayLog(), tier = dayTier(), b = dueBreakdown(), lvl = pathLevel();
  const core = coreTasks(), extra = extraTasks(), blocks = dayBlocks(), hw = hwToday();
  const coreDone = !!log._ses;
  const next = core.find(x=>!x.done && !x.locked);
  const all = core.length + extra.length + blocks.length + hw.length;
  const doneN = core.concat(extra, blocks, hw).filter(x=>x.done).length;
  const allDone = all > 0 && doneN === all;
  const started = core.some(x=>x.done) || !!log._rev;
  const c = todayClass();

  card.classList.toggle('done', coreDone);
  // Cabecera: número de clase, título y objetivo (o qué viene mañana).
  const mins = core.reduce((a,x)=>a + (x.done ? 0 : x.mins || 0), 0);
  document.getElementById('ses-eyebrow').textContent = c
    ? tf('cls.of', {n:c.n, total:PATH_TOTAL}) + (coreDone ? ' · '+t('cls.doneTag') : mins ? ' · '+tf('cls.mins', {n:mins}) : '')
    : t('ses.eyebrowDone');
  document.getElementById('ses-title').textContent = c ? c.title : t('plan.finished');
  const nextC = classAt(sessionsDone());
  const hwLeft = hw.some(x=>!x.done);
  document.getElementById('ses-sub').textContent = !coreDone ? (c ? c.goal : t('plan.finishedSub'))
    : (nextC ? tf('cls.tomorrow', {n:nextC.n, t:nextC.title}) : t('ses.tomorrowNone')) + (hwLeft ? ' '+t('cls.hwLeft') : '');
  const C = 2*Math.PI*18, fill = card.querySelector('.sr-fill');
  fill.style.strokeDasharray = C;
  fill.style.strokeDashoffset = C * (1 - (all ? doneN/all : 0));
  document.getElementById('ses-ring-n').textContent = doneN+'/'+all;
  document.getElementById('ses-ring').classList.toggle('full', allDone);

  // La clase: sus pasos y un botón que los hace seguidos.
  let main = '<section class="day-group"><h3 class="day-label">'+t('day.class')+' <span>'+t('day.classNote')+'</span></h3>' +
    '<ol class="ses-steps">'+core.map(x=>taskRowHtml(x, x===next)).join('')+'</ol></section>';
  if(next) main += '<button class="ses-cta" data-act="class">'+(started ? tf('ses.goOn', {t: next.title}) : t('cls.go'))+'</button>';
  // Versión corta: solo se ofrece con cola acumulada de verdad.
  if(!coreDone && !log._w && (log._short || b.total > SESSION_BACKLOG))
    main += '<button class="link-btn ses-short" data-act="short">'+t(log._short ? 'ses.shortOff' : 'ses.short')+'</button>';

  // Deberes y, debajo, lo que se suma con "Tengo más tiempo".
  let side = '';
  if(hw.length) side += '<section class="day-group"><h3 class="day-label">'+t('day.hw')+' <span>'+t('day.hwNote')+'</span></h3>' +
    '<div class="hw-list">'+hw.map(hwRowHtml).join('')+'</div></section>';
  if(extra.length || blocks.length){
    side += '<section class="day-group"><h3 class="day-label">'+t('day.more')+' <span>'+t('day.moreNote')+'</span></h3>' +
      (extra.length ? '<ol class="ses-steps">'+extra.map(x=>taskRowHtml(x, false)).join('')+'</ol>' : '') +
      (blocks.length ? '<div class="blk-list">'+blocks.map(x=>blockRowHtml(x, lvl)).join('')+'</div>' : '') + '</section>';
  }
  const foot = '<div class="day-foot"><button class="ses-more" data-act="more">'+t(tier < TIERS[TIERS.length-1] ? 'ses.moreTime' : 'ses.moreBlock')+'</button>' +
    (coreDone ? '<button class="link-btn" data-act="practice">'+(b.total ? tf(b.total===1 ? 'ses.moreWordsOne' : 'ses.moreWords', {n: b.total}) : t('ses.morePractice'))+'</button>' : '') +
    '</div>';
  const list = document.getElementById('day-list');
  list.classList.toggle('two', !!side);
  list.innerHTML = '<div class="day-main">'+main+(side ? '' : foot)+'</div>' + (side ? '<div class="day-side">'+side+foot+'</div>' : '');

  const wk = weekMinutes();
  const week = document.getElementById('ses-week');
  week.textContent = wk ? tf('ses.week', {t: fmtMins(wk)}) : '';
}

/* Los pasos de sesión de una tarea (la adelantada de la clase lleva dos). */
function taskSteps(task){
  const id = task.id;
  if(id==='lesson') return [{type:'lesson', key:task.key}];
  if(id==='recall'){ const items = warmItems(); return items.length ? [{type:'recall', items}] : []; }
  if(id==='night'){ const items = nightItems(); return items.length ? [{type:'recall', items, night:true}] : []; }
  if(id==='words') return [{type:'words', mode:null}];
  if(id==='wnew') return [{type:'words', mode:'new'}];
  if(id==='wrev') return [{type:'words', mode:'review'}];
  if(id==='wmore') return [{type:'words', mode:'extra'}];
  if(id==='game'){
    const test = unitTestToday();
    return [{type:'game', game:task.game, test: test && task.game==='quiz' ? test.w.id : null}];
  }
  if(id==='adv'){
    const a = advInfo(), steps = [];
    if(a.lesson) steps.push({type:'lesson', key:a.lesson, adv:true});
    steps.push({type:'game', game:a.game, test: a.test ? a.unit.w.id : null, adv:true});
    return steps;
  }
  return [];
}
function openSession(steps, task){
  const log = todayLog();
  session = {steps, idx:0, task, extra:false, short:!!log._short && task!=='adv', words:null, score:null, total:null, shadowN:0};
  document.body.classList.add('in-session');
  document.getElementById('ses-track').innerHTML = '';
  runSessionStep();
}
/* Una tarea suelta = una sesión de un solo paso. Al terminar se vuelve a Hoy
   con la fila marcada. */
function startTask(id){
  const task = coreTasks().concat(extraTasks()).find(x=>x.id===id && !x.done);
  if(!task) return;
  if(task.locked){ showToast(t('ses.advLocked')); return; }
  const steps = taskSteps(task);
  if(steps.length) openSession(steps, id);
}
/* "Empezar la clase": los pasos que faltan, seguidos, como en una clase. */
function startClass(){
  const steps = coreTasks().filter(x=>!x.done && !x.locked).map(taskSteps).flat();
  if(steps.length) openSession(steps, 'class');
}
// Ronda libre con el núcleo ya hecho: palabras pendientes o, si no hay, un ejercicio.
function startSession(){
  const b = dueBreakdown();
  const steps = b.total ? [{type:'words', mode:null}] : [{type:'game', game: nextSessionGame(false), test:null}];
  session = {steps, idx:0, task:null, extra:true, short:false, words:null, score:null, total:null, shadowN:0};
  document.body.classList.add('in-session');
  document.getElementById('ses-track').innerHTML = '';
  runSessionStep();
}
// La última sesión de cada unidad cierra con un mini-test (quiz largo).
function unitTestToday(){
  const log = planState.dailyLog[TODAY] || {};
  const here = pathToday();
  return (here && !log._ses && here.i === here.unit.n-1) ? here.unit : null;
}
function stepName(step){
  const c = todayClass(), kind = c ? c.kind : 'practice';
  return step.type==='lesson' ? t('cls.new')
    : step.type==='recall' ? t(step.night ? 'ses.night' : kind==='test' ? 'cls.testQs' : kind==='practice' ? 'cls.review' : 'cls.warm')
    : step.type==='words' ? t('ses.words')
    : step.test ? t('cls.test') : t('tab.'+step.game);
}

/* Cambio de pantalla con transición (View Transitions donde exista). */
function viewSwap(fn){
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // La transición espera un fotograma; si la página no pinta (pestaña oculta,
  // ahorro de energía) no llegaría nunca. El temporizador garantiza el cambio.
  let ran = false;
  const once = ()=>{ if(!ran){ ran = true; fn(); } };
  if(!document.startViewTransition || reduce || document.hidden){ once(); return; }
  try{
    // Una transición que se salta (otra empezó, pestaña oculta) rechaza sus
    // promesas; el cambio ya se hizo, así que no es un error.
    const vt = document.startViewTransition(once);
    if(vt){ [vt.ready, vt.finished, vt.updateCallbackDone].forEach(p=>{ if(p && p.catch) p.catch(()=>{}); }); }
  }catch(e){ once(); }
  setTimeout(once, 250);
}

function runSessionStep(){
  if(!session.steps[session.idx]){ finishSession(); return; }
  viewSwap(()=>{ if(session) showSessionStep(); });
}
function showSessionStep(){
  const step = session.steps[session.idx];
  session.frac = 0;
  if(step.type==='lesson'){
    renderLesson(step.key);
    switchView('leccion');
  } else if(step.type==='recall'){
    startQuestions(step.items, {base:0, label:stepName(step), last:t('ses.finishStep'), recall:true});
    switchView('leccion');
  } else if(step.type==='words'){
    reviewMode = step.mode || null;
    switchView('palabras','repaso');
    if(session.short && reviewQueue.length > SESSION_SHORT_WORDS){
      // primero lo que vence (se olvida si no se repasa), luego lo nuevo
      reviewQueue.sort((x,y)=>!!wordProgress[y.id] - !!wordProgress[x.id]);
      reviewQueue = reviewQueue.slice(0, SESSION_SHORT_WORDS);
      renderReview();
    }
  } else {
    switchView('practica', step.game);            // arma todos los juegos
    if(step.game==='quiz' && !quizQueue.length){  // sin palabras vistas no hay quiz
      step.game = 'builder'; step.test = null; setSub('practica','builder');
    }
    // En la sesión la ronda es más corta que en la práctica libre; el
    // mini-test de unidad es un quiz completo.
    const N = step.test ? SESSION_TEST_LEN : session.short ? SESSION_SHORT_GAME : SESSION_GAME_LEN;
    if(step.game==='quiz'){ quizQueue = quizQueue.slice(0,N); renderQuiz(); }
    else if(step.game==='dictee'){ dicteeQueue = dicteeQueue.slice(0,N); renderDictee(); }
    else if(step.game==='conj'){ conjQueue = conjQueue.slice(0,N); renderConj(); }
    else if(step.game==='builder'){ buildBuilderSession(N); }
    else { session.shadowN = 0; renderShadow(); }
  }
  renderSessionBar();
  sessionTick();
}

function renderSessionBar(){
  if(!session) return;
  const n = session.steps.length;
  const step = session.steps[session.idx];
  // Los tramos se conservan entre pasos para que el relleno se anime.
  const track = document.getElementById('ses-track');
  if(track.children.length !== n) track.innerHTML = session.steps.map(()=>'<i></i>').join('');
  [...track.children].forEach((seg,i)=>{
    seg.className = i<session.idx ? 'done' : i===session.idx ? 'now' : '';
    seg.style.setProperty('--p', i<session.idx ? 1 : 0);
  });
  document.getElementById('ses-label').innerHTML = !step ? '' :
    (n > 1 ? '<span class="ses-label-n">'+tf('ses.stepOf', {n: session.idx+1, total: n}) + ' · </span>' : '') + esc(stepName(step));
}
// El tramo del paso actual se llena según lo avanzado dentro del paso.
function sessionTick(){
  if(!session) return;
  const step = session.steps[session.idx];
  const seg = document.getElementById('ses-track').children[session.idx];
  if(!step || !seg) return;
  let f = session.frac || 0;
  if(step.type==='words') f = reviewQueue.length ? reviewIdx/reviewQueue.length : 1;
  else if(step.type==='game'){
    const m = {quiz:[quizIdx,quizQueue.length], dictee:[dicteeIdx,dicteeQueue.length], conj:[conjIdx,conjQueue.length],
      builder:[builderIdx,builderQueue.length], shadow:[session.shadowN,SESSION_SHADOW_LEN]}[step.game];
    f = m[1] ? m[0]/m[1] : 0;
  }
  seg.style.setProperty('--p', Math.max(.05, Math.min(1, f)));
}
/* Acierto dentro de la sesión: una ficha sale de donde acertaste, vuela a la
   barra y el tramo da un latido. Causa y efecto a la vista. */
function sessionReward(from){
  if(!session || !from || !from.animate) return;
  const seg = document.getElementById('ses-track').children[session.idx];
  if(!seg) return;
  const a = from.getBoundingClientRect(), b = seg.getBoundingClientRect();
  const p = parseFloat(seg.style.getPropertyValue('--p')) || 0;
  const x0 = a.left + a.width/2, y0 = a.top + a.height/2;
  const x1 = b.left + b.width*p, y1 = b.top + b.height/2;
  const dot = document.createElement('i');
  dot.className = 'ses-token';
  dot.style.left = x0+'px'; dot.style.top = y0+'px';
  document.body.appendChild(dot);
  const anim = dot.animate([
    {transform:'translate(-50%,-50%) scale(.4)', opacity:0},
    {transform:'translate(-50%,-50%) scale(1.25)', opacity:1, offset:.18},
    {transform:'translate(calc(-50% + '+(x1-x0)*.55+'px),calc(-50% + '+((y1-y0)*.55-34)+'px)) scale(1)', opacity:1, offset:.6},
    {transform:'translate(calc(-50% + '+(x1-x0)+'px),calc(-50% + '+(y1-y0)+'px)) scale(.5)', opacity:.9}
  ], {duration:560, easing:'cubic-bezier(.3,.1,.2,1)'});
  anim.onfinish = ()=>{ dot.remove(); FX.pop(seg, 'seg-beat'); };
}
// Número que sube rodando hasta su valor.
function rollNumber(el, to, delay){
  if(!el || !isFinite(to)) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce || to <= 0){ el.textContent = to; return; }
  el.textContent = 0;
  const dur = Math.min(900, 350 + to*40);
  let t0 = null;
  const step = now=>{
    if(t0 === null) t0 = now + (delay||0);
    const k = Math.max(0, Math.min(1, (now - t0)/dur));
    el.textContent = Math.round(to * (1 - Math.pow(1-k, 3)));
    if(k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // Si la página no pinta, que al menos quede el valor final.
  setTimeout(()=>{ if(el.isConnected && el.textContent != to) el.textContent = to; }, dur + (delay||0) + 400);
}

/* Llamado desde la pantalla final del Repaso y de cada juego: dentro de la
   sesión cambia sus botones ("Otra vez", etc.) por un único "Continuar". */
function sessionStepEnd(kind, wrap, score, total){
  if(!session) return false;
  const step = session.steps[session.idx];
  if(!step || step.type==='lesson' || step.type==='recall' || (step.type==='words' ? kind!=='words' : step.game!==kind)) return false;
  if(kind==='words') session.words = reviewStats.reviewed;
  else { session.score = score; session.total = total; }
  // Se guarda ya, con la pantalla del resultado: quien la ve y sale sin pulsar
  // "Continuar" lo tiene hecho. Antes el mini-test volvía al día siguiente.
  recordStep(step);
  wrap.querySelectorAll('button').forEach(b=>b.remove());
  const btn = document.createElement('button');
  btn.className = 'sc-btn sc-primary ses-continue';
  btn.textContent = t(session.idx+1 < session.steps.length ? 'ses.continue' : 'ses.finishStep');
  btn.addEventListener('click', sessionNext);
  (wrap.querySelector('.review-end') || wrap).appendChild(btn);
  return true;
}

function sessionNext(){
  recordStep(session.steps[session.idx]);
  session.idx++;
  runSessionStep();
}
// Anota en el día el paso de la sesión. Se puede llamar más de una vez.
function recordStep(step){
  if(step) patchToday(log=>{
    if(step.type==='recall'){ if(step.night) log._n = 1; else log._r = 1; }
    if(step.type==='lesson'){ if(step.adv) log._l2 = step.key; else log._l = step.key; }
    if(step.type==='words' && !session.extra){
      if(step.mode==='new') log._wn = 1;
      else if(step.mode==='review') log._wr = 1;
      else if(step.mode==='extra') log._wx = 1;
      else if(session.short) log._w = 1;
    }
    if(step.type==='game'){
      if(step.adv) log._g2 = step.game;
      else if(!session.extra){
        log._g = step.game;
        if(session.total) log._gs = [session.score, session.total];
        if(step.test) log._test = 1;
      }
      if(step.test && session.total){
        planState.unitTests = planState.unitTests || {};
        planState.unitTests[step.test] = {s:session.score, t:session.total, d:TODAY};
      }
      if(step.game==='shadow') log.shadow = true;   // la tarea "Shadowing" se marca sola
    }
  });
}

/* Fin de una tarea. Tres salidas: la ronda libre y el núcleo recién completo
   tienen pantalla de cierre; cualquier otra tarea vuelve a Hoy con su fila
   marcada, que es donde se ve el avance del día. */
function finishSession(){
  if(session.extra){ showSessionEnd({extra:true}); return; }
  if(session.task==='adv'){
    patchToday(log=>{ log._adv = 1; });
    renderTopStats(); renderParcours();
    endTask('adv', t('ses.advToast'));
    return;
  }
  const log = todayLog(), core = coreTasks();
  if(!log._ses && core.length && core.every(x=>x.done)){
    const before = dayStatus(TODAY);
    patchToday(l=>{ l._ses = true; });
    showSessionEnd({before});
    return;
  }
  endTask(session.task);
}
function endTask(id, msg){
  closeSession(()=>{
    const row = document.querySelector('#day-list .ses-step[data-task="'+id+'"]');
    if(row){ FX.pop(row.querySelector('.ses-n')); FX.buzz(12); }
    FX.pop(document.getElementById('ses-ring'), 'fx-bump');
    if(msg) showToast(msg);
  });
}

/* Pantalla de cierre: qué se hizo hoy, dónde queda el Camino y qué viene. */
function showSessionEnd(o){
  const log = todayLog(), before = o.before || dayStatus(TODAY);
  renderTopStats(); renderHeatmap(); renderPillars(); renderIO(); renderDueWidgets(); renderParcours();

  const stats = [];
  const words = o.extra ? session.words : (log._rev || 0);
  if(words) stats.push([words, t(words===1 ? 'ses.statWord' : 'ses.statWords')]);
  if(o.extra){
    const game = session.steps.find(x=>x.type==='game');
    if(game && game.game==='shadow') stats.push([SESSION_SHADOW_LEN, t('ses.statShadow')]);
    else if(game && session.total) stats.push([session.score+'/'+session.total, t('tab.'+game.game)]);
  } else if(log._g==='shadow') stats.push([SESSION_SHADOW_LEN, t('ses.statShadow')]);
  else if(log._gs) stats.push([log._gs[0]+'/'+log._gs[1], log._test ? t('ses.test') : t('tab.'+log._g)]);
  const streak = document.getElementById('hoy-streak').textContent;
  stats.push([streak, t(streak==='1' ? 'streak.one' : 'streak.many')]);

  const here = o.extra ? null : pathToday();
  const unitClosed = !o.extra && log._test && here ? here.unit : null;
  // Dónde queda el módulo: la barra con la clase de hoy recién sumada.
  const c = o.extra ? null : todayClass(), mod = c && moduleOf(c.pos);
  const modDone = mod ? Math.min(mod.n, sessionsDone() - mod.start) : 0;
  const pathHtml = !mod ? '' :
    '<div class="ses-end-path"><div class="sep-t">'+tf('cls.module', {n:mod.no})+' · '+L(mod.ph.name)+' · '+tf('cls.ofModule', {n:modDone, total:mod.n})+'</div>' +
    '<span class="hp-bar"><i style="width:'+Math.round(modDone/mod.n*100)+'%"></i></span></div>';
  // Lo que viene: la lección de mañana por su nombre, o las palabras que esperan.
  const nextC = classAt(sessionsDone());
  const tm = dueTomorrowCount();
  const hwLeft = !o.extra && hwToday().some(x=>!x.done);
  const nextLine = (!o.extra && nextC) ? tf('cls.tomorrow', {n: nextC.n, t: nextC.title}) + (hwLeft ? ' '+t('cls.hwLeft') : '')
    : tm ? tf(tm===1 ? 'ses.tomorrowOne' : 'ses.tomorrow', {n: tm}) : t('ses.tomorrowNone');
  const left = o.extra ? 0 : extraTasks().filter(x=>!x.done).length + dayBlocks().filter(x=>!x.done).length;
  const sub = o.extra ? t('ses.endSubExtra') : unitClosed ? tf('cls.endTopic', {t: afterDot(L(unitClosed.w.name))})
    : (log._l && !log._test) ? tf('ses.endLearned', {t: lessonTitle(log._l)}) : t('ses.endSub');

  document.getElementById('ses-end').innerHTML =
    '<div class="ses-end-mark" aria-hidden="true"></div>' +
    '<h1 class="ses-end-title">'+(unitClosed ? t('ses.endTitleUnit') : o.extra ? t('ses.endTitleExtra') : c ? tf('cls.endTitle', {n:c.n}) : t('ses.endTitle'))+'</h1>' +
    '<p class="ses-end-sub">'+sub+'</p>' +
    '<div class="stat-strip ses-end-stats">' +
      stats.map(x=>'<div class="stat"><div class="n">'+x[0]+'</div><div class="l">'+x[1]+'</div></div>').join('') +
    '</div>' + pathHtml +
    '<p class="ses-end-next">'+nextLine+(left ? ' '+tf(left===1 ? 'ses.leftOne' : 'ses.left', {n: left}) : '')+'</p>' +
    '<button class="sc-btn sc-primary" id="ses-finish">'+t('ses.done')+'</button>';
  document.getElementById('ses-finish').addEventListener('click', ()=>closeSession());
  // Si el día acaba de completarse, la racha sube a la vista (de n-1 a n).
  const nEl = document.querySelector('#ses-end .stat:last-child .n');
  if(nEl && DAY_RANK[before] === 0 && +streak > 0){
    nEl.textContent = +streak - 1;
    setTimeout(()=>{ nEl.textContent = streak; FX.pop(nEl, 'fx-bump'); FX.buzz(14); }, 900);
  }
  session.idx = session.steps.length;
  session.finished = !o.extra;
  viewSwap(()=>switchView('sesion'));
  renderSessionBar();
  document.getElementById('ses-label').textContent = '';
  // Los números del cierre suben rodando, uno tras otro.
  document.querySelectorAll('#ses-end .stat .n').forEach((el,i,all)=>{
    if(i === all.length-1 || /\D/.test(el.textContent)) return;   // la racha tiene su propio momento
    rollNumber(el, +el.textContent, 350 + i*110);
  });
  if(!o.extra){ FX.celebrate(); FX.buzz([18, 50, 28]); }
  else FX.confetti();
}

// Salir (al terminar o a medias): lo hecho ya está guardado y Hoy lo muestra.
function closeSession(after){
  const finished = session && session.finished;
  session = null;
  reviewMode = null;
  stopSpeech(); clipPlayer.pause();
  viewSwap(()=>{
    document.body.classList.remove('in-session');
    switchView('hoy');
    renderDueWidgets(); renderTopStats(); renderHeatmap(); renderPillars(); renderIO(); renderParcours();
    if(typeof after === 'function') setTimeout(after, 320);
    // De vuelta en Hoy, lo que cambió se hace notar: el día de hoy y la racha.
    if(finished) setTimeout(()=>{
      FX.pop(document.querySelector('.wd.today .wd-dot'));
      FX.pop(document.getElementById('hoy-streak'), 'fx-bump');
    }, 420);
  });
}
document.getElementById('ses-close').addEventListener('click', ()=>closeSession());

/* Toques en la tarjeta de Hoy: empezar la clase o un paso suelto, marcar
   los deberes y lo de fuera de la app, cambiar un bloque, pedir más. */
function refreshToday(before){
  renderDueWidgets(); renderTopStats(); renderHeatmap(); renderPillars(); renderIO();
  if(before && DAY_RANK[dayStatus(TODAY)] > DAY_RANK[before]){
    FX.pop(document.getElementById('hoy-streak'), 'fx-bump');
    FX.pop(document.querySelector('.wd.today .wd-dot'));
  }
}
document.getElementById('day-list').addEventListener('click', e=>{
  const taskBtn = e.target.closest('[data-task]');
  if(taskBtn){ startTask(taskBtn.dataset.task); return; }
  const el = e.target.closest('[data-act]');
  if(!el) return;
  const act = el.dataset.act, before = dayStatus(TODAY);
  if(act==='block'){
    const on = toggleBlock(el.dataset.slot, el.dataset.id);
    refreshToday(before);
    if(on){ const box = document.querySelector('.blk[data-slot="'+el.dataset.slot+'"] .cbox'); FX.pop(box); FX.buzz(12); }
  } else if(act==='hw'){
    const on = toggleHw(+el.dataset.pos);
    refreshToday(before); renderParcours();
    if(on){ FX.pop(document.querySelector('[data-act="hw"][data-pos="'+el.dataset.pos+'"] .cbox')); FX.buzz(12); }
  } else if(act==='class'){
    startClass();
  } else if(act==='swap'){
    patchToday(log=>{ log._sw = log._sw || {}; log._sw[el.dataset.slot] = (log._sw[el.dataset.slot] || 0) + 1; });
    renderSessionCard();
  } else if(act==='short'){
    patchToday(log=>{ if(log._short) delete log._short; else log._short = 1; });
    renderSessionCard();
  } else if(act==='more'){
    // Un escalón más de tiempo; en el último, un bloque suelto.
    const tier = dayTier(), i = TIERS.indexOf(tier);
    if(i >= 0 && i < TIERS.length-1) setTier(TIERS[i+1]);
    else patchToday(log=>{ log._x = (log._x || 0) + 1; });
    renderSessionCard();
  } else if(act==='practice'){
    startSession();
  }
});
// <details> no burbujea su "toggle": se escucha en captura para recordar
// qué bloques están abiertos al repintar.
document.getElementById('day-list').addEventListener('toggle', e=>{
  const d = e.target;
  if(!d.dataset || !d.dataset.slot) return;
  if(d.open) openBlocks.add(d.dataset.slot); else openBlocks.delete(d.dataset.slot);
}, true);

/* ==================================================
   BIBLIOTECA → INMERSIÓN
   Todos los recursos de fuera de la app, por tipo. Primero los del nivel
   actual; los de más adelante quedan a la vista, apagados.
================================================== */
function renderImmersion(){
  const root = document.getElementById('imm-body');
  if(!root) return;
  const lvl = pathLevel();
  let html = '<div class="imm-tip"><div class="eyebrow">'+t('imm.subsLabel')+'</div><p>'+esc(L(SUBS_TIP[lvl]))+'</p></div>';
  RES_TYPES.forEach(ty=>{
    const list = RESOURCES.filter(r=>r.type===ty.id && (r.to == null || r.to >= lvl))
      .sort((a,b)=>((a.from || 0) > lvl) - ((b.from || 0) > lvl));
    if(!list.length) return;
    html += '<section class="panel imm-group"><h2 class="panel-title">'+L(ty.name)+'</h2><ul class="imm-list">' +
      list.map(r=>{
        const later = (r.from || 0) > lvl, url = resUrl(r), name = esc(L(r.name));
        // Con enlace, toda la tarjeta es el enlace (zona táctil amplia).
        const inner = '<span class="imm-name"><span class="imm-n">'+name+'</span>' +
            (later ? '<span class="imm-tag">'+t('imm.later')+'</span>' : '')+'</span>' +
          (r.by ? '<span class="imm-by">'+esc(r.by)+'</span>' : '') +
          '<span class="imm-note">'+esc(L(r.n))+'</span>';
        const cls = 'imm-item'+(later ? ' later' : '');
        return '<li>'+(url ? '<a class="'+cls+' link" href="'+esc(url)+'" target="_blank" rel="noopener">'+inner+'</a>'
                           : '<div class="'+cls+'">'+inner+'</div>')+'</li>';
      }).join('') + '</ul></section>';
  });
  root.innerHTML = html;
}

/* ==================================================
   AJUSTES — cuenta, idioma, tema, audio, guía y reinicio
================================================== */
function openSettings(){ document.getElementById('settings-bg').classList.add('open'); }
function closeSettings(){ document.getElementById('settings-bg').classList.remove('open'); }
document.querySelectorAll('.open-settings').forEach(b=>b.addEventListener('click', openSettings));
document.getElementById('settings-close').addEventListener('click', closeSettings);
document.getElementById('settings-bg').addEventListener('click', (e)=>{ if(e.target.id==='settings-bg') closeSettings(); });

// Escape cierra la capa que esté abierta (la de más arriba primero).
document.addEventListener('keydown', (e)=>{
  if(e.key !== 'Escape') return;
  if(document.getElementById('login-screen').classList.contains('open')) closeLogin();
  else if(session && !document.querySelector('.modal-bg.open')) closeSession();
  else if(document.getElementById('onboarding-bg').classList.contains('open')) closeOnboarding();
  else if(document.getElementById('modal-bg').classList.contains('open')) closeModal();
  else closeSettings();
});

/* ==================================================
   ONBOARDING / guía de uso
================================================== */
function openOnboarding(){
  document.getElementById('onb-title').textContent = userFirstName ? t('onb.title')+', '+userFirstName : t('onb.welcome');
  document.getElementById('onboarding-bg').classList.add('open');
}
function closeOnboarding(){
  document.getElementById('onboarding-bg').classList.remove('open');
  try{ localStorage.setItem('me-onboarded', '1'); }catch(e){}
}
// Se muestra una sola vez (primer uso); después queda accesible desde el "?".
function maybeShowOnboarding(){
  let seen = false;
  try{ seen = localStorage.getItem('me-onboarded')==='1'; }catch(e){}
  if(!seen) openOnboarding();
}
document.getElementById('help-btn').addEventListener('click', ()=>{ closeSettings(); openOnboarding(); });
document.getElementById('onb-skip').addEventListener('click', closeOnboarding);
document.getElementById('onb-start').addEventListener('click', ()=>{ closeOnboarding(); switchView('hoy'); });
document.getElementById('onboarding-bg').addEventListener('click', (e)=>{ if(e.target.id==='onboarding-bg') closeOnboarding(); });

document.getElementById('word-search').addEventListener('input', (e)=>{
  activeSearch = e.target.value.trim().toLowerCase();
  renderGrid();
});

/* ==================================================
   TEMA (claro / oscuro)
================================================== */
function applyTheme(theme){
  document.documentElement.setAttribute('data-theme', theme);
  try{ localStorage.setItem('theme', theme); }catch(e){}
  document.querySelectorAll('.theme-opt').forEach(b=>b.setAttribute('aria-pressed', b.dataset.themeOpt===theme ? 'true':'false'));
  // La barra del navegador / de estado acompaña al fondo de la app
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute('content', theme==='dark' ? '#141210' : '#FFFDF8');
}
document.querySelectorAll('.theme-opt').forEach(b=>{
  b.addEventListener('click', ()=>applyTheme(b.dataset.themeOpt));
});
applyTheme(document.documentElement.getAttribute('data-theme') || 'light');

/* ==================================================
   IDIOMA (es / en)
================================================== */
document.querySelectorAll('.lang-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>setLang(btn.dataset.lang));
});
window.onLangChange = ()=>{
  // Si el aviso de "sin voz inglesa" está visible, re-evaluarlo en el idioma nuevo
  const warn = document.getElementById('audio-warn');
  if(warn && warn.textContent) pickEnglishVoice();
  updateAuthUI(auth.currentUser);
  renderEverything();
  // renderEverything no arma estas vistas: refrescar la activa
  const active = document.querySelector('.view.active');
  const id = active ? active.id : '';
  if(id==='view-aprender'){ if(subState.aprender==='basicos') renderBasicos(); else renderImagier(); }
  else if(id==='view-palabras' && subState.palabras==='repaso') renderReview();
  else if(id==='view-practica'){ buildQuiz(); buildDictee(); buildConj(); buildBuilder(); renderShadow(); }
};
applyStaticI18n();

document.querySelectorAll('.speed-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.speed-btn').forEach(b=>b.setAttribute('aria-pressed','false'));
    btn.setAttribute('aria-pressed','true');
    speechRate = parseFloat(btn.dataset.speed);
  });
});

document.getElementById('exam-date').addEventListener('change', (e)=>{
  planState.examDate = e.target.value || '';
  savePlan();
  renderCountdown();
  renderParcours();
});

document.getElementById('hoy-plan').addEventListener('click', ()=>{
  const pos = pathSteps(TODAY), here = pathAt(pos);
  switchView('plan','ruta');
  if(!here) return;
  openWeeks.add(here.unit.w.id); openClasses.add(pos);
  const topic = document.querySelector('details.week[data-w="'+here.unit.w.id+'"]');
  if(topic) topic.open = true;
  const row = document.querySelector('details.cls[data-pos="'+pos+'"]');
  if(row){ row.open = true; row.scrollIntoView({block:'center'}); }
});

document.getElementById('exam-place').addEventListener('change', (e)=>{
  planState.examPlace = e.target.value.trim();
  e.target.value = planState.examPlace;
  savePlan();
});

let toastTimer=null;
function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>t.classList.remove('show'), 2000);
}

let modalTab = 'single';
let editingId = null;
function fillThemeSelects(){
  const opts = THEMES.map(th=>'<option value="'+th.id+'">'+esc(L(th.name))+'</option>').join('');
  document.getElementById('f-theme').innerHTML = opts;
  document.getElementById('bulk-theme').innerHTML = opts;
}
function openModal(){
  editingId = null;
  fillThemeSelects();
  document.getElementById('modal-title').textContent = t('modal.new');
  document.getElementById('modal-tabs').style.display = '';
  setModalTab('single');
  document.getElementById('modal-bg').classList.add('open');
}
function openEditModal(id){
  const card = customWords.find(c=>c.id===id);
  if(!card) return;
  editingId = id;
  fillThemeSelects();
  document.getElementById('modal-title').textContent = t('modal.edit');
  document.getElementById('modal-tabs').style.display = 'none';
  setModalTab('single');
  const clean = v => (v && v!=='—' && v!=='Sin nota de contexto') ? v : '';
  document.getElementById('f-fr').value = card.fr || '';
  document.getElementById('f-pron').value = clean(card.pron);
  document.getElementById('f-es').value = card.es || '';
  document.getElementById('f-en').value = clean(card.en);
  document.getElementById('f-exfr').value = clean(card.exFr);
  document.getElementById('f-exes').value = clean(card.exEs);
  document.getElementById('f-ctx').value = clean(card.ctx);
  document.getElementById('f-theme').value = card.theme;
  document.getElementById('modal-bg').classList.add('open');
}
function closeModal(){
  document.getElementById('modal-bg').classList.remove('open');
  ['f-fr','f-pron','f-es','f-en','f-exfr','f-exes','f-ctx'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('bulk-text').value = '';
  document.getElementById('bulk-feedback').textContent = '';
  document.getElementById('modal-tabs').style.display = '';
  editingId = null;
  setModalTab('single');
}
function setModalTab(tab){
  modalTab = tab;
  document.querySelectorAll('.modal-tabs .seg-btn').forEach(b=>b.setAttribute('aria-pressed', b.dataset.modaltab===tab ? 'true':'false'));
  document.getElementById('modal-single').style.display = tab==='single' ? '' : 'none';
  document.getElementById('modal-bulk').style.display = tab==='bulk' ? '' : 'none';
}
document.querySelectorAll('.modal-tabs .seg-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>setModalTab(btn.dataset.modaltab));
});
async function saveNewCard(){
  const fr = document.getElementById('f-fr').value.trim();
  const es = document.getElementById('f-es').value.trim();
  if(!fr || !es){ showToast(t('toast.needFields')); return; }
  const fields = {
    fr, es,
    pron: document.getElementById('f-pron').value.trim() || '—',
    en: document.getElementById('f-en').value.trim() || '—',
    exFr: document.getElementById('f-exfr').value.trim() || '—',
    exEs: document.getElementById('f-exes').value.trim() || '—',
    ctx: document.getElementById('f-ctx').value.trim() || 'Sin nota de contexto',
    theme: document.getElementById('f-theme').value
  };
  if(editingId){
    const card = customWords.find(c=>c.id===editingId);
    if(card) Object.assign(card, fields);
    await saveCustomWords();
    closeModal();
    showToast(t('toast.updated'));
  } else {
    customWords.push({id:'custom-'+Date.now(), ...fields});
    await saveCustomWords();
    closeModal();
    showToast(t('toast.added'));
  }
  renderWords();
}

async function deleteCustomWord(id){
  const card = customWords.find(c=>c.id===id);
  if(!card) return;
  if(!confirm(tf('confirm.delete', {fr: card.fr}))) return;
  customWords = customWords.filter(c=>c.id!==id);
  flippedIds.delete(id);
  if(wordProgress[id]){ delete wordProgress[id]; await saveWordProgress(); }
  await saveCustomWords();
  showToast(t('toast.deleted'));
  renderWords();
}

/* ---------- Importación masiva (JSON o CSV) ---------- */
function parseBulkWords(text, defaultTheme){
  text = text.trim();
  if(!text) return {items:[], skipped:0, error:t('bulk.pasteOne')};
  let raw = [];
  if(text[0]==='[' || text[0]==='{'){
    try{
      const parsed = JSON.parse(text);
      raw = Array.isArray(parsed) ? parsed : [parsed];
    }catch(e){
      return {items:[], skipped:0, error:tf('bulk.badJson', {err:e.message})};
    }
  } else {
    raw = text.split('\n').map(l=>l.trim()).filter(Boolean).map(line=>{
      const [fr,pron,es,en,exFr,exEs,ctx,theme] = line.split(',').map(p=>p.trim());
      return {fr,pron,es,en,exFr,exEs,ctx,theme};
    });
  }
  const items = [];
  let skipped = 0;
  raw.forEach(it=>{
    if(!it || !it.fr || !it.es){ skipped++; return; }
    items.push({
      id: 'custom-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
      fr: String(it.fr).trim(),
      pron: (it.pron && String(it.pron).trim()) || '—',
      es: String(it.es).trim(),
      en: (it.en && String(it.en).trim()) || '—',
      exFr: (it.exFr && String(it.exFr).trim()) || '—',
      exEs: (it.exEs && String(it.exEs).trim()) || '—',
      ctx: (it.ctx && String(it.ctx).trim()) || 'Sin nota de contexto',
      theme: (it.theme && THEMES.some(t=>t.id===it.theme)) ? it.theme : defaultTheme,
      ...(it.falseAmi ? {falseAmi:String(it.falseAmi).trim()} : {})
    });
  });
  return {items, skipped};
}

async function importBulkWords(){
  const text = document.getElementById('bulk-text').value;
  const defaultTheme = document.getElementById('bulk-theme').value;
  const feedback = document.getElementById('bulk-feedback');
  const {items, skipped, error} = parseBulkWords(text, defaultTheme);
  if(error){ feedback.textContent = error; feedback.className = 'toast-inline err'; return; }
  if(!items.length){ feedback.textContent = t('bulk.noneValid'); feedback.className = 'toast-inline err'; return; }
  customWords.push(...items);
  await saveCustomWords();
  closeModal();
  const skip = skipped ? tf(skipped===1 ? 'bulk.skipOne' : 'bulk.skipMany', {n:skipped}) : '';
  showToast(tf(items.length===1 ? 'bulk.importedOne' : 'bulk.importedMany', {n:items.length, skip:skip}));
  renderWords();
}

document.getElementById('open-add').addEventListener('click', openModal);
document.getElementById('cancel-add').addEventListener('click', closeModal);
document.getElementById('save-add').addEventListener('click', ()=>{
  if(modalTab==='bulk') importBulkWords(); else saveNewCard();
});
document.getElementById('modal-bg').addEventListener('click', (e)=>{ if(e.target.id==='modal-bg') closeModal(); });

document.getElementById('reset-btn').addEventListener('click', async ()=>{
  if(!confirm(t('plan.confirmReset'))) return;
  // El calendario también se reinicia: quien empieza de cero elige fecha de inicio otra vez.
  // resetAt: los otros dispositivos de la cuenta no deben volver a subir lo borrado.
  planState = { dailyLog:{}, tasks:{}, examDate: planState.examDate, examPlace: planState.examPlace, resetAt: Date.now() };
  openWeeks.clear(); openClasses.clear(); planAutoOpened = null;
  wordProgress = {};
  retosDone = {};
  if(currentUid){
    await userDoc().set({
      enParcours: JSON.stringify(planState),
      enProgress: JSON.stringify(wordProgress),
      enRetos: JSON.stringify(retosDone)
    }, {merge:true}).catch(console.error);
  }
  saveLocal();
  closeSettings();
  renderEverything();
  showToast(t('plan.resetDone'));
});

/* ==================================================
   INIT
================================================== */
function renderEverything(){
  renderTodayLabel();
  renderCountdown();
  renderHeatmap();
  renderTopStats();
  renderPillars();
  renderIO();
  renderParcours();
  renderWords();
  renderShadow();
  renderRetos();
  if(document.getElementById('view-inmersion').classList.contains('active')) renderImmersion();
}

/* ==================================================
   NAVEGADORES IN-APP (WhatsApp, Instagram, etc.)
   Estos navegadores integrados suelen restringir sessionStorage y rompen
   el flujo de login con Google. Avisamos de antemano cuando se detectan,
   y también como respaldo si el login falla por ese motivo.
================================================== */
function detectInAppBrowser(){
  const ua = navigator.userAgent || '';
  const patterns = [
    [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
    [/Instagram/i, 'Instagram'],
    [/WhatsApp/i, 'WhatsApp'],
    [/Line\//i, 'LINE'],
    [/MicroMessenger/i, 'WeChat'],
    [/TikTok|musical_ly|BytedanceWebview/i, 'TikTok'],
    [/Twitter/i, 'Twitter/X'],
    [/LinkedInApp/i, 'LinkedIn'],
    [/Snapchat/i, 'Snapchat'],
    [/Pinterest/i, 'Pinterest']
  ];
  for(const [re, name] of patterns){ if(re.test(ua)) return name; }
  return null;
}
function showInAppWarning(name){
  document.getElementById('inapp-name').textContent = name || t('inapp.otherApp');
  document.getElementById('inapp-warning').style.display = 'block';
}
const detectedInAppBrowser = detectInAppBrowser();
if(detectedInAppBrowser) showInAppWarning(detectedInAppBrowser);

// Auth
const googleProvider = new firebase.auth.GoogleAuthProvider();

function handleSignInError(e){
  console.error(e);
  const msg = (e && e.message) || '';
  const code = (e && e.code) || '';
  const looksLikeStorageIssue = /missing initial state|storage|popup/i.test(msg) || /missing-initial-state|popup-blocked|operation-not-supported-in-this-environment|web-storage-unsupported/i.test(code);
  if(looksLikeStorageIssue && detectedInAppBrowser){
    showInAppWarning(detectedInAppBrowser);
  } else if(code !== 'auth/cancelled-popup-request'){
    showToast(t('login.error') + (msg || code));
  }
}

/* Login/overlay: ahora es opcional. La app funciona sin cuenta (modo local);
   el overlay se abre desde el botón "Iniciar sesión" y se puede descartar. */
function openLogin(){ document.getElementById('login-screen').classList.add('open'); }
function closeLogin(){ document.getElementById('login-screen').classList.remove('open'); }

function updateAuthUI(user){
  const authBtn = document.getElementById('auth-btn');
  const nameEl = document.getElementById('user-name');
  const brand = document.getElementById('brand-plan');
  if(user){
    if(nameEl) nameEl.textContent = user.displayName || user.email || '';
    if(brand) brand.textContent = t('brand.sub') + (userFirstName ? ' · '+userFirstName : '');
    if(authBtn) authBtn.textContent = t('signout');
  } else {
    if(nameEl) nameEl.textContent = t('set.local');
    if(brand) brand.textContent = t('brand.sub');
    if(authBtn) authBtn.textContent = t('signin');
  }
}

let signInInProgress = false;
const signInBtn = document.getElementById('google-signin');
function doSignIn(){
  if(signInInProgress) return;
  signInInProgress = true;
  signInBtn.disabled = true;
  // Marca que, al volver con sesión, hay que fusionar el progreso local (hecho
  // sin cuenta) con la cuenta. sessionStorage sobrevive tanto al popup como a
  // una eventual redirección en la misma pestaña.
  try{ sessionStorage.setItem('me-merge-pending','1'); }catch(e){}
  const done = ()=>{ signInInProgress = false; signInBtn.disabled = false; };
  // Popup primero: se queda en la misma página. La redirección (signInWithRedirect)
  // falla en muchos navegadores móviles por el aislamiento de almacenamiento de
  // terceros — se ve la animación y se vuelve a la pantalla de inicio sin sesión.
  auth.signInWithPopup(googleProvider).then(done).catch(e=>{
    const code = (e && e.code) || '';
    if(code==='auth/popup-closed-by-user' || code==='auth/cancelled-popup-request'){
      try{ sessionStorage.removeItem('me-merge-pending'); }catch(_){}
      done();
      return;
    }
    // Popup bloqueado / no soportado → caer a redirección como respaldo.
    if(/popup-blocked|operation-not-supported-in-this-environment|web-storage-unsupported/i.test(code)){
      auth.signInWithRedirect(googleProvider).catch(err=>{ handleSignInError(err); done(); });
      return;
    }
    handleSignInError(e);
    done();
  });
}
signInBtn.addEventListener('click', doSignIn);
auth.getRedirectResult().catch(handleSignInError);

document.getElementById('auth-btn').addEventListener('click', ()=>{
  if(currentUid) auth.signOut();
  else { closeSettings(); openLogin(); }
});
document.getElementById('login-dismiss').addEventListener('click', closeLogin);
document.getElementById('login-screen').addEventListener('click', (e)=>{ if(e.target.id==='login-screen') closeLogin(); });

function hideSplash(){
  const s = document.getElementById('splash');
  if(s) s.remove();
}
function enterApp(){
  renderEverything();
  appEntered = true;
  hideSplash();
  if(!onboardingChecked){ onboardingChecked = true; maybeShowOnboarding(); }
}
// Respaldo: si Firebase nunca responde (sin red, script bloqueado), entrar
// igual en modo local para no quedar atrapado en el splash.
setTimeout(()=>{
  if(!appEntered){
    currentUid = null; userFirstName = '';
    updateAuthUI(null);
    loadLocal();
    enterApp();
  }
}, 6000);

/* Lee la nube y le suma lo hecho en este dispositivo (si es de esta cuenta,
   o si se acaba de pedir la fusión al iniciar sesión). Si la nube no responde,
   sigue con la copia local de esta cuenta y vuelve a intentarlo al recuperar
   conexión o al volver a abrir la app. */
let syncing = false;
async function syncCloud(forceMerge){
  if(!currentUid || syncing) return;
  syncing = true;
  const local = readLocal();
  const mine = !!local && (local.uid === currentUid || (forceMerge && !local.uid));
  const localState = mine ? docState(local) : null;
  planState = { dailyLog:{}, tasks:{}, examDate: DEFAULT_EXAM_DATE, examPlace: DEFAULT_EXAM_PLACE };
  wordProgress = {}; customWords = []; retosDone = {};
  const ok = await loadAll();
  if(ok){
    const before = JSON.stringify(currentDoc());
    // Si la cuenta se reinició después de la última vez que se usó este
    // dispositivo, la copia local es de antes del reinicio: no se suma.
    const stale = localState && (localState.planState.resetAt || 0) < (planState.resetAt || 0);
    if(localState && !stale) mergeLocalInto(localState);
    cloudReady = true;
    if(JSON.stringify(currentDoc()) !== before) await pushAllToCloud();
  } else {
    cloudReady = false;
    if(localState) mergeLocalInto(localState);
  }
  localOwner = currentUid;
  saveLocal();
  syncing = false;
}
async function retryCloud(){
  if(!currentUid || cloudReady || syncing || session) return;
  await syncCloud(false);
  if(cloudReady && appEntered) renderEverything();
}
window.addEventListener('online', retryCloud);
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState === 'visible') retryCloud(); });

auth.onAuthStateChanged(async (user)=>{
  if(user){
    currentUid = user.uid;
    userFirstName = firstNameFrom(user);
    updateAuthUI(user);
    closeLogin();
    let pending = false;
    try{ pending = sessionStorage.getItem('me-merge-pending')==='1'; }catch(e){}
    await syncCloud(pending);
    if(pending){ try{ sessionStorage.removeItem('me-merge-pending'); }catch(e){} if(cloudReady) showToast(t('toast.synced')); }
    enterApp();
    checkMicAccess();
  } else {
    currentUid = null;
    cloudReady = false;
    userFirstName = '';
    updateAuthUI(null);
    // Modo local: cargar el progreso guardado en este dispositivo.
    planState = { dailyLog:{}, tasks:{}, examDate: DEFAULT_EXAM_DATE, examPlace: DEFAULT_EXAM_PLACE };
    wordProgress = {}; customWords = []; retosDone = {};
    loadLocal();
    enterApp();
    checkMicAccess();
  }
});

/* Barra de navegación: se encoge al deslizar hacia abajo y vuelve al subir
   (el tamaño solo cambia en la app instalada; ver styles.css). */
(function(){
  const nav = document.querySelector('.nav-list');
  if(!nav) return;
  let lastY = window.scrollY;
  window.addEventListener('scroll', ()=>{
    const y = window.scrollY, dy = y - lastY;
    if(Math.abs(dy) < 6) return;
    nav.classList.toggle('compact', dy > 0 && y > 40);
    lastY = y;
  }, {passive:true});
})();

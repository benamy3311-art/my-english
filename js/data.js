/* Contenido de estudio bilingüe (es/en) de My English.
   NOMBRE HEREDADO: en tarjetas y frases el campo `fr` (y exFr, cc-fr, etc.)
   contiene el texto EN INGLÉS (la lengua que se aprende), aunque se llame
   `fr`: el motor lo usa en muchos sitios y no se renombra. El inglés que se
   aprende nunca se traduce.
   Los campos con {es,en} se leen con L() desde app.js: `es` es la explicación
   en español (con el contraste con el español) y `en` la misma idea en inglés
   sencillo (B1): es el modo inmersión de la interfaz, no una traducción para
   anglohablantes. En las tarjetas SEED: es = significado en español, en =
   definición breve en inglés sencillo, exFr = ejemplo en inglés, exEs = su
   traducción (no hay exEn: el motor cae a exEs), ctx/ctxEn = nota de uso.
   Inglés americano. Las pistas `pron` son respellings para hispanohablantes:
   sílaba tónica en MAYÚSCULAS con tilde en su vocal, th = th, sh = sh,
   ch = ch, y = sonido de «yes» en judge (dʒ), j = h aspirada, iu = you. */

const DAILIES = [
  {id:'musique', core:false, ctxBlock:'manana', pillar:'CO', io:'in', mins:'~20 min',
   title:{es:'Música o podcast en inglés', en:'English music or a podcast'},
   detail:{es:'en tus trayectos o caminatas', en:'on your commute or walk'}},
  {id:'anki', core:true, ctxBlock:'trabajo', pillar:'CE', io:'in', mins:'15 min',
   title:{es:'Carnet de palabras', en:'Word deck'},
   detail:{es:'10–15 fichas en ratos libres', en:'10–15 cards in spare moments'}},
  {id:'ecrire', core:false, ctxBlock:'trabajo', pillar:'PE', io:'out',
   title:{es:'Escribir 3 frases', en:'Write 3 sentences'},
   detail:{es:'sobre tu día; guárdalas para corregirlas con tu profesor o una IA', en:'about your day; save them to correct with your teacher or an AI'}},
  {id:'ecoute', core:true, ctxBlock:'noche', pillar:'CO', io:'in', mins:'15–20 min',
   title:{es:'Escucha activa con transcripción', en:'Active listening with transcript'},
   detail:{es:'un podcast para estudiantes de inglés', en:'an English learner podcast'}},
  {id:'claude', core:true, ctxBlock:'noche', pillar:'PE', io:'out', mins:'10 min',
   title:{es:'Chat en inglés', en:'Chat in English'},
   detail:{es:'conversación + corrección con tu profesor o una IA', en:'conversation + correction with your teacher or an AI'}},
  {id:'shadow', core:false, ctxBlock:'noche', pillar:'PO', io:'out', mins:'10 min',
   title:{es:'Shadowing', en:'Shadowing'},
   detail:{es:'5–10 frases en voz alta', en:'5–10 sentences out loud'}}
];

const PILLARS = [
  {id:'CO', name:{es:'Comprensión oral',   en:'Listening'}, short:{es:'Comp. oral',    en:'Listening'}, color:'#2A93A8', weak:true},
  {id:'CE', name:{es:'Comprensión escrita',en:'Reading'},   short:{es:'Comp. escrita', en:'Reading'},   color:'#2F6BDE', weak:false},
  {id:'PO', name:{es:'Producción oral',    en:'Speaking'},  short:{es:'Prod. oral',    en:'Speaking'},  color:'#D0483C', weak:false},
  {id:'PE', name:{es:'Producción escrita', en:'Writing'},   short:{es:'Prod. escrita', en:'Writing'},   color:'#8A5CC7', weak:false}
];
const pillarById = Object.fromEntries(PILLARS.map(p=>[p.id,p]));

/* ==================================================
   PLAN POR FASES
================================================== */
/* Cada bloque declara cuándo toca: `span:[desde,hasta]` son semanas contadas
   desde la fecha de inicio del plan; `daysLeft:[desde,hasta]` (modo examen) son
   los días que faltan para el examen. Con eso la app sabe qué bloque es el
   de "esta semana" (ver currentPlanBlock en app.js). En las semanas del
   Camino (w1–w11) las tareas ya no se pintan, pero se mantienen. */
const PHASES = [
  {
    id:'l1', color:'#D08A1E',
    name:{es:'Sonido y supervivencia', en:'Sound and survival'},
    dur:{es:'Semanas 1–4 · el oído primero', en:'Weeks 1–4 · ear first'},
    weeks:[
      {id:'w1', span:[1,1], name:{es:'Semana 1 · El sonido', en:'Week 1 · The sound'},
        goal:{es:'Objetivo: que el inglés hablado deje de sonar a ruido.', en:'Goal: make spoken English stop sounding like noise.'},
        tasks:[
          {es:'Ver 2 videos sobre los sonidos del inglés para hispanohablantes (vocal corta y larga, th, la h aspirada)', en:'Watch 2 videos about English sounds for Spanish speakers (short and long vowels, th, the breathy h)'},
          {es:'Aprender las primeras 10 fichas del tema Supervivencia en el Carnet', en:'Learn the first 10 cards of the Survival theme in the deck'},
          {es:'Dominar 20 frases de supervivencia (hello, thank you, could I have…, where is…)', en:'Master 20 survival phrases (hello, thank you, could I have…, where is…)'},
          {es:'Pide a tu profesor o a una IA tu primera mini-clase: saludos y presentarse', en:'Ask your teacher or an AI for your first mini-lesson: greetings and introducing yourself'}
        ]},
      {id:'w2', span:[2,2], name:{es:'Semana 2 · La base', en:'Week 2 · The basics'},
        goal:{es:'Objetivo: acento de palabra, pronombres y to be / to have sin dudar.', en:'Goal: word stress, pronouns and to be / to have without hesitating.'},
        tasks:[
          {es:'Practicar el acento de palabra con 10 palabras de dos sílabas (TA-ble, be-GIN), 5 min/día, grabándote', en:'Practice word stress with 10 two-syllable words (TA-ble, be-GIN), 5 min/day, recording yourself'},
          {es:'Conjugar to be y to have en presente sin pensar (I am, she has…)', en:'Use to be and to have in the present without thinking (I am, she has…)'},
          {es:'Presentarte por escrito en inglés y pedir corrección (profesor o IA)', en:'Introduce yourself in writing in English and get it corrected (teacher or AI)'},
          {es:'Escuchar tu primer episodio de un podcast para estudiantes de inglés (aunque entiendas 30%)', en:'Listen to your first English learner podcast episode (even if you understand 30%)'}
        ]},
      {id:'w3', span:[3,3], name:{es:'Semana 3 · El inglés conectado', en:'Week 3 · Connected English'},
        goal:{es:'Objetivo: entender por qué el inglés hablado «se pega».', en:'Goal: understand why spoken English ‘runs together’.'},
        tasks:[
          {es:'Estudiar el inglés conectado y las formas débiles (turn it off, a cup of tea)', en:'Study connected speech and weak forms (turn it off, a cup of tea)'},
          {es:'Números 0–100 (¡13 o 30!), días, fechas y la hora', en:'Numbers 0–100 (13 or 30!), days, dates and telling time'},
          {es:'Artículos: a, an, the o ninguno (comparar con español)', en:'Articles: a, an, the or none (compare with Spanish)'},
          {es:'Roleplay con tu profesor o una IA: presentarte y hacer small talk básico', en:'Roleplay with your teacher or an AI: introduce yourself and make basic small talk'}
        ]},
      {id:'w4', span:[4,4], name:{es:'Semana 4 · Primera estación', en:'Week 4 · First checkpoint'},
        goal:{es:'Objetivo: el presente automatizado y tu primer texto propio.', en:'Goal: an automatic present tense and your first own text.'},
        tasks:[
          {es:'Presente simple con la -s de he, she, it (she works, he lives) y decir que no (I don’t, she doesn’t)', en:'Present simple with the -s for he, she, it (she works, he lives) and saying no (I don’t, she doesn’t)'},
          {es:'Escribir tu auto-presentación de 8–10 frases, corregida por tu profesor o una IA', en:'Write your 8–10 sentence self-introduction, corrected by your teacher or an AI'},
          {es:'Escuchar un episodio completo de un podcast para estudiantes, con transcripción', en:'Listen to a full learner-podcast episode with the transcript'},
          {es:'Carnet: temas Supervivencia y Frecuentes en marcha; pide una tanda nueva a tu profesor o a una IA', en:'Deck: Survival and Core themes underway; ask your teacher or an AI for a new batch'}
        ]}
    ]
  },
  {
    id:'l2', color:'#2F6BDE',
    name:{es:'Base A2 → B1', en:'A2 → B1 foundation'},
    dur:{es:'Semanas 5–12 · construir el motor', en:'Weeks 5–12 · build the engine'},
    weeks:[
      {id:'w5', span:[5,6], name:{es:'Semanas 5–6 · El pasado', en:'Weeks 5–6 · The past'},
        goal:{es:'Objetivo: contar lo que hiciste ayer.', en:'Goal: tell what you did yesterday.'},
        tasks:[
          {es:'Pasado simple: regulares con -ed e irregulares frecuentes (went, had, saw, got)', en:'Past simple: regular -ed verbs and common irregulars (went, had, saw, got)'},
          {es:'Vocabulario de comida y café + roleplay «en el café» con tu profesor o una IA (could I have…, I’d like…)', en:'Food and café vocabulary + ‘at the café’ roleplay with your teacher or an AI (could I have…, I’d like…)'},
          {es:'Contar tu fin de semana en inglés (a tu profesor o a una IA), 2 veces', en:'Tell your weekend in English (to your teacher or an AI), twice'},
          {es:'Carnet: llegar a ~150 fichas totales (pide tandas nuevas a tu profesor o a una IA)', en:'Deck: reach ~150 total cards (ask your teacher or an AI for new batches)'}
        ]},
      {id:'w6', span:[7,8], name:{es:'Semanas 7–8 · En ruta', en:'Weeks 7–8 · On the road'},
        goal:{es:'Objetivo: hablar de planes, pedir direcciones y hacer preguntas.', en:'Goal: talk about plans, ask for directions and ask questions.'},
        tasks:[
          {es:'Futuro con going to y will para hablar de planes', en:'The future with going to and will to talk about plans'},
          {es:'Direcciones, transporte y ciudad (turn left, go straight, next to, the subway station)', en:'Directions, transport and the city (turn left, go straight, next to, the subway station)'},
          {es:'Agendar y tener tu primera clase de conversación (tutor en línea o tu profesor)', en:'Book and take your first conversation lesson (online tutor or your teacher)'},
          {es:'Roleplay (profesor o IA): perdido en una ciudad nueva pidiendo indicaciones', en:'Roleplay (teacher or AI): lost in a new city asking for directions'}
        ]},
      {id:'w7', span:[9,10], name:{es:'Semanas 9–10 · Contar historias', en:'Weeks 9–10 · Telling stories'},
        goal:{es:'Objetivo: describir y narrar el pasado; decir desde cuándo.', en:'Goal: describe and narrate the past; say how long.'},
        tasks:[
          {es:'Pasado continuo vs pasado simple: el decorado y la acción (I was cooking when you called)', en:'Past continuous vs past simple: the scene and the action (I was cooking when you called)'},
          {es:'Describir tu rutina en inglés con verbos de partícula (get up, go out, pick up), con tu profesor o una IA', en:'Describe your routine in English with phrasal verbs (get up, go out, pick up), with your teacher or an AI'},
          {es:'Empezar una serie en inglés con subtítulos en INGLÉS', en:'Start a series in English with ENGLISH subtitles'},
          {es:'Segunda clase de conversación: contar una anécdota en pasado y decir desde cuándo (for, since)', en:'Second conversation lesson: tell an anecdote in the past and say how long (for, since)'}
        ]},
      {id:'w8', span:[11,12], name:{es:'Semanas 11–12 · Cierre de la base', en:'Weeks 11–12 · Closing the foundation'},
        goal:{es:'Objetivo: pronombres, posesivos y comparar; cerrar la base con una prueba real.', en:'Goal: pronouns, possessives and comparing; close the foundation with a real test.'},
        tasks:[
          {es:'Pronombres objeto y posesivos: me, him, them / his, her, their (la trampa del «su»)', en:'Object pronouns and possessives: me, him, them / his, her, their (the ‘su’ trap)'},
          {es:'Hacer un test de nivel A2 de práctica online y anotar el resultado', en:'Take an online A2 practice test and write down your score'},
          {es:'Conversación de 15 minutos seguidos con tutor sin cambiar a español', en:'15 straight minutes of conversation with a tutor without switching to Spanish'},
          {es:'Carnet: ~250 fichas con el 70% aprendidas · repaso general (profesor o IA)', en:'Deck: ~250 cards with 70% learned · general review (teacher or AI)'}
        ]}
    ]
  },
  {
    id:'l3', color:'#3A9163',
    name:{es:'Hacia B2', en:'Towards B2'},
    dur:{es:'Meses 4–6 · despegue', en:'Months 4–6 · takeoff'},
    weeks:[
      {id:'w9', span:[13,16], name:{es:'Mes 4 · La opinión', en:'Month 4 · Opinions'},
        goal:{es:'Objetivo: opinar, matizar y usar condicionales.', en:'Goal: give opinions, add nuance and use conditionals.'},
        tasks:[
          {es:'Opinar y matizar: I think, in my view, I’d say… / however, although, so', en:'Giving opinions and nuance: I think, in my view, I’d say… / however, although, so'},
          {es:'Condicionales: if it rains, I’ll stay home / if I had time, I would travel', en:'Conditionals: if it rains, I’ll stay home / if I had time, I would travel'},
          {es:'Debatir un tema en inglés con tu profesor o una IA (tecnología, economía, lo que te guste)', en:'Debate a topic in English with your teacher or an AI (tech, economics, whatever you like)'},
          {es:'Fijar una clase de conversación semanal como hábito no negociable y escuchar tu podcast a velocidad 1.25x', en:'Make a weekly conversation lesson a non-negotiable habit and listen to your podcast at 1.25x speed'}
        ]},
      {id:'w10', span:[17,20], name:{es:'Mes 5 · La inmersión', en:'Month 5 · Immersion'},
        goal:{es:'Objetivo: el inglés de verdad: pasiva, estilo indirecto, phrasal verbs.', en:'Goal: real English: the passive, reported speech, phrasal verbs.'},
        tasks:[
          {es:'Terminar una temporada completa de una serie en inglés (subtítulos en inglés)', en:'Finish a full season of a series in English (English subtitles)'},
          {es:'Probar un podcast para nativos a ritmo normal y apuntar 5 frases nuevas por episodio', en:'Try a native-speaker podcast at normal speed and note 5 new phrases per episode'},
          {es:'Escribir un texto de 150 palabras por semana, corregido por tu profesor o una IA', en:'Write a 150-word text per week, corrected by your teacher or an AI'},
          {es:'Carnet: agregar el vocabulario de tu campo (estudios, trabajo o intereses) y los phrasal verbs de cada día', en:'Deck: add vocabulary from your own field (studies, work or interests) and everyday phrasal verbs'}
        ]},
      {id:'w11', span:[21,24], name:{es:'Mes 6 · Con soltura', en:'Month 6 · Fluency'},
        goal:{es:'Objetivo: reuniones, llamadas, correos, presentar y hablar de tu experiencia.', en:'Goal: meetings, calls, emails, presenting and talking about your experience.'},
        tasks:[
          {es:'Hablar un minuto seguido sin parar sobre un tema (first, then, finally), grabándote', en:'Speak for a full minute without stopping on a topic (first, then, finally), recording yourself'},
          {es:'Escribir correos (pedir, agradecer, disculparse) y simular una llamada o videollamada', en:'Write emails (asking, thanking, apologizing) and simulate a phone or video call'},
          {es:'Simular una reunión (interrumpir, aclarar, resumir) y presentar algo 3 minutos, con tu profesor o una IA', en:'Simulate a meeting (interrupting, clarifying, summing up) and present something for 3 minutes, with your teacher or an AI'},
          {es:'Hablar de tu experiencia (I’ve been…, I was in charge of…) durante 30 minutos con un tutor y hacer una auditoría de errores frecuentes', en:'Talk about your experience (I’ve been…, I was in charge of…) for 30 minutes with a tutor and audit your frequent mistakes'}
        ]}
    ]
  },
  {
    id:'ld', color:'#8A5CC7',
    name:{es:'Modo examen — recta final', en:'Exam mode — final stretch'},
    dur:{es:'Últimas 8 semanas antes del examen', en:'Last 8 weeks before the exam'},
    weeks:[
      {id:'d1', daysLeft:[60,46], name:{es:'J-60 · El diagnóstico', en:'D-60 · The diagnosis'},
        goal:{es:'Objetivo: saber exactamente dónde estás frente al formato real.', en:'Goal: know exactly where you stand against the real format.'},
        tasks:[
          {es:'Confirmar inscripción, sede y fecha exacta con tu centro examinador (¡y ponerla en el contador!)', en:'Confirm registration, venue and exact date with your exam center (and put it in the countdown!)'},
          {es:'Descargar los exámenes de muestra oficiales de tu prueba (B2 First, IELTS, TOEIC o Linguaskill) y leer el formato, las partes y los tiempos', en:'Download the official sample exams for your test (B2 First, IELTS, TOEIC or Linguaskill) and read the format, the parts and the timings'},
          {es:'Hacer un examen de muestra COMPLETO y cronometrado, sin ayuda', en:'Take a FULL, timed sample exam, without help'},
          {es:'Identificar tu competencia más débil de las 4 y comentarla con tu profesor o una IA para ajustar el plan', en:'Identify your weakest of the 4 skills and discuss it with your teacher or an AI to adjust the plan'}
        ]},
      {id:'d2', daysLeft:[45,31], name:{es:'J-45 · Lo escrito', en:'D-45 · The written part'},
        goal:{es:'Objetivo: dominar los formatos de writing de tu examen y el tiempo de lectura.', en:'Goal: master the writing formats of your exam and your reading speed.'},
        tasks:[
          {es:'Practicar el texto de opinión o ensayo con estructura fija: introducción, dos argumentos, conclusión', en:'Practice the opinion essay with a fixed structure: introduction, two arguments, conclusion'},
          {es:'Practicar el correo o la carta (formal e informal): registro, fórmulas de inicio y cierre, y el número de palabras que pide tu examen', en:'Practice the email or letter (formal and informal): register, opening and closing phrases, and the word count your exam asks for'},
          {es:'2 producciones escritas por semana corregidas con la rúbrica oficial (contenido, organización, vocabulario y gramática; profesor o IA)', en:'2 written productions per week corrected with the official rubric (content, organization, vocabulary and grammar; teacher or AI)'},
          {es:'3 audios de listening y 3 textos de reading de muestra por semana, cronometrados', en:'3 sample listening audios and 3 reading texts per week, timed'}
        ]},
      {id:'d3', daysLeft:[30,8], name:{es:'J-30 · Lo oral', en:'D-30 · The speaking part'},
        goal:{es:'Objetivo: que ninguna de las partes del speaking te sorprenda.', en:'Goal: let no part of the speaking test surprise you.'},
        tasks:[
          {es:'Parte de preguntas personales: responder en 2–3 frases sobre ti, tu entorno y tus planes, con tu profesor o una IA', en:'The personal questions part: answer in 2–3 sentences about yourself, your surroundings and your plans, with your teacher or an AI'},
          {es:'Turno largo de 1 minuto (comparar dos fotos o hablar de un tema): preparar 10 temas típicos B2 con estructura first, then, finally', en:'The 1-minute long turn (comparing two photos or talking about a topic): prepare 10 typical B2 topics with a first, then, finally structure'},
          {es:'Tarea en pareja y discusión: simular con un tutor o tu profesor, 2 sesiones (pedir opinión, proponer, llegar a un acuerdo)', en:'The pair task and discussion: simulate with a tutor or your teacher, 2 sessions (asking opinions, suggesting, reaching agreement)'},
          {es:'Memorizar conectores y frases útiles de examen: in my opinion, on the other hand, what do you think?', en:'Memorize connectors and useful exam phrases: in my opinion, on the other hand, what do you think?'}
        ]},
      {id:'d4', daysLeft:[7,0], name:{es:'Semana J · La llegada', en:'Exam week · The arrival'},
        goal:{es:'Objetivo: llegar descansado y sin sorpresas logísticas.', en:'Goal: arrive rested with no logistical surprises.'},
        tasks:[
          {es:'Simulacro general completo cronometrado (las 4 competencias en un día)', en:'Full timed general mock exam (all 4 skills in one day)'},
          {es:'Repasar SOLO errores frecuentes (profesor o IA) — nada de contenido nuevo', en:'Review ONLY frequent mistakes (teacher or AI) — no new content'},
          {es:'Logística: documento de identidad original, dirección de la sede, hora de llegada', en:'Logistics: original ID, venue address, arrival time'},
          {es:'Día antes del examen: descanso total. La víspera no se estudia, se duerme', en:'Day before the exam: total rest. The eve is for sleeping, not studying'}
        ]}
    ]
  }
];

/* ==================================================
   RETOS DE INMERSIÓN (progresivos)
================================================== */
const RETOS = [
  {id:'r1', when:{es:'Semana 1', en:'Week 1'}, title:{es:'Cambiar el asistente de voz a inglés', en:'Switch your voice assistant to English'},
   desc:{es:'En los ajustes del celular: asistente de voz → Idioma → English (US). Bajo riesgo: si no te entiende, no pasa nada.', en:'In your phone settings: voice assistant → Language → English (US). Low risk: if it doesn’t understand you, nothing happens.'}},
  {id:'r2', when:{es:'Semana 2', en:'Week 2'}, title:{es:'Pensar en voz alta en inglés', en:'Think out loud in English'},
   desc:{es:'Cinco minutos al día mientras cocinas o caminas: di en inglés lo que haces (I’m making coffee, I’m turning left). Sin público y sin errores que valgan.', en:'Five minutes a day while you cook or walk: say in English what you are doing (I’m making coffee, I’m turning left). No audience, and no mistake counts.'}},
  {id:'r3', when:{es:'Semana 3', en:'Week 3'}, title:{es:'Etiquetar 10 objetos de tu casa', en:'Label 10 objects in your home'},
   desc:{es:'Nevera, espejo, puerta, escritorio… el nombre en inglés pegado en un post-it. Exposición pasiva gratis.', en:'Fridge, mirror, door, desk… the English name stuck on a post-it. Free passive exposure.'}},
  {id:'r4', when:{es:'Semana 4', en:'Week 4'}, title:{es:'Un episodio de podcast completo sin pausar', en:'A full podcast episode without pausing'},
   desc:{es:'Un episodio para estudiantes de inglés, aunque entiendas el 40%. El objetivo es aguantar el ritmo real.', en:'An English-learner episode, even if you understand 40%. The goal is keeping up with the real pace.'}},
  {id:'r5', when:{es:'Mes 2', en:'Month 2'}, title:{es:'Trayectos 100% en inglés, permanente', en:'Commutes 100% in English, permanently'},
   desc:{es:'El audio de tus trayectos deja de ser en español para siempre: música con letra, podcasts, lo que sea, pero en inglés.', en:'Your commute audio stops being in Spanish for good: songs with lyrics, podcasts, anything, but in English.'}},
  {id:'r6', when:{es:'Mes 2', en:'Month 2'}, title:{es:'El celular entero en inglés', en:'Your whole phone in English'},
   desc:{es:'Ajustes → General → Idioma. Ya vas a reconocer Settings, Notifications, Battery…', en:'Settings → General → Language. You’ll already recognize Settings, Notifications, Battery…'}},
  {id:'r7', when:{es:'Mes 3', en:'Month 3'}, title:{es:'Una serie sin subtítulos en español', en:'A series without Spanish subtitles'},
   desc:{es:'Se acabaron los subtítulos en español. Audio en inglés + subtítulos en inglés; y cuando puedas, ninguno.', en:'No more Spanish subtitles. English audio + English subtitles; and when you can, none.'}},
  {id:'r8', when:{es:'Mes 3', en:'Month 3'}, title:{es:'Un mensaje de voz en inglés', en:'A voice message in English'},
   desc:{es:'Manda un audio de un minuto en inglés a un amigo, a tu profesor o a una IA, contando tu día. Sin repetirlo veinte veces: el primero que salga.', en:'Send a one-minute voice message in English to a friend, your teacher or an AI, telling about your day. Don’t redo it twenty times: send the first one.'}},
  {id:'r9', when:{es:'Mes 4', en:'Month 4'}, title:{es:'Un grupo o quedada de conversación', en:'A conversation group or meetup'},
   desc:{es:'Apúntate a un intercambio de idiomas, un club de conversación o una quedada en línea y aguanta una hora hablando en inglés con gente real.', en:'Join a language exchange, a conversation club or an online meetup and last one hour talking in English with real people.'}},
  {id:'r10', when:{es:'Mes 4', en:'Month 4'}, title:{es:'Diario nocturno: 3 frases en inglés', en:'Night journal: 3 sentences in English'},
   desc:{es:'Cada noche, 3 frases sobre tu día. Output escrito sin excusas.', en:'Every night, 3 sentences about your day. Written output, no excuses.'}},
  {id:'r11', when:{es:'Mes 5', en:'Month 5'}, title:{es:'Un video nativo de YouTube sin subtítulos', en:'A native YouTube video without subtitles'},
   desc:{es:'Un tema que ya conozcas, para que el contexto te ayude.', en:'A topic you already know, so context helps you.'}},
  {id:'r12', when:{es:'Mes 6', en:'Month 6'}, title:{es:'Día completo de contenido solo en inglés', en:'A full day of English-only content'},
   desc:{es:'Música, videos, redes: 24 horas sin consumir nada en español. El examen final de inmersión.', en:'Music, videos, social media: 24 hours without consuming anything in Spanish. The final immersion exam.'}}
];

/* ==================================================
   SHADOWING — banco de frases
   (fr = frase en inglés; es = traducción; en = qué quiere decir, en inglés sencillo)
================================================== */
const SHADOW_SENTENCES = [
  {fr:"Hi, could I have a coffee, please?", es:"Hola, ¿me pone un café, por favor?", en:"A polite way to order a coffee."},
  {fr:"My name is Anna and I live in Denver.", es:"Me llamo Anna y vivo en Denver.", en:"Saying your name and where you live."},
  {fr:"Excuse me, where is the subway station?", es:"Disculpe, ¿dónde está la estación de metro?", en:"Asking a stranger for directions."},
  {fr:"I don't understand. Could you say that again, please?", es:"No entiendo. ¿Puede repetirlo, por favor?", en:"Asking someone to repeat what they said."},
  {fr:"I work in an office downtown.", es:"Trabajo en una oficina en el centro.", en:"Saying where you work."},
  {fr:"What do you recommend?", es:"¿Qué me recomienda?", en:"Asking for advice in a restaurant or shop."},
  {fr:"I go to the gym three times a week.", es:"Voy al gimnasio tres veces por semana.", en:"Talking about a habit and how often you do it."},
  {fr:"How much is it? Can I pay by card?", es:"¿Cuánto es? ¿Puedo pagar con tarjeta?", en:"Asking the price and the way to pay."},
  {fr:"I've been learning English for two months.", es:"Llevo dos meses aprendiendo inglés.", en:"Saying how long you have been studying."},
  {fr:"We can meet tomorrow, if you want.", es:"Podemos vernos mañana, si quieres.", en:"Suggesting a time to meet a friend."},
  {fr:"I'd like to make an appointment for next week.", es:"Quisiera pedir una cita para la próxima semana.", en:"Asking for a meeting or visit for next week."},
  {fr:"I'm sorry, I'm running a little late.", es:"Lo siento, voy un poco tarde.", en:"Telling someone you will arrive late."},
  {fr:"What time does the train leave?", es:"¿A qué hora sale el tren?", en:"Asking about a train time."},
  {fr:"Thank you so much, have a nice day!", es:"Muchas gracias, ¡que tengas un buen día!", en:"A friendly way to say thanks and goodbye."}
];

/* ==================================================
   CONSTRUCTOR DE FRASES — mini-juego
================================================== */
const BUILDER_SENTENCES = [
  {pieces:['I','am','happy'], es:'Estoy contento.', en:"Saying how you feel."},
  {pieces:['You','are','tired'], es:'Estás cansado.', en:"Saying someone is tired."},
  {pieces:['He','is','hungry'], es:'Él tiene hambre.', en:"He wants to eat."},
  {pieces:['She','is','thirsty'], es:'Ella tiene sed.', en:"She wants to drink."},
  {pieces:['We','go','to the park'], es:'Vamos al parque.', en:"A place we go to."},
  {pieces:['We','are','happy'], es:'Estamos felices.', en:"Saying how we feel."},
  {pieces:['You','are','right'], es:'Tienes razón.', en:"You are correct."},
  {pieces:['They','go','to school'], es:'Ellos van a la escuela.', en:"Where they go every day."},
  {pieces:['They','love','chocolate'], es:'Ellos aman el chocolate.', en:"They like chocolate very much."},
  {pieces:['I','want','to play'], es:'Quiero jugar.', en:"Saying what you want to do."},
  {pieces:['You','are','afraid'], es:'Tienes miedo.', en:"You feel fear."},
  {pieces:['He','plays','sports'], es:'Él hace deporte.', en:"What he does in his free time."},
  {pieces:['She','goes','to the pool'], es:'Ella va a la piscina.', en:"Where she goes."},
  {pieces:['We','love','animals'], es:'Amamos los animales.', en:"We like animals very much."},
  {pieces:['You','are','kind'], es:'Eres amable.', en:"You are a nice person."},
  {pieces:['They','have','a dog'], es:'Ellos tienen un perro.', en:"They own a dog."},
  {pieces:['I','have','a sister'], es:'Tengo una hermana.', en:"Saying who is in your family."},
  {pieces:['You','are','at home'], es:'Estás en casa.', en:"Saying where someone is."}
];

/* ==================================================
   IMAGIER — vocabulario visual para principiantes
   (fr = palabra en inglés; en = definición muy corta en inglés sencillo)
================================================== */
const IMAGIER = [
  {id:'comida', name:{es:'La comida', en:'Food'}, color:'#D08A1E', words:[
    {fr:'bread',       pron:'BRÉD',        es:'el pan',        en:'baked food made from flour'},
    {fr:'water',       pron:'UÁ-der',      es:'el agua',       en:'the clear drink we need to live'},
    {fr:'milk',        pron:'MÍLK',        es:'la leche',      en:'a white drink from cows'},
    {fr:'an apple',    pron:'an Á-pl',     es:'la manzana',    en:'a round red or green fruit'},
    {fr:'cheese',      pron:'CHÍIZ',       es:'el queso',      en:'a food made from milk'},
    {fr:'chicken',     pron:'CHÍ-kin',     es:'el pollo',      en:'a bird we eat as meat'},
    {fr:'rice',        pron:'RÁIS',        es:'el arroz',      en:'small white grains we cook'},
    {fr:'an egg',      pron:'an ÉG',       es:'el huevo',      en:'food that comes from a hen'},
    {fr:'a banana',    pron:'a-BÁ-na',     es:'el plátano',    en:'a long yellow fruit'},
    {fr:'coffee',      pron:'KÓ-fi',       es:'el café',       en:'a hot dark drink with caffeine'},
    {fr:'cake',        pron:'KÉIK',        es:'el pastel',     en:'a sweet food for parties'},
    {fr:'fish',        pron:'FÍSH',        es:'el pescado',    en:'an animal from the sea we eat'}
  ]},
  {id:'objetos', name:{es:'Objetos comunes', en:'Common objects'}, color:'#2F6BDE', words:[
    {fr:'a key',        pron:'a KÍI',        es:'la llave',      en:'it opens a door'},
    {fr:'a phone',      pron:'a FÓUN',       es:'el teléfono',   en:'you call people with it'},
    {fr:'a book',       pron:'a BÚK',        es:'el libro',      en:'pages you read'},
    {fr:'a pen',        pron:'a PÉN',        es:'el bolígrafo',  en:'you write with ink'},
    {fr:'a bag',        pron:'a BÁG',        es:'el bolso',      en:'you carry things in it'},
    {fr:'glasses',      pron:'GLÁ-sis',      es:'las gafas',     en:'you wear them to see better'},
    {fr:'a watch',      pron:'a UÁCH',       es:'el reloj',      en:'it shows the time on your wrist'},
    {fr:'a wallet',     pron:'a UÁ-let',     es:'la billetera',  en:'it holds your money and cards'},
    {fr:'an umbrella',  pron:'an am-BRÉ-la', es:'el paraguas',   en:'it keeps the rain off you'},
    {fr:'a mirror',     pron:'a MÍ-rer',     es:'el espejo',     en:'you see yourself in it'},
    {fr:'a laptop',     pron:'a LÁP-tap',    es:'el portátil',   en:'a small computer you carry'},
    {fr:'a charger',    pron:'a CHÁR-yer',   es:'el cargador',   en:'it gives power to your phone'}
  ]},
  {id:'casa', name:{es:'La casa', en:'The house'}, color:'#3A9163', words:[
    {fr:'house',     pron:'JÁUS',        es:'la casa',      en:'a building where people live'},
    {fr:'wall',      pron:'UÓL',         es:'la pared',     en:'the side of a room'},
    {fr:'door',      pron:'DÓR',         es:'la puerta',    en:'you open it to go in'},
    {fr:'window',    pron:'UÍN-dou',     es:'la ventana',   en:'glass in a wall to see outside'},
    {fr:'floor',     pron:'FLÓR',        es:'el suelo',     en:'the surface you walk on'},
    {fr:'ceiling',   pron:'SÍI-ling',    es:'el techo',     en:'the top of a room, over your head'},
    {fr:'roof',      pron:'RÚUF',        es:'el tejado',    en:'the top of a house, outside'},
    {fr:'bedroom',   pron:'BÉD-rum',     es:'el dormitorio',en:'the room where you sleep'},
    {fr:'kitchen',   pron:'KÍ-chin',     es:'la cocina',    en:'the room where you cook'},
    {fr:'table',     pron:'TÉI-bl',      es:'la mesa',      en:'furniture where you eat'},
    {fr:'chair',     pron:'CHÉR',        es:'la silla',     en:'you sit on it'},
    {fr:'bed',       pron:'BÉD',         es:'la cama',      en:'you sleep on it'}
  ]},
  {id:'colores', name:{es:'Los colores', en:'Colors'}, color:'#8A5CC7', isColor:true, words:[
    {fr:'red',     pron:'RÉD',       es:'rojo',     en:'the color of a tomato',   hex:'#FF3B30'},
    {fr:'blue',    pron:'BLÚU',      es:'azul',     en:'the color of the sky',    hex:'#0071E3'},
    {fr:'green',   pron:'GRÍIN',     es:'verde',    en:'the color of grass',      hex:'#34C759'},
    {fr:'yellow',  pron:'IÉ-lou',    es:'amarillo', en:'the color of a lemon',    hex:'#FFCC00'},
    {fr:'orange',  pron:'Ó-rin-y',   es:'naranja',  en:'the color of the fruit',  hex:'#FF9500'},
    {fr:'purple',  pron:'PÉR-pl',    es:'morado',   en:'red mixed with blue',     hex:'#AF52DE'},
    {fr:'pink',    pron:'PÍNK',      es:'rosa',     en:'light red',               hex:'#FF6FA3'},
    {fr:'brown',   pron:'BRÁUN',     es:'marrón',   en:'the color of chocolate',  hex:'#8B5A2B'},
    {fr:'black',   pron:'BLÁK',      es:'negro',    en:'the color of the night',  hex:'#1D1D1F'},
    {fr:'white',   pron:'UÁIT',      es:'blanco',   en:'the color of snow',       hex:'#FFFFFF'},
    {fr:'gray',    pron:'GRÉI',      es:'gris',     en:'between black and white', hex:'#86868B'}
  ]}
];

/* ==================================================
   TEMAS Y FICHAS
================================================== */
/* Los tres primeros (surv, freq, people) llevan sus tarjetas aquí en SEED;
   el resto de temas se llenan en js/words.js (SEED.push). */
const THEMES = [
  {id:'surv',   name:{es:'Supervivencia',     en:'Survival'},          color:'#D0483C'},
  {id:'freq',   name:{es:'Frecuentes',        en:'Core words'},        color:'#2A93A8'},
  {id:'people', name:{es:'Personas y familia',en:'People & family'},   color:'#C2578F'},
  {id:'work',   name:{es:'Trabajo y oficina', en:'Work & office'},     color:'#2F6BDE'},
  {id:'comm',   name:{es:'Comunicación',      en:'Communication'},     color:'#4C7FB8'},
  {id:'time',   name:{es:'Tiempo y fechas',   en:'Time & dates'},      color:'#5E7A93'},
  {id:'food',   name:{es:'Comida',            en:'Food & drink'},      color:'#A8703F'},
  {id:'home',   name:{es:'Casa',              en:'Home'},              color:'#B58A2E'},
  {id:'travel', name:{es:'Viajes y transporte',en:'Travel & transport'},color:'#7E8B3A'},
  {id:'city',   name:{es:'Ciudad y compras',  en:'City & shopping'},   color:'#3F8F87'},
  {id:'tech',   name:{es:'Tecnología',        en:'Technology'},        color:'#8A5CC7'},
  {id:'money',  name:{es:'Dinero',            en:'Money'},             color:'#3A9163'},
  {id:'health', name:{es:'Salud',             en:'Health'},            color:'#E07A5F'},
  {id:'feel',   name:{es:'Emociones y opiniones',en:'Feelings & opinions'},color:'#D08A1E'},
  {id:'false',  name:{es:'Falsos amigos',     en:'False friends'},     color:'#B0475F'},
  {id:'phr',    name:{es:'Phrasal verbs',     en:'Phrasal verbs'},     color:'#6B6FD6'}
];
const themeById = Object.fromEntries(THEMES.map(t=>[t.id,t]));

/* Tarjetas: fr = texto en inglés; pron = pista de pronunciación; es = significado
   en español; en = definición breve en inglés sencillo (modo inmersión).
   El id de cada tarjeta es su posición en este arreglo, así que las nuevas
   van siempre al final (ver js/words.js, que agrega el resto del vocabulario).
   exFr = ejemplo en inglés; exEs = su traducción (no hay exEn: el motor usa
   exEs); ctx/ctxEn = nota de uso; falseAmi/falseAmiEn = falso amigo. */
const SEED = [
  /* ---- SUPERVIVENCIA ---- */
  {fr:"Hello", pron:"je-LÓU", es:"Hola", en:"A common greeting", exFr:"Hello, my name is Anna.", exEs:"Hola, me llamo Anna.", ctx:"Se pronuncia con la h aspirada: un soplo suave, no es muda como en español", ctxEn:"Say the h with a soft breath; it is not silent like in Spanish", theme:'surv'},
  {fr:"Hi", pron:"JÁI", es:"Hola (informal)", en:"An informal hello", exFr:"Hi! Nice to see you.", exEs:"¡Hola! Qué gusto verte.", ctx:"Entre amigos y en la calle; hello es un poco más formal", ctxEn:"Used with friends and in the street; hello is a bit more formal", theme:'surv'},
  {fr:"Good morning", pron:"gud-MÓR-ning", es:"Buenos días", en:"A greeting before noon", exFr:"Good morning! Did you sleep well?", exEs:"¡Buenos días! ¿Dormiste bien?", ctx:"Solo hasta el mediodía; después, good afternoon y good evening", ctxEn:"Only until noon; after that, good afternoon and good evening", theme:'surv'},
  {fr:"Good afternoon", pron:"gud-af-ter-NÚUN", es:"Buenas tardes", en:"A greeting after noon", exFr:"Good afternoon, how can I help you?", exEs:"Buenas tardes, ¿en qué puedo ayudarle?", ctx:"Desde el mediodía hasta las 5 o 6 de la tarde", ctxEn:"From noon until about five or six in the evening", theme:'surv'},
  {fr:"Good evening", pron:"gud-ÍIV-ning", es:"Buenas noches (al llegar)", en:"A greeting at night", exFr:"Good evening, a table for two, please.", exEs:"Buenas noches, una mesa para dos, por favor.", ctx:"Es para saludar al llegar; para despedirte de noche se dice good night", ctxEn:"Used when you arrive; to say goodbye at night, say good night", theme:'surv'},
  {fr:"Goodbye", pron:"gud-BÁI", es:"Adiós", en:"Said when you leave", exFr:"Goodbye, and thank you for everything!", exEs:"Adiós, ¡y gracias por todo!", ctx:"Entre amigos es más común bye", ctxEn:"With friends, bye is more common", theme:'surv'},
  {fr:"See you later", pron:"SÍI-iu-LÉI-der", es:"Hasta luego", en:"An informal goodbye", exFr:"I have to go. See you later!", exEs:"Tengo que irme. ¡Hasta luego!", ctx:"La t entre vocales suena casi como una d suave (americano)", ctxEn:"The t between vowels sounds almost like a soft d (American)", theme:'surv'},
  {fr:"Please", pron:"PLÍIZ", es:"Por favor", en:"A polite word when you ask", exFr:"A glass of water, please.", exEs:"Un vaso de agua, por favor.", ctx:"Va al final de la frase o junto a could you: could you please…", ctxEn:"It goes at the end of the sentence or after could you: could you please…", theme:'surv'},
  {fr:"Thank you", pron:"THÉNK-iu", es:"Gracias", en:"A polite word of thanks", exFr:"Thank you very much for your help.", exEs:"Muchas gracias por tu ayuda.", ctx:"La th es sorda: lengua entre los dientes. Thanks es la versión informal", ctxEn:"The th is voiceless: tongue between your teeth. Thanks is the informal version", theme:'surv'},
  {fr:"You're welcome", pron:"iur-UÉL-kam", es:"De nada", en:"The answer to thank you", exFr:"Thank you! — You're welcome.", exEs:"¡Gracias! — De nada.", ctx:"Otras respuestas muy usadas: no problem, anytime", ctxEn:"Other common answers: no problem, anytime", theme:'surv'},
  {fr:"Sorry", pron:"SÁ-ri", es:"Perdón / lo siento", en:"Said when you make a mistake", exFr:"Sorry, I'm late.", exEs:"Perdón, llego tarde.", ctx:"Con entonación ascendente, Sorry? significa «¿cómo?, ¿puedes repetir?»", ctxEn:"With a rising voice, Sorry? means ‘what? can you repeat?’", theme:'surv'},
  {fr:"Excuse me", pron:"iks-KIÚUS-mi", es:"Disculpe / con permiso", en:"Used to get attention or to pass", exFr:"Excuse me, is this seat free?", exEs:"Disculpe, ¿está libre este asiento?", ctx:"Para llamar la atención o pedir paso; para pedir perdón por un error, sorry", ctxEn:"To get attention or ask for space; to apologize for a mistake, use sorry", theme:'surv'},
  {fr:"My name is...", pron:"mai-NÉIM-iz", es:"Me llamo...", en:"How you say your name", exFr:"My name is Tom. What's yours?", exEs:"Me llamo Tom. ¿Y el tuyo?", ctx:"También se dice I'm Tom, más informal", ctxEn:"You can also say I'm Tom, which is more informal", theme:'surv'},
  {fr:"Nice to meet you", pron:"NÁIS-tu-MÍIT-iu", es:"Mucho gusto", en:"Said when you meet someone for the first time", exFr:"Nice to meet you, I'm Laura.", exEs:"Mucho gusto, soy Laura.", ctx:"Solo la primera vez. Si ya os conocéis: good to see you", ctxEn:"Only the first time. If you already know each other: good to see you", theme:'surv'},
  {fr:"How are you?", pron:"JÁU-ar-iu", es:"¿Cómo estás?", en:"A question about how someone feels", exFr:"Hi, Sam! How are you?", exEs:"¡Hola, Sam! ¿Cómo estás?", ctx:"Es un saludo, no una pregunta médica: la respuesta normal es corta", ctxEn:"It is a greeting, not a real medical question: the normal answer is short", theme:'surv'},
  {fr:"I'm fine, thanks", pron:"aim-FÁIN-thenks", es:"Estoy bien, gracias", en:"A common answer to How are you?", exFr:"I'm fine, thanks. And you?", exEs:"Estoy bien, gracias. ¿Y tú?", ctx:"Otras respuestas: good, not bad, pretty good", ctxEn:"Other answers: good, not bad, pretty good", theme:'surv'},
  {fr:"I'm from...", pron:"aim-FRÁM", es:"Soy de...", en:"Says the country or city you come from", exFr:"I'm from Mexico City.", exEs:"Soy de Ciudad de México.", ctx:"Para el origen se usa from; no se dice «I'm of»", ctxEn:"Use from for your origin", theme:'surv'},
  {fr:"Where is...?", pron:"UÉR-iz", es:"¿Dónde está...?", en:"Asks for the place of something", exFr:"Where is the restroom, please?", exEs:"¿Dónde está el baño, por favor?", ctx:"En EE. UU. restroom o bathroom; toilet suena un poco brusco", ctxEn:"In the US say restroom or bathroom; toilet sounds a bit blunt", theme:'surv'},
  {fr:"How much is it?", pron:"jau-MÁCH-iz-it", es:"¿Cuánto cuesta?", en:"Asks for the price", exFr:"How much is this jacket?", exEs:"¿Cuánto cuesta esta chaqueta?", ctx:"Con cosas que se cuentan se dice how many: how many people?", ctxEn:"For things you count, use how many: how many people?", theme:'surv'},
  {fr:"I'd like...", pron:"AID-láik", es:"Quisiera... / Me gustaría...", en:"A polite way to say what you want", exFr:"I'd like a coffee, please.", exEs:"Quisiera un café, por favor.", ctx:"I'd = I would. Es más cortés que I want", ctxEn:"I'd = I would. It is more polite than I want", theme:'surv'},
  {fr:"Could I have...?", pron:"KÚD-ai-JÁV", es:"¿Me podría dar...?", en:"A polite way to ask for something", exFr:"Could I have the menu, please?", exEs:"¿Me podría dar la carta, por favor?", ctx:"Cortés y muy natural en cafés y tiendas", ctxEn:"Polite and very natural in cafés and shops", theme:'surv'},
  {fr:"The check, please", pron:"da-CHÉK-PLÍIZ", es:"La cuenta, por favor", en:"What you say to pay in a restaurant", exFr:"The check, please. We're in a hurry.", exEs:"La cuenta, por favor. Tenemos prisa.", ctx:"En EE. UU. check; en el Reino Unido se dice the bill", ctxEn:"In the US, check; in the UK, the bill", theme:'surv'},
  {fr:"I don't understand", pron:"ai-DÓUNT-an-der-STÁND", es:"No entiendo", en:"You cannot follow what is said", exFr:"Sorry, I don't understand.", exEs:"Perdón, no entiendo.", ctx:"La frase que más te va a salvar al principio", ctxEn:"The sentence that will save you most at the start", theme:'surv'},
  {fr:"I didn't catch that", pron:"ai-DÍ-dnt-KÁCH-dat", es:"No te he entendido bien", en:"You did not hear or understand the words", exFr:"Sorry, I didn't catch that.", exEs:"Perdón, no te he entendido bien.", ctx:"Suena más natural que I don't understand cuando solo te perdiste una parte", ctxEn:"Sounds more natural than I don't understand when you only missed a part", theme:'surv'},
  {fr:"Could you repeat that?", pron:"kud-iu-ri-PÍIT-dat", es:"¿Puede repetirlo?", en:"Asks someone to say it again", exFr:"Sorry, could you repeat that?", exEs:"Perdón, ¿puede repetirlo?", ctx:"Could you se junta: «KÚ-yu»", ctxEn:"Could you runs together: ‘KÚ-yu’", theme:'surv'},
  {fr:"Could you speak more slowly?", pron:"kud-iu-SPÍIK-mor-SLÓU-li", es:"¿Podría hablar más despacio?", en:"Asks someone to talk more slowly", exFr:"Could you speak more slowly, please? I'm still learning.", exEs:"¿Podría hablar más despacio, por favor? Todavía estoy aprendiendo.", ctx:"Slowly es el adverbio; slow se usa solo como adjetivo", ctxEn:"Slowly is the adverb; slow is mostly an adjective", theme:'surv'},
  {fr:"Do you speak Spanish?", pron:"du-iu-spíik-SPÁ-nish", es:"¿Hablas español?", en:"Asks if someone knows Spanish", exFr:"Excuse me, do you speak Spanish?", exEs:"Disculpe, ¿habla español?", ctx:"Los idiomas llevan mayúscula inicial: English, Spanish", ctxEn:"Languages start with a capital letter: English, Spanish", theme:'surv'},
  {fr:"I don't speak English very well", pron:"ai-dount-spíik-ÍN-glish-VÉ-ri-UÉL", es:"No hablo muy bien inglés", en:"Says that your English is not strong yet", exFr:"I don't speak English very well, but I'm learning.", exEs:"No hablo muy bien inglés, pero estoy aprendiendo.", ctx:"Un but I'm learning ablanda la frase y anima al otro a ayudarte", ctxEn:"Adding but I'm learning makes it friendlier", theme:'surv'},
  {fr:"What does ... mean?", pron:"UÁT-daz-MÍIN", es:"¿Qué significa...?", en:"Asks for the meaning of a word", exFr:"What does borrow mean?", exEs:"¿Qué significa borrow?", ctx:"Frase clave para aprender: se dice sin it al final, solo mean", ctxEn:"A key phrase for learners: no it at the end, just mean", theme:'surv'},
  {fr:"How do you say ... in English?", pron:"jáu-du-iu-SÉI-in-ÍN-glish", es:"¿Cómo se dice ... en inglés?", en:"Asks for a word in English", exFr:"How do you say cumpleaños in English?", exEs:"¿Cómo se dice cumpleaños en inglés?", ctx:"Mete la palabra en español en el hueco; es la pregunta que más usarás", ctxEn:"Put the Spanish word in the gap; it is the question you will use most", theme:'surv'},
  {fr:"How do you spell that?", pron:"jáu-du-iu-SPÉL-dat", es:"¿Cómo se deletrea?", en:"Asks for the letters of a word", exFr:"How do you spell your last name?", exEs:"¿Cómo se deletrea tu apellido?", ctx:"Las letras del inglés no se pronuncian como las del español: practica el abecedario", ctxEn:"English letter names are not like Spanish ones: practice the alphabet", theme:'surv'},
  {fr:"Can you help me?", pron:"KÁN-iu-JÉLP-mi", es:"¿Puede ayudarme?", en:"Asks someone for help", exFr:"Excuse me, can you help me? I'm lost.", exEs:"Disculpe, ¿puede ayudarme? Estoy perdido.", ctx:"Para sonar más cortés: could you help me?", ctxEn:"To sound more polite: could you help me?", theme:'surv'},
  {fr:"I'm lost", pron:"aim-LÓST", es:"Estoy perdido", en:"You don't know where you are", exFr:"I'm lost. Where is the train station?", exEs:"Estoy perdido. ¿Dónde está la estación de tren?", ctx:"Lost es el adjetivo; no se dice «I lost» (eso es perdí)", ctxEn:"Lost is the adjective; I lost means something different (past of lose)", theme:'surv'},
  {fr:"What time is it?", pron:"UÁT-táim-iz-it", es:"¿Qué hora es?", en:"Asks for the time", exFr:"Excuse me, what time is it?", exEs:"Disculpe, ¿qué hora es?", ctx:"Time es «hora» (en el reloj) y «tiempo»; una hora de 60 minutos es hour", ctxEn:"Time is for the clock; sixty minutes is an hour", theme:'surv'},
  {fr:"Of course", pron:"av-KÓRS", es:"Claro / por supuesto", en:"Means yes, certainly", exFr:"Can I sit here? — Of course!", exEs:"¿Puedo sentarme aquí? — ¡Claro!", ctx:"Suena cordial; of se pronuncia casi «av»", ctxEn:"Sounds friendly; of is said almost like ‘av’", theme:'surv'},
  {fr:"No problem", pron:"nou-PRÁ-blem", es:"No hay problema / de nada", en:"It is fine; it is OK", exFr:"Sorry I'm late. — No problem.", exEs:"Perdón por llegar tarde. — No hay problema.", ctx:"Se usa para quitar importancia y también como respuesta a thank you", ctxEn:"Used to say it is fine, and also as an answer to thank you", theme:'surv'},

  /* ---- FRECUENTES ---- */
  {fr:"to be", pron:"tu-BÍI", es:"Ser / estar", en:"To exist or to have a quality or state", exFr:"I am a student.", exEs:"Soy estudiante.", ctx:"El verbo más usado. Un solo verbo para «ser» y «estar»: I am tired, I am a teacher", ctxEn:"The most used verb. One verb for both ser and estar: I am tired, I am a teacher", theme:'freq'},
  {fr:"to have", pron:"tu-JÁV", es:"Tener / haber", en:"To own something; also forms perfect tenses", exFr:"I have two brothers.", exEs:"Tengo dos hermanos.", ctx:"También forma los tiempos compuestos: I have finished", ctxEn:"It also forms perfect tenses: I have finished", theme:'freq'},
  {fr:"to do", pron:"tu-DÚU", es:"Hacer", en:"To perform an action", exFr:"What do you do on weekends?", exEs:"¿Qué haces los fines de semana?", ctx:"También es el auxiliar de preguntas y negaciones: Do you…? I don't…", ctxEn:"It is also the helper verb in questions and negatives: Do you…? I don't…", theme:'freq'},
  {fr:"to go", pron:"tu-GÓU", es:"Ir", en:"To move from one place to another", exFr:"I go to work by bus.", exEs:"Voy al trabajo en autobús.", ctx:"Go to school, pero go home sin to. Pasado irregular: went", ctxEn:"Go to school, but go home without to. Irregular past: went", theme:'freq'},
  {fr:"can", pron:"KÁN", es:"Poder / saber (hacer algo)", en:"To be able to do something", exFr:"I can swim.", exEs:"Sé nadar.", ctx:"Sin to y sin -s: she can swim. Negativo: can't", ctxEn:"No to and no -s: she can swim. Negative: can't", theme:'freq'},
  {fr:"to want", pron:"tu-UÁNT", es:"Querer", en:"To wish for something", exFr:"I want a glass of water.", exEs:"Quiero un vaso de agua.", ctx:"Con otro verbo lleva to: I want to go", ctxEn:"With another verb it takes to: I want to go", theme:'freq'},
  {fr:"to have to", pron:"tu-JÁF-tu", es:"Tener que", en:"To be obliged to do something", exFr:"I have to leave now.", exEs:"Tengo que irme ya.", ctx:"Con he, she, it: has to. Hablando suena «hafta»", ctxEn:"With he, she, it: has to. In speech it sounds like ‘hafta’", theme:'freq'},
  {fr:"to know", pron:"tu-NÓU", es:"Saber / conocer", en:"To have information; to be familiar with someone", exFr:"I don't know his name.", exEs:"No sé su nombre.", ctx:"Un solo verbo para «saber» y «conocer». La k no se pronuncia", ctxEn:"One verb for both saber and conocer. The k is silent", theme:'freq'},
  {fr:"to come", pron:"tu-KÁM", es:"Venir", en:"To move toward the speaker", exFr:"Are you coming with us?", exEs:"¿Vienes con nosotros?", ctx:"Se pronuncia KAM (como cut), no «kom»", ctxEn:"It is said KAM (like cut), not ‘kom’", theme:'freq'},
  {fr:"to see", pron:"tu-SÍI", es:"Ver", en:"To notice something with your eyes", exFr:"I can see the mountains from here.", exEs:"Veo las montañas desde aquí.", ctx:"I see también significa «ya entiendo». Pasado irregular: saw", ctxEn:"I see also means ‘I understand’. Irregular past: saw", theme:'freq'},
  {fr:"to say", pron:"tu-SÉI", es:"Decir", en:"To speak words", exFr:"What did you say?", exEs:"¿Qué dijiste?", ctx:"Say = decir las palabras; tell = decirle algo a alguien (la lección say o tell)", ctxEn:"Say = speak words; tell = say something to someone (see the say or tell lesson)", theme:'freq'},
  {fr:"to take", pron:"tu-TÉIK", es:"Tomar / llevar", en:"To pick up or carry; to use transport or time", exFr:"I take the bus every morning.", exEs:"Tomo el autobús todas las mañanas.", ctx:"Sirve para transporte (take a taxi), tiempo (it takes an hour) y fotos (take a photo)", ctxEn:"Used for transport (take a taxi), time (it takes an hour) and photos (take a photo)", theme:'freq'},
  {fr:"to speak", pron:"tu-SPÍIK", es:"Hablar", en:"To say words; to use a language", exFr:"Do you speak Spanish?", exEs:"¿Hablas español?", ctx:"Speak es para idiomas y discursos; talk es para conversar", ctxEn:"Speak is for languages and speeches; talk is for chatting", theme:'freq'},
  {fr:"to like", pron:"tu-LÁIK", es:"Gustar / querer", en:"To enjoy something or find it nice", exFr:"I like this song.", exEs:"Me gusta esta canción.", ctx:"Ojo con el orden: en inglés el sujeto es quien disfruta (I like), no la cosa", ctxEn:"Watch the order: the subject is the person who enjoys it (I like)", theme:'freq'},
  {fr:"to think", pron:"tu-THÍNK", es:"Pensar / creer", en:"To have an idea or opinion", exFr:"I think it's a good idea.", exEs:"Creo que es una buena idea.", ctx:"Para opinar: I think that… Con th sorda", ctxEn:"To give an opinion: I think that… With a voiceless th", theme:'freq'},
  {fr:"to find", pron:"tu-FÁIND", es:"Encontrar", en:"To discover something you were looking for", exFr:"I can't find my keys.", exEs:"No encuentro mis llaves.", ctx:"Pasado irregular: found", ctxEn:"Irregular past: found", theme:'freq'},
  {fr:"to give", pron:"tu-GÍV", es:"Dar", en:"To hand something to someone", exFr:"Can you give me your number?", exEs:"¿Me das tu número?", ctx:"Give me, give him: el pronombre va delante del objeto", ctxEn:"Give me, give him: the pronoun goes before the thing", theme:'freq'},
  {fr:"to put", pron:"tu-PÚT", es:"Poner", en:"To place something somewhere", exFr:"Put your bag on the chair.", exEs:"Pon tu bolso en la silla.", ctx:"El pasado es igual: put. Se pronuncia con u corta, como en book", ctxEn:"The past is the same: put. The vowel is short, like in book", theme:'freq'},
  {fr:"to get", pron:"tu-GÉT", es:"Conseguir / recibir / llegar", en:"To receive, obtain or arrive", exFr:"I got your message.", exEs:"Recibí tu mensaje.", ctx:"El comodín del inglés: get a coffee, get home, get tired", ctxEn:"The joker verb of English: get a coffee, get home, get tired", theme:'freq'},
  {fr:"to make", pron:"tu-MÉIK", es:"Hacer / preparar", en:"To create or produce something", exFr:"I make breakfast every morning.", exEs:"Preparo el desayuno cada mañana.", ctx:"Make = crear algo (a cake); do = actividades (the homework)", ctxEn:"Make = create something (a cake); do = activities (the homework)", theme:'freq'},
  {fr:"to need", pron:"tu-NÍID", es:"Necesitar", en:"To have to have something", exFr:"I need some help.", exEs:"Necesito ayuda.", ctx:"Need to + verbo: I need to go", ctxEn:"Need to + verb: I need to go", theme:'freq'},
  {fr:"to use", pron:"tu-IÚUZ", es:"Usar", en:"To employ something for a purpose", exFr:"Can I use your phone?", exEs:"¿Puedo usar tu teléfono?", ctx:"El verbo suena «iuz»; el sustantivo use suena «ius»", ctxEn:"The verb sounds ‘yooz’; the noun use sounds ‘yoos’", theme:'freq'},
  {fr:"to try", pron:"tu-TRÁI", es:"Intentar / probar", en:"To attempt something; to test it", exFr:"Try this soup.", exEs:"Prueba esta sopa.", ctx:"Try to + verbo = intentar; try + cosa = probar", ctxEn:"Try to + verb = attempt; try + thing = test", theme:'freq'},
  {fr:"to ask", pron:"tu-ÁSK", es:"Preguntar / pedir", en:"To put a question or make a request", exFr:"Can I ask you something?", exEs:"¿Puedo preguntarte algo?", ctx:"Sirve para preguntar y para pedir: ask for the check", ctxEn:"Used both for questions and requests: ask for the check", theme:'freq'},
  {fr:"to help", pron:"tu-JÉLP", es:"Ayudar", en:"To make something easier for someone", exFr:"Let me help you with your bags.", exEs:"Déjame ayudarte con tus maletas.", ctx:"Help me, help you: sin preposición", ctxEn:"Help me, help you: no preposition", theme:'freq'},
  {fr:"very", pron:"VÉ-ri", es:"Muy", en:"To a high degree", exFr:"It's very hot today.", exEs:"Hace mucho calor hoy.", ctx:"Intensifica adjetivos y adverbios. Con verbos usa a lot: I like it a lot", ctxEn:"It strengthens adjectives and adverbs. With verbs use a lot: I like it a lot", theme:'freq'},
  {fr:"well", pron:"UÉL", es:"Bien (adverbio)", en:"In a good way", exFr:"She speaks English well.", exEs:"Habla bien inglés.", ctx:"Good es el adjetivo; well, el adverbio: a good song, she sings well", ctxEn:"Good is the adjective; well is the adverb: a good song, she sings well", theme:'freq'},
  {fr:"also", pron:"ÓL-sou", es:"También", en:"In addition", exFr:"I also like tea.", exEs:"A mí también me gusta el té.", ctx:"Va antes del verbo. Al final de la frase se usa too: I like tea too", ctxEn:"It goes before the verb. At the end of the sentence use too: I like tea too", theme:'freq'},
  {fr:"always", pron:"ÓL-ueiz", es:"Siempre", en:"Every time", exFr:"He is always late.", exEs:"Siempre llega tarde.", ctx:"Va antes del verbo, pero después de be: I always eat here; he is always late", ctxEn:"It goes before the verb, but after be: I always eat here; he is always late", theme:'freq'},
  {fr:"usually", pron:"IÚU-shu-a-li", es:"Normalmente", en:"Most of the time", exFr:"I usually get up at seven.", exEs:"Normalmente me levanto a las siete.", ctx:"Para rutinas. Va antes del verbo, como always: I usually walk. Se pronuncia con un sonido «sh» en medio", ctxEn:"For routines. It goes before the verb, like always: I usually walk. It has a ‘sh’ sound in the middle", theme:'freq'},
  {fr:"often", pron:"Ó-fen", es:"A menudo", en:"Many times", exFr:"We often eat out on Fridays.", exEs:"A menudo comemos fuera los viernes.", ctx:"Mucha gente pronuncia la t, otros no: las dos valen", ctxEn:"Some people say the t, others don't: both are fine", theme:'freq'},
  {fr:"sometimes", pron:"SÁM-taimz", es:"A veces", en:"Not always; on some occasions", exFr:"Sometimes I walk to work.", exEs:"A veces camino al trabajo.", ctx:"Puede ir al principio de la frase", ctxEn:"It can go at the start of the sentence", theme:'freq'},
  {fr:"never", pron:"NÉ-ver", es:"Nunca", en:"At no time", exFr:"I never drink coffee at night.", exEs:"Nunca tomo café por la noche.", ctx:"Never ya es negativo: no se añade don't (I never eat meat)", ctxEn:"Never is already negative: do not add don't (I never eat meat)", theme:'freq'},
  {fr:"a lot", pron:"a-LÁT", es:"Mucho", en:"A large amount", exFr:"I like this city a lot.", exEs:"Me gusta mucho esta ciudad.", ctx:"En frases afirmativas; en negativas y preguntas se usa much", ctxEn:"In positive sentences; in negatives and questions use much", theme:'freq'},
  {fr:"now", pron:"NÁU", es:"Ahora", en:"At this moment", exFr:"I'm busy now.", exEs:"Estoy ocupado ahora.", ctx:"Suele ir con el presente continuo: I'm working now", ctxEn:"Often used with the present continuous: I'm working now", theme:'freq'},
  {fr:"here", pron:"JÍR", es:"Aquí", en:"In this place", exFr:"Is there a bank near here?", exEs:"¿Hay un banco cerca de aquí?", ctx:"Aspira la h: un soplo de aire", ctxEn:"Breathe out the h: a small puff of air", theme:'freq'},
  {fr:"there", pron:"DÉR", es:"Allí / hay", en:"In that place; also used in there is", exFr:"The bus stop is over there.", exEs:"La parada de autobús está allí.", ctx:"There is / there are = hay. Con th sonora, como this", ctxEn:"There is / there are = hay. Voiced th, like this", theme:'freq'},
  {fr:"with", pron:"UÍTH", es:"Con", en:"Together; using", exFr:"I'm coming with you.", exEs:"Voy contigo.", ctx:"No existe «contigo»: with you. La th final es sonora", ctxEn:"With you is the way to say contigo. The final th is voiced", theme:'freq'},
  {fr:"for", pron:"FÓR", es:"Para / por", en:"Meant for someone; during a period of time", exFr:"This is for you.", exEs:"Esto es para ti.", ctx:"Con tiempo: for two hours = durante dos horas", ctxEn:"With time: for two hours", theme:'freq'},
  {fr:"but", pron:"BÁT", es:"Pero", en:"Used to show a contrast", exFr:"I like tea, but I prefer coffee.", exEs:"Me gusta el té, pero prefiero el café.", ctx:"Se pronuncia «bat», no «bu-t»", ctxEn:"It is said like ‘bat’, short", theme:'freq'},
  {fr:"because", pron:"bi-KÓZ", es:"Porque", en:"For the reason that", exFr:"I'm learning English because I like it.", exEs:"Aprendo inglés porque me gusta.", ctx:"Because + frase; because of + nombre: because of the rain", ctxEn:"Because + clause; because of + noun: because of the rain", theme:'freq'},
  {fr:"when", pron:"UÉN", es:"Cuando / cuándo", en:"At what time; at the time that", exFr:"When does the class start?", exEs:"¿Cuándo empieza la clase?", ctx:"Sirve como pregunta y como conector", ctxEn:"Works as a question word and as a connector", theme:'freq'},
  {fr:"how", pron:"JÁU", es:"Cómo", en:"In what way", exFr:"How do I get to the station?", exEs:"¿Cómo llego a la estación?", ctx:"How much, how many, how old: tres preguntas con how", ctxEn:"How much, how many, how old: three questions with how", theme:'freq'},
  {fr:"why", pron:"UÁI", es:"Por qué", en:"For what reason", exFr:"Why are you late?", exEs:"¿Por qué llegas tarde?", ctx:"Why = por qué; because = porque. En inglés son palabras distintas", ctxEn:"Why asks the reason; because gives it", theme:'freq'},
  {fr:"what", pron:"UÁT", es:"Qué / cuál", en:"Used to ask about things", exFr:"What do you want to eat?", exEs:"¿Qué quieres comer?", ctx:"Con nombre, sirve también para «cuál»: what color?", ctxEn:"With a noun it also means ‘which’: what color?", theme:'freq'},
  {fr:"who", pron:"JÚU", es:"Quién", en:"Used to ask about people", exFr:"Who is that man?", exEs:"¿Quién es ese hombre?", ctx:"La w no suena: se dice «ju»", ctxEn:"The w is silent: it sounds like ‘hoo’", theme:'freq'},
  {fr:"really", pron:"RÍI-li", es:"De verdad / muy", en:"Truly; very much", exFr:"I really like this city.", exEs:"Me gusta mucho esta ciudad.", ctx:"Really? = ¿En serio?, ¿de verdad?", ctxEn:"Really? = Is that true?", theme:'freq'},
  {fr:"maybe", pron:"MÉI-bi", es:"Quizás", en:"Perhaps", exFr:"Maybe we can go tomorrow.", exEs:"Quizás podamos ir mañana.", ctx:"Maybe va al inicio; may be (dos palabras) es el verbo", ctxEn:"Maybe goes at the start; may be (two words) is the verb", theme:'freq'},
  {fr:"again", pron:"a-GÉN", es:"Otra vez", en:"One more time", exFr:"Let's try again.", exEs:"Intentémoslo otra vez.", ctx:"Un solo adverbio para «otra vez» y «de nuevo»", ctxEn:"One adverb for ‘otra vez’ and ‘de nuevo’", theme:'freq'},
  {fr:"already", pron:"ol-RÉ-di", es:"Ya", en:"Before now", exFr:"I already know.", exEs:"Ya lo sé.", ctx:"Ya (completado) = already; ya (en preguntas y negativas) = yet", ctxEn:"Already is for completed things; in questions and negatives use yet", theme:'freq'},
  {fr:"still", pron:"STÍL", es:"Todavía", en:"Continuing up to now", exFr:"I still don't understand.", exEs:"Todavía no entiendo.", ctx:"Va antes del verbo; con be, después: she is still here", ctxEn:"It goes before the verb; with be, after: she is still here", theme:'freq'},
  {fr:"something", pron:"SÁM-thing", es:"Algo", en:"A thing that is not named", exFr:"I need something to drink.", exEs:"Necesito algo de beber.", ctx:"En preguntas y negativas se usa anything", ctxEn:"In questions and negatives use anything", theme:'freq'},
  {fr:"nothing", pron:"NÁ-thing", es:"Nada", en:"Not anything", exFr:"There's nothing in the fridge.", exEs:"No hay nada en el refrigerador.", ctx:"Con nothing no hay segunda negación: I know nothing = I don't know anything", ctxEn:"No double negative with nothing: I know nothing = I don't know anything", theme:'freq'},
  {fr:"enough", pron:"i-NÁF", es:"Suficiente / bastante", en:"As much as you need", exFr:"I have enough time.", exEs:"Tengo tiempo suficiente.", ctx:"Gh suena f. Con adjetivos va detrás: good enough", ctxEn:"Gh sounds f. After adjectives: good enough", theme:'freq'},
  {fr:"time", pron:"TÁIM", es:"Tiempo / vez / hora", en:"Minutes and hours; an occasion", exFr:"I don't have time.", exEs:"No tengo tiempo.", ctx:"También «vez»: three times. Para «hora» como unidad de 60 minutos es hour", ctxEn:"Also ‘vez’: three times. For sixty minutes use hour", theme:'freq'},

  /* ---- PERSONAS Y FAMILIA ---- */
  {fr:"mother", pron:"MÁ-der", es:"Madre", en:"Your female parent", exFr:"My mother is a teacher.", exEs:"Mi madre es profesora.", ctx:"La o suena a (como en cut) y la th es sonora. Informal: mom", ctxEn:"The o sounds like a (as in cut) and the th is voiced. Informal: mom", theme:'people'},
  {fr:"father", pron:"FÁ-der", es:"Padre", en:"Your male parent", exFr:"My father works in a bank.", exEs:"Mi padre trabaja en un banco.", ctx:"Informal: dad", ctxEn:"Informal: dad", theme:'people'},
  {fr:"parents", pron:"PÉ-rents", es:"Padres (madre y padre)", en:"Your mother and your father", exFr:"My parents live in Spain.", exEs:"Mis padres viven en España.", ctx:"Siempre plural", ctxEn:"Always plural", theme:'people', falseAmi:"No significa «parientes»: eso es relatives. Parents = padre y madre.", falseAmiEn:"It doesn't mean ‘parientes’ (other family members): that's relatives."},
  {fr:"brother", pron:"BRÁ-der", es:"Hermano", en:"A boy or man with the same parents", exFr:"I have two brothers.", exEs:"Tengo dos hermanos.", ctx:"Brother y sister no incluyen «hermanos» en general: se dice siblings", ctxEn:"For brothers and sisters together, say siblings", theme:'people'},
  {fr:"sister", pron:"SÍS-ter", es:"Hermana", en:"A girl or woman with the same parents", exFr:"My sister lives in Chicago.", exEs:"Mi hermana vive en Chicago.", ctx:"Comienza con s suave y la i es corta", ctxEn:"A soft s and a short i", theme:'people'},
  {fr:"son", pron:"SÁN", es:"Hijo", en:"Your male child", exFr:"Their son is five years old.", exEs:"Su hijo tiene cinco años.", ctx:"Suena igual que sun (sol)", ctxEn:"It sounds the same as sun", theme:'people'},
  {fr:"daughter", pron:"DÓ-der", es:"Hija", en:"Your female child", exFr:"My daughter plays the piano.", exEs:"Mi hija toca el piano.", ctx:"Gh no suena: «DÓ-der»", ctxEn:"Gh is silent: ‘DAW-ter’", theme:'people'},
  {fr:"husband", pron:"JÁS-bend", es:"Esposo / marido", en:"A man you are married to", exFr:"Her husband is a doctor.", exEs:"Su esposo es médico.", ctx:"La d casi no se oye en la pronunciación rápida", ctxEn:"The final d is weak in fast speech", theme:'people'},
  {fr:"wife", pron:"UÁIF", es:"Esposa / mujer", en:"A woman you are married to", exFr:"My wife is from Peru.", exEs:"Mi esposa es de Perú.", ctx:"Plural irregular: wives", ctxEn:"Irregular plural: wives", theme:'people'},
  {fr:"friend", pron:"FRÉND", es:"Amigo / amiga", en:"A person you like and know well", exFr:"She is my best friend.", exEs:"Ella es mi mejor amiga.", ctx:"No cambia por género. La i no se pronuncia como en español: «frend»", ctxEn:"It doesn't change for gender. The i is not pronounced: ‘frend’", theme:'people'},
  {fr:"family", pron:"FÁ-mli", es:"Familia", en:"Parents, children and relatives", exFr:"I have a big family.", exEs:"Tengo una familia grande.", ctx:"Suele sonar con dos sílabas en vez de tres", ctxEn:"It is often said with two syllables, not three", theme:'people'},
  {fr:"baby", pron:"BÉI-bi", es:"Bebé", en:"A very young child", exFr:"The baby is sleeping.", exEs:"El bebé está durmiendo.", ctx:"Plural: babies", ctxEn:"Plural: babies", theme:'people'},
  {fr:"child", pron:"CHÁILD", es:"Niño / niña", en:"A young person", exFr:"Every child needs love.", exEs:"Todo niño necesita amor.", ctx:"Plural irregular: children. Informal: kid", ctxEn:"Irregular plural: children. Informal: kid", theme:'people'},
  {fr:"kids", pron:"KÍDZ", es:"Chicos / niños (informal)", en:"Children, in informal English", exFr:"The kids are playing outside.", exEs:"Los niños están jugando afuera.", ctx:"Muy usado en el habla diaria", ctxEn:"Very common in everyday speech", theme:'people'},
  {fr:"man", pron:"MÁN", es:"Hombre", en:"An adult male", exFr:"That man is my neighbor.", exEs:"Ese hombre es mi vecino.", ctx:"Plural irregular: men (suena «men»)", ctxEn:"Irregular plural: men", theme:'people'},
  {fr:"woman", pron:"UÚ-men", es:"Mujer", en:"An adult female", exFr:"The woman in the red coat is my aunt.", exEs:"La mujer del abrigo rojo es mi tía.", ctx:"Plural irregular: women (suena «UÍ-men»)", ctxEn:"Irregular plural: women (sounds ‘WIM-in’)", theme:'people'},
  {fr:"girl", pron:"GÉRL", es:"Niña / chica", en:"A young female", exFr:"The girl is reading a book.", exEs:"La niña está leyendo un libro.", ctx:"La r y la l se pronuncian juntas: «gerl»", ctxEn:"The r and l run together: ‘gerl’", theme:'people'},
  {fr:"people", pron:"PÍI-pl", es:"La gente / las personas", en:"More than one person", exFr:"People are friendly here.", exEs:"La gente es amable aquí.", ctx:"Siempre plural: people are (no «people is»)", ctxEn:"Always plural: people are (not people is)", theme:'people'},
  {fr:"person", pron:"PÉR-sen", es:"Persona", en:"One human being", exFr:"She is a very kind person.", exEs:"Es una persona muy amable.", ctx:"Plural: people (no persons)", ctxEn:"Plural: people (not persons)", theme:'people'},
  {fr:"neighbor", pron:"NÉI-ber", es:"Vecino / vecina", en:"A person who lives next to you", exFr:"My neighbor has a big dog.", exEs:"Mi vecino tiene un perro grande.", ctx:"Gh no suena. Británico: neighbour", ctxEn:"Gh is silent. British: neighbour", theme:'people'},
  {fr:"grandmother", pron:"GRÁN-ma-der", es:"Abuela", en:"The mother of your mother or father", exFr:"My grandmother makes the best soup.", exEs:"Mi abuela hace la mejor sopa.", ctx:"Informal: grandma", ctxEn:"Informal: grandma", theme:'people'},
  {fr:"grandfather", pron:"GRÁN-fa-der", es:"Abuelo", en:"The father of your mother or father", exFr:"My grandfather lives on a farm.", exEs:"Mi abuelo vive en una granja.", ctx:"Informal: grandpa. Grandparents = abuelos", ctxEn:"Informal: grandpa. Grandparents = both together", theme:'people'},
  {fr:"uncle", pron:"ÁN-kl", es:"Tío", en:"The brother of your mother or father", exFr:"My uncle is coming for dinner.", exEs:"Mi tío viene a cenar.", ctx:"Termina en una l silábica, casi sin vocal", ctxEn:"It ends in a syllabic l, almost without a vowel", theme:'people'},
  {fr:"aunt", pron:"ÁNT", es:"Tía", en:"The sister of your mother or father", exFr:"My aunt lives in Miami.", exEs:"Mi tía vive en Miami.", ctx:"En EE. UU. suena como ant (hormiga)", ctxEn:"In the US it sounds like ant", theme:'people'},
  {fr:"cousin", pron:"KÁ-zin", es:"Primo / prima", en:"The child of your aunt or uncle", exFr:"My cousin is getting married.", exEs:"Mi primo se va a casar.", ctx:"La o suena a (como en cut)", ctxEn:"The o sounds like a (as in cut)", theme:'people'},
  {fr:"relatives", pron:"RÉ-la-tivz", es:"Parientes / familiares", en:"The people in your extended family", exFr:"I have relatives in Texas.", exEs:"Tengo parientes en Texas.", ctx:"Todos los miembros de la familia, cercanos o lejanos", ctxEn:"All family members, close or distant", theme:'people', falseAmi:"No significa «relativos» (eso es relative como adjetivo): relatives = parientes.", falseAmiEn:"Don't confuse it with the Spanish ‘relativos’: relatives are family members."},
  {fr:"to introduce", pron:"tu-in-tra-DÚUS", es:"Presentar (a alguien)", en:"To bring two people together for the first time", exFr:"Let me introduce my sister.", exEs:"Déjame presentarte a mi hermana.", ctx:"Se dice introduce someone to someone", ctxEn:"We say introduce someone to someone", theme:'people', falseAmi:"No es «introducir» (meter algo): presentar personas = introduce.", falseAmiEn:"It's not ‘introducir’ (to put something into something): for people, introduce = presentar."},
  {fr:"to meet", pron:"tu-MÍIT", es:"Conocer (a alguien) / reunirse", en:"To see someone for the first time or get together", exFr:"I want to meet your family.", exEs:"Quiero conocer a tu familia.", ctx:"Meet = conocer a una persona nueva; un lugar nuevo es visit. Pasado: met", ctxEn:"Meet is for new people; for a new place use visit. Past: met", theme:'people'},
  {fr:"to get married", pron:"tu-get-MÁ-rid", es:"Casarse", en:"To become husband and wife", exFr:"They got married last year.", exEs:"Se casaron el año pasado.", ctx:"Married es el adjetivo (I'm married); get married es la acción", ctxEn:"Married is the adjective (I'm married); get married is the action", theme:'people'},
  {fr:"best friend", pron:"BÉST-FRÉND", es:"Mejor amigo / amiga", en:"The friend you are closest to", exFr:"He has been my best friend since school.", exEs:"Es mi mejor amigo desde el colegio.", ctx:"Superlativo de good + friend. Las dos palabras llevan fuerza: best FRIEND", ctxEn:"Superlative of good + friend. Both words are strong: best FRIEND", theme:'people'}
];


/* ==================================================
   VERBOS — ejercicio «Verbos» (antes «Conjugar»)
================================================== */
const CONJ_PRONOUNS = ['I','you','he/she','we','they'];
const CONJ_TENSES = [
  {id:'present',   name:'Present simple',
   use:{es:"Hábitos, rutinas y hechos (= presente en español: «trabajo», «vive»).", en:"Habits, routines and facts (= the present tense in Spanish)."},
   how:{es:"El verbo base; con he, she, it se añade <b>-s</b>. Ej.: <b>I work</b> (trabajo), <b>she works</b> (ella trabaja).", en:"The base verb; with he, she, it add <b>-s</b>. E.g.: <b>I work</b>, <b>she works</b>."}},
  {id:'past',      name:'Past simple',
   use:{es:"Una acción terminada en el pasado (= pretérito: «trabajé», «fui»).", en:"A finished action in the past (= ‘I worked’, ‘I went’)."},
   how:{es:"Verbo + <b>-ed</b> (regulares) o una forma irregular; es igual para todas las personas. Ej.: <b>I worked</b> (trabajé), <b>I went</b> (fui).", en:"Verb + <b>-ed</b> (regular) or an irregular form; it is the same for every person. E.g.: <b>I worked</b>, <b>I went</b>."}},
  {id:'perfect',   name:'Present perfect',
   use:{es:"Algo del pasado que importa ahora: experiencias, resultados y «desde hace» (= he trabajado, llevo trabajando).", en:"Something in the past that matters now: experiences, results and how long (= ‘I have worked’)."},
   how:{es:"<b>have / has</b> + participio pasado. Ej.: <b>I have worked</b> (he trabajado), <b>she has gone</b> (ha ido).", en:"<b>have / has</b> + past participle. E.g.: <b>I have worked</b>, <b>she has gone</b>."}},
  {id:'future',    name:'Future with will',
   use:{es:"Decisiones del momento, promesas y predicciones (= «trabajaré», «iré»).", en:"Quick decisions, promises and predictions (= ‘I will work’, ‘I will go’)."},
   how:{es:"<b>will</b> + verbo base, igual para todas las personas. Ej.: <b>I will work</b> (trabajaré), <b>she will go</b> (irá).", en:"<b>will</b> + base verb, the same for every person. E.g.: <b>I will work</b>, <b>she will go</b>."}}
];

/* Gramática mínima (se muestra en Básicos).
   Se dice solo lo que va antes de « / » en fr (ver data-say en app.js). */
const PRONOUNS_INFO = [
  {fr:'I / me',       es:'yo (sujeto) / me, mí (objeto). La I siempre va en mayúscula', en:'I (subject) / me (object). I is always a capital letter'},
  {fr:'you',          es:'tú, usted, vosotros, ustedes: ¡una sola palabra para todos!',  en:'you: one word for one person or many, formal or informal'},
  {fr:'he / him',     es:'él (sujeto) / lo, le (objeto)',                                 en:'he (subject) / him (object): a man or a boy'},
  {fr:'she / her',    es:'ella (sujeto) / la, le (objeto)',                               en:'she (subject) / her (object): a woman or a girl'},
  {fr:'it',           es:'ello: cosas, animales y el clima. No se omite: It\'s raining',  en:'things, animals and the weather. You cannot drop it: It\'s raining'},
  {fr:'we / us',      es:'nosotros (sujeto) / nos (objeto)',                              en:'we (subject) / us (object)'},
  {fr:'they / them',  es:'ellos, ellas (sujeto) / los, las, les (objeto)',                en:'they (subject) / them (object): for people and things'}
];
const ARTICLES = [
  {fr:'a',          es:'un, una (delante de sonido de consonante)', en:'one, not a specific thing (before a consonant sound)', ex:{es:'a book — un libro',           en:'a book — one book, any book'}},
  {fr:'an',         es:'un, una (delante de sonido de vocal)',      en:'the same as a, before a vowel sound',                  ex:{es:'an apple — una manzana',      en:'an apple — one apple (a + vowel = an)'}},
  {fr:'the',        es:'el, la, los, las: una sola palabra',        en:'a specific thing, singular or plural',                 ex:{es:'the book — el libro',         en:'the book — that book we both know'}},
  {fr:'(no article)',es:'sin artículo: plurales y cosas en general', en:'no article: plurals and things in general',          ex:{es:'I like dogs — Me gustan los perros', en:'I like dogs — dogs in general'}},
  {fr:'some',       es:'unos, unas, algo de (afirmativas)',         en:'an amount, in positive sentences',                     ex:{es:'I have some friends here — Tengo unos amigos aquí', en:'I have some friends here — a few friends'}},
  {fr:'any',        es:'ningún, algún (negativas y preguntas)',     en:'an amount, in negatives and questions',                ex:{es:'Do you have any water? — ¿Tienes agua?', en:'Do you have any water? — some water, or none?'}}
];
const VERBS = [
  {inf:'be', es:{es:'ser / estar', en:'to be'}, forms:{
    present: ['am','are','is','are','are'],
    past:    ['was','were','was','were','were'],
    perfect: ['have been','have been','has been','have been','have been'],
    future:  ['will be','will be','will be','will be','will be']
  }},
  {inf:'have', es:{es:'tener', en:'to have'}, forms:{
    present: ['have','have','has','have','have'],
    past:    ['had','had','had','had','had'],
    perfect: ['have had','have had','has had','have had','have had'],
    future:  ['will have','will have','will have','will have','will have']
  }},
  {inf:'go', es:{es:'ir', en:'to go'}, forms:{
    present: ['go','go','goes','go','go'],
    past:    ['went','went','went','went','went'],
    perfect: ['have gone','have gone','has gone','have gone','have gone'],
    future:  ['will go','will go','will go','will go','will go']
  }},
  {inf:'do', es:{es:'hacer', en:'to do'}, forms:{
    present: ['do','do','does','do','do'],
    past:    ['did','did','did','did','did'],
    perfect: ['have done','have done','has done','have done','have done'],
    future:  ['will do','will do','will do','will do','will do']
  }},
  {inf:'want', es:{es:'querer', en:'to want'}, forms:{
    present: ['want','want','wants','want','want'],
    past:    ['wanted','wanted','wanted','wanted','wanted'],
    perfect: ['have wanted','have wanted','has wanted','have wanted','have wanted'],
    future:  ['will want','will want','will want','will want','will want']
  }},
  {inf:'take', es:{es:'tomar / llevar', en:'to take'}, forms:{
    present: ['take','take','takes','take','take'],
    past:    ['took','took','took','took','took'],
    perfect: ['have taken','have taken','has taken','have taken','have taken'],
    future:  ['will take','will take','will take','will take','will take']
  }},
  {inf:'get', es:{es:'conseguir / recibir', en:'to get'}, forms:{
    present: ['get','get','gets','get','get'],
    past:    ['got','got','got','got','got'],
    perfect: ['have gotten','have gotten','has gotten','have gotten','have gotten'],
    future:  ['will get','will get','will get','will get','will get']
  }},
  {inf:'see', es:{es:'ver', en:'to see'}, forms:{
    present: ['see','see','sees','see','see'],
    past:    ['saw','saw','saw','saw','saw'],
    perfect: ['have seen','have seen','has seen','have seen','have seen'],
    future:  ['will see','will see','will see','will see','will see']
  }},
  {inf:'speak', es:{es:'hablar', en:'to speak'}, forms:{
    present: ['speak','speak','speaks','speak','speak'],
    past:    ['spoke','spoke','spoke','spoke','spoke'],
    perfect: ['have spoken','have spoken','has spoken','have spoken','have spoken'],
    future:  ['will speak','will speak','will speak','will speak','will speak']
  }},
  {inf:'work', es:{es:'trabajar', en:'to work'}, forms:{
    present: ['work','work','works','work','work'],
    past:    ['worked','worked','worked','worked','worked'],
    perfect: ['have worked','have worked','has worked','have worked','have worked'],
    future:  ['will work','will work','will work','will work','will work']
  }}
];

/* ==================================================
   BÁSICOS
================================================== */
/* p = nombre de la letra en inglés americano, con respelling para hispanohablantes */
const ALPHABET = [
  {l:'A', p:'éi'},   {l:'B', p:'bi'},   {l:'C', p:'si'},   {l:'D', p:'di'},
  {l:'E', p:'i'},    {l:'F', p:'ef'},   {l:'G', p:'yi'},   {l:'H', p:'éich'},
  {l:'I', p:'ai'},   {l:'J', p:'yéi'},  {l:'K', p:'kéi'},  {l:'L', p:'el'},
  {l:'M', p:'em'},   {l:'N', p:'en'},   {l:'O', p:'ou'},   {l:'P', p:'pi'},
  {l:'Q', p:'kiu'},  {l:'R', p:'ar'},   {l:'S', p:'es'},   {l:'T', p:'ti'},
  {l:'U', p:'iu'},   {l:'V', p:'vi'},   {l:'W', p:'dábl-iu'}, {l:'X', p:'eks'},
  {l:'Y', p:'uái'},  {l:'Z', p:'zi'}
];

/* Antes «acentos» del francés: ahora, el acento de palabra del inglés.
   sym = el patrón o la palabra con la sílaba fuerte marcada; name = etiqueta
   corta (texto plano, es · en); ex se dice con voz: la primera palabra. */
const ACCENTS = [
  {sym:'TA·ble', name:'Primera sílaba · First syllable',
   desc:{es:"En la mayoría de sustantivos y adjetivos de dos sílabas la fuerza cae en la primera: suena más fuerte, más larga y más clara; la segunda se debilita. No la pronuncies pareja, como en español.", en:"In most two-syllable nouns and adjectives the stress is on the first syllable: it is louder, longer and clearer; the second one gets weak. Don't say both evenly, like in Spanish."},
   ex:{es:'table, doctor, teacher, happy', en:'table, doctor, teacher, happy'}},
  {sym:'be·GIN', name:'Segunda sílaba · Second syllable',
   desc:{es:"Muchos verbos de dos sílabas y las palabras con prefijos como be-, de-, re-, ex- llevan la fuerza en la segunda sílaba: begin, decide, arrive, explain.", en:"Many two-syllable verbs and words with prefixes like be-, de-, re-, ex- have the stress on the second syllable: begin, decide, arrive, explain."},
   ex:{es:'begin, decide, arrive, explain', en:'begin, decide, arrive, explain'}},
  {sym:'REcord · reCORD', name:'Sustantivo o verbo · Noun or verb',
   desc:{es:"Algunas palabras cambian de significado según dónde cae el acento: como sustantivo, en la 1.ª sílaba (a PRESent = un regalo); como verbo, en la 2.ª (to preSENT = presentar).", en:"Some words change meaning with the stress: as a noun, on the 1st syllable (a PRESent = a gift); as a verb, on the 2nd (to preSENT = to show)."},
   ex:{es:'present, record, increase, import', en:'present, record, increase, import'}},
  {sym:'PHO·to·graph · pho·TO·gra·pher', name:'El acento se mueve · The stress moves',
   desc:{es:"Al añadir terminaciones como -er, -ic, -tion o -ity, el acento salta a la sílaba justo anterior a la terminación: PHOtograph, phoTOgrapher, photoGRAPHic, eduCAtion. Conviene aprender cada palabra entera.", en:"When you add endings like -er, -ic, -tion or -ity, the stress jumps to the syllable just before the ending: PHOtograph, phoTOgrapher, photoGRAPHic, eduCAtion. Learn each whole word."},
   ex:{es:'photograph, photographer, photographic, education', en:'photograph, photographer, photographic, education'}},
  {sym:'ba·NA·na', name:'Sílabas débiles (schwa) · Weak syllables',
   desc:{es:"Las sílabas sin fuerza se reducen a un sonido muy corto y relajado, la schwa: banana suena «ba-NÁ-na», con la primera y la última casi sin vocal. Es lo que más cuesta al oído hispano, que pronuncia todas las vocales por igual.", en:"Syllables without stress shrink to a very short, relaxed sound, the schwa: banana sounds ‘ba-NA-na’, with the first and last vowels almost gone. It is what Spanish ears find hardest, because Spanish says every vowel fully."},
   ex:{es:'banana, about, family, important', en:'banana, about, family, important'}},
  {sym:'GREEN·house · green HOUSE', name:'Palabras compuestas · Compound words',
   desc:{es:"En una palabra compuesta la fuerza cae en la primera parte (a GREENhouse = un invernadero); si son dos palabras sueltas, cae en la segunda (a green HOUSE = una casa verde).", en:"In a compound word the stress is on the first part (a GREENhouse = a glass building for plants); with two separate words it falls on the second (a green HOUSE = a house that is green)."},
   ex:{es:'greenhouse, blackboard, toothbrush, airport', en:'greenhouse, blackboard, toothbrush, airport'}}
];

const NEW_SOUNDS = [
  {t:{es:'Vocal corta y larga: ship – sheep', en:'Short and long vowels: ship – sheep'}, say:'ship, sheep', exSay:'ship, sheep, bit, beat, live, leave',
   desc:{es:"El español tiene una sola «i». El inglés distingue una corta y relajada (ship, bit, live) de una larga y tensa (sheep, beat, leave). Si las mezclas, ship (barco) suena como sheep (oveja). Para la larga, alarga el sonido y sonríe un poco.", en:"Spanish has only one ‘i’. English has a short, relaxed one (ship, bit, live) and a long, tense one (sheep, beat, leave). If you mix them, ship sounds like sheep. For the long one, hold the sound and smile a little."},
   ex:'ship – sheep, bit – beat, live – leave'},
  {t:{es:'La schwa: la vocal perezosa', en:'The schwa: the lazy vowel'}, say:'banana', exSay:'banana, about, teacher, family',
   desc:{es:"Es el sonido más frecuente del inglés: una vocal relajada, corta y sin color, como una «e» muy débil. Aparece en las sílabas sin fuerza: about, banana, teacher. En español cada vocal se pronuncia entera; aquí hay que «tragarse» las débiles.", en:"It is the most common sound in English: a relaxed, short vowel with no color, like a very weak ‘e’. It appears in unstressed syllables: about, banana, teacher. Spanish says every vowel fully; here you must ‘swallow’ the weak ones."},
   ex:'banana, about, teacher, family'},
  {t:{es:'La th: sorda y sonora', en:'The th: voiceless and voiced'}, say:'think, this', exSay:'think, three, this, mother, with',
   desc:{es:"No existen en el español de América (en España, la «z» de «zapato» se parece a la sorda). Pon la punta de la lengua entre los dientes y deja pasar el aire. Sorda (think, three): solo aire. Sonora (this, mother): la garganta vibra, como una «d» suave. No la cambies por t, f ni s.", en:"They don't exist in Latin American Spanish (in Spain, the ‘z’ of ‘zapato’ is similar to the voiceless one). Put the tip of your tongue between your teeth and let air pass. Voiceless (think, three): just air. Voiced (this, mother): your throat vibrates, like a soft ‘d’. Don't replace it with t, f or s."},
   ex:'think, three, this, mother, with'},
  {t:{es:'La h aspirada', en:'The breathy h'}, say:'house, hello', exSay:'house, hello, happy, behind, who',
   desc:{es:"En español la «h» es muda. En inglés se pronuncia: un soplo de aire desde la garganta, más suave que la «j» española. Si la omites, hot suena como ot y hair como air. Ojo: en unas pocas palabras sí es muda, como hour y honest.", en:"In Spanish the ‘h’ is silent. In English you say it: a puff of air from the throat, softer than the Spanish ‘j’. If you skip it, hot sounds like ot and hair like air. Careful: in a few words it is silent, like hour and honest."},
   ex:'house, hello, happy, behind, who'},
  {t:{es:'La s inicial sin «e»', en:'Starting with s, with no ‘e’'}, say:'school, Spain', exSay:'school, Spain, student, street, speak',
   desc:{es:"El español no admite «sp-», «st-» ni «sk-» al empezar: añadimos una «e» (espanish, eschool, estudent). En inglés no hay vocal: empieza con una «s» larga y suave y sigue directo: s-chool, s-pain.", en:"Spanish doesn't allow ‘sp-’, ‘st-’ or ‘sk-’ at the start: we add an ‘e’ (espanish, eschool, estudent). In English there is no vowel: start with a long, soft ‘s’ and go straight on: s-chool, s-pain."},
   ex:'school, Spain, student, street, speak'},
  {t:{es:'v y b son sonidos distintos', en:'v and b are different sounds'}, say:'very, berry', exSay:'very, berry, vote, boat, vest, best',
   desc:{es:"En español la «v» y la «b» suenan igual. En inglés no: para la b juntas los dos labios; para la v apoyas los dientes de arriba en el labio de abajo y haces vibrar el aire. Si las mezclas, very suena como berry (una baya).", en:"In Spanish ‘v’ and ‘b’ sound the same. In English they don't: for b, close both lips; for v, put your top teeth on your bottom lip and let the air vibrate. If you mix them, very sounds like berry."},
   ex:'very – berry, vote – boat, vest – best'}
];

/* Inglés conectado: las palabras se juntan al hablar (fr se dice entero con voz). */
const LIAISONS = [
  {fr:'Turn it off.', note:{es:"La n de turn pasa a it y la t a off: suena «tur-ni-TOF».", en:"The n of turn moves to it and the t to off: it sounds ‘tur-ni-TOF’."}},
  {fr:'An apple', note:{es:"La n de an se pega a la vocal siguiente: «a-NÁ-pl». Antes de sonido de vocal siempre an.", en:"The n of an links to the next vowel: ‘a-NA-pl’. Before a vowel sound always use an."}},
  {fr:'Pick it up.', note:{es:"Consonante final + vocal inicial se unen: «PI-ki-TAP».", en:"A final consonant + a starting vowel join: ‘PI-ki-TAP’."}},
  {fr:'What do you want to do?', note:{es:"Al hablar rápido: do you → «di-iu» (suena «dyu») y want to → «wanna»: «UÁ-dyu-UÁ-na-DU».", en:"In fast speech: do you → ‘dyu’ and want to → ‘wanna’: ‘WHA-dyu-WA-na-DU’."}},
  {fr:'Could you help me?', note:{es:"La d y la y se funden en un sonido nuevo: «KÚ-yu». Igual en did you → «DÍ-yu».", en:"The d and y melt into a new sound: ‘KU-yu’. Same in did you → ‘DI-yu’."}},
  {fr:'Not at all.', note:{es:"En inglés americano la t entre vocales suena como una d muy suave: «NÓ-da-TÓL».", en:"In American English a t between vowels sounds like a very soft d: ‘NO-da-TOL’."}},
  {fr:'A cup of tea', note:{es:"Palabras pequeñas como of se debilitan hasta casi «a»: «a-KÁ-pa-TÍI».", en:"Small words like of get weak, almost ‘a’: ‘a-KA-pa-TEE’."}},
  {fr:'Fish and chips', note:{es:"La palabra and se reduce a una «n» pegada: «FÍ-shen-CHÍPS».", en:"The word and shrinks to a joined ‘n’: ‘FI-shen-CHIPS’."}}
];

const BASIC_QUESTIONS = [
  {fr:'How are you?', es:'¿Cómo estás?', en:'How do you feel today?'},
  {fr:"What's this?", es:'¿Qué es esto?', en:'Asks about a thing you see'},
  {fr:"What's your name?", es:'¿Cómo te llamas?', en:'Asks for someone\'s name'},
  {fr:'What does that mean?', es:'¿Qué significa eso?', en:'Asks for the meaning of a word'},
  {fr:'How much is it?', es:'¿Cuánto cuesta?', en:'Asks for the price'},
  {fr:'Where is the restroom?', es:'¿Dónde está el baño?', en:'Asks for the toilet'},
  {fr:'Could you repeat that, please?', es:'¿Puede repetirlo, por favor?', en:'Asks someone to say it again'},
  {fr:"I don't understand.", es:'No entiendo.', en:'You cannot follow what is said'},
  {fr:'How do you say ... in English?', es:'¿Cómo se dice ... en inglés?', en:'Asks for a word in English'},
  {fr:'Do you speak Spanish?', es:'¿Hablas español?', en:'Asks if someone knows Spanish'}
];

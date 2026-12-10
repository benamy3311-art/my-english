# My English

App web (PWA) para aprender inglés, pensada para hispanohablantes: una clase al
día con sus deberes, un camino de 120 clases hacia el B2, vocabulario con repaso
espaciado (SRS), mini-juegos de práctica (quiz, dictado, verbos, constructor de
frases, shadowing) y recursos de inmersión.

- Interfaz en **español e inglés** (selector integrado); el inglés es siempre
  el idioma que se aprende. La interfaz en inglés es un modo inmersión.
- Funciona **sin cuenta** (el progreso se guarda en el dispositivo). Con sesión
  de Google, el progreso se sincroniza entre dispositivos vía Firebase.
- Instalable como app (PWA) y usable sin conexión.

## Cómo correrla

Es una app estática, sin build ni dependencias:

```
node scripts/dev-server.js 8100
```

y abrir `http://localhost:8100` (sirve también `api/stt.js`, el "Dilo tú").
Con `python -m http.server 8100` también carga, pero sin `/api`. Cualquier
hosting de archivos estáticos sirve para publicarla; "Dilo tú" necesita Vercel.

Tests: `node --test tests/*.test.js`.

## Traspaso / configuración propia

Para conectar tu propio Firebase (login y sincronización), renombrar la marca o
publicar cambios, sigue la guía en [TRASPASO.md](TRASPASO.md). El contexto
técnico para seguir trabajando está en [CONTEXTO.md](CONTEXTO.md).

#!/usr/bin/env node
'use strict';
/* Servidor local de pruebas: sirve la app y monta api/stt.js igual que Vercel,
   leyendo la clave de .env.local. Úsalo en vez de python cuando quieras probar
   el "Dilo tú" de Shadowing:   node scripts/dev-server.js [puerto]   (por defecto 8100)   */
const http = require('http');
const fs = require('fs');
const path = require('path');
require('./lib/eleven');                       // carga .env.local
const stt = require('../api/stt');
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2] || 8100);
const TYPES = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.mp3':'audio/mpeg', '.png':'image/png', '.woff2':'font/woff2', '.svg':'image/svg+xml'};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if(url.pathname === '/api/stt') return stt(req, res);
  let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  if(!file.startsWith(ROOT) || /(^|\/)\.(env|git)/.test(path.relative(ROOT, file))){ res.writeHead(403).end(); return; }
  if(fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (err, buf) => {
    if(err){ res.writeHead(404).end('404'); return; }
    res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
    res.end(buf);
  });
}).listen(PORT, () => console.log('http://localhost:' + PORT));

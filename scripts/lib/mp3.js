'use strict';
/* Chequeos baratos de un mp3 según el bitrate configurado. */
const BYTES_PER_SEC = require('./eleven').BYTES_PER_SEC;
function check(buf, text){
  let start = 0;
  if(buf.slice(0, 3).toString() === 'ID3' && buf.length > 10){
    start = 10 + ((buf[6] & 127) << 21 | (buf[7] & 127) << 14 | (buf[8] & 127) << 7 | (buf[9] & 127));
  }
  if(buf.length < 3000) return 'demasiado pequeño (' + buf.length + ' bytes)';
  if(!(buf[start] === 0xFF && (buf[start + 1] & 0xE0) === 0xE0)) return 'no empieza con un frame mp3';
  const secs = (buf.length - start) / BYTES_PER_SEC;
  const perChar = secs / text.length;
  if(text.length >= 5 && perChar < 0.03) return 'sospechosamente corto (' + secs.toFixed(1) + ' s para ' + text.length + ' letras)';
  if(secs > 1 + text.length * 0.6) return 'sospechosamente largo (' + secs.toFixed(1) + ' s)';
  return null;
}
module.exports = {check};

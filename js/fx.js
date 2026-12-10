/* ==================================================
   FX — efectos de recompensa
   Confeti, destellos, rebotes y una vibración corta para que cada logro
   (marcar una tarea, acertar, terminar el repaso, cumplir el día) se sienta.

   - Todo es decorativo: si el sistema pide "reducir movimiento" no se
     dibuja nada (las animaciones CSS también se apagan en styles.css).
   - El confeti se pinta en un único <canvas> que se crea al usarlo y se
     quita al terminar; no intercepta toques.
================================================== */
const FX = (() => {
  const COLORS = ['#FFD84A', '#2A45F5', '#F2553D', '#2FBF8A', '#9B8CFF', '#FF8FB1'];
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rand = (a, b) => a + Math.random() * (b - a);

  let canvas = null, ctx = null, parts = [], raf = null, last = 0;

  function ensureCanvas(){
    if(canvas) return;
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:150';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
  }

  function tick(ts){
    const dt = Math.min(0.034, (ts - last) / 1000 || 0.016);
    last = ts;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(p => p.age < p.life);
    parts.forEach(p => {
      p.age += dt;
      p.vy += p.g * dt;
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      const left = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, left * 3.2);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if(p.round){ ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 6.2832); ctx.fill(); }
      // el ancho "respira" con el giro para que parezca papel que da vueltas
      else ctx.fillRect(-p.w / 2, -p.h / 2, p.w * (0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.7))), p.h);
      ctx.restore();
    });
    if(parts.length) raf = requestAnimationFrame(tick);
    else { raf = null; canvas.remove(); canvas = null; ctx = null; }
  }

  // angle en grados (-90 = hacia arriba), spread = abanico total
  function spawn(x, y, n, o){
    if(reduced()) return;
    ensureCanvas();
    for(let i = 0; i < n; i++){
      const a = (o.angle + rand(-o.spread / 2, o.spread / 2)) * Math.PI / 180;
      const v = rand(o.speed[0], o.speed[1]);
      parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        g: o.gravity, drag: o.drag,
        w: rand(o.size[0], o.size[1]), h: rand(o.size[0], o.size[1]) * 0.62,
        rot: rand(0, 6.28), spin: rand(-9, 9),
        color: COLORS[(Math.random() * COLORS.length) | 0],
        round: Math.random() < 0.28,
        age: 0, life: rand(o.life[0], o.life[1])
      });
    }
    if(!raf){ last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  function centerOf(el){
    if(!el || !el.getBoundingClientRect) return [innerWidth / 2, innerHeight * 0.62];
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }

  /* Destello pequeño alrededor de un elemento: marcar una tarea, acertar. */
  function burst(el, n){
    const [x, y] = centerOf(el);
    spawn(x, y, n || 14, {angle: -90, spread: 360, speed: [120, 330], gravity: 520, drag: 2.2, size: [5, 9], life: [0.45, 0.8]});
  }

  /* Chorro de confeti hacia arriba desde un elemento (o el centro). */
  function confetti(el, n){
    const [x, y] = centerOf(el);
    spawn(x, y, n || 46, {angle: -90, spread: 100, speed: [380, 820], gravity: 1500, drag: 1.1, size: [7, 12], life: [1.1, 1.8]});
  }

  /* La grande: dos cañones desde las esquinas de abajo. Día completo, repaso terminado. */
  function celebrate(){
    const o = {spread: 46, speed: [650, 1250], gravity: 1500, drag: 0.9, size: [7, 13], life: [1.5, 2.4]};
    spawn(-10, innerHeight * 0.92, 60, Object.assign({angle: -62}, o));
    spawn(innerWidth + 10, innerHeight * 0.92, 60, Object.assign({angle: -118}, o));
  }

  /* Reproduce una animación CSS de un solo uso añadiendo una clase. */
  function pop(el, cls){
    if(!el) return;
    cls = cls || 'fx-pop';
    el.classList.remove(cls);
    void el.offsetWidth;                       // reinicia la animación si ya estaba
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), {once: true});
  }

  /* Vibración corta (donde el dispositivo la permite; en iPhone no hace nada). */
  function buzz(pattern){
    if(reduced() || !navigator.vibrate) return;
    try{ navigator.vibrate(pattern); }catch(e){}
  }

  // El botón de escuchar "late" al tocarlo
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.speak-btn');
    if(b) pop(b, 'ping');
  });

  return {burst, confetti, celebrate, pop, buzz};
})();

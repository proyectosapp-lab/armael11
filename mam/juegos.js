// juegos.js — los juegos de Mano a mano: Penales, Tiro libre (fútbol) y Triples (NBA). Script clásico, expone
// window.mamJuegos. Un solo motor (gesto de deslizar → dirección, potencia y efecto; pelota en 3D con gravedad y
// comba; una cámara con perspectiva; dibujo en canvas sin imágenes; sonido sintetizado sin archivos) y tres pieles.
// El de tenis (el saque) vive en la web de Sacá vos, con el mismo espíritu: el punto se juega entero, a la vista.
//
//   mamJuegos.montar(el, 'penales' | 'libre' | 'triples', { ahora, vibrar, compartir(texto, url), rival, alTerminar,
//                                                           reto, apodo(), base, hito(nombre) })
//   mamJuegos.desmontar()
//   mamJuegos.leerReto(texto) → { juego, semilla, r, de } | null      un link de reto, validado
//
// 11/11 — el siguiente nivel. (1) Mi pateador, de espaldas: carrera, golpe, festejo. (2) La repetición del gol desde
// atrás del arco, lenta. (3) Haces de luz, teléfonos en la tribuna, la estela como cinta, el golpe en el pasto.
// (4) Retar a un amigo: cada tanda tiene una semilla; el link la lleva y el amigo juega exactamente la misma.
//
// 20/11 — (1) Triples: cámara alta, como la de la tele, y el aro armado en el mundo: soporte, tablero, cuello, anillo y
// red, cada cosa en su lugar y girando junta con la cancha; la pelota entra entre la mitad de atrás y la de adelante
// del anillo, y la cámara se acerca mientras vuela. (2) Las figuras vistas desde atrás del arco se dibujan espejadas:
// antes el arquero que manejás (y el de la repetición) volaba con los pies por delante. Después de volar, cae.
// (3) Otra piel para el marcador, los rótulos y la pantalla final: placas lisas, sin brillos ni emojis.
//
// Reglas de diseño: todo es gratis; sin plata, sin premios; "vs el modelo" es el rival (un arquero o un defensor
// con número), nunca un jugador real con nombre y foto. Nada de acá toca la red.
//
// Determinismo: la física corre a paso fijo (1/120 s) y lo único al azar pasa por `azar()`, que el simulador
// reemplaza por una semilla. El dibujo (confeti, tribuna, estrellas) usa `hash(i)` y el reloj del juego, nunca
// `azar()`: así el simulador sin pantalla juega exactamente lo mismo que el teléfono.
(function (raiz) {
  'use strict';
  const W = 360, H = 540;                                   // el lienzo lógico: se escala al ancho que haya
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let O = {};                                               // opciones del cascarón
  const ahora = () => (O.ahora ? O.ahora() : (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const vibrar = (t) => { try { O.vibrar && O.vibrar(t); } catch (e) {} };
  // La semilla (11/11): cada tanda tiene la suya, y cada tiro saca su propia suerte de (semilla, canal, número de tiro).
  // Así dos personas con la misma semilla juegan EXACTAMENTE la misma tanda —los mismos amagos, las mismas patadas del
  // rival, los mismos lugares— sin que lo que hizo uno en el tiro 1 le cambie la suerte al tiro 2. Es lo que hace
  // posible retar a un amigo. El simulador pasa su propio `azar` y esto no interviene.
  let SEM = null, RNG = null, RETO = null, TANDA = 0;
  const nuevaSemilla = () => Math.floor(Math.random() * 4294967296) >>> 0;
  const mezclar = (a, b) => { let h = (a ^ Math.imul((b + 0x9E3779B9) | 0, 0x85EBCA6B)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; };
  const mulberry = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const sembrar = (canal, n) => { if (SEM != null && !O.azar) RNG = mulberry(mezclar(mezclar(SEM, canal), n)); };
  const azar = () => (O.azar ? O.azar() : RNG ? RNG() : Math.random());
  // "Otra vez": una tanda nueva, con otra semilla; el reto (si lo había) ya se jugó
  function otraTanda() { TANDA++; RETO = null; SEM = O.azar ? null : nuevaSemilla(); RNG = null; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const hash = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  const leer = (k, d) => { try { const v = raiz.localStorage && raiz.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const guardar = (k, v) => { try { raiz.localStorage && raiz.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const reducido = () => { try { return !!(raiz.matchMedia && raiz.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };

  /* ─── el sonido: todo sintetizado con Web Audio (sin archivos, sin derechos de nadie). Se despierta con el
     primer toque, que es lo que piden los teléfonos. Se apaga con el botón, y queda guardado. ─── */
  const Sonido = (() => {
    let ctx = null, on = leer('mam.sonido', false) === true, ruidoBuf = null, amb = null;
    const ac = () => { if (!on) return null; try { const AC = raiz.AudioContext || raiz.webkitAudioContext; if (!AC) return null; ctx = ctx || new AC(); if (ctx.state === 'suspended') ctx.resume(); return ctx; } catch (e) { return null; } };
    const buf = (c) => { if (!ruidoBuf) { ruidoBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = ruidoBuf.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; } } return ruidoBuf; };
    function tono(f0, f1, dur, tipo, vol, retraso) {
      const c = ac(); if (!c) return; const t = c.currentTime + (retraso || 0);
      const o = c.createOscillator(), g = c.createGain(); o.type = tipo || 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 || f0), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function ruido(dur, vol, tipoFiltro, f0, f1, retraso) {
      const c = ac(); if (!c) return; const t = c.currentTime + (retraso || 0);
      const src = c.createBufferSource(); src.buffer = buf(c); src.loop = true;
      const f = c.createBiquadFilter(); f.type = tipoFiltro || 'lowpass'; f.frequency.setValueAtTime(f0 || 1000, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.06, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(c.destination); src.start(t); src.stop(t + dur + 0.05);
    }
    const E = {
      patada: () => { tono(110, 45, 0.14, 'sine', 0.7); ruido(0.06, 0.25, 'lowpass', 900); },
      pique: () => { tono(160, 90, 0.09, 'sine', 0.35); },
      poste: () => { tono(1900, 1500, 0.35, 'triangle', 0.25); tono(2900, 2500, 0.22, 'sine', 0.12); ruido(0.04, 0.2, 'highpass', 3000); },
      red: () => { ruido(0.3, 0.3, 'bandpass', 2500, 900); },
      atajada: () => { ruido(0.1, 0.45, 'lowpass', 700); tono(200, 120, 0.08, 'sine', 0.3); },
      gol: () => { ruido(1.6, 0.55, 'lowpass', 500, 1400); ruido(1.2, 0.25, 'bandpass', 900, 1600, 0.1); },
      ohh: () => { ruido(0.7, 0.3, 'lowpass', 400, 250); },
      silbato: () => { tono(2300, 2300, 0.22, 'square', 0.07); tono(2300, 2300, 0.4, 'square', 0.07, 0.28); },
      swish: () => { ruido(0.22, 0.35, 'highpass', 3500); },
      aro: () => { tono(1400, 1300, 0.18, 'triangle', 0.22); },
      tablero: () => { tono(320, 200, 0.12, 'square', 0.1); ruido(0.05, 0.2, 'lowpass', 1500); },
      buzzer: () => { tono(230, 230, 0.7, 'sawtooth', 0.2); },
      tic: () => { tono(1100, 1100, 0.04, 'square', 0.07); },
      marca: () => { [523, 659, 784, 1047].forEach((f, i) => tono(f, f, 0.2, 'triangle', 0.16, i * 0.11)); },
    };
    // el murmullo de la tribuna: ruido grave, bajito, con una respiración lenta
    function murmurar(si) {
      if (!si) { if (amb) { try { amb.g.gain.exponentialRampToValueAtTime(0.0001, amb.c.currentTime + 0.4); amb.src.stop(amb.c.currentTime + 0.5); amb.lfo.stop(amb.c.currentTime + 0.5); } catch (e) {} amb = null; } return; }
      const c = ac(); if (!c || amb) return;
      try {
        const src = c.createBufferSource(); src.buffer = buf(c); src.loop = true;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 360;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.045, c.currentTime + 2);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.02; lfo.connect(lg).connect(g.gain); lfo.start();
        src.connect(f).connect(g).connect(c.destination); src.start(); amb = { src, g, c, lfo };
      } catch (e) {}
    }
    return {
      tocar: (n) => { try { E[n] && E[n](); } catch (e) {} },
      despertar: () => { ac(); },
      activo: () => on,
      alternar: () => { on = !on; guardar('mam.sonido', on); if (!on) murmurar(false); else { ac(); murmurar(true); } return on; },
      murmurar,
    };
  })();
  const son = (n) => Sonido.tocar(n);
  // al irse a segundo plano, la tribuna se calla; vuelve con el próximo toque
  try { raiz.document && raiz.document.addEventListener('visibilitychange', () => { if (raiz.document.hidden) Sonido.murmurar(false); }); } catch (e) {}

  /* ─── la cámara: mundo (x a la derecha, y arriba, z adelante; metros) → pantalla ───
     La cámara está en (0, altura, 0) mirando a +z, con un poco de inclinación hacia abajo. */
  // Una cámara de verdad: está en (x0, alt, z0), mira hacia +z (dir 1) o −z (dir −1) e inclina la vista hacia abajo
  // `pitch` radianes. `cy` es dónde cae en pantalla la línea de la mirada; el horizonte queda más arriba, en cy − foco·tan(pitch).
  function camara(cfg) {
    const C = Object.assign({ x0: 0, alt: 1.5, z0: 0, dir: 1, pitch: 0, foco: 330, cy: 215 }, cfg);
    const cp = Math.cos(C.pitch), sp = Math.sin(C.pitch);
    const cam = {
      alt: C.alt, foco: C.foco, z0: C.z0, dir: C.dir, pitch: C.pitch, cy: C.cy, x0: C.x0,
      hz: C.cy - C.foco * Math.tan(C.pitch),
      p: (x, y, z) => {
        const dx = C.dir * (x - C.x0), dz = C.dir * (z - C.z0), dy = y - C.alt;
        const d = Math.max(0.3, dz * cp - dy * sp), yv = dy * cp + dz * sp;
        return { x: W / 2 + (dx * C.foco) / d, y: C.cy - (yv * C.foco) / d, k: C.foco / d, d };
      },
      // de la pantalla al mundo: qué punto del plano z = zPlano cae bajo el píxel (sx, sy). Para apuntar con el dedo.
      inv: (sx, sy, zPlano) => {
        const dz = C.dir * (zPlano - C.z0), a = (C.cy - sy) / C.foco;
        const dy = dz * (a * cp - sp) / (cp + a * sp); const d = Math.max(0.3, dz * cp - dy * sp);
        return { x: C.x0 + C.dir * (sx - W / 2) * d / C.foco, y: C.alt + dy, z: zPlano };
      },
      // la misma cámara, un poco más cerca: el "empujón" mientras la pelota vuela
      cerca: (push) => camara(Object.assign({}, C, { foco: C.foco * (1 + push) })),
    };
    return cam;
  }

  /* ─── el gesto: deslizar. Devuelve dirección (−1…1), largo (px), velocidad (px/ms) y comba (−1…1) ─── */
  function Gesto(cv, alSoltar, alMover) {
    let pts = null;
    const xy = (ev) => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H, t: ahora() }; };
    cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (e) {} Sonido.despertar(); Sonido.murmurar(true); pts = [xy(ev)]; });
    cv.addEventListener('pointermove', (ev) => { if (!pts) return; pts.push(xy(ev)); if (pts.length > 60) pts.splice(1, 1); alMover && alMover(resumen(pts)); });
    const fin = (ev) => { if (!pts) return; pts.push(xy(ev)); const r = resumen(pts); pts = null; alSoltar(r); };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    function resumen(p) {
      const a = p[0], b = p[p.length - 1];
      const dx = b.x - a.x, dy = b.y - a.y, largo = Math.hypot(dx, dy), dt = Math.max(16, b.t - a.t);
      // comba: cuánto se aparta el camino de la cuerda (positivo = curva hacia la derecha mirando hacia arriba)
      let comba = 0;
      if (largo > 30 && p.length > 4) {
        const m = p[Math.floor(p.length / 2)];
        const cross = (dx * (m.y - a.y) - dy * (m.x - a.x)) / largo;   // distancia con signo a la cuerda
        comba = clamp(cross / (largo * 0.35), -1, 1);
      }
      return { dx, dy, largo, vel: largo / dt, comba, angulo: Math.atan2(dx, -dy), toque: largo < 12, x: a.x, y: a.y };
    }
    return { cancelar: () => { pts = null; } };
  }

  /* ─── el lienzo ─── */
  let CV = null, CTX = null, anim = null, G = null, gesto = null, RAIZ = null;
  function prepararLienzo(cv) {
    const ancho = Math.min(430, cv.parentElement.clientWidth || 360); const dpr = Math.min(2, (raiz.devicePixelRatio || 1));
    cv.style.width = ancho + 'px'; cv.style.height = Math.round(ancho * H / W) + 'px';
    cv.width = Math.round(ancho * dpr); cv.height = Math.round(ancho * H / W * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx.roundRect) ctx.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
    return ctx;
  }
  // paso fijo (1/120 s): la física sale igual a 30, 60 o 120 cuadros por segundo, y si un cuadro se saltea no cambia el tiro
  const PASO = 1 / 120;
  function loop() { parar(); let ult = ahora(), acum = 0; const paso = () => { if (!G) return; const t = ahora(); acum += Math.min(0.1, Math.max(0, t - ult) / 1000); ult = t; while (acum >= PASO) { G.avanzar(PASO); acum -= PASO; } G.dibujar(); if (G.refrescar) G.refrescar(); anim = requestAnimationFrame(paso); }; anim = requestAnimationFrame(paso); }
  function parar() { if (anim) cancelAnimationFrame(anim); anim = null; }

  /* ─── piezas de dibujo compartidas ─── */
  function sombra(ctx, p, r, a) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.3, r * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  function pelotaFutbol(ctx, x, y, r, rot) {
    ctx.save(); ctx.translate(x, y);
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e6e9ee'); g.addColorStop(1, '#b9bec6');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip(); ctx.rotate(rot); ctx.fillStyle = '#1b1b1f';
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const cx = Math.cos(a) * r * 0.62, cy = Math.sin(a) * r * 0.62; ctx.beginPath(); for (let k = 0; k < 5; k++) { const b = a + k * Math.PI * 2 / 5; ctx.lineTo(cx + Math.cos(b) * r * 0.26, cy + Math.sin(b) * r * 0.26); } ctx.closePath(); ctx.fill(); }
    ctx.beginPath(); for (let k = 0; k < 5; k++) { const b = rot + k * Math.PI * 2 / 5; ctx.lineTo(Math.cos(b) * r * 0.3, Math.sin(b) * r * 0.3); } ctx.closePath(); ctx.fill();
    ctx.restore();
    // el brillo de la luz
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(1, r * 0.08); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  function pelotaBasquet(ctx, x, y, r, rot, fuego) {
    ctx.save(); ctx.translate(x, y);
    if (fuego) { const f = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.2); f.addColorStop(0, 'rgba(255,200,60,.55)'); f.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = f; ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); ctx.fill(); }
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r); g.addColorStop(0, '#ffa75c'); g.addColorStop(0.75, '#e07a28'); g.addColorStop(1, '#a8480c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip(); ctx.rotate(rot);
    ctx.strokeStyle = '#2a1206'; ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-r * 0.9, 0, r * 0.75, r * 1.05, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(r * 0.9, 0, r * 0.75, r * 1.05, 0, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function texto(ctx, t, x, y, tam, color, peso, alin) { ctx.save(); ctx.font = (peso || 700) + ' ' + tam + 'px Poppins, system-ui, sans-serif'; ctx.fillStyle = color; ctx.textAlign = alin || 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); ctx.restore(); }
  // el rótulo del resultado: un tercio inferior, como el de la tele. Una franja oscura que se abre, el filete de color
  // que la cruza y el texto que entra desde la izquierda. Abajo, para no tapar lo que pasa en el arco o en el aro.
  function cartel(ctx, t, sub, color, k) {
    const e = easeOut(k * 6), al = k > 0.8 ? clamp((1 - k) * 5, 0, 1) : 1; const alto = sub ? 70 : 54, y0 = H - 34 - alto;
    ctx.save(); ctx.globalAlpha = al;
    const yb = y0 + (alto / 2) * (1 - e), hb = alto * e;
    ctx.fillStyle = 'rgba(20,17,15,.9)'; ctx.fillRect(0, yb, W, hb);
    ctx.fillStyle = color; ctx.fillRect(0, yb, 5, hb); ctx.fillRect(0, yb, W * easeOut(k * 3.5), 2);
    const entra = easeOut(clamp(k * 6 - 0.25, 0, 1)); ctx.globalAlpha = al * entra;
    ctx.font = '800 32px Poppins, system-ui, sans-serif'; const tam = Math.min(32, Math.floor(32 * (W - 48) / Math.max(1, ctx.measureText(t).width)));
    texto(ctx, t, 22 - 14 * (1 - entra), y0 + (sub ? 27 : alto / 2 + 1), tam, color, 800, 'left');
    if (sub) texto(ctx, sub, 23 - 14 * (1 - entra), y0 + 52, 12.5, 'rgba(255,255,255,.88)', 600, 'left');
    ctx.restore();
  }
  function flechaGuia(ctx, x, y, k, tx, ty) {
    // la insinuación del gesto: un dedo que desliza, en bucle; hacia arriba o hacia un destino (el ángulo del arco)
    const a = (k % 1.8) / 1.8; const al = a < 0.75 ? 1 : 1 - (a - 0.75) * 4; const e = easeOut(a / 0.75);
    const ex = tx == null ? x : lerp(x, tx, e), ey = ty == null ? y - e * 90 : lerp(y, ty, e);
    ctx.save(); ctx.globalAlpha = 0.85 * al;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 11, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(ex, ey, 18, 0, Math.PI * 2); ctx.fill();
    if (tx != null) { const q = { x: tx, y: ty }; ctx.strokeStyle = 'rgba(232,227,55,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 12, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  // el marcador de arriba: dos placas lisas (la mía, con su filete de color) y, abajo, la consigna en una placa a la medida
  function placa(ctx, x, y, w, h, r, a) { ctx.fillStyle = 'rgba(20,17,15,' + (a == null ? 0.86 : a) + ')'; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function hud(ctx, izq, der, abajo, color) {
    ctx.save(); ctx.font = '700 14px Poppins, system-ui, sans-serif';
    const wi = Math.ceil(ctx.measureText(izq).width) + 28, wd = Math.ceil(ctx.measureText(der).width) + 24;
    placa(ctx, 10, 12, wi, 32, 7); placa(ctx, W - 10 - wd, 12, wd, 32, 7);
    if (color) { ctx.save(); ctx.beginPath(); ctx.roundRect(10, 12, wi, 32, 7); ctx.clip(); ctx.fillStyle = color; ctx.fillRect(10, 12, 4, 32); ctx.restore(); }
    texto(ctx, izq, 26, 28.5, 14, '#fff', 700, 'left'); texto(ctx, der, W - 22, 28.5, 14, '#fff', 700, 'right');
    if (abajo) { ctx.font = '600 12.5px Poppins, system-ui, sans-serif'; const w = Math.min(W - 24, Math.ceil(ctx.measureText(abajo).width) + 30); placa(ctx, W / 2 - w / 2, H - 46, w, 30, 8, 0.82); texto(ctx, abajo, W / 2, H - 30.5, 12.5, '#fff', 600); }
    ctx.restore();
  }
  function tandas(ctx, lista, x, y, derecha) { const n = lista.length; for (let i = 0; i < n; i++) { const cx = derecha ? x - (n - 1 - i) * 15 : x + i * 15; ctx.beginPath(); ctx.arc(cx, y, 5.5, 0, Math.PI * 2); ctx.fillStyle = lista[i] === 1 ? '#3ED17A' : lista[i] === 0 ? '#E8473C' : 'rgba(255,255,255,.3)'; ctx.fill(); if (lista[i] == null) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke(); } } }
  // la lectura del gesto que acabás de hacer: dos barritas (fuerza y altura) que se apagan solas
  function lecturaGesto(ctx, L, t) {
    if (!L || t > 1.6) return; const al = t < 1.2 ? 1 : 1 - (t - 1.2) / 0.4;
    ctx.save(); ctx.globalAlpha = al; placa(ctx, 12, 78, 118, 44, 7, 0.8);
    const barra = (y, nombre, v, c) => { texto(ctx, nombre, 20, y, 9.5, 'rgba(255,255,255,.75)', 700, 'left'); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.roundRect(62, y - 3.5, 60, 7, 3.5); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(62, y - 3.5, 60 * clamp(v, 0.04, 1), 7, 3.5); ctx.fill(); };
    barra(90, 'fuerza', L.fuerza, '#E8731C'); barra(110, 'altura', L.altura, '#8bb4ff'); ctx.restore();
  }
  // confeti: 70 papelitos que salen del centro y caen; todo sale de `hash`, así se ve igual en cada teléfono
  function confeti(ctx, e, colores) {
    if (e == null || e > 1.8) return; ctx.save();
    for (let i = 0; i < 70; i++) {
      const x0 = W / 2 + (hash(i) - 0.5) * 80, vx = (hash(i + 101) - 0.5) * 340, vy = -300 - hash(i + 202) * 220;
      const x = x0 + vx * e, y = H * 0.42 + vy * e + 300 * e * e; if (y > H + 10 || e < 0) continue;
      const rot = e * (hash(i + 303) - 0.5) * 14; const al = e < 1.3 ? 1 : 1 - (e - 1.3) / 0.5;
      ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = colores[i % colores.length]; ctx.fillRect(-4, -2.5, 8, 5); ctx.restore();
    }
    ctx.restore();
  }
  // la estela de la pelota: fantasmas que se apagan; en llamas cuando hay racha
  function estela(ctx, cam, lista, rw, fuego) {
    if (!lista || lista.length < 2) return; ctx.save(); ctx.lineCap = 'round';
    let a = cam.p(lista[0].x, lista[0].y, lista[0].z);
    for (let i = 1; i < lista.length; i++) { const q = cam.p(lista[i].x, lista[i].y, lista[i].z); const k = i / (lista.length - 1); ctx.globalAlpha = (fuego ? 0.55 : 0.36) * k * k; ctx.strokeStyle = fuego ? (i % 2 ? '#FFD23F' : '#FF7A1A') : '#fff'; ctx.lineWidth = Math.max(1.2, rw * q.k * (0.5 + 1.3 * k)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(q.x, q.y); ctx.stroke(); a = q; }
    ctx.restore();
  }
  // el golpe: un anillo que se abre en el pasto y unas briznas que saltan (e: 0 → 1). Todo sale de `hash`.
  function impacto(ctx, x, y, e, r) {
    if (e == null || e < 0 || e >= 1) return; ctx.save(); const k = easeOut(e);
    ctx.globalAlpha = (1 - e) * 0.85; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * (1 - e) + 0.5; ctx.beginPath(); ctx.ellipse(x, y, r * (0.7 + 2.4 * k), r * (0.28 + 0.95 * k), 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 10; i++) { const a = -Math.PI * (0.12 + 0.76 * hash(i + 31)), d = r * (1.2 + 3.8 * hash(i + 47)) * k; ctx.fillStyle = i % 3 ? '#2E9A52' : '#9BE8A8'; ctx.fillRect(x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d + 2.2 * r * e * e, 2.6, 2.6); }
    ctx.restore();
  }
  // los haces de los reflectores: tres conos de luz que bajan de arriba hasta el pasto, apenas visibles
  function haces(ctx, cam, gx, zArco) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [lx, dx] of [[W * 0.12, -7], [W * 0.5, 0], [W * 0.88, 7]]) { const s = cam.p(gx + dx * 0.6, 0, zArco - 6); const an = Math.min(150, Math.max(46, 5.5 * s.k)); const g = ctx.createLinearGradient(lx, 12, s.x, s.y); g.addColorStop(0, 'rgba(255,246,205,.17)'); g.addColorStop(0.7, 'rgba(255,246,205,.05)'); g.addColorStop(1, 'rgba(255,246,205,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx - 10, 12); ctx.lineTo(lx + 10, 12); ctx.lineTo(s.x + an, s.y); ctx.lineTo(s.x - an, s.y); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  // la viñeta: los bordes un poco más oscuros, la mirada va al centro
  function vineta(ctx, fuerza) {
    ctx.save(); const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.25, W / 2, H * 0.45, H * 0.85); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + (fuerza == null ? 0.38 : fuerza) + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  // la bruma de la noche sobre lo que está lejos: la tribuna se apaga y el arco queda adelante
  function velo(ctx, y0, y1, color, a0, a1) {
    ctx.save(); const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, color.replace('A', String(a0))); g.addColorStop(1, color.replace('A', String(a1))); ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1) - 1, W, Math.abs(y1 - y0) + 2); ctx.restore();
  }
  /* ─── el reto (11/11): al terminar una tanda, un link. El amigo juega la misma tanda y se compara. ───
     El link lleva el juego, la semilla y lo que hizo el que reta:  #reto=penales.k3f9x2.4-2.fausto
     Todo lo que entra por el link se valida (juego, números con tope, apodo de letras y números): nada se ejecuta. */
  const TOPE_RETO = { penales: [40, 40], libre: [5, 5], triples: [999] };
  const NOMBRE_RETO = { penales: 'los penales', libre: 'los tiros libres', triples: 'los triples' };
  const resultadoDe = (juego, fin) => !fin ? null : juego === 'penales' ? [fin.yo, fin.el] : juego === 'libre' ? [fin.goles, fin.escuadras || 0] : [fin.puntos];
  const valeReto = (juego, r) => juego === 'penales' ? (r[0] - r[1]) * 100 + r[0] : juego === 'libre' ? r[0] * 10 + (r[1] || 0) : r[0];
  const textoReto = (juego, r, corto) => juego === 'penales' ? r[0] + ' – ' + r[1] : juego === 'libre' ? r[0] + ' de 5' + (r[1] && !corto ? ' (' + r[1] + ' a la escuadra)' : '') : r[0] + (corto ? ' pts' : ' puntos');
  const apodoLimpio = (a) => String(a == null ? '' : a).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16);
  function leerReto(texto) {
    const m = /reto=(penales|libre|triples)\.([0-9a-z]{1,7})\.(\d{1,3}(?:-\d{1,3})?)(?:\.([a-z0-9_]{1,16}))?(?![a-z0-9_.-])/i.exec(String(texto || '')); if (!m) return null;
    const juego = m[1].toLowerCase(), semilla = parseInt(m[2].toLowerCase(), 36), r = m[3].split('-').map(Number), tope = TOPE_RETO[juego];
    if (!(semilla >= 0 && semilla <= 4294967295) || r.length !== tope.length || r.some((v, i) => !(v >= 0 && v <= tope[i]))) return null;
    return { juego, semilla, r, de: m[4] ? m[4].toLowerCase() : '' };
  }
  const hashReto = (juego, semilla, r, de) => '#reto=' + juego + '.' + (semilla >>> 0).toString(36) + '.' + r.join('-') + (apodoLimpio(de) ? '.' + apodoLimpio(de) : '');
  // cómo quedé contra el que me retó: 1 lo superé, 0 empate, −1 quedó arriba él
  function veredicto(juego, fin) { if (!RETO || !fin) return null; const mio = valeReto(juego, resultadoDe(juego, fin)), suyo = valeReto(juego, RETO.r); return mio > suyo ? 1 : mio === suyo ? 0 : -1; }
  const quienReta = () => (RETO && RETO.de) || 'tu amigo';
  // la marca personal de cada juego, en el teléfono
  const marcaDe = (juego) => leer('mam.marca.' + juego, null);
  function anotarMarca(juego, fin, mejor) { const vieja = marcaDe(juego); const nueva = !vieja || mejor(fin, vieja); if (nueva) guardar('mam.marca.' + juego, fin); if (nueva && vieja && O.momento) { try { O.momento('marca'); } catch (e) {} } return nueva; }

  /* ═══════════════════════════════ FÚTBOL: el estadio, el arco, las figuras ═══════════════════════════════ */
  const ARCO = { ancho: 7.32, alto: 2.44, poste: 0.06 };
  // F: { euforia (0..1, la tribuna salta), gx (el arco corrido en x: tiro libre) }
  // La tribuna de fondo es un objeto en el mundo (filas que suben detrás del arco), no una franja pintada: se ve más
  // grande cuanto más cerca, y la gente de las primeras filas tiene tamaño de persona.
  function tribuna3D(cam, t, F, zPie, haciaCamara, opc) {
    const ctx = CTX; const dirF = haciaCamara ? -1 : 1;     // las filas suben alejándose de la cámara
    const O2 = Object.assign({ FILAS: 16, SUBE: 0.75, ATRAS: 0.85, X0: -34, X1: 34, valla: '#1F2440', fila: ['#2A2E4A', '#262A44'], escalon: '#1C1F36', techo: '#4A5078' }, opc || {});
    const FILAS = O2.FILAS, SUBE = O2.SUBE, ATRAS = O2.ATRAS, X0 = O2.X0, X1 = O2.X1;
    const eu = F.euforia || 0; const paleta = O2.paleta || ['#3E4360', '#4A4E6A', '#8C8A3A', '#353A55', '#8A8C96', '#7A4A3A', '#3E4360', '#4F6494', '#3A6A52', '#2F3350', '#9A978F', '#4A3A32'];
    // el muro del frente (la valla) y el fondo oscuro de la tribuna
    { const a = cam.p(X0, 0, zPie), b = cam.p(X1, 0, zPie), c = cam.p(X1, 1.1, zPie), d = cam.p(X0, 1.1, zPie); ctx.fillStyle = O2.valla; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill(); }
    // primero todos los escalones (de adelante hacia atrás), después toda la gente (de atrás hacia adelante):
    // así nadie queda tapado por el escalón de la fila de atrás
    for (let f = 0; f < FILAS; f++) {
      const z0 = zPie + dirF * f * ATRAS, z1 = z0 + dirF * ATRAS, y0 = 1.1 + f * SUBE, y1 = y0 + SUBE;
      const a = cam.p(X0, y0, z0), b = cam.p(X1, y0, z0), c = cam.p(X1, y0, z1), d = cam.p(X0, y0, z1);
      ctx.fillStyle = O2.fila[f % 2]; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
      const e = cam.p(X1, y1, z1), g = cam.p(X0, y1, z1); ctx.fillStyle = O2.escalon; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.lineTo(g.x, g.y); ctx.closePath(); ctx.fill();
    }
    for (let f = FILAS - 1; f >= 0; f--) {
      const z0 = zPie + dirF * f * ATRAS, y0 = 1.1 + f * SUBE;
      const n = 92; const zp = z0 + dirF * ATRAS * 0.5;
      for (let i = 0; i < n; i++) { const h = hash(f * 131 + i * 7); if (h < 0.07) continue; const x = X0 + 1 + (i + 0.5) * ((X1 - X0 - 2) / n) + (hash(f * 17 + i) - 0.5) * 0.35; const salto = eu > 0 ? Math.max(0, Math.sin(t * 9 + i * 1.7 + f)) * 0.45 * eu : 0; const q = cam.p(x, y0 + 0.5 + salto, zp); if (q.x < -6 || q.x > W + 6) continue; const s = Math.max(1, 0.36 * q.k); ctx.fillStyle = paleta[Math.floor(hash(f * 53 + i * 11) * paleta.length)]; ctx.globalAlpha = 0.55 + 0.3 * hash(f * 7 + i * 13); ctx.beginPath(); ctx.roundRect(q.x - s / 2, q.y - s * 1.1, s, s * 1.7, s * 0.3); ctx.fill(); ctx.fillStyle = ['#9A6A3A', '#6D4320', '#B08A6A', '#4C3021'][(i + f) % 4]; ctx.beginPath(); ctx.arc(q.x, q.y - s * 1.3, s * 0.34, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    // las lucecitas de los teléfonos: unas pocas, que se prenden y se apagan todo el tiempo
    { ctx.fillStyle = '#FFF6CD'; for (let i = 0; i < 16; i++) { const b = Math.sin(t * (0.8 + hash(i + 400)) + i * 1.9); if (b < 0.5) continue; const f = Math.floor(hash(i + 420) * FILAS); const q = cam.p(X0 + 2 + hash(i + 440) * (X1 - X0 - 4), 1.1 + f * SUBE + 0.95, zPie + dirF * (f + 0.5) * ATRAS); if (q.x < 0 || q.x > W) continue; ctx.globalAlpha = (b - 0.5) * 1.7; ctx.beginPath(); ctx.arc(q.x, q.y, 1.5, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
    // flashes de las cámaras cuando hay gol
    if (eu > 0) { ctx.fillStyle = '#fff'; for (let i = 0; i < 12; i++) { const paso = Math.floor(t * 18); if (hash(paso * 7 + i * 13) < 0.35) { const f = Math.floor(hash(i + 900 + paso) * FILAS); const q = cam.p(X0 + hash(i + 950 + paso) * (X1 - X0), 1.1 + f * SUBE + 0.9, zPie + dirF * (f + 0.5) * ATRAS); ctx.globalAlpha = 0.9 * eu; ctx.beginPath(); ctx.arc(q.x, q.y, 2.5, 0, Math.PI * 2); ctx.fill(); } } ctx.globalAlpha = 1; }
    // el techo de la tribuna, oscuro, y el borde iluminado
    { const f = FILAS; const zt = zPie + dirF * f * ATRAS, yt = 1.1 + f * SUBE; const a = cam.p(X0, yt, zt), b = cam.p(X1, yt, zt); ctx.strokeStyle = O2.techo; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  function escenaFutbol(cam, zArco, t, F) {
    const ctx = CTX; F = F || {}; const gx = F.gx || 0;
    const hz = cam.hz;
    // cielo de noche con estrellas
    const cielo = ctx.createLinearGradient(0, 0, 0, Math.max(40, hz)); cielo.addColorStop(0, '#05081A'); cielo.addColorStop(1, '#1B2A52'); ctx.fillStyle = cielo; ctx.fillRect(0, 0, W, H);
    ctx.save(); for (let i = 0; i < 28; i++) { const sx = hash(i) * W, sy = hash(i + 50) * Math.max(10, hz - 20); ctx.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1)); ctx.fillStyle = '#fff'; ctx.fillRect(sx, sy, 1.6, 1.6); } ctx.restore();
    // las luces: halos arriba de la tribuna
    for (const lx of [W * 0.12, W * 0.5, W * 0.88]) { const g = ctx.createRadialGradient(lx, 14, 0, lx, 14, 120); g.addColorStop(0, 'rgba(255,246,205,.45)'); g.addColorStop(0.3, 'rgba(255,246,205,.1)'); g.addColorStop(1, 'rgba(255,246,205,0)'); ctx.fillStyle = g; ctx.fillRect(lx - 120, -100, 240, 240); ctx.fillStyle = '#FFF4C8'; ctx.beginPath(); ctx.roundRect(lx - 16, 6, 32, 9, 3); ctx.fill(); }
    // césped en perspectiva, con franjas, y la luz de los reflectores que lo baña cerca del arco
    const suelo0 = cam.p(0, 0, cam.z0 + cam.dir * 400).y;
    const sueloG = ctx.createLinearGradient(0, suelo0, 0, H); sueloG.addColorStop(0, '#1F6B3A'); sueloG.addColorStop(0.45, '#2E9A52'); sueloG.addColorStop(1, '#237A42'); ctx.fillStyle = sueloG; ctx.fillRect(0, suelo0, W, H - suelo0);
    ctx.fillStyle = 'rgba(255,255,255,.075)';
    for (let i = 2; i < 80; i += 4) { const z = cam.z0 + cam.dir * i, z2 = cam.z0 + cam.dir * (i + 2); const a = cam.p(-60, 0, z), b = cam.p(60, 0, z), c = cam.p(60, 0, z2), d = cam.p(-60, 0, z2); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill(); }
    // el césped no es liso: manchas más oscuras y más claras, siempre en el mismo lugar (salen de `hash`)
    ctx.save(); for (let i = 0; i < 46; i++) { const x = (hash(i * 3 + 1) - 0.5) * 70, z = cam.z0 + cam.dir * (1 + hash(i * 3 + 2) * 40); const q = cam.p(x, 0, z); if (q.y < 0 || q.y > H) continue; const rw = (2 + hash(i * 3 + 3) * 4) * q.k, rh = rw * 0.28; ctx.globalAlpha = 0.07 + 0.05 * hash(i + 77); ctx.fillStyle = hash(i + 99) < 0.5 ? '#0A3A1C' : '#8CE09A'; ctx.beginPath(); ctx.ellipse(q.x, q.y, rw, rh, 0, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
    // la tribuna de fondo, más atrás que antes: detrás del arco (vista del pateador) o detrás del pateador (vista del arquero)
    const zTrib = cam.dir > 0 ? zArco + 9.5 : -11;
    const FILAS = 13; tribuna3D(cam, t, F, zTrib, cam.dir < 0, { FILAS, X0: -40, X1: 40 });
    // la bruma: la tribuna se apaga hacia arriba y hacia el fondo; el arco queda adelante, nítido
    { const pie = cam.p(0, 1.1, zTrib).y, techo = cam.p(0, 1.1 + FILAS * 0.75, zTrib + cam.dir * FILAS * 0.85).y; velo(ctx, pie, Math.min(pie, techo) - 20, 'rgba(8,12,30,A)', 0.22, 0.62);
      // el techo de la tribuna: una visera oscura con el borde iluminado, y arriba queda el cielo
      const zt = zTrib + cam.dir * FILAS * 0.85, yt = 1.1 + FILAS * 0.75; const a = cam.p(-40, yt, zt), b = cam.p(40, yt, zt), c = cam.p(40, yt + 1.6, zt - cam.dir * 2.5), d = cam.p(-40, yt + 1.6, zt - cam.dir * 2.5);
      ctx.fillStyle = '#0B0F24'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,205,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      // las torres de luz, en el mundo: dos mástiles detrás de la tribuna con la cabeza encendida y su halo
      for (const tx of [-26, 26]) { const base = cam.p(tx, yt + 1.6, zt - cam.dir * 2.5), top = cam.p(tx, yt + 12, zt - cam.dir * 2.5); if (top.x < -40 || top.x > W + 40) continue; ctx.strokeStyle = '#1A2040'; ctx.lineWidth = Math.max(2, 0.25 * top.k); ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke(); const g = ctx.createRadialGradient(top.x, top.y, 0, top.x, top.y, 2.2 * top.k + 40); g.addColorStop(0, 'rgba(255,246,205,.5)'); g.addColorStop(0.35, 'rgba(255,246,205,.12)'); g.addColorStop(1, 'rgba(255,246,205,0)'); ctx.fillStyle = g; ctx.fillRect(top.x - 2.2 * top.k - 40, top.y - 2.2 * top.k - 40, 4.4 * top.k + 80, 4.4 * top.k + 80); ctx.fillStyle = '#FFF4C8'; ctx.beginPath(); ctx.roundRect(top.x - 0.9 * top.k, top.y - 0.35 * top.k, 1.8 * top.k, 0.7 * top.k, 0.15 * top.k); ctx.fill(); } }
    haces(ctx, cam, gx, zArco);
    // el cartel del perímetro, al pie de la tribuna: la marca propia, nada ajeno
    { const zc = zTrib - cam.dir * 0.2; for (let x = -32; x < 32; x += 8) { const a = cam.p(x, 0, zc), b = cam.p(x + 8, 0, zc), c = cam.p(x + 8, 0.9, zc), d = cam.p(x, 0.9, zc); ctx.fillStyle = '#14110F'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill(); const m = cam.p(x + 4, 0.45, zc); if (m.x > -40 && m.x < W + 40) texto(ctx, 'MANO A MANO', m.x, m.y, Math.max(3, 0.33 * m.k), 'rgba(232,115,28,.8)', 800); } }
    // los charcos de luz de los reflectores sobre el césped, y la sombra de la noche en los bordes
    { const q = cam.p(gx, 0, zArco - 4); const rad = Math.max(60, 9 * q.k); const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, rad * 2.4); g.addColorStop(0, 'rgba(255,250,210,.20)'); g.addColorStop(0.45, 'rgba(255,250,210,.08)'); g.addColorStop(1, 'rgba(255,250,210,0)'); ctx.save(); ctx.beginPath(); ctx.rect(0, suelo0, W, H - suelo0); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(0, suelo0, W, H - suelo0); ctx.restore(); }
    // el fondo del arco, en sombra: así los postes y la red se recortan contra la tribuna
    if (cam.dir > 0) { const w = ARCO.ancho * 0.95, h = ARCO.alto * 1.9; const a = cam.p(gx - w, 0, zArco + 2.5), b = cam.p(gx + w, 0, zArco + 2.5), c = cam.p(gx + w, h, zArco + 2.5), d = cam.p(gx - w, h, zArco + 2.5); const g = ctx.createRadialGradient((a.x + b.x) / 2, (a.y + c.y) / 2, 0, (a.x + b.x) / 2, (a.y + c.y) / 2, (b.x - a.x) * 0.62); g.addColorStop(0, 'rgba(5,8,22,.55)'); g.addColorStop(0.7, 'rgba(5,8,22,.35)'); g.addColorStop(1, 'rgba(5,8,22,0)'); ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a.x - 40, a.y); ctx.lineTo(b.x + 40, b.y); ctx.lineTo(c.x + 40, c.y - 10); ctx.lineTo(d.x - 40, d.y - 10); ctx.closePath(); ctx.fill(); ctx.restore(); }
    // líneas del área (corridas con el arco)
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    const linea = (pts) => { ctx.beginPath(); pts.forEach((p, i) => { const q = cam.p(p[0] + gx, 0, p[1]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.stroke(); };
    linea([[-20.16, zArco], [-20.16, zArco - 16.5], [20.16, zArco - 16.5], [20.16, zArco]]);
    linea([[-9.16, zArco], [-9.16, zArco - 5.5], [9.16, zArco - 5.5], [9.16, zArco]]);
    linea([[-40, zArco], [40, zArco]]);
    // la medialuna
    ctx.beginPath(); let primero = true; for (let a = 0; a <= Math.PI; a += 0.06) { const x = Math.cos(a) * 9.15, z = zArco - 11 - Math.sin(a) * 9.15; if (z > zArco - 16.5) continue; const q = cam.p(x + gx, 0, z); if (primero) { ctx.moveTo(q.x, q.y); primero = false; } else ctx.lineTo(q.x, q.y); } ctx.stroke();
    { const q = cam.p(gx, 0, zArco - 11); ctx.beginPath(); ctx.ellipse(q.x, q.y, Math.max(2, 0.12 * q.k), Math.max(1, 0.05 * q.k), 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill(); }
  }
  function arco(cam, zArco, red, gx) {
    const ctx = CTX; const w = ARCO.ancho / 2, h = ARCO.alto, prof = 2; gx = gx || 0; const tenue = cam.dir < 0;
    const A = cam.p(gx - w, 0, zArco), B = cam.p(gx - w, h, zArco), C = cam.p(gx + w, h, zArco), D = cam.p(gx + w, 0, zArco);
    const Bz = cam.p(gx - w, h, zArco + prof), Cz = cam.p(gx + w, h, zArco + prof), Az = cam.p(gx - w, 0, zArco + prof), Dz = cam.p(gx + w, 0, zArco + prof);
    // la sombra adentro del arco
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(Az.x, Az.y); ctx.lineTo(Dz.x, Dz.y); ctx.lineTo(D.x, D.y); ctx.closePath(); ctx.fill(); ctx.restore();
    // la red: fondo y laterales, con una ondulación desde donde pegó la pelota
    ctx.save(); ctx.strokeStyle = tenue ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.5)'; ctx.lineWidth = 1;
    const onda = red ? Math.sin(red.k * Math.PI) * 12 * (1 - red.k) : 0;
    const n = 11;
    for (let i = 0; i <= n; i++) { const k = i / n; const x0 = lerp(Az.x, Dz.x, k), y0 = lerp(Az.y, Dz.y, k), x1 = lerp(Bz.x, Cz.x, k), y1 = lerp(Bz.y, Cz.y, k); const cerca = red ? Math.max(0, 1 - Math.abs(k - red.x) * 2.5) : 0; const ox = onda * cerca * (k > (red ? red.x : 0.5) ? 1 : -1); ctx.beginPath(); ctx.moveTo(x0 + ox * 0.4, y0); ctx.quadraticCurveTo(lerp(x0, x1, 0.5) + ox * 1.6, lerp(y0, y1, 0.5) + onda * 0.4 * cerca, x1 + ox * 0.4, y1); ctx.stroke(); }
    for (let i = 0; i <= 6; i++) { const k = i / 6; const cerca = red ? Math.max(0, 1 - Math.abs(k - (red.y || 0.3)) * 2) : 0; ctx.beginPath(); ctx.moveTo(lerp(Az.x, Bz.x, k), lerp(Az.y, Bz.y, k) + onda * k * 0.5); ctx.quadraticCurveTo(lerp(Az.x, Dz.x, 0.5), lerp(lerp(Az.y, Bz.y, k), lerp(Dz.y, Cz.y, k), 0.5) + onda * cerca, lerp(Dz.x, Cz.x, k), lerp(Dz.y, Cz.y, k) + onda * k * 0.5); ctx.stroke(); }
    for (let i = 0; i <= 5; i++) { const k = i / 5; ctx.beginPath(); ctx.moveTo(lerp(A.x, Az.x, k), lerp(A.y, Az.y, k)); ctx.lineTo(lerp(B.x, Bz.x, k), lerp(B.y, Bz.y, k)); ctx.moveTo(lerp(D.x, Dz.x, k), lerp(D.y, Dz.y, k)); ctx.lineTo(lerp(C.x, Cz.x, k), lerp(C.y, Cz.y, k)); ctx.stroke(); }
    ctx.restore();
    // los postes y el travesaño, con volumen
    ctx.save(); ctx.lineCap = 'round'; const gr = Math.max(2.5, Math.min(7, 0.12 * B.k));
    ctx.strokeStyle = '#c9ccd3'; ctx.lineWidth = gr; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = gr * 0.55; ctx.beginPath(); ctx.moveTo(A.x - gr * 0.2, A.y); ctx.lineTo(B.x - gr * 0.2, B.y - gr * 0.2); ctx.lineTo(C.x + gr * 0.2, C.y - gr * 0.2); ctx.lineTo(D.x + gr * 0.2, D.y); ctx.stroke();
    ctx.strokeStyle = '#d8dbe0'; ctx.lineWidth = Math.max(1.5, Math.min(4, 0.06 * B.k)); ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(Bz.x, Bz.y); ctx.moveTo(C.x, C.y); ctx.lineTo(Cz.x, Cz.y); ctx.stroke();
    ctx.restore();
  }
  // la figura: un jugador con cuerpo de jugador. Hombros anchos y cintura fina, camiseta con mangas y número, short,
  // muslos y gemelos de piel, medias y botines; brazos y piernas de dos tramos (codos y rodillas).
  // `pose`: {x, y (altura de la cadera), z, inclinacion, brazos: [angIzq, angDer], codos: [flex, flex],
  //          piernas: [angIzq, angDer] (o un número: apertura), rodillas: [flex, flex]}
  // Ángulos en el plano de la figura, 0 = hacia la derecha de la pantalla, π/2 = hacia abajo.
  // inclinacion > 0 = la cabeza se va hacia la derecha (x+). Un arquero que vuela a x+ se inclina positivo: cabeza adelante, pies atrás.
  function figura(cam, pose, colores, escala) {
    const ctx = CTX; const p = cam.p(pose.x, pose.y, pose.z); const k = p.k * (escala || 1);
    const A = 1.8 * k;                                                  // la altura del jugador en pantalla
    { const ps = cam.p(pose.x, 0, pose.z); sombra(ctx, ps, 0.22 * A * (1 + 1.2 * Math.abs(pose.inclinacion || 0)), 0.25); }
    // Las poses están escritas mirando desde el pateador (x+ a la derecha). Con la cámara detrás del arco la pantalla
    // queda espejada: la figura entera se da vuelta, así la cabeza y las manos siguen yendo hacia donde vuela el cuerpo.
    const esp = cam.dir < 0 ? -1 : 1;
    ctx.save(); ctx.translate(p.x, p.y); if (esp < 0) ctx.scale(-1, 1); ctx.rotate(pose.inclinacion || 0);
    const seg = (x0, y0, a, l) => ({ x: x0 + Math.cos(a) * l, y: y0 + Math.sin(a) * l });
    const trazo = (x0, y0, x1, y1, grosor, color) => { ctx.strokeStyle = color; ctx.lineWidth = grosor; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    const hombroY = -0.27 * A, hx = 0.13 * A, cx = 0.075 * A, cabezaR = 0.065 * A;
    const brazos = pose.brazos || [Math.PI * 0.78, Math.PI * 0.22];
    const codos = pose.codos || [0.3, -0.3];
    const piernas = Array.isArray(pose.piernas) ? pose.piernas : [Math.PI / 2 + 0.14 + (pose.piernas || 0) * 0.5, Math.PI / 2 - 0.14 - (pose.piernas || 0) * 0.5];
    const rodillas = pose.rodillas || [-0.12, 0.12];
    const lB = 0.17 * A, lA = 0.16 * A, lM = 0.25 * A, lP = 0.24 * A;
    const piel = colores.piel, medias = colores.medias || colores.pantalon, borde = 'rgba(0,0,0,.28)';
    // piernas: muslo de piel, gemelo con media, botín; detrás del cuerpo
    for (const [s, ang, rod] of [[-1, piernas[0], rodillas[0]], [1, piernas[1], rodillas[1]]]) {
      const h = { x: s * cx * 0.8, y: 0 }; const r = seg(h.x, h.y, ang, lM); const f = seg(r.x, r.y, ang + rod, lP);
      trazo(h.x, h.y, r.x, r.y, 0.085 * A + 1, borde); trazo(h.x, h.y, r.x, r.y, 0.085 * A, piel);
      trazo(r.x, r.y, f.x, f.y, 0.07 * A + 1, borde); trazo(r.x, r.y, f.x, f.y, 0.07 * A, piel);
      const m = seg(r.x, r.y, ang + rod, lP * 0.42); trazo(m.x, m.y, f.x, f.y, 0.072 * A, medias);
      ctx.fillStyle = colores.botin || '#15151a'; ctx.beginPath(); ctx.ellipse(f.x + Math.cos(ang + rod) * 0.02 * A, f.y + 0.02 * A, 0.055 * A, 0.032 * A, (ang + rod) - Math.PI / 2, 0, Math.PI * 2); ctx.fill();
    }
    // el short: dos perneras rectas hasta medio muslo, con la cintura marcada (no un triángulo)
    ctx.fillStyle = colores.pantalon; ctx.beginPath(); ctx.moveTo(-cx * 1.2, -0.04 * A); ctx.lineTo(cx * 1.2, -0.04 * A); ctx.lineTo(cx * 1.5, 0.2 * A); ctx.lineTo(cx * 0.12, 0.21 * A); ctx.lineTo(0, 0.17 * A); ctx.lineTo(-cx * 0.12, 0.21 * A); ctx.lineTo(-cx * 1.5, 0.2 * A); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = borde; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-cx * 1.2, -0.04 * A, cx * 2.4, 0.03 * A);
    // el torso: hombros anchos, cintura fina, con un poco de luz de arriba
    const g = ctx.createLinearGradient(0, hombroY, 0, 0); g.addColorStop(0, colores.camisetaLuz || colores.camiseta); g.addColorStop(1, colores.camiseta);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-hx, hombroY); ctx.quadraticCurveTo(0, hombroY - 0.03 * A, hx, hombroY); ctx.quadraticCurveTo(hx * 1.05, hombroY * 0.4, cx * 1.15, 0); ctx.lineTo(-cx * 1.15, 0); ctx.quadraticCurveTo(-hx * 1.05, hombroY * 0.4, -hx, hombroY); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = borde; ctx.lineWidth = 1; ctx.stroke();
    if (colores.franja) { ctx.fillStyle = colores.franja; ctx.fillRect(-0.03 * A, hombroY, 0.06 * A, -hombroY); }
    if (colores.numero && A > 26) { ctx.save(); if (esp < 0) ctx.scale(-1, 1); texto(ctx, colores.numero, 0, hombroY * 0.5, Math.max(6, 0.14 * A), colores.numeroColor || 'rgba(0,0,0,.5)', 800); ctx.restore(); }
    // brazos: manga corta (camiseta) y antebrazo de piel; manos o guantes
    for (const [s, ang, codo] of [[-1, brazos[0], codos[0]], [1, brazos[1], codos[1]]]) {
      const h = { x: s * hx * 0.92, y: hombroY + 0.02 * A }; const c = seg(h.x, h.y, ang, lB); const m = seg(c.x, c.y, ang + codo, lA);
      trazo(h.x, h.y, c.x, c.y, 0.075 * A + 1, borde); trazo(h.x, h.y, c.x, c.y, 0.075 * A, colores.camiseta);
      trazo(c.x, c.y, m.x, m.y, 0.06 * A + 1, borde); trazo(c.x, c.y, m.x, m.y, 0.06 * A, piel);
      ctx.fillStyle = colores.guantes || piel; ctx.beginPath(); ctx.arc(m.x, m.y, colores.guantes ? 0.05 * A : 0.034 * A, 0, Math.PI * 2); ctx.fill();
      if (colores.guantes) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(m.x - 0.012 * A, m.y - 0.012 * A, 0.02 * A, 0, Math.PI * 2); ctx.fill(); }
    }
    // cuello y cabeza, con pelo
    const cabY = hombroY - 0.035 * A - cabezaR;
    trazo(0, hombroY, 0, cabY + cabezaR * 0.6, 0.05 * A, piel);
    ctx.fillStyle = piel; ctx.beginPath(); ctx.arc(0, cabY, cabezaR, 0, Math.PI * 2); ctx.fill();
    // el pelo: un casquete arriba, con el flequillo de un lado; la cara queda a la vista
    ctx.fillStyle = colores.pelo || '#2b1d12'; ctx.beginPath(); ctx.arc(0, cabY, cabezaR * 1.02, Math.PI * 1.0, Math.PI * 2.0); ctx.quadraticCurveTo(cabezaR * 0.55, cabY - cabezaR * 0.45, cabezaR * 0.1, cabY - cabezaR * 0.3); ctx.quadraticCurveTo(-cabezaR * 0.6, cabY - cabezaR * 0.2, -cabezaR * 1.02, cabY); ctx.closePath(); ctx.fill();
    if (colores.deEspaldas) { ctx.beginPath(); ctx.arc(0, cabY, cabezaR * 1.02, 0, Math.PI * 2); ctx.fill(); }
    // la cara, de frente: ojos, cejas y boca (cuando la figura es grande como para verlos)
    if (A > 40 && !colores.deEspaldas) {
      const ojo = cabezaR * 0.13, oy = cabY + cabezaR * 0.12;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-cabezaR * 0.36, oy, ojo * 1.35, ojo, 0, 0, Math.PI * 2); ctx.ellipse(cabezaR * 0.36, oy, ojo * 1.35, ojo, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1b1b1f'; ctx.beginPath(); ctx.arc(-cabezaR * 0.33, oy, ojo * 0.75, 0, Math.PI * 2); ctx.arc(cabezaR * 0.39, oy, ojo * 0.75, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = colores.pelo || '#2b1d12'; ctx.lineWidth = Math.max(1, cabezaR * 0.1); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-cabezaR * 0.55, oy - cabezaR * 0.3); ctx.lineTo(-cabezaR * 0.18, oy - cabezaR * 0.34); ctx.moveTo(cabezaR * 0.18, oy - cabezaR * 0.34); ctx.lineTo(cabezaR * 0.55, oy - cabezaR * 0.3); ctx.stroke();
      ctx.strokeStyle = 'rgba(60,30,20,.7)'; ctx.lineWidth = Math.max(1, cabezaR * 0.08); ctx.beginPath(); ctx.arc(0, cabY + cabezaR * 0.35, cabezaR * 0.28, 0.25, Math.PI - 0.25); ctx.stroke();
    }
    ctx.restore();
  }
  // las poses del arquero: quieto (se mece en puntas de pie) y en vuelo (los brazos adelante, las piernas atrás)
  function poseArqueroQuieto(t, amago) {
    const mece = Math.sin(t * 6.5); const lado = amago ? amago.dir * amago.k : 0;
    return { y: 0.86 + 0.03 * mece, brazos: [Math.PI * 0.92 + lado * 0.2, Math.PI * 0.08 + lado * 0.2], codos: [0.95, -0.95], piernas: [Math.PI / 2 + 0.3, Math.PI / 2 - 0.3], rodillas: [-0.4 - 0.1 * mece, 0.4 + 0.1 * mece], inclinacion: lado * 0.22 };
  }
  function poseArqueroVuelo(dir, k, alto) {
    const q = poseArqueroQuieto(0, null); const ext = easeOut(k * 1.4);
    const arriba = -Math.PI / 2; const d = dir || 1;
    return {
      brazos: [lerp(q.brazos[0], arriba - 0.35 * d, ext), lerp(q.brazos[1], arriba + 0.35 * d, ext)], codos: [lerp(0.95, 0.1, ext), lerp(-0.95, -0.1, ext)],
      piernas: [lerp(Math.PI / 2 + 0.3, Math.PI / 2 + 0.55 * d, ext), lerp(Math.PI / 2 - 0.3, Math.PI / 2 + 0.15 * d, ext)], rodillas: [lerp(-0.4, -0.5 * d, ext), lerp(0.4, -1.0 * d, ext)],
      inclinacion: d * k * (dir === 0 ? 0 : 1.15) * (alto ? 0.95 : 1.05),
    };
  }
  // Después de la volada el arquero cae: baja al pasto y queda tendido hacia donde iba, las manos adelante. `c` va de
  // 0 a 1 y solo corre con el tiro ya resuelto: no cambia dónde estaban las manos cuando llegó la pelota.
  function caerArquero(P, dir, c) {
    if (!(c > 0)) return P; const e = c * c;
    if (!dir) { P.y = lerp(P.y, 0.86, e); return P; }
    P.y = lerp(P.y, 0.3, e); P.x += dir * 0.3 * e; P.inclinacion = lerp(P.inclinacion, dir * 1.5, e);
    P.rodillas = [lerp(P.rodillas[0], -0.25 * dir, e), lerp(P.rodillas[1], -0.7 * dir, e)];
    return P;
  }

  // Mi pateador (11/11), visto de espaldas: entra en la carrera, le pega, y festeja o se agarra la cabeza. Durante la
  // puntería no está (taparía la mira): aparece cuando soltás. `fase`: 'carrera' | 'vuelo' | 'fin'.
  const CARRERA = 0.12;                                                 // segundos entre soltar el dedo y el golpe
  const COL_MIO = { camiseta: '#E8E337', camisetaLuz: '#F4F07A', pantalon: '#1b1b1f', medias: '#E8E337', piel: '#C68642', numero: '10', numeroColor: 'rgba(0,0,0,.55)', deEspaldas: true };
  const COL_MIO_FRENTE = Object.assign({}, COL_MIO, { deEspaldas: false });
  function miPateador(cam, zP, fase, t, gol, col, escala) {
    const e = fase === 'carrera' ? clamp(t / CARRERA, 0, 1) : 1; const sigue = fase === 'carrera' ? 0 : fase === 'vuelo' ? easeOut(t / 0.5) : 1;
    const golpe = fase === 'carrera' ? -0.75 * e : fase === 'vuelo' ? lerp(-0.75, 1, easeOut(t / 0.1)) * (1 - 0.8 * clamp((t - 0.16) / 0.4, 0, 1)) : 0.12;
    const f = fase === 'fin' ? easeOut(t / 0.35) : 0, arriba = gol ? f : 0, pena = gol ? 0 : f;
    const salto = arriba * Math.abs(Math.sin(t * 7.5)) * 0.2;
    figura(cam, { x: lerp(-1.4, -0.8, easeOut(e)) + 0.1 * sigue, y: 0.9 + salto - 0.06 * (1 - e), z: zP - lerp(1.5, 0.32, e) + 0.6 * sigue,
      brazos: [lerp(lerp(Math.PI * 0.95 - 0.35 * golpe, Math.PI * 1.36, arriba), Math.PI * 1.3, pena), lerp(lerp(Math.PI * 0.16 + 0.3 * golpe, -Math.PI * 0.36, arriba), -Math.PI * 0.3, pena)],
      codos: [lerp(0.5 * (1 - arriba * 0.8), 2.1, pena), lerp(-0.5 * (1 - arriba * 0.8), -2.1, pena)],
      piernas: [Math.PI / 2 + 0.22, Math.PI / 2 - 0.14 - 0.8 * Math.max(0, golpe) + 0.45 * Math.max(0, -golpe)],
      rodillas: [-0.1, golpe < 0 ? -1.15 * golpe : -0.3 * golpe],
      inclinacion: -0.15 * Math.max(0, golpe) + 0.1 * Math.max(0, -golpe) }, col, escala || 0.92);
  }
  // La repetición: mientras la pelota vuela se guarda dónde está cada cosa; después del gol se vuelve a pasar el final,
  // lento, desde atrás del arco. No toca la suerte ni el resultado: es solo dibujo (y un poco más de espera).
  const REP = 1.9, REP_T0 = 1.0;
  function grabarRep(S, p, A) { if (S.rep && S.rep.length < 900) S.rep.push({ x: p.x, y: p.y, z: p.z, rot: p.rot, r: p.r, A }); }
  function cerrarRep(S, zArco) { const L = S.rep || []; S.repCruce = L.length; let i = 0; while (i < L.length && L[i].z < zArco - 6.5) i++; S.repDesde = i; }
  function cuadroRep(S) {
    if (!(S.fase === 'fin-tiro' && S.repetir && S.t > REP_T0 && S.rep && S.rep.length > 12)) return null;
    const k = clamp((S.t - REP_T0) / REP, 0, 1), n = S.rep.length - 1, i0 = Math.min(S.repDesde || 0, n), i = Math.min(n, i0 + Math.floor(k * (n - i0)));
    const est = []; for (let j = Math.max(i0, i - 30); j <= i; j += 3) est.push(S.rep[j]);
    return { k, c: S.rep[i], estela: est, red: i >= S.repCruce && S.red ? { k: clamp((i - S.repCruce) / 45, 0, 1), x: S.red.x, y: S.red.y } : null };
  }
  // la cinta de la repetición: las dos franjas de cine, el rótulo y el fundido de entrada y de salida
  function cintaRep(ctx, k) {
    ctx.save(); const e = easeOut(clamp(k / 0.12, 0, 1)) * clamp((1 - k) / 0.08, 0, 1);
    ctx.fillStyle = '#05060C'; ctx.fillRect(0, 0, W, 34 * e); ctx.fillRect(0, H - 34 * e, W, 34 * e);
    ctx.globalAlpha = e; placa(ctx, 14, 46, 122, 26, 6, 0.86);
    ctx.fillStyle = '#FF5A4A'; ctx.globalAlpha = e * (0.55 + 0.45 * Math.sin(k * 40)); ctx.beginPath(); ctx.arc(29, 59, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = e; texto(ctx, 'REPETICIÓN', 40, 59.5, 11.5, '#fff', 800, 'left');
    if (k < 0.1) { ctx.globalAlpha = 1 - k / 0.1; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    if (k > 0.92) { ctx.globalAlpha = (k - 0.92) / 0.08; ctx.fillStyle = '#05081A'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  /* ─── la pelota en vuelo (3D): posición, velocidad, gravedad, comba (Magnus) ─── */
  function volar(b, dt) {
    const g = 9.81;
    b.vy -= g * dt;
    const freno = 1 - (b.freno || 0) * dt;          // el aire: el tiro pierde velocidad y cae más al final (el tiro libre "pica")
    b.vz *= freno; b.vy *= freno;
    b.vx += (b.comba || 0) * dt;                    // la comba: fuerza lateral constante mientras vuela
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    b.rot += (Math.hypot(b.vx, b.vz) * dt) / 0.11;
    if (b.y < b.r) { b.y = b.r; b.vy = -b.vy * 0.45; b.vx *= 0.8; b.vz *= 0.8; b.piques = (b.piques || 0) + 1; b.pico = true; }
  }
  function anotarEstela(S, p) { S.paso = (S.paso || 0) + 1; if (S.paso % 3) return; S.estela = S.estela || []; S.estela.push({ x: p.x, y: p.y, z: p.z }); if (S.estela.length > 12) S.estela.shift(); }

  // dónde cruza la pelota el plano z = zFin, con el freno y la comba incluidos: se integra igual que en `volar`
  function destinoReal(p, zFin) {
    const b = { x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, r: p.r, rot: 0, freno: p.freno, comba: p.comba }; let k = 0, tt = 0;
    while (b.z < zFin && k++ < 600) { volar(b, 1 / 120); tt += 1 / 120; }
    return { x: b.x, y: b.y, t: tt };
  }
  // qué velocidad vertical hace falta para que la pelota llegue a `altura` en z = zFin (con el freno del aire): se prueba
  function vyPara(p, altura, zFin) {
    const prueba = (vy) => { const b = { x: 0, y: p.y, z: p.z, vx: 0, vy, vz: p.vz, r: p.r, rot: 0, freno: p.freno, comba: 0 }; let k = 0; while (b.z < zFin && k++ < 400) { const g = 9.81, dt = 1 / 120; b.vy -= g * dt; const f = 1 - (b.freno || 0) * dt; b.vz *= f; b.vy *= f; b.y += b.vy * dt; b.z += b.vz * dt; } return b.y; };
    let lo = -5, hi = 30; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (prueba(m) < altura) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  // la trayectoria prevista: los puntos por los que va a pasar la pelota hasta el plano zFin (o hasta que pique)
  function trayectoria(p, zFin) {
    const b = { x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, r: p.r, rot: 0, freno: p.freno, comba: p.comba }; const pts = []; let k = 0;
    while (b.z < zFin && k++ < 600) { volar(b, 1 / 120); if (b.piques) break; if (k % 5 === 0) pts.push({ x: b.x, y: b.y, z: b.z }); }
    return { pts, fin: { x: b.x, y: b.y, z: b.z } };
  }
  // la mira: dónde va a entrar la pelota, con la potencia como anillo; roja si queda afuera
  function mira(ctx, cam, ap, zPlano, adentro) {
    const q = cam.p(ap.x, Math.max(0.1, ap.y), zPlano); const r = Math.max(7, 0.42 * q.k); const col = adentro ? '#E8E337' : '#FF6B5B';
    ctx.save();
    if (ap.pts) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ap.pts.forEach((w, i) => { const v = cam.p(w.x, w.y, w.z); if (i) ctx.lineTo(v.x, v.y); else ctx.moveTo(v.x, v.y); }); ctx.stroke(); ctx.setLineDash([]); }
    ctx.globalAlpha = 0.95; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(ap.pot || 0, 0, 1)); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(q.x - r * 0.5, q.y); ctx.lineTo(q.x + r * 0.5, q.y); ctx.moveTo(q.x, q.y - r * 0.5); ctx.lineTo(q.x, q.y + r * 0.5); ctx.stroke();
    if (ap.rotulo) texto(ctx, ap.rotulo, q.x, q.y - r - 12, 11, col, 800);
    ctx.restore();
  }
  // la cámara lenta: el juego avanza con los mismos pasos de física, pero menos seguido (`factor` 0.4 = al 40 %).
  // Así el simulador sin pantalla juega exactamente lo mismo: solo cambia cuántas veces se llama a avanzar.
  function conLenta(S, factor, paso) { S.lentaAcum = (S.lentaAcum || 0) + factor; const n = Math.floor(S.lentaAcum); S.lentaAcum -= n; for (let i = 0; i < n; i++) paso(); }
  // la pantalla final compartida: fondo, título, número grande, detalle, la marca personal y la invitación
  const BOT_OTRA = { x: 20, y: H * 0.66, w: 132, h: 46 }, BOT_RETAR = { x: 160, y: H * 0.66, w: 180, h: 46 };
  const enBoton = (g, b) => g.x >= b.x - 6 && g.x <= b.x + b.w + 6 && g.y >= b.y - 8 && g.y <= b.y + b.h + 8;
  // el toque en la pantalla final: un botón o el otro (tocar afuera no hace nada: no se pierde la tanda sin querer)
  function toqueFinal(g, reiniciar) { if (!g.toque) return; if (enBoton(g, BOT_RETAR) && SEM != null) { if (G && G.retar) G.retar(); } else if (enBoton(g, BOT_OTRA)) reiniciar(); }
  function retoFinal(juego, fin) { const v = veredicto(juego, fin); if (v == null) return null; const q = quienReta(); return { v, titulo: v > 0 ? '¡Superaste a ' + q + '!' : v === 0 ? 'Empate con ' + q : 'Quedó arriba ' + q, detalle: 'tú ' + textoReto(juego, resultadoDe(juego, fin), true) + ' · ' + q + ' ' + textoReto(juego, RETO.r, true) }; }
  function pantallaFinal(ctx, F) {
    ctx.save(); ctx.fillStyle = 'rgba(20,17,15,.9)'; ctx.fillRect(0, 0, W, H);
    const k = clamp(F.k == null ? 1 : F.k, 0, 1); const s = 1 + 0.25 * (1 - easeOut(k * 2));
    ctx.save(); ctx.translate(W / 2, H * 0.2); ctx.scale(s, s); texto(ctx, F.titulo, 0, 0, 30, F.color, 800); ctx.restore(); ctx.fillStyle = F.color; ctx.fillRect(W / 2 - 18, H * 0.2 + 26, 36, 3);
    texto(ctx, F.grande, W / 2, H * 0.335, 62, '#fff', 800);
    texto(ctx, F.detalle, W / 2, H * 0.415, 14, 'rgba(255,255,255,.8)', 600);
    if (F.marca) { ctx.fillStyle = F.nueva ? 'rgba(232,115,28,.25)' : 'rgba(255,255,255,.1)'; ctx.beginPath(); ctx.roundRect(W / 2 - 120, H * 0.46, 240, 30, 7); ctx.fill(); texto(ctx, F.nueva ? '¡NUEVA MARCA PERSONAL!' : 'Tu mejor: ' + F.marca, W / 2, H * 0.46 + 15, 13, F.nueva ? '#FFB36B' : 'rgba(255,255,255,.85)', 800); }
    if (F.reto) { const c = F.reto.v > 0 ? '#3ED17A' : F.reto.v === 0 ? '#E8E337' : '#FF8A7A'; ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.beginPath(); ctx.roundRect(W / 2 - 150, H * 0.535, 300, 46, 9); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.stroke(); texto(ctx, F.reto.titulo, W / 2, H * 0.535 + 15, 14, c, 800); texto(ctx, F.reto.detalle, W / 2, H * 0.535 + 33, 11.5, 'rgba(255,255,255,.8)', 600); }
    // los dos botones: jugar otra, o retar (la misma tanda para el amigo). Se tocan adentro de la cancha.
    const al = clamp((k - 0.25) * 3, 0, 1); ctx.globalAlpha = al;
    { const b = BOT_OTRA; ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1; ctx.stroke(); texto(ctx, 'Jugar otra', b.x + b.w / 2, b.y + b.h / 2 + 0.5, 14, '#fff', 600); }
    if (SEM != null) { const b = BOT_RETAR; ctx.fillStyle = '#DFF140'; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10); ctx.fill(); texto(ctx, F.reto ? 'Mandar mi resultado' : 'Retar a un amigo', b.x + b.w / 2, b.y + b.h / 2 + 0.5, F.reto ? 13 : 14, '#14110F', 700); }
    if (SEM != null && !F.reto) texto(ctx, 'tu amigo juega exactamente esta misma tanda', W / 2, BOT_OTRA.y + BOT_OTRA.h + 16, 11, 'rgba(255,255,255,.6)', 600);
    ctx.restore();
  }

  /* ═══════════════════════════════ PENALES ═══════════════════════════════ */
  function Penales() {
    const Z_ARCO = 14, Z_PELOTA = 3, DIST = Z_ARCO - Z_PELOTA;
    const camPateo = camara({ alt: 2.6, z0: -0.4, pitch: 0.235, foco: 480, cy: 255 });                         // detrás y por encima de la pelota, mirando al arco
    const camArco = camara({ alt: 3.4, z0: Z_ARCO + 5.5, dir: -1, pitch: 0.3, foco: 238, cy: 204 });           // detrás y por encima del arco, mirando al pateador: cuando el arquero soy yo
    const vistaArco = () => S.tanda === 'el' && S.fase !== 'final';
    const S = { fase: 'guia', t: 0, serie: [], serieRival: [], turno: 0, tanda: 'yo', pelota: null, arquero: null, mensaje: null, red: null, sacudida: 0, fin: null, racha: 0, amago: null, estela: [], euforia: 0, confeti: null, lectura: null, muerteSubita: false, apunte: null, lenta: 1 };
    const COL_YO = { camiseta: '#E8E337', camisetaLuz: '#F4F07A', pantalon: '#1b1b1f', medias: '#E8E337', piel: '#C68642', guantes: '#E8731C', numero: '1' };
    const COL_RIVAL = { camiseta: '#C2542E', camisetaLuz: '#DD7A5A', pantalon: '#1b1b1f', medias: '#C2542E', piel: '#8D5524', numero: '1', numeroColor: 'rgba(255,255,255,.6)' };
    const COL_YO_ESPALDAS = Object.assign({}, COL_YO, { deEspaldas: true });   // cuando atajo yo, me veo de atrás
    const COL_PATEADOR = { camiseta: '#F3EEE6', camisetaLuz: '#FFFFFF', pantalon: '#14110F', medias: '#F3EEE6', piel: '#8D5524', numero: '9', numeroColor: 'rgba(0,0,0,.45)' };
    const nombreRival = (O.rival && O.rival.nombre) || 'el modelo';
    function reiniciarPelota() { S.pelota = { x: 0, y: 0.11, z: Z_PELOTA, vx: 0, vy: 0, vz: 0, r: 0.11, rot: 0, comba: 0, quieta: true }; S.estela = []; }
    function reiniciarArquero() { S.arquero = { x: 0, y: 0.9, z: Z_ARCO - 0.3, vuelo: null }; }
    // el amago: antes de mi penal, el arquero se mece hacia un lado. La mayoría de las veces es engaño.
    function amagar() { sembrar(1, S.serie.length); S.amago = { dir: azar() < 0.5 ? -1 : 1, engano: azar() < 0.65, k: 0 }; }
    reiniciarPelota(); reiniciarArquero(); amagar();

    // ── mi patada: arrastrás la pelota hasta el punto del arco donde querés que entre y soltás. El dedo rápido es
    //    potencia (llega antes, el arquero la lee menos); el dedo lento es puntería. La curva del gesto le da comba. ──
    function objetivo(g) {
      const p = S.pelota; const pot = clamp(g.vel / 2.2, 0.35, 1);
      const o = camPateo.inv(clamp(g.x + g.dx, -60, W + 60), g.y + g.dy, Z_ARCO);     // el punto del plano del arco bajo el dedo
      const tx = clamp(o.x, -7, 7), ty = clamp(o.y, 0.1, 4.2);
      const tVuelo = lerp(0.95, 0.45, pot);
      const v = { x: p.x, y: p.y, z: p.z, r: p.r, vz: DIST / tVuelo, vx: (tx - p.x) / tVuelo, vy: (ty - p.y + 0.5 * 9.81 * tVuelo * tVuelo) / tVuelo, comba: g.comba * 5, freno: 0 };
      const tr = trayectoria(v, Z_ARCO);
      return { v, pot, tVuelo, tx, ty, pts: tr.pts, x: tr.fin.x, y: tr.fin.y, adentro: Math.abs(tr.fin.x) < ARCO.ancho / 2 && tr.fin.y < ARCO.alto && tr.fin.y > 0 };
    }
    const gestoValido = (g) => !g.toque && g.largo >= 25 && g.dy < -10;
    function mover(g) {
      if (!(S.fase === 'listo' && S.tanda === 'yo')) { S.apunte = null; return; }
      if (!gestoValido(g)) { S.apunte = null; return; }
      const o = objetivo(g); S.apunte = { x: o.x, y: o.y, pot: o.pot, pts: o.pts, adentro: o.adentro, rotulo: o.adentro ? '' : 'afuera' };
    }
    // para el simulador y las pruebas: el gesto que apunta a (tx, ty) del arco con esa velocidad de dedo y esa comba
    function gestoHacia(tx, ty, vel, comba) {
      const p = S.pelota; const a = camPateo.p(p.x, p.y, p.z), b = camPateo.p(tx, ty, Z_ARCO);
      const dx = b.x - a.x, dy = b.y - a.y; return { toque: false, x: a.x, y: a.y, dx, dy, largo: Math.hypot(dx, dy), vel: vel == null ? 1.6 : vel, comba: comba || 0, angulo: Math.atan2(dx, -dy) };
    }
    // soltar el dedo larga la carrera; el golpe (y todo lo que decide el tiro) llega CARRERA segundos después
    function patear(g) { if (!gestoValido(g)) return; S.apunte = null; S.carrera = g; S.fase = 'carrera'; S.t = 0; vibrar('toque'); }
    function pegarle(g) {
      S.rep = []; S.repetir = false; S.golpe = { e: 0 };
      const p = S.pelota; const o = objetivo(g); const pot = o.pot, tVuelo = o.tVuelo;
      const ang = clamp(Math.atan2(o.tx - p.x, DIST) * 1.8, -0.8, 0.8);     // lo que antes era el ángulo del gesto: centro vs. palo, para el arquero
      const alturaDeseada = o.ty;
      Object.assign(p, { vx: o.v.vx, vy: o.v.vy, vz: o.v.vz, comba: o.v.comba });
      p.quieta = false; S.fase = 'vuelo-mio'; S.t = 0; S.estela = []; S.lectura = null;
      vibrar('toque'); son('patada');
      // el arquero del modelo: lee la patada con una probabilidad que baja con la potencia y sube con lo central.
      // Cuando no la lee, va a donde dijo el amago (o al revés, si el amago era engaño).
      const dirReal = Math.sign(p.vx + p.comba * tVuelo * 0.5) || 0;
      const centro = Math.abs(ang) < 0.18;
      const pLee = clamp(0.62 - pot * 0.3 + (centro ? 0.15 : 0) - S.racha * 0.03, 0.2, 0.8);
      const a = S.amago || { dir: 1, engano: true };
      const lee = azar() < pLee;
      let dir = lee ? dirReal : (a.engano ? -a.dir : a.dir);
      if (dir === 0 && !centro && azar() < 0.5) dir = azar() < 0.5 ? 1 : -1;
      const alto = alturaDeseada > ARCO.alto * 0.55 ? 1 : 0;
      // hasta dónde vuela: si la leyó, hasta donde va la pelota (con un poco de error); si adivina, a cualquier parte de ese lado.
      // Así el ángulo vale: al palo se le gana al arquero que se quedó a mitad de camino, y al medio se le gana al que voló al palo.
      const dist = lee ? clamp(Math.abs(o.x) - 0.5 + (azar() - 0.5) * 0.7, 0.5, 3.0) : 0.9 + azar() * 2.1;
      S.arquero.vuelo = { dir, alto: azar() < 0.65 ? alto : 1 - alto, dist, t0: S.t + lerp(0.25, 0.08, pot), dur: 0.55 };
    }
    // ── su patada: el rival patea y yo me tiro con el gesto (o un toque a un lado) ──
    function rivalPatea() {
      sembrar(2, S.serieRival.length);
      const p = S.pelota; const dir = [-0.9, -0.5, 0.15, 0.5, 0.9][Math.floor(azar() * 5)]; const alto = azar() < 0.5 ? 0.3 : 0.75;
      const tVuelo = lerp(0.8, 0.5, azar()); p.vz = DIST / tVuelo; p.vx = (dir * ARCO.ancho * 0.44) / tVuelo; p.comba = 0;
      p.vy = (alto * ARCO.alto - p.y + 0.5 * 9.81 * tVuelo * tVuelo) / tVuelo; p.quieta = false;
      S.fase = 'vuelo-rival'; S.t = 0; S.estela = []; S.pista = { dir: azar() < 0.75 ? Math.sign(dir) : -Math.sign(dir), hasta: 0.3 }; son('patada');
    }
    function atajar(g) {
      if (S.arquero.vuelo) return;
      // a dónde me tiro: tocá cerca del palo para volar hasta el palo, cerca del medio para quedarte; arriba o abajo
      // desde atrás del arco la pantalla está espejada: tocar a la derecha es volar hacia −x
      const dir = -(g.toque ? Math.sign(g.x - W / 2) : Math.sign(g.dx || (g.x - W / 2)));
      const alto = g.toque ? (g.y < H * 0.5 ? 1 : 0) : (g.dy < -40 ? 1 : 0);
      const lejos = g.toque ? clamp(Math.abs(g.x - W / 2) / 130, 0, 1) : clamp(g.largo / 130, 0, 1);
      S.arquero.vuelo = { dir: lejos < 0.15 ? 0 : (dir || 0), alto, dist: 0.5 + lejos * 2.4, t0: S.t, dur: 0.5 }; vibrar('toque');
    }
    function posArquero() {
      const a = S.arquero, v = a.vuelo;
      if (!v || S.t < v.t0) { const q = poseArqueroQuieto(S.t, S.tanda === 'yo' && (S.fase === 'listo' || S.fase === 'carrera') ? S.amago : null); return Object.assign({ x: a.x, alcance: 0, mio: S.tanda === 'el' }, q); }
      const tv = S.t - v.t0, k = easeOut(tv / v.dur);
      const x = a.x + v.dir * k * (v.dist || 2.9), y = 0.9 + (v.alto ? k * 0.9 : -k * 0.35);
      const P = Object.assign({ x, y, alcance: 1.05, mio: S.tanda === 'el' }, poseArqueroVuelo(v.dir, k, v.alto));
      return caerArquero(P, v.dir, S.fase === 'fin-tiro' ? clamp(Math.min(S.t, tv - v.dur * 0.8) / 0.42, 0, 1) : 0);
    }
    function cruzoLaLinea() {
      const p = S.pelota, A = posArquero();
      const enArco = Math.abs(p.x) < ARCO.ancho / 2 - 0.1 && p.y < ARCO.alto - 0.1 && p.y > 0;
      const poste = (Math.abs(Math.abs(p.x) - ARCO.ancho / 2) < 0.16 && p.y < ARCO.alto + 0.1) || (Math.abs(p.y - ARCO.alto) < 0.16 && Math.abs(p.x) < ARCO.ancho / 2 + 0.1);
      // las manos: una elipse alrededor del arquero (más ancha cuando se tira). El arquero que manejo yo llega un poco más.
      const ax = A.x + (S.arquero.vuelo ? S.arquero.vuelo.dir * 0.6 : 0), dx = Math.abs(p.x - ax), dy = Math.abs(p.y - A.y);
      const ancho = (A.alcance ? 0.98 : 0.7) * (A.mio ? 1.5 : 1), alto = (A.alcance ? 1.05 : 1.0) * (A.mio ? 1.5 : 1);
      const manos = (dx * dx) / (ancho * ancho) + (dy * dy) / (alto * alto) < 1;
      if (poste) return 'poste';
      if (enArco && manos) return 'atajada';
      if (enArco) return 'gol';
      const fueraX = Math.max(0, Math.abs(p.x) - ARCO.ancho / 2), fueraY = Math.max(0, p.y - ARCO.alto);
      return p.y > 0 && Math.hypot(fueraX, fueraY) < 0.45 ? 'casi' : 'afuera';
    }
    function cerrarTiro(res, mio) {
      const p = S.pelota;
      if (res === 'gol') { S.red = { k: 0, x: (p.x / ARCO.ancho) + 0.5, y: p.y / ARCO.alto }; p.vz *= 0.15; p.vx *= 0.2; p.vy *= 0.2; S.sacudida = reducido() ? 0 : 0.5; vibrar(mio ? 'partido' : 'set'); son('red'); if (mio) { son('gol'); S.euforia = 1; S.confeti = 0; } else son('ohh'); }
      if (res === 'atajada') { p.vz = -1.5; p.vx = (azar() - 0.5) * 3; p.vy = 2; vibrar('set'); son('atajada'); if (!mio) { son('gol'); S.euforia = 0.7; } }
      if (res === 'poste') { p.vz = -4; p.vx = -Math.sign(p.x) * 2; vibrar('set'); son('poste'); }
      if (res === 'afuera' || res === 'casi') son('ohh');
      const gol = res === 'gol' ? 1 : 0;
      (mio ? S.serie : S.serieRival).push(gol);
      if (mio) S.racha = gol ? S.racha + 1 : 0;
      // la repetición: el gol al ángulo y el que define la tanda
      if (mio) { cerrarRep(S, Z_ARCO); const gy = S.serie.reduce((a, b) => a + b, 0), ge = S.serieRival.reduce((a, b) => a + b, 0); S.repetir = !!gol && !reducido() && ((Math.abs(p.x) > ARCO.ancho / 2 - 1.0 && p.y > ARCO.alto - 0.9) || (terminado() && gy > ge)); } else S.repetir = false;
      S.mensaje = { t: mio ? (gol ? '¡GOL!' : res === 'atajada' ? 'ATAJÓ' : res === 'poste' ? '¡AL PALO!' : res === 'casi' ? '¡CASI!' : 'AFUERA') : (gol ? 'GOL DE ÉL' : res === 'atajada' ? '¡LA SACASTE!' : res === 'poste' ? 'PALO' : 'LA TIRÓ AFUERA'),
        sub: mio ? (gol ? (S.racha >= 3 ? S.racha + ' seguidos' : '') : res === 'atajada' ? 'más rápido el dedo, o más al ángulo' : res === 'casi' ? 'por centímetros' : res === 'afuera' ? 'suelta con la mira adentro del arco' : '') : '', color: (gol === 1) === mio ? '#3ED17A' : '#FF6B5B', k: 0 };
      // el reloj vuelve a cero: el vuelo del arquero sigue desde donde estaba (si no, volvía a tirarse después del gol)
      if (S.arquero.vuelo) S.arquero.vuelo.t0 -= S.t;
      S.fase = 'fin-tiro'; S.t = 0;
    }
    // ¿se terminó? A cinco por lado; antes si el otro ya no alcanza; a muerte súbita si empatan en cinco.
    function terminado() {
      const yo = S.serie.length, el = S.serieRival.length, gy = S.serie.reduce((a, b) => a + b, 0), ge = S.serieRival.reduce((a, b) => a + b, 0);
      if (yo >= 5 && el >= 5) return yo === el && gy !== ge;
      const restoYo = Math.max(0, 5 - yo), restoEl = Math.max(0, 5 - el);
      return gy > ge + restoEl || ge > gy + restoYo;
    }
    function siguiente() {
      S.mensaje = null; S.red = null; S.confeti = null; reiniciarPelota(); reiniciarArquero(); S.pista = null; S.lectura = null;
      const yo = S.serie.length, el = S.serieRival.length;
      if (terminado()) {
        S.fase = 'final'; S.t = 0; const gy = S.serie.reduce((a, b) => a + b, 0), ge = S.serieRival.reduce((a, b) => a + b, 0);
        S.fin = { yo: gy, el: ge, penales: yo, muerteSubita: yo > 5 };
        S.fin.nueva = anotarMarca('penales', { yo: gy, el: ge }, (n, v) => (n.yo - n.el) > (v.yo - v.el) || ((n.yo - n.el) === (v.yo - v.el) && n.yo > v.yo));
        if (O.alTerminar) O.alTerminar({ juego: 'penales', yo: gy, el: ge });
        vibrar(gy > ge ? 'partido' : 'toque'); son('silbato'); if (S.fin.nueva) son('marca'); return;
      }
      S.muerteSubita = yo >= 5 && el >= 5;
      // alternados: yo, él, yo, él… (y la cámara cambia de lado: un corte)
      S.t = 0; S.corte = true;
      if (yo <= el) { S.tanda = 'yo'; S.fase = 'listo'; amagar(); } else { S.tanda = 'el'; S.fase = 'rival-prepara'; }
    }
    function soltar(g) {
      if (S.fase === 'fin-tiro' && S.repetir && S.t > REP_T0) { S.t = 1.5 + REP; return; }
      if (S.fase === 'guia') { S.fase = 'listo'; }
      if (S.fase === 'listo' && S.tanda === 'yo') return patear(g);
      if (S.fase === 'vuelo-rival') return atajar(g);
      if (S.fase === 'final') toqueFinal(g, reiniciar);
    }
    // la cámara lenta: cuando la pelota llega al arco y en el primer instante del resultado
    function factorLenta() {
      const p = S.pelota;
      if ((S.fase === 'vuelo-mio' || S.fase === 'vuelo-rival') && p.z > Z_ARCO - 2.4) return 0.38;
      if (S.fase === 'fin-tiro') return S.t < 0.22 ? 0.38 : S.t < 0.5 ? lerp(0.38, 1, (S.t - 0.22) / 0.28) : 1;
      return 1;
    }
    function reiniciar() { otraTanda(); S.serie = []; S.serieRival = []; S.fin = null; S.racha = 0; S.repetir = false; S.golpe = null; S.tanda = 'yo'; S.fase = 'listo'; S.mensaje = null; S.red = null; S.confeti = null; S.muerteSubita = false; S.lectura = null; reiniciarPelota(); reiniciarArquero(); amagar(); }
    function avanzar(dt) { S.lenta = factorLenta(); conLenta(S, S.lenta, () => avanzarPaso(dt)); }
    function avanzarPaso(dt) {
      S.t += dt; S.sacudida = Math.max(0, S.sacudida - dt); S.euforia = Math.max(0, S.euforia - dt * 0.5);
      if (S.amago) S.amago.k = Math.min(1, S.amago.k + dt * 2.2);
      if (S.red) S.red.k = Math.min(1, S.red.k + dt * 1.6);
      if (S.mensaje) S.mensaje.k = Math.min(1, S.mensaje.k + dt * 0.55);
      if (S.golpe) { S.golpe.e += dt / 0.4; if (S.golpe.e >= 1) S.golpe = null; }
      if (S.fase === 'carrera' && S.t >= CARRERA) pegarle(S.carrera);
      if (S.fase === 'rival-prepara' && S.t > 1.1) rivalPatea();
      if (S.fase === 'vuelo-mio' || S.fase === 'vuelo-rival') {
        const p = S.pelota; const antes = p.z; volar(p, dt); anotarEstela(S, p); if (S.fase === 'vuelo-mio') grabarRep(S, p, posArquero());
        if (antes < Z_ARCO && p.z >= Z_ARCO) { p.z = Z_ARCO; cerrarTiro(cruzoLaLinea(), S.fase === 'vuelo-mio'); }
        else if (S.fase === 'vuelo-rival' && S.t > 2.5) cerrarTiro('afuera', false);
      }
      if (S.fase === 'fin-tiro') { const p = S.pelota; p.pico = false; volar(p, dt); if (p.pico) son('pique'); if (S.tanda === 'yo' && S.t < 0.4) grabarRep(S, p, posArquero()); if (S.t > 1.5 + (S.repetir ? REP : 0)) siguiente(); }
    }
    // el gol otra vez, lento, desde atrás del arco: se ve venir la pelota y cómo infla la red
    function dibujarRepeticion(R) {
      const ctx = CTX; const p = R.c; const cam = camara({ x0: clamp(p.x * 0.35, -1.2, 1.2), alt: 3.1, z0: Z_ARCO + 6.6, dir: -1, pitch: 0.25, foco: 300 * (1 + 0.14 * R.k), cy: 215 });
      escenaFutbol(cam, Z_ARCO, S.t, { euforia: S.euforia });
      miPateador(cam, Z_PELOTA, 'fin', S.t, true, COL_MIO_FRENTE, 1);
      const pp = cam.p(p.x, p.y, p.z), sp = cam.p(p.x, 0, p.z), r = Math.max(3, p.r * pp.k * 1.9);
      const pelota = () => { estela(ctx, cam, R.estela, p.r * 1.9, false); sombra(ctx, sp, r * (1 - clamp(p.y / 4, 0, 0.6)), 0.35 * (1 - clamp(p.y / 5, 0, 0.7))); pelotaFutbol(ctx, pp.x, pp.y, r, p.rot); };
      if (p.z < Z_ARCO - 0.3) pelota();
      figura(cam, Object.assign({ z: Z_ARCO - 0.3 }, p.A), Object.assign({}, COL_RIVAL, { deEspaldas: true }), 1);
      if (p.z >= Z_ARCO - 0.3) pelota();
      arco(cam, Z_ARCO, R.red); vineta(ctx); cintaRep(ctx, R.k);
    }
    function dibujar() {
      const ctx = CTX; ctx.setTransform(CV.width / W, 0, 0, CV.height / H, 0, 0); ctx.save();
      { const R = cuadroRep(S); if (R) { dibujarRepeticion(R); ctx.restore(); return; } }
      if (S.sacudida > 0) ctx.translate(Math.sin(S.t * 91) * 4 * S.sacudida, Math.cos(S.t * 73) * 4 * S.sacudida);
      const vuela = S.fase === 'vuelo-mio' || S.fase === 'vuelo-rival';
      const push = vuela ? 0.1 * easeOut(S.t / 0.5) : S.fase === 'fin-tiro' ? 0.1 * (1 - easeOut(S.t / 0.7)) : 0;
      const atras = vistaArco(); const cam = (atras ? camArco : camPateo).cerca(push); const mult = atras ? 1.9 : 1.25;
      escenaFutbol(cam, Z_ARCO, S.t, { euforia: S.euforia });
      const p = S.pelota; const sp = cam.p(p.x, 0, p.z); const pp = cam.p(p.x, p.y, p.z); const r = Math.max(3, p.r * pp.k * mult);
      const dibujarPelota = () => { if (vuela) estela(ctx, cam, S.estela, p.r * mult, false); sombra(ctx, sp, r * (1 - clamp(p.y / 4, 0, 0.6)), 0.35 * (1 - clamp(p.y / 5, 0, 0.7))); pelotaFutbol(ctx, pp.x, pp.y, r, p.rot); };
      const dibujarArquero = () => { const A = posArquero(); figura(cam, Object.assign({ z: Z_ARCO - 0.3 }, A), S.tanda === 'yo' ? COL_RIVAL : COL_YO_ESPALDAS, 1); };
      const dibujarPateador = () => { if (S.tanda === 'el' && S.fase !== 'final' && (S.fase === 'rival-prepara' || S.fase === 'vuelo-rival')) { const k = S.fase === 'rival-prepara' ? easeOut(S.t / 1.1) : 1; const ph = S.t * 14; const patea = S.fase === 'vuelo-rival' ? easeOut(S.t / 0.25) : 0; figura(cam, { x: -2.1 + k * 1.1, y: 0.9, z: Z_PELOTA + 2.4 - k * 1.4, brazos: [Math.PI * 0.95 - 0.5 * Math.sin(ph), Math.PI * 0.05 + 0.5 * Math.sin(ph)], codos: [0.6, -0.6], piernas: k < 1 ? [Math.PI / 2 + 0.45 * Math.sin(ph), Math.PI / 2 - 0.45 * Math.sin(ph)] : [Math.PI / 2 + 0.2, Math.PI / 2 - 1.1 * patea], rodillas: k < 1 ? [0.5 * Math.max(0, Math.sin(ph)), -0.5 * Math.max(0, -Math.sin(ph))] : [0, -0.4 * (1 - patea)], inclinacion: 0.12 * k }, COL_PATEADOR, 0.8); } };
      if (atras) {
        // desde atrás del arco: lejos el pateador y la pelota, después yo, y la red por delante de todo
        dibujarPateador();
        if (S.pista && S.fase === 'vuelo-rival' && S.t < S.pista.hasta) { const q = cam.p(S.pista.dir * 2.2, 1.6, Z_ARCO - 2); ctx.save(); ctx.globalAlpha = 0.9; texto(ctx, S.pista.dir * cam.dir < 0 ? '◀' : '▶', q.x, q.y, 26, '#E8E337', 800); ctx.restore(); }
        if (S.fase === 'rival-prepara' || (S.fase === 'vuelo-rival' && !S.arquero.vuelo)) { ctx.save(); const al = 0.5 + 0.2 * Math.sin(S.t * 8); ctx.strokeStyle = 'rgba(232,227,55,' + al + ')'; ctx.fillStyle = 'rgba(232,227,55,' + (al * 0.18) + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); for (const [x0, x1] of [[-3.5, -1.2], [1.2, 3.5]]) for (const [y0, y1] of [[0.05, 1.2], [1.25, 2.4]]) { const a = cam.p(x0, y0, Z_ARCO), b = cam.p(x1, y1, Z_ARCO); const rx = Math.min(a.x, b.x), ry = b.y, rw = Math.abs(b.x - a.x), rh = a.y - b.y; ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, 6); ctx.fill(); ctx.stroke(); } ctx.restore(); }
        if (p.z < Z_ARCO - 0.3) dibujarPelota();
        dibujarArquero();
        if (p.z >= Z_ARCO - 0.3) dibujarPelota();
        arco(cam, Z_ARCO, S.red);
      } else {
        arco(cam, Z_ARCO, S.red); dibujarArquero(); dibujarPateador(); dibujarPelota();
        if (S.golpe) { const q = cam.p(0, 0.02, Z_PELOTA); impacto(ctx, q.x, q.y, S.golpe.e, 0.11 * q.k * mult); }
        if (S.tanda === 'yo' && (S.fase === 'carrera' || S.fase === 'vuelo-mio' || S.fase === 'fin-tiro')) miPateador(cam, Z_PELOTA, S.fase === 'carrera' ? 'carrera' : S.fase === 'vuelo-mio' ? 'vuelo' : 'fin', S.t, S.serie[S.serie.length - 1] === 1, COL_MIO);
        if (S.apunte && S.fase === 'listo') mira(ctx, cam, S.apunte, Z_ARCO, S.apunte.adentro);
        else if (S.fase === 'guia' || (S.fase === 'listo' && S.tanda === 'yo' && S.serie.length === 0)) { const q = cam.p(-2.7, 1.9, Z_ARCO); flechaGuia(ctx, pp.x, pp.y - r - 6, S.t, q.x, q.y); }
      }
      vineta(ctx);
      // HUD
      const yo = S.serie.reduce((a, b) => a + b, 0), el = S.serieRival.reduce((a, b) => a + b, 0);
      hud(ctx, 'TÚ ' + yo, el + ' ' + nombreRival.toUpperCase(), S.fase === 'guia' ? 'Arrastra la pelota hasta el arco y suelta' : S.tanda === 'yo' && S.fase === 'listo' ? (S.apunte ? (S.apunte.adentro ? 'Suelta para patear' : 'Así se va afuera') : S.muerteSubita ? 'Muerte súbita: tu penal' : 'Tu penal: arrastra hasta donde quieres que entre') : S.fase === 'rival-prepara' ? 'Patea él: toca hacia dónde te tiras' : S.fase === 'vuelo-rival' ? '¡Tírate!' : '', '#177A40');
      const nPips = Math.max(5, S.serie.length, S.serieRival.length);
      ctx.save(); tandas(ctx, S.serie.concat(Array(Math.max(0, nPips - S.serie.length)).fill(null)), 24, 62); tandas(ctx, S.serieRival.concat(Array(Math.max(0, nPips - S.serieRival.length)).fill(null)), W - 24, 62, true); ctx.restore();
      if (S.racha >= 2 && S.tanda === 'yo' && S.fase === 'listo') texto(ctx, S.racha + ' seguidos', 24, 80, 11, '#FFB36B', 700, 'left');
      lecturaGesto(ctx, S.lectura, S.fase === 'vuelo-mio' ? S.t : S.fase === 'fin-tiro' && S.lectura ? S.t + 0.7 : 9);
      if (S.confeti != null) confeti(ctx, S.t - S.confeti, ['#E8E337', '#3ED17A', '#fff', '#E8731C']);
      if (S.mensaje) cartel(ctx, S.mensaje.t, S.mensaje.sub, S.mensaje.color, S.mensaje.k);
      if (S.corte && S.t < 0.3 && (S.fase === 'listo' || S.fase === 'rival-prepara')) { ctx.save(); ctx.globalAlpha = 1 - S.t / 0.3; ctx.fillStyle = '#05081A'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      if (S.fase === 'final') { const f = S.fin, gane = f.yo > f.el; const m = marcaDe('penales'); pantallaFinal(ctx, { k: S.t, titulo: gane ? '¡GANASTE!' : 'PERDISTE', color: gane ? '#3ED17A' : '#FF6B5B', grande: f.yo + ' – ' + f.el, detalle: 'tú · ' + nombreRival + (f.muerteSubita ? ' · muerte súbita' : ''), marca: m ? m.yo + ' – ' + m.el : null, nueva: f.nueva, reto: retoFinal('penales', f) }); }
      ctx.restore();
    }
    return { avanzar, dibujar, soltar, mover, gestoHacia, estado: S, reiniciar };
  }

  /* ═══════════════════════════════ TIRO LIBRE ═══════════════════════════════ */
  function TiroLibre() {
    const cam0 = camara({ alt: 3.6, z0: -1.8, pitch: 0.23, foco: 540, cy: 240 });
    const Z_PELOTA = 3.2; let Z_ARCO = 24, DIST = Z_ARCO - Z_PELOTA; const Z_BARRERA = Z_PELOTA + 9.15;
    const S = { fase: 'guia', t: 0, serie: [], pelota: null, arquero: null, barrera: null, mensaje: null, red: null, sacudida: 0, fin: null, racha: 0, salto: 0, gx: 0, escuadras: 0, estela: [], euforia: 0, confeti: null, lectura: null, rival: 0, apunte: null, lenta: 1 };
    // lo que mete el modelo en su tanda de cinco: entre 2 y 4, para tener a quién ganarle
    const rivalMete = () => { sembrar(9, 0); return 2 + (azar() < 0.55 ? 1 : 0) + (azar() < 0.3 ? 1 : 0); };
    const COL_RIVAL = { camiseta: '#C2542E', camisetaLuz: '#DD7A5A', pantalon: '#1b1b1f', medias: '#C2542E', piel: '#8D5524', numeroColor: 'rgba(255,255,255,.6)' }, COL_ARQ = { camiseta: '#E8E337', camisetaLuz: '#F4F07A', pantalon: '#1b1b1f', medias: '#E8E337', piel: '#C68642', guantes: '#E8731C', numero: '1' };
    const nombreRival = (O.rival && O.rival.nombre) || 'el modelo';
    // cada tiro, un lugar distinto: el arco queda corrido (gx) y más o menos lejos; la barrera tapa el palo cercano, el arquero el otro
    function armar() {
      sembrar(1, S.serie.length);
      S.pelota = { x: 0, y: 0.11, z: Z_PELOTA, vx: 0, vy: 0, vz: 0, r: 0.11, rot: 0, comba: 0 }; S.estela = [];
      const n = S.serie.length; const gxs = [0, 3.2, -3.8, 4.6, -2.6]; S.gx = gxs[n % gxs.length] + (azar() - 0.5) * 1.2;
      Z_ARCO = 21 + azar() * 7; DIST = Z_ARCO - Z_PELOTA;
      const lado = S.gx > 0.3 ? -1 : S.gx < -0.3 ? 1 : (azar() < 0.5 ? -1 : 1);     // de qué lado del arco está el palo cercano
      const palo = S.gx + lado * (ARCO.ancho / 2 - 0.9);                               // la barrera se para en la línea pelota → ese palo (un poco adentro)
      S.barrera = { x: palo * (9.15 / DIST), n: DIST < 23 ? 4 : 5, lado, salto: 0 };
      S.arquero = { x: S.gx - lado * 1.2, vuelo: null }; S.salto = 0; S.dist = DIST;
    }
    S.rival = rivalMete(); armar();
    // ── el gesto: arrastrás la pelota hasta donde querés que entre; la curva del dedo es la comba (la pelota dobla
    //    por el costado de la barrera); el dedo rápido es potencia. La mira muestra por dónde va a pasar. ──
    const gestoValido = (g) => !g.toque && g.largo >= 25 && g.dy < -10;
    function objetivo(g) {
      const p = S.pelota; const pot = clamp(g.vel / 2.0, 0.35, 1);
      const o = cam0.inv(clamp(g.x + g.dx, -60, W + 60), g.y + g.dy, Z_ARCO);
      const tx = clamp(o.x, S.gx - 8, S.gx + 8), ty = clamp(o.y, 0.1, 4.5);
      const tVuelo = lerp(1.25, 0.95, pot) * (DIST / 20.8);
      const v = { x: p.x, y: p.y, z: p.z, r: p.r, vz: DIST / tVuelo, vx: 0, vy: 0, comba: g.comba * 6, freno: 0.22 };
      v.vy = vyPara(v, ty, Z_ARCO);
      // el tiempo real de vuelo (con el freno del aire) y la comba acumulada: la velocidad lateral que hace falta para caer en tx
      const sinComba = trayectoria(Object.assign({}, v, { comba: 0 }), Z_ARCO); const tReal = Math.max(0.3, sinComba.pts.length * 5 / 120);
      v.vx = (tx - p.x) / tReal - 0.5 * v.comba * tReal;
      const tr = trayectoria(v, Z_ARCO);
      // ¿pega en la barrera? (misma regla que en el vuelo, con la barrera quieta)
      const B = S.barrera; let barrera = false; for (const w of tr.pts) { if (w.z >= Z_BARRERA - 0.25 && w.z <= Z_BARRERA + 0.25 && w.y < 1.8 && Math.abs(w.x - B.x) < B.n * 0.26) { barrera = true; break; } }
      const rx = tr.fin.x - S.gx; const adentro = !barrera && Math.abs(rx) < ARCO.ancho / 2 && tr.fin.y < ARCO.alto && tr.fin.y > 0;
      return { v, pot, tx, ty, pts: tr.pts, x: tr.fin.x, y: tr.fin.y, adentro, barrera };
    }
    function mover(g) {
      if (S.fase !== 'listo' || !gestoValido(g)) { S.apunte = null; return; }
      const o = objetivo(g); S.apunte = { x: o.x, y: o.y, pot: o.pot, pts: o.pts, adentro: o.adentro, rotulo: o.barrera ? 'barrera' : o.adentro ? '' : 'afuera' };
    }
    function gestoHacia(tx, ty, vel, comba) {
      const p = S.pelota; const a = cam0.p(p.x, p.y, p.z), b = cam0.p(tx, ty, Z_ARCO);
      const dx = b.x - a.x, dy = b.y - a.y; return { toque: false, x: a.x, y: a.y, dx, dy, largo: Math.hypot(dx, dy), vel: vel == null ? 1.6 : vel, comba: comba || 0, angulo: Math.atan2(dx, -dy) };
    }
    function patear(g) { if (!gestoValido(g)) return; S.apunte = null; S.carrera = g; S.fase = 'carrera'; S.t = 0; vibrar('toque'); }
    function pegarle(g) {
      S.rep = []; S.repetir = false; S.golpe = { e: 0 };
      const p = S.pelota; const o = objetivo(g); const pot = o.pot; const altura = o.ty;
      Object.assign(p, { vx: o.v.vx, vy: o.v.vy, vz: o.v.vz, comba: o.v.comba, freno: 0.22 });
      S.fase = 'vuelo'; S.t = 0; S.estela = []; S.lectura = null; vibrar('toque'); son('patada');
      S.barrera.saltoT = S.t + 0.12;
      // el arquero: si "lee" el tiro, vuela a donde va la pelota (x final estimado); si no, al otro lado
      const xFinal = clamp(destinoReal(p, Z_ARCO).x, S.gx - 3.3, S.gx + 3.3);
      const dirReal = Math.sign(xFinal - S.arquero.x) || 1;
      const pLee = clamp(0.55 - pot * 0.25 - Math.abs(g.comba) * 0.2, 0.15, 0.7);
      const lee = azar() < pLee;
      S.arquero.vuelo = { dir: lee ? dirReal : -dirReal, hasta: lee ? xFinal : S.arquero.x - dirReal * 2.2, alto: altura > ARCO.alto * 0.5 ? 1 : 0, t0: S.t + lerp(0.5, 0.25, pot), dur: 0.6 };
    }
    function posArquero() {
      const a = S.arquero, v = a.vuelo;
      if (!v || S.t < v.t0) return Object.assign({ x: a.x, alcance: 0 }, poseArqueroQuieto(S.t, null));
      const tv = S.t - v.t0, k = easeOut(tv / v.dur); const destino = v.hasta != null ? v.hasta : a.x + v.dir * 2.6;
      const P = poseArqueroVuelo(v.dir, k, v.alto); P.inclinacion *= Math.min(1, Math.abs(destino - a.x) / 2.5);
      return caerArquero(Object.assign({ x: lerp(a.x, destino, k), y: 0.9 + (v.alto ? k * 0.8 : -k * 0.3), alcance: 0.95 }, P), Math.abs(destino - a.x) > 0.6 ? v.dir : 0, S.fase === 'fin-tiro' ? clamp(Math.min(S.t, tv - v.dur * 0.8) / 0.42, 0, 1) : 0);
    }
    function cerrar(res, escuadra) {
      const p = S.pelota;
      if (res === 'gol') { S.red = { k: 0, x: ((p.x - S.gx) / ARCO.ancho) + 0.5, y: p.y / ARCO.alto }; p.vz *= 0.15; p.vx *= 0.2; p.vy *= 0.2; S.sacudida = reducido() ? 0 : 0.5; vibrar('partido'); son('red'); son('gol'); S.euforia = 1; S.confeti = 0; if (escuadra) S.escuadras++; }
      if (res === 'barrera') { p.vz = -3; p.vy = 2.5; p.vx = (azar() - 0.5) * 3; vibrar('set'); son('atajada'); }
      if (res === 'atajada') { p.vz = -1.5; p.vy = 2; vibrar('set'); son('atajada'); son('ohh'); }
      if (res === 'poste') { p.vz = -4; p.vx = -Math.sign(p.x - S.gx) * 2; vibrar('set'); son('poste'); }
      if (res === 'afuera' || res === 'casi') son('ohh');
      const gol = res === 'gol' ? 1 : 0; S.serie.push(gol); S.racha = gol ? S.racha + 1 : 0;
      cerrarRep(S, Z_ARCO); S.repetir = !!gol && !reducido();          // cada gol de tiro libre se vuelve a ver
      S.mensaje = { t: gol ? (escuadra ? '¡A LA ESCUADRA!' : '¡GOLAZO!') : res === 'barrera' ? 'BARRERA' : res === 'atajada' ? 'ATAJÓ' : res === 'poste' ? '¡AL PALO!' : res === 'casi' ? '¡CASI!' : 'AFUERA', sub: gol ? (S.racha >= 2 ? S.racha + ' seguidos' : '') : res === 'barrera' ? 'curva el dedo: la pelota dobla por el costado' : res === 'casi' ? 'por centímetros' : res === 'afuera' ? 'suelta con la mira adentro del arco' : res === 'atajada' ? 'más lejos del arquero, o más rápido' : '', color: gol ? '#3ED17A' : '#FF6B5B', k: 0 };
      if (S.arquero.vuelo) S.arquero.vuelo.t0 -= S.t;
      S.fase = 'fin-tiro'; S.t = 0;
    }
    function siguiente() {
      S.mensaje = null; S.red = null; S.confeti = null; S.lectura = null;
      if (S.serie.length >= 5) { S.fase = 'final'; S.t = 0; S.fin = { goles: S.serie.reduce((a, b) => a + b, 0), escuadras: S.escuadras, rival: S.rival }; S.fin.nueva = anotarMarca('libre', { goles: S.fin.goles, escuadras: S.escuadras }, (n, v) => n.goles > v.goles || (n.goles === v.goles && n.escuadras > (v.escuadras || 0))); if (O.alTerminar) O.alTerminar({ juego: 'libre', goles: S.fin.goles, escuadras: S.escuadras }); son('silbato'); if (S.fin.nueva) son('marca'); return; }
      armar(); S.fase = 'listo';
    }
    function reiniciar() { otraTanda(); S.serie = []; S.fin = null; S.racha = 0; S.escuadras = 0; S.repetir = false; S.golpe = null; S.fase = 'listo'; S.mensaje = null; S.red = null; S.confeti = null; S.lectura = null; S.rival = rivalMete(); armar(); }
    function soltar(g) { if (S.fase === 'fin-tiro' && S.repetir && S.t > REP_T0) { S.t = 1.6 + REP; return; } if (S.fase === 'guia') S.fase = 'listo'; if (S.fase === 'listo') return patear(g); if (S.fase === 'final') toqueFinal(g, reiniciar); }
    function factorLenta() { const p = S.pelota; if (S.fase === 'vuelo' && p.z > Z_ARCO - 3.2) return 0.38; if (S.fase === 'fin-tiro') return S.t < 0.22 ? 0.38 : S.t < 0.5 ? lerp(0.38, 1, (S.t - 0.22) / 0.28) : 1; return 1; }
    function avanzar(dt) { S.lenta = factorLenta(); conLenta(S, S.lenta, () => avanzarPaso(dt)); }
    function avanzarPaso(dt) {
      S.t += dt; S.sacudida = Math.max(0, S.sacudida - dt); S.euforia = Math.max(0, S.euforia - dt * 0.5);
      if (S.red) S.red.k = Math.min(1, S.red.k + dt * 1.6);
      if (S.mensaje) S.mensaje.k = Math.min(1, S.mensaje.k + dt * 0.55);
      if (S.golpe) { S.golpe.e += dt / 0.4; if (S.golpe.e >= 1) S.golpe = null; }
      if (S.fase === 'carrera' && S.t >= CARRERA) pegarle(S.carrera);
      if (S.fase === 'vuelo') {
        const p = S.pelota; const antes = p.z; volar(p, dt); anotarEstela(S, p); grabarRep(S, p, posArquero());
        const B = S.barrera; if (B.saltoT != null && S.t > B.saltoT) { const k = (S.t - B.saltoT) / 0.6; B.salto = k < 1 ? Math.sin(k * Math.PI) * 0.35 : 0; }
        if (antes < Z_BARRERA && p.z >= Z_BARRERA) { const topeBarrera = 1.8 + B.salto; const anchoB = B.n * 0.26; if (p.y < topeBarrera && Math.abs(p.x - B.x) < anchoB) { p.z = Z_BARRERA; return cerrar('barrera'); } }
        if (antes < Z_ARCO && p.z >= Z_ARCO) {
          p.z = Z_ARCO; const A = posArquero(); const rx = p.x - S.gx;
          const enArco = Math.abs(rx) < ARCO.ancho / 2 - 0.1 && p.y < ARCO.alto - 0.1 && p.y > 0;
          const poste = (Math.abs(Math.abs(rx) - ARCO.ancho / 2) < 0.16 && p.y < ARCO.alto + 0.1) || (Math.abs(p.y - ARCO.alto) < 0.16 && Math.abs(rx) < ARCO.ancho / 2 + 0.1);
          const manos = (Math.abs(p.x - A.x) < (A.alcance ? 1.0 : 0.7)) && (Math.abs(p.y - A.y) < (A.alcance ? 1.25 : 1.0));
          const escuadra = enArco && p.y > ARCO.alto - 0.75 && Math.abs(rx) > ARCO.ancho / 2 - 1.0;
          const fueraX = Math.max(0, Math.abs(rx) - ARCO.ancho / 2), fueraY = Math.max(0, p.y - ARCO.alto); const casi = p.y > 0 && Math.hypot(fueraX, fueraY) < 0.45;
          cerrar(poste ? 'poste' : enArco && manos ? 'atajada' : enArco ? 'gol' : casi ? 'casi' : 'afuera', escuadra);
        } else if (p.piques > 0 && p.z < Z_ARCO) cerrar('afuera');
      }
      if (S.fase === 'fin-tiro') { const p = S.pelota; p.pico = false; volar(p, dt); if (p.pico) son('pique'); if (S.t < 0.4) grabarRep(S, p, posArquero()); if (S.t > 1.6 + (S.repetir ? REP : 0)) siguiente(); }
    }
    const figBarrera = (cam, col) => { const B = S.barrera; for (let i = 0; i < B.n; i++) { const x = B.x + (i - (B.n - 1) / 2) * 0.5; const s = B.salto; figura(cam, { x, y: 0.9 + s, z: Z_BARRERA, brazos: [Math.PI * 0.62, Math.PI * 0.38], codos: [-0.55, 0.55], piernas: [Math.PI / 2 + 0.1, Math.PI / 2 - 0.1], rodillas: [-s * 1.6, s * 1.6], inclinacion: 0 }, Object.assign({ numero: String(2 + i) }, col), 1); } };
    // el gol otra vez, lento, desde atrás del arco: la pelota pasa la barrera y cae en la red
    function dibujarRepeticion(R) {
      const ctx = CTX; const p = R.c; const cam = camara({ x0: S.gx + clamp((p.x - S.gx) * 0.35, -1.2, 1.2), alt: 3.1, z0: Z_ARCO + 6.6, dir: -1, pitch: 0.25, foco: 300 * (1 + 0.14 * R.k), cy: 215 });
      escenaFutbol(cam, Z_ARCO, S.t, { euforia: S.euforia, gx: S.gx });
      miPateador(cam, Z_PELOTA, 'fin', S.t, true, COL_MIO_FRENTE, 1);
      figBarrera(cam, Object.assign({}, COL_RIVAL, { deEspaldas: true }));
      const pp = cam.p(p.x, p.y, p.z), sp = cam.p(p.x, 0, p.z), r = Math.max(3, p.r * pp.k * 1.9);
      const pelota = () => { estela(ctx, cam, R.estela, p.r * 1.9, false); sombra(ctx, sp, r * (1 - clamp(p.y / 4, 0, 0.6)), 0.35 * (1 - clamp(p.y / 5, 0, 0.7))); pelotaFutbol(ctx, pp.x, pp.y, r, p.rot); };
      if (p.z < Z_ARCO - 0.3) pelota();
      figura(cam, Object.assign({ z: Z_ARCO - 0.3 }, p.A), Object.assign({}, COL_ARQ, { deEspaldas: true }), 1);
      if (p.z >= Z_ARCO - 0.3) pelota();
      arco(cam, Z_ARCO, R.red, S.gx); vineta(ctx); cintaRep(ctx, R.k);
    }
    function dibujar() {
      const ctx = CTX; ctx.setTransform(CV.width / W, 0, 0, CV.height / H, 0, 0); ctx.save();
      { const R = cuadroRep(S); if (R) { dibujarRepeticion(R); ctx.restore(); return; } }
      if (S.sacudida > 0) ctx.translate(Math.sin(S.t * 91) * 4 * S.sacudida, Math.cos(S.t * 73) * 4 * S.sacudida);
      const push = S.fase === 'vuelo' ? 0.1 * easeOut(S.t / 0.6) : S.fase === 'fin-tiro' ? 0.1 * (1 - easeOut(S.t / 0.7)) : 0;
      const cam = cam0.cerca(push);
      escenaFutbol(cam, Z_ARCO, S.t, { euforia: S.euforia, gx: S.gx }); arco(cam, Z_ARCO, S.red, S.gx);
      const A = posArquero(); figura(cam, Object.assign({ z: Z_ARCO - 0.3 }, A), COL_ARQ, 1);
      // la barrera: saltan todos juntos, con las manos abajo
      figBarrera(cam, COL_RIVAL);
      const p = S.pelota; const sp = cam.p(p.x, 0, p.z); const pp = cam.p(p.x, p.y, p.z); const r = Math.max(2.5, p.r * pp.k * 1.25);
      if (S.fase === 'vuelo') estela(ctx, cam, S.estela, p.r * 1.25, false);
      sombra(ctx, sp, r * (1 - clamp(p.y / 4, 0, 0.6)), 0.35 * (1 - clamp(p.y / 5, 0, 0.7))); pelotaFutbol(ctx, pp.x, pp.y, r, p.rot);
      if (S.golpe) { const q = cam.p(0, 0.02, Z_PELOTA); impacto(ctx, q.x, q.y, S.golpe.e, 0.11 * q.k * 1.25); }
      if (S.fase === 'carrera' || S.fase === 'vuelo' || S.fase === 'fin-tiro') miPateador(cam, Z_PELOTA, S.fase === 'carrera' ? 'carrera' : S.fase === 'vuelo' ? 'vuelo' : 'fin', S.t, S.serie[S.serie.length - 1] === 1, COL_MIO);
      if (S.apunte && S.fase === 'listo') mira(ctx, cam, S.apunte, Z_ARCO, S.apunte.adentro);
      else if (S.fase === 'guia' || (S.fase === 'listo' && S.serie.length === 0)) { const q = cam.p(S.gx - (S.barrera.lado) * 2.6, 1.9, Z_ARCO); flechaGuia(ctx, pp.x, pp.y - r - 6, S.t, q.x, q.y); }
      vineta(ctx);
      hud(ctx, 'TÚ ' + S.serie.reduce((a, b) => a + b, 0), S.rival + ' ' + nombreRival.toUpperCase(), S.fase === 'guia' ? 'Arrastra hasta el arco; curva el dedo para la comba' : S.fase === 'listo' ? (S.apunte ? (S.apunte.rotulo === 'barrera' ? 'Así pega en la barrera' : S.apunte.adentro ? 'Suelta para patear' : 'Así se va afuera') : Math.round(DIST) + ' m · ' + (S.gx > 1 ? 'el arco está a la derecha' : S.gx < -1 ? 'el arco está a la izquierda' : 'de frente')) : '', '#177A40');
      ctx.save(); tandas(ctx, S.serie.concat(Array(Math.max(0, 5 - S.serie.length)).fill(null)), 24, 62); ctx.restore();
      texto(ctx, 'tiro ' + Math.min(5, S.serie.length + 1) + ' de 5' + (S.escuadras ? ' · ' + S.escuadras + (S.escuadras === 1 ? ' escuadra' : ' escuadras') : ''), W - 24, 62, 11, S.escuadras ? '#FFB36B' : 'rgba(255,255,255,.8)', 800, 'right');
      lecturaGesto(ctx, S.lectura, S.fase === 'vuelo' ? S.t : S.fase === 'fin-tiro' && S.lectura ? S.t + 1 : 9);
      if (S.confeti != null) confeti(ctx, S.t - S.confeti, ['#E8E337', '#3ED17A', '#fff', '#E8731C']);
      if (S.mensaje) cartel(ctx, S.mensaje.t, S.mensaje.sub, S.mensaje.color, S.mensaje.k);
      if (S.fase === 'final') { const g = S.fin.goles, rv = S.fin.rival; const m = marcaDe('libre'); pantallaFinal(ctx, { k: S.t, titulo: g > rv ? '¡LE GANASTE!' : g === rv ? 'EMPATE' : 'GANÓ EL MODELO', color: g > rv ? '#3ED17A' : g === rv ? '#E8E337' : '#FF6B5B', grande: g + ' – ' + rv, detalle: 'tú · ' + nombreRival + ', de 5 cada uno' + (S.escuadras ? ' · ' + S.escuadras + ' a la escuadra' : ''), marca: m ? m.goles + ' de 5' : null, nueva: S.fin.nueva, reto: retoFinal('libre', S.fin) }); }
      ctx.restore();
    }
    return { avanzar, dibujar, soltar, mover, gestoHacia, estado: S, reiniciar };
  }

  /* ═══════════════════════════════ TRIPLES ═══════════════════════════════ */
  function Triples() {
    // La cámara (20/11): alta y detrás del tirador, como la de la tele. Desde arriba el aro se ve como lo que es —un
    // anillo con la boca abierta, delante del tablero, colgado de su soporte— y la pelota entra por arriba. Mientras la
    // pelota vuela la cámara se acerca (S.acerca: 0 → 1); el aro queda siempre en el mismo lugar de la pantalla.
    const CAM = { alt: 5.2, z0: -2.4, foco: 545, cy: 300 };
    const camDe = () => {
      const u = S.acerca || 0, foco = CAM.foco * (1 + 1.15 * u), yAro = lerp(134, 232, u);
      const baja = Math.atan2(CAM.alt - ARO.y, ARO.z - CAM.z0);         // cuánto hay que bajar la vista para mirar el aro
      return camara({ alt: CAM.alt, z0: CAM.z0, foco, cy: CAM.cy, pitch: baja - Math.atan((yAro - CAM.cy) / foco) });
    };
    const ARO = { z: 7.6, y: 3.05, r: 0.225, tablero: { ancho: 1.8, alto: 1.05, abajo: 2.9 } };
    const PUESTOS = [{ n: 'esquina izquierda', ang: -0.55 }, { n: 'ala izquierda', ang: -0.28 }, { n: 'frente', ang: 0 }, { n: 'ala derecha', ang: 0.28 }, { n: 'esquina derecha', ang: 0.55 }];
    const POR_PUESTO = 5;                                                     // cinco pelotas por puesto; la última es la dorada y vale doble
    const S = { fase: 'guia', t: 0, tiempo: 60, puntos: 0, tiros: 0, racha: 0, mejorRacha: 0, puesto: 0, enPuesto: 0, pelota: null, mensaje: null, red: null, fin: null, sacudida: 0, ultimo: null, estela: [], confeti: null, ticAnt: 99, flash: 0, rival: 0, apunte: null, lenta: 1, acerca: 0, acercaMeta: 0 };
    // lo que hace el modelo en su minuto: entre 27 y 51 puntos, de a tres
    const rivalHace = () => { sembrar(9, 0); return 27 + 3 * Math.floor(azar() * 9); };
    function armar() { S.pelota = { x: 0, y: 1.8, z: 1.5, vx: 0, vy: 0, vz: 0, r: 0.12, rot: 0, comba: 0, toco: false, tablero: false }; S.estela = []; }
    armar(); S.rival = rivalHace();
    const nombreRival = (O.rival && O.rival.nombre) || 'el modelo';
    const dorada = () => S.enPuesto === POR_PUESTO - 1;
    // la franja "justa" del medidor: con qué fuerzas la pelota cae adentro del aro (se calcula una vez, tirando de frente)
    const FRANJA = (() => { let lo = null, hi = null, lo2 = null, hi2 = null; for (let f = 0.5; f <= 1.3; f += 0.005) { const b = { x: 0, y: 1.8, z: 1.5, vx: 0, vy: ((ARO.y + 0.9 - 1.8) + 0.5 * 9.81 * 1.25 * 1.25) / 1.25 * (0.85 + f * 0.15), vz: ((ARO.z - 1.5) / 1.25) * f, r: 0.12, rot: 0 }; let k = 0, d = 9; while (k++ < 600) { const yA = b.y; volar(b, 1 / 120); if (yA > ARO.y && b.y <= ARO.y && b.vy < 0) { d = Math.hypot(b.x, b.z - ARO.z); break; } if (b.y < 0.3) break; } if (d < ARO.r) { if (lo == null) lo = f; hi = f; } if (d < ARO.r + 0.12) { if (lo2 == null) lo2 = f; hi2 = f; } } return { lo: lo == null ? 0.95 : lo, hi: hi == null ? 1.05 : hi, lo2: lo2 == null ? 0.9 : lo2, hi2: hi2 == null ? 1.1 : hi2 }; })();
    const gestoValido = (g) => !g.toque && g.largo >= 25 && g.dy < -10;
    function velocidades(g) {
      const p = S.pelota; const fuerza = clamp(0.5 + (g.largo / 238) * 0.5, 0.5, 1.3);   // el largo del gesto es la fuerza; la justa ronda los 190 px
      const ang = clamp(g.angulo, -0.45, 0.45);
      const tVuelo = 1.25; const dz = ARO.z - p.z;
      const vz = (dz / tVuelo) * fuerza; const vx = Math.tan(ang) * vz * 0.32 + g.comba * 0.4;
      const vy = ((ARO.y + 0.9 - p.y) + 0.5 * 9.81 * tVuelo * tVuelo) / tVuelo * (0.85 + fuerza * 0.15);
      return { vx, vy, vz, fuerza };
    }
    // la mira: por dónde va a pasar la pelota y dónde cae a la altura del aro (corto, justo o largo)
    function mover(g) {
      if (S.fase !== 'listo' || !gestoValido(g)) { S.apunte = null; return; }
      const p = S.pelota; const v = velocidades(g); const b = { x: p.x, y: p.y, z: p.z, vx: v.vx, vy: v.vy, vz: v.vz, r: p.r, rot: 0 }; const pts = []; let k = 0, cae = null;
      while (k++ < 600) { const yA = b.y; volar(b, 1 / 120); if (k % 5 === 0) pts.push({ x: b.x, y: b.y, z: b.z }); if (yA > ARO.y && b.y <= ARO.y && b.vy < 0) { cae = { x: b.x, z: b.z }; break; } if (b.y < 0.3) break; }
      const d = cae ? Math.hypot(cae.x, cae.z - ARO.z) : 9; const dz = cae ? cae.z - ARO.z : -9;
      S.apunte = { pts, cae, justo: d < ARO.r, rotulo: d < ARO.r ? '' : Math.abs(cae ? cae.x : 0) > 0.5 ? 'desviado' : dz < 0 ? 'corto' : 'largo', fuerza: v.fuerza };
    }
    function lanzar(g) {
      if (!gestoValido(g)) return;
      S.apunte = null; sembrar(1, S.tiros);
      const p = S.pelota; const v = velocidades(g);
      Object.assign(p, { vx: v.vx, vy: v.vy, vz: v.vz, toco: false, tablero: false, rot: 0, dorada: dorada() });
      S.fase = 'vuelo'; S.t = 0; S.estela = []; S.tiros++; vibrar('toque'); son('pique');
    }
    function encesto() {
      const vale = S.pelota.dorada ? 6 : 3; S.puntos += vale; S.racha++; S.mejorRacha = Math.max(S.mejorRacha, S.racha); S.red = { k: 0 }; S.sacudida = reducido() ? 0 : 0.3; S.flash = 1;
      S.mensaje = { t: S.pelota.dorada ? '¡DORADA! +6' : S.pelota.toco ? '¡ADENTRO!' : '¡SWISH!', sub: S.racha >= 3 ? 'en llamas · racha de ' + S.racha : '', color: S.pelota.dorada ? '#FFD23F' : '#3ED17A', k: 0 }; vibrar('set'); son(S.pelota.toco ? 'aro' : 'swish'); if (S.pelota.dorada) { son('gol'); S.confeti = 0; } S.ultimo = 'adentro';
    }
    function fallo(por) { S.racha = 0; const casi = S.pelota.toco && !S.pelota.tablero; S.mensaje = { t: casi ? '¡CASI!' : por === 'corto' ? 'CORTO' : por === 'largo' ? 'LARGO' : 'AFUERA', sub: casi ? 'se fue del aro' : por === 'corto' ? 'más largo el gesto' : por === 'largo' ? 'más corto el gesto' : 'más derecho', color: '#FF6B5B', k: 0 }; vibrar('toque'); S.ultimo = por; }
    function terminarTiro() { S.fase = 'fin-tiro'; S.t = 0; }
    function siguiente() {
      S.mensaje = null; S.red = null; S.confeti = null;
      S.enPuesto++; if (S.enPuesto >= POR_PUESTO) { S.enPuesto = 0; S.puesto = (S.puesto + 1) % PUESTOS.length; }
      armar();
      if (S.tiempo <= 0) { S.fase = 'final'; S.t = 0; S.fin = { puntos: S.puntos, tiros: S.tiros, racha: S.mejorRacha, rival: S.rival }; S.fin.nueva = anotarMarca('triples', { puntos: S.puntos, tiros: S.tiros, racha: S.mejorRacha }, (n, v) => n.puntos > v.puntos); if (O.alTerminar) O.alTerminar({ juego: 'triples', puntos: S.puntos, tiros: S.tiros, racha: S.mejorRacha }); son('buzzer'); if (S.fin.nueva) son('marca'); return; }
      S.fase = 'listo';
    }
    function reiniciar() { otraTanda(); Object.assign(S, { tiempo: 60, puntos: 0, tiros: 0, racha: 0, mejorRacha: 0, puesto: 0, enPuesto: 0, fin: null, mensaje: null, red: null, confeti: null, fase: 'listo', ticAnt: 99, rival: rivalHace() }); armar(); }
    function soltar(g) { if (S.fase === 'guia') S.fase = 'listo'; if (S.fase === 'listo') return lanzar(g); if (S.fase === 'final') toqueFinal(g, reiniciar); }
    // la cámara lenta: cuando la pelota baja sobre el aro
    function factorLenta() { const p = S.pelota; if (S.fase === 'vuelo' && p.vy < 0 && p.y < ARO.y + 0.9 && p.y > ARO.y - 0.3 && Math.abs(p.z - ARO.z) < 1.2) return 0.4; if (S.fase === 'fin-tiro' && S.t < 0.18) return 0.45; return 1; }
    function avanzar(dt) { S.lenta = factorLenta(); conLenta(S, S.lenta, () => avanzarPaso(dt)); }
    function avanzarPaso(dt) {
      S.t += dt; S.sacudida = Math.max(0, S.sacudida - dt); S.flash = Math.max(0, S.flash - dt * 2);
      if (S.fase !== 'guia' && S.fase !== 'final') { S.tiempo = Math.max(0, S.tiempo - dt); const seg = Math.ceil(S.tiempo); if (seg <= 5 && seg !== S.ticAnt && seg > 0) { son('tic'); S.ticAnt = seg; } }
      if (S.red) S.red.k = Math.min(1, S.red.k + dt * 1.8);
      if (S.mensaje) S.mensaje.k = Math.min(1, S.mensaje.k + dt * 0.7);
      // la cámara se acerca al aro mientras la pelota vuela, se queda mientras se resuelve y vuelve con la pelota siguiente
      { const p = S.pelota; let meta = 0; if (S.fase === 'vuelo') meta = Math.max(S.acercaMeta, clamp((p.z - 2.4) / 3.4, 0, 1)); else if (S.fase === 'fin-tiro') meta = S.acercaMeta; if (reducido()) meta = Math.min(meta, 0.3); S.acercaMeta = (S.fase === 'vuelo' || S.fase === 'fin-tiro') ? meta : 0; S.acerca += (meta - S.acerca) * Math.min(1, dt * (meta > S.acerca ? 4.5 : 6)); S.brazo = (S.brazo || 0) + (((S.fase === 'vuelo' || S.fase === 'fin-tiro') ? 1 : 0) - (S.brazo || 0)) * Math.min(1, dt * 16); }
      if (S.fase === 'vuelo') {
        const p = S.pelota; const yAntes = p.y, zAntes = p.z; volar(p, dt); anotarEstela(S, p);
        // el tablero: detrás del aro
        const zT = ARO.z + 0.4; if (zAntes < zT && p.z >= zT && p.y > ARO.tablero.abajo && p.y < ARO.tablero.abajo + ARO.tablero.alto && Math.abs(p.x) < ARO.tablero.ancho / 2) { p.z = zT; p.vz = -p.vz * 0.55; p.tablero = true; p.toco = true; vibrar('toque'); son('tablero'); }
        // el aro: un anillo en y = 3.05; cuando pasa por esa altura bajando
        if (yAntes > ARO.y && p.y <= ARO.y && p.vy < 0) {
          const d = Math.hypot(p.x, p.z - ARO.z);
          if (d < ARO.r - p.r * 0.3) { encesto(); terminarTiro(); p.vz *= 0.1; p.vx *= 0.1; p.vy = -1.5; }
          else if (d < ARO.r + p.r) {
            // pega en el hierro: rebota, con un poco de azar; si el centro cae adentro del aro casi siempre entra igual
            p.toco = true; vibrar('toque'); son('aro');
            const nx = p.x / (d || 1), nz = (p.z - ARO.z) / (d || 1);
            if (azar() < (d < ARO.r ? 0.75 : 0.2)) { encesto(); terminarTiro(); p.vy = -1.5; p.vx *= 0.1; p.vz *= 0.1; }
            else { p.vy = Math.abs(p.vy) * 0.5 + 1; p.vx = -nx * 1.6 + (azar() - 0.5); p.vz = -nz * 1.6 + (azar() - 0.5) * 0.6; p.y = ARO.y + 0.02; }
          }
        }
        if (p.y <= p.r + 0.01 && S.fase === 'vuelo') { fallo(p.z < ARO.z - 0.4 ? 'corto' : p.z > ARO.z + 0.2 || p.tablero ? 'largo' : 'afuera'); terminarTiro(); son('pique'); }
        if (S.t > 4) { fallo('afuera'); terminarTiro(); }
      }
      if (S.fase === 'fin-tiro') { const p = S.pelota; p.pico = false; volar(p, dt); if (p.pico) son('pique'); if (S.t > (S.ultimo === 'adentro' ? 0.75 : 0.95)) siguiente(); }
    }
    function dibujar() {
      const ctx = CTX; ctx.setTransform(CV.width / W, 0, 0, CV.height / H, 0, 0); ctx.save();
      if (S.sacudida > 0) ctx.translate(Math.sin(S.t * 91) * 3 * S.sacudida, Math.cos(S.t * 73) * 3 * S.sacudida);
      const cam = camDe(), u = S.acerca || 0;
      // La cancha gira alrededor del aro según el puesto (la cámara siempre mira al aro). Todo lo que está parado en la
      // cancha —las líneas, el tablero, el soporte— pasa por las mismas dos cuentas: así todas las pistas de
      // profundidad dicen lo mismo. Coordenadas de cancha: x a la derecha, dz hacia el fondo, medidas desde el aro.
      const giro = PUESTOS[S.puesto].ang, cg = Math.cos(giro), sg = Math.sin(giro);
      const aMundo = (x, dz) => ({ x: x * cg - dz * sg, z: ARO.z + x * sg + dz * cg });
      const C = (x, y, dz) => { const m = aMundo(x, dz); return cam.p(m.x, y, m.z); };
      const poli = (pts, color) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); };
      // el piso se recorta antes de llegar a la cámara (lo que queda detrás no se puede proyectar)
      const ZMIN = CAM.z0 - 1.6;
      const corta = (a, b) => { const t = (ZMIN - a.z) / (b.z - a.z); return { x: a.x + (b.x - a.x) * t, z: ZMIN }; };
      const camino = (pts) => { const m = pts.map((q) => aMundo(q[0], q[1])), out = []; for (let i = 0; i < m.length; i++) { const a = m[i], b = m[(i + 1) % m.length]; if (a.z >= ZMIN) out.push(a); if ((a.z >= ZMIN) !== (b.z >= ZMIN)) out.push(corta(a, b)); } ctx.beginPath(); out.forEach((w, i) => { const q = cam.p(w.x, 0, w.z); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.closePath(); };
      const linea = (pts) => { ctx.beginPath(); for (let i = 0; i < pts.length - 1; i++) { let a = aMundo(pts[i][0], pts[i][1]), b = aMundo(pts[i + 1][0], pts[i + 1][1]); if (a.z < ZMIN && b.z < ZMIN) continue; if (a.z < ZMIN) a = corta(a, b); else if (b.z < ZMIN) b = corta(a, b); const qa = cam.p(a.x, 0, a.z), qb = cam.p(b.x, 0, b.z); ctx.moveTo(qa.x, qa.y); ctx.lineTo(qb.x, qb.y); } ctx.stroke(); };
      // un texto pintado en el piso: se dibuja en metros, acostado sobre la cancha
      const calco = (t, x, dz, alto, color) => { const o = C(x, 0, dz), ex = C(x + 1, 0, dz), ez = C(x, 0, dz - 1); ctx.save(); ctx.transform((ex.x - o.x) / 100, (ex.y - o.y) / 100, (ez.x - o.x) / 100, (ez.y - o.y) / 100, o.x, o.y); texto(ctx, t, 0, 0, alto * 100, color, 800); ctx.restore(); };

      // ── el estadio: a oscuras, con la tribuna detrás del aro y el cartel al pie ──
      ctx.fillStyle = '#0E0C13'; ctx.fillRect(0, 0, W, H);
      { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#17131C'); g.addColorStop(1, '#241C1E'); ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, cam.hz), W, H); }
      const Z_TRIB = ARO.z + 7.4;
      tribuna3D(cam, S.t, { euforia: S.racha >= 3 ? 0.35 : 0 }, Z_TRIB, false, { FILAS: 15, SUBE: 0.62, ATRAS: 0.72, X0: -30, X1: 30, valla: '#211C29', fila: ['#2A2434', '#262030'], escalon: '#1A1622', techo: '#4A405A', paleta: ['#3A3448', '#443C52', '#6A5A3A', '#302A3E', '#6E6878', '#5A3A32', '#3A3448', '#3C4A6A', '#2E4A3E', '#2A2438', '#78726A', '#3E3028'] });
      { const pie = cam.p(0, 1.1, Z_TRIB).y, techo = cam.p(0, 1.1 + 15 * 0.62, Z_TRIB + 15 * 0.72).y; velo(ctx, pie, Math.min(pie - 40, techo), 'rgba(10,8,16,A)', 0.25, 0.78); }
      { const zc = Z_TRIB - 0.1; for (let x = -24; x < 24; x += 6) { const a = cam.p(x, 0, zc), b = cam.p(x + 6, 0, zc), c = cam.p(x + 6, 0.85, zc), d = cam.p(x, 0.85, zc); poli([a, b, c, d], (x / 6) % 2 ? '#14110F' : '#1D1917'); const m = cam.p(x + 3, 0.42, zc); if (m.x > -60 && m.x < W + 60) texto(ctx, 'MANO A MANO', m.x, m.y, Math.max(3, 0.3 * m.k), (x / 6) % 2 ? '#DFF140' : 'rgba(255,255,255,.75)', 800); } }

      // ── la cancha: el parquet con sus tablas, la luz que cae sobre la llave, la pintura y las líneas ──
      const FONDO = 1.2, ORILLA = 3.6;                                    // la línea de fondo y hasta dónde llega la madera
      const madera = [[-8.4, ORILLA], [8.4, ORILLA], [8.4, -22], [-8.4, -22]];
      camino(madera); { const g = ctx.createLinearGradient(0, C(0, 0, ORILLA).y, 0, H); g.addColorStop(0, '#B07A42'); g.addColorStop(0.5, '#C48E52'); g.addColorStop(1, '#CF9A5E'); ctx.fillStyle = g; ctx.fill(); }
      ctx.save(); camino(madera); ctx.clip();
      for (let x = -8.4; x < 8.4; x += 0.8) { if (hash(Math.round(x * 10) + 40) < 0.5) { camino([[x, ORILLA], [x + 0.8, ORILLA], [x + 0.8, -22], [x, -22]]); ctx.fillStyle = 'rgba(255,232,196,.06)'; ctx.fill(); } }
      ctx.strokeStyle = 'rgba(74,38,10,.2)'; ctx.lineWidth = 1; for (let x = -8.4; x <= 8.41; x += 0.4) linea([[x, ORILLA], [x, -22]]);
      { const q = C(0, 0, -2.6), rad = Math.max(120, 6.5 * q.k); const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, rad); g.addColorStop(0, 'rgba(255,238,206,.30)'); g.addColorStop(0.5, 'rgba(255,238,206,.10)'); g.addColorStop(1, 'rgba(255,238,206,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
      // la llave pintada, con la marca adentro
      camino([[-2.1, FONDO], [2.1, FONDO], [2.1, -3.7], [-2.1, -3.7]]); ctx.fillStyle = 'rgba(176,74,22,.78)'; ctx.fill();
      calco('MANO A MANO', 0, -2.4, 0.3, 'rgba(255,255,255,.3)');
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2 * (1 + 0.5 * u); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      linea([[-6.3, -22], [-6.3, FONDO], [6.3, FONDO], [6.3, -22]]);                                              // las laterales y el fondo
      linea([[-2.1, FONDO], [-2.1, -3.7], [2.1, -3.7], [2.1, FONDO]]);                                         // la llave
      { const c = []; for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.12) c.push([Math.cos(a) * 1.55, -3.7 - Math.sin(a) * 1.55]); linea(c); }   // el círculo del tiro libre
      { const c = [[-1.1, 0.4]]; for (let a = -Math.PI / 2; a <= Math.PI / 2 + 0.01; a += 0.12) c.push([Math.sin(a) * 1.1, -Math.cos(a) * 1.1]); c.push([1.1, 0.4]); linea(c); }   // la zona debajo del aro
      { const c = [[-5.6, FONDO]]; const a0 = Math.asin(5.6 / 6.05); for (let a = -a0; a <= a0 + 0.001; a += 0.04) c.push([Math.sin(a) * 6.05, -Math.cos(a) * 6.05]); c.push([5.6, FONDO]); linea(c); }   // la línea de tres
      ctx.restore();

      // ── las sombras al pie: el soporte, el tablero y el anillo. Dicen dónde está parado el aro. ──
      poli([C(-0.66, 0, 2.2), C(0.66, 0, 2.2), C(0.66, 0, 3.3), C(-0.66, 0, 3.3)], 'rgba(0,0,0,.28)');
      poli([C(-0.95, 0, 0.28), C(0.95, 0, 0.28), C(0.95, 0, 0.52), C(-0.95, 0, 0.52)], 'rgba(0,0,0,.2)');
      { ctx.beginPath(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; const q = cam.p(Math.cos(a) * 0.3, 0, ARO.z + Math.sin(a) * 0.3); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fill(); }

      // ── el soporte: la base acolchada detrás de la línea de fondo y el brazo que trae el tablero hacia la cancha ──
      { const x0 = -0.5, x1 = 0.5, d0 = 2.35, d1 = 3.15, h = 1.15;
        const lado = sg > 0 ? x0 : x1;                                    // el costado que se ve depende de dónde está parada la cámara
        if (Math.abs(sg) > 0.02) poli([C(lado, 0, d0), C(lado, 0, d1), C(lado, h, d1), C(lado, h, d0)], '#1B1D24');
        poli([C(x0, 0, d0), C(x1, 0, d0), C(x1, h, d0), C(x0, h, d0)], '#272A33');
        poli([C(x0, h, d0), C(x1, h, d0), C(x1, h, d1), C(x0, h, d1)], '#353944');
        poli([C(x0, h - 0.3, d0), C(x1, h - 0.3, d0), C(x1, h - 0.22, d0), C(x0, h - 0.22, d0)], 'rgba(255,255,255,.16)');
        const brazo = (pts, ancho, color) => { ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((w, i) => { const q = C(w[0], w[1], w[2]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.lineWidth = Math.max(2, ancho * C(0, 3, 1.6).k); ctx.stroke(); };
        brazo([[0, h, 2.9], [0, 2.75, 2.55], [0, 3.42, 0.5]], 0.22, '#23252D'); brazo([[0, 2.0, 2.78], [0, 3.08, 0.52]], 0.1, '#23252D');
        brazo([[-0.03, h, 2.9], [-0.03, 2.75, 2.55], [-0.03, 3.42, 0.5]], 0.05, '#4A4E5B'); }

      const p = S.pelota; const pp = cam.p(p.x, p.y, p.z); const r = Math.max(3.5, p.r * pp.k);
      const fuego = S.racha >= 3;
      // la pelota y su sombra en el piso: la sombra corre por la cancha hacia la del aro, y ahí se lee la distancia
      const dibujarPelota = () => {
        const sp = cam.p(p.x, 0, p.z), rs = Math.max(2.5, p.r * 1.15 * sp.k), chata = clamp(cam.alt / Math.hypot(cam.alt, p.z - cam.z0), 0.2, 0.9);
        ctx.save(); ctx.globalAlpha = 0.42 * (1 - clamp(p.y / 9, 0, 0.55)); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(sp.x, sp.y, rs, rs * chata, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        if (S.fase === 'vuelo') estela(ctx, cam, S.estela, p.r, fuego);
        pelotaBasquet(ctx, pp.x, pp.y, r, p.rot, fuego || p.dorada);
        if (p.dorada) { ctx.save(); ctx.strokeStyle = '#FFD23F'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pp.x, pp.y, r + 2, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      };
      // dónde va la pelota en el orden del dibujo: detrás del tablero, entre el tablero y el aro, adentro del aro
      // (entre la mitad de atrás y la de adelante del anillo) o delante de todo
      const zr = p.z - ARO.z, fondoPelota = -p.x * sg + zr * cg;
      const lugar = fondoPelota > 0.46 ? 0 : zr > ARO.r + p.r * 0.6 ? 1 : zr > -(ARO.r + p.r * 0.6) ? 2 : 3;
      if (lugar === 0) dibujarPelota();

      // ── el tablero: el canto de arriba (se ve porque la cámara está alta), el vidrio, el marco y el cuadrado ──
      { const T = ARO.tablero, a = T.ancho / 2, y0 = T.abajo, y1 = T.abajo + T.alto, d = 0.4, g = 0.07;
        const T1 = C(-a, y0, d), T2 = C(a, y0, d), T3 = C(a, y1, d), T4 = C(-a, y1, d);
        poli([T4, T3, C(a, y1, d + g), C(-a, y1, d + g)], '#AEB4C0');
        { const lx = sg > 0 ? -a : a; if (Math.abs(sg) > 0.02) poli([C(lx, y0, d), C(lx, y1, d), C(lx, y1, d + g), C(lx, y0, d + g)], '#8D93A0'); }
        const vidrio = ctx.createLinearGradient(T4.x, T4.y, T2.x, T2.y); vidrio.addColorStop(0, 'rgba(226,236,248,.34)'); vidrio.addColorStop(0.45, 'rgba(226,236,248,.13)'); vidrio.addColorStop(1, 'rgba(226,236,248,.26)');
        poli([T1, T2, T3, T4], vidrio);
        ctx.save(); ctx.strokeStyle = '#F4F6FA'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.6, 0.045 * T1.k); ctx.beginPath(); ctx.moveTo(T1.x, T1.y); ctx.lineTo(T2.x, T2.y); ctx.lineTo(T3.x, T3.y); ctx.lineTo(T4.x, T4.y); ctx.closePath(); ctx.stroke();
        const r1 = C(-0.3, ARO.y, d), r2 = C(0.3, ARO.y, d), r3 = C(0.3, ARO.y + 0.45, d), r4 = C(-0.3, ARO.y + 0.45, d); ctx.lineWidth = Math.max(1.2, 0.035 * T1.k); ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.lineTo(r3.x, r3.y); ctx.lineTo(r4.x, r4.y); ctx.closePath(); ctx.stroke(); ctx.restore();
        poli([T1, T2, C(a, y0 + 0.07, d), C(-a, y0 + 0.07, d)], '#22242B'); }
      if (lugar === 1) dibujarPelota();

      // ── el aro: el cuello que lo cuelga del tablero, la red (primero los hilos de atrás) y el anillo en dos mitades ──
      const ac = cam.p(0, ARO.y, ARO.z); const grosor = Math.max(2.2, 0.05 * ac.k);
      const hamaca = S.red ? Math.sin(S.red.k * Math.PI) : 0, vaiven = S.red ? Math.sin(S.red.k * Math.PI * 3) * (1 - S.red.k) * 0.05 : 0;
      const anillo = (a, rad, y, dx) => cam.p(Math.cos(a) * rad + (dx || 0), y, ARO.z + Math.sin(a) * rad);
      const N = 12, LARGO = 0.42 + 0.14 * hamaca;
      const hilos = (atras) => { ctx.save(); ctx.strokeStyle = atras ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.92)'; ctx.lineWidth = Math.max(1, 0.012 * ac.k); ctx.lineJoin = 'round'; ctx.beginPath();
        for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * Math.PI * 2; if ((Math.sin(a) > 0) !== atras) continue;
          for (const s of [-1, 1]) { const q0 = anillo(a, ARO.r, ARO.y), q1 = anillo(a + s * 0.26, ARO.r * 0.8, ARO.y - LARGO * 0.45, vaiven * 0.5), q2 = anillo(a, ARO.r * (0.58 - 0.12 * hamaca), ARO.y - LARGO, vaiven); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); } }
        ctx.stroke(); ctx.restore(); };
      const mitad = (atras) => { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const a0 = atras ? 0 : Math.PI; const traza = () => { ctx.beginPath(); for (let i = 0; i <= 14; i++) { const q = anillo(a0 + (i / 14) * Math.PI, ARO.r, ARO.y); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } ctx.stroke(); };
        ctx.strokeStyle = atras ? '#8E3608' : '#B8430A'; ctx.lineWidth = grosor + 1.4; traza(); ctx.strokeStyle = atras ? '#D2591A' : '#FF7A21'; ctx.lineWidth = grosor; traza();
        if (!atras) { ctx.strokeStyle = 'rgba(255,214,170,.7)'; ctx.lineWidth = Math.max(0.8, grosor * 0.28); ctx.beginPath(); for (let i = 3; i <= 11; i++) { const q = anillo(a0 + (i / 14) * Math.PI, ARO.r, ARO.y + 0.012); if (i > 3) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } ctx.stroke(); }
        ctx.restore(); };
      poli([C(-0.09, ARO.y, 0.4), C(0.09, ARO.y, 0.4), C(0.06, ARO.y, 0.2), C(-0.06, ARO.y, 0.2)], '#D2591A');
      poli([C(0, ARO.y, 0.4), C(0, ARO.y - 0.16, 0.4), C(0, ARO.y, 0.21)], '#8E3608');
      hilos(true); mitad(true);
      if (lugar === 2) dibujarPelota();
      hilos(false); mitad(false);
      if (lugar === 3) dibujarPelota();
      // mi tirador, de espaldas: tiene la pelota arriba de la cabeza; al soltar estira los brazos y salta
      { const b = S.brazo || 0, salto = S.fase === 'vuelo' ? Math.sin(clamp(S.t / 0.5, 0, 1) * Math.PI) * 0.16 : 0, arr = -Math.PI / 2;
        figura(cam, { x: 0, y: 0.85 + salto + 0.06 * b, z: 1.22, brazos: [lerp(arr - 0.25, arr - 0.1, b), lerp(arr + 0.25, arr + 0.07, b)], codos: [lerp(1.0, 0.08, b), lerp(-1.0, -0.3, b)], piernas: [Math.PI / 2 + 0.12, Math.PI / 2 - 0.12], rodillas: [-0.1, 0.1], inclinacion: 0 }, COL_MIO, 0.92); }
      if (S.flash > 0) { ctx.save(); ctx.globalAlpha = 0.16 * S.flash; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }

      // la mira: dónde cae la pelota a la altura del aro (un anillo acostado, del tamaño de la pelota) y el medidor de fuerza
      if (S.apunte && S.fase === 'listo') {
        const ap = S.apunte; const col = ap.justo ? '#3ED17A' : '#FF6B5B'; ctx.save();
        if (ap.cae) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; const q = cam.p(ap.cae.x + Math.cos(a) * 0.17, ARO.y, ap.cae.z + Math.sin(a) * 0.17); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } ctx.closePath(); ctx.stroke(); const q = cam.p(ap.cae.x, ARO.y, ap.cae.z); if (ap.rotulo) { ctx.font = '700 11px Poppins, system-ui, sans-serif'; const w = Math.ceil(ctx.measureText(ap.rotulo).width) + 14; placa(ctx, q.x - w / 2, q.y - 30, w, 18, 5, 0.8); texto(ctx, ap.rotulo, q.x, q.y - 20.5, 11, col, 700); } }
        // el medidor, a la derecha: corto abajo, largo arriba, la franja verde en el medio
        const x = W - 26, y0 = 420, y1 = 210; const yDe = (f) => lerp(y0, y1, (f - 0.5) / 0.8);
        placa(ctx, x - 9, y1 - 26, 18, y0 - y1 + 52, 7, 0.78);
        ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.beginPath(); ctx.roundRect(x - 2.5, y1, 5, y0 - y1, 2.5); ctx.fill();
        ctx.fillStyle = 'rgba(62,209,122,.35)'; ctx.beginPath(); ctx.roundRect(x - 2.5, yDe(FRANJA.hi2), 5, yDe(FRANJA.lo2) - yDe(FRANJA.hi2), 2.5); ctx.fill();
        ctx.fillStyle = '#3ED17A'; ctx.beginPath(); ctx.roundRect(x - 2.5, yDe(FRANJA.hi), 5, Math.max(3, yDe(FRANJA.lo) - yDe(FRANJA.hi)), 2.5); ctx.fill();
        const yn = yDe(clamp(ap.fuerza, 0.5, 1.3)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(x - 7, yn - 2, 14, 4, 2); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 17, yn); ctx.lineTo(x - 10, yn - 4.5); ctx.lineTo(x - 10, yn + 4.5); ctx.closePath(); ctx.fill();
        texto(ctx, 'largo', x, y1 - 14, 8.5, 'rgba(255,255,255,.72)', 600); texto(ctx, 'corto', x, y0 + 14, 8.5, 'rgba(255,255,255,.72)', 600);
        ctx.restore();
      }
      vineta(ctx, 0.3);
      if (!S.apunte && (S.fase === 'guia' || (S.fase === 'listo' && S.tiros === 0))) flechaGuia(ctx, pp.x, pp.y - r - 6, S.t);
      const seg = Math.ceil(S.tiempo);
      hud(ctx, 'TÚ ' + S.puntos, seg + ' s', S.fase === 'guia' ? 'Desliza hacia arriba para tirar' : S.fase === 'listo' ? (S.apunte ? (S.apunte.justo ? 'Suelta: va adentro' : S.apunte.rotulo === 'corto' ? 'Más largo el gesto' : S.apunte.rotulo === 'largo' ? 'Más corto el gesto' : 'Más derecho') : PUESTOS[S.puesto].n + (dorada() ? ' · la dorada vale doble' : '')) : '', seg <= 10 ? '#FF6B5B' : '#E8731C');
      if (S.fase !== 'final') { const t = nombreRival.toUpperCase() + ' ' + S.rival; ctx.save(); ctx.font = '700 11px Poppins, system-ui, sans-serif'; const w = Math.ceil(ctx.measureText(t).width) + 20; placa(ctx, W / 2 - w / 2, 16, w, 24, 6, 0.7); texto(ctx, t, W / 2, 28.5, 11, 'rgba(255,255,255,.86)', 700); ctx.restore(); }
      // las cinco pelotas del puesto: las tiradas, la que viene, y la dorada al final
      ctx.save(); for (let i = 0; i < POR_PUESTO; i++) { const cx = 17 + i * 14; ctx.beginPath(); ctx.arc(cx, 60, 5, 0, Math.PI * 2); ctx.fillStyle = i < S.enPuesto ? 'rgba(255,255,255,.3)' : i === POR_PUESTO - 1 ? '#FFD23F' : '#F0862E'; ctx.fill(); if (i === S.enPuesto) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); } } ctx.restore();
      if (S.racha >= 2) texto(ctx, (fuego ? 'en llamas · ' : '') + 'racha ' + S.racha, W - 14, 60, 11, '#FFB36B', 700, 'right');
      if (seg <= 10 && S.fase !== 'final' && S.fase !== 'guia') { ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(S.t * 10); texto(ctx, String(seg), W / 2, 84, 34, '#FF6B5B', 800); ctx.restore(); }
      if (S.confeti != null) confeti(ctx, S.t - S.confeti, ['#FFD23F', '#F0862E', '#fff']);
      if (S.mensaje) cartel(ctx, S.mensaje.t, S.mensaje.sub, S.mensaje.color, S.mensaje.k);
      if (S.fase === 'final') { const f = S.fin; const m = marcaDe('triples'); pantallaFinal(ctx, { k: S.t, titulo: f.puntos > f.rival ? (f.puntos >= 45 ? '¡EN LLAMAS!' : '¡LE GANASTE!') : f.puntos === f.rival ? 'EMPATE' : 'GANÓ EL MODELO', color: f.puntos > f.rival ? (f.puntos >= 45 ? '#FFD23F' : '#3ED17A') : f.puntos === f.rival ? '#E8E337' : '#FF6B5B', grande: f.puntos + ' – ' + f.rival, detalle: 'tú · ' + nombreRival + ' · ' + f.tiros + ' tiros · mejor racha ' + f.racha, marca: m ? m.puntos + ' pts' : null, nueva: f.nueva, reto: retoFinal('triples', f) }); }
      ctx.restore();
    }
    return { avanzar, dibujar, soltar, mover, estado: S, reiniciar };
  }

  /* ═══════════════════════════════ montar / desmontar ═══════════════════════════════ */
  const JUEGOS = { penales: Penales, libre: TiroLibre, triples: Triples };
  const FICHA = {
    penales: { titulo: 'Penales', sub: 'Cinco y cinco contra el arquero del modelo, y muerte súbita si empatan. Arrastra la pelota hasta donde quieres que entre y suelta: la mira te muestra el punto. Rápido es fuerte; lento es puntería. Ojo al amago del arquero. Cuando patea él, toca hacia dónde te tiras.' },
    libre: { titulo: 'Tiro libre', sub: 'Cinco tiros contra los cinco del modelo, cada uno desde un lugar distinto: el arco queda corrido y la barrera tapa el palo cercano. Arrastra hasta el arco y curva el dedo: la pelota dobla por el costado de la barrera. La mira te muestra por dónde pasa. A la escuadra vale el aplauso.' },
    triples: { titulo: 'Triples', sub: 'Sesenta segundos contra el minuto del modelo, cinco pelotas por puesto alrededor del aro. Desliza hacia arriba: el largo del gesto es la fuerza, y la mira te dice si va corto o largo. Tres puntos cada uno; la dorada de cada puesto vale seis, y con tres seguidos la pelota se prende fuego.' },
  };
  function montar(el, juego, opciones) {
    desmontar(); O = opciones || {}; RAIZ = el;
    if (!JUEGOS[juego]) juego = 'penales';
    // la semilla de la tanda: la del reto si llegó uno para este juego; si no, una nueva
    RETO = O.reto && O.reto.juego === juego && !O.azar ? O.reto : null; TANDA++;
    SEM = O.azar ? null : (RETO ? RETO.semilla >>> 0 : nuevaSemilla()); RNG = null;
    const f = FICHA[juego];
    el.innerHTML = `<div class="mam-juego"><div class="mam-seccion"><span>${esc(f.titulo)}</span><small>gratis siempre</small></div>
      ${RETO || marcaDe(juego) ? `<details class="mam-como"><summary>Cómo se juega</summary><p class="mam-nota">${esc(f.sub)}</p></details>` : `<p class="mam-nota">${esc(f.sub)}</p>`}
      <div class="mam-reto" data-reto hidden></div>
      <div class="mam-cancha-caja"><canvas class="mam-cancha" aria-label="${esc(f.titulo)}: desliza para jugar"></canvas></div>
      <div class="mam-fila" style="justify-content:space-between"><button type="button" class="mam-boton secundario chico" data-juego-otra>Otra vez</button><button type="button" class="mam-boton secundario chico" data-juego-sonido aria-pressed="${Sonido.activo() ? 'true' : 'false'}">${Sonido.activo() ? 'Sonido: sí' : 'Sonido: no'}</button></div>
      <button type="button" class="mam-boton secundario mam-retar" data-juego-retar>Retar a un amigo</button>
      <p class="mam-nota mam-retar-nota" data-juego-retar-nota role="status"></p></div>`;
    CV = el.querySelector('canvas'); CTX = prepararLienzo(CV);
    G = JUEGOS[juego](); G.nombre = juego;
    gesto = Gesto(CV, (g) => { if (G) G.soltar(g); }, (g) => { if (G && G.mover) G.mover(g); });
    CV.tabIndex = 0;
    CV.addEventListener('keydown', (ev) => { if (!G) return; if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); G.soltar({ toque: true, x: BOT_OTRA.x + BOT_OTRA.w / 2, y: BOT_OTRA.y + BOT_OTRA.h / 2, largo: 0, dx: 0, dy: 0, vel: 0, comba: 0, angulo: 0 }); } });
    el.querySelector('[data-juego-otra]').addEventListener('click', () => { if (G) G.reiniciar(); });
    const bs = el.querySelector('[data-juego-sonido]'); bs.addEventListener('click', () => { const on = Sonido.alternar(); bs.textContent = on ? 'Sonido: sí' : 'Sonido: no'; bs.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    // ── el reto: el cartel de arriba, el botón de abajo, y cómo cambian cuando la tanda termina o se empieza otra ──
    const cartelR = el.querySelector('[data-reto]'), botonR = el.querySelector('[data-juego-retar]'), notaR = el.querySelector('[data-juego-retar-nota]');
    const hito = (n) => { try { O.hito && O.hito(n); } catch (e) {} };
    let visto = null;
    const refrescar = () => {
      if (!G) return; const fin = G.estado.fase === 'final' ? G.estado.fin : null; const clave = TANDA + ':' + (fin ? 1 : 0); if (clave === visto) return; const antes = visto; visto = clave;
      if (antes != null) notaR.textContent = '';
      if (RETO) {
        const q = quienReta(), v = veredicto(juego, fin);
        cartelR.hidden = false; cartelR.className = 'mam-reto' + (v == null ? '' : v > 0 ? ' gane' : v < 0 ? ' perdi' : '');
        cartelR.innerHTML = v == null ? `<b>Reto de ${esc(q)}</b><span>Hizo ${esc(textoReto(juego, RETO.r))} en esta misma tanda. Te toca.</span>`
          : `<b>${v > 0 ? '¡Superaste a ' + esc(q) + '!' : v === 0 ? 'Empate con ' + esc(q) : 'Quedó arriba ' + esc(q)}</b><span>Tú ${esc(textoReto(juego, resultadoDe(juego, fin)))} · ${esc(q)} ${esc(textoReto(juego, RETO.r))}</span>`;
        if (fin) hito('retojugo');
      } else { cartelR.hidden = true; cartelR.innerHTML = ''; }
      botonR.classList.toggle('secundario', !fin); botonR.classList.toggle('listo', !!fin);
      botonR.textContent = fin ? (RETO ? 'Mandarle tu resultado a ' + quienReta() : 'Retar a un amigo con esta tanda') : 'Retar a un amigo';
      if (fin) hito('jugo');
    };
    G.refrescar = refrescar; refrescar();
    if (RETO) hito('retoabrio');
    const retar = () => {
      if (!G) return; const fin = G.estado.fase === 'final' ? G.estado.fin : null;
      if (!fin || SEM == null) { notaR.textContent = 'Termina la tanda y reta a un amigo con tu resultado: juega exactamente la misma.'; return; }
      const r = resultadoDe(juego, fin), de = apodoLimpio(O.apodo ? O.apodo() : '');
      const url = String(O.base || 'https://armael11.com/app/') + hashReto(juego, SEM, r, de);
      const texto = RETO ? `Jugué tu reto de ${NOMBRE_RETO[juego]} en Mano a mano: hice ${textoReto(juego, r)} y tú ${textoReto(juego, RETO.r)}. ¿Revancha? Es la misma tanda.`
        : `Te reto a ${NOMBRE_RETO[juego]} de Mano a mano: hice ${textoReto(juego, r)}. Es la misma tanda para los dos, a ver si me superas.`;
      hito('retoenvio');
      const copiar = () => { try { return raiz.navigator.clipboard.writeText(texto + ' ' + url).then(() => true, () => false); } catch (e) { return Promise.resolve(false); } };
      Promise.resolve(O.compartir ? O.compartir(texto, url) : false).then((ok) => ok || copiar().then((si) => { notaR.textContent = si ? 'Link copiado: pégalo en el chat de tu amigo.' : 'Copia este link y mándaselo: ' + url; })).catch(() => {});
    };
    botonR.addEventListener('click', retar); G.retar = retar;
    loop();
    return G;
  }
  function desmontar() { parar(); G = null; CV = null; CTX = null; gesto = null; Sonido.murmurar(false); if (RAIZ) { RAIZ.innerHTML = ''; RAIZ = null; } }
  raiz.mamJuegos = { montar, desmontar, FICHA, leerReto, hashReto, _estado: () => G, _soltar: (g) => G && G.soltar(g), _W: W, _H: H, _sonido: Sonido,
    _semilla: () => SEM, _reto: () => RETO,
    // sin pantalla (simulador y pruebas): con `azar` propio juega como siempre; con `semilla`, la tanda de esa semilla
    _crear: (juego, opciones) => { O = opciones || {}; RETO = null; TANDA++; SEM = O.azar ? null : (O.semilla != null ? O.semilla >>> 0 : nuevaSemilla()); RNG = null; return (JUEGOS[juego] || Penales)(); }, _destino: destinoReal };
})(typeof window !== 'undefined' ? window : globalThis);

// mam.js — el cascarón de Mano a mano. Script clásico, sin bundler.
// Arriba el deporte (Fútbol · Tenis · NBA), abajo la función (Partidos · Jugá · Desafíos · Cuenta). Cada deporte
// es la web de siempre (Armá el 11, Sacá vos, el Quinteto) empaquetada adentro de un marco, en "modo app"
// (?mam=1): sin cabecera, sin pie, sin su propio panel de cuenta. Como los tres marcos y este cascarón viven en el
// mismo origen (capacitor://localhost), comparten localStorage: una sola sesión (tste.sesion) para todo.
//
// Lo que habla con los marcos (postMessage):
//   cascarón → marco   { mam: 'ir', a: 'partidos' | 'juga' }        cambiá de pestaña adentro
//   marco → cascarón   { mam: 'listo' }                              ya cargué y tengo los datos
//                      { mam: 'pase', deporte }                      el usuario tocó algo premium: mostrá los planes
//                      { mam: 'cuenta' }                             el usuario quiere entrar / ver su cuenta
//                      { mam: 'vibrar', tipo } · { mam: 'compartir', texto, url } · { mam: 'abrir', url }
(function (raiz) {
  'use strict';
  const S = () => raiz.MAM_SITIO || {};
  const CU = () => raiz.mamCuentas, N = () => raiz.mamNativo, T = () => raiz.mamTienda, D = () => raiz.mamDesafios;
  const DEPORTES = ['futbol', 'tenis', 'nba'];
  const NOMBRE = { futbol: 'Fútbol', tenis: 'Tenis', nba: 'NBA' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const guardar = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const leer = (k, def) => { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } };

  // ── el estado ──
  let deportes = leer('mam.deportes', null);          // los que sigue (orden de las solapas)
  let deporte = leer('mam.deporte', null);            // el que está mirando
  let pestana = 'hoy';   // 2/12: la app abre siempre en Hoy (el modelo hoy + el desafío abierto para todos); un link puede llevar a otra       // hoy | partidos | juga | desafios | cuenta
  const marcos = {};                                   // deporte → { el, cargado, listo }
  let deportePendiente = null;                        // un #futbol / #tenis / #nba (los anuncios del modelo llevan acá)
  const deporteDe = (h) => (/^#(futbol|tenis|nba)\b/.exec(h || '') || [])[1] || null;
  let desafioPendiente = null;                         // un #desafio=CODIGO que llegó antes de estar listos
  let planPendiente = null;                            // el deporte cuyo plan hay que resaltar en Cuenta
  let RETO = null;                                     // un #reto=… que llegó por un link: la tanda de un amigo, para jugarla igual (11/11)
  const H = () => raiz.mamHitos; const hito = (n) => { try { H() && H().hito(n); } catch (e) {} };

  // ── la piel (27/10): noche (la de las historias y el reel), día (papel), o la del teléfono. Los marcos la siguen. ──
  let tema = leer('mam.tema', 'noche'); if (tema !== 'dia' && tema !== 'auto') tema = 'noche';
  const temaReal = () => tema === 'auto' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'dia' : 'noche') : tema;
  function aplicarTema() {
    document.documentElement.setAttribute('data-tema', tema);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', temaReal() === 'dia' ? '#F6F1EA' : '#14110F');
    for (const d of DEPORTES) decirle(d, { mam: 'tema', tema: temaReal() });
  }
  function ponerTema(t) { tema = t === 'dia' || t === 'auto' ? t : 'noche'; guardar('mam.tema', tema); aplicarTema(); }
  try { window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (tema === 'auto') aplicarTema(); }); } catch (e) {}

  // ── los marcos ──
  function srcDe(d) {
    const base = (S().apps || {})[d] || ''; if (!base) return '';
    return base + (base.includes('?') ? '&' : '?') + 'mam=1';
  }
  function marco(d) {
    if (marcos[d]) return marcos[d];
    const el = $('mam-' + d); if (!el) return null;
    const m = { el, cargado: false, listo: false, esperando: [] };
    el.addEventListener('load', () => { m.cargado = true; });
    marcos[d] = m; return m;
  }
  function cargar(d) {
    const m = marco(d); if (!m || m.el.src) return m;
    m.el.src = srcDe(d);
    return m;
  }
  function ventana(d) { const m = marcos[d]; try { return m && m.el.contentWindow; } catch (e) { return null; } }
  function decirle(d, msj) { const w = ventana(d); if (!w) return; try { w.postMessage(msj, '*'); } catch (e) {} }
  function recargar(d) { const w = ventana(d); if (!w) return; try { w.location.reload(); } catch (e) { const m = marcos[d]; if (m) { m.el.src = ''; m.el.src = srcDe(d); } } }
  function recargarTodos() { for (const d of DEPORTES) if (marcos[d] && marcos[d].el.src) recargar(d); }
  // se cargan todos (los datos de los tres hacen falta para armar un desafío), pero primero el que se está mirando
  function cargarTodos() {
    cargar(deporte);
    setTimeout(() => { for (const d of DEPORTES) if (d !== deporte) cargar(d); }, 1200);
  }
  // los marcos avisan 'listo'; si un marco viejo no avisa, con el load alcanza
  function listo(d) { const m = marcos[d]; return !!(m && (m.listo || m.cargado)); }
  function cuandoEsteListo(d, fn) {
    const m = marco(d); if (!m) return fn();
    if (listo(d)) return fn();
    m.esperando.push(fn);
    setTimeout(() => { const i = m.esperando.indexOf(fn); if (i >= 0) { m.esperando.splice(i, 1); fn(); } }, 6000);
  }

  // ── pintar ──
  function pintarDeportes() {
    const nav = $('mam-deportes');
    nav.querySelectorAll('[data-deporte]').forEach((b) => {
      const d = b.dataset.deporte;
      b.hidden = !(deportes || DEPORTES).includes(d);
      b.setAttribute('aria-selected', d === deporte ? 'true' : 'false');
    });
    document.documentElement.dataset.deporte = deporte || '';
    nav.hidden = (pestana === 'hoy' || pestana === 'desafios' || pestana === 'cuenta');
  }
  function pintarBarra() {
    $('mam-barra').querySelectorAll('[data-pestana]').forEach((b) => b.setAttribute('aria-selected', b.dataset.pestana === pestana ? 'true' : 'false'));
  }
  // Jugá: tenis juega adentro de su web (el saque); fútbol y NBA tienen sus juegos en el cascarón (juegos.js),
  // y fútbol además puede ir al fantasy de su web.
  let JUGA = leer('mam.juga', { futbol: 'penales', nba: 'triples' });
  const JUEGOS_DE = { futbol: [['penales', 'Penales'], ['libre', 'Tiro libre'], ['fantasy', 'Fantasy']], nba: [['triples', 'Triples']] };
  function jugaEnMarco() { return pestana === 'juga' && (deporte === 'tenis' || (JUGA[deporte] || '') === 'fantasy'); }
  function pintarJuga() {
    const el = $('mam-juga'); const lista = JUEGOS_DE[deporte] || []; const sel = JUGA[deporte] || (lista[0] && lista[0][0]);
    el.innerHTML = `<div class="mam-chips" data-juegos>${lista.map(([k, n]) => `<button type="button" data-j="${k}" aria-pressed="${k === sel ? 'true' : 'false'}">${n}</button>`).join('')}</div><div data-juego></div>`;
    el.querySelectorAll('[data-j]').forEach((b) => b.addEventListener('click', () => { JUGA[deporte] = b.dataset.j; guardar('mam.juga', JUGA); RETO = null; mostrar(); }));
    // 11/11: retar a un amigo. El link va a la app web (se juega sin instalar nada) y lleva la tanda; si llegó uno, se juega esa.
    if (raiz.mamJuegos && sel && sel !== 'fantasy') raiz.mamJuegos.montar(el.querySelector('[data-juego]'), sel, { vibrar: (t) => N() && N().vibrar(t),
      compartir: (t, url) => (N() ? N().compartir(t, url || (S().tiendas || {}).play || '', 'Mano a mano') : false), base: S().web || 'https://armael11.com/app/',
      apodo: () => { try { const p = CU().perfil(); return p ? p.usuario : ''; } catch (e) { return ''; } }, hito,
      reto: RETO && RETO.juego === sel ? RETO : null, alTerminar: () => { RETO = null; }, rival: { nombre: 'el modelo' }, momento });
  }
  function mostrar() {
    pintarDeportes(); pintarBarra();
    const enMarco = pestana === 'partidos' || jugaEnMarco();
    const juegoPropio = pestana === 'juga' && !jugaEnMarco();
    if (!juegoPropio && raiz.mamJuegos) raiz.mamJuegos.desmontar();
    $('mam-marcos').hidden = !enMarco;
    for (const d of DEPORTES) { const el = $('mam-' + d); if (el) el.hidden = !(enMarco && d === deporte); }
    $('mam-juga').hidden = !juegoPropio;
    $('mam-hoy').hidden = pestana !== 'hoy';
    $('mam-desafios').hidden = pestana !== 'desafios';
    $('mam-cuenta').hidden = pestana !== 'cuenta';
    if (juegoPropio) pintarJuga();
    if (enMarco) { cargar(deporte); cuandoEsteListo(deporte, () => decirle(deporte, { mam: 'ir', a: pestana })); }
    if (pestana === 'hoy') D().pintarHoy(contexto(true));
    if (pestana === 'desafios') D().pintar(contexto());
    if (pestana === 'cuenta') pintarCuenta();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  // sinVibrar: cuando lo manda un link o el arranque, no un toque (el teléfono no vibra si nadie tocó nada)
  function ir(p, d, sinVibrar) {
    if (d && DEPORTES.includes(d)) { deporte = d; guardar('mam.deporte', d); if (deportes && !deportes.includes(d)) { deportes.push(d); guardar('mam.deportes', deportes); } }
    if (p) { pestana = p; guardar('mam.pestana', p); }
    mostrar();
    if (!sinVibrar) N() && N().vibrar('toque');
  }

  // ── la reseña: después de un poco de uso real ──
  // Un "momento" es algo que salió bien: un desafío terminado que se mira, una marca personal nueva. Al segundo momento se
  // pide la reseña (la hoja la decide el sistema), y no se vuelve a pedir por 90 días. Sin premio: Apple lo prohíbe.
  function momento(motivo) {
    const n = N(); if (!n || !n.hayNativo()) return;
    const r = leer('mam.resena', { momentos: 0, pedida: 0 }); r.momentos = (r.momentos || 0) + 1; r.ultimo = motivo;
    if (r.momentos >= 2 && Date.now() - (r.pedida || 0) > 90 * 864e5) { r.pedida = Date.now(); r.momentos = 0; setTimeout(() => n.pedirResena(), 1500); }
    guardar('mam.resena', r);
  }

  // ── la primera vez ──
  function bienvenida() {
    const sec = $('mam-bienvenida'); sec.hidden = false;
    const elegidos = new Set(['futbol', deportePendiente].filter(Boolean));
    sec.querySelectorAll('#mam-elegir [data-deporte]').forEach((b) => b.setAttribute('aria-pressed', elegidos.has(b.dataset.deporte) ? 'true' : 'false'));
    sec.querySelectorAll('#mam-elegir [data-deporte]').forEach((b) => b.addEventListener('click', () => {
      const d = b.dataset.deporte;
      if (elegidos.has(d)) { if (elegidos.size === 1) return; elegidos.delete(d); } else elegidos.add(d);
      b.setAttribute('aria-pressed', elegidos.has(d) ? 'true' : 'false');
    }));
    $('mam-empezar').addEventListener('click', () => {
      deportes = DEPORTES.filter((d) => elegidos.has(d)); deporte = deportes[0];
      guardar('mam.deportes', deportes); guardar('mam.deporte', deporte);
      sec.hidden = true; cargarTodos();
      if (desafioPendiente) ir('desafios'); else if (deportePendiente && deportes.includes(deportePendiente)) { const dp = deportePendiente; deportePendiente = null; ir('partidos', dp); } else mostrar();
      D().refrescarGlobo();
    });
  }

  // ── los partidos de los tres marcos, para armar un desafío ──
  // Cada uno: { deporte, partido, fuente, empieza (ms), local, visita, rotulo, opciones, p (prob. de que gane el local, si la hay) }
  const DIAS = 10;
  function partidosTenis() {
    const w = ventana('tenis'); const H = w && w.SV_HOY; if (!H || !Array.isArray(H.partidos)) return [];
    const out = [];
    for (const p of H.partidos) {
      if (!p || !p.k || !p.fecha || !p.hora || !p.a || !p.b) continue;
      const empieza = Date.parse(p.fecha + 'T' + p.hora + ':00Z') + 3 * 3600 * 1000;   // la hora viene en hora argentina
      if (!(empieza > 0)) continue;
      // la fuente lleva las claves de los dos jugadores: el servidor resuelve el partido buscándolos en `jugados`
      // (ahí el partido tiene otra clave), con la fecha
      out.push({ deporte: 'tenis', partido: String(p.k), fuente: 'tenis:' + (p.a.k || '') + ':' + (p.b.k || '') + ':' + p.fecha, empieza, local: p.a.nombre || '', visita: p.b.nombre || '',
        rotulo: [p.torneo, p.ronda].filter(Boolean).join(' · '), opciones: 2, p: typeof p.p === 'number' ? p.p : null,
        // para elegir los destacados (17/10): cuadro principal antes que la qualy, un argentino adelante, y el ranking
        qualy: !!p.qualy || /qualy/i.test(String(p.ronda || '')), rk: (+p.a.rk || 999) + (+p.b.rk || 999), arg: p.a.pais === 'ARG' || p.b.pais === 'ARG' });
    }
    return out;
  }
  function partidosFutbol() {
    const w = ventana('futbol'); const L = w && w.LIGAS; if (!L) return [];
    const out = [];
    const slugs = Array.isArray(w.LIGAS_DISPONIBLES) ? w.LIGAS_DISPONIBLES.map((x) => (typeof x === 'string' ? x : x && x.slug)).filter(Boolean) : Object.keys(L);
    for (const slug of slugs) {
      const liga = L[slug]; if (!liga || !Array.isArray(liga.partidos)) continue;
      for (const p of liga.partidos) {
        if (!p || p.id == null || !p.fecha) continue;
        const est = String(p.estado || '').toUpperCase();
        if (p.golL != null && p.golV != null && /FT|AET|PEN|FIN/.test(est)) continue;
        if (/POSTP|CANC|SUSP|ABD/.test(est)) continue;
        const empieza = Date.parse(p.fecha); if (!(empieza > 0)) continue;
        const eq = liga.equipos || {};
        const nom = (id) => (eq[id] && (eq[id].n || eq[id].nombre)) || String(id);
        out.push({ deporte: 'futbol', partido: String(p.id), fuente: slug, empieza, local: nom(p.local), visita: nom(p.visita),
          rotulo: [liga.nombre || slug, p.ronda].filter(Boolean).join(' · '), opciones: 3, p: null });
      }
    }
    return out;
  }
  function partidosNba() {
    const w = ventana('nba'); const H = w && w.NBA_HOY; if (!H || !Array.isArray(H.partidos)) return [];
    const out = [], vistos = new Set();
    // los pronosticados (48 h) y, detrás, el calendario que sigue: sin número hasta que entre en la ventana
    for (const [lista, fuente] of [[H.partidos, 'nba-hoy'], [Array.isArray(H.calendario) ? H.calendario : [], 'nba-calendario']]) for (const p of lista) {
      if (!p || p.id == null || !p.fecha || !p.local || !p.visita || vistos.has(String(p.id))) continue;
      const empieza = Date.parse(p.fecha); if (!(empieza > 0)) continue; vistos.add(String(p.id));
      const nom = (e) => e.n || e.nombre || e.codigo || String(e.id || '');
      out.push({ deporte: 'nba', partido: String(p.id), fuente, empieza, local: nom(p.local), visita: nom(p.visita),
        rotulo: 'NBA', opciones: 2, p: p.m1 && typeof p.m1.p === 'number' ? p.m1.p : null });
    }
    return out;
  }
  function partidos() {
    const ahora = Date.now(), tope = ahora + DIAS * 86400000;
    const todos = [].concat(partidosFutbol(), partidosTenis(), partidosNba());
    const vistos = new Set();
    return todos.filter((p) => {
      if (p.empieza <= ahora + 5 * 60000 || p.empieza > tope) return false;
      const k = p.deporte + ':' + p.partido; if (vistos.has(k)) return false; vistos.add(k); return true;
    }).sort((a, b) => a.empieza - b.empieza || a.deporte.localeCompare(b.deporte));
  }
  // lo que el modelo elige hoy. Tenis y NBA ya traen el número; fútbol lo simula el marco (mamPronostico, en app.tpl.html)
  async function modelo(p) {
    try {
      if (p.deporte === 'tenis' || p.deporte === 'nba') { if (p.p == null) return null; return { eleccion: p.p >= 0.5 ? 1 : 2, p: p.p >= 0.5 ? p.p : 1 - p.p }; }
      if (p.deporte === 'futbol') {
        const w = ventana('futbol'); if (!w || typeof w.mamPronostico !== 'function') return null;
        const r = await Promise.race([w.mamPronostico(p.fuente, p.partido), new Promise((res) => setTimeout(() => res(null), 4000))]);
        if (!r) return null;
        const l = +r.l || 0, e = +r.e || 0, v = +r.v || 0;
        const max = Math.max(l, e, v); if (!(max > 0)) return null;
        return { eleccion: max === l ? 1 : max === e ? 2 : 3, p: max };
      }
    } catch (e) {}
    return null;
  }
  // ── los destacados del modelo (17/10): lo que se muestra gratis cada día ──
  // Uno de fútbol, dos de tenis y dos de NBA, de los próximos tres días, con la elección del modelo y su número. Cambian
  // cada día y son los mismos para todos (salen de un sorteo con la fecha como semilla, sin azar). El resto, con el plan.
  const CUPO = { futbol: 1, tenis: 2, nba: 2 };
  const LIGAS_PRIMERO = ['champions', 'argentina', 'inglaterra', 'espana', 'italia', 'alemania', 'francia', 'brasil', 'europa-league'];
  const hashDe = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const diaAR = (ms) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } };
  function elegirDestacados(lista, hoy) {
    const base = Date.parse(hoy + 'T00:00:00Z');
    const offset = (p) => Math.round((Date.parse(diaAR(p.empieza) + 'T00:00:00Z') - base) / 86400000);
    const out = [];
    for (const dep of ['futbol', 'tenis', 'nba']) {
      const cand = lista.filter((p) => p.deporte === dep && offset(p) >= 0 && offset(p) <= 2 && (dep === 'futbol' || p.p != null));
      const liga = (p) => { const i = LIGAS_PRIMERO.indexOf(p.fuente); return i < 0 ? 99 : i; };
      // tenis: lo que la gente reconoce primero. La qualy solo entra si no hay cuadro principal en los tres días.
      const tenis = (a, b) => dep !== 'tenis' ? 0 : (a.qualy - b.qualy) || (offset(a) - offset(b)) || (b.arg - a.arg) || (a.rk - b.rk);
      cand.sort((a, b) => tenis(a, b) || offset(a) - offset(b) || (dep === 'futbol' ? liga(a) - liga(b) : 0) || hashDe(hoy + a.partido) - hashDe(hoy + b.partido));
      out.push(...cand.slice(0, CUPO[dep]));
    }
    return out.sort((a, b) => a.empieza - b.empieza);
  }
  async function destacados() {
    const hoy = diaAR(Date.now()), tope = Date.now() + 3 * 86400000;
    const lista = partidos().filter((p) => p.empieza <= tope);
    const out = []; let faltan = 0;
    for (const p of elegirDestacados(lista, hoy)) { const m = await modelo(p); if (m) out.push(Object.assign({}, p, { m })); else faltan++; }
    const total = { futbol: 0, tenis: 0, nba: 0 };
    for (const p of lista) if (p.deporte === 'futbol' || p.p != null) total[p.deporte]++;
    const w = (d) => ventana(d) || {};
    return { lista: out, total, faltan, listos: !!(w('futbol').LIGAS && w('tenis').SV_HOY && w('nba').NBA_HOY) };
  }
  // ── en vivo (22/10): los marcadores de la NBA mientras se juega. Los publica armaelquinteto.com cada 15 minutos de
  //    noche (nba-vivo.json). Se leen cada minuto mientras la app está a la vista; los desafíos los muestran en cada partido.
  const VIVO = { nba: {}, cuando: 0 };
  async function traerVivo() {
    const origen = (S().sitios || {}).nba; if (!origen) return;
    try {
      const r = await fetch(origen.replace(/\/$/, '') + '/datos/nba-vivo.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json(); if (!j || !Array.isArray(j.partidos)) return;
      VIVO.nba = {}; for (const p of j.partidos) if (p && p.id != null) VIVO.nba[String(p.id)] = p; VIVO.cuando = Date.now();
      try { raiz.dispatchEvent(new CustomEvent('mam-vivo')); } catch (e) {}
    } catch (e) {}
  }
  const vivo = (deporte, partido) => (VIVO[deporte] || {})[String(partido)] || null;
  // sinCodigo: Hoy no abre desafíos, así que no se lleva el código que esté esperando (lo abre Desafíos)
  function contexto(sinCodigo) {
    const codigo = sinCodigo ? null : desafioPendiente; if (!sinCodigo) desafioPendiente = null;
    return { partidos, modelo, destacados, vivo, ir: (p, d) => ir(p, d), abrirDesafio: (c) => abrirDesafio(c), alCambiarCuenta: () => { recargarTodos(); D().refrescarGlobo(); }, codigo, momento, hito };
  }

  // ── la cuenta ──
  let CU_ESTADO = { pases: null, comprando: false, precios: null, aviso: '', bien: false, pedido: false };
  // un campo de contraseña con el ojito para ver lo que se escribe
  const campoClave = (nombre, placeholder, autocompletar, requerido) => `<div class="mam-clave"><input class="mam-campo" name="${nombre}" type="password" placeholder="${esc(placeholder)}" autocomplete="${autocompletar}"${requerido ? ' required' : ''}><button type="button" class="mam-ojo" data-ojo aria-label="Mostrar la contraseña" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2"/><line class="tachado" x1="4" y1="20" x2="20" y2="4"/></svg></button></div>`;
  async function pintarCuenta() {
    const raizEl = $('mam-cuenta'); const c = CU(); const n = N(); const nativo = !!(n && n.hayNativo());
    await c.asegurarSesion();
    const yo = c.quienSoy();
    if (yo && !c.perfil()) { try { await c.miPerfil(); } catch (e) {} }
    const perfil = c.perfil();
    const anonima = yo && c.esAnonima && c.esAnonima();
    if (yo && !CU_ESTADO.pases) { try { CU_ESTADO.pases = await c.misPases(); } catch (e) { CU_ESTADO.pases = { futbol: null, tenis: null, nba: null }; } }
    if (nativo && !CU_ESTADO.pedido) { CU_ESTADO.pedido = true; T().arrancar(yo && yo.uid).then(() => T().quienCompra(yo && yo.uid)).then(() => T().traerPrecios()).then((pr) => { CU_ESTADO.precios = pr; if (pestana === 'cuenta') pintarCuenta(); }); }
    // en la web (armael11.com/app) se paga con Mercado Pago: el precio lo dice el servidor (crear-pago), acá no hay números
    if (!nativo && !CU_ESTADO.web && c.hayBackend()) { CU_ESTADO.web = {}; c.planesWeb().then((pl) => { const m = {}; for (const x of pl || []) m[x.id] = x.precio; CU_ESTADO.web = m; if (pestana === 'cuenta') pintarCuenta(); }).catch(() => {}); }
    const web = {}; for (const pl of T().PLANES) { const pr = CU_ESTADO.web && CU_ESTADO.web[pl.web]; if (pr) web[pl.id] = pr; }
    // qué deportes cobran hoy (ajuste cobra / cobra_sacavos / cobra_quinteto): un plan de un deporte abierto no se vende
    // 11/11: lo último que dijo el servidor queda guardado (mam.cobra): un plan en pausa no parpadea con precio al abrir Cuenta.
    if (yo && !CU_ESTADO.cobra && c.hayBackend()) { CU_ESTADO.cobra = leer('mam.cobra', null) || { futbol: true, tenis: true, nba: true }; c.cobra().then((cb) => { CU_ESTADO.cobra = cb; guardar('mam.cobra', cb); if (pestana === 'cuenta') pintarCuenta(); }); }
    const pausaTenis = String((CU_ESTADO.cobra && CU_ESTADO.cobra.pausaTenis) || '').trim();
    const s = S();
    let html = `<div class="mam-seccion"><span>Cuenta</span><small>${yo ? esc(perfil ? perfil.usuario : '') : 'sin cuenta todavía'}</small></div>`;
    if (!yo) {
      /* UNA sola pantalla de entrada: el apodo arriba (es lo que necesita el que llega por un desafío) y, plegado, "ya tengo
         cuenta" con el código por mail como camino principal y la contraseña como segundo. */
      const conMail = CU_ESTADO.conMail || !!CU_ESTADO.codigoPara;
      html += `<div class="mam-tarjeta">
        <h2 class="mam-titulo">Jugar con un apodo</h2>
        <p class="mam-nota">Alcanza para los desafíos. Sin mail ni contraseña.</p>
        <form data-form-apodo class="mam-fila"><input class="mam-campo crece" name="apodo" placeholder="tu apodo" maxlength="16" autocomplete="nickname" required><button class="mam-boton chico" type="submit">Listo</button></form>
        <p class="mam-nota" style="margin-top:12px">${conMail ? 'Ya con cuenta (la misma de Armá el 11, Sacá vos o el Quinteto):' : `<a href="#" data-con-mail>Ya tengo cuenta: entrar con el mail</a>`}</p>
        ${!conMail ? '' : CU_ESTADO.codigoPara ? `<p class="mam-nota">Mandamos un código a <b>${esc(CU_ESTADO.codigoPara)}</b>. Escríbelo aquí (si no llega, puede estar en spam).</p>
        <form data-form-codigo class="mam-fila"><input class="mam-campo crece" name="codigo" inputmode="numeric" autocomplete="one-time-code" placeholder="código" maxlength="10" required><button class="mam-boton chico" type="submit">Entrar</button></form>
        <div class="mam-fila"><button class="mam-boton secundario chico" type="button" data-otro-mail>Usar otro mail</button></div>`
        : `<form data-form-entrar><input class="mam-campo" name="email" type="email" placeholder="tu mail" autocomplete="email" required>
        <div class="mam-fila"><button class="mam-boton chico" type="button" data-codigo>Mandar un código al mail</button></div>
        <p class="mam-nota" style="margin:10px 0 6px">O con contraseña:</p>
        ${campoClave('clave', 'contraseña', 'current-password')}
        <div class="mam-fila"><button class="mam-boton secundario chico" type="submit">Entrar con contraseña</button></div></form>`}
      </div>
      <div class="mam-aviso${CU_ESTADO.bien ? ' bien' : ''}" data-aviso>${esc(CU_ESTADO.aviso)}</div>`;
    } else {
      html += `<div class="mam-tarjeta">
        <h2 class="mam-titulo">Hola, ${esc(perfil ? perfil.usuario : 'jugador')}</h2>
        <form data-form-apodo class="mam-fila"><input class="mam-campo crece" name="apodo" placeholder="cambiar apodo" maxlength="16" value="${esc(perfil ? perfil.usuario : '')}"><button class="mam-boton secundario chico" type="submit">Cambiar</button></form>
        ${anonima ? `<p class="mam-nota">La cuenta vive en este teléfono. Para recuperarla en otro, vincula un mail.</p>
        <form data-form-atar><input class="mam-campo" name="email" type="email" placeholder="tu mail" autocomplete="email" required>${campoClave('clave', 'una contraseña', 'new-password', true)}<button class="mam-boton secundario chico" type="submit">Vincular el mail</button></form>` : ''}
        <div class="mam-aviso${CU_ESTADO.bien ? ' bien' : ''}" data-aviso>${esc(CU_ESTADO.aviso)}</div>
      </div>`;
      const conPrueba = nativo && CU_ESTADO.precios && Object.values(CU_ESTADO.precios).some((p) => p && p.prueba);
      // 27/10: en la web, 7 días gratis con la cuenta (sin tarjeta). Una vez por cuenta; la da el servidor (empezar_prueba_mam).
      if (!nativo && c.hayBackend() && CU_ESTADO.prueba === undefined) { CU_ESTADO.prueba = null; c.estadoPrueba().then((e) => { CU_ESTADO.prueba = e || null; if (pestana === 'cuenta') pintarCuenta(); }); }
      const pr = CU_ESTADO.prueba, pa = (CU_ESTADO.pases || {}).prueba;
      const pruebaActiva = pa && pa.hasta && Date.parse(pa.hasta) > Date.now();
      const diasQuedan = pruebaActiva ? Math.max(1, Math.ceil((Date.parse(pa.hasta) - Date.now()) / 864e5)) : 0;
      if (!nativo && pr && pr.puede) html += `<div class="mam-tarjeta mam-oficial"><span class="mam-etiqueta">${pr.dias} días gratis</span>
        <h2 class="mam-titulo">Mira el pronóstico de todos los partidos</h2>
        <p class="mam-nota" style="margin:0">${pausaTenis ? 'Fútbol y NBA' : 'Fútbol, tenis y NBA'}, con el número del modelo y la simulación sin tope. ${pr.dias} días, sin tarjeta. Después, si quieres, un plan.</p>
        <button type="button" class="mam-boton" data-empezar-prueba ${CU_ESTADO.comprando ? 'disabled' : ''}>Empezar los ${pr.dias} días gratis</button></div>`;
      html += `<div class="mam-seccion"><span>Planes</span><small>${pruebaActiva ? 'prueba gratis · ' + (diasQuedan === 1 ? 'último día' : 'te quedan ' + diasQuedan + ' días') : conPrueba ? '3 días gratis la primera vez' : 'los desafíos y los juegos son gratis siempre'}</small></div>
        <div class="mam-tarjeta" data-planes>${T().panelHTML({ pases: CU_ESTADO.pases || {}, nativo, precios: CU_ESTADO.precios, preciosWeb: web, comprando: CU_ESTADO.comprando, cobra: CU_ESTADO.cobra })}</div>`;
      hito('planes');
      html += `<div class="mam-seccion"><span>Qué sigues</span></div>
        <div class="mam-tarjeta"><div class="mam-chips" data-sigo>${DEPORTES.map((d) => `<button type="button" data-d="${d}" aria-pressed="${(deportes || DEPORTES).includes(d) ? 'true' : 'false'}">${NOMBRE[d]}</button>`).join('')}</div></div>`;
      html += `<div class="mam-tarjeta">
        <div class="mam-fila" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><button type="button" class="mam-boton secundario chico" data-salir>Salir</button><button type="button" class="mam-boton secundario chico peligro" data-borrar>Borrar mi cuenta</button></div>
        <p class="mam-letra">Borrar la cuenta elimina tu perfil, tus desafíos y tus elecciones. No se puede deshacer. Las suscripciones se cancelan desde los ajustes del teléfono.</p>
      </div>`;
    }
    html += `<div class="mam-seccion"><span>Piel</span><small>cómo se ve la app</small></div>
      <div class="mam-tarjeta mam-tema"><div class="mam-chips" data-tema>${[['noche', 'Noche'], ['dia', 'Día'], ['auto', 'Como el teléfono']].map(([k, n]) => `<button type="button" data-t="${k}" aria-pressed="${tema === k ? 'true' : 'false'}">${n}</button>`).join('')}</div></div>`;
    html += `<p class="mam-letra">App independiente, sin relación con ligas, torneos, jugadores ni equipos. <a href="${esc(s.privacidad || '#')}" data-abrir>Privacidad</a></p>`;
    raizEl.innerHTML = html;
    CU_ESTADO.aviso = ''; CU_ESTADO.bien = false;
    engancharCuenta(raizEl);
    if (planPendiente) { const b = raizEl.querySelector(`[data-plan="mam.${planPendiente}"]`); planPendiente = null; if (b) { b.classList.add('resaltado'); try { b.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} } }
  }
  const avisoCuenta = (t, bien) => { const a = $('mam-cuenta').querySelector('[data-aviso]'); if (a) { a.textContent = t || ''; a.classList.toggle('bien', !!bien); } };
  function engancharCuenta(raizEl) {
    const c = CU(); const n = N();
    const form = (sel, fn) => { const f = raizEl.querySelector(sel); if (f) f.addEventListener('submit', async (ev) => { ev.preventDefault(); const b = f.querySelector('button[type=submit]'); if (b) b.disabled = true; try { await fn(f); } catch (e) { avisoCuenta(e.message); if (b) b.disabled = false; } }); return f; };
    // `pedido = false`: la tienda se vuelve a presentar con el perfil nuevo (quienCompra). Si no, RevenueCat se queda con un
    // usuario anónimo, Apple cobra y el servidor no encuentra la compra en el perfil de Supabase: cobrado y sin plan.
    form('[data-form-apodo]', async (f) => { await c.entrarConApodo(f.apodo.value); hito('cuenta'); CU_ESTADO.pases = null; CU_ESTADO.prueba = undefined; CU_ESTADO.pedido = false; CU_ESTADO.aviso = 'Listo.'; CU_ESTADO.bien = true; cambioDeCuenta(); pintarCuenta(); });
    const fe = form('[data-form-entrar]', async (f) => { if (!f.clave.value) throw new Error('Escribe la contraseña, o pide un código al mail para entrar sin ella.'); await c.entrarConClave(f.email.value, f.clave.value); hito('cuenta'); CU_ESTADO.pases = null; CU_ESTADO.prueba = undefined; CU_ESTADO.pedido = false; CU_ESTADO.conMail = false; cambioDeCuenta(); pintarCuenta(); });
    /* Entrar sin contraseña: un CÓDIGO por mail, no un link. El link abría el navegador del teléfono (y mandaba a
       armael11.com): la sesión quedaba afuera de la app. El código se escribe acá y la sesión queda acá. */
    if (fe) { const l = fe.querySelector('[data-codigo]'); l.addEventListener('click', async () => { l.disabled = true; try { CU_ESTADO.codigoPara = await c.pedirCodigo(fe.email.value); pintarCuenta(); } catch (e) { avisoCuenta(e.message); l.disabled = false; } }); }
    form('[data-form-codigo]', async (f) => { await c.entrarConCodigo(CU_ESTADO.codigoPara, f.codigo.value); hito('cuenta'); CU_ESTADO.codigoPara = null; CU_ESTADO.conMail = false; CU_ESTADO.pases = null; CU_ESTADO.prueba = undefined; CU_ESTADO.pedido = false; cambioDeCuenta(); pintarCuenta(); });
    const otro = raizEl.querySelector('[data-otro-mail]'); if (otro) otro.addEventListener('click', () => { CU_ESTADO.codigoPara = null; pintarCuenta(); });
    const cm = raizEl.querySelector('[data-con-mail]'); if (cm) cm.addEventListener('click', (ev) => { ev.preventDefault(); CU_ESTADO.conMail = true; pintarCuenta(); });
    raizEl.querySelectorAll('[data-ojo]').forEach((b) => b.addEventListener('click', () => { const i = b.parentElement.querySelector('input'); const ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; b.setAttribute('aria-pressed', ver ? 'true' : 'false'); b.setAttribute('aria-label', ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'); }));
    form('[data-form-atar]', async (f) => { await c.atarMail(f.email.value, f.clave.value); CU_ESTADO.aviso = 'Mandamos un mail para confirmarlo. Mientras tanto, se sigue jugando igual.'; CU_ESTADO.bien = true; pintarCuenta(); });
    const salir = raizEl.querySelector('[data-salir]'); if (salir) salir.addEventListener('click', () => { c.salir(); CU_ESTADO = { pases: null, comprando: false, precios: CU_ESTADO.precios, aviso: '', bien: false, pedido: false, web: CU_ESTADO.web, prueba: undefined }; T().quienCompra(null); cambioDeCuenta(); pintarCuenta(); });
    const borrar = raizEl.querySelector('[data-borrar]'); if (borrar) borrar.addEventListener('click', async () => {
      if (borrar.dataset.seguro !== '1') { borrar.dataset.seguro = '1'; borrar.textContent = 'Toca otra vez para borrar todo'; setTimeout(() => { borrar.dataset.seguro = ''; borrar.textContent = 'Borrar mi cuenta'; }, 6000); return; }
      borrar.disabled = true;
      try { await c.borrarMiCuenta(); CU_ESTADO = { pases: null, comprando: false, precios: CU_ESTADO.precios, aviso: 'Cuenta borrada.', bien: true, pedido: false, web: CU_ESTADO.web, prueba: undefined }; T().quienCompra(null); cambioDeCuenta(); pintarCuenta(); }
      catch (e) { avisoCuenta(e.message); borrar.disabled = false; }
    });
    raizEl.querySelectorAll('[data-sigo] [data-d]').forEach((b) => b.addEventListener('click', () => {
      const d = b.dataset.d; const act = (deportes || DEPORTES.slice());
      if (act.includes(d)) { if (act.length === 1) return; deportes = act.filter((x) => x !== d); if (deporte === d) { deporte = deportes[0]; guardar('mam.deporte', deporte); } }
      else { deportes = DEPORTES.filter((x) => act.includes(x) || x === d); cargar(d); }
      guardar('mam.deportes', deportes); pintarDeportes();
      raizEl.querySelectorAll('[data-sigo] [data-d]').forEach((x) => x.setAttribute('aria-pressed', deportes.includes(x.dataset.d) ? 'true' : 'false'));
    }));
    raizEl.querySelectorAll('[data-tema] [data-t]').forEach((b) => b.addEventListener('click', () => { ponerTema(b.dataset.t); raizEl.querySelectorAll('[data-tema] [data-t]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.t === tema ? 'true' : 'false')); N() && N().vibrar('toque'); }));
    const ep = raizEl.querySelector('[data-empezar-prueba]'); if (ep) ep.addEventListener('click', async () => {
      ep.disabled = true; ep.textContent = 'Un segundo…';
      try { await c.empezarPrueba(); hito('prueba'); CU_ESTADO.pases = null; CU_ESTADO.prueba = undefined; CU_ESTADO.aviso = 'Listo. Ya ves el pronóstico de todos los partidos.'; CU_ESTADO.bien = true; cambioDeCuenta(); pintarCuenta(); n && n.vibrar('partido'); }
      catch (e) { avisoCuenta(e.message); ep.disabled = false; ep.textContent = 'Empezar la prueba gratis'; }
    });
    raizEl.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => comprar(b.dataset.plan)));
    const rest = raizEl.querySelector('[data-restaurar]'); if (rest) rest.addEventListener('click', async () => { rest.disabled = true; try { await T().restaurar(); await acreditar(); avisoCuenta('Compras restauradas.', true); } catch (e) { avisoCuenta(T().textoDeError(e)); } rest.disabled = false; });
    raizEl.querySelectorAll('[data-abrir]').forEach((a) => a.addEventListener('click', (ev) => { if (n && n.hayNativo()) { ev.preventDefault(); n.abrir(a.getAttribute('href')); } }));
  }
  function cambioDeCuenta() { recargarTodos(); D().refrescarGlobo(); }
  async function acreditar() {
    try { await CU().avisarPagoDeTienda(); } catch (e) {}
    CU_ESTADO.pases = await CU().misPases();
    recargarTodos();
  }
  async function comprar(plan) {
    const c = CU(); const n = N(); const nativo = !!(n && n.hayNativo());
    if (!c.quienSoy()) { avisoCuenta('Primero elige un apodo.'); return; }
    if (CU_ESTADO.pases) { const pl = T().PLANES.find((x) => x.id === plan); if (pl && pl.da.every((d) => CU_ESTADO.pases[d])) return; }
    if (plan === 'mam.tenis' && CU_ESTADO.cobra && CU_ESTADO.cobra.pausaTenis) return;   // en pausa: no se vende
    CU_ESTADO.comprando = true; await pintarCuenta();
    try {
      if (nativo) {
        await T().comprar(plan);
        await acreditar();
        CU_ESTADO.aviso = 'Listo. El plan ya está activo.'; CU_ESTADO.bien = true;
        n.vibrar('partido');
      } else {
        /* en la web: Mercado Pago, un mes por vez. El servidor arma el link (crear-pago) con el precio y el perfil del
           token; se va en la misma pestaña y Mercado Pago vuelve a gracias.html → index.html#cuenta. */
        const pl = T().PLANES.find((x) => x.id === plan);
        const link = await c.linkDePago(pl ? pl.web : plan);
        location.href = link;
        return;
      }
    } catch (e) {
      if (!T().cancelada(e)) CU_ESTADO.aviso = T().textoDeError(e);
    }
    CU_ESTADO.comprando = false; await pintarCuenta();
  }

  // ── los mensajes de los marcos ──
  window.addEventListener('message', (ev) => {
    const m = ev.data; if (!m || typeof m !== 'object' || !m.mam) return;
    const d = DEPORTES.find((x) => ventana(x) === ev.source) || m.deporte || deporte;
    if (m.mam === 'listo') { const mk = marcos[d]; if (mk) { mk.listo = true; const esp = mk.esperando.splice(0); esp.forEach((fn) => fn()); } decirle(d, { mam: 'tema', tema: temaReal() }); return; }
    if (m.mam === 'pase') { planPendiente = DEPORTES.includes(m.deporte) ? m.deporte : d; CU_ESTADO.pases = null; ir('cuenta'); return; }
    if (m.mam === 'cuenta') { CU_ESTADO.pases = null; ir('cuenta'); return; }
    if (m.mam === 'sesion') { CU_ESTADO.pases = null; D().refrescarGlobo(); return; }   // el marco entró o salió
    if (m.mam === 'vibrar') { N() && N().vibrar(m.tipo); return; }
    if (m.mam === 'compartir') { N() && N().compartir(m.texto || '', m.url || '', m.titulo); return; }
    if (m.mam === 'abrir') { if (N() && N().hayNativo()) N().abrir(String(m.url || '')); else window.open(String(m.url || ''), '_blank'); return; }
    if (m.mam === 'desafios') { ir('desafios'); return; }
  });

  // ── los links que entran: #desafio=CODIGO (aviso, link universal, link del mail) ──
  function codigoDe(texto) {
    if (/^#oficial\b/i.test(String(texto || ''))) return 'OFICIAL';   // 31/10: el desafío oficial vigente, sin saber el código
    const m = /desafio(?:\.html)?[#=/]+([A-Z0-9]{4,8})/i.exec(String(texto || '')) || /[#&]desafio=([A-Z0-9]{4,8})/i.exec(String(texto || ''));
    return m ? m[1].toUpperCase() : null;
  }
  function abrirDesafio(codigo) {
    if (!codigo) return;
    desafioPendiente = codigo;
    try { if (/desafio=|^#oficial/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    ir('desafios', null, true);
  }
  // un reto (#reto=penales.SEMILLA.4-2.apodo): Jugar, en ese juego, con la tanda del que retó
  const retoDe = (texto) => { try { return raiz.mamJuegos && raiz.mamJuegos.leerReto ? raiz.mamJuegos.leerReto(texto) : null; } catch (e) { return null; } };
  function abrirReto(r) {
    if (!r) return; RETO = r; const d = r.juego === 'triples' ? 'nba' : 'futbol';
    JUGA[d] = r.juego; guardar('mam.juga', JUGA);
    try { if (/reto=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    ir('juga', d, true);
  }
  function leerHash() {
    const h = location.hash || '';
    const rt = retoDe(h); if (rt) return abrirReto(rt);
    const c = codigoDe(h); if (c) return abrirDesafio(c);
    if (/^#hoy/.test(h)) { history.replaceState(null, '', location.pathname); ir('hoy', null, true); }
    if (/^#juegos/.test(h)) { history.replaceState(null, '', location.pathname); ir('juga', null, true); }
    if (/^#desafios/.test(h)) { history.replaceState(null, '', location.pathname); ir('desafios', null, true); }
    // la vuelta de Mercado Pago (gracias.html → index.html#cuenta): se vuelve a leer qué tiene la persona
    if (/^#cuenta/.test(h)) { history.replaceState(null, '', location.pathname); CU_ESTADO.pases = null; ir('cuenta', null, true); }
    if (/^#planes/.test(h)) { history.replaceState(null, '', location.pathname); ir('cuenta', null, true); }
    const dh = deporteDe(h); if (dh) { history.replaceState(null, '', location.pathname); irADeporte(dh); }
  }
  // un link a un deporte (#futbol, #tenis, #nba): la pantalla de partidos de ese deporte, con el número del modelo
  function irADeporte(dh) {
    if (!deportes || !deportes.length) { deportePendiente = dh; return; }
    if (!deportes.includes(dh)) { deportes = deportes.concat(dh); guardar('mam.deportes', deportes); if (typeof pintarDeportes === 'function') pintarDeportes(); }
    ir('partidos', dh, true);
  }

  // ── la red ──
  function red(hay) { document.body.classList.toggle('mam-sin-red', !hay); }

  // ── arranque ──
  async function arrancar() {
    const n = N(); const c = CU();
    if (c.capturarVuelta()) { CU_ESTADO.pases = null; }   // volvió del link del mail
    await c.asegurarSesion();
    if (c.quienSoy()) { try { await c.miPerfil(); } catch (e) {} }
    $('mam-deportes').addEventListener('click', (ev) => { const b = ev.target.closest('[data-deporte]'); if (b) ir(pestana === 'partidos' || pestana === 'juga' ? pestana : 'partidos', b.dataset.deporte); });
    $('mam-barra').addEventListener('click', (ev) => { const b = ev.target.closest('[data-pestana]'); if (b) ir(b.dataset.pestana); });
    if (n) { n.engancharLinks(document); n.alCambiarRed(red); n.hayRed().then(red); n.alAbrirLink((url) => { const rt = retoDe(url); if (rt) return abrirReto(rt); const cd = codigoDe(url); if (cd) abrirDesafio(cd); }); }
    window.addEventListener('hashchange', leerHash);
    window.addEventListener('mam-aviso', (ev) => { const d = ev.detail || {}; if (d.desafio) abrirDesafio(String(d.desafio)); });
    document.body.classList.remove('mam-cargando');
    aplicarTema();
    try { H() && H().arrancar(); } catch (e) {}
    const dhInicio = deporteDe(location.hash), planesInicio = /^#planes/.test(location.hash);
    if (dhInicio || planesInicio) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    // el que llega con un desafío (de una historia, un anuncio o un amigo) no pasa por la bienvenida: ve el desafío y elige.
    // 31/10: tampoco el que llega sin link: la pregunta de los deportes frenaba antes de ver el desafío. Sigue los tres
    // deportes (o el del link, si vino con #futbol / #tenis / #nba primero) y entra a Hoy (2/12; antes, a Desafíos).
    // Los deportes se cambian desde Cuenta.
    if (!deportes || !deportes.length) { deportes = DEPORTES.slice(); deporte = dhInicio || 'futbol'; guardar('mam.deportes', deportes); guardar('mam.deporte', deporte); }
    if (!deportes || !deportes.length) { deportePendiente = dhInicio; const cd = codigoDe(location.hash); if (cd) desafioPendiente = cd; bienvenida(); return; }
    if (!deporte || !deportes.includes(deporte)) deporte = deportes[0];
    cargarTodos();
    const cd = codigoDe(location.hash), rt = retoDe(location.hash);
    if (rt) abrirReto(rt); else if (cd) abrirDesafio(cd); else if (dhInicio) irADeporte(dhInicio); else if (planesInicio) ir('cuenta', null, true); else {
      // sin link: Hoy. Con #juegos, #desafios o #cuenta (la vuelta del pago), esa pestaña.
      const hi = location.hash || ''; const pi = /^#juegos/.test(hi) ? 'juga' : /^#desafios/.test(hi) ? 'desafios' : /^#cuenta/.test(hi) ? 'cuenta' : null;
      if (pi) { pestana = pi; if (pi !== 'juga') { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} } }
      mostrar();
    }
    D().refrescarGlobo();
    setInterval(() => { if (document.visibilityState === 'visible') D().refrescarGlobo(); }, 5 * 60000);
    traerVivo(); setInterval(() => { if (document.visibilityState === 'visible') traerVivo(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { CU().asegurarSesion(); D().refrescarGlobo(); } });
    // volver a Desafíos después de la bienvenida con un código pendiente
    if (desafioPendiente && pestana !== 'desafios') ir('desafios', null, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();

  raiz.mam = { ir, partidos, modelo, destacados, elegirDestacados, abrirDesafio, recargarTodos, momento, vivo, traerVivo, ponerTema, tema: () => tema, estado: () => ({ deportes, deporte, pestana, tema }), _marcos: marcos };
})(typeof window !== 'undefined' ? window : globalThis);

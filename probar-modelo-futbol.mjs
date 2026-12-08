/* PRUEBA DEL NÚMERO DE FÚTBOL FUERA DEL NAVEGADOR · node probar-modelo-futbol.mjs
   Sin red: una liga inventada con la forma real del archivo, y el motor de verdad (juego.js). */
import { leerLiga, poolDeLiga, dibujoDeEquipo, golEsperadoDeLiga, exacto, pronosticoDeLiga, filasDeLiga, guardar, DIAS } from "./modelo-futbol.mjs";
import { simular, azarDe, ligaActual } from "./juego.js";

const casos = []; const caso = (n, ok, d = "") => casos.push([n, ok, d]);
const AHORA = Date.parse("2026-12-08T15:00:00Z");
function ligaSint(semilla = 11) {
  let s = semilla; const azar = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const PUESTOS = [["Goalkeeper", 3], ["Defender", 9], ["Midfielder", 9], ["Attacker", 6]];
  const FORMAS = ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", null, "5-3-2", "9-9-9", "4-1-4-1"];
  const equipos = {}, ids = [];
  for (let e = 0; e < 8; e++) {
    const id = 100 + e, nivel = 6.2 + e * 0.17, j = []; let n = 0;
    for (const [p, cuantos] of PUESTOS) for (let i = 0; i < cuantos; i++) {
      const r = azar() < 0.12 ? null : +(nivel + (azar() - 0.4) * 0.9).toFixed(2);
      j.push({ i: id * 100 + (++n), n: "J" + id + "-" + n, p: azar() < 0.1 && p === "Attacker" ? "A" : p, r, m: Math.round(azar() * 900) });
    }
    equipos[id] = { n: "Equipo " + id, j, ...(FORMAS[e] ? { f: FORMAS[e] } : {}) }; ids.push(id);
  }
  const P = (id, dias, local, visita, extra = {}) => ({ id, fecha: new Date(AHORA + dias * 864e5).toISOString(), ronda: "Regular Season - 14", local, visita, estado: "NS", golL: null, golV: null, ...extra });
  const partidos = [P(1, 1, 107, 100), P(2, 1, 100, 107), P(3, 2, 103, 104), P(4, 3, 106, 101), P(5, DIAS + 1, 102, 105), P(6, -1, 101, 102, { estado: "FT", golL: 2, golV: 0 }),
    P(7, 2, 105, 106, { estado: "PST" }), P(8, 2, 104, 999), P(9, 4, 102, 103, { ronda: "Octavos de final" })];
  return { id: 777, slug: "sint", nombre: "Liga Sintética", media: 6.74, local: 1.52, visita: 1.19, calibrada: { partidos: 240, temporada: 2026 }, equipos, partidos, recientes: [] };
}
const L = ligaSint();

/* 1. leer el archivo */
{ const texto = 'window.LIGAS=window.LIGAS||{};window.LIGAS["sint"]=' + JSON.stringify(L) + ';window.LIGAS_DISPONIBLES=["sint"];\n';
  const x = leerLiga(texto);
  caso("lee el archivo de liga tal como se publica (con lo que viene después)", x && x.slug === "sint" && x.liga.partidos.length === L.partidos.length && Object.keys(x.liga.equipos).length === 8);
  caso("un archivo roto o vacío da null, no un error", leerLiga("") === null && leerLiga('window.LIGAS["x"]={"a":') === null && leerLiga("cualquier cosa") === null);
  caso("un nombre con llaves y comillas adentro no lo confunde", leerLiga('window.LIGAS["y"]=' + JSON.stringify({ nombre: 'Copa {rara} "x"', partidos: [] }) + ";").liga.nombre === 'Copa {rara} "x"'); }

/* 2. las piezas de la página */
{ const pool = poolDeLiga(L, 100);
  caso("el plantel sale con el puesto traducido (también el viejo \"A\" de delantero)", pool.length === 27 && pool.every(j => ["G", "D", "M", "F"].includes(j.pos)), [...new Set(pool.map(j => j.pos))].join());
  caso("un jugador sin rating queda sin ratings, no con cero", pool.some(j => j.ratings.length === 0) && pool.every(j => j.ratings.every(r => r > 0)));
  caso("un equipo que no está da plantel vacío", poolDeLiga(L, 999).length === 0);
  caso("el dibujo es el del archivo; si falta o es raro, 4-3-3", dibujoDeEquipo(L, 100) === "4-4-2" && dibujoDeEquipo(L, 104) === "4-3-3" && dibujoDeEquipo(L, 106) === "4-3-3" && dibujoDeEquipo(L, 999) === "4-3-3"); }

/* 3. el número */
{ const a = pronosticoDeLiga(L, 1), b = pronosticoDeLiga(L, 2);
  caso("local, empate y visita suman 1", a && Math.abs(a.l + a.e + a.v - 1) < 1e-9 && b && Math.abs(b.l + b.e + b.v - 1) < 1e-9);
  caso("el equipo de más nivel es favorito, de local y de visita", a.l > 0.5 && b.v > b.l, JSON.stringify([a, b]));
  caso("la localía pesa: el mismo cruce da más al fuerte en su cancha", a.l > b.v, a.l + " " + b.v);
  caso("usa los números de la liga del archivo, no los de respaldo", ligaActual().media === 6.74 && ligaActual().local === 1.52);
  caso("no hay sorteo: dos veces da exactamente lo mismo", JSON.stringify(pronosticoDeLiga(L, 3)) === JSON.stringify(pronosticoDeLiga(L, 3)));
  caso("sin el partido, o sin plantel de un lado, no inventa", pronosticoDeLiga(L, 12345) === null && pronosticoDeLiga(L, 8) === null && pronosticoDeLiga(null, 1) === null);
  /* la suma exacta es a lo que tiende el sorteo de la app (simular, de juego.js) */
  let peor = 0;
  for (const id of [1, 2, 3, 4, 9]) { const g = golEsperadoDeLiga(L, id), ex = exacto(g.xgA, g.xgB), s = simular(g.xgA, g.xgB, 400000, azarDe(id * 7 + 1));
    peor = Math.max(peor, Math.abs(ex.l * 100 - s.win), Math.abs(ex.e * 100 - s.draw), Math.abs(ex.v * 100 - s.loss)); }
  caso("la suma exacta coincide con 400.000 partidos sorteados por el motor (menos de 0,3 puntos)", peor < 0.3, peor.toFixed(3));
  const x = exacto(1.4, 1.4); caso("con el mismo gol esperado de los dos lados, local y visita dan igual", Math.abs(x.l - x.v) < 1e-12 && x.e > 0.2 && x.e < 0.3, JSON.stringify(x)); }

/* 4. qué partidos salen */
{ const f = filasDeLiga("sint", L, AHORA);
  caso("salen los que empiezan en los próximos días y tienen número", f.map(x => x.partido).join() === "1,2,3,4,9", f.map(x => x.partido).join());
  caso("el terminado, el suspendido, el lejano y el que no tiene plantel quedan afuera", !f.some(x => ["5", "6", "7", "8"].includes(x.partido)));
  caso("cada renglón lleva lo que pide la tabla", f.every(x => x.liga === "sint" && x.local.startsWith("Equipo ") && x.visita.startsWith("Equipo ") && /Z$/.test(x.empieza) && x.calibrada === true && [x.l, x.e, x.v].every(n => n >= 0 && n <= 1 && Math.round(n * 1000) === n * 1000 || Math.abs(Math.round(n * 1000) - n * 1000) < 1e-9)));
  caso("los tres números redondeados siguen sumando 1 (con un milésimo de margen)", f.every(x => Math.abs(x.l + x.e + x.v - 1) <= 0.0015));
  caso("el rótulo es el de la liga con la fecha en corto", f[0].rotulo === "Liga Sintética · fecha 14" && f.find(x => x.partido === "9").rotulo === "Liga Sintética · Octavos de final", f[0].rotulo);
  caso("una liga sin calibrar se marca", filasDeLiga("sint", { ...L, calibrada: null }, AHORA).every(x => x.calibrada === false));
  caso("una liga vacía o rota no rompe", filasDeLiga("x", {}, AHORA).length === 0 && filasDeLiga("x", null, AHORA).length === 0); }

/* 5. guardar */
{ const f = filasDeLiga("sint", L, AHORA); const red = (estado = 200) => { const ped = []; const fn = async (u, o = {}) => { ped.push({ u: String(u), m: o.method, h: o.headers || {}, b: o.body }); return { ok: estado < 300, status: estado }; }; fn.ped = ped; return fn; };
  const dicho = []; const log = m => dicho.push(String(m));
  let fn = red(), r = await guardar({ supabaseUrl: "https://x.supabase.co", serviceKey: "svc", filas: f, ahora: AHORA, fetchFn: fn, log });
  const cuerpo = JSON.parse(fn.ped[0].b);
  caso("guarda todos en un solo pedido, pisando los que ya estaban", r === "guardado" && fn.ped[0].m === "POST" && /modelo_futbol\?on_conflict=liga,partido$/.test(fn.ped[0].u) && /merge-duplicates/.test(fn.ped[0].h.Prefer) && cuerpo.length === f.length && cuerpo.every(x => x.actualizado === new Date(AHORA).toISOString()), fn.ped[0].u);
  caso("entra con la clave de servicio", fn.ped[0].h.Authorization === "Bearer svc" && fn.ped[0].h.apikey === "svc");
  caso("borra los que empezaron hace más de tres días, y solo esos", fn.ped[1].m === "DELETE" && decodeURIComponent(fn.ped[1].u).endsWith("empieza=lt." + new Date(AHORA - 3 * 864e5).toISOString()), fn.ped[1] && fn.ped[1].u);
  fn = red(); r = await guardar({ supabaseUrl: "https://x.supabase.co", serviceKey: "svc", filas: [], ahora: AHORA, fetchFn: fn, log });
  caso("sin partidos no manda una lista vacía (pero limpia lo viejo)", r === "guardado" && fn.ped.length === 1 && fn.ped[0].m === "DELETE");
  fn = red(401); r = await guardar({ supabaseUrl: "https://x.supabase.co", serviceKey: "svc", filas: f, ahora: AHORA, fetchFn: fn, log });
  caso("si Supabase dice que no, lo avisa y no borra nada", r === "no-guardo" && fn.ped.length === 1 && dicho.some(m => /HTTP 401/.test(m)));
  r = await guardar({ supabaseUrl: "https://x.supabase.co", serviceKey: "svc", filas: f, ahora: AHORA, fetchFn: async () => { throw new Error("sin red"); }, log });
  caso("si la red falla, no rompe la publicación", r === "fallo");
  caso("en el log no va ningún número del modelo", !dicho.some(m => /0\.\d{3}|\d{2},\d|\d{2} ?%/.test(m)), dicho.join(" | ")); }

let mal = 0; for (const [n, ok, d] of casos) { console.log((ok ? "  ✓ " : "  ✗ ") + n + (ok || !d ? "" : "  → " + d)); if (!ok) mal++; }
console.log(mal ? "\nnúmero de fútbol: " + mal + " fallaron" : "\nnúmero de fútbol: " + casos.length + " pruebas, todo bien"); process.exit(mal ? 1 : 0);

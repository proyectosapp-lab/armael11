/* ══════════════════════════════════════════════════════════════════════════
   EL NÚMERO DE FÚTBOL, FUERA DEL NAVEGADOR (8/12/2026)
     node modelo-futbol.mjs          lo llama publicar.mjs después de bajar las ligas

   Por qué existe. El desafío abierto para todos se arma solo desde Supabase,
   y para sumar fútbol hace falta el número del modelo de cada partido. Ese
   número solo se calculaba adentro de la app (`mamPronostico`, en
   app.tpl.html), o sea, con un navegador abierto. Acá se hace la MISMA
   cuenta con el mismo motor (juego.js) y los mismos archivos de liga:

     · el plantel de cada equipo, con el puesto traducido igual que la página
     · el dibujo habitual del equipo (4-3-3 solo si el archivo no lo trae)
     · el once que arma la app cuando el DT todavía no publicó el suyo
     · las perillas en cero y las indicaciones por defecto, las de un partido
       recién elegido
     · el gol esperado de cada lado, con la localía de la liga

   Una sola diferencia, a propósito: la app sortea 4000 partidos y su número
   baila ±1,5 entre corridas; acá se suma la probabilidad exacta de cada
   marcador, que es el valor alrededor del que baila la app. Mismo modelo,
   sin el ruido del sorteo.

   Dónde van los números. NO se publican en el sitio: son lo que se ve con un
   plan. Van a la tabla `modelo_futbol` de Supabase, que solo lee la clave de
   servicio. Por lo mismo, este archivo no escribe ningún número en el log
   (el log de GitHub es público): dice cuántos partidos calculó y nada más.

   Nunca corta la publicación: si falta una clave o algo falla, lo dice y
   termina bien.
   ══════════════════════════════════════════════════════════════════════════ */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { usarLiga, puestoDe, FORMS, autoXI, tacticas, lineas, indicacionesDeLosDos,
         INDICACIONES_POR_DEFECTO, xgDe, bonusAncho, probGoles } from "./juego.js";

const FORMA_DE_RESPALDO = "4-3-3";              // el mismo respaldo de app.tpl.html
const NEUTRO = { linea: 0, presion: 0, ancho: 0, ritmo: 0 };
export const DIAS = 6;                           // hasta cuántos días adelante se calcula
const TOPE_GOLES = 14;                           // más de 14 goles de un lado no mueve ni un milésimo

/* ─── leer el archivo de una liga ─────────────────────────────────────────
   Son `window.LIGAS=window.LIGAS||{};window.LIGAS["slug"]={...};` y a veces
   algo más después. Se toma el objeto que sigue al último `]=`. */
export function leerLiga(texto) {
  const t = String(texto || ""), m = /window\.LIGAS\[("[^"]+")\]\s*=\s*/.exec(t);
  if (!m) return null;
  const desde = m.index + m[0].length; let prof = 0, enTexto = false, esc = false;
  for (let j = desde; j < t.length; j++) {
    const ch = t[j];
    if (enTexto) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') enTexto = false; continue; }
    if (ch === '"') enTexto = true;
    else if (ch === "{") prof++;
    else if (ch === "}") { prof--; if (prof === 0) { try { const o = JSON.parse(t.slice(desde, j + 1)); return { slug: JSON.parse(m[1]), liga: o }; } catch (e) { return null; } } }
  }
  return null;
}

/* ─── las tres piezas de la página, tal cual ────────────────────────────── */
const equipoDe = (L, id) => (L.equipos || {})[id] || (L.equipos || {})[String(id)] || null;
export function poolDeLiga(L, equipoId) {
  const e = equipoDe(L, equipoId);
  if (!e || !Array.isArray(e.j)) return [];
  return e.j.map(j => ({ id: j.i, nombre: j.n, pos: puestoDe(j.p), ratings: (j.r != null ? [j.r] : []), mins: j.m || 0 }));
}
export function dibujoDeEquipo(L, equipoId) {
  const e = equipoDe(L, equipoId) || {};
  return FORMS.includes(e.f) ? e.f : FORMA_DE_RESPALDO;
}
const nombreDeEquipo = (L, id) => (equipoDe(L, id) || {}).n || "?";

/* ─── el gol esperado de un partido de liga ───────────────────────────────
   Lo mismo que hace la página al elegir un partido de otra liga
   (simularDeLiga + ponerOnces sin once del DT + golEsperadoDe). Devuelve
   null cuando la página tampoco simularía: falta el partido o un plantel. */
export function golEsperadoDeLiga(L, fixtureId) {
  const p = L && Array.isArray(L.partidos) && L.partidos.find(x => String(x.id) === String(fixtureId));
  if (!p) return null;
  usarLiga({ id: L.id, nombre: L.nombre, media: L.media, local: L.local, visita: L.visita });
  const poolA = poolDeLiga(L, p.local), poolB = poolDeLiga(L, p.visita);
  if (poolA.length < 11 || poolB.length < 11) return null;
  const xiA = autoXI(poolA, dibujoDeEquipo(L, p.local)), xiB = autoXI(poolB, dibujoDeEquipo(L, p.visita));
  if (!xiA || !xiB || xiA.length < 11 || xiB.length < 11) return null;
  const t = tacticas(NEUTRO), tB = tacticas(NEUTRO);
  const ind = indicacionesDeLosDos(lineas(xiA), lineas(xiB), { ...INDICACIONES_POR_DEFECTO }, { ...INDICACIONES_POR_DEFECTO }, xiA, xiB, "el");
  const xgA = xgDe(ind.A, ind.B, true, t.mine * tB.theirs, bonusAncho(xiA, t.ancho)) + tB.theirsFlat + ind.regaloB;
  const xgB = xgDe(ind.B, ind.A, false, tB.mine * t.theirs, bonusAncho(xiB, tB.ancho)) + t.theirsFlat + ind.regalo;
  if (!(xgA > 0 && xgB > 0 && isFinite(xgA) && isFinite(xgB))) return null;
  return { xgA, xgB };
}
/* de dos goles esperados a local / empate / visita, sumando cada marcador (lo que el sorteo de la app aproxima) */
export function exacto(xgA, xgB) {
  const pa = [], pb = [];
  for (let k = 0; k <= TOPE_GOLES; k++) { pa.push(probGoles(xgA, k)); pb.push(probGoles(xgB, k)); }
  let l = 0, e = 0, v = 0;
  for (let a = 0; a <= TOPE_GOLES; a++) for (let b = 0; b <= TOPE_GOLES; b++) { const q = pa[a] * pb[b]; if (a > b) l += q; else if (a === b) e += q; else v += q; }
  const s = l + e + v;
  return { l: l / s, e: e / s, v: v / s };
}
export function pronosticoDeLiga(L, fixtureId) {
  const g = golEsperadoDeLiga(L, fixtureId);
  return g ? exacto(g.xgA, g.xgB) : null;
}

/* ─── qué partidos, y cómo se rotulan ─────────────────────────────────────
   Los mismos que toma la app (mam.js, partidosFutbol): los que no terminaron
   ni se suspendieron. Acá, además, solo los que empiezan en los próximos días. */
const rondaCorta = r => String(r || "").replace(/^Regular Season\s*-\s*(\d+)$/i, "fecha $1").replace(/^Fecha\s+(\d+)$/i, "fecha $1").trim();
export function filasDeLiga(slug, L, ahora, dias = DIAS) {
  const out = [];
  for (const p of (L && L.partidos) || []) {
    if (!p || p.id == null || !p.fecha) continue;
    const est = String(p.estado || "").toUpperCase();
    if (p.golL != null && p.golV != null && /FT|AET|PEN|FIN/.test(est)) continue;
    /* más estricto que la app: "PST" es como la API dice postergado, y la app solo mira "POSTP". Un partido
       postergado, suspendido, dado por ganado o sin fecha firme no puede entrar a un desafío. */
    if (/^(PST|POSTP|CANC|SUSP|ABD|AWD|WO|TBD|INT)/.test(est)) continue;
    const empieza = Date.parse(p.fecha);
    if (!(empieza > ahora && empieza < ahora + dias * 864e5)) continue;
    const r = pronosticoDeLiga(L, p.id);
    if (!r) continue;
    const red = x => Math.round(x * 1000) / 1000;
    out.push({ liga: slug, partido: String(p.id), empieza: new Date(empieza).toISOString(),
      local: nombreDeEquipo(L, p.local), visita: nombreDeEquipo(L, p.visita),
      rotulo: [L.nombre || slug, rondaCorta(p.ronda)].filter(Boolean).join(" · ").slice(0, 80),
      l: red(r.l), e: red(r.e), v: red(r.v), calibrada: !!L.calibrada });
  }
  return out;
}

/* ─── guardar ─────────────────────────────────────────────────────────────
   Un renglón por partido (liga + id). Lo que ya estaba se pisa con el número
   nuevo; lo que empezó hace más de tres días se borra. Devuelve qué pasó. */
export async function guardar({ supabaseUrl, serviceKey, filas, ahora = Date.now(), fetchFn = fetch, log = () => {} }) {
  try {
    const cab = { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" };
    const sello = new Date(ahora).toISOString();
    if (filas.length) {
      const r = await fetchFn(supabaseUrl + "/rest/v1/modelo_futbol?on_conflict=liga,partido", { method: "POST",
        headers: { ...cab, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(filas.map(f => ({ ...f, actualizado: sello }))) });
      if (!r.ok) { log("  (número de fútbol: Supabase no lo guardó, HTTP " + r.status + ")"); return "no-guardo"; }
    }
    const viejo = new Date(ahora - 3 * 864e5).toISOString();
    await fetchFn(supabaseUrl + "/rest/v1/modelo_futbol?empieza=lt." + encodeURIComponent(viejo), { method: "DELETE", headers: { ...cab, Prefer: "return=minimal" } });
    return "guardado";
  } catch (e) { log("  (número de fútbol: no se pudo guardar, sigo igual)"); return "fallo"; }
}

/* ─── cuando se lo llama suelto ─────────────────────────────────────────── */
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const DATOS = new URL("./sitio/datos/", import.meta.url);
    let SITIO = {}; try { SITIO = JSON.parse(readFileSync(new URL("./sitio.json", import.meta.url))); } catch (e) {}
    const serviceKey = process.env.SUPABASE_SERVICE_KEY || "", supabaseUrl = SITIO.supabase?.url;
    const archivos = existsSync(DATOS) ? readdirSync(DATOS).filter(n => /^liga-[a-z0-9-]+\.js$/.test(n)) : [];
    const ahora = Date.now(); let filas = [], ligas = 0;
    for (const n of archivos) {
      try { const x = leerLiga(readFileSync(new URL(n, DATOS), "utf8")); if (!x) continue; const f = filasDeLiga(x.slug, x.liga, ahora); if (f.length) ligas++; filas = filas.concat(f); }
      catch (e) { console.log("  (número de fútbol: no pude leer " + n + ")"); }
    }
    if (!archivos.length) console.log("  (número de fútbol: todavía no hay archivos de liga)");
    else if (!serviceKey || !supabaseUrl) console.log("  (número de fútbol: " + filas.length + " partidos calculados; no se guardan, falta " + (!serviceKey ? "SUPABASE_SERVICE_KEY" : "supabase.url") + ")");
    else {
      const r = await guardar({ supabaseUrl, serviceKey, filas, ahora, log: m => console.log(m) });
      if (r === "guardado") console.log("  número de fútbol: " + filas.length + " partidos de " + ligas + " ligas, guardados en Supabase");
    }
  } catch (e) { console.log("  (número de fútbol: falló, sigo igual · " + e.message + ")"); }
  process.exit(0);
}

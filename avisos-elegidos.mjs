/* ══════════════════════════════════════════════════════════════════════════
   EL AVISO DE LOS ELEGIDOS (25/11/2026)
     node avisos-elegidos.mjs          lo llama publicar.mjs en cada ronda (cada 15 minutos)

   La página armael11.com/elegidos.html tiene un botón "Activar avisos": el
   teléfono se suscribe (aviso web, el mismo service worker del sitio) y
   queda anotado en la tabla `aviso_tema` con el tema 'elegidos'. Este archivo
   manda dos avisos por día, como máximo:

     · a la tarde, cuando ya están guardados los elegidos de hoy:
       "Los elegidos de hoy · Warriors 75 %, Rockets 74 %, Knicks 71 %. El primero, a las 21:30."
       (la hora va en la del teléfono de cada uno: ver `cuerpoLocal`)
     · a la mañana, cuando los de ayer ya tienen resultado:
       "Anoche: 3 de 3 · Van 20 de 26 desde el 12/11. Los de hoy salen a las 19:00."

   CÓMO NO REPITE. Antes de mandar anota el envío en `canal_envio` (un renglón
   por día, tipo y canal 'web'; la tabla no deja dos iguales). Si el renglón ya
   está, otra ronda ya lo mandó y esta no hace nada.

   CUÁNDO CALLA. De noche no se avisa a nadie. Los elegidos se avisan solo si
   todavía queda alguno por empezar; el resultado, solo el de ayer y solo a la
   mañana (si se resolvió tarde, no se manda un "anoche" a las seis de la tarde).

   Nunca rompe la publicación: si falta una clave lo dice y termina bien.
   Usa el cifrado y la firma de avisos.mjs, que están probados contra el RFC.

   LA CLAVE, TAMBIÉN EN SUPABASE (8/12/2026). El aviso puntual lo manda la
   función `aviso-elegidos` de Supabase, que necesita la misma clave privada
   que esta ronda tiene como secreto de GitHub. Para no copiarla a mano, esta
   ronda se la entrega: revisa que sea la que corresponde a la pública de
   sitio.json y la guarda cifrada en la base (`guardar_clave_avisos`, que solo
   acepta la service key). Si ya está guardada la misma, no la vuelve a mandar.
   La clave no se escribe en el log ni en ningún archivo.
   ══════════════════════════════════════════════════════════════════════════ */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createECDH, createHash } from "node:crypto";
import { entregar } from "./avisos.mjs";

const AR = "America/Argentina/Buenos_Aires";
export const diaAR = ms => new Intl.DateTimeFormat("en-CA", { timeZone: AR, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
export const horaAR = ms => +new Intl.DateTimeFormat("en-GB", { timeZone: AR, hour: "numeric", hour12: false }).format(new Date(ms));
const relojAR = iso => new Intl.DateTimeFormat("es-AR", { timeZone: AR, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const fechaCorta = dia => new Intl.DateTimeFormat("es", { timeZone: "UTC", day: "numeric", month: "numeric" }).format(new Date(dia + "T12:00:00Z"));
const diaAntes = dia => new Date(Date.parse(dia + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
const elegido = f => +f.eleccion === 1 ? f.local : f.visita;
const salio = f => f.resultado != null && +f.resultado === +f.eleccion;
const pct = p => Math.round(+p * 100);
/* 1/12/2026: los elegidos salen a las 19:00 de Argentina (22:00 UTC, siempre: Argentina no cambia la hora). Y como
   la gente mira desde varios países, cada aviso lleva dos textos: `cuerpo`, con la hora de Argentina dicha, y
   `cuerpoLocal`, con la hora como "{h:ISO}" para que el service worker la escriba con el reloj del teléfono. */
export const PUBLICA_UTC = 22;
const cuandoPublica = dia => dia + "T" + PUBLICA_UTC + ":00:00Z";
const soloElegidos = filas => filas.filter(f => f.tipo === "elegido").sort((a, b) => a.orden - b.orden);

/* ─── qué decir ───────────────────────────────────────────────────────────
   Dos funciones puras: de las filas de `elegido` al título y el cuerpo. Sin
   promesas ni adjetivos: los nombres, los números y la hora. */
export function avisoElegidos(filasHoy, ahora) {
  const top = soloElegidos(filasHoy);
  const porJugar = top.filter(f => Date.parse(f.empieza) > ahora);
  if (!top.length || !porJugar.length) return null;
  const primero = porJugar.map(f => f.empieza).sort()[0];
  return { titulo: top.length === 1 ? "El elegido de hoy" : "Los elegidos de hoy",
           cuerpo: top.map(f => elegido(f) + " " + pct(f.p) + " %").join(", ") + ". El primero, a las " + relojAR(primero) + " de Argentina.",
           cuerpoLocal: top.map(f => elegido(f) + " " + pct(f.p) + " %").join(", ") + ". El primero, a las {h:" + new Date(primero).toISOString() + "}." };
}
export function avisoResultados(filasAyer, todas, hoy = null) {
  const top = soloElegidos(filasAyer);
  if (!top.length || top.some(f => f.resultado == null)) return null;
  const hechos = soloElegidos(todas).filter(f => f.resultado != null);
  const desde = hechos.map(f => f.dia).sort()[0];
  return { titulo: "Anoche: " + top.filter(salio).length + " de " + top.length,
           cuerpo: "Van " + hechos.filter(salio).length + " de " + hechos.length + " desde el " + fechaCorta(desde) + ". Los de hoy salen a las 19 h de Argentina.",
           cuerpoLocal: hoy ? "Van " + hechos.filter(salio).length + " de " + hechos.length + " desde el " + fechaCorta(desde) + ". Los de hoy salen a las {h:" + cuandoPublica(hoy) + "}." : null };
}

/* ─── qué toca mandar ahora ─────────────────────────────────────────────── */
export function pendientes(filas, ahora) {
  const hoy = diaAR(ahora), h = horaAR(ahora), lista = [];
  if (h >= 9 && h < 15) {
    const ayer = diaAntes(hoy), a = avisoResultados(filas.filter(f => f.dia === ayer), filas, hoy);
    if (a) lista.push({ dia: ayer, tipo: "resultados", ...a });
  }
  if (h >= 16 && h < 23) {
    const a = avisoElegidos(filas.filter(f => f.dia === hoy), ahora);
    if (a) lista.push({ dia: hoy, tipo: "elegidos", ...a });
  }
  return lista;
}

/* ─── mandar ──────────────────────────────────────────────────────────────
   Devuelve lo que hizo, para el log y para la prueba. */
export async function correr({ supabaseUrl, serviceKey, vapid, dominio, ahora = Date.now(), fetchFn = fetch, log = () => {} }) {
  const cab = { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" };
  const r = await fetchFn(supabaseUrl + "/rest/v1/elegido?select=dia,tipo,local,visita,eleccion,p,orden,empieza,resultado&deporte=eq.nba&order=dia.desc,orden.asc&limit=300", { headers: cab });
  if (!r.ok) throw new Error("no pude leer los elegidos: HTTP " + r.status);
  const hechos = [];
  for (const a of pendientes(await r.json(), ahora)) {
    /* primero se anota: si ya estaba anotado (409), otra ronda lo mandó */
    const anota = await fetchFn(supabaseUrl + "/rest/v1/canal_envio", { method: "POST", headers: { ...cab, Prefer: "return=minimal" },
      body: JSON.stringify({ dia: a.dia, tipo: a.tipo, canal: "web", texto: a.titulo + " · " + a.cuerpo, ok: false, detalle: "enviando" }) });
    if (anota.status === 409) continue;
    if (!anota.ok) { log("    aviso de " + a.tipo + ": no pude anotar el envío (HTTP " + anota.status + "), no mando"); continue; }
    const s = await fetchFn(supabaseUrl + "/rest/v1/aviso_tema?tema=eq.elegidos&select=endpoint,claves", { headers: cab });
    const lista = s.ok ? await s.json() : [];
    const texto = JSON.stringify({ titulo: a.titulo, cuerpo: a.cuerpo, ...(a.cuerpoLocal ? { cuerpoLocal: a.cuerpoLocal } : {}), url: (dominio || "") + "/elegidos.html?c=aviso", icono: "/mano-a-mano-192.png", tag: "elegidos" });
    let llegaron = 0, bajas = 0;
    for (const sus of lista) {
      try {
        const e = await entregar(sus, texto, vapid, { ttl: a.tipo === "elegidos" ? 4 * 3600 : 8 * 3600, fetchFn });
        if (e.ok) llegaron++;
        else if (e.murio) { bajas++; await fetchFn(supabaseUrl + "/rest/v1/aviso_tema?endpoint=eq." + encodeURIComponent(sus.endpoint), { method: "DELETE", headers: cab }); }
        else log("    aviso rebotado: HTTP " + e.status);
      } catch (e) { log("    aviso falló: " + e.message); }
    }
    const detalle = llegaron + " de " + lista.length + " entregados" + (bajas ? ", " + bajas + " dados de baja" : "");
    await fetchFn(supabaseUrl + "/rest/v1/canal_envio?dia=eq." + a.dia + "&tipo=eq." + a.tipo + "&canal=eq.web", { method: "PATCH", headers: { ...cab, Prefer: "return=minimal" }, body: JSON.stringify({ ok: true, detalle }) });
    log("    aviso de " + a.tipo + " (" + a.dia + "): " + detalle + " · " + a.titulo + " · " + a.cuerpo);
    hechos.push({ ...a, total: lista.length, llegaron, bajas });
  }
  return hechos;
}

/* ─── la clave, a Supabase ────────────────────────────────────────────────
   Devuelve qué pasó en una palabra (para el log y la prueba). Nunca tira y
   nunca escribe la clave: ni entera, ni un pedazo, ni su huella. */
export function publicaDe(privada) {
  const d = Buffer.from(String(privada), "base64url");
  if (d.length !== 32) throw new Error("la clave privada no mide 32 bytes");
  const e = createECDH("prime256v1"); e.setPrivateKey(d);
  return e.getPublicKey().toString("base64url");
}
export async function entregarClave({ supabaseUrl, serviceKey, privada, publica, fetchFn = fetch, log = () => {} }) {
  try {
    const p = String(privada || "").trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(p)) { log("  (clave de los avisos: el secreto VAPID_PRIVATE_KEY no tiene el formato esperado, no se entrega)"); return "formato"; }
    let mia = ""; try { mia = publicaDe(p); } catch (e) { mia = ""; }
    if (!mia || mia !== publica) { log("  (clave de los avisos: el secreto VAPID_PRIVATE_KEY no corresponde a la clave pública de sitio.json, no se entrega)"); return "no-corresponde"; }
    const cab = { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" };
    const h = await fetchFn(supabaseUrl + "/rest/v1/rpc/huella_clave_avisos", { method: "POST", headers: cab, body: "{}" });
    if (!h.ok) { log("  (clave de los avisos: Supabase no deja preguntar si ya está, HTTP " + h.status + ")"); return "sin-acceso"; }
    if ((await h.json()) === createHash("sha256").update(p).digest("hex")) return "ya-estaba";
    const g = await fetchFn(supabaseUrl + "/rest/v1/rpc/guardar_clave_avisos", { method: "POST", headers: cab, body: JSON.stringify({ p_clave: p }) });
    if (!g.ok) { log("  (clave de los avisos: Supabase no la guardó, HTTP " + g.status + ")"); return "no-guardo"; }
    log("  clave de los avisos: entregada a Supabase (corresponde a la pública del sitio)");
    return "entregada";
  } catch (e) { log("  (clave de los avisos: no se pudo entregar, sigo igual)"); return "fallo"; }
}

/* ─── cuando se lo llama suelto ─────────────────────────────────────────── */
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    let SITIO = {}; try { SITIO = JSON.parse(readFileSync(new URL("./sitio.json", import.meta.url))); } catch (e) {}
    const privada = process.env.VAPID_PRIVATE_KEY || "", serviceKey = process.env.SUPABASE_SERVICE_KEY || "";
    const publica = SITIO.avisos?.vapidPublica, contacto = SITIO.avisos?.contacto || "mailto:hola@armael11.com", supabaseUrl = SITIO.supabase?.url;
    const falta = [!privada && "VAPID_PRIVATE_KEY", !serviceKey && "SUPABASE_SERVICE_KEY", !publica && "avisos.vapidPublica en sitio.json", !supabaseUrl && "supabase.url"].filter(Boolean);
    if (falta.length) console.log("  (aviso de los elegidos: no se manda, falta " + falta.join(", ") + ")");
    else {
      const dominio = SITIO.dominio ? "https://" + SITIO.dominio : (SITIO.url || "");
      await entregarClave({ supabaseUrl, serviceKey, privada, publica, log: m => console.log(m) });
      const hechos = await correr({ supabaseUrl, serviceKey, vapid: { publica, privada, contacto }, dominio, log: m => console.log(m) });
      if (!hechos.length) console.log("  (aviso de los elegidos: nada para mandar ahora)");
    }
  } catch (e) { console.log("  (aviso de los elegidos: falló, sigo igual · " + e.message + ")"); }
  process.exit(0);
}

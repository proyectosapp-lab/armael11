/* PRUEBA DEL AVISO DE LOS ELEGIDOS · node probar-avisos-elegidos.mjs
   No manda nada a nadie: la red es de mentira. Mira qué se dice, cuándo se calla y que no se repita. */
import { avisoElegidos, avisoResultados, pendientes, correr } from "./avisos-elegidos.mjs";
import { nuevasClavesVapid } from "./avisos.mjs";
import { createECDH, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const casos = []; const caso = (n, ok, d = "") => casos.push([n, ok, d]);
const F = (dia, tipo, l, v, el, p, orden, emp, res) => ({ dia, tipo, local: l, visita: v, eleccion: el, p, orden, empieza: emp, resultado: res });
const AYER = [F("2026-11-24", "elegido", "Timberwolves", "Nets", 1, 0.9, 1, "2026-11-25T00:30:00Z", 1), F("2026-11-24", "elegido", "Kings", "Spurs", 2, 0.86, 2, "2026-11-25T03:00:00Z", 2), F("2026-11-24", "elegido", "Rockets", "Clippers", 1, 0.81, 3, "2026-11-25T01:30:00Z", 2), F("2026-11-24", "sorpresa", "76ers", "Trail Blazers", 2, 0.56, 9, "2026-11-25T00:00:00Z", 2)];
const HOY = [F("2026-11-25", "elegido", "Warriors", "Kings", 1, 0.754, 1, "2026-11-26T03:00:00Z", null), F("2026-11-25", "elegido", "Rockets", "Suns", 1, 0.741, 2, "2026-11-26T01:30:00Z", null), F("2026-11-25", "elegido", "Knicks", "Cavaliers", 1, 0.707, 3, "2026-11-26T00:30:00Z", null), F("2026-11-25", "sorpresa", "Hornets", "Bulls", 1, 0.582, 9, "2026-11-26T00:00:00Z", null)];
const T = iso => Date.parse(iso);

/* 1. qué se dice */
{ const a = avisoElegidos(HOY, T("2026-11-25T20:05:00Z"));
  caso("los elegidos: título, los tres con su número y la hora argentina del primero", a && a.titulo === "Los elegidos de hoy" && a.cuerpo === "Warriors 75 %, Rockets 74 %, Knicks 71 %. El primero, a las 21:30 de Argentina.", a && a.cuerpo);
  caso("y el mismo texto con la hora para que la escriba cada teléfono", a && a.cuerpoLocal === "Warriors 75 %, Rockets 74 %, Knicks 71 %. El primero, a las {h:2026-11-26T00:30:00.000Z}.", a && a.cuerpoLocal);
  caso("la sorpresa no va en el aviso", a && !/Hornets/.test(a.cuerpo));
  caso("con todos empezados no se avisa", avisoElegidos(HOY, T("2026-11-26T03:30:00Z")) === null);
  caso("con uno empezado, la hora es la del primero que falta", (avisoElegidos(HOY, T("2026-11-26T00:45:00Z")) || {}).cuerpo.endsWith("El primero, a las 22:30 de Argentina."));
  const r = avisoResultados(AYER, AYER.concat(HOY));
  caso("el resultado: cuántos salieron y el historial, sin la sorpresa", r && r.titulo === "Anoche: 2 de 3" && r.cuerpo === "Van 2 de 3 desde el 24/11. Los de hoy salen a las 19 h de Argentina.", r && r.titulo + " · " + r.cuerpo);
  caso("sin terminar no hay resultado", avisoResultados(HOY, HOY) === null);
  const todo = JSON.stringify([a, r]);
  caso("sin palabras prohibidas", !/apuesta|cuota|pick|fija|value|acert|ganá|prode|quiniela|premio|plata/i.test(todo)); }

/* 2. cuándo */
{ const filas = HOY.concat(AYER), tipos = iso => pendientes(filas, T(iso)).map(x => x.tipo).join(",");
  caso("a las 17:05 (hora argentina): los elegidos", tipos("2026-11-25T20:05:00Z") === "elegidos", tipos("2026-11-25T20:05:00Z"));
  caso("a las 10:35: el resultado de ayer", tipos("2026-11-25T13:35:00Z") === "resultados", tipos("2026-11-25T13:35:00Z"));
  caso("a las 3 de la mañana: nada", tipos("2026-11-25T06:00:00Z") === "");
  caso("a las 15:30, antes de que salgan: nada", tipos("2026-11-25T18:30:00Z") === "");
  caso("un resultado que se resolvió a la tarde no se manda como 'anoche'", pendientes(AYER, T("2026-11-25T21:00:00Z")).length === 0);
  caso("el resultado de anteayer no se manda", pendientes(AYER, T("2026-11-26T13:35:00Z")).length === 0); }

/* 3. el envío, con una red de mentira */
{ const sus = () => { const e = createECDH("prime256v1"); e.generateKeys(); const b = x => Buffer.from(x).toString("base64url"); return { p256dh: b(e.getPublicKey()), auth: b(randomBytes(16)) }; };
  const vapid = { ...nuevasClavesVapid(), contacto: "mailto:prueba@ejemplo.com" };
  const armar = (yaAnotado) => { const log = [], anotados = new Set(yaAnotado || []);
    const fetchFn = async (url, o = {}) => { const m = o.method || "GET"; log.push(m + " " + url.replace("https://x.supabase.co/rest/v1/", "").slice(0, 60));
      if (/\/elegido\?/.test(url)) return { ok: true, status: 200, json: async () => HOY.concat(AYER) };
      if (/\/canal_envio$/.test(url) && m === "POST") { const b = JSON.parse(o.body), k = b.dia + b.tipo + b.canal; if (anotados.has(k)) return { ok: false, status: 409 }; anotados.add(k); log.push("ANOTA " + k + " " + b.texto); return { ok: true, status: 201 }; }
      if (/\/canal_envio\?/.test(url) && m === "PATCH") { log.push("CIERRA " + JSON.parse(o.body).detalle); return { ok: true, status: 204 }; }
      if (/\/aviso_tema\?tema/.test(url)) return { ok: true, status: 200, json: async () => [{ endpoint: "https://push.ejemplo/vivo", claves: sus() }, { endpoint: "https://push.ejemplo/muerto", claves: sus() }] };
      if (/\/aviso_tema\?endpoint/.test(url) && m === "DELETE") { log.push("BORRA " + decodeURIComponent(url.split("eq.")[1])); return { ok: true, status: 204 }; }
      if (/push\.ejemplo\/vivo/.test(url)) { log.push("PUSH " + (o.headers.Authorization || "").slice(0, 5) + " " + o.headers["Content-Encoding"] + " ttl " + o.headers.TTL); return { ok: true, status: 201 }; }
      if (/push\.ejemplo\/muerto/.test(url)) return { ok: false, status: 410 };
      return { ok: false, status: 500 }; };
    return { log, fetchFn }; };
  let R = armar(); let h = await correr({ supabaseUrl: "https://x.supabase.co", serviceKey: "k", vapid, dominio: "https://armael11.com", ahora: T("2026-11-25T20:05:00Z"), fetchFn: R.fetchFn });
  caso("manda los elegidos: uno entregado y el muerto dado de baja", h.length === 1 && h[0].tipo === "elegidos" && h[0].llegaron === 1 && h[0].bajas === 1, JSON.stringify(h.map(x => [x.tipo, x.llegaron, x.bajas])));
  caso("anota el envío antes de mandar y lo cierra con la cuenta", R.log.findIndex(x => x.startsWith("ANOTA 2026-11-25elegidosweb")) < R.log.findIndex(x => x.startsWith("PUSH")) && R.log.some(x => x === "CIERRA 1 de 2 entregados, 1 dados de baja"), R.log.filter(x => /ANOTA|CIERRA/.test(x)).join(" | "));
  caso("va cifrado y firmado, con cuatro horas de vida", R.log.some(x => x === "PUSH vapid aes128gcm ttl 14400"), R.log.filter(x => x.startsWith("PUSH")).join());
  caso("borra la suscripción que ya no existe", R.log.includes("BORRA https://push.ejemplo/muerto"));
  R = armar(["2026-11-25elegidosweb"]); h = await correr({ supabaseUrl: "https://x.supabase.co", serviceKey: "k", vapid, ahora: T("2026-11-25T20:20:00Z"), fetchFn: R.fetchFn });
  caso("en la ronda siguiente no repite", h.length === 0 && !R.log.some(x => x.startsWith("PUSH")));
  R = armar(); h = await correr({ supabaseUrl: "https://x.supabase.co", serviceKey: "k", vapid, ahora: T("2026-11-25T06:00:00Z"), fetchFn: R.fetchFn });
  caso("de madrugada no anota ni manda nada", h.length === 0 && R.log.length === 1); }

/* 4. las 19 h, y la hora en el reloj de cada teléfono (1/12/2026) */
{ const r = avisoResultados(AYER, AYER.concat(HOY), "2026-11-25");
  caso("el resultado lleva la hora de publicación para que la escriba cada teléfono: 19:00 de Argentina son las 22:00 UTC", r && r.cuerpoLocal === "Van 2 de 3 desde el 24/11. Los de hoy salen a las {h:2026-11-25T22:00:00Z}.", r && r.cuerpoLocal);
  const p = pendientes(AYER.concat(HOY), T("2026-11-25T13:40:00Z"));
  caso("a la mañana, el aviso pendiente trae los dos textos", p.length === 1 && p[0].tipo === "resultados" && /19 h de Argentina/.test(p[0].cuerpo) && /\{h:2026-11-25T22:00:00Z\}/.test(p[0].cuerpoLocal));
  caso("a las 19:05 (hora argentina) tocan los elegidos", pendientes(AYER.concat(HOY), T("2026-11-25T22:05:00Z")).map(x => x.tipo).join() === "elegidos");
  /* el service worker de verdad, con un teléfono en cada país */
  const fuente = readFileSync(new URL("./sw.js", import.meta.url), "utf8");
  const mostrar = (datos, zona) => { process.env.TZ = zona; const oyentes = {}; let visto = null;
    const yo = { addEventListener: (n, f) => { oyentes[n] = f; }, registration: { showNotification: (t, o) => { visto = { titulo: t, ...o }; return Promise.resolve(); } }, skipWaiting() {}, clients: { claim() {}, matchAll: async () => [], openWindow() {} }, location: { origin: "https://armael11.com" } };
    new Function("self", "caches", "fetch", "clients", fuente)(yo, {}, () => {}, yo.clients);
    oyentes.push({ data: { json: () => datos, text: () => "" }, waitUntil() {} }); return visto; };
  const a = avisoElegidos(HOY, T("2026-11-25T22:05:00Z")), carga = { titulo: a.titulo, cuerpo: a.cuerpo, cuerpoLocal: a.cuerpoLocal, tag: "elegidos" };
  caso("el teléfono de Argentina lee 21:30", mostrar(carga, "America/Argentina/Buenos_Aires").body === "Warriors 75 %, Rockets 74 %, Knicks 71 %. El primero, a las 21:30.", mostrar(carga, "America/Argentina/Buenos_Aires").body);
  caso("el de México lee 18:30", mostrar(carga, "America/Mexico_City").body.endsWith("El primero, a las 18:30."), mostrar(carga, "America/Mexico_City").body);
  caso("el de España lee 01:30", mostrar(carga, "Europe/Madrid").body.endsWith("El primero, a las 01:30."), mostrar(carga, "Europe/Madrid").body);
  caso("y el resultado en México dice que los de hoy salen a las 16:00", mostrar({ titulo: r.titulo, cuerpo: r.cuerpo, cuerpoLocal: r.cuerpoLocal }, "America/Mexico_City").body === "Van 2 de 3 desde el 24/11. Los de hoy salen a las 16:00.", mostrar({ titulo: r.titulo, cuerpo: r.cuerpo, cuerpoLocal: r.cuerpoLocal }, "America/Mexico_City").body);
  caso("un aviso sin la hora local (el del once del DT) se muestra como siempre", mostrar({ titulo: "Salió el once de Talleres", cuerpo: "El DT puso 4-2-3-1." }, "America/Mexico_City").body === "El DT puso 4-2-3-1." && mostrar({}, "UTC").body === "Salió el once del DT.");
  caso("si la hora viene rota, cae en el texto con la hora de Argentina", mostrar({ titulo: "x", cuerpo: "El primero, a las 21:30 de Argentina.", cuerpoLocal: "El primero, a las {h:no-es-una-fecha}." }, "UTC").body === "El primero, a las 21:30 de Argentina.");
  process.env.TZ = "UTC"; }

let mal = 0; for (const [n, ok, d] of casos) { console.log((ok ? "  ✓ " : "  ✗ ") + n + (ok || !d ? "" : "  → " + d)); if (!ok) mal++; }
console.log(mal ? "\naviso de los elegidos: " + mal + " fallaron" : "\naviso de los elegidos: " + casos.length + " pruebas, todo bien"); process.exit(mal ? 1 : 0);

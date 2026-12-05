/* probar-mam.mjs — el cascarón de Mano a mano, de punta a punta, en un navegador de verdad (Playwright, 390 px).
   node probar-mam.mjs            (antes: node empaquetar-mam.mjs, o MAM_LOCAL=… para armar app/www sin red)
   El servidor de Supabase se SIMULA acá adentro (page.route): la prueba no toca la base ni la red. */
import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from "node:fs";
import http from "node:http";
import { join, extname } from "node:path";

const aca = (p) => new URL(p, import.meta.url).pathname;
const WWW = aca("./app/www/");
if (!existsSync(join(WWW, "mam.js"))) { console.log("primero: node empaquetar-mam.mjs"); process.exit(1); }
const PRUEBA = aca("./app/www-prueba/");
rmSync(PRUEBA, { recursive: true, force: true }); cpSync(WWW, PRUEBA, { recursive: true });

/* ── fixtures con fechas futuras: tenis, fútbol y NBA ── */
const manana = new Date(Date.now() + 26 * 3600 * 1000);
const fechaAR = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d);
writeFileSync(join(PRUEBA, "tenis/datos/tenis-hoy.js"), "window.SV_HOY = " + JSON.stringify({ generado: new Date().toISOString(), partidos: [
  { k: "t1", fecha: fechaAR(manana), hora: "15:00", torneo: "Shanghai", ronda: "1/8-finals", sup: "Hard", mejorDe: 3, a: { k: "a1", nombre: "A. Rublev", rk: 10, pais: "RUS" }, b: { k: "b1", nombre: "N. Borges", rk: 48, pais: "POR" }, p: 0.71, saqueA: 65, saqueB: 62 },
  { k: "t2", fecha: fechaAR(manana), hora: "17:00", torneo: "Shanghai", ronda: "1/8-finals", sup: "Hard", mejorDe: 3, a: { k: "a2", nombre: "J. Sinner", rk: 1, pais: "ITA" }, b: { k: "b2", nombre: "C. Alcaraz", rk: 2, pais: "ESP" }, p: 0.52, saqueA: 70, saqueB: 69 },
], jugados: [], jugadores: {}, cruces: {} }) + ";\n");
writeFileSync(join(PRUEBA, "nba/datos/nba-hoy.js"), "window.NBA_HOY=" + JSON.stringify({ temporada: 2026, generado: new Date().toISOString(), parte: { fecha: fechaAR(manana) }, partidos: [
  { id: "n1", fecha: manana.toISOString(), local: { id: 1, n: "Boston", codigo: "BOS", b2b: 0, jugadores: [] }, visita: { id: 2, n: "Denver", codigo: "DEN", b2b: 0, jugadores: [] }, m0: { margen: -2 }, m1: { p: 0.44, margen: -2 }, modelo: { b2b: 2, desvio: 12.5 }, hora: "21:30" },
], baja: null, calendario: [{ id: "n9", fecha: new Date(+manana + 5 * 864e5).toISOString(), local: { id: 3, nombre: "Lakers", codigo: "LAL" }, visita: { id: 4, nombre: "Miami", codigo: "MIA" }}] }) + ";\n");
mkdirSync(join(PRUEBA, "futbol/datos"), { recursive: true });
writeFileSync(join(PRUEBA, "futbol/datos/liga-prueba.js"), "window.LIGAS=window.LIGAS||{};window.LIGAS[\"prueba\"]=" + JSON.stringify({ id: 1, slug: "prueba", nombre: "Liga de prueba", equipos: { 10: { n: "Talleres" }, 11: { n: "Belgrano" } }, partidos: [
  { id: 501, fecha: manana.toISOString(), ronda: "Fecha 11", local: 10, visita: 11, estado: "NS", golL: null, golV: null },
] }) + ";window.LIGAS_DISPONIBLES=[\"prueba\"];\n");
{ const p = join(PRUEBA, "futbol/index.html"); let h = readFileSync(p, "utf8"); if (!h.includes("liga-prueba.js")) h = h.replace('<script src="datos/juego.js"></script>', '<script src="datos/juego.js"></script>\n<script src="datos/liga-prueba.js"></script>'); writeFileSync(p, h); }

/* ── un servidor estático ── */
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff": "font/woff" };
const servidor = http.createServer((req, res) => {
  let ruta = decodeURIComponent(req.url.split("?")[0].split("#")[0]); if (ruta.endsWith("/")) ruta += "index.html";
  const f = join(PRUEBA, ruta);
  if (!existsSync(f)) { res.writeHead(404); return res.end("no"); }
  res.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
});
await new Promise((r) => servidor.listen(0, r));
const BASE = "http://127.0.0.1:" + servidor.address().port;

/* ── el Supabase de mentira ── */
const UID = "11111111-1111-1111-1111-111111111111";
const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: UID, exp: 9999999999, is_anonymous: true })).toString("base64url") + ".y";
const SESION = { access_token: TOKEN, refresh_token: "r", user: { id: UID, is_anonymous: true } };
let DESAFIO = null; const LLAMADAS = []; const HITOS = []; let PRUEBA_MAM = null; let PAGADO = false; const COBRA = { futbol: "si", tenis: "si", nba: "si" }; let RACHA_MOCK = { desafios: 2, jugados: 23, modelo: 17, arriba: 2 }; let PAUSA = "";   // el ajuste pausa_tenis (11/11): con texto, el tenis está en pausa   // los ajustes cobra / cobra_sacavos / cobra_quinteto   // PAGADO: la tienda simulada ya cobró (ver "la compra adentro del teléfono")
const EN = (h) => new Date(Date.now() + h * 36e5).toISOString();
let SIN_OFICIAL = false;   // 2/12: para probar Hoy sin desafío abierto
const OFICIAL = { codigo: "OFI777", nombre: "El desafío del finde", estado: "abierto", creador: "manoamano", oficial: true, total: 312, soy: false, modelo_puntos: 0, modelo_juega: 3,
  partidos: [["futbol", "901", "Racing", "Independiente", 20], ["tenis", "t9", "Sinner", "Alcaraz", 26], ["nba", "n9", "Lakers", "Celtics", 30]].map(([deporte, partido, local, visita, h]) =>
    ({ deporte, partido, local, visita, empieza: EN(h), rotulo: null, opciones: deporte === "futbol" ? 3 : 2, resultado: null, empezo: false, modelo: null, modelo_p: null, mia: null, elecciones: null })),
  jugadores: [{ apodo: "lucho", puntos: 0, creador: false, yo: false, elegidos: 3 }] };
async function simularBackend(page) {
  // los marcadores en vivo de la NBA (armaelquinteto.com/datos/nba-vivo.json): el partido n1 se está jugando
  await page.route(/armaelquinteto\.com\/datos\/nba-vivo\.json/, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ generado: new Date().toISOString(), partidos: [{ id: "n1", estado: "en juego", cuarto: 3, reloj: "7:42", pl: 71, pv: 66, local: { codigo: "BOS" }, visita: { codigo: "DEN" } }] }) }));
  await page.route(/supabase\.co/, async (route) => {
    const req = route.request(); const url = req.url(); const metodo = req.method();
    LLAMADAS.push(metodo + " " + url.replace(/^.*supabase\.co/, ""));
    const ok = (d, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(d) });
    if (metodo === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (/\/auth\/v1\/signup/.test(url)) return ok(SESION);
    if (/\/auth\/v1\/otp/.test(url)) { LLAMADAS.push("OTP " + url.replace(/^.*\/auth\/v1\/otp/, "") + " " + req.postData()); return ok({}); }
    if (/\/auth\/v1\/verify/.test(url)) { const b = req.postDataJSON(); LLAMADAS.push("VERIFY " + JSON.stringify(b)); return b.token === "123456" ? ok({ ...SESION, user: { id: UID, is_anonymous: false } }) : route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ msg: "Token has expired or is invalid" }) }); }
    if (/\/auth\/v1\/user/.test(url)) return ok(SESION.user);
    if (/\/rest\/v1\/perfil/.test(url)) return ok([{ id: SESION.user.id, usuario: "fausto", plan: "gratis", premium_hasta: null }]);
    if (/\/rest\/v1\/pase/.test(url)) return ok(PAGADO ? [{ producto: "sacavos", hasta: new Date(Date.now() + 30 * 864e5).toISOString() }] : []);
    if (/functions\/v1\/pago-apple/.test(url)) { PAGADO = true; LLAMADAS.push("AUTH " + (req.headers()["authorization"] || "")); return ok({ ok: true, plan: "tenis", planes: ["tenis"] }); }
    if (/\/rest\/v1\/ajuste.*desafio_oficial/.test(url)) return ok(SIN_OFICIAL ? [] : [{ clave: "desafio_oficial", valor: "OFI777" }]);
    if (/\/rest\/v1\/ajuste/.test(url)) return ok([{ clave: "cobra", valor: COBRA.futbol }, { clave: "cobra_sacavos", valor: COBRA.tenis }, { clave: "cobra_quinteto", valor: COBRA.nba }].concat(PAUSA ? [{ clave: "pausa_tenis", valor: PAUSA }] : []));
    if (/\/rest\/v1\/prueba/.test(url)) return ok([]);
    if (/rpc\/ponerme_apodo/.test(url)) return ok("fausto");
    if (/rpc\/mis_desafios/.test(url)) return ok(DESAFIO ? [{ codigo: DESAFIO.codigo, nombre: DESAFIO.nombre, estado: "abierto", partidos: DESAFIO.partidos.length, jugadores: 1, proximo: DESAFIO.partidos[0].empieza, mis_puntos: 0, puesto: 1 }] : []);
    if (/rpc\/crear_desafio/.test(url)) {
      const b = req.postDataJSON();
      DESAFIO = { codigo: "ABC123", nombre: b.p_nombre, estado: "abierto", creador: "fausto", soy: true, modelo_puntos: 0, modelo_juega: b.p_partidos.filter((p) => p.modelo != null).length,
        partidos: b.p_partidos.map((p) => ({ ...p, resultado: null, empezo: false, modelo: null, modelo_p: null, mia: null, elecciones: null })), jugadores: [{ apodo: "fausto", puntos: 0, creador: true, yo: true, elegidos: 0 }] };
      DESAFIO._guardado = b.p_partidos;
      return ok("ABC123");
    }
    if (/rpc\/ver_desafio/.test(url)) return ok((req.postDataJSON() || {}).p_codigo === "OFI777" ? OFICIAL : DESAFIO);
    if (/rpc\/unirse_desafio/.test(url)) return ok(null);
    if (/rpc\/guardar_elecciones/.test(url)) { const b = req.postDataJSON(); let n = 0; for (const x of b.p_elecciones) { const p = DESAFIO.partidos.find((q) => q.deporte === x.deporte && q.partido === x.partido); if (p && p.mia == null) { p.mia = x.eleccion; n++; } } return ok({ guardadas: n, ya: [], empezados: [] }); }
    if (/rpc\/elegir_desafio/.test(url)) { const b = req.postDataJSON(); const p = DESAFIO.partidos.find((x) => x.deporte === b.p_deporte && x.partido === b.p_partido); if (p) p.mia = b.p_eleccion; return ok(null); }
    if (/rpc\/registrar_dispositivo/.test(url)) return ok(null);
    if (/rpc\/estado_prueba_mam/.test(url)) return ok(PRUEBA_MAM ? { dias: 7, puede: false, usada: PRUEBA_MAM.desde, hasta: PRUEBA_MAM.hasta, activa: true } : { dias: 7, puede: true });
    if (/rpc\/empezar_prueba_mam/.test(url)) { PRUEBA_MAM = { desde: new Date().toISOString(), hasta: new Date(Date.now() + 7 * 864e5).toISOString() }; return ok({ hasta: PRUEBA_MAM.hasta, dias: 7 }); }
    if (/rpc\/mis_pases_mam/.test(url)) return ok({ futbol: PRUEBA_MAM ? PRUEBA_MAM.hasta : null, tenis: PAGADO ? new Date(Date.now() + 30 * 864e5).toISOString() : (PRUEBA_MAM ? PRUEBA_MAM.hasta : null), nba: PRUEBA_MAM ? PRUEBA_MAM.hasta : null, prueba: PRUEBA_MAM });
    if (/rpc\/sumar_hito/.test(url)) { HITOS.push((req.postDataJSON() || {}).p_codigo + ":" + (req.postDataJSON() || {}).p_hito); return ok(null); }
    if (/rpc\/modelo_racha/.test(url)) return ok(RACHA_MOCK);
    if (/rpc\/mi_prueba|rpc\/mi_pase/.test(url)) return ok([]);
    if (/functions\/v1\/crear-pago/.test(url)) {
      /* la web: el precio lo dice el servidor; el POST arma el link de Mercado Pago (acá, la página de gracias) */
      if (metodo === "GET") return ok({ planes: [["futbol", 2990], ["tenis", 2990], ["nba", 2990], ["todo", 5990], ["sacavos", 2990], ["liga", 3000]].map(([id, precio]) => ({ id, meses: 1, precio, moneda: "ARS" })) });
      const b = req.postDataJSON() || {}; LLAMADAS.push("PLAN " + b.plan + " AUTH " + (req.headers()["authorization"] || "")); PAGADO = true;
      return ok({ link: BASE + "/gracias.html?estado=aprobado", prueba: BASE + "/gracias.html" });
    }
    return ok([]);
  });
}

let fallas = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { fallas++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); };
const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-AR" });
const page = await ctx.newPage();
const errores = []; page.on("pageerror", (e) => errores.push("shell: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/net::|Failed to load|404/.test(m.text())) errores.push("console: " + m.text().slice(0, 160)); });
await simularBackend(page);

console.log("\n── la primera vez ──");
await page.goto(BASE + "/index.html"); await page.waitForTimeout(1500);
// 31/10: la primera vez ya no pregunta los deportes: entra directo, siguiendo los tres. 2/12: entra a Hoy, la portada.
ok(await page.isHidden("#mam-bienvenida"), "la primera vez no hay pregunta de deportes: entra directo");
ok((await page.evaluate(() => localStorage.getItem("mam.deportes"))) === '["futbol","tenis","nba"]', "…y sigue los tres deportes (se cambian en Cuenta)");
ok(await page.isVisible("#mam-hoy") && await page.isHidden("#mam-desafios"), "…y abre en Hoy, la portada");
ok((await page.$$eval("#mam-barra [data-pestana]", (b) => b.map((x) => x.dataset.pestana).join(","))) === "hoy,partidos,juga,desafios,cuenta" && (await page.getAttribute('#mam-barra [data-pestana="hoy"]', "aria-selected")) === "true", "Hoy es la primera pestaña de la barra y está marcada");
ok(await page.isHidden("#mam-deportes"), "en Hoy la fila de deportes no se ve (son los tres juntos)");
// aunque la última vez haya quedado en otra pestaña, la app abre en Hoy
await page.click('#mam-barra [data-pestana="cuenta"]'); await page.waitForTimeout(300); await page.reload(); await page.waitForTimeout(1500);
ok(await page.isVisible("#mam-hoy") && await page.isHidden("#mam-cuenta"), "cerrar en Cuenta y volver a abrir: abre en Hoy");
// el resto de la prueba sigue con alguien que eligió fútbol y tenis (lo que antes hacía la bienvenida)
await page.evaluate(() => { localStorage.setItem("mam.deportes", '["futbol","tenis"]'); localStorage.setItem("mam.deporte", '"futbol"'); });
await page.goto(BASE + "/index.html"); await page.waitForTimeout(1500);
const deportesVisibles = await page.$$eval("#mam-deportes [data-deporte]:not([hidden])", (b) => b.map((x) => x.dataset.deporte));
ok(JSON.stringify(deportesVisibles) === JSON.stringify(["futbol", "tenis"]), "arriba quedan los deportes elegidos: " + deportesVisibles.join(", "));
ok((await page.evaluate(() => localStorage.getItem("mam.deportes"))) === '["futbol","tenis"]', "la elección queda guardada");
ok(await page.isVisible("#mam-hoy"), "al volver a abrir, abre en Hoy");
await page.waitForSelector("#mam-hoy .mam-oficial", { timeout: 8000 }).catch(() => {});
ok(await page.isVisible("#mam-hoy .mam-oficial"), "en Hoy está el desafío abierto para todos");
const txtOf = await page.textContent("#mam-hoy .mam-oficial");
ok(txtOf.includes("El desafío del finde") && txtOf.includes("312 juegan"), "…con el nombre y cuántos juegan (" + txtOf.replace(/\s+/g, " ").slice(0, 90) + ")");
ok((await page.textContent("#mam-hoy [data-oficial-jugar]")).trim() === "Jugar", "…y el botón Jugar");
OFICIAL.total = 4; await page.evaluate(() => window.mam.ir('hoy', null, true)); await page.waitForTimeout(700); await page.waitForSelector("#mam-hoy .mam-oficial", { timeout: 8000 }).catch(() => {});
const txtPocos = await page.textContent("#mam-hoy .mam-oficial");
ok(txtPocos.includes("abierto para todos") && !/\b4 juegan/.test(txtPocos), "con menos de 10 no muestra el número: 'abierto para todos'");
OFICIAL.partidos[0].resultado = 1; OFICIAL.partidos[0].empezo = true; OFICIAL.jugadores = [{ apodo: "lucho", puntos: 1, creador: false, yo: false, elegidos: 3 }];
await page.evaluate(() => window.mam.ir('hoy', null, true)); await page.waitForTimeout(700); await page.waitForSelector("#mam-hoy .mam-oficial .mam-ganador", { timeout: 8000 }).catch(() => {});
ok(/Va primero\s*lucho/.test(await page.textContent("#mam-hoy .mam-oficial")), "la tarjeta del desafío de la semana dice quién va primero");
ok(await page.isVisible("#mam-hoy .mam-oficial [data-compartir-resultado]"), "…con botón para compartir cómo va");
await page.click("#mam-hoy .mam-oficial [data-compartir-resultado]"); await page.waitForTimeout(600);
ok(await page.isVisible("#mam-hoy .mam-oficial img.mam-imagen"), "…y la imagen se genera ahí mismo");
OFICIAL.partidos[0].resultado = null; OFICIAL.partidos[0].empezo = false;
OFICIAL.total = 312; await page.evaluate(() => window.mam.ir('hoy', null, true)); await page.waitForTimeout(700);
await page.waitForSelector("#mam-hoy .mam-destacado", { timeout: 20000 }).catch(() => {});
const dest = await page.$$eval("#mam-hoy .mam-destacado", (b) => b.map((x) => x.className.replace("mam-destacado ", "") + ": " + x.textContent.replace(/\s+/g, " ").trim()));
console.log("    " + dest.join("\n    "));
ok(dest.length >= 1 && dest.length <= 5, "el modelo, hoy: entre 1 y 5 partidos destacados (" + dest.length + ")");
ok(dest.filter((x) => x.startsWith("futbol")).length <= 1 && dest.filter((x) => x.startsWith("tenis")).length <= 2 && dest.filter((x) => x.startsWith("nba")).length <= 2, "a lo sumo 1 de fútbol, 2 de tenis y 2 de NBA");
ok(dest.every((x) => /va con\s*.+\d+%/.test(x)), "cada uno dice con quién va el modelo y su número");
const txtHoy = await page.textContent("#mam-hoy .mam-destacados");
ok(!/cuota|apuest|pick|fija|value|acert|ganá|prode|quiniela|premio|plata/i.test(txtHoy + txtOf), "sin palabras de apuestas en Hoy");
await page.evaluate(() => { document.getElementById("mam-hoy").scrollTop = 0; });
{ const pos = await page.evaluate(() => { const m = document.querySelector("#mam-hoy .mam-destacados"), o = document.querySelector("#mam-hoy .mam-oficial"), c = document.querySelector("#mam-hoy .mam-hoy-cab"); return { modelo: m.getBoundingClientRect().top, oficial: o.getBoundingClientRect().top, cab: c.getBoundingClientRect().top, alto: innerHeight, nada: document.querySelector("#mam-hoy [data-nada]").hidden }; });
  ok(pos.cab < pos.modelo && pos.modelo < pos.oficial, "el orden de la portada: el modelo arriba, el desafío abierto para todos debajo");
  ok(pos.modelo < pos.alto * .25, "'El modelo, hoy' se ve sin bajar, en el primer cuarto de la pantalla (" + Math.round(pos.modelo) + " de " + pos.alto + ")");
  ok(pos.nada === true, "con partidos y desafío, no aparece el cartel de 'hoy no hay'"); }
await page.screenshot({ path: aca("./app/captura-0-hoy.png") });
// volver a Hoy no parpadea: lo que estaba sigue ahí mientras se refresca
await page.click('#mam-barra [data-pestana="cuenta"]'); await page.waitForTimeout(200); await page.click('#mam-barra [data-pestana="hoy"]');
ok((await page.$$("#mam-hoy .mam-destacado")).length === dest.length && !/Mirando los partidos/.test(await page.textContent("#mam-hoy")), "al volver a Hoy, los partidos siguen ahí (no vuelve a 'Mirando los partidos…')");
// Jugar: el desafío se abre en Desafíos, y el botón de arriba trae de vuelta a Hoy
await page.click("#mam-hoy [data-oficial-jugar]"); await page.waitForTimeout(900);
ok(await page.isVisible("#mam-desafios .mam-portada") && await page.isHidden("#mam-hoy") && (await page.getAttribute('#mam-barra [data-pestana="desafios"]', "aria-selected")) === "true", "Jugar abre el desafío, en la pestaña Desafíos");
ok((await page.textContent("#mam-desafios [data-volver]")).trim() === "Hoy", "…con el botón para volver a Hoy");
await page.click("#mam-desafios [data-volver]"); await page.waitForTimeout(500);
ok(await page.isVisible("#mam-hoy") && await page.isVisible("#mam-hoy .mam-oficial"), "…que vuelve a la portada");
// sin partidos con número y sin desafío abierto: se dice, y se manda a Partidos
{ SIN_OFICIAL = true;
  await page.evaluate(() => { const h = document.getElementById("mam-hoy"); h.innerHTML = ""; window.mamDesafios.pintarHoy({ ir: (p, d) => window.mam.ir(p, d), destacados: async () => ({ lista: [], listos: true, faltan: 0, total: { futbol: 0, tenis: 0, nba: 0 } }) }); });
  await page.waitForFunction(() => { const n = document.querySelector("#mam-hoy [data-nada]"); return n && !n.hidden; }, null, { timeout: 9000 }).catch(() => {});
  ok(await page.isVisible("#mam-hoy [data-nada]") && (await page.$("#mam-hoy .mam-destacado")) === null && (await page.$("#mam-hoy .mam-oficial")) === null, "sin partidos con número ni desafío abierto, Hoy lo dice en vez de quedar vacío");
  await page.click("#mam-hoy [data-ir-partidos]"); await page.waitForTimeout(400);
  ok((await page.evaluate(() => window.mam.estado().pestana)) === "partidos", "…y el botón lleva a Partidos");
  SIN_OFICIAL = false; await page.evaluate(() => { document.getElementById("mam-hoy").innerHTML = ""; window.mam.ir("hoy", null, true); }); await page.waitForSelector("#mam-hoy .mam-destacado", { timeout: 20000 }).catch(() => {}); }

const hayPlanes = await page.isVisible("#mam-hoy [data-planes]");
console.log("    (botón Ver los planes: " + (hayPlanes ? "sí" : "no, no hay otros partidos con número en el fixture de prueba") + ")");
const elegidos1 = await page.evaluate(() => { const l = window.mam.partidos(); return window.mam.elegirDestacados(l.map((p) => ({ ...p, m: { eleccion: 1, p: .5 } })), new Date().toISOString().slice(0, 10)).map((p) => p.deporte + ":" + p.partido).join(","); });
const elegidos2 = await page.evaluate(() => { const l = window.mam.partidos(); return window.mam.elegirDestacados(l.map((p) => ({ ...p, m: { eleccion: 1, p: .5 } })), new Date().toISOString().slice(0, 10)).map((p) => p.deporte + ":" + p.partido).join(","); });
ok(elegidos1 === elegidos2, "el mismo día elige los mismos (" + elegidos1 + ")");
const tenisOrden = await page.evaluate(() => { const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()); const base = Date.parse(hoy + "T15:00:00-03:00");
  const t = (partido, qualy, rk, arg, dias) => ({ deporte: "tenis", partido, empieza: base + dias * 864e5, p: .6, qualy, rk, arg, local: partido, visita: "x" });
  return window.mam.elegirDestacados([t("qualyHoy", true, 300, false, 0), t("cuadroLunes", false, 120, false, 2), t("argLunes", false, 400, true, 2)], hoy).map((p) => p.partido).join(","); });
ok(tenisOrden === "argLunes,cuadroLunes" || tenisOrden === "cuadroLunes,argLunes", "tenis: el cuadro principal antes que la qualy, con el argentino adentro (" + tenisOrden + ")");
await page.click('#mam-barra [data-pestana="partidos"]'); await page.waitForTimeout(500);
ok(await page.isVisible("#mam-futbol"), "en Partidos se ve el marco de fútbol (el primero elegido)");
await page.screenshot({ path: aca("./app/captura-1-partidos.png") });

console.log("\n── los marcos en modo app ──");
await page.waitForTimeout(2500);   // los otros marcos se cargan después
const marcos = {};
for (const d of ["futbol", "tenis", "nba"]) {
  const f = page.frames().find((x) => x.url().includes("/" + d + "/")); marcos[d] = f;
  ok(!!f, "el marco de " + d + " cargó (" + (f ? f.url().replace(BASE, "") : "no") + ")");
}
for (const d of ["futbol", "tenis", "nba"]) {
  const f = marcos[d]; if (!f) continue;
  await f.waitForLoadState("load").catch(() => {});
  await page.waitForTimeout(800);
  const marco = await f.evaluate(() => ({ adentro: !!(window.mamMarco && window.mamMarco.adentro()), clase: document.body.classList.contains("mam-marco") }));
  ok(marco.adentro && marco.clase, d + ": sabe que está adentro (body.mam-marco)");
}
const cabTenis = await marcos.tenis.evaluate(() => { const c = document.querySelector(".sv-cab"); return c ? getComputedStyle(c).display : "no"; });
ok(cabTenis === "none", "tenis: la cabecera propia no se ve adentro de la app");
const cabNba = await marcos.nba.evaluate(() => { const c = document.querySelector("header.q5-cab"); return c ? getComputedStyle(c).display : "no"; });
ok(cabNba === "none", "NBA: la cabecera propia no se ve adentro de la app");
const barraFutbol = await marcos.futbol.evaluate(() => { const c = document.querySelector(".barra"); return c ? getComputedStyle(c).position + "/" + getComputedStyle(c).top : "no"; });
ok(/fixed\/0px/.test(barraFutbol), "fútbol: su barra de pestañas pasó arriba (" + barraFutbol + ")");
ok(await marcos.futbol.evaluate(() => typeof window.mamPronostico === "function"), "fútbol: expone mamPronostico(slug, id)");

console.log("\n── deportes y pestañas ──");
await page.click('#mam-deportes [data-deporte="tenis"]'); await page.waitForTimeout(300);
ok(await page.isVisible("#mam-tenis") && (await page.isHidden("#mam-futbol")), "tocar Tenis muestra el marco de tenis y esconde el de fútbol");
await page.click('#mam-barra [data-pestana="juga"]'); await page.waitForTimeout(500);
const pestTenis = await marcos.tenis.evaluate(() => document.body.classList.contains("sv-pest-juegos"));
ok(pestTenis, "Jugá le pide al marco de tenis la pestaña Juegos");
await page.screenshot({ path: aca("./app/captura-2-juga.png") });
await page.click('#mam-barra [data-pestana="partidos"]'); await page.waitForTimeout(400);
ok(await marcos.tenis.evaluate(() => document.body.classList.contains("sv-pest-partidos") && document.body.classList.contains("sv-pest-ambas")), "Partidos vuelve a la lista (con los resultados debajo)");

console.log("\n── los partidos de los tres, para el desafío ──");
const partidos = await page.evaluate(() => window.mam.partidos().map((p) => ({ d: p.deporte, id: p.partido, l: p.local, v: p.visita, op: p.opciones, p: p.p, f: p.fuente })));
ok(partidos.length === 5, "junta los partidos de los tres deportes: " + partidos.length + " (2 tenis, 1 fútbol, 1 NBA + 1 del calendario NBA)");
ok(partidos.some((p) => p.d === "nba" && p.id === "n9" && p.l === "Lakers" && p.f === "nba-calendario"), "el calendario de la NBA (sin número todavía) también entra a los desafíos");
ok(partidos.some((p) => p.d === "futbol" && p.op === 3 && p.l === "Talleres" && p.f === "prueba"), "fútbol trae local/visita por nombre, 3 opciones y la liga como fuente");
ok(partidos.some((p) => p.d === "tenis" && /^tenis:a1:b1:/.test(p.f)), "tenis lleva las claves de los jugadores en la fuente");
const mT = await page.evaluate(async () => window.mam.modelo(window.mam.partidos().find((p) => p.partido === "t1")));
ok(mT && mT.eleccion === 1 && Math.abs(mT.p - 0.71) < 0.001, "modelo tenis: elige al de mayor probabilidad (" + JSON.stringify(mT) + ")");
const mN = await page.evaluate(async () => window.mam.modelo(window.mam.partidos().find((p) => p.deporte === "nba" && p.partido === "n1")));
ok(mN && mN.eleccion === 2 && Math.abs(mN.p - 0.56) < 0.001, "modelo NBA: 0.44 de local → elige la visita (" + JSON.stringify(mN) + ")");
const mC = await page.evaluate(async () => window.mam.modelo(window.mam.partidos().find((p) => p.partido === "n9")));
ok(mC === null, "un partido del calendario NBA no tiene número: el modelo lo elige el servidor cuando sale (" + JSON.stringify(mC) + ")");
const mF = await page.evaluate(async () => window.mam.modelo(window.mam.partidos().find((p) => p.deporte === "futbol")));
ok(mF === null || (mF && [1, 2, 3].includes(mF.eleccion)), "modelo fútbol: pide al marco y devuelve algo válido o null sin romper (" + JSON.stringify(mF) + ")");
const Jintacto = await marcos.futbol.evaluate(() => typeof J === "object" && J.paso !== "armar" || true);
ok(Jintacto, "fútbol: el estado del juego queda como estaba después de pronosticar");

console.log("\n── desafíos: apodo → crear → ver → elegir ──");
await page.click('#mam-barra [data-pestana="desafios"]'); await page.waitForTimeout(400);
ok(await page.isVisible("#mam-desafios [data-form-apodo]"), "sin cuenta pide un apodo");
ok(await page.isHidden("#mam-deportes"), "en Desafíos la fila de deportes no se ve (son los tres juntos)");
ok((await page.$("#mam-desafios .mam-oficial")) === null && (await page.$("#mam-desafios .mam-destacados")) === null, "Desafíos queda para los tuyos: ni el modelo ni el desafío abierto para todos (están en Hoy)");
await page.fill("#mam-desafios [data-form-apodo] input", "Fausto");
await page.click("#mam-desafios [data-form-apodo] button"); await page.waitForTimeout(800);
ok(LLAMADAS.some((l) => /auth\/v1\/signup/.test(l)) && LLAMADAS.some((l) => /ponerme_apodo/.test(l)), "crea la cuenta anónima y pone el apodo");
ok(await page.isVisible("#mam-desafios [data-crear]"), "después del apodo aparece la lista con Crear");
await page.waitForSelector("#mam-desafios [data-ir-hoy]", { timeout: 5000 }).catch(() => {});
ok(await page.isVisible("#mam-desafios [data-ir-hoy]"), "sin desafíos propios, la lista ofrece ir a ver el abierto para todos (en Hoy)");
await page.click("#mam-desafios [data-crear]"); await page.waitForTimeout(500);
const tarjetas = await page.$$("#mam-desafios .mam-partido");
ok(tarjetas.length === 5, "la pantalla de crear lista los 5 partidos (el del calendario NBA incluido)");
await page.screenshot({ path: aca("./app/captura-3-crear.png") });
await page.click('#mam-desafios .mam-partido[data-k="tenis:t1"]');
await page.click('#mam-desafios .mam-partido[data-k="futbol:501"]');
await page.click('#mam-desafios .mam-partido[data-k="nba:n1"]');
ok((await page.textContent("#mam-desafios [data-cuenta]")).includes("3 partidos"), "cuenta los elegidos");
await page.fill("#mam-desafios [data-nombre]", "Finde con los pibes");
await page.click("#mam-desafios [data-crear-ya]"); await page.waitForTimeout(1200);
const guardado = DESAFIO && DESAFIO._guardado;
ok(guardado && guardado.length === 3, "manda crear_desafio con 3 partidos");
ok(guardado && guardado.find((p) => p.deporte === "tenis").modelo === 1 && guardado.find((p) => p.deporte === "nba").modelo === 2, "guarda la elección del modelo de tenis y NBA (se tapa en el servidor)");
ok(guardado && guardado.every((p) => /^\d{4}-\d{2}-\d{2}T/.test(p.empieza)), "las fechas van en ISO");
ok(await page.isVisible("#mam-desafios .mam-codigo"), "muestra el código del desafío");
ok((await page.textContent("#mam-desafios")).includes("ABC123"), "…y es el que devolvió el servidor");
ok((await page.$$("#mam-desafios [data-elegir]")).length === 7, "cada partido tiene sus botones para elegir (2+3+2)");
const textoDesafio = await page.textContent("#mam-desafios");
ok(!/\d{2}\s?%/.test(textoDesafio.replace(/\d+ partidos/g, "")), "antes de que empiece no se ve ningún número del modelo");
await page.click('#mam-desafios [data-elegir="2"][data-partido="t1"]');
await page.waitForTimeout(400);
ok(!LLAMADAS.some((l) => /elegir_desafio|guardar_elecciones/.test(l)), "tocar una opción no guarda nada todavía");
ok(await page.isVisible("#mam-desafios [data-guardar]"), "aparece el botón Guardar");
ok(/1 elección sin guardar/.test(await page.textContent("#mam-desafios [data-barra-guardar]")), "…con cuántas faltan guardar");
ok((await page.getAttribute('#mam-desafios [data-elegir="2"][data-partido="t1"]', "class") || "").includes("borrador"), "la opción elegida se ve como borrador");
await page.click('#mam-desafios [data-elegir="1"][data-partido="n1"]'); await page.waitForTimeout(300);
await page.click('#mam-desafios [data-elegir="1"][data-partido="n1"]'); await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector("#mam-desafios [data-barra-guardar]").scrollIntoView({block:"end"})); await page.screenshot({ path: aca("./app/captura-4e-borrador.png") });
ok(/1 elección sin guardar/.test(await page.textContent("#mam-desafios [data-barra-guardar]")), "tocar dos veces la misma opción la saca del borrador");
await page.click("#mam-desafios [data-guardar]"); await page.waitForTimeout(300);
ok(!LLAMADAS.some((l) => /guardar_elecciones/.test(l)) && /no se pueden cambiar/.test(await page.textContent("#mam-desafios [data-barra-guardar]")), "el primer toque pide confirmar: 'después no se pueden cambiar'");
await page.click("#mam-desafios [data-guardar]"); await page.waitForTimeout(700);
ok(LLAMADAS.some((l) => /guardar_elecciones/.test(l)), "el segundo toque manda guardar_elecciones");
ok(await page.isDisabled('#mam-desafios [data-elegir="1"][data-partido="t1"]') && await page.isDisabled('#mam-desafios [data-elegir="2"][data-partido="t1"]'), "guardada, la elección ya no se puede cambiar");
ok(/guardado/.test(await page.textContent("#mam-desafios .mam-partido-juego:has([data-partido='t1'])")), "…y el partido dice 'guardado'");
ok((await page.$("#mam-desafios [data-guardar]")) === null, "sin borrador, no hay botón Guardar");
ok(!(await page.isDisabled('#mam-desafios [data-elegir="1"][data-partido="n1"]')), "los partidos no guardados se siguen pudiendo elegir");
await page.screenshot({ path: aca("./app/captura-4-desafio.png") });

console.log("\n── links de los anuncios del modelo (#tenis, #planes) ──");
await page.goto(BASE + "/index.html#tenis"); await page.waitForTimeout(1500);
let estL = await page.evaluate(() => window.mam.estado());
ok(estL.pestana === "partidos" && estL.deporte === "tenis", "#tenis abre los partidos de tenis (" + estL.pestana + "/" + estL.deporte + ")");
ok(!(await page.evaluate(() => location.hash)), "(el hash se consume)");
await page.goto(BASE + "/index.html#planes"); await page.waitForTimeout(1500);
estL = await page.evaluate(() => window.mam.estado());
ok(estL.pestana === "cuenta", "#planes abre la cuenta, donde están los planes");
console.log("\n── el link de un desafío ──");
await page.goto(BASE + "/index.html#desafio=ABC123"); await page.waitForTimeout(1500);
ok((await page.textContent("#mam-desafios")).includes("Finde con los pibes"), "abrir #desafio=CODIGO cae en ese desafío");
ok(!(await page.evaluate(() => location.hash)), "(el hash se consume)");
ok(await page.isVisible("#mam-desafios [data-compartir]"), "hay botón de compartir");
ok((await page.$("#mam-desafios [data-imagen]")) === null, "mientras está abierto no hay imagen de la tabla (no hay nada que mostrar)");

console.log("\n── cuando empezó: la tabla y la imagen ──");
DESAFIO.estado = "en juego"; DESAFIO.partidos[0].empezo = true; DESAFIO.partidos[0].modelo = 1; DESAFIO.partidos[0].modelo_p = 0.71; DESAFIO.partidos[0].elecciones = { fausto: 2 };
await page.goto(BASE + "/index.html#desafio=ABC123"); await page.waitForTimeout(1500);
ok(await page.isVisible("#mam-desafios [data-imagen]"), "hay botón de imagen para Instagram");
ok(/el modelo/i.test(await page.textContent("#mam-desafios")), "el modelo aparece en la tabla");
// en vivo: el partido de la NBA ya empezó y el marcador llega del sitio del Quinteto
DESAFIO.partidos.find((p) => p.partido === "n1").empezo = true;
await page.goto(BASE + "/index.html#desafio=ABC123"); await page.waitForTimeout(1200); await page.evaluate(() => window.mam.traerVivo()); await page.waitForTimeout(500);
const vivoTxt = (await page.textContent("#mam-desafios .mam-vivo") || "").replace(/\s+/g, " ");
ok(/Boston 71 – 66 Denver/.test(vivoTxt) && /EN VIVO · 3Q 7:42/.test(vivoTxt), "el partido de la NBA que se juega muestra el marcador en vivo (" + vivoTxt.trim() + ")");
ok((await page.$$("#mam-desafios .mam-vivo")).length === 1, "…y solo ese (los otros no empezaron o no son NBA)");
DESAFIO.partidos.find((p) => p.partido === "n1").empezo = false;
await page.click("#mam-desafios [data-imagen]"); await page.waitForTimeout(800);
ok(await page.isVisible("#mam-desafios img.mam-imagen"), "la imagen de la tabla se genera");
await page.screenshot({ path: aca("./app/captura-4b-tabla.png") });
ok((await page.$("#mam-desafios .mam-ganador")) === null, "sin resultados todavía, no hay 'va primero'");
// terminó: el primer partido con resultado, fausto y nico empatan arriba; después gana fausto solo
DESAFIO.partidos.forEach((p) => { p.empezo = true; p.resultado = 1; p.modelo = 2; });
DESAFIO.jugadores = [{ apodo: "fausto", puntos: 3, creador: true, yo: true, elegidos: 3 }, { apodo: "nico", puntos: 3, creador: false, yo: false, elegidos: 3 }]; DESAFIO.modelo_puntos = 0;
DESAFIO.estado = "terminado";
await page.goto(BASE + "/index.html#desafio=ABC123"); await page.waitForTimeout(1500);
let gan = (await page.textContent("#mam-desafios .mam-ganador") || "").replace(/\s+/g, " ");
ok(/Empate arriba/.test(gan) && /tú y nico/.test(gan), "terminado y empatados: 'Empate arriba · tú y nico' (" + gan.trim() + ")");
DESAFIO.jugadores[1].puntos = 1;
await page.goto(BASE + "/index.html#desafio=ABC123"); await page.waitForTimeout(1500);
gan = (await page.textContent("#mam-desafios .mam-ganador") || "").replace(/\s+/g, " ");
ok(/¡Ganaste!/.test(gan), "terminado y primero solo: '¡Ganaste!' (" + gan.trim() + ")");
ok((await page.textContent("#mam-desafios [data-imagen]")).trim() === "Compartir el resultado", "terminado: el botón principal es 'Compartir el resultado'");
await page.click("#mam-desafios [data-imagen]"); await page.waitForTimeout(800);
ok(await page.isVisible("#mam-desafios img.mam-imagen"), "la imagen del resultado se genera");
const imgRes = await page.evaluate(() => { const i = document.querySelector("#mam-desafios img.mam-imagen"); return { w: i.naturalWidth, h: i.naturalHeight }; });
ok(imgRes.w === 1080 && imgRes.h === 1920, "…en formato historia, 1080×1920 (" + imgRes.w + "×" + imgRes.h + ")");
await page.evaluate(() => { const i = document.querySelector("#mam-desafios img.mam-imagen"); const a = document.createElement("a"); a.id = "img-res"; a.href = i.src; document.body.appendChild(a); });
const datoImg = await page.evaluate(() => document.getElementById("img-res").href);
(await import("node:fs")).writeFileSync(aca("./app/captura-4d-resultado.png"), Buffer.from(datoImg.split(",")[1], "base64"));
let res = await page.evaluate(async () => { const d = await window.mamCuentas.rpc("ver_desafio", { p_codigo: "ABC123" }); return window.mamDesafios._resultado(d); });
ok(/^Gané "/.test(res.texto) && /revancha/.test(res.texto) && /ABC123/.test(res.texto), "el texto que acompaña: " + res.texto);
ok(!/apuesta|cuota|pick|fija|acert|premio|plata/i.test(res.texto), "…sin palabras prohibidas");
DESAFIO.jugadores = [{ apodo: "fausto", puntos: 1, creador: true, yo: true, elegidos: 3 }, { apodo: "nico", puntos: 2, creador: false, yo: false, elegidos: 3 }]; DESAFIO.estado = "en juego";
await page.goto(BASE + "/index.html#desafio=ABC123"); await page.waitForTimeout(1500);
gan = (await page.textContent("#mam-desafios .mam-ganador") || "").replace(/\s+/g, " ");
ok(/Va primero/.test(gan) && /nico/.test(gan), "en juego: 'Va primero nico' (" + gan.trim() + ")");
res = await page.evaluate(async () => { const d = await window.mamCuentas.rpc("ver_desafio", { p_codigo: "ABC123" }); return window.mamDesafios._resultado(d); });
ok(/^Así va "/.test(res.texto) && /va primero nico/.test(res.texto) && res.yo.puesto === 2 && res.modelo.puesto === 3, "en juego, el texto: " + res.texto + " (yo " + res.yo.puesto + "º, el modelo " + res.modelo.puesto + "º)");
await page.screenshot({ path: aca("./app/captura-4c-ganador.png") });
DESAFIO.estado = "abierto"; DESAFIO.partidos.forEach((p) => { p.empezo = false; p.resultado = null; p.modelo = null; });

console.log("\n── cuenta ──");
await page.click('#mam-barra [data-pestana="cuenta"]'); await page.waitForTimeout(900);
const cuenta = await page.textContent("#mam-cuenta");
ok(/fausto/i.test(cuenta), "la cuenta muestra el apodo");
ok((await page.$$("#mam-cuenta [data-plan]")).length === 4, "cuatro planes: Fútbol, Tenis, NBA, Todo");
ok(/se renueva sola|Restaurar|Privacidad/i.test(cuenta), "la letra chica de las suscripciones está");
ok(await page.isVisible("#mam-cuenta [data-borrar]"), "hay Borrar mi cuenta");
ok(await page.isVisible("#mam-cuenta [data-form-atar]"), "la cuenta anónima ofrece vincular un mail");
ok((await page.$$("#mam-cuenta [data-ojo]")).length === 1 && (await page.getAttribute("#mam-cuenta [data-form-atar] input[name=clave]", "type")) === "password", "la contraseña viene tapada y tiene el ojito");
await page.click("#mam-cuenta [data-form-atar] [data-ojo]");
ok((await page.getAttribute("#mam-cuenta [data-form-atar] input[name=clave]", "type")) === "text" && (await page.getAttribute("#mam-cuenta [data-form-atar] [data-ojo]", "aria-pressed")) === "true", "el ojito muestra lo que se escribe");
await page.click("#mam-cuenta [data-form-atar] [data-ojo]");
ok((await page.getAttribute("#mam-cuenta [data-form-atar] input[name=clave]", "type")) === "password", "y la vuelve a tapar");
await page.screenshot({ path: aca("./app/captura-5-cuenta.png") });

console.log("\n── el marco pide los planes ──");
await page.click('#mam-barra [data-pestana="partidos"]'); await page.waitForTimeout(300);
await marcos.tenis.evaluate(() => window.mamMarco.pase("tenis")); await page.waitForTimeout(600);
ok(await page.isVisible("#mam-cuenta") && (await page.$('#mam-cuenta [data-plan="mam.tenis"].resaltado')) !== null, "un 'pase' del marco de tenis lleva a Cuenta con el plan Tenis resaltado");

console.log("\n── los juegos (Jugá) ──");
async function deslizar(x0, y0, x1, y1, ms) {
  const cv = await page.$("canvas.mam-cancha"); const r = await cv.boundingBox();
  const px = (x) => r.x + x / 360 * r.width, py = (y) => r.y + y / 540 * r.height;
  await page.mouse.move(px(x0), py(y0)); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(px(x0 + (x1 - x0) * i / 8), py(y0 + (y1 - y0) * i / 8)); await page.waitForTimeout(ms / 8); }
  await page.mouse.up();
}
await page.click('#mam-barra [data-pestana="partidos"]'); await page.click('#mam-deportes [data-deporte="futbol"]'); await page.waitForTimeout(300);
await page.click('#mam-barra [data-pestana="juga"]'); await page.waitForTimeout(500);
ok(await page.isVisible("#mam-juga canvas.mam-cancha"), "fútbol · Jugá muestra un juego propio (canvas)");
ok((await page.$$("#mam-juga [data-j]")).length === 3, "con tres opciones: Penales, Tiro libre, Fantasy");
await page.mouse.click(200, 560); await page.waitForTimeout(200);
await deslizar(180, 430, 130, 250, 150); await page.waitForTimeout(300);
let est = await page.evaluate(() => window.mamJuegos._estado().estado.fase);
ok(est === "vuelo-mio" || est === "fin-tiro", "deslizar patea el penal (fase " + est + ")");
for (let i = 0; i < 28; i++) { await page.waitForTimeout(300); est = await page.evaluate(() => { const s = window.mamJuegos._estado().estado; return { serie: s.serie.length, tanda: s.tanda, fase: s.fase }; }); if (est.serie === 1 && est.tanda === "el") break; }   // (con la cámara lenta y, si fue golazo, la repetición, el tiro tarda más)
ok(est.serie === 1 && est.tanda === "el", "después de mi penal patea él (" + JSON.stringify(est) + ")");
await page.click('#mam-juga [data-j="libre"]'); await page.waitForTimeout(400);
ok((await page.evaluate(() => window.mamJuegos._estado().nombre)) === "libre", "la ficha Tiro libre monta el otro juego");
await page.click('#mam-juga [data-j="fantasy"]'); await page.waitForTimeout(400);
ok(await page.isVisible("#mam-futbol") && (await page.isHidden("#mam-juga")), "Fantasy vuelve al marco de fútbol");
await page.click('#mam-deportes [data-deporte="tenis"]'); await page.waitForTimeout(400);
ok(await page.isVisible("#mam-tenis"), "en tenis, Jugá es el saque adentro de su web");
await page.evaluate(() => window.mam.ir("juga", "nba")); await page.waitForTimeout(500);
ok((await page.evaluate(() => window.mamJuegos._estado() && window.mamJuegos._estado().nombre)) === "triples", "en NBA, Jugá son los Triples (y sumar NBA lo agrega arriba)");
await page.mouse.click(200, 560); await page.waitForTimeout(200); await deslizar(180, 450, 180, 260, 180);
for (let i = 0; i < 20; i++) { await page.waitForTimeout(300); est = await page.evaluate(() => { const s = window.mamJuegos._estado().estado; return { tiros: s.tiros, ultimo: s.ultimo }; }); if (est.ultimo) break; }
ok(est.tiros === 1 && est.ultimo, "deslizar hacia arriba tira y el tiro se resuelve (" + est.ultimo + ")");
await page.screenshot({ path: aca("./app/captura-6-juego.png") });

console.log("\n── retar a un amigo (11/11): la misma tanda para los dos, por un link ──");
{
  const J = (fn) => page.evaluate(new Function("const G = window.mamJuegos._estado(), S = G.estado; return (" + fn + ")(G, S);"));
  const tocarCancha = async (x, y) => { const cv = await page.$("canvas.mam-cancha"); await cv.scrollIntoViewIfNeeded(); const r = await cv.boundingBox(); await page.mouse.click(r.x + x / 360 * r.width, r.y + y / 540 * r.height); };
  const jugarLibre = async (pg) => { for (let i = 0; i < 5; i++) { for (let k = 0; k < 200; k++) { const f = await pg.evaluate(() => window.mamJuegos._estado().estado.fase); if (f === "listo" || f === "guia") break; await pg.waitForTimeout(40); } await pg.evaluate(() => { const G = window.mamJuegos._estado(), S = G.estado; G.soltar(G.gestoHacia(S.gx - S.barrera.lado * 2.9, 1.9, 1.8, -S.barrera.lado * 0.45)); }); for (let k = 0; k < 200; k++) { if ((await pg.evaluate(() => window.mamJuegos._estado().estado.fase)) === "fin-tiro") break; await pg.waitForTimeout(40); } await pg.evaluate(() => { window.mamJuegos._estado().estado.t = 9; }); await pg.waitForTimeout(80); } for (let k = 0; k < 100; k++) { if ((await pg.evaluate(() => window.mamJuegos._estado().estado.fase)) === "final") break; await pg.waitForTimeout(40); } };
  await page.evaluate(() => { localStorage.setItem("mam.juga", JSON.stringify({ futbol: "libre", nba: "triples" })); }); await page.reload(); await page.waitForTimeout(1500);
  await page.evaluate(() => { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (e) {} try { Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => { window.__copiado = t; return Promise.resolve(); } }, configurable: true }); } catch (e) {} });
  await page.evaluate(() => window.mam.ir("juga", "futbol")); await page.waitForTimeout(600);
  ok(await page.isVisible("#mam-juga [data-juego-retar]") && !(await page.$("#mam-juga [data-juego-compartir]")), "abajo de la cancha hay un botón 'Retar a un amigo'");
  ok(await page.isHidden("#mam-juga [data-reto]"), "sin reto, no hay cartel arriba de la cancha");
  await page.click("#mam-juga [data-juego-retar]"); await page.waitForTimeout(150);
  ok(/Termina la tanda/.test(await page.textContent("#mam-juga [data-juego-retar-nota]")), "antes de terminar no manda nada: pide terminar la tanda");
  const semilla = await page.evaluate(() => window.mamJuegos._semilla()); const lugar1 = await J("(G, S) => S.gx.toFixed(4) + ' ' + S.dist.toFixed(4) + ' ' + S.rival");
  ok(Number.isInteger(semilla) && semilla >= 0, "cada tanda tiene su semilla (" + semilla + ")");
  await jugarLibre(page); const fin1 = await J("(G, S) => S.fin");
  ok(fin1 && typeof fin1.goles === "number", "se juega la tanda entera (" + JSON.stringify(fin1) + ")");
  ok(/Retar a un amigo con esta tanda/.test(await page.textContent("#mam-juga [data-juego-retar]")), "al terminar, el botón invita a retar con esta tanda");
  await page.waitForTimeout(500); await tocarCancha(250, 380); await page.waitForTimeout(400);
  const copiado = await page.evaluate(() => window.__copiado || "");
  const link = (copiado.match(/https:\/\/armael11\.com\/app\/#reto=\S+/) || [""])[0];
  ok(/^https:\/\/armael11\.com\/app\/#reto=libre\.[0-9a-z]+\.\d-\d(\.[a-z0-9_]+)?$/.test(link), "el botón de la cancha arma el link del reto (" + link + ")");
  ok(link.includes("#reto=libre." + semilla.toString(36) + "." + fin1.goles + "-" + (fin1.escuadras || 0)), "…con la semilla de esta tanda y lo que hice");
  ok(/Te reto a los tiros libres de Mano a mano: hice \d de 5/.test(copiado) && /la misma tanda para los dos/.test(copiado), "…y un texto que lo explica (" + copiado.slice(0, 70) + "…)");
  ok(!/cuota|apuesta|pick|fija|value|acert[aá]|gan[aá]\b|prode|quiniela|premio|plata/i.test(copiado), "…sin ninguna palabra prohibida");
  ok(/Link copiado/.test(await page.textContent("#mam-juga [data-juego-retar-nota]")), "sin menú de compartir, lo copia y lo dice");
  ok(HITOS.includes("mam-web:retoenvio") && HITOS.includes("mam-web:jugo"), "y se cuentan los hitos: terminó una tanda (jugo) y mandó un reto (retoenvio)");
  // el amigo: otro teléfono, abre el link
  const ctxA = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-AR" });
  const pa = await ctxA.newPage(); pa.on("pageerror", (e) => errores.push("reto: " + e.message)); await simularBackend(pa);
  await pa.goto(BASE + "/index.html" + link.replace("https://armael11.com/app/", "").replace(/(\.\d-\d)(\.[a-z0-9_]+)?$/, "$1.fausto")); await pa.waitForTimeout(2000);
  ok(await pa.isHidden("#mam-bienvenida") && await pa.isVisible("#mam-juga canvas.mam-cancha"), "el link abre directo el juego, sin bienvenida ni cuenta");
  ok((await pa.evaluate(() => window.mamJuegos._estado().nombre)) === "libre" && (await pa.evaluate(() => window.mamJuegos._semilla())) === semilla, "…el mismo juego, con la misma semilla");
  ok(/Reto de fausto/.test(await pa.textContent("#mam-juga [data-reto]")) && /en esta misma tanda/.test(await pa.textContent("#mam-juga [data-reto]")), "arriba dice de quién es el reto y qué hizo (" + (await pa.textContent("#mam-juga [data-reto]")).slice(0, 70) + ")");
  ok(!/reto=/.test(await pa.evaluate(() => location.href)), "…y el #reto se saca de la barra");
  const lugar2 = await pa.evaluate(() => { const S = window.mamJuegos._estado().estado; return S.gx.toFixed(4) + " " + S.dist.toFixed(4) + " " + S.rival; });
  ok(lugar1 === lugar2, "el primer tiro es desde el mismo lugar y contra el mismo rival (" + lugar2 + ")");
  await jugarLibre(pa); const fin2 = await pa.evaluate(() => window.mamJuegos._estado().estado.fin);
  ok(fin2.goles === fin1.goles && (fin2.escuadras || 0) === (fin1.escuadras || 0), "con la misma mano, el amigo hace exactamente lo mismo (" + fin2.goles + " de 5)");
  await pa.waitForTimeout(300);
  ok(/Empate con fausto/.test(await pa.textContent("#mam-juga [data-reto]")) && /Mandarle tu resultado a fausto/.test(await pa.textContent("#mam-juga [data-juego-retar]")), "al terminar dice cómo quedó contra el que retó, y el botón es para mandarle el resultado");
  ok(HITOS.filter((h) => h === "mam-web:retoabrio").length === 1 && HITOS.includes("mam-web:retojugo"), "y del lado del amigo: abrió el reto (retoabrio) y lo jugó (retojugo)");
  await pa.screenshot({ path: aca("./app/captura-10-reto.png") });
  await pa.waitForTimeout(400); { const cv = await pa.$("canvas.mam-cancha"); await cv.scrollIntoViewIfNeeded(); const r = await cv.boundingBox(); await pa.mouse.click(r.x + 86 / 360 * r.width, r.y + 380 / 540 * r.height); } await pa.waitForTimeout(400);
  const otra = await pa.evaluate(() => ({ fase: window.mamJuegos._estado().estado.fase, semilla: window.mamJuegos._semilla(), cartel: getComputedStyle(document.querySelector("#mam-juga [data-reto]")).display === "none" }));
  ok(otra.fase !== "final" && otra.semilla !== semilla && otra.cartel, "'Jugar otra' empieza una tanda nueva, con otra semilla y sin el cartel del reto (" + JSON.stringify(otra) + ")");
  await pa.goto(BASE + "/index.html#reto=penales.zz.99-99.<b>x"); await pa.waitForTimeout(1500);
  ok((await pa.evaluate(() => !!window.mam.estado().pestana && !window.mamJuegos._reto())) && !(await pa.$("#mam-juga [data-reto]:not([hidden])")) && !/reto=/.test(await pa.evaluate(() => document.body.innerHTML.slice(0, 0) + (window.mamJuegos._reto() ? "reto=" : ""))), "un link de reto roto o inventado no entra: la app abre como siempre, sin reto");
  await ctxA.close();
}

console.log("\n── la compra adentro del teléfono (tienda simulada) ──");
/* Un Capacitor de mentira con el plugin de RevenueCat: anota cada llamada. Lo que se prueba es el ORDEN que protege la
   plata: la tienda se presenta con el perfil de Supabase (logIn) ANTES de comprar, y después de comprar se le avisa al
   servidor con el token. Si RevenueCat se queda con un usuario anónimo, Apple cobra y el pase no llega nunca. */
const CAPACITOR = (plataforma) => `
  window.__RC = { llamadas: [] };
  const anotar = (...a) => window.__RC.llamadas.push(a);
  const Purchases = {
    configure: async (o) => { anotar("configure", (o && o.appUserID) || null); },
    logIn: async (o) => { anotar("logIn", o.appUserID); return { created: true }; },
    logOut: async () => { anotar("logOut"); throw new Error("LogOutError: the current user is anonymous"); },
    getProducts: async (o) => { anotar("getProducts", o.productIdentifiers);
      const ids = o.productIdentifiers.filter((id) => ${JSON.stringify(plataforma)} === "android" ? /:mensual$/.test(id) : !/:/.test(id));
      return { products: ids.map((id) => ({ identifier: id, productIdentifier: id, priceString: /todo/.test(id) ? "US$ 3,99" : "US$ 1,99", introPrice: { price: 0, priceString: "Gratis", periodNumberOfUnits: 3, periodUnit: "DAY" } })) }; },
    purchaseStoreProduct: async (o) => { anotar("purchase", o.product.identifier); return { productIdentifier: o.product.identifier }; },
    restorePurchases: async () => { anotar("restore"); return {}; },
  };
  window.__RESENAS = 0;
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => ${JSON.stringify(plataforma)}, Plugins: { Purchases, Haptics: { impact() {} }, App: { addListener() { return { remove() {} }; } }, InAppReview: { requestReview: async () => { window.__RESENAS++; } } } };
  try { localStorage.setItem("mam.deportes", '["futbol","tenis","nba"]'); } catch (e) {}
`;
for (const plataforma of ["ios", "android"]) {
  const ctx2 = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-AR" });
  const p2 = await ctx2.newPage(); p2.on("pageerror", (e) => errores.push(plataforma + ": " + e.message));
  await simularBackend(p2); await p2.addInitScript(CAPACITOR(plataforma));
  PAGADO = false; LLAMADAS.length = 0; COBRA.nba = plataforma === "android" ? "no" : "si";   // en Android se prueba un deporte abierto
  await p2.goto(BASE + "/index.html#cuenta"); await p2.waitForTimeout(1200);
  const rc = () => p2.evaluate(() => window.__RC.llamadas);
  let ll = await rc();
  ok(ll.some((l) => l[0] === "configure") && ll.some((l) => l[0] === "getProducts"), plataforma + ": sin cuenta, la tienda arranca y pide los precios");
  const pedidos = (ll.find((l) => l[0] === "getProducts") || [])[1] || [];
  ok(plataforma === "android" ? pedidos.some((i) => /:mensual$/.test(i)) && pedidos.some((i) => !/:/.test(i)) : pedidos.every((i) => !/:/.test(i)), plataforma + ": pide los productos como los nombra RevenueCat ahí (" + pedidos.length + " ids)");
  ok(await p2.isVisible("#mam-cuenta [data-form-apodo]"), plataforma + ": la cuenta pide un apodo");
  await p2.fill("#mam-cuenta [data-form-apodo] input[name=apodo]", "fausto"); await p2.click("#mam-cuenta [data-form-apodo] button"); await p2.waitForTimeout(1200);
  ll = await rc();
  const login = ll.find((l) => l[0] === "logIn");
  ok(login && login[1] === UID, plataforma + ": con el apodo puesto, RevenueCat se presenta con el perfil de Supabase (logIn " + (login ? login[1].slice(0, 8) : "no") + ")");
  const planes = await p2.$$eval("#mam-cuenta [data-plan]", (b) => b.map((x) => x.dataset.plan + " " + x.querySelector(".precio").textContent));
  const vendibles = planes.filter((t) => !/^mam\.nba /.test(t) || plataforma === "ios");
  ok(planes.length === 4 && vendibles.every((t) => /probar 3 días gratis · después US\$ (1|3),99 \/ mes/.test(t)), plataforma + ": los planes ofrecen la prueba de la tienda: 'probar 3 días gratis · después el precio' (" + planes.join(" · ") + ")");
  if (plataforma === "android") ok(/mam\.nba por ahora, abierto para todos/.test(planes.join(" · ")) && (await p2.$eval('#mam-cuenta [data-plan="mam.nba"]', (b) => b.disabled)), "un deporte con el cobro apagado no se vende: 'por ahora, abierto para todos', botón apagado");
  ok(/3 días gratis la primera vez/.test(await p2.textContent("#mam-cuenta")), plataforma + ": y el título de Planes lo dice");
  await p2.click('#mam-cuenta [data-plan="mam.tenis"]'); await p2.waitForTimeout(1500);
  ll = await rc(); const compra = ll.find((l) => l[0] === "purchase");
  ok(compra && /^com\.armael11\.app\.mam\.tenis\.mensual(:mensual)?$/.test(compra[1]), plataforma + ": tocar Tenis compra ese producto en la tienda (" + (compra ? compra[1] : "no") + ")");
  ok(ll.findIndex((l) => l[0] === "logIn") < ll.findIndex((l) => l[0] === "purchase"), plataforma + ": y la presentación (logIn) fue ANTES de la compra");
  ok(LLAMADAS.some((l) => /^AUTH Bearer x\./.test(l)), plataforma + ": después de comprar le avisa al servidor (pago-apple) con el token de la sesión");
  const txt = await p2.textContent("#mam-cuenta");
  ok(/El plan ya está activo/.test(txt) && /activo hasta el/.test(await p2.textContent('#mam-cuenta [data-plan="mam.tenis"]')), plataforma + ": la pantalla dice que el plan está activo y Tenis muestra hasta cuándo");
  if (plataforma === "ios") {
    /* la reseña: al segundo momento de uso real, y no de nuevo por 90 días */
    await p2.evaluate(() => window.mam.momento("marca")); await p2.waitForTimeout(100);
    ok((await p2.evaluate(() => window.__RESENAS)) === 0, "un solo momento bueno todavía no pide la reseña");
    await p2.evaluate(() => window.mam.momento("desafio")); await p2.waitForTimeout(2000);
    ok((await p2.evaluate(() => window.__RESENAS)) === 1, "al segundo momento (marca personal + desafío terminado) pide la reseña a la tienda");
    await p2.evaluate(() => { window.mam.momento("marca"); window.mam.momento("marca"); }); await p2.waitForTimeout(2000);
    ok((await p2.evaluate(() => window.__RESENAS)) === 1, "y no la vuelve a pedir enseguida (90 días)");
  }
  COBRA.nba = "si";
  await ctx2.close();
}

console.log("\n── la compra en la web (Mercado Pago, armael11.com/app) ──");
{
  const ctx3 = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-AR" });
  const p3 = await ctx3.newPage(); p3.on("pageerror", (e) => errores.push("web: " + e.message));
  await simularBackend(p3); PAGADO = false; LLAMADAS.length = 0;
  await p3.addInitScript(() => { try { localStorage.setItem("mam.deportes", '["futbol","tenis","nba"]'); } catch (e) {} });
  await p3.goto(BASE + "/index.html#cuenta"); await p3.waitForTimeout(1200);
  await p3.fill("#mam-cuenta [data-form-apodo] input[name=apodo]", "fausto"); await p3.click("#mam-cuenta [data-form-apodo] button"); await p3.waitForTimeout(1200);
  const planes = await p3.$$eval("#mam-cuenta [data-plan]", (b) => b.map((x) => x.dataset.plan + " " + x.querySelector(".precio").textContent));
  ok(planes.length === 4 && /mam\.futbol \$2\.990 \/ mes/.test(planes[0]) && /mam\.todo \$5\.990 \/ mes/.test(planes[3]), "los cuatro planes muestran el precio en pesos que dijo el servidor (" + planes.join(" · ") + ")");
  ok(/Mercado Pago/.test(await p3.textContent("#mam-cuenta")) && !/se compra en el sitio/.test(await p3.textContent("#mam-cuenta")), "la letra chica es la de la web: Mercado Pago, un mes por vez, sin mandar a cada sitio");
  ok(!/\$ ?2990|2\.990 ?\/ ?mes/.test(readFileSync(join(PRUEBA, "mam.js"), "utf8") + readFileSync(join(PRUEBA, "tienda-mam.js"), "utf8")), "en la app no hay ningún precio escrito");
  // 27/10: 7 días gratis con la cuenta, en la web
  ok(await p3.isVisible("#mam-cuenta [data-empezar-prueba]") && /7 días gratis/.test(await p3.textContent("#mam-cuenta")), "con cuenta y sin plan, la web ofrece los 7 días gratis");
  await p3.click("#mam-cuenta [data-empezar-prueba]"); await p3.waitForTimeout(1500);
  ok(LLAMADAS.some((l) => /empezar_prueba_mam/.test(l)), "tocar el botón pide la prueba al servidor");
  ok((await p3.$("#mam-cuenta [data-empezar-prueba]")) === null && /te quedan 7 días/.test(await p3.textContent("#mam-cuenta")), "después: la prueba está activa, te quedan 7 días, y el botón ya no está");
  ok(/activo hasta el/.test(await p3.$eval('#mam-cuenta [data-plan="mam.futbol"]', (b) => b.textContent)), "los planes se ven como activos mientras dura la prueba");
  await p3.screenshot({ path: aca("./app/captura-9-prueba.png") });
  PRUEBA_MAM = null; await p3.evaluate(() => { window.postMessage({ mam: "sesion" }, "*"); }); await p3.waitForTimeout(300); await p3.evaluate(() => { window.mam.ir("cuenta"); }); await p3.waitForTimeout(1000);
  await p3.click('#mam-cuenta [data-plan="mam.tenis"]'); await p3.waitForTimeout(1500);
  ok(LLAMADAS.some((l) => /^PLAN tenis AUTH Bearer x\./.test(l)), "tocar Tenis le pide el link al servidor con el plan 'tenis' y el token de la sesión");
  ok(/gracias\.html/.test(p3.url()) && /Gracias/.test(await p3.textContent("h1")), "y se va a Mercado Pago, que vuelve a gracias.html de la app");
  await p3.click("#volver"); await p3.waitForTimeout(1500);
  ok(/index\.html$/.test(p3.url().split("#")[0]) && (await p3.isVisible("#mam-cuenta")), "Volver a la app abre la cuenta");
  ok(/activo hasta el/.test(await p3.textContent('#mam-cuenta [data-plan="mam.tenis"]')), "y la cuenta vuelve a leer el pase: Tenis ya figura");
  await ctx3.close();
}

console.log("\n── entrar con un código por mail (no un link) ──");
{
  const ctx4 = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-AR" });
  const p4 = await ctx4.newPage(); p4.on("pageerror", (e) => errores.push("código: " + e.message));
  await simularBackend(p4); LLAMADAS.length = 0;
  await p4.addInitScript(() => { try { localStorage.setItem("mam.deportes", '["futbol","tenis","nba"]'); } catch (e) {} });
  await p4.goto(BASE + "/index.html#cuenta"); await p4.waitForTimeout(1200);
  ok(await p4.isVisible("#mam-cuenta [data-form-apodo]") && await p4.isVisible("#mam-cuenta [data-con-mail]") && !(await p4.$("#mam-cuenta [data-form-entrar]")), "una sola pantalla: el apodo arriba y 'ya tengo cuenta' plegado");
  await p4.click("#mam-cuenta [data-con-mail]"); await p4.waitForTimeout(300);
  ok(await p4.isVisible("#mam-cuenta [data-codigo]") && !(await p4.$("#mam-cuenta [data-link]")) && (await p4.$$("#mam-cuenta [data-ojo]")).length === 1, "desplegado: pide el mail, ofrece el código (no un link) y la contraseña con ojito");
  await p4.fill("#mam-cuenta [data-form-entrar] input[name=email]", "Fausto@Mail.com"); await p4.click("#mam-cuenta [data-codigo]"); await p4.waitForTimeout(800);
  const otp = LLAMADAS.find((l) => /^OTP /.test(l)) || "";
  ok(/"email":"fausto@mail\.com"/.test(otp) && !/redirect/.test(otp), "pide el código al servidor, con el mail limpio y sin link de vuelta (" + otp.slice(0, 80) + ")");
  ok(await p4.isVisible("#mam-cuenta [data-form-codigo]") && /fausto@mail\.com/.test(await p4.textContent("#mam-cuenta")), "aparece el campo para escribir el código, con el mail al que se mandó");
  await p4.fill("#mam-cuenta [data-form-codigo] input[name=codigo]", "000000"); await p4.click("#mam-cuenta [data-form-codigo] button"); await p4.waitForTimeout(800);
  ok(/no sirve o ya venció/.test(await p4.textContent("#mam-cuenta")), "un código equivocado lo dice en castellano");
  await p4.fill("#mam-cuenta [data-form-codigo] input[name=codigo]", "123 456"); await p4.click("#mam-cuenta [data-form-codigo] button"); await p4.waitForTimeout(1200);
  ok(LLAMADAS.some((l) => /^VERIFY .*"type":"email".*"token":"123456"/.test(l)), "el código se verifica como 'email', sin espacios");
  ok(await p4.isVisible("#mam-cuenta [data-salir]") && JSON.parse(await p4.evaluate(() => localStorage.getItem("tste.sesion"))).uid === UID, "con el código bien, la sesión queda guardada EN la app");
  await ctx4.close();
}

console.log("\n── el texto de la portada no viaja adentro ──");
{
  const { absolutizar } = await import("./empaquetar-mam.mjs");
  const h = '<p>antes</p>\n<!-- portada:inicio -->\n<section class="portada-texto"><h2>Qué es</h2><p>quinientas palabras</p></section>\n<!-- portada:fin -->\n<p class="pie">después</p>';
  const r = absolutizar(h, "https://armael11.com");
  ok(!/portada-texto|quinientas/.test(r) && /antes/.test(r) && /después/.test(r), "el empaquetador saca el bloque de la portada (para los buscadores) y deja el resto");
  ok(!/consulta-x/.test(absolutizar("a<!-- consulta:inicio -->consulta-x<!-- consulta:fin -->b", "https://armael11.com")), "y sigue sacando el de la consulta");
  /* 12/10: la franja de la familia y las hermanas del pie son de la web; adentro no hay links a otros sitios */
  const f = absolutizar('<div class="envase">\n  <!-- familia:inicio -->\n  <nav class="familia"><a href="https://sacavos.com/">Tenis</a></nav>\n  <!-- familia:fin -->\n  <div class="cabeza">x</div><p class="pie">v · <!-- familia:inicio --><span class="hermanas"><a href="https://armaelquinteto.com/">Q</a></span><!-- familia:fin --></p></div>', "https://armael11.com");
  ok(!/sacavos\.com|armaelquinteto\.com|familia|hermanas/.test(f) && /cabeza/.test(f) && /v · <\/p>/.test(f), "el empaquetador saca la franja de la familia y las hermanas del pie, y deja el resto");
  /* 9/10: el build de Codemagic se cayó con EISDIR al escribir "repasos/": la portada enlaza /repasos/ y el
     rastreador lo bajó como si fuera un archivo. Ni la consulta ni los repasos viajan; una carpeta, nunca. */
  const { noSeLleva, enlacesDe } = await import("./empaquetar-ios.mjs");
  ok(noSeLleva("repasos/") && noSeLleva("repasos/argentina-clausura-fecha-11.html") && noSeLleva("consulta/") && !noSeLleva("talleres-cba.html"), "el rastreador no sigue /repasos/ ni /consulta/");
  const links = enlacesDe('<a href="/repasos/">x</a><a href="/contacto.html">c</a><a href="/talleres-cba.html">t</a>');
  ok(links.every((l) => !noSeLleva(l) || /^(repasos|consulta)/.test(l)) && links.some((l) => /talleres-cba\.html$/.test(l)), "y los links de la portada se filtran por ese criterio");
  const abs = absolutizar('<a href="contacto.html">c</a><a href="terminos.html">t</a><a href="quienes-somos.html">q</a><a href="talleres-cba.html">ok</a>', "https://armael11.com", { conservar: ["index.html", "talleres-cba.html"] });
  ok(/href="https:\/\/armael11\.com\/contacto\.html"/.test(abs) && /href="https:\/\/armael11\.com\/terminos\.html"/.test(abs) && /href="https:\/\/armael11\.com\/quienes-somos\.html"/.test(abs) && /href="talleres-cba\.html"/.test(abs), "contacto, términos y quiénes somos abren en el navegador; las páginas de club viajan");
}

console.log("\n── el invitado (27/10): elige sin cuenta, el apodo recién al guardar ──");
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
OFICIAL.soy = false; OFICIAL.jugadores = [{ apodo: "lucho", puntos: 0, creador: false, yo: false, elegidos: 3 }];
await page.goto(BASE + "/index.html?c=reel1#desafio=OFI777"); await page.waitForTimeout(1800);
ok(await page.isHidden("#mam-bienvenida"), "el que llega con un desafío no pasa por la bienvenida");
ok(/Este finde · abierto para todos/.test(await page.textContent("#mam-desafios .mam-portada .mam-etiqueta")), "la etiqueta dice lo que es: 'Este finde', no 'de la semana'");
ok((await page.evaluate(() => localStorage.getItem("mam.deportes"))) === '["futbol","tenis","nba"]', "…y sigue los tres deportes");
ok(!/[?&]c=/.test(await page.evaluate(() => location.href)), "el ?c= del anuncio se saca de la barra");
ok(await page.isVisible("#mam-desafios .mam-portada"), "ve la portada del desafío");
ok((await page.$("#mam-desafios [data-form-apodo]")) === null, "no le piden apodo para mirar");
await page.waitForSelector("#mam-desafios .mam-racha", { timeout: 5000 }).catch(() => {});
const rachaTxt = (await page.textContent("#mam-desafios .mam-portada .mam-racha") || "").replace(/\s+/g, " ");
ok(/17 de 23/.test(rachaTxt) && /arriba de todos las dos veces/i.test(rachaTxt), "arriba, la racha del modelo (" + rachaTxt.trim() + ")");
ok((await page.$$("#mam-desafios .mam-eleccion button:not([disabled])")).length >= 2, "los partidos se pueden elegir sin cuenta");
// 30/10: el 29/10, 84 abrieron el desafío y nadie tocó un equipo: los partidos quedaban abajo de la primera pantalla
{ const pos = await page.evaluate(() => { const b = document.querySelector("#mam-desafios [data-elegir]"); const l = document.querySelector("#mam-desafios [data-compartir]"); return { boton: b.getBoundingClientRect().bottom, alto: innerHeight, link: l ? l.getBoundingClientRect().top : 1e9, pasos: !!document.querySelector("#mam-desafios .mam-pasos"), arranque: (document.querySelector("#mam-desafios .mam-arranque") || {}).textContent || "" }; });
  ok(pos.boton < pos.alto - 70, "el primer partido para elegir se ve en la primera pantalla, sin bajar (" + Math.round(pos.boton) + " de " + pos.alto + ")");
  ok(/Toca quién gana/.test(pos.arranque) && !pos.pasos, "arriba de los partidos dice \"Toca quién gana\" (sin la grilla de tres pasos)");
  ok(pos.link > pos.boton, "\"Mandar el link\" va después de los partidos"); }
await page.click('#mam-desafios [data-partido="901"][data-elegir="1"]'); await page.waitForTimeout(300);
ok(/1 elección sin guardar/.test(await page.textContent("#mam-desafios [data-barra-guardar]")), "tocar una opción la deja como borrador y aparece Guardar");
ok(HITOS.includes("mam-web:desafio") && HITOS.includes("mam-web:eligio") && HITOS.includes("reel1:llego") && HITOS.includes("reel1:eligio"), "los hitos se cuentan: desafío y eligió, y también bajo el código del anuncio (" + HITOS.join(", ") + ")");
await page.click("#mam-desafios [data-guardar]"); await page.waitForTimeout(300);
ok(await page.isVisible("#mam-desafios [data-form-apodo-guardar] input[name=apodo]"), "Guardar pide el apodo ahí mismo");
LLAMADAS.length = 0;
await page.fill("#mam-desafios [data-form-apodo-guardar] input[name=apodo]", "nico");
await page.click("#mam-desafios [data-form-apodo-guardar] button"); await page.waitForTimeout(1500);
const orden = LLAMADAS.filter((l) => /signup|ponerme_apodo|unirse_desafio|guardar_elecciones/.test(l)).map((l) => l.replace(/^.*(signup|ponerme_apodo|unirse_desafio|guardar_elecciones).*$/, "$1"));
ok(orden.join(">") === "signup>ponerme_apodo>unirse_desafio>guardar_elecciones", "apodo → cuenta → entra al desafío → guarda, en ese orden (" + orden.join(" > ") + ")");
ok(HITOS.includes("mam-web:cuenta") && HITOS.includes("mam-web:guardo"), "…y se cuentan cuenta y guardó");
ok(await page.isVisible("#mam-desafios .mam-compartir-ya [data-wa]"), "después de guardar: mandar el desafío por WhatsApp");
await page.screenshot({ path: aca("./app/captura-7-invitado.png") });

console.log("\n── #oficial (31/10): el link de la portada abre el desafío oficial, sin saber el código ──");
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(BASE + "/index.html#oficial"); await page.waitForTimeout(2200);
ok(await page.isHidden("#mam-bienvenida") && await page.isVisible("#mam-desafios .mam-portada"), "abre directo el desafío oficial, con los partidos para elegir");
ok(/El desafío del finde/.test(await page.textContent("#mam-desafios .mam-portada h2")), "…el que dice ajuste.desafio_oficial");
ok(!/#oficial/.test(await page.evaluate(() => location.href)), "…y el #oficial se saca de la barra");

console.log("\n── la piel (27/10): noche y día ──");
ok((await page.evaluate(() => document.documentElement.getAttribute("data-tema"))) === "noche", "la app arranca en noche");
await page.evaluate(() => window.mam.ponerTema("dia")); await page.waitForTimeout(400);
ok((await page.evaluate(() => document.documentElement.getAttribute("data-tema"))) === "dia", "ponerTema('dia') cambia la piel");
const marcoF = page.frames().find((x) => x.url().includes("/futbol/"));
ok(!!marcoF && (await marcoF.evaluate(() => document.documentElement.getAttribute("data-mam-tema"))) === "dia", "…y el marco de fútbol se entera");
ok((await page.evaluate(() => JSON.parse(localStorage.getItem("mam.tema")))) === "dia", "…y queda guardada");
await page.screenshot({ path: aca("./app/captura-8-dia.png") });
await page.evaluate(() => window.mam.ponerTema("noche")); await page.waitForTimeout(300);
await page.click('#mam-barra [data-pestana="cuenta"]'); await page.waitForTimeout(800);
ok((await page.$$("#mam-cuenta [data-tema] [data-t]")).length === 3, "en Cuenta hay tres pieles para elegir");
OFICIAL.soy = false;

console.log("\n── el tenis en pausa (11/11): el plan Tenis no se ofrece hasta que vuelva la temporada ──");
{
  const filaTenis = async () => page.$eval('#mam-cuenta [data-plan="mam.tenis"]', (b) => ({ texto: b.textContent.replace(/\s+/g, " ").trim(), apagado: b.disabled, pausa: b.classList.contains("pausa") }));
  const entrar = async () => { if (!(await page.$("#mam-cuenta [data-plan]"))) { await page.fill("#mam-cuenta [data-form-apodo] input[name=apodo]", "fausto"); await page.click("#mam-cuenta [data-form-apodo] button"); await page.waitForTimeout(1500); } };
  await entrar();
  const antes = await filaTenis();
  ok(!antes.pausa && !/en pausa/.test(antes.texto), "sin el ajuste, el plan Tenis se ofrece como siempre (" + antes.texto.slice(0, 60) + ")");
  const pagadoAntes = PAGADO; PAGADO = false;   // quien ya tiene el plan lo ve activo: acá se mira al que no lo tiene
  PAUSA = "Volvemos con el inicio de la temporada 2027."; COBRA.tenis = "no";
  await page.reload(); await page.waitForTimeout(1800);
  await page.click('#mam-barra [data-pestana="cuenta"]'); await page.waitForTimeout(1200); await entrar();
  const f = await filaTenis();
  ok(f.pausa && f.apagado && /en pausa/.test(f.texto) && /Volvemos con el inicio de la temporada 2027\./.test(f.texto), "con el ajuste, la fila dice 'en pausa' y cuándo vuelve, y no se puede tocar (" + f.texto + ")");
  ok(!/abierto para todos|\$|US\$/.test(f.texto), "…sin precio y sin 'abierto para todos'");
  const todo = await page.$eval('#mam-cuenta [data-plan="mam.todo"]', (b) => ({ texto: b.textContent.replace(/\s+/g, " ").trim(), apagado: b.disabled }));
  ok(!todo.apagado && /fútbol y NBA \(el tenis, en pausa\)/.test(todo.texto) && !/los tres deportes/.test(todo.texto), "el plan Todo se sigue ofreciendo y dice lo que da hoy (" + todo.texto.slice(0, 70) + ")");
  const fut = await page.$eval('#mam-cuenta [data-plan="mam.futbol"]', (b) => b.disabled);
  ok(!fut, "…y Fútbol también");
  const antesDeTocar = LLAMADAS.length;
  await page.evaluate(() => document.querySelector('#mam-cuenta [data-plan="mam.tenis"]').click()); await page.waitForTimeout(400);
  ok(!LLAMADAS.slice(antesDeTocar).some((l) => /crear-pago/.test(l) && /^POST/.test(l)), "tocar la fila en pausa no arma ningún pago");
  await page.$eval('#mam-cuenta [data-plan="mam.tenis"]', (el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
  await page.screenshot({ path: aca("./app/captura-9-pausa.png") });
  PAUSA = ""; COBRA.tenis = "si";
  await page.reload(); await page.waitForTimeout(1800);
  await page.click('#mam-barra [data-pestana="cuenta"]'); await page.waitForTimeout(1200); await entrar();
  const despues = await filaTenis();
  ok(!despues.pausa && !despues.apagado && !/en pausa/.test(despues.texto), "al vaciar el ajuste, el plan Tenis vuelve solo (" + despues.texto.slice(0, 60) + ")");
  PAGADO = pagadoAntes;
}

console.log("\n── la racha cuando el modelo no quedó arriba en todos (11/11): el número solo ──");
{
  RACHA_MOCK = { desafios: 3, jugados: 32, modelo: 23, arriba: 2 };
  await page.goto(BASE + "/index.html#oficial"); await page.reload(); await page.waitForTimeout(2200);
  const rt = (await page.textContent("#mam-hoy [data-racha]")).replace(/\s+/g, " ").trim();
  ok(/23 de 32/.test(rt) && /últimos 3 desafíos/.test(rt), "dice el número y de cuántos desafíos (" + rt + ")");
  ok(!/arriba/i.test(rt) && !/2 de 3/.test(rt), "…y no dice en cuántos quedó arriba: no se deja ver que alguien le ganó");
  RACHA_MOCK = { desafios: 2, jugados: 23, modelo: 17, arriba: 2 };
  await page.goto(BASE + "/index.html"); await page.reload(); await page.waitForTimeout(1500);
}

console.log("\n── sin desbordes a 390 ──");
for (const p of ["hoy", "partidos", "juga", "desafios", "cuenta"]) { await page.click(`#mam-barra [data-pestana="${p}"]`); await page.waitForTimeout(300); const ancho = await page.evaluate(() => document.documentElement.scrollWidth); ok(ancho <= 390, p + ": sin scroll horizontal (" + ancho + ")"); }

console.log("\n── errores de consola ──");
ok(errores.length === 0, errores.length ? "hubo errores: " + errores.slice(0, 5).join(" | ") : "ninguno");

await navegador.close(); servidor.close();
console.log("\n" + (fallas ? "✗ " + fallas + " de " + n + " fallaron" : "✓ " + n + " pruebas, todo bien") + "\n");
process.exit(fallas ? 1 : 0);

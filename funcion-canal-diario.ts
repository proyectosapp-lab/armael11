/* canal-diario — "Los elegidos de hoy" y "La sorpresa" de Mano a mano, y cómo salieron (12/11/2026).

   Qué hace
     modo "elegidos"    A la tarde. Lee los pronósticos de la NBA ya publicados (armaelquinteto.com/datos/nba-hoy.json),
                        guarda en la tabla `elegido` los de más confianza y, si la hay, la sorpresa: el partido donde el
                        modelo elige al que la tabla NO da como favorito. Después lo publica en el canal.
     modo "resultados"  A la mañana. Resuelve lo de anoche con nba-jugados.json y publica cómo salió, con el historial.
     modo "prueba-elegidos" / "prueba-resultados"   Devuelve el texto. No guarda ni publica nada.

   Reglas
     · Cada elección se guarda ANTES del partido (`publicado`): ese registro es el historial público.
     · Una vez guardados los elegidos de un día, no se cambian aunque el pronóstico se mueva después.
     · Un envío por día, tipo y canal (tabla `canal_envio`): si ya salió, no sale dos veces.
     · El historial que se publica cuenta solo desde el primer día que salió al canal.
     · Ninguna promesa: probabilidades, nunca resultados. Sin casas, sin precios.

   Secretos (Supabase → Edge Functions → Secrets). Ninguno va en este archivo.
     RESOLVER_CLAVE       la misma de resolver-desafios: la puerta para que la llame el reloj (pg_cron)
     TELEGRAM_BOT_TOKEN   el token del bot (de @BotFather). Sin él, guarda igual y no publica.
     TELEGRAM_CANAL       el @ del canal (el bot tiene que ser administrador)
*/
const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CLAVE = Deno.env.get("RESOLVER_CLAVE") || "";
const TG_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
const TG_CANAL = Deno.env.get("TELEGRAM_CANAL") || "";
const NBA = "https://armaelquinteto.com/datos/";
const LINK = "https://armael11.com/app/#nba";
const CUANTOS = 3, PISO = 0.65;          // hasta tres elegidos, y solo si el modelo les da 65 % o más
const PISO_SORPRESA = 0.52;              // la sorpresa: el modelo le da más de 52 % al que la tabla da por abajo de 50 %

type Fila = { id?: number; dia: string; tipo: string; deporte: string; partido: string; empieza: string; local: string; visita: string; eleccion: number; p: number; p_tabla: number | null; margen: number | null; motivo: string | null; orden: number; resultado?: number | null; marcador?: string | null };

const H = { apikey: SB_SERVICE, Authorization: "Bearer " + SB_SERVICE, "Content-Type": "application/json" };
async function leer(ruta: string) { const r = await fetch(SB_URL + "/rest/v1/" + ruta, { headers: H }); if (!r.ok) throw new Error("leer " + ruta.split("?")[0] + ": " + r.status + " " + (await r.text()).slice(0, 160)); return r.json(); }
async function escribir(ruta: string, metodo: string, cuerpo: unknown, prefer = "return=representation") { const r = await fetch(SB_URL + "/rest/v1/" + ruta, { method: metodo, headers: { ...H, Prefer: prefer }, body: JSON.stringify(cuerpo) }); if (!r.ok) throw new Error("escribir " + ruta.split("?")[0] + ": " + r.status + " " + (await r.text()).slice(0, 160)); return r.status === 204 ? null : r.json().catch(() => null); }
const diaAR = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const fechaLarga = (dia: string) => { const t = new Intl.DateTimeFormat("es", { timeZone: "UTC", weekday: "long", day: "numeric", month: "numeric" }).format(new Date(dia + "T12:00:00Z")); return t.replace(",", ""); };
const pct = (p: number) => Math.round(p * 100) + " %";
const elegidoDe = (f: Fila) => (f.eleccion === 1 ? f.local : f.visita), rivalDe = (f: Fila) => (f.eleccion === 1 ? f.visita : f.local);

/* ── lo que dice el modelo hoy (NBA): ya está calculado y publicado; acá solo se lee ── */
async function candidatosNba(ahora: number) {
  const r = await fetch(NBA + "nba-hoy.json?t=" + ahora); if (!r.ok) throw new Error("nba-hoy.json: " + r.status);
  const d = await r.json(); const lista: Omit<Fila, "dia" | "tipo" | "orden">[] = [];
  for (const p of d.partidos || []) {
    const empieza = Date.parse(p.fecha), m = p.m1 || p.m0;
    if (!(empieza > ahora + 20 * 60000 && empieza < ahora + 14 * 3600000) || !m || typeof m.p !== "number") continue;
    const local = m.p >= 0.5, vp = p.vara && typeof p.vara.p === "number" ? p.vara.p : null;
    // las bajas del equipo que NO eligió el modelo: lo que explica por qué se aparta de la tabla
    const rival = local ? p.visita : p.local;
    const bajas = (rival.jugadores || []).filter((j: { ausente?: boolean; min?: number }) => j.ausente && (j.min || 0) >= 20).sort((a: { min: number }, b: { min: number }) => b.min - a.min).slice(0, 2).map((j: { n: string }) => j.n);
    lista.push({ deporte: "nba", partido: String(p.id), empieza: new Date(empieza).toISOString(), local: p.local.apodo || p.local.nombre, visita: p.visita.apodo || p.visita.nombre,
      eleccion: local ? 1 : 2, p: +(local ? m.p : 1 - m.p).toFixed(3), p_tabla: vp == null ? null : +(local ? vp : 1 - vp).toFixed(3),
      margen: typeof m.margen === "number" ? +Math.abs(m.margen).toFixed(1) : null, motivo: bajas.length ? "no juega " + bajas.join(" ni ") + " en " + (rival.apodo || rival.nombre) : null });
  }
  return { generado: d.generado as string, parte: d.parte ? (d.parte.fecha || "") + " " + (d.parte.hora || "") : "", lista };
}
function elegir(lista: Omit<Fila, "dia" | "tipo" | "orden">[], dia: string): Fila[] {
  const top = lista.filter((x) => x.p >= PISO).sort((a, b) => b.p - a.p).slice(0, CUANTOS);
  const ya = new Set(top.map((x) => x.partido));
  const sorpresa = lista.filter((x) => !ya.has(x.partido) && x.p_tabla != null && x.p_tabla < 0.5 && x.p >= PISO_SORPRESA).sort((a, b) => (b.p - (b.p_tabla as number)) - (a.p - (a.p_tabla as number)))[0];
  const out: Fila[] = top.map((x, i) => ({ ...x, dia, tipo: "elegido", orden: i + 1 }));
  if (sorpresa) out.push({ ...sorpresa, dia, tipo: "sorpresa", orden: 9 });
  return out;
}

/* ── el historial: solo desde el primer día que salió al canal ── */
async function historial() {
  const primero = await leer("canal_envio?select=dia&tipo=eq.elegidos&ok=is.true&order=dia.asc&limit=1");
  if (!primero.length) return null;
  const f: Fila[] = await leer("elegido?select=tipo,eleccion,resultado&resultado=not.is.null&dia=gte." + primero[0].dia);
  const de = (t: string) => { const l = f.filter((x) => x.tipo === t); return { n: l.length, ok: l.filter((x) => x.eleccion === x.resultado).length }; };
  return { elegido: de("elegido"), sorpresa: de("sorpresa") };
}
const PIE = "App independiente. El modelo estima probabilidades, no asegura resultados. Para mayores de 18.";

function textoElegidos(dia: string, filas: Fila[], h: Awaited<ReturnType<typeof historial>>) {
  const top = filas.filter((f) => f.tipo === "elegido").sort((a, b) => a.orden - b.orden), s = filas.find((f) => f.tipo === "sorpresa");
  const L: string[] = ["Los elegidos de hoy · NBA · " + fechaLarga(dia), ""];
  top.forEach((f, i) => { L.push(`${i + 1}. ${elegidoDe(f)} le gana a ${rivalDe(f)} · ${pct(+f.p)}`); if (f.margen != null) L.push(`   margen esperado: ${Math.round(+f.margen)} puntos`); });
  if (top.length >= 2) L.push("", `${top.length === 2 ? "Los dos" : "Los " + ["", "", "", "tres", "cuatro", "cinco"][top.length]} juntos: ${pct(top.reduce((a, f) => a * +f.p, 1))}.`);
  if (s) { L.push("", "La sorpresa", `${elegidoDe(s)} le gana a ${rivalDe(s)} · ${pct(+s.p)}`, `Por la tabla es al revés (${pct(1 - +(s.p_tabla as number))} para ${rivalDe(s)})` + (s.motivo ? ", pero " + s.motivo + "." : ".")); }
  if (h && h.elegido.n >= 6) L.push("", `Historial de los elegidos: ${h.elegido.ok} de ${h.elegido.n}.` + (h.sorpresa.n >= 4 ? ` De las sorpresas: ${h.sorpresa.ok} de ${h.sorpresa.n}.` : ""));
  L.push("", "Todos los partidos de hoy, con su número: " + LINK, PIE);
  return L.join("\n");
}
function textoResultados(dia: string, filas: Fila[], h: Awaited<ReturnType<typeof historial>>) {
  const top = filas.filter((f) => f.tipo === "elegido").sort((a, b) => a.orden - b.orden), s = filas.find((f) => f.tipo === "sorpresa");
  const linea = (f: Fila) => { const [pl, pv] = String(f.marcador || "").split("-"); const bien = f.eleccion === f.resultado; return `${bien ? "✓" : "✗"} ${f.local} ${pl} – ${f.visita} ${pv}` + (bien ? "" : ` (el modelo eligió a ${elegidoDe(f)}, ${pct(+f.p)})`); };
  const L: string[] = [`Los elegidos del ${fechaLarga(dia)} · NBA: ${top.filter((f) => f.eleccion === f.resultado).length} de ${top.length}`, ""];
  top.forEach((f) => L.push(linea(f)));
  if (s) L.push("", "La sorpresa", linea(s));
  if (h && h.elegido.n >= 3) L.push("", `Historial de los elegidos: ${h.elegido.ok} de ${h.elegido.n}.` + (h.sorpresa.n >= 2 ? ` De las sorpresas: ${h.sorpresa.ok} de ${h.sorpresa.n}.` : ""));
  L.push("", PIE);
  return L.join("\n");
}

/* ── publicar: Telegram. Sin secretos, no publica (y lo dice). El token nunca sale en la respuesta. ── */
async function telegram(texto: string) {
  if (!TG_TOKEN || !TG_CANAL) return { ok: false, detalle: "falta TELEGRAM_BOT_TOKEN o TELEGRAM_CANAL" };
  try {
    const r = await fetch("https://api.telegram.org/bot" + TG_TOKEN + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: TG_CANAL, text: texto, disable_web_page_preview: true }) });
    const j = await r.json().catch(() => ({}));
    return { ok: !!j.ok, detalle: j.ok ? "mensaje " + (j.result && j.result.message_id) : String(j.description || r.status).slice(0, 200) };
  } catch (_e) { return { ok: false, detalle: "no se pudo hablar con Telegram" }; }
}
async function publicar(dia: string, tipo: string, texto: string) {
  const ya = await leer(`canal_envio?select=id&dia=eq.${dia}&tipo=eq.${tipo}&canal=eq.telegram&ok=is.true`);
  if (ya.length) return { ok: true, detalle: "ya había salido" };
  const r = await telegram(texto);
  await escribir("canal_envio?on_conflict=dia,tipo,canal", "POST", { dia, tipo, canal: "telegram", texto, ok: r.ok, detalle: r.detalle }, "resolution=merge-duplicates,return=minimal");
  return r;
}

async function elegidos(prueba: boolean) {
  const ahora = Date.now(), dia = diaAR(ahora);
  let filas: Fila[] = await leer(`elegido?dia=eq.${dia}&deporte=eq.nba&order=orden`), fuente: Record<string, unknown> = { guardados: true };
  if (!filas.length) {
    const c = await candidatosNba(ahora); fuente = { generado: c.generado, parte: c.parte, partidos: c.lista.length };
    filas = elegir(c.lista, dia);
    if (!filas.filter((f) => f.tipo === "elegido").length) return { dia, sinElegidos: true, fuente, motivo: "ningún partido de hoy llega a " + pct(PISO) };
    if (!prueba) filas = await escribir("elegido", "POST", filas);
  }
  const texto = textoElegidos(dia, filas, await historial());
  if (prueba) return { dia, prueba: true, fuente, texto };
  return { dia, fuente, envio: await publicar(dia, "elegidos", texto), texto };
}
async function resultados(prueba: boolean) {
  const ahora = Date.now(), hoy = diaAR(ahora);
  const pend: Fila[] = await leer("elegido?resultado=is.null&deporte=eq.nba&empieza=lt." + new Date(ahora - 150 * 60000).toISOString());
  let resueltos = 0;
  if (pend.length) {
    const r = await fetch(NBA + "nba-jugados.json?t=" + ahora); if (!r.ok) throw new Error("nba-jugados.json: " + r.status);
    const j = await r.json(); const por = new Map<string, { pl: number; pv: number }>(); for (const p of j.partidos || []) if (p && p.id != null && typeof p.pl === "number" && typeof p.pv === "number" && p.pl !== p.pv) por.set(String(p.id), p);
    for (const f of pend) { const p = por.get(f.partido); if (!p) continue; resueltos++; if (!prueba) await escribir("elegido?id=eq." + f.id, "PATCH", { resultado: p.pl > p.pv ? 1 : 2, marcador: p.pl + "-" + p.pv, resuelto: new Date().toISOString() }, "return=minimal"); }
  }
  // el último día anterior a hoy, entero y resuelto, que todavía no se contó (y no más viejo que tres días)
  const ult: Fila[] = await leer(`elegido?dia=lt.${hoy}&deporte=eq.nba&order=dia.desc,orden&limit=8`);
  if (!ult.length) return { resueltos, nada: "todavía no hay elegidos anteriores" };
  const dia = ult[0].dia, filas = ult.filter((f) => f.dia === dia);
  if (Date.parse(hoy) - Date.parse(dia) > 3 * 864e5) return { resueltos, nada: "lo último es del " + dia + ": muy viejo para contarlo" };
  if (filas.some((f) => f.resultado == null)) return { resueltos, dia, pendientes: filas.filter((f) => f.resultado == null).length };
  const texto = textoResultados(dia, filas, await historial());
  if (prueba) return { resueltos, dia, prueba: true, texto };
  return { resueltos, dia, envio: await publicar(dia, "resultados", texto), texto };
}

Deno.serve(async (req) => {
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "solo POST" }, 405);
  const auth = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!CLAVE || auth !== CLAVE) return json({ error: "sin permiso" }, 401);
  let modo = ""; try { modo = String(((await req.json()) || {}).modo || ""); } catch (_e) { modo = ""; }
  try {
    if (modo === "elegidos" || modo === "prueba-elegidos") return json(await elegidos(modo !== "elegidos"));
    if (modo === "resultados" || modo === "prueba-resultados") return json(await resultados(modo !== "resultados"));
    return json({ error: "modo desconocido" }, 400);
  } catch (e) { return json({ error: String((e && (e as Error).message) || e).slice(0, 300) }, 500); }
});

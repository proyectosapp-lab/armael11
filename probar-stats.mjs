/* ══════════════════════════════════════════════════════════════════════════
   PRUEBA DE LOS NÚMEROS
     node probar-stats.mjs
   No toca la red.

   Nace de comparar nuestra tabla con la que ve cualquier hincha: nos daban
   24 y 25 partidos jugados donde la oficial dice 21 y 22. La cuenta estaba
   bien; lo que estaba mal era qué partidos entraban.
   ══════════════════════════════════════════════════════════════════════════ */
import { calcular, esFaseRegular, rachasDe, tablaPrincipal, MINIMO_TABLA } from "./stats-calc.mjs";
import { statsDeLiga, filaDeCalculo, etiquetaTemporada, escribirStatsLigas } from "./stats-ligas.mjs";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

const casos = [];
const caso = (n, ok, extra = "") => casos.push([n, ok, extra]);

/* ── 1. qué es fase regular y qué no ─────────────────────────────────────
   Nombres de ronda tal como los devuelve API-Football para Argentina.  */
{
  const regular = ["Regular Season - 1", "Regular Season - 22", "Apertura - 14",
                   "Clausura - 7", "1st Phase - 3"];
  const playoff = ["Final", "Semi-finals", "Cuartos de Final", "Octavos de Final",
                   "8th Finals", "Play-offs", "Reclasificación", "3rd Place Final",
                   "1/8 Finals", "1/4 Finals"];
  caso("las rondas de fase regular pasan", regular.every(esFaseRegular),
       regular.filter(r => !esFaseRegular(r)).join(" · "));
  caso("las de eliminación quedan afuera", playoff.every(r => !esFaseRegular(r)),
       playoff.filter(esFaseRegular).join(" · "));
  caso("una ronda vacía se toma como fase regular", esFaseRegular("") && esFaseRegular(null));
  /* 27/11/2026: los octavos llegaron como "Round of 16" y entraron como fase regular */
  const sueltas = ["Round of 16", "2nd Phase - Round of 16", "Relegation Round", "Promotion Play-offs", "Trofeo de Campeones", "Knockout Round", "1/16 Finals"];
  caso("tampoco pasan las rondas sueltas en inglés ni los partidos fuera de torneo", sueltas.every(r => !esFaseRegular(r)), sueltas.filter(esFaseRegular).join(" · "));
}
/* ── 1 bis. una ronda suelta no puede quedar como la tabla principal ──────
   El 21/11/2026 se jugó el primer partido de una ronda con nombre nuevo. Quedó como un "torneo" de dos equipos,
   primero en la lista: `tabla` pasó a tener dos filas y la publicación se frenó seis días. */
{
  const eq = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, n: "Equipo " + String.fromCharCode(65 + i) }));
  const P = []; let id = 1;
  for (let f = 0; f < 6; f++) for (let i = 0; i < 6; i++) { const h = eq[(i + f) % 12], a = eq[(11 - i + f) % 12]; if (h.id === a.id) continue;
    P.push({ id: id++, fecha: "2026-08-" + String(10 + f).padStart(2, "0") + "T20:00:00Z", h: h.id, hn: h.n, a: a.id, an: a.n, gh: (i + f) % 3, ga: i % 2, ronda: "Clausura - " + (f + 1) }); }
  P.push({ id: id++, fecha: "2026-11-21T20:00:00Z", h: eq[0].id, hn: eq[0].n, a: eq[1].id, an: eq[1].n, gh: 1, ga: 0, ronda: "Copa Rara - 1" });
  const out = calcular(P, {});
  caso("la ronda suelta de dos equipos no queda como tabla", !out.tablas.some(t => t.filas.length < MINIMO_TABLA), out.tablas.map(t => t.nombre + " " + t.filas.length).join(" · "));
  caso("la tabla principal tiene a todos", out.tabla.length === 12, String(out.tabla.length));
  caso("si todas son chicas, la principal es la más grande", tablaPrincipal([{ filas: [1, 2] }, { filas: [1, 2, 3, 4] }, { filas: [1] }]).filas.length === 4);
}

/* ── 2. la mezcla de fases deforma la tabla ──────────────────────────────
   Se arma un torneo chico: cuatro equipos, todos contra todos (3 partidos
   cada uno), y después una final entre dos. Los finalistas terminan con 4
   partidos y los otros con 3. Es exactamente lo que nos pasaba.        */
const dameTabla = (out, n) => out.tablas.find(t => t.nombre === n);

const pt = (id, h, a, gh, ga, ronda) => ({ id, fecha: "2026-0" + id + "-01T20:00:00+00:00",
  h, hn: "E" + h, a, an: "E" + a, gh, ga, ronda, th: null, ta: null, xh: null, xa: null });

const liga = [
  pt(1, 1, 2, 2, 0, "Regular Season - 1"),
  pt(2, 3, 4, 1, 1, "Regular Season - 1"),
  pt(3, 1, 3, 1, 0, "Regular Season - 2"),
  pt(4, 2, 4, 0, 3, "Regular Season - 2"),
  pt(5, 1, 4, 2, 2, "Regular Season - 3"),
  pt(6, 2, 3, 1, 2, "Regular Season - 3"),
];
const final = [pt(7, 1, 3, 3, 0, "Final")];

{
  const conTodo  = calcular([...liga, ...final]);
  const soloLiga = calcular(liga);
  const pjTodo = [...new Set(dameTabla(conTodo, "Anual").filas.map(t => t.pj))].sort();
  const pjLiga = [...new Set(dameTabla(soloLiga, "Anual").filas.map(t => t.pj))].sort();
  caso("sumando la final, unos juegan 4 y otros 3", pjTodo.join(",") === "3,4", pjTodo.join(","));
  caso("con solo la fase regular, todos juegan lo mismo", pjLiga.join(",") === "3", pjLiga.join(","));
  caso("y el filtro deja fuera la final",
       [...liga, ...final].filter(m => esFaseRegular(m.ronda)).length === 6);
}

/* ── 2b. una tabla por torneo, y el que se juega va primero ──────────────
   /standings devolvió las zonas del Apertura, que ya terminó, y del
   Clausura no devolvió nada. La tabla del torneo en curso hay que armarla
   con los partidos.                                                     */
{
  const ape = [
    pt(21, 1, 2, 1, 0, "Apertura - 1"), pt(22, 3, 4, 2, 2, "Apertura - 1"),
    pt(23, 1, 3, 0, 1, "Apertura - 2"), pt(24, 2, 4, 1, 1, "Apertura - 2"),
  ].map(m => ({ ...m, fecha: "2026-03-0" + (m.id - 20) + "T20:00:00+00:00" }));
  const cla = [
    pt(31, 1, 4, 3, 0, "Clausura - 1"), pt(32, 2, 3, 0, 0, "Clausura - 1"),
  ].map(m => ({ ...m, fecha: "2026-08-0" + (m.id - 30) + "T20:00:00+00:00" }));

  const out = calcular([...ape, ...cla]);
  const nombres = out.tablas.map(t => t.nombre);
  caso("aparecen Apertura, Clausura y Anual", nombres.join(" · ") === "Clausura · Apertura · Anual",
       nombres.join(" · "));
  caso("el torneo que se está jugando va PRIMERO", nombres[0] === "Clausura");
  caso("y `tabla` apunta a esa", out.tabla === out.tablas[0].filas);
  caso("el Clausura cuenta solo sus partidos",
       dameTabla(out, "Clausura").filas.every(t => t.pj === 1));
  caso("el Apertura cuenta solo los suyos",
       dameTabla(out, "Apertura").filas.every(t => t.pj === 2));
  caso("y la anual los suma", dameTabla(out, "Anual").filas.every(t => t.pj === 3));
  caso("con un torneo solo no se duplica la tabla",
       calcular(liga).tablas.length === 1);
}

/* ── 3. TODAS las tablas, no una ─────────────────────────────────────────
   La liga publica varias: el torneo terminado, el que está en curso, cada
   zona. Quedarse con una y elegirla mal —agarramos la del torneo YA
   TERMINADO— muestra algo cierto y viejo, que se ve igual de mal que algo
   falso. Van todas, y la anual calculada por nosotros va siempre.      */
{
  const apertura = { nombre: "Torneo Apertura", filas: [
    { id: 1, nom: "El primero", pj: 16, g: 10, e: 2, p: 4, gf: 30, gc: 15, pts: 32, forma: ["G","G","E"] },
    { id: 3, nom: "El tercero", pj: 16, g: 8,  e: 4, p: 4, gf: 22, gc: 18, pts: 28, forma: ["E","P","G"] },
  ]};
  const clausura = { nombre: "Clausura - Zona A", filas: [
    { id: 3, nom: "El tercero", pj: 6, g: 4, e: 1, p: 1, gf: 9, gc: 4, pts: 13, forma: ["G","G","P"] },
    { id: 1, nom: "El primero", pj: 6, g: 2, e: 2, p: 2, gf: 7, gc: 7, pts: 8,  forma: ["P","E","G"] },
  ]};
  /* Ojo con esto: `calcular` NO filtra por ronda. Cuenta lo que le dan. El
     filtro es responsabilidad de quien trae los partidos, y así queda
     escrito acá abajo para que nadie lo dé por hecho.                  */
  const regular = [...liga, ...final].filter(m => esFaseRegular(m.ronda));
  const out = calcular(regular, { tablas: [apertura, clausura] });

  caso("guarda las dos de la liga más la anual", out.tablas.length === 3,
       out.tablas.map(t => t.nombre).join(" · "));
  caso("la anual está marcada como calculada", dameTabla(out, "Anual").oficial === false);
  caso("las de la liga quedan marcadas como oficiales",
       dameTabla(out, "Torneo Apertura").oficial === true &&
       dameTabla(out, "Clausura - Zona A").oficial === true);
  caso("cada tabla conserva SUS propios puntos",
       dameTabla(out, "Torneo Apertura").filas.find(f => f.id === 1).pts === 32 &&
       dameTabla(out, "Clausura - Zona A").filas.find(f => f.id === 1).pts === 8);
  caso("y su propio orden", dameTabla(out, "Clausura - Zona A").filas[0].id === 3);
  caso("la anual, ya filtrada, no cuenta la final",
       dameTabla(out, "Anual").filas.every(f => f.pj === 3),
       dameTabla(out, "Anual").filas.map(f => f.pj).join(","));
  caso("y si NO se filtra antes, la final se cuela: el filtro es del que trae",
       dameTabla(calcular([...liga, ...final]), "Anual").filas.some(f => f.pj === 4));
  caso("las rachas salen de los partidos, no de la tabla elegida",
       out.rachas.invictos.length > 0 && out.records.masGoleador.length > 0);
}

/* Sin tablas de la liga, queda la anual sola y no se rompe nada. */
{
  const out = calcular(liga);
  caso("sin /standings y con un torneo, queda solo la anual",
       out.tablas.length === 1 && out.tablas[0].nombre === "Anual");
  caso("y el campo `oficial` dice que no lo es", out.oficial === false);
  caso("`tabla` sigue existiendo para lo que ya la leía", Array.isArray(out.tabla) && out.tabla.length === 4);
}

/* ── 4. rachas ───────────────────────────────────────────────────────────── */
{
  const h = r => r.split("").map(x => ({ r: x }));
  caso("racha actual: tres ganados al hilo", rachasDe(h("PEGGG")).actual.n === 3);
  caso("el invicto más largo cuenta empates", rachasDe(h("PEEGGP")).invicto === 4);
  caso("sin partidos no se rompe", rachasDe([]).actual.tipo === "—");
}

/* ── 5. el xG parcial no contamina ────────────────────────────────────────
   Comparar los goles de todos los partidos contra el xG de unos pocos daba
   diferencias imposibles. Con menos de cinco partidos con xG, no se opina. */
{
  const conPocos = liga.map((m, i) => i < 2 ? { ...m, xh: 1.1, xa: 0.9 } : m);
  const out = calcular(conPocos);
  caso("con dos partidos de xG no se publica diferencia",
       out.tabla.every(t => t.xgDif === null));
  /* El piso son cinco partidos CON xG por equipo, así que hace falta una
     rueda más: con seis fechas cada uno llega a seis.                  */
  const dosRuedas = [...liga, ...liga.map(m => ({ ...m, id: m.id + 10 }))]
    .map(m => ({ ...m, xh: 1.1, xa: 0.9 }));
  const out2 = calcular(dosRuedas);
  caso("con seis partidos con xG por equipo, ya se opina",
       out2.tabla.every(t => t.xgDif !== null),
       "pjXG: " + out2.tabla.map(t => t.pjXG).join(","));
  caso("y la diferencia compara goles y xG del MISMO universo",
       out2.tabla.every(t => Math.abs((t.gfXG - t.xg) - t.xgDif) < 0.05));
}


/* ── 8/10/2026: los Números de las otras diez ligas ──────────────────────
   Salen de estadisticas/<liga>.json con la misma cuenta. Lo que se prueba
   es la traducción de formato, el peso y lo que NO debe salir.          */
{
  const equipos = ["Alfa", "Beta", "Gama", "Delta", "Eps", "Zeta"];
  const ps = []; let id = 1;
  for (let v = 0; v < 2; v++) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    if (i === j) continue;
    ps.push({ id: id++, fecha: new Date(Date.UTC(2026, 7, 1) + id * 864e5).toISOString(),
              ronda: "Regular Season - " + ((id % 10) + 1), estado: id % 7 === 0 ? "NS" : "FT",
              local: 10 + i, visita: 10 + j, nl: equipos[i], nv: equipos[j],
              gl: (i * 3 + j) % 4, gv: (i + j * 2) % 3,
              st: id % 2 ? { tl: 10 + i, tv: 8 + j, xl: 1.1, xv: 0.8 } : undefined });
  }
  const info = { slug: "prueba", nombre: "Liga Prueba", pais: "Pruebalandia", zona: "europa" };
  const conSt = ps.find(p => p.st), sinSt = ps.find(p => !p.st);
  const f = filaDeCalculo(conSt);
  caso("la fila de la semanal se traduce a lo que lee la cuenta",
       f.h === conSt.local && f.hn === conSt.nl && f.gh === conSt.gl && f.xh === 1.1 && f.th === conSt.st.tl);
  caso("sin estadísticas, el xG queda en null y los tiros vacíos",
       filaDeCalculo(sinSt).xh === null && filaDeCalculo(sinSt).th === undefined);
  const st = statsDeLiga({ temporada: 2026, actualizado: "2026-10-01T00:00:00Z", partidos: ps }, info);
  caso("salen los números de la liga", !!st && st.liga === "Liga Prueba (Pruebalandia)" && st.slug === "prueba");
  caso("solo cuenta los jugados", st.partidosJugados === ps.filter(p => p.estado === "FT").length);
  caso("la temporada europea se escribe 2026/27", st.temporadaEtiqueta === "2026/27" &&
       etiquetaTemporada({ zona: "america" }, 2026) === "2026");
  caso("la tabla tiene a los seis con posición y forma",
       st.tabla.length === 6 && st.tabla.every(t => t.pos && Array.isArray(t.forma)));
  caso("sin historial ni datos de jugador: pesa poco y no promete nada",
       !JSON.stringify(st).includes('"hist"') && st.jugadores === null && st.faltan === null &&
       JSON.stringify(st).length < 40000, String(JSON.stringify(st).length));
  caso("las rachas y los récords traen el nombre y el dato, nada más",
       st.rachas.invictos.every(t => t.nom && t.rachas && t.localPts === undefined));
  caso("con menos de diez partidos no hay números",
       statsDeLiga({ partidos: ps.slice(0, 5) }, info) === null && statsDeLiga(null, info) === null);
  caso("la nota dice que no es la tabla de la liga y no explica la cuenta",
       /No es la tabla que publica la liga/.test(st.nota) && !/calcul[ao]\b.*(cómo|como)/i.test(st.nota));

  const dir = pathToFileURL(mkdtempSync(tmpdir() + "/stats-") + "/");
  const lista = escribirStatsLigas({
    ligas: [{ slug: "argentina", nombre: "Liga Profesional", pais: "Argentina", zona: "america" }, info,
            { slug: "vacia", nombre: "Sin datos", pais: "Nadie", zona: "america" }],
    leer: f => f.includes("prueba") ? { temporada: 2026, partidos: ps } : null, DATOS: dir });
  caso("escribe un JSON por liga con datos y la lista para el desplegable",
       existsSync(new URL("stats-prueba.json", dir)) && existsSync(new URL("stats-ligas.js", dir)) &&
       !existsSync(new URL("stats-vacia.json", dir)));
  caso("Argentina está en la lista aunque no tenga semanal (la trae stats-liga.js), y primera",
       lista[0].slug === "argentina" && lista.length === 2 && lista[1].partidos === st.partidosJugados);
  caso("la lista es un script con una sola global",
       /^window\.STATS_LIGAS_LISTA=\[/.test(readFileSync(new URL("stats-ligas.js", dir), "utf8")));
}

/* ─── resultado ──────────────────────────────────────────────────────────── */
const linea = "─".repeat(70);
console.log("\n" + linea);
casos.forEach(([n, ok, extra]) => {
  console.log("  " + (ok ? "ok    " : "MAL   ") + n);
  if (!ok && extra) console.log("        " + extra);
});
console.log(linea);
const mal = casos.filter(c => !c[1]).length;
console.log(mal ? "\n" + mal + " de " + casos.length + " MAL\n"
                : "\n" + casos.length + " de " + casos.length + ". Todo bien.\n");
process.exit(mal ? 1 : 0);

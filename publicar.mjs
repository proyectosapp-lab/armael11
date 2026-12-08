/* ══════════════════════════════════════════════════════════════════════════
   PUBLICAR — la corrida entera, en un solo lugar.

   Por qué existe este archivo y no está todo en el .yml de GitHub: la carpeta
   `.github` empieza con punto, así que el explorador de archivos la esconde y
   NO se sube arrastrando la carpeta al navegador. Ya nos pasó dos veces. La
   segunda fue peor que la primera, porque no falló: la corrida salió verde,
   el feed se actualizó, y el paso nuevo —el que arreglaba la tabla— no estaba
   en el archivo que GitHub leía. Todo parecía andar y la tabla seguía mal.

   Entonces el .yml queda mínimo y no se toca nunca más: llama a esto. Y esto
   vive en la raíz, que sí se sube con el resto.

     node publicar.mjs              todo
     node publicar.mjs --sin-red    solo las pruebas
   ══════════════════════════════════════════════════════════════════════════ */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, appendFileSync, rmSync } from "node:fs";
import { enHoraArgentina } from "./fantasy.mjs";
import { CADA_HORAS, hayQueCorrer, leerSellos, sellar, hayAlguno, listaVacia, firmaDe } from "./frescura.mjs";

const aca = p => new URL(p, import.meta.url);
const soloPruebas = process.argv.includes("--sin-red");
const hayKey = !!process.env.API_FOOTBALL_KEY;

const linea = "═".repeat(74);
let fallas = [];
let salteados = [];

/* ─── CUÁNTO SALE PUBLICAR ───────────────────────────────────────────────
   Una corrida completa son unos 1.200 pedidos a la API: las seis ligas son
   ~800, los treinta clubes ~400, y el resto calderilla. El workflow corre
   cada tres horas Y en cada push, así que una tarde de seis versiones
   publicadas sumó catorce corridas y se comió los 7.500 pedidos del día.

   Por eso ahora cada paso caro lleva su sello: si lo que produjo sigue ahí
   y se bajó hace poco, se saltea. Los sellos sobreviven de una corrida a la
   otra porque el workflow los guarda en su cache; sin eso, esto no serviría
   de nada.

   `Run workflow` a mano trae TODO igual. Es la salida de emergencia y está
   pensada para usarse poco: cuesta una corrida completa.               */
const SELLOS_EN = new URL("./.sellos.json", import.meta.url);
const sellos = leerSellos(SELLOS_EN);
const EVENTO = process.env.GITHUB_EVENT_NAME || "a mano";

/* ── QUIÉN APRETÓ EL BOTÓN, Y POR QUÉ IMPORTA ────────────────────────────
   "Run workflow trae todo de nuevo" tiene sentido cuando lo aprieta una
   persona: es la salida de emergencia, cuesta una corrida completa y se usa
   dos veces por mes.

   El 16/9/2026 le abrí esa puerta a un robot sin darme cuenta. El workflow
   del backtest, cuando suma una liga, dispara la publicación con
   `gh workflow run`, y para GitHub eso ES un workflow_dispatch. Fausto sumó
   cuatro ligas seguidas: cuatro corridas completas forzadas en una hora,
   unos 1.200 pedidos cada una, y la cuota diaria de la API -7.500- se acabó
   a la tarde. El paso de las ligas no pudo bajar una sola y la app quedó sin
   simulador. El 31 de agosto otra vez, por una puerta nueva.

   GitHub dice quién disparó la corrida. Si es el bot, esto es un aviso de
   "hay una liga nueva, publicá", no una orden de bajar el mundo: se respetan
   los sellos como en cualquier otra ronda. Una persona apretando el botón
   sigue trayendo todo.                                                   */
const QUIEN = (process.env.GITHUB_TRIGGERING_ACTOR || process.env.GITHUB_ACTOR || "").toLowerCase();
const ES_ROBOT = QUIEN.includes("github-actions") || QUIEN.endsWith("[bot]");
const FORZAR = (EVENTO === "workflow_dispatch" && !ES_ROBOT) || process.argv.includes("--todo");
if (EVENTO === "workflow_dispatch" && ES_ROBOT)
  console.log("\n  Disparada por el workflow del backtest: ronda normal, sin bajar todo de nuevo.");

/* ─── DOS RONDAS: LA CORTA Y LA COMPLETA ─────────────────────────────────
   El reloj del workflow pasó de cada tres horas a cada quince minutos, pero
   NO para bajar todo cada quince minutos: para mirar si salió el once del
   DT del partido que está por empezar. Esa es la ronda CORTA: veinte
   segundos, un pedido por partido en ventana, y publica solo si encontró
   una formación nueva.

   La COMPLETA -feeds, planteles, ligas, tabla, fantasy- sigue siendo cada
   tres horas. Se decide por sello y no por la hora del reloj: GitHub atrasa
   las corridas programadas diez, veinte, treinta minutos, y "la de las 9 en
   punto" a veces corre a las 9:25. Con el sello, la primera ronda que pasa
   después de dos horas y cincuenta desde la última completa, es completa.

   Subir un zip o apretar Run workflow siempre es completa, como antes.  */
const HACE_COMPLETA = 2.83 * 36e5;
const ultimaCompleta = sellos.completa || 0;
const MODO = (EVENTO === "schedule" && (Date.now() - ultimaCompleta) < HACE_COMPLETA)
  ? "corta" : "completa";
const salidaWorkflow = (nombre, valor) => {
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, nombre + "=" + valor + "\n");
};
const dat = f => new URL("./sitio/datos/" + f, import.meta.url);
const datosDe = pre => { try {
  return readdirSync(new URL("./sitio/datos/", import.meta.url))
    .filter(f => f.startsWith(pre)).map(f => dat(f));
} catch (e) { return []; } };

/* ── QUÉ ARCHIVOS HACEN CADA PASO ────────────────────────────────────────
   No es la lista de todo lo que el script importa: es la de los archivos
   que, al cambiar, cambian el RESULTADO. Con eso alcanza para que un
   arreglo se vea en la corrida siguiente y no al día siguiente.

   Se elige a mano y no siguiendo los `import`: seguir los imports metería
   `frescura.mjs` en todos los pasos, y entonces tocar este comentario
   costaría una corrida completa. Mejor una lista corta y explícita.

   Si un archivo de estos no está, `firmaDe` lo firma como "falta": la firma
   cambia, el paso se rehace, y eso es lo correcto — un archivo que
   desapareció es un cambio de código como cualquier otro.              */
const CODIGO_DE = {
  ligas:   ["ligas-api.mjs", "juego.js", "fecha-de-liga.mjs", "ligas.json"],
  juego:   ["datos-juego.mjs", "juego.js", "formaciones.mjs", "clubes.json"],
  tabla:   ["stats-api.mjs"],
  fantasy: ["fantasy-api.mjs", "fantasy.mjs", "fases.mjs", "fases-reglas.mjs"],
  puntos:  ["puntos-api.mjs", "fantasy.mjs"],
};
const firmaDelPaso = sello => firmaDe((CODIGO_DE[sello] || []).map(n => aca("./" + n)));

/* `obligatorio` es lo que, si falla, no vale la pena publicar. El resto sigue:
   que YouTube no conteste no es razón para dejar el sitio sin feed.        */
function paso(nombre, script, { obligatorio = false, args = [], sello = null,
                               produce = [] } = {}) {
  const firma = sello ? firmaDelPaso(sello) : null;
  /* El salteo va ANTES de imprimir el título: un paso que no corrió no
     merece un encabezado que parezca que corrió. */
  if (sello) {
    const q = hayQueCorrer({ sello: sellos[sello], ahora: Date.now(),
                             cada: CADA_HORAS[sello], forzar: FORZAR,
                             hayResultado: hayAlguno(produce),
                             firma, firmaVieja: sellos["firma:" + sello] });
    if (!q.correr) {
      console.log("\n  ↷ " + nombre + ": " + q.porque);
      salteados.push(sello);
      return true;
    }
  }
  console.log("\n" + linea);
  console.log("  " + nombre);
  console.log(linea);
  const r = spawnSync(process.execPath, [script, ...args],
    { cwd: new URL(".", import.meta.url), stdio: "inherit", env: process.env });
  const ok = r.status === 0;
  if (!ok) {
    fallas.push(nombre);
    console.log("\n  ✗ " + nombre + " terminó con error " + r.status);
    if (obligatorio) {
      console.log("  Sin esto no se publica. Corto acá para no pisar lo que ya estaba.\n");
      process.exit(1);
    }
    console.log("  Sigo igual: esto no impide publicar.");
  }
  /* El sello se pone SOLO si salió bien. Sellar un paso que falló haría que
     la corrida siguiente lo saltee creyendo que hay datos frescos, y el
     error se volvería permanente sin que nada lo diga. */
  if (ok && sello) sellar(SELLOS_EN, sellos, sello, Date.now(), firma);
  return ok;
}

/* ─── 0. ¿ESTÁN TODOS LOS ARCHIVOS? ──────────────────────────────────────
   Los archivos suben arrastrándolos al navegador, y ahí se pierden cosas:
   una carpeta que no se seleccionó, un archivo nuevo que quedó afuera. Sin
   esto, la corrida falla más adelante con un ENOENT en el medio de un log
   largo, y hay que ir a buscar qué archivo era. Con esto, dice cuál falta y
   corta en el primer renglón.

   Solo se listan los que TIENEN que estar sí o sí. Los generados —feeds,
   stats-liga, el cache del juego— no van acá: los hace la propia corrida. */
const IMPRESCINDIBLES = [
  "pipeline.mjs", "traer.mjs", "todos.mjs", "juego.js", "cuentas.js",
  "clubes.json", "medios.json", "sitio.json", "app.tpl.html",
  "construir-sitio.mjs", "datos-juego.mjs", "stats-api.mjs", "stats-calc.mjs",
  "resolver-youtube.mjs", "esquema.sql", "fantasy.mjs", "fantasy-api.mjs",
  "ligas.json", "ligas-api.mjs", "sw.js", "puntos-api.mjs",
  "fases.mjs", "fases-reglas.mjs", "fases.json",
  "funcion-crear-pago.ts", "funcion-pago-avisado.ts", "funcion-pago-play.ts",
  "probar.mjs", "probar-clubes.mjs", "probar-once.mjs", "probar-stats.mjs",
  "probar-backend.mjs", "probar-cuentas.mjs", "probar-fantasy.mjs",
  "probar-pagos.mjs", "probar-fases.mjs", "probar-publicidad.mjs",
  "probar-frescura.mjs", "frescura.mjs",
  "formaciones.mjs", "probar-formaciones.mjs", "avisos.mjs", "probar-avisos.mjs",
  "nativo.js", "probar-nativo.mjs",
  "campana.js", "probar-campana.mjs", "contador-campana.sql",
  "datos-ios.js", "probar-datos-ios.mjs", "empaquetar-ios.mjs",
  "tienda-ios.js", "probar-tienda-ios.mjs", "funcion-pago-apple.ts",
  "capacitor.config.json", "codemagic.yaml", "package.json",
  "apple-icono-1024.png", "iconos.cjs",
  "probar-empaquetado-ios.mjs",
  "fecha-de-liga.mjs", "probar-fecha.mjs",
  "backtest.mjs", "probar-backtest.mjs", "backtest.tpl.html",
  "control.js", "probar-control.mjs", "control.tpl.html", "panel-de-control.sql",
  "paginas-medido.mjs", "probar-paginas-medido.mjs",
  "consulta-datos.mjs", "consulta.mjs", "estadisticas-api.mjs", "probar-consulta.mjs",
  "stats-ligas.mjs", "portada-texto.mjs", "repaso-fecha.mjs",
];
const faltan = IMPRESCINDIBLES.filter(f => !existsSync(aca("./" + f)));
if (faltan.length) {
  console.log("\n" + linea);
  console.log("  FALTAN ARCHIVOS. No es un error del código: no llegaron al repo.");
  console.log(linea);
  faltan.forEach(f => console.log("    · " + f));
  console.log("\n  Abrí la carpeta descomprimida, seleccioná TODO lo de adentro");
  console.log("  (Ctrl+A) y arrastrá eso a GitHub. Todos los archivos van sueltos");
  console.log("  en la raíz: no hay ninguna carpeta que subir.\n");
  process.exit(1);
}

/* ─── 1. las pruebas ─────────────────────────────────────────────────────
   Van primero y son obligatorias. Si el pipeline está roto, publicar treinta
   feeds mal armados encima de los que estaban bien es peor que no publicar. */
for (const t of ["probar.mjs", "probar-clubes.mjs", "probar-once.mjs", "probar-stats.mjs",
                 "probar-backend.mjs", "probar-cuentas.mjs", "probar-fantasy.mjs",
                 "probar-pagos.mjs", "probar-fases.mjs", "probar-publicidad.mjs",
                 "probar-frescura.mjs", "probar-formaciones.mjs", "probar-avisos.mjs",
                 "probar-backtest.mjs", "probar-nativo.mjs", "probar-campana.mjs",
                 "probar-fecha.mjs", "probar-datos-ios.mjs", "probar-empaquetado-ios.mjs",
                 "probar-control.mjs", "probar-tienda-ios.mjs", "probar-paginas-medido.mjs",
                 "probar-consulta.mjs"])
  paso("Pruebas · " + t, t, { obligatorio: true });

if (soloPruebas) { console.log("\n  Solo pruebas. Listo.\n"); process.exit(0); }

/* ─── 1 bis. el aviso de los elegidos (25/11/2026) ───────────────────────
   En cada ronda, también en la corta: si los elegidos de hoy ya están y
   todavía no se avisó, se avisa a los teléfonos suscriptos; lo mismo a la
   mañana con el resultado. El propio archivo decide si hay algo que mandar
   y anota el envío, así no se repite. Nunca corta la publicación: si falta
   el archivo o falla, se sigue. */
if (existsSync(aca("./avisos-elegidos.mjs")))
  spawnSync(process.execPath, [aca("./avisos-elegidos.mjs").pathname], { stdio: "inherit", env: process.env });

if (MODO === "corta") {
  console.log("\n" + linea);
  console.log("  RONDA CORTA · última completa hace " +
              Math.round((Date.now() - ultimaCompleta) / 6e4) + " min · solo miro formaciones");
  console.log(linea);
  const r = spawnSync(process.execPath, [new URL("./formaciones.mjs", import.meta.url).pathname],
                      { stdio: "inherit", env: process.env });
  const nuevas = r.status === 0 && existsSync(new URL("./.formaciones-nuevas", import.meta.url));
  /* formaciones.mjs deja este archivo cuando encontró algo. Es más simple
     que leer su salida, y funciona igual en una máquina común. */
  if (nuevas) {
    rmSync(new URL("./.formaciones-nuevas", import.meta.url), { force: true });
    paso("Armar el sitio", "construir-sitio.mjs", { obligatorio: true });
    paso("Armar la app web (Mano a mano, en /app/)", "app-web.mjs");
    salidaWorkflow("publicar", "si");
    console.log("\n  Salió una formación: se publica.\n");
  } else {
    salidaWorkflow("publicar", "no");
    console.log("\n  Nada nuevo: no se publica.\n");
  }
  process.exit(0);
}
salidaWorkflow("publicar", "si");

/* ─── 2. las fuentes ─────────────────────────────────────────────────────── */
paso("Resolver los canales de YouTube", "resolver-youtube.mjs");
paso("Traer las fuentes y armar los 30 feeds", "todos.mjs", { obligatorio: true });

/* ─── 3. lo que necesita la API key ──────────────────────────────────────── */
if (!hayKey) {
  console.log("\n" + linea);
  console.log("  Sin API_FOOTBALL_KEY: me salteo los datos del juego y la tabla.");
  console.log("  El sitio sale igual, pero el juego va a pedirle la key al usuario");
  console.log("  y la tabla va a ser la que quedó de la corrida anterior.");
  console.log(linea);
} else {
  paso("Bajar los datos del juego", "datos-juego.mjs",
       { sello: "juego", produce: datosDe("cache-") });
  /* No es obligatorio: sin las ligas el simulador sigue andando con el club
     de cada página y el selector simplemente no aparece.
     Es el paso MÁS CARO de todos —unos 800 pedidos— y el que menos cambia:
     el calendario de la próxima fecha de seis ligas se mueve una vez por
     semana. Por eso se rehace una vez por día y no ocho. */
  /* ── UN ARCHIVO VACÍO NO ES UN TRABAJO HECHO ──────────────────────────
     El sello dice "esto se hizo hace poco, no lo rehagas". El 16/9/2026 el
     paso se selló habiendo dejado la lista de ligas VACÍA —se le acabó la
     cuota de la API a mitad de camino— y, como el sello dura un día, las
     rondas siguientes lo saltearon prolijamente: la app estuvo sin una sola
     liga para simular hasta que alguien apretó un botón a mano.

     Un sello vale por lo que produjo, no por la hora a la que corrió. Si el
     sitio quedó sin ninguna liga, esto se rehace aunque el sello esté
     fresco, y se rehace solo en la próxima ronda. */
  if (sellos.ligas && existsSync(dat("ligas.js")) &&
      listaVacia(readFileSync(dat("ligas.js"), "utf8"))) {
    console.log("\n  El sitio quedó sin NINGUNA liga para simular. Rehago ese paso, sello o no sello.");
    delete sellos.ligas;
  }
  paso("Bajar las ligas para simular", "ligas-api.mjs",
       { sello: "ligas", produce: [dat("ligas.js")] });
  /* 8/12/2026 · El número de fútbol de los próximos partidos, para el desafío
     abierto para todos. Se calcula con el mismo motor de la app sobre los
     archivos de liga recién bajados y va a Supabase, no al sitio. No es un
     paso: nunca corta la publicación, y si falta el archivo se sigue. */
  if (existsSync(aca("./modelo-futbol.mjs")))
    spawnSync(process.execPath, [aca("./modelo-futbol.mjs").pathname], { stdio: "inherit", env: process.env });
  paso("Rehacer la tabla y los números", "stats-api.mjs",
       { sello: "tabla", produce: [new URL("./stats-liga.json", import.meta.url)] });
  /* No es obligatorio: si la fecha no se puede armar, el resto del sitio
     sale igual y la pestaña del fantasy simplemente no aparece. */
  paso("Publicar la próxima fecha del fantasy", "fantasy-api.mjs",
       { sello: "fantasy", produce: [new URL("./fecha-actual.json", import.meta.url)] });
  /* Después de publicar la próxima, puntuar la anterior. En este orden
     porque la que se puntúa ya terminó y la que se publica todavía no
     existe: no se pisan. Tampoco es obligatorio — una fecha sin puntuar se
     puntúa en la corrida siguiente. */
  paso("Puntuar la última fecha jugada", "puntos-api.mjs", { sello: "puntos", produce: ["."] });
  /* Y recién después de puntuar, ver si con eso se cerró una fase. El orden
     no es casual: una fase se cierra cuando su última fecha está PUNTUADA,
     así que preguntar antes de calcular siempre diría que no. */
  paso("Cerrar la fase si terminó y armar las zonas", "fases.mjs");
}

/* ─── 4. el sitio ────────────────────────────────────────────────────────── */
paso("Armar el sitio", "construir-sitio.mjs", { obligatorio: true });
/* La app web: lo mismo que va a las tiendas, en armael11.com/app/. No es
   obligatorio: si falla, el sitio sale igual. */
paso("Armar la app web (Mano a mano, en /app/)", "app-web.mjs");
/* La completa deja su sello: es lo que hace que las próximas rondas sean
   cortas hasta dentro de tres horas. */
sellar(SELLOS_EN, sellos, "completa");

/* ─── 5. decir en voz alta con qué se publicó ────────────────────────────
   La tabla vieja se publicó una semana sin que nadie se enterara, porque
   nada decía de qué día era el dato. Que lo diga el log.                 */
console.log("\n" + linea);
try {
  const st = JSON.parse(readFileSync(aca("./stats-liga.json")));
  const dias = Math.round((Date.now() - new Date(st.generado)) / 864e5);
  console.log("  TABLA: " + (st.oficial ? "la que publica la liga" : "calculada por nosotros") +
              " · generada hace " + dias + " día(s) · " + st.tabla.length + " equipos");
  const pj = [...new Set(st.tabla.map(t => t.pj))].sort((a, b) => a - b);
  console.log("  partidos jugados en la tabla: " + pj.join(", "));
  if (!st.oficial) console.log("  ⚠ NO es la tabla oficial. Revisá qué devolvió /standings.");
  if (dias > 3)    console.log("  ⚠ el dato tiene más de tres días. Algo no se está rehaciendo.");
} catch (e) { console.log("  ⚠ no pude leer stats-liga.json: " + e.message); }

try {
  const f = JSON.parse(readFileSync(aca("./fecha-actual.json")));
  /* La hora va en hora de Argentina a propósito: esto corre en un servidor
     de GitHub, que vive en UTC, y este renglón es lo único que se mira para
     saber si la fecha quedó bien. Decía "cierra 10:00" para un partido que
     empezaba a las 7 de la mañana. Un log que miente sobre la hora del
     cierre es peor que un log que no dice nada. */
  console.log("  FANTASY: fecha " + f.numero + " · " + (f.jugadores || []).length +
              " jugadores · cierra " + enHoraArgentina(f.cierra) + " (hora de Argentina)");
  if (!(f.jugadores || []).length)
    console.log("  ⚠ la fecha quedó SIN jugadores: la pestaña no va a aparecer.");
} catch (e) { console.log("  FANTASY: sin fecha publicada (la pestaña no aparece)"); }

try {
  const txt = readFileSync(aca("./sitio/datos/ligas.js"), "utf8");
  const ls = JSON.parse(txt.match(/=(\[[^\]]*\])/)[1]);
  console.log("  LIGAS: " + ls.length + " para simular · " + ls.join(", "));
  const sin = ls.filter(sl => {
    try { const t = readFileSync(aca("./sitio/datos/liga-" + sl + ".js"), "utf8");
          return !/"calibrada":\{/.test(t); } catch (e) { return true; }
  });
  if (sin.length) console.log("  ⚠ sin calibrar (van con los números de respaldo): " + sin.join(", "));
} catch (e) { console.log("  LIGAS: ninguna (el selector de otras ligas no aparece)"); }

/* Lo que Play exige. Si falta algo, la app no se puede empaquetar y eso se
   descubriría recién al subirla, que es el peor momento. */
const PARA_PLAY = [
  ["sw.js", "el service worker"],
  ["app.webmanifest", "el manifest de la app"],
  ["privacidad.html", "la política de privacidad"],
  ["borrar-cuenta.html", "la página para borrar la cuenta"],
  ["sitio-icono-512.png", "el ícono de 512"],
  ["sitio-icono-mask-512.png", "el ícono maskable"],
];
const faltaPlay = PARA_PLAY.filter(([f]) => !existsSync(aca("./sitio/" + f)));
console.log("  PLAY: " + (faltaPlay.length
  ? "falta " + faltaPlay.map(f => f[1]).join(", ")
  : "listo para empaquetar" +
    (existsSync(aca("./sitio/.well-known/assetlinks.json"))
      ? " · con assetlinks"
      : " · sin assetlinks todavía (falta la huella de la firma en sitio.json)")));

const cache = existsSync(aca("./sitio/datos/cache-talleres-cba.js"));
console.log("  JUEGO: " + (cache ? "con los datos bajados, sin API key en el navegador"
                                 : "SIN datos bajados: la app le va a pedir la key al usuario"));

console.log(linea);
if (salteados.length)
  console.log("  Se saltearon por estar frescos: " + salteados.join(", ") +
              "   (para traer todo, Run workflow a mano)");
console.log(fallas.length ? "  Terminó con " + fallas.length + " paso(s) fallado(s): " + fallas.join(", ")
                          : "  Todo bien.");

/* ─── EL AVISO QUE NOS FALTÓ ─────────────────────────────────────────────
   Los pasos que hablan con la API no son obligatorios: si no contesta, el
   sitio se publica igual en vez de no publicarse. Es la decisión correcta y
   tiene un costo que pagamos: la corrida sale VERDE con todo vacío, y eso
   puede quedar así durante días sin que nadie lo note.

   Si todo lo que depende de la API vino sin nada, no es mala suerte: es una
   sola causa. Y la más probable, con diferencia, es la cuota. */
if (hayKey) {
  const sinJuego  = !datosDe("cache-").length;
  const sinLigas  = !existsSync(dat("ligas.js"));
  const sinFecha  = !existsSync(new URL("./fecha-actual.json", import.meta.url));
  if (sinJuego && sinLigas && sinFecha) {
    console.log("\n" + linea);
    console.log("  ⚠⚠  TODO LO QUE DEPENDE DE LA API VINO VACÍO.");
    console.log(linea);
    console.log("  No es mala suerte: tres pasos independientes no fallan juntos.");
    console.log("  Lo más probable, con diferencia, es que se haya agotado la cuota");
    console.log("  diaria de API-Football. Mirá dashboard.api-football.com; si dice");
    console.log("  100% usado, se resetea a las 00:00 UTC y no hay nada que arreglar");
    console.log("  en el código: hay que publicar menos veces o subir de plan.");
    console.log("  La otra causa posible es que la key haya dejado de valer.");
    console.log(linea);
  }
}
console.log(linea + "\n");

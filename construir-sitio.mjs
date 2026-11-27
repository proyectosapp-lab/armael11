/* ══════════════════════════════════════════════════════════════════════════
   CONSTRUIR-SITIO — arma la carpeta que GitHub Pages publica.

   Hasta ahora la app era UN archivo con todo adentro, porque un HTML abierto
   desde el disco no puede leer un archivo vecino. Publicado sí puede, y eso
   cambia la cuenta: `stats-liga.js` pesa 240 kB y es igual para los treinta
   clubes. Metido adentro de cada página serían 7 MB de lo mismo repetido.

   Así que los datos salen de la página y entran como <script src>. El orden
   de ejecución de los scripts clásicos está garantizado —el de arriba corre
   antes que el de abajo— así que la app no cambió ni una línea por esto:
   sigue leyendo window.FEED, window.CLUB y window.STATS como siempre.

     sitio/
       index.html            elegir club
       <club>.html           la app de ese club
       datos/
         stats-liga.js       compartido por los treinta
         feed-<club>.js      lo escribe todos.mjs
         cache-<club>.js     lo escribe datos-juego.mjs (puede no estar)
   ══════════════════════════════════════════════════════════════════════════ */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync } from "node:fs";
import { paginasMedido, mapaDelSitio, robots } from "./paginas-medido.mjs";
import { paginasConsulta, leerLigaJs } from "./consulta.mjs";
import { escribirStatsLigas } from "./stats-ligas.mjs";
import { textoPortada, CSS_PORTADA } from "./portada-texto.mjs";
import { proximosDe } from "./consulta.mjs";
import { paginasRepaso, ultimoRepaso } from "./repaso-fecha.mjs";

const aca = p => new URL(p, import.meta.url);
const CLUBES = JSON.parse(readFileSync(aca("./clubes.json")));
const TPL = readFileSync(aca("./app.tpl.html"), "utf8");

const SITIO = new URL("./sitio/", import.meta.url);
const DATOS = new URL("./sitio/datos/", import.meta.url);
mkdirSync(DATOS, { recursive: true });

/* Lo que comparten los treinta: los números de la liga y el motor del juego.
   `juego.js` es un módulo ES —lo usan las pruebas con import— pero la página
   lo carga como script clásico, así que se le saca el `export`. Sus `const`
   y `function` de primer nivel quedan visibles para el script de la app, que
   es exactamente como funcionaba cuando estaba todo pegado en un archivo. */
copyFileSync(aca("./stats-liga.js"), new URL("stats-liga.js", DATOS));
writeFileSync(new URL("juego.js", DATOS),
  readFileSync(aca("./juego.js"), "utf8").replace(/^export\s+/gm, ""));

/* Las cuentas solo se copian si el backend está configurado. Sin eso, el
   archivo no existe en el sitio, la app no lo carga y no hay ni un botón que
   prometa algo que no anda. Es la misma idea del contador de visitas: lo que
   no está configurado, no está.                                          */
const CFG = existsSync(aca("./sitio.json")) ? JSON.parse(readFileSync(aca("./sitio.json"))) : {};
const HAY_BACKEND = !!(CFG.supabase && CFG.supabase.url && CFG.supabase.anon);
if (HAY_BACKEND)
  writeFileSync(new URL("cuentas.js", DATOS),
    readFileSync(aca("./cuentas.js"), "utf8").replace(/^export\s+/gm, ""));

/* El puente nativo. Va SIEMPRE, también en la web: adentro no hay nada que
   se ejecute si no existe Capacitor, y tenerlo en las dos partes significa
   que hay un solo sitio publicado y no una versión para iPhone y otra para
   el navegador. Los `export` se sacan igual que en cuentas.js: esto entra
   como <script> suelto, no como módulo. */
writeFileSync(new URL("nativo.js", DATOS),
  readFileSync(aca("./nativo.js"), "utf8").replace(/^export\s+/gm, ""));
/* mam-marco.js: lo que la página necesita para vivir adentro de Mano a mano (la app de los tres deportes).
   Afuera de la app (sin ?mam=1) no hace nada. */
writeFileSync(new URL("mam-marco.js", DATOS), readFileSync(aca("./mam-marco.js"), "utf8"));

/* El contador de campaña. Va solo si hay backend, por la misma razón que
   cuentas.js: sin base a donde mandar, es un archivo que no hace nada y
   pesa. Y va DESPUÉS de cuentas.js en la página, pero no depende de él:
   tiene su propio `fetch` porque el orden de los <script> no es algo que
   deba importarle a un contador. */
if (HAY_BACKEND)
  writeFileSync(new URL("campana.js", DATOS),
    readFileSync(aca("./campana.js"), "utf8").replace(/^export\s+/gm, ""));

/* La fecha del fantasy y su reglamento. Se copian solo si hay una fecha
   publicada: sin eso la pestaña no aparece y la app pesa lo mismo que
   antes. `fantasy.mjs` es EL MISMO archivo que usa el servidor para
   calcular los puntos — una sola tabla, una sola idea de qué equipo es
   legal. Si la pantalla dejara pasar algo que el servidor rechaza, el
   error aparecería recién el lunes. */
const FECHA_CRUDA = existsSync(aca("./fecha-actual.json"))
  ? JSON.parse(readFileSync(aca("./fecha-actual.json"))) : null;
/* Una fecha sin jugadores es peor que no tener fecha: la pestaña aparece,
   la persona entra y no hay nada. Se trata como si no existiera. */
const FECHA = FECHA_CRUDA && (FECHA_CRUDA.jugadores || []).length ? FECHA_CRUDA : null;
if (FECHA) {
  writeFileSync(new URL("fantasy.js", DATOS),
    readFileSync(aca("./fantasy.mjs"), "utf8").replace(/^export\s+/gm, ""));
  writeFileSync(new URL("fecha.js", DATOS), "window.FECHA = " + JSON.stringify(FECHA) + ";\n");
} else {
  /* Y si no hay fecha, los archivos de la anterior se BORRAN. Es el mismo
     error del CNAME: lo generado que sobrevive a su motivo miente. Una
     fecha vieja que se queda en el sitio deja la pestaña viva, con el
     cierre pasado y jugadores de la semana pasada. */
  for (const f of ["fantasy.js", "fecha.js"]) {
    const u = new URL(f, DATOS);
    if (existsSync(u)) rmSync(u);
  }
}

/* ─── LAS LIGAS PARA SIMULAR ─────────────────────────────────────────────
   Las escribe `ligas-api.mjs` directo en sitio/datos/. Acá solo se arman los
   <script> de las que EXISTEN: si la corrida no las pudo bajar, la app es
   exactamente la de antes y el selector no aparece. */
const LIGAS_LISTAS = existsSync(new URL("ligas.js", DATOS))
  ? (() => { try {
      const txt = readFileSync(new URL("ligas.js", DATOS), "utf8");
      const m = txt.match(/=(\[[^\]]*\])/);
      return m ? JSON.parse(m[1]) : [];
    } catch (e) { return []; } })()
  : [];
const TAGS_LIGAS = LIGAS_LISTAS.length
  ? ['<script src="datos/ligas.js"></script>',
     ...LIGAS_LISTAS.map(sl => '<script src="datos/liga-' + sl + '.js"></script>'),
     /* Los onces del DT que trajo la ronda corta, de las ligas que los
        tengan. Van aparte del archivo de la liga a propósito: ese lo rehace
        la corrida completa una vez por día y se los llevaría puestos. */
     ...LIGAS_LISTAS
       .filter(sl => existsSync(new URL("onces-" + sl + ".js", DATOS)))
       .map(sl => '<script src="datos/onces-' + sl + '.js"></script>')]
  : [];

/* ─── LOS NÚMEROS DE LAS ONCE LIGAS ──────────────────────────────────────
   8/10/2026. Un JSON por liga en sitio/datos/ (la app lo pide cuando se
   elige esa liga en el desplegable de Números) y la lista para el
   desplegable, que sí viaja como <script>. Sale de estadisticas/<liga>.json,
   sin red; Argentina sigue siendo stats-liga.js. Ver stats-ligas.mjs. */
const LIGAS_CFG = existsSync(aca("./ligas.json"))
  ? (() => { try { return JSON.parse(readFileSync(aca("./ligas.json"), "utf8")); } catch (e) { return null; } })()
  : null;
const STATS_LIGAS = escribirStatsLigas({
  ligas: LIGAS_CFG ? LIGAS_CFG.ligas : [],
  leer: f => { try { return JSON.parse(readFileSync(aca(f), "utf8")); } catch (e) { return null; } },
  DATOS, log: m => console.log("  números: " + m),
});
const TAG_STATS_LIGAS = STATS_LIGAS.length ? '<script src="datos/stats-ligas.js"></script>' : null;

/* El registro del service worker. Va en las dos plantillas —la portada y
   las páginas de club— porque la app puede arrancar en cualquiera de las
   dos, y el que registra tiene que ser el primero que se abre.

   `catch` vacío a propósito: si el navegador no lo soporta o el usuario lo
   tiene bloqueado, la app anda exactamente igual. Un service worker que no
   se registra no puede ser un motivo para romper nada. */
const REGISTRO_SW = '<script>if("serviceWorker" in navigator)' +
  'addEventListener("load",function(){navigator.serviceWorker.register("/sw.js")' +
  '.catch(function(){})})</script>';

/* El "rescate de sesión" que tenía la portada vieja ya no hace falta: la
   portada es una página de la app y carga cuentas.js como cualquier club,
   así que un token que llegue acá lo captura la app misma. */

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));

/* ── QUÉ VERSIÓN QUEDÓ PUBLICADA ─────────────────────────────────────────
   Sale de la primera línea de VERSION.txt y va al pie de la app y a un
   <meta>. Existe por una tarde perdida: la app se veía vieja y no había
   forma de saber si la corrida no había publicado o si el navegador estaba
   mostrando algo guardado. Son dos problemas distintos con dos arreglos
   distintos, y sin esto no se distinguen sin abrir el inspector.

   Se le agrega la fecha de la corrida, que es el otro dato que hacía falta:
   una versión igual con fecha nueva quiere decir que SÍ se publicó. */
const VERSION = (() => {
  const linea = existsSync(aca("./VERSION.txt"))
    ? readFileSync(aca("./VERSION.txt"), "utf8").split("\n")[0].trim() : "";
  const m = linea.match(/versi[oó]n\s+(\S+\s+\S+)/i);
  const corta = m ? m[1] : "sin versión";
  const hoy = new Date().toISOString().slice(0, 16).replace("T", " ");
  return corta + " · publicado " + hoy + " UTC";
})();
console.log("  versión publicada: " + VERSION);

/* ─── lo que hace falta para que un link se pueda mandar ─────────────────
   Sin esto, pegar la dirección en WhatsApp muestra un renglón gris. Con
   esto muestra el nombre del club y una línea. La diferencia entre que un
   link circule y que muera en el primer reenvío es más o menos esa.

   También va acá lo que hace falta para agregarlo a la pantalla de inicio:
   en el teléfono esto es una app, aunque sea una página.                */
/* Con dominio propio manda el dominio: si quedaran las dos direcciones
   dando vueltas, la tarjeta de WhatsApp diría una y el link llevaría a la
   otra, y los buscadores tratarían el sitio como dos sitios distintos. */
const DOM  = (CFG.dominio || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
const RAIZ = DOM ? "https://" + DOM : (CFG.url || "").replace(/\/+$/, "");

/* El icono es el mismo monograma de la app: la inicial sobre el color del
   club. Sin escudos, que no son nuestros. Va como SVG embebido, así no hay
   que generar treinta imágenes ni tener un navegador para armarlas.    */
const icono = c => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
  `<rect width="64" height="64" rx="14" fill="${c.color}"/>` +
  `<text x="32" y="44" font-family="system-ui,sans-serif" font-size="36" font-weight="800" ` +
  `text-anchor="middle" fill="${tintaSobre(c.color)}">${c.ini}</text></svg>`);

const contador = CFG.contador
  ? `\n<script data-goatcounter="https://${CFG.contador}.goatcounter.com/count"` +
    ` async src="//gc.zgo.at/count.js"></script>` : "";

/* ══════════════════ LA PUBLICIDAD ══════════════════
   Hoy `sitio.json` NO tiene bloque `publicidad`, así que esto es la cadena
   vacía y la app no carga un solo script de terceros: una propiedad del
   proyecto que tiene su propia prueba y que hay que romper A PROPÓSITO.

   El día que AdSense apruebe la cuenta, se agrega esto a sitio.json:

       "publicidad": { "cliente": "ca-pub-0000000000000000" }

   y con eso entra el script y `window.SITIO.publicidad` pasa a existir, que
   es lo único que mira `hayRed()` adentro de la app. Las reglas de cuándo
   corresponde un aviso —una por minuto, la primera simulación gratis, nunca
   al que pagó— ya están escritas y probadas desde la versión anterior. Esto
   es solo el enchufe.

   Va con `crossorigin` porque Google lo pide, y `async` para que un problema
   de su servidor no frene el dibujado de la página: un aviso que tarda no
   puede hacer esperar al partido.                                       */
const PUB = (CFG.publicidad && CFG.publicidad.cliente) ? CFG.publicidad : null;

/* ── POR QUÉ ESTO NO ES UN `<script src>` Y PUNTO ─────────────────────────
   El sitio y la app de Play son EL MISMO HTML: la TWA es Chrome cargando
   armael11.com. O sea que un `<script src>` estático de AdSense viajaría
   también adentro de la app, y eso es exactamente lo que la política de
   AdSense prohíbe —es un producto para sitios web—. La sanción no sería
   sobre el aviso: sería sobre la cuenta, que es de donde sale la plata.

   El candado de `sePuedePublicidad()` impide que se DIBUJE un aviso adentro
   de la app, pero no impediría que el código de Google se CARGUE ahí. Por
   eso la carga también se decide, y se decide antes de pedirle nada a
   Google: si estamos adentro de la app, el script no se agrega y punto.

   La comprobación está repetida acá a mano —el mismo referrer y la misma
   marca que usa `esDeLaTienda()` en la app— y la repetición es a propósito:
   esto tiene que correr sin depender de que ningún otro archivo haya
   cargado todavía. Si dependiera del orden de los `<script>`, el día que
   alguien mueva uno de lugar el candado se abre sin que nadie se entere.

   Para un navegador normal —y para el robot de Google que revisa el sitio—
   la condición da falso y el script entra como siempre.                 */
const publicidad = PUB
  ? `\n<script>(function(){try{` +
    `var P=${JSON.stringify("android-app://" + ((CFG.android || {}).paquete || ""))},K="armaEl11.deLaTienda",t=false;` +
    `try{if(String(document.referrer||"").indexOf(P)===0){localStorage.setItem(K,"1");t=true;}` +
    `else{t=localStorage.getItem(K)==="1";}}` +
    `catch(e){t=String(document.referrer||"").indexOf("android-app://")===0;}` +
    `if(t)return;` +
    `var s=document.createElement("script");s.async=true;s.crossOrigin="anonymous";` +
    `s.src=${JSON.stringify("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + PUB.cliente)};` +
    `document.head.appendChild(s);` +
    `}catch(e){}})();</script>`
  : "";
if (PUB) console.log("  publicidad: ENCENDIDA (" + PUB.cliente +
  (PUB.bloque ? ", unidad " + PUB.bloque : ", sin unidad todavía") + ")");

function cabeza(club) {
  const titulo = club.nom + " · Armá el 11";
  const desc = "Todo lo que se dice de " + club.nom + " en un solo lugar: noticias, " +
    "videos y números. Y armá el once para el próximo partido.";
  const url = RAIZ ? RAIZ + "/" + club.id + ".html" : "";
  const ic = icono(club);
  return [
    `<title>${esc(titulo)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta name="theme-color" content="${esc(club.color)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Armá el 11">`,
    `<meta property="og:locale" content="es_AR">`,
    `<meta property="og:title" content="${esc(titulo)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    url ? `<meta property="og:url" content="${esc(url)}">` : "",
    url ? `<link rel="canonical" href="${esc(url)}">` : "",
    `<meta name="twitter:card" content="summary">`,
    `<link rel="icon" href="${ic}">`,
    `<link rel="apple-touch-icon" href="${ic}">`,
    `<link rel="manifest" href="datos/app-${club.id}.webmanifest">`,
    REGISTRO_SW,
    `<meta name="mobile-web-app-capable" content="yes">`,
  ].filter(Boolean).join("\n");
}

/* ── UNA PÁGINA DE LA APP ──────────────────────────────────────────────
   La misma plantilla arma las treinta páginas de club y la portada: cambia
   qué datos entran antes del script (el feed y el cache del club, o la
   lista de clubes para la portada), el descargo y la cabeza. */
function armarPagina(club, op) {
  /* Los datos entran ANTES del script de la app, en este orden. */
  const tags = [
    '<script>window.SITIO=' + JSON.stringify({
        miniaturas: CFG.miniaturas || "todas",
        /* Solo estas dos, nunca el objeto entero: lo que se copia a mano en
           un archivo de configuración termina en la página, y ahí no debería
           viajar nada que no haga falta. */
        supabase: HAY_BACKEND ? { url: CFG.supabase.url, anon: CFG.supabase.anon } : undefined,
        /* El id de cliente y el del bloque, y nada más. Los dos van a la
           vista igual —el cliente en el script de Google, el bloque en el
           atributo `data-ad-slot` del hueco—, así que no hay nada que
           esconder acá; lo que NO viaja es el resto del bloque de
           configuración, que puede tener notas internas.

           Sin `bloque` la app no dibuja ningún hueco: el script de Google
           entra igual pero no hay dónde poner un aviso. Es a propósito —una
           cuenta recién aprobada tiene cliente y todavía no tiene unidades
           creadas, y en ese rato la app tiene que verse exactamente como
           hasta ahora. */
        publicidad: PUB ? { cliente: PUB.cliente, bloque: PUB.bloque || undefined } : undefined,
        /* El cupo de simulaciones. Los tres son públicos por definición: la
           pantalla los tiene que poder leer para dibujar el contador y los
           planes. Los precios NO están acá — viven en la función de cobro,
           que es el único lugar del proyecto donde vive un precio. */
        cupo: CFG.cupo ? {
          gratis:   CFG.cupo.gratis ?? 10,
          bloquea:  !!CFG.cupo.bloquea,
          cobrando: !!CFG.cupo.cobrando,
        } : undefined,
        /* La clave PUBLICA de los avisos. Es pública por definición: el
           teléfono la necesita para suscribirse y no sirve para mandar. */
        avisos: CFG.avisos?.vapidPublica ? { vapidPublica: CFG.avisos.vapidPublica } : undefined,
        /* La clave PÚBLICA de RevenueCat, para las suscripciones del
           iPhone. Es pública igual que las otras dos: viaja compilada
           adentro de cada .ipa y sola no autoriza más que pedir precios y
           comprar, que es lo que el dueño del teléfono hace igual.

           Viaja también a la web, y no pasa nada: `tienda-ios.js` —el único
           que la lee— no se publica en armael11.com. Es una cadena muerta
           de treinta caracteres, y sacarla de la web costaría una rama más
           en la plantilla para no ganar nada.

           La SECRETA, la `sk_`, no está acá ni en ningún archivo: vive como
           secreto de Supabase y solo la usa el servidor para verificar. */
        apple: CFG.apple?.revenuecat ? { revenuecat: CFG.apple.revenuecat } : undefined,
      }) + '</script>',
    '<script src="datos/nativo.js"></script>',
    '<script src="datos/mam-marco.js"></script>',
    HAY_BACKEND ? '<script src="datos/cuentas.js"></script>' : null,
    HAY_BACKEND ? '<script src="datos/campana.js"></script>' : null,
    FECHA ? '<script src="datos/fantasy.js"></script>' : null,
    FECHA ? '<script src="datos/fecha.js"></script>' : null,
    '<script src="datos/juego.js"></script>',
    ...TAGS_LIGAS,
    '<script src="datos/stats-liga.js"></script>',
    TAG_STATS_LIGAS,
    ...op.datos,
  ].filter(Boolean).join("\n");

  let html = TPL.replace("<script>\n/*DATOS*/", tags + "\n<script>");
  if (html === TPL) { console.log("  ✗ no encontré dónde meter los datos"); process.exit(1); }
  if (!html.includes("{{VERSION}}")) {
    console.log("  ✗ falta el marcador {{VERSION}} en app.tpl.html: sin eso la");
    console.log("    página publicada no dice qué versión es, que es justo el dato");
    console.log("    que hace falta cuando algo se ve viejo.");
    process.exit(1);
  }
  html = html.replaceAll("{{VERSION}}", esc(VERSION));
  html = html.replaceAll("{{RAIZ}}", esc(RAIZ));

  /* El descargo de independencia tiene que decir el nombre del club de ESTA
     página. Se aborta igual que con la versión: una página sin el marcador
     saldría publicada con un descargo mudo, o peor, con el club de al lado. */
  if (!html.includes("{{CLUB_OFICIAL}}")) {
    console.log("  ✗ falta el marcador {{CLUB_OFICIAL}} en app.tpl.html: sin eso");
    console.log("    el aviso de 'app independiente' no nombra al club correcto.");
    process.exit(1);
  }
  html = html.replaceAll("{{CLUB_OFICIAL}}", esc(op.oficial));
  /* El texto de la portada (portada-texto.mjs): solo en index.html. Las
     páginas de club lo tienen vacío; el CSS va en todas y no molesta. */
  if (!html.includes("{{PORTADA}}")) { console.log("  ✗ falta el marcador {{PORTADA}} en app.tpl.html"); process.exit(1); }
  html = html.replace("{{PORTADA}}", op.portada || "");
  html = html.replace("</style>\n</head>", CSS_PORTADA + "</style>\n</head>");

  html = html.replace(/<title>[\s\S]*?<\/title>/i, op.cabeza);
  html = html.replace("</body>", contador + publicidad + "\n</body>");
  writeFileSync(new URL(op.archivo, SITIO), html);
}

let hechos = 0, sinFeed = [], conJuego = 0;

/* ── EL FEED DE LA RONDA ANTERIOR TAMBIÉN VALE ───────────────────────────
   Los feeds los arma `todos.mjs` en la raíz, y solo en la ronda COMPLETA. En
   la ronda corta (una formación nueva, cada quince minutos los días de
   partido) la raíz está pelada: solo existe el feed de Talleres, que está
   commiteado. Hasta el 4/10/2026 eso hacía que la ronda corta publicara el
   sitio con UNA página de club y 29 que no existían (404 en armael11.com y
   en el paquete de la app) hasta la próxima completa, hasta tres horas.
   La copia que la última completa dejó en sitio/datos/ sobrevive en el
   cache del workflow: si en la raíz no hay feed nuevo, se usa esa.        */
for (const club of CLUBES) {
  const feed = aca("./feed-" + club.id + ".js");
  const guardado = new URL("feed-" + club.id + ".js", DATOS);
  if (existsSync(feed)) copyFileSync(feed, guardado);
  else if (!existsSync(guardado)) { sinFeed.push(club.nom); continue; }

  const juego = aca("./sitio/datos/cache-" + club.id + ".js");
  const hayJuego = existsSync(juego);
  if (hayJuego) conJuego++;

  armarPagina(club, {
    datos: ['<script src="datos/feed-' + club.id + '.js"></script>',
            hayJuego ? '<script src="datos/cache-' + club.id + '.js"></script>' : null],
    oficial: club.nombreCompleto || club.nom,
    cabeza: cabeza(club),
    archivo: club.id + ".html",
  });

  /* Agregado a la pantalla de inicio, abre en su club y con sus colores. */
  writeFileSync(new URL("app-" + club.id + ".webmanifest", DATOS), JSON.stringify({
    name: club.nom + " · Armá el 11", short_name: club.nom,
    start_url: "../" + club.id + ".html", scope: "../", display: "standalone",
    background_color: club.color, theme_color: club.color,
    icons: [{ src: icono(club), sizes: "any", type: "image/svg+xml", purpose: "any" }],
  }, null, 1));
  hechos++;
}

/* ─── EL RESPALDO DEL SIMULADOR, EN NÚMEROS QUE SE PUEDEN AUDITAR ─────────
   Estos tres números NO son marketing redondeado: salen de contar los
   fixtures que se usaron en el backtest, y están anotados uno por uno en
   `claude/modelo-backtest.md`.

   Las nueve primeras, corridas afuera antes de que existiera la pantalla
   de backtest:

     Inglaterra 1140 · Italia 1140 · España 1140 · Brasil 1140 · Países
     Bajos 951 · Alemania 924 · Portugal 924 · Francia 923 (2023-2025)
     Argentina 2578 (2019, 2020, 2021, 2022, 2023, 2024 y 2026)
     = 10.860 partidos, nueve ligas.

   Las cuatro que se sumaron después, cada una con su fila en la tabla
   `backtest_resultado` de Supabase, que se puede leer y auditar:

     Colombia 865 · México 677 · Perú 610 · Uruguay 333 (2023-2025)
     = 2.485 partidos, cuatro ligas.

   TOTAL: 13.345 partidos, trece ligas.

   Lo que NO se suma, y es a propósito: Brasil y Alemania se volvieron a
   correr por la pantalla nueva (720 y 594) y ya estaban contadas arriba.
   Contarlas dos veces infla el número sin haber medido nada nuevo.

   Ojo con una confusión fácil: TRECE son las ligas MEDIDAS, ONCE las que
   están en la app. No son la misma lista —Países Bajos y Uruguay se
   midieron y no están; ninguna liga de la app quedó sin medir— y el número
   de la portada habla de cuánto se probó el modelo, no de cuántas ligas se
   pueden simular.

   La prueba limpia fueron Alemania, Portugal y Países Bajos: 1.783 partidos
   de ligas que el modelo nunca había tocado, con las hipótesis escritas
   ANTES de correrla. Ese número no cambia: es el de aquella corrida.

   SI ALGUIEN CAMBIA ESTE NÚMERO TIENE QUE CAMBIAR TAMBIÉN EL RESPALDO.
   Prometer en la portada algo que no está medido es la única forma de que
   esto se vuelva mentira, y no hay prueba automática que lo detecte. */
const RESPALDO = { partidos: "13.345", ligas: "trece", desde: 2019, limpias: "1.783" };

/* ─── la portada ──────────────────────────────────────────────────────────
   Sin escudos: monograma sobre el color del club, igual que en la app.   */
/* El nombre y la ciudad van APILADOS, no uno al lado del otro.
   Estaban en la misma fila con la ciudad empujada a la derecha, y eso
   funciona mientras todos los nombres entren en un renglón. No entran:
   "Independiente Rivadavia" ocupa dos y le come el lugar a "Mendoza";
   "Aldosivi" deja tanto aire que "Mar del Plata" se parte en tres.
   Apilados, el largo del nombre deja de pelearse con el de la ciudad. */
const tarjeta = c => {
  const tinta = tintaSobre(c.color);
  return `<a class="club" href="${c.id}.html" style="--c:${c.color};--c2:${c.color2};--t:${tinta}">
    <span class="mono">${esc(c.ini)}</span>
    <span class="txt"><span class="nom">${esc(c.nom)}</span>${
      c.ciudad ? `<span class="ciu">${esc(c.ciudad)}</span>` : ""}</span></a>`;
};

/* Mismo criterio que el motor de color: se comparan los dos contrastes y
   gana el que lee mejor, en vez de partir la luminancia por un umbral. */
function tintaSobre(hex) {
  const lin = v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  const L = h => { const n = parseInt(h.slice(1), 16);
    return .2126 * lin(n >> 16 & 255) + .7152 * lin(n >> 8 & 255) + .0722 * lin(n & 255); };
  const CT = (a, b) => { const x = L(a), y = L(b);
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  return CT("#101418", hex) >= CT("#FFFFFF", hex) ? "#101418" : "#FFFFFF";
}

const orden = [...CLUBES].filter(c => existsSync(aca("./feed-" + c.id + ".js")))
  .sort((a, b) => a.nom.localeCompare(b.nom, "es"));

/* ══════════════════ LA PORTADA ES ARMÁ EL 11 ══════════════════
   Hasta y34 la portada era la grilla de clubes argentinos. Fausto, con la
   devolución de la prueba cerrada en la mano: "la principal función es
   simular partidos; que la portada sea Armá el 11, y la elección del club
   va al feed". Y con el esquema de planes por liga, la puerta tiene que
   servirle a un mexicano igual que a un cordobés: se entra por la liga.

   Es la MISMA plantilla que las páginas de club, en modo PORTADA: el 11
   abre en la lista de ligas con el resumen de dos líneas; el Feed es la
   grilla de clubes (noticias y el 11 de tu equipo); Números es la tabla.
   Los datos de la portada van en datos/portada.js, como el feed de un club.

   Ya no redirige al club recordado: la portada es el simulador. El club
   recordado aparece como tarjeta ("tu club") y la grilla lo destaca. */
writeFileSync(new URL("portada.js", DATOS),
  "window.CLUB = " + JSON.stringify({
    id: "arma-el-11", nom: "Armá el 11", ini: "11", apiId: 0,
    color: "#177A40", color2: "#FFFFFF", patron: "liso", estrellas: 0,
  }) + ";\n" +
  "window.FEED = { clusters: [] };\n" +
  "window.PORTADA = " + JSON.stringify({
    clubes: orden.map(c => ({ id: c.id, nom: c.nom, ini: c.ini, ciudad: c.ciudad || "",
                              color: c.color, color2: c.color2 || "#FFFFFF", tinta: tintaSobre(c.color) })),
    respaldo: RESPALDO,
    gratis: CFG.cupo?.gratis ?? 10,
  }) + ";\n");

const cabezaPortada = [
  `<title>Armá el 11 · el simulador donde el once lo armas tú</title>`,
  `<meta name="description" content="Tocas una perilla y se mueve el resultado. Cada partido se juega 6.000 veces con los goles reales de su liga. Y todo lo que se dice de tu club, en un solo lugar.">`,
  `<meta name="theme-color" content="#177A40">`,
  `<meta property="og:type" content="website">`,
  `<meta property="og:site_name" content="Armá el 11">`,
  `<meta property="og:locale" content="es_AR">`,
  `<meta property="og:title" content="Armá el 11 · el simulador donde el once lo armas tú">`,
  `<meta property="og:description" content="Tocas una perilla y se mueve el resultado. 6.000 partidos por simulación, con los goles reales de cada liga. Está medido.">`,
  RAIZ ? `<meta property="og:url" content="${RAIZ}/">\n<link rel="canonical" href="${RAIZ}/">` : "",
  `<meta name="twitter:card" content="summary">`,
  `<link rel="icon" href="${icono({ color: "#177A40", ini: "11" })}">`,
  `<link rel="apple-touch-icon" href="${icono({ color: "#177A40", ini: "11" })}">`,
  `<link rel="manifest" href="/app.webmanifest">`,
  REGISTRO_SW,
  `<meta name="mobile-web-app-capable" content="yes">`,
].filter(Boolean).join("\n");

/* ── LOS REPASOS DE CADA FECHA (repaso-fecha.mjs, 8/10/2026) ─────────────
   Una página por fecha jugada de la Liga Profesional, con los datos de la
   semanal, y el índice. Las notas de Fausto, si las hay, están en
   repasos/notas/<liga>-<torneo>-<n>.md en el repo. Se arman acá, antes de
   la portada, porque la portada enlaza el último. */
const REPASOS = (() => {
  const leer = f => { try { return JSON.parse(readFileSync(aca(f), "utf8")); } catch (e) { return null; } };
  const info = LIGAS_CFG && LIGAS_CFG.ligas ? LIGAS_CFG.ligas.find(l => l.slug === "argentina") : null;
  const notasDe = clave => { try { return readFileSync(aca("./repasos/notas/" + clave + ".md"), "utf8"); } catch (e) { return ""; } };
  const paginas = paginasRepaso({ datos: leer("./estadisticas/argentina.json"), info, RAIZ, notasDe });
  rmSync(new URL("repasos/", SITIO), { recursive: true, force: true });
  for (const p of paginas) { const d = new URL(p.ruta, SITIO); mkdirSync(new URL("./", d), { recursive: true }); writeFileSync(d, p.html); }
  if (paginas.length) console.log("  repasos: " + (paginas.length - 1) + " fechas");
  return paginas;
})();

/* Lo que la portada dice sin JavaScript (portada-texto.mjs). La próxima
   fecha sale de la liga del día si está bajada, si no de la semanal. */
const PORTADA_TEXTO = (() => {
  const leer = f => { try { return JSON.parse(readFileSync(aca(f), "utf8")); } catch (e) { return null; } };
  let ligaJs = null;
  try { ligaJs = leerLigaJs(readFileSync(new URL("liga-argentina.js", DATOS), "utf8")); } catch (e) {}
  const proximos = proximosDe(leer("./estadisticas/argentina.json"), ligaJs);
  const insignias = {};
  if (existsSync(aca("./app-store-badge.svg"))) { copyFileSync(aca("./app-store-badge.svg"), new URL("app-store-badge.svg", SITIO)); insignias.apple = "/app-store-badge.svg"; }
  if (existsSync(aca("./google-play-badge.png"))) { copyFileSync(aca("./google-play-badge.png"), new URL("google-play-badge.png", SITIO)); insignias.play = "/google-play-badge.png"; }
  return textoPortada({
    proximos,
    tiendas: { apple: (CFG.apple || {}).tienda || "",
               play: (CFG.android || {}).paquete ? "https://play.google.com/store/apps/details?id=" + CFG.android.paquete : "",
               insignias },
    statsArgentina: leer("./stats-liga.json"),
    numeroDeLigas: LIGAS_CFG && LIGAS_CFG.ligas ? LIGAS_CFG.ligas.length : 11,
    repaso: ultimoRepaso(REPASOS),
  });
})();

armarPagina({ id: "arma-el-11" }, {
  datos: ['<script src="datos/portada.js"></script>'],
  portada: PORTADA_TEXTO,
  oficial: "ningún club ni con la Liga Profesional",
  cabeza: cabezaPortada,
  archivo: "index.html",
});

/* La pantalla del backtest (backtest.tpl.html), solo si hay backend: sin
   Supabase no tiene con que hablar. Lleva las dos claves PUBLICAS.

   Y ademas los ids de las ligas que estan DE VERDAD en la app: las que
   figuran en ligas.json Y tienen sus datos bajados. Asi la pantalla dice "en
   la app" mirando lo publicado y no la marca que quedo en la base, que el
   16/9/2026 dijo que si cuando el commit se habia perdido. */
if (HAY_BACKEND && existsSync(aca("./backtest.tpl.html"))) {
  const idsEnLaApp = (() => { try {
    const cfg = JSON.parse(readFileSync(aca("./ligas.json"), "utf8"));
    return cfg.ligas.filter(l => LIGAS_LISTAS.includes(l.slug)).map(l => l.id);
  } catch (e) { return []; } })();
  writeFileSync(new URL("backtest.html", SITIO),
    readFileSync(aca("./backtest.tpl.html"), "utf8")
      .replaceAll("{{SUPABASE_URL}}", CFG.supabase.url)
      .replaceAll("{{SUPABASE_ANON}}", CFG.supabase.anon)
      .replaceAll("{{LIGAS_EN_APP}}", JSON.stringify(idsEnLaApp)));
}

/* ── LA PANTALLA DE CONTROL ──────────────────────────────────────────────
   Mismo criterio que el backtest: vive en el sitio porque necesita hablar
   con Supabase, lleva las dos claves PÚBLICAS, y lo que protege de verdad
   es la clave del panel, que se pide del otro lado —en la función de la
   base— y no vive en ningún archivo de acá.

   `control.js` viaja al lado, con los `export` sacados igual que `juego.js`:
   es un módulo ES para poder probarlo con `node`, y la página lo carga como
   script clásico. Las cuentas de un panel con el que se deciden gastos de
   plata no pueden vivir adentro de un `<script>` donde no se pueden probar. */
if (HAY_BACKEND && existsSync(aca("./control.tpl.html"))) {
  writeFileSync(new URL("control.html", SITIO),
    readFileSync(aca("./control.tpl.html"), "utf8")
      .replaceAll("{{SUPABASE_URL}}", CFG.supabase.url)
      .replaceAll("{{SUPABASE_ANON}}", CFG.supabase.anon));
  writeFileSync(new URL("control.js", SITIO),
    readFileSync(aca("./control.js"), "utf8").replace(/^export\s+/gm, ""));
}
/* El control corto de Mano a mano (15/10/2026): una sola pantalla, con la
   misma clave que el panel grande. Lee `control_mam` (control-mam.sql). */
if (HAY_BACKEND && existsSync(aca("./control-mam.tpl.html")))
  writeFileSync(new URL("control-mam.html", SITIO),
    readFileSync(aca("./control-mam.tpl.html"), "utf8")
      .replaceAll("{{SUPABASE_URL}}", CFG.supabase.url)
      .replaceAll("{{SUPABASE_ANON}}", CFG.supabase.anon));

writeFileSync(new URL(".nojekyll", SITIO), "");

/* ══════════════════ LAS DOS PÁGINAS QUE PIDE PLAY ══════════════════
   Una política de privacidad con dirección propia, y una página para borrar
   la cuenta SIN INSTALAR NADA. Las dos son requisito para publicar, pero
   además son la parte del trato que le toca al que dejó su mail.

   Se escriben acá y no a mano en un archivo suelto por una razón: lo que
   dicen tiene que seguir siendo verdad. Si mañana se guarda un dato más, el
   que lo agrega pasa por este archivo. Una política que vive en un HTML que
   nadie vuelve a abrir envejece mintiendo.                              */
const pagina = (titulo, cuerpo, { indexar = true } = {}) => `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(titulo)} · Armá el 11</title>
<meta name="robots" content="${indexar ? "index,follow" : "noindex"}">
<link rel="icon" href="${icono({color:"#0B4F3A", ini:"11"})}">
<style>
  /* Los neutros y la letra de la familia (12/10/2026): los mismos de la
     app y de Sacá vos. Poppins viaja en /datos/, como en la portada. */
  @font-face{font-family:"Poppins";font-weight:700;font-display:swap;src:url("/datos/poppins-bold.woff") format("woff")}
  @font-face{font-family:"Poppins";font-weight:500;font-display:swap;src:url("/datos/poppins-medium.woff") format("woff")}
  :root{ --fondo:#F6F1EA; --papel:#FFFFFF; --texto:#14110F; --suave:#5C554F; --borde:#E8E0D5; --verde:#1E8A4A; }
  @media (prefers-color-scheme: dark){
    :root{ --fondo:#14110F; --papel:#221D1A; --texto:#F6F1EA; --suave:#A39B93; --borde:#2A2521; --verde:#3DD17A; } }
  .familia{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 18px;font-size:11.5px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--suave);line-height:1}
  .familia a,.familia b{color:inherit;text-decoration:none;padding:8px 0;display:inline-flex;align-items:center;border-bottom:2px solid transparent}
  .familia a:hover{color:var(--texto)} .familia b{color:var(--texto);font-weight:700;border-bottom-color:var(--verde)}
  .familia .marca{font-weight:700} .familia .sep{width:1px;height:14px;background:var(--borde)}
  *{box-sizing:border-box}
  body{margin:0;background:var(--fondo);color:var(--texto);
    font:500 16px/1.65 "Poppins",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    padding:32px 18px 70px;-webkit-font-smoothing:antialiased}
  .caja{max-width:660px;margin:0 auto}
  h1{font-size:26px;letter-spacing:-.02em;margin:0 0 6px}
  h2{font-size:15px;letter-spacing:.04em;text-transform:uppercase;color:var(--suave);
     margin:30px 0 8px}
  p{margin:0 0 12px}
  ul{margin:0 0 12px;padding-left:20px} li{margin:4px 0}
  .fecha{color:var(--suave);font-size:14px;margin-bottom:26px}
  .caja2{background:var(--papel);border:1px solid var(--borde);border-radius:13px;
    padding:16px 18px;margin:18px 0}
  a{color:inherit}
  footer{margin-top:36px;padding-top:16px;border-top:1px solid var(--borde);
    color:var(--suave);font-size:14px}
</style></head><body><div class="caja">
<nav class="familia" aria-label="Mano a mano"><a class="marca" href="/app/">Mano a mano</a><span class="sep" aria-hidden="true"></span><b aria-current="page">Fútbol</b><a href="https://sacavos.com/">Tenis</a><a href="https://armaelquinteto.com/">NBA</a></nav>
${cuerpo}
<footer><a href="/">Volver a Armá el 11</a></footer></div></body></html>
`;

const HOY = new Date().toISOString().slice(0, 10).split("-").reverse().join("/");
const CONTACTO = (CFG.contacto || "").trim();
/* Quién está detrás (8/10/2026). `titular` en sitio.json: el nombre de la
   sociedad cuando esté inscripta (OLGOS APP S.A.S., en trámite en IPJ
   Córdoba). Vacío = "un proyecto independiente hecho en Córdoba". Las
   páginas de contacto, términos y quiénes somos lo leen de acá, así que el
   día que se inscriba se cambia una línea y las tres dicen lo mismo. */
const TITULAR = (CFG.titular || "").trim();
const QUIEN = TITULAR ? `<b>${esc(TITULAR)}</b>, con domicilio en Córdoba, Argentina` : "un proyecto independiente hecho en Córdoba, Argentina";
const PIE_LEGAL = `<p>${CONTACTO ? `Contacto: <a href="mailto:${esc(CONTACTO)}">${esc(CONTACTO)}</a> · ` : ""}<a href="/terminos.html">Términos</a> · <a href="/privacidad.html">Privacidad</a> · <a href="/quienes-somos.html">Quiénes somos</a></p>`;

/* ══ CONTACTO, TÉRMINOS Y QUIÉNES SOMOS ══════════════════════════════════
   Las tres páginas que un sitio con publicidad tiene que tener y este no
   tenía (segundo rechazo de AdSense, 7/10). Texto llano, sin promesas que
   no se cumplan: lo que se cobra, cómo se cancela, qué pasa con los datos. */
writeFileSync(new URL("contacto.html", SITIO), pagina("Contacto", `
<h1>Contacto</h1>
<p class="fecha">Respondemos en uno o dos días hábiles.</p>
${CONTACTO ? `<div class="caja2"><p style="margin:0"><b>Escríbenos a <a href="mailto:${esc(CONTACTO)}">${esc(CONTACTO)}</a></b></p></div>` : `<p>La dirección de contacto está en la ficha de la app en cada tienda.</p>`}
<h2>Para qué sirve escribir</h2>
<ul>
  <li><b>Un pago que no aparece.</b> Si pagaste un plan y en tu cuenta no figura, no vuelvas a pagar: mándanos el correo con el que entraste y, si es de Mercado Pago, el número de operación. Un pago cobrado siempre se puede acreditar a mano.</li>
  <li><b>Un dato mal.</b> Un jugador que ya no está en el plantel, una formación que no es, un resultado equivocado. Los datos salen de una fuente externa y a veces llegan con errores; con el partido y el equipo lo revisamos.</li>
  <li><b>Un medio que no quiere aparecer en el feed.</b> Los títulos y enlaces del feed pertenecen a cada medio y se enlaza siempre a la fuente original. Si eres el responsable de un medio y prefieres no estar, lo sacamos.</li>
  <li><b>Borrar la cuenta.</b> Se hace sin escribir, desde <a href="/borrar-cuenta.html">esta página</a>. Si no puedes entrar, escríbenos desde el mismo correo.</li>
  <li><b>Una idea.</b> Buena parte de lo que hay en la app salió de mensajes de hinchas. Se leen todos.</li>
</ul>
<h2>Quién responde</h2>
<p>Armá el 11 y Mano a mano son de ${QUIEN}. Más en <a href="/quienes-somos.html">quiénes somos</a>.</p>
${PIE_LEGAL}
`));

writeFileSync(new URL("quienes-somos.html", SITIO), pagina("Quiénes somos", `
<h1>Quiénes somos</h1>
<p class="fecha">Actualizado el ${HOY}</p>
<p>Armá el 11 es un simulador de partidos de fútbol, y Mano a mano es la app para iPhone y Android que lo junta con el tenis y la NBA. Las dos son de ${QUIEN}. Es una <b>app independiente</b>: no tiene relación con ningún club, con ninguna liga, con ningún medio ni con ninguna de las fuentes de datos que usa.</p>
<h2>Por qué existe</h2>
<p>Empezó como la app de un solo club: todo lo que se decía de Talleres de Córdoba, en un solo lugar, y el once probable para discutir antes de cada partido. El once terminó siendo lo importante. De ahí salió el simulador —armar los dos equipos, elegir el planteo y ver qué pasa en 6.000 partidos—, después las once ligas, y después los otros dos deportes.</p>
<h2>Lo que nos importa</h2>
<ul>
  <li><b>Está medido.</b> Cada número que el modelo da antes de un partido queda guardado y se compara con lo que pasó. La comparación es pública, liga por liga, con lo bueno y con lo malo: <a href="/como-funciona.html">cómo funciona</a>.</li>
  <li><b>Es un juego.</b> Simular, desafiar a los amigos, discutir el once. No es una herramienta para otra cosa, y no se presenta como tal.</li>
  <li><b>Sin rastreadores.</b> Ningún pedido a terceros por el solo hecho de abrir la página. Lo que se guarda y lo que no, en la <a href="/privacidad.html">política de privacidad</a>.</li>
  <li><b>Las fuentes se nombran.</b> Los títulos del feed enlazan al medio original. Los datos de partidos y planteles vienen de un proveedor externo y se dice cuándo se actualizaron.</li>
</ul>
<h2>Cómo se sostiene</h2>
<p>Con los planes mensuales de la app (el simulador sin tope de cada deporte) y con publicidad en la versión web. Los desafíos, los juegos y los resultados son gratis siempre.</p>
${PIE_LEGAL}
`));

writeFileSync(new URL("terminos.html", SITIO), pagina("Términos de uso", `
<h1>Términos de uso</h1>
<p class="fecha">Actualizado el ${HOY}</p>
<p>Estos términos valen para el sitio armael11.com y para la app Mano a mano (iPhone y Android), que son de ${QUIEN}. Al usarlos, los aceptas. Están escritos para leerse, y si algo no se entiende, <a href="/contacto.html">pregunta</a>.</p>

<h2>1. Qué es el servicio</h2>
<p>Un simulador de partidos de fútbol, tenis y NBA, con desafíos entre amigos, juegos y un feed de noticias de cada club. Es una app independiente, sin relación con ningún club, liga, medio ni proveedor de datos. Lo que el simulador muestra es el resultado de un modelo estadístico con los datos disponibles: sirve para jugar y discutir, y no es una garantía de nada sobre un partido real.</p>

<h2>2. La cuenta</h2>
<p>La mayor parte se usa sin cuenta. Para guardar equipos, participar en desafíos y comprar un plan hace falta una, que se crea con un apodo o con un correo. Eres responsable de lo que se haga con tu cuenta y de que el apodo no ofenda ni se haga pasar por otra persona; una cuenta que se use para molestar a otros se puede cerrar. La cuenta se borra cuando quieras desde <a href="/borrar-cuenta.html">esta página</a>, y con ella se borra todo lo tuyo.</p>

<h2>3. Lo gratis y lo pago</h2>
<p>Los desafíos, los juegos, los resultados y las noticias son gratis. El simulador tiene un cupo gratis por mes; sin tope, es de los planes mensuales: <b>Fútbol</b>, <b>Tenis</b>, <b>NBA</b> y <b>Todo</b>. El precio se ve en la tienda, en la moneda de tu país, antes de comprar.</p>
<ul>
  <li><b>En el iPhone y en Android</b> el plan se compra en la App Store o en Google Play, se cobra a tu cuenta de la tienda y <b>se renueva solo cada mes</b> hasta que lo canceles, desde los ajustes de suscripciones de tu teléfono. Al cancelar, el plan sigue activo hasta el final del mes ya pago. Las primeras veces puede haber unos días de prueba gratis: se cobra recién al terminar, salvo que canceles antes. Las devoluciones las maneja la tienda, con sus reglas.</li>
  <li><b>En la web</b> se paga con Mercado Pago un mes por vez, sin renovación automática: cada pago suma un mes a lo que te quede. Si un pago no se acredita, no vuelvas a pagar: <a href="/contacto.html">escríbenos</a> y lo acreditamos a mano.</li>
</ul>

<h2>4. Los contenidos de otros</h2>
<p>Los títulos y enlaces del feed pertenecen a cada medio y se enlaza siempre a la fuente original; no se reproduce el contenido. Los datos de partidos, planteles y estadísticas vienen de un proveedor externo y pueden llegar con errores o demoras. Los nombres de clubes, ligas y jugadores se usan solo para identificar los partidos.</p>

<h2>5. Lo que no se puede hacer</h2>
<p>Copiar la app o el sitio, extraer sus datos de forma automática, interferir con el servicio o usar la cuenta de otra persona. Lo que escribas en la app (apodos, nombres de desafíos) es tuyo, y nos das permiso para mostrarlo a los otros participantes del desafío, que es para lo que sirve.</p>

<h2>6. Sin garantías</h2>
<p>El servicio se ofrece como está. Puede haber cortes, datos equivocados o cambios en lo que hace. Hacemos lo posible para que ande bien, pero no garantizamos que esté siempre disponible ni que cada número sea correcto, y no respondemos por decisiones que alguien tome a partir de una simulación.</p>

<h2>7. Cambios</h2>
<p>Estos términos pueden cambiar; la fecha de arriba dice cuándo fue la última vez. Un cambio importante se avisa en la app. Si no estás de acuerdo, puedes dejar de usar el servicio y borrar tu cuenta.</p>

<h2>8. Ley y jurisdicción</h2>
<p>Valen las leyes de la República Argentina. Cualquier diferencia se intenta resolver primero por correo; si no se puede, en los tribunales ordinarios de la ciudad de Córdoba, Argentina.</p>
${PIE_LEGAL}
`));

writeFileSync(new URL("privacidad.html", SITIO), pagina("Privacidad", `
<h1>Qué guardamos, y qué no</h1>
<p class="fecha">Actualizado el ${HOY}</p>

<p>Armá el 11 se puede usar entero sin cuenta: mirar el feed de tu club,
   armar el once, simular partidos y ver los números. <b>Sin cuenta no
   guardamos nada tuyo.</b></p>

<h2>Lo que se guarda si creas una cuenta</h2>
<ul>
  <li><b>Tu correo electrónico.</b> Es con lo que entras, junto con una
      contraseña que eliges tú. Si prefieres no tener una, te mandamos un
      link por mail. Se usa para eso y nada más.</li>
  <li><b>Un nombre de usuario</b> que eliges tú. Es lo único que ven los
      demás en las tablas: no pedimos tu nombre real.</li>
  <li><b>Los equipos que armas</b> en cada fecha y los puntajes que sacan.</li>
  <li><b>En qué torneos de amigos estás.</b></li>
  <li><b>Qué plan compraste y hasta cuándo te dura</b>, si compras uno. Queda
      anotada la fecha, el importe y por dónde entró el pago.</li>
</ul>
<p><b>La tarjeta no pasa por acá.</b> El cobro lo hace la tienda —Apple en el
   iPhone, Google Play en Android— o Mercado Pago en la web, y ninguno de los
   tres nos manda el número. Nosotros solo nos enteramos de que el pago
   entró.</p>
<p>No pedimos ni guardamos nombre real, teléfono, ubicación ni contactos.</p>

<h2>Con quién se comparte</h2>
<p>Con nadie. No vendemos ni cedemos datos, y no hay rastreadores de terceros
   en el sitio. Tu correo no se muestra a otros usuarios en ningún lado.</p>
<p>Para funcionar usamos algunos servicios que ven parte de esto:
   <b>Supabase</b>, donde vive la base de datos, y <b>Brevo</b>, que despacha
   el correo con el link para entrar. Si compras un plan se suma la tienda por
   la que compraste —<b>Apple</b>, <b>Google Play</b> o <b>Mercado Pago</b>—
   y, en el caso del iPhone, <b>RevenueCat</b>, que es quien nos avisa cuando
   una suscripción se renueva o se cancela.</p>

<h2>Los datos del fútbol</h2>
<p>Los resultados, planteles y estadísticas vienen de API-Football. Las
   noticias y videos se enlazan a los medios que los publicaron: acá no se
   aloja ninguno. Armá el 11 es independiente y no tiene relación con ningún
   club ni con la Liga Profesional.</p>

<h2>Borrar todo</h2>
<div class="caja2">
  <p style="margin:0">Puedes borrar tu cuenta y todo lo que guardamos, en
     cualquier momento y sin pedírselo a nadie, desde la propia app o desde
     <a href="/borrar-cuenta.html">esta página</a>. Es inmediato y no se puede
     deshacer.</p>
</div>

<h2>Cambios</h2>
<p>Si alguna vez guardamos algo más de lo que dice esta página, va a decirlo
   acá antes de que pase, con la fecha cambiada.</p>
${CONTACTO ? `<h2>Contacto</h2><p>Cualquier duda: <a href="mailto:${esc(CONTACTO)}">${esc(CONTACTO)}</a></p>` : ""}
`));

writeFileSync(new URL("borrar-cuenta.html", SITIO), pagina("Borrar mi cuenta", `
<h1>Borrar tu cuenta</h1>
<p class="fecha">Sin instalar nada y sin escribirle a nadie.</p>

<p>Entra con tu correo, abrí el panel de tu cuenta arriba a la derecha y toca
   <b>Borrar mi cuenta</b>. Te va a pedir una confirmación y listo.</p>

<div class="caja2">
  <p style="margin:0 0 10px"><b>Qué se borra, en el acto:</b></p>
  <ul style="margin:0">
    <li>Tu correo electrónico y tu nombre de usuario</li>
    <li>Los equipos que armaste y todos tus puntajes</li>
    <li>Tu lugar en las tablas de los torneos donde estabas</li>
  </ul>
  <p style="margin:12px 0 0"><b>Qué no:</b> los torneos que hayas creado
     siguen existiendo para los demás. Si desaparecieran con tú, once
     personas que no tienen nada que ver se quedarían sin su torneo.</p>
</div>

<p>No queda nada guardado ni hay período de gracia: cuando confirmas, se borra.
   Si después quieres volver, es una cuenta nueva desde cero.</p>

<p style="margin-top:22px"><a href="/">Ir a Armá el 11 para entrar y borrarla</a></p>
${CONTACTO ? `<p>Si no puedes entrar a tu cuenta, escríbenos a <a href="mailto:${esc(CONTACTO)}">${esc(CONTACTO)}</a> desde el mismo correo y la borramos nosotros.</p>` : ""}
`));

/* ══════════════════ LAS PÁGINAS DE "ESTÁ MEDIDO" ══════════════════
   27/9/2026. AdSense rechazó el sitio por "contenido de bajo valor", y
   tenía razón: la portada tenía 65 palabras visibles sin JavaScript. Estas
   cinco páginas son texto de verdad, servido como HTML común, con el
   material que antes vivía solo en documentos internos. Ver
   `paginas-medido.mjs`, que tiene sus propias reglas.

   Lo que se puede leer de un archivo se lee del archivo: el orden de las
   ligas sale de `ligas.json` y los números de la liga argentina de
   `stats-liga.json`. Si alguno falta, la página sale igual, sin ese bloque. */
{
  const leer = f => { try { return JSON.parse(readFileSync(aca(f), "utf8")); } catch (e) { return null; } };
  const ligasCfg = leer("./ligas.json");
  const stats = leer("./stats-liga.json");
  for (const p of paginasMedido({ RAIZ, ligas: ligasCfg ? ligasCfg.ligas : [], stats }))
    writeFileSync(new URL(p.archivo, SITIO), p.html);

  /* ── LA CONSULTA: partidos, equipos y ligas (fase 2, 27/9) ──────────────
     De `estadisticas/<liga>.json` (la corrida semanal, commiteada) y de la
     próxima fecha que se baja todos los días. Si todavía no corrió la
     semanal, sale con lo que haya; si no hay nada, no sale ninguna. La
     carpeta se borra antes: una página de un partido que ya no existe no
     tiene que quedar dando vueltas. */
  rmSync(new URL("consulta/", SITIO), { recursive: true, force: true });
  const fuentes = (ligasCfg ? ligasCfg.ligas : []).map(info => {
    const datos = leer("./estadisticas/" + info.slug + ".json");
    let ligaJs = null;
    try { ligaJs = leerLigaJs(readFileSync(new URL("liga-" + info.slug + ".js", DATOS), "utf8")); } catch (e) {}
    return { info, datos, ligaJs };
  });
  const consulta = paginasConsulta({ RAIZ, fuentes, ligas: ligasCfg ? ligasCfg.ligas : [] });
  for (const p of consulta) {
    const destino = new URL(p.ruta, SITIO);
    mkdirSync(new URL("./", destino), { recursive: true });
    writeFileSync(destino, p.html);
  }
  if (consulta.length) console.log("  consulta: " + consulta.length + " páginas");

  /* Al sitemap van solo las indexables: ver `indexar` en consulta.mjs. */
  const indexables = consulta.filter(p => p.indexar !== false);
  if (consulta.length) console.log("  consulta: " + indexables.length + " en el sitemap, " +
                                   (consulta.length - indexables.length) + " con noindex");
  const mapa = mapaDelSitio(RAIZ, undefined, [...REPASOS.map(p => p.ruta), ...indexables.map(p => p.ruta)]);
  if (mapa) writeFileSync(new URL("sitemap.xml", SITIO), mapa);
  writeFileSync(new URL("robots.txt", SITIO), robots(RAIZ));
}

/* ══════════════════ LA VUELTA DE MERCADO PAGO ══════════════════
   Mercado Pago manda a la persona acá cuando termina. Esta página tiene UNA
   regla y es la que le da toda su forma:

   NO PUEDE AFIRMAR QUE EL PAGO ENTRÓ. Lo único que sabe es lo que dice la
   dirección, y la dirección la puede escribir cualquiera. Quien confirma el
   pago es el servidor, por su cuenta, hablando con Mercado Pago. Si esta
   página dijera "listo, ya sos premium" estaría repitiendo un dato que no
   verificó — y peor: el que llegue con `?estado=approved` escrito a mano
   leería lo mismo que el que pagó de verdad, y después no le va a funcionar
   nada. Así que dice lo que sí sabe: "volvé a la app y fijate".

   Por eso tampoco pide sesión ni habla con la base: es un cartel y un
   botón. Todo lo que importa lo revisa la app al volver.                 */
writeFileSync(new URL("gracias.html", SITIO), pagina("Volviendo del pago", `
<h1 id="tit">Gracias</h1>
<p class="fecha" id="sub">Estamos confirmando el pago con Mercado Pago.</p>

<div class="caja2">
  <p style="margin:0" id="txt">La confirmación la hace el servidor por su
     lado, así que puede tardar unos segundos. Vuelve a la app: en cuanto
     figure, el pase aparece solo en tu cuenta.</p>
</div>

<p style="margin-top:22px"><a href="/" id="volver"><b>Volver a Armá el 11</b></a></p>
<p style="color:var(--suave);font-size:14px">Si pasan unos minutos y el pase
   no aparece, no vuelvas a pagar: escríbenos${CONTACTO
     ? ` a <a href="mailto:${esc(CONTACTO)}">${esc(CONTACTO)}</a>` : ""} y lo
   resolvemos. Un pago cobrado siempre se puede acreditar a mano.</p>

<script>
/* El estado viene en la dirección y por eso no se le cree para nada que
   importe: solo cambia el texto. Lo que se compró se lee de la base. */
var q = new URLSearchParams(location.search);
var e = q.get("estado") || q.get("status") || "";
if (/falló|failure|rejected/i.test(e)) {
  document.getElementById("tit").textContent = "No se completó";
  document.getElementById("sub").textContent = "El pago no se hizo. No se te cobró nada.";
  document.getElementById("txt").textContent =
    "Puedes intentarlo de nuevo desde el panel de tu cuenta, con el mismo medio de pago u otro.";
} else if (/pendiente|pending|in_process/i.test(e)) {
  document.getElementById("tit").textContent = "Quedó pendiente";
  document.getElementById("sub").textContent = "Es normal si elegiste efectivo o transferencia.";
  document.getElementById("txt").textContent =
    "Cuando Mercado Pago lo acredite, el pase se activa solo. No hace falta que hagas nada, " +
    "y no hay que pagar de nuevo.";
}
/* De qué página salió. Lo guarda la app antes de mandar a Mercado Pago: sin
   esto, el que pagó desde la página de su club vuelve a la portada. */
try {
  var v = localStorage.getItem("armaEl11.volverA");
  if (v && v.charAt(0) === "/") document.getElementById("volver").setAttribute("href", v);
} catch (err) {}
</script>
`, { indexar: false }));

/* ══════════════════ LO QUE HACE FALTA PARA EMPAQUETARLA ══════════════════
   Play acepta un sitio envuelto —se llama Trusted Web Activity— pero le pide
   cuatro cosas. Las tres primeras se generan acá; la cuarta son los íconos,
   que viven en el repo porque generarlos necesita un navegador y en la nube
   no hay ninguno. */

/* 1. EL SERVICE WORKER. Es lo que hace que la app conteste algo sin señal, y
      Play lo mide. Se copia tal cual desde la raíz del repo. */
if (existsSync(aca("./sw.js"))) copyFileSync(aca("./sw.js"), new URL("sw.js", SITIO));
else console.log("  ⚠ falta sw.js: sin él la app no pasa el control de calidad de Play");

/* 2. LOS ÍCONOS. En PNG y de verdad, no los SVG que usa la web: Play pide un
      512×512 para la ficha y uno "maskable" para que Android lo recorte con
      la forma de cada teléfono sin comerse las puntas. Los genera
      `iconos.cjs`, a mano y cada muerte de obispo. */
const ICONOS = ["sitio-icono-192.png", "sitio-icono-512.png", "sitio-icono-mask-512.png"];

/* ── LA TIPOGRAFÍA, ALOJADA ACÁ ──────────────────────────────────────────
   Poppins, en dos pesos y solo el alfabeto latino: veinte kilobytes entre
   las dos. Se sirven desde el propio sitio y no desde Google Fonts, por la
   misma razón que el contador de visitas está apagado: ningún pedido a un
   tercero por el solo hecho de abrir la página. Y si los archivos no están,
   el CSS cae a la letra del sistema y nada se rompe: la fuente es acabado,
   no estructura. Licencia OFL, redistribuible. */
const FUENTES = ["poppins-bold.woff", "poppins-medium.woff"];
for (const f of FUENTES)
  if (existsSync(aca("./" + f))) copyFileSync(aca("./" + f), new URL(f, DATOS));
const iconosListos = ICONOS.every(f => existsSync(aca("./" + f)));
if (iconosListos) for (const f of ICONOS) copyFileSync(aca("./" + f), new URL(f, SITIO));
else console.log("  ⚠ faltan los íconos PNG: la app se puede envolver igual, " +
                 "pero la ficha de Play los va a pedir");

/* 3. EL MANIFEST DE LA APP. Los treinta que ya hay son por club y arrancan
      cada uno en su página; sirven para el que agrega el sitio a la pantalla
      de inicio y no se tocan. Una APP necesita otra cosa: UNA puerta de
      entrada. Esta arranca en la lista de clubes, que es de donde se llega
      tanto al club propio como al simulador de otras ligas. */
writeFileSync(new URL("app.webmanifest", SITIO), JSON.stringify({
  name: "Armá el 11",
  short_name: "Armá el 11",
  description: "Arma tu once, simula el partido y competí con tus amigos.",
  start_url: "/",
  scope: "/",
  id: "/",
  display: "standalone",
  orientation: "portrait",
  background_color: "#0B4F3A",
  theme_color: "#0B4F3A",
  lang: "es-AR",
  icons: iconosListos ? [
    { src: "/sitio-icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/sitio-icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/sitio-icono-mask-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ] : [],
}, null, 1) + "\n");

/* ── MANO A MANO: la página de un desafío, y el link universal del iPhone ──
   `desafio.html#CODIGO` es el link que se manda por WhatsApp. Muestra el
   desafío (lo que `ver_desafio` deja ver sin sesión: nombre, partidos,
   tabla; nunca elecciones) y manda a la tienda. Con la app instalada, el
   teléfono abre el link adentro de la app: Android por el assetlinks de
   abajo, iPhone por el apple-app-site-association, que se escribe solo si
   `sitio.json` trae `apple.team` (el Team ID de Apple Developer). */
{
  const tpl = aca("./desafio.tpl.html");
  if (existsSync(tpl)) {
    const SB = CFG.supabase || {};
    writeFileSync(new URL("desafio.html", SITIO), readFileSync(tpl, "utf8")
      .replace(/\{\{RAIZ\}\}/g, RAIZ).replace(/\{\{SUPABASE_URL\}\}/g, SB.url || "").replace(/\{\{SUPABASE_ANON\}\}/g, SB.anon || "")
      .replace(/\{\{APPLE_STORE\}\}/g, (CFG.apple || {}).tienda || ""));
    for (const n of ["mano-a-mano-192.png", "mano-a-mano-og.png"]) if (existsSync(aca("./" + n))) copyFileSync(aca("./" + n), new URL(n, SITIO));
  }
  /* 15/11/2026: los elegidos del modelo (elegidos.html). Lo que el modelo eligió cada día, cómo salió y los últimos
     desafíos: todo se lee de Supabase sin sesión (tabla `elegido`, rpc `modelo_desafios`). Es la página de los anuncios. */
  const tplE = aca("./elegidos.tpl.html");
  if (existsSync(tplE)) {
    const SB = CFG.supabase || {};
    writeFileSync(new URL("elegidos.html", SITIO), readFileSync(tplE, "utf8")
      .replace(/\{\{RAIZ\}\}/g, RAIZ).replace(/\{\{SUPABASE_URL\}\}/g, SB.url || "").replace(/\{\{SUPABASE_ANON\}\}/g, SB.anon || "")
      /* 25/11: la clave PÚBLICA de los avisos (la misma del sitio): con ella el teléfono se suscribe a los elegidos */
      .replace(/\{\{VAPID_PUBLICA\}\}/g, (CFG.avisos || {}).vapidPublica || ""));
  }
  const AASA = new URL(".well-known/apple-app-site-association", SITIO);
  if ((CFG.apple || {}).team) {
    mkdirSync(new URL(".well-known/", SITIO), { recursive: true });
    writeFileSync(AASA, JSON.stringify({ applinks: { apps: [], details: [{ appID: CFG.apple.team + ".com.armael11.app", paths: ["/desafio.html", "/desafio.html#*"] }] } }, null, 1) + "\n");
  } else if (existsSync(AASA)) rmSync(AASA);
}

/* 4. EL ASSETLINKS. Es el papel que le demuestra a Android que la app y el
      dominio son de la misma persona; sin él la app abre con la barra del
      navegador encima y Play lo cuenta como falla.

      NO se escribe un archivo de mentira mientras no esté la huella de la
      firma: un assetlinks con datos inventados no falla en silencio, falla
      en la cara del usuario cada vez que abre la app. Se genera SOLO cuando
      `sitio.json` trae la huella que da Play al firmar el paquete, igual que
      el CNAME con el dominio. Y si se saca, se borra. */
const APP = CFG.android || {};
const wellKnown = new URL(".well-known/", SITIO);
const ASSETLINKS = new URL("assetlinks.json", wellKnown);
if (APP.paquete && APP.huella) {
  mkdirSync(wellKnown, { recursive: true });
  writeFileSync(ASSETLINKS, JSON.stringify([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: APP.paquete,
              sha256_cert_fingerprints: [].concat(APP.huella) },
  }], null, 1) + "\n");
} else if (existsSync(ASSETLINKS)) rmSync(ASSETLINKS);

/* El dominio propio. GitHub lo lee también de Settings → Pages, pero el
   archivo va igual: si algún día se publica desde otro lado, el dominio
   viaja con el sitio en vez de vivir solo en una pantalla de configuración
   que nadie recuerda haber tocado. */
/* Y si se saca el dominio, el archivo se BORRA. Dejarlo sería peor que no
   haberlo puesto nunca: GitHub seguiría contestando en una dirección que ya
   no apunta a ningún lado, y el sitio quedaría inalcanzable por las dos. */
const CNAME = new URL("CNAME", SITIO);
if (DOM) writeFileSync(CNAME, DOM + "\n");
else if (existsSync(CNAME)) rmSync(CNAME);

/* ── ads.txt ─────────────────────────────────────────────────────────────
   Un archivo de texto en la raíz que dice quién tiene permiso de vender la
   publicidad de este sitio. Cumple dos funciones a la vez:

   1. Es con lo que AdSense VERIFICA LA PROPIEDAD del sitio. De los tres
      métodos que ofrece —pegar el código en el <head>, una metaetiqueta, o
      este archivo— es el único que no mete nada adentro del HTML. Y eso
      importa acá más que en otro lado: el sitio y la app de Play son el
      mismo HTML, así que todo lo que se agrega a la página viaja también
      adentro de la app. Un archivo suelto en la raíz no puede hacer eso.
   2. Es el estándar (IAB) contra la reventa de inventario: sin ads.txt,
      buena parte de los compradores no ofertan.

   El `f08c47fec0942fa0` no es un dato nuestro: es el identificador de
   Google como autoridad certificadora y es el mismo para todo el mundo.
   DIRECT quiere decir que la cuenta es del dueño del sitio, no de un
   intermediario.

   Si se saca la publicidad de sitio.json, el archivo se borra. Es la misma
   regla del CNAME: lo generado que sobrevive a su motivo miente, y un
   ads.txt que autoriza a vender publicidad de un sitio que ya no la tiene
   es justamente la clase de mentira que este archivo existe para evitar. */
const ADS_TXT = new URL("ads.txt", SITIO);
if (PUB) {
  writeFileSync(ADS_TXT,
    "google.com, " + PUB.cliente.replace(/^ca-/, "") + ", DIRECT, f08c47fec0942fa0\n");
  console.log("  ads.txt escrito para " + PUB.cliente);
} else if (existsSync(ADS_TXT)) rmSync(ADS_TXT);

console.log("\n  sitio/  ·  " + hechos + " clubes  ·  " +
            conJuego + " con datos del juego cargados");
if (sinFeed.length) console.log("  sin feed todavía: " + sinFeed.join(", "));
console.log("  abrí sitio/index.html para verlo\n");

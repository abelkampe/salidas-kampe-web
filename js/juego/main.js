// Juego de la ciudad: la ciudad, los avisos del oficio elegido y sus misiones (ver mision.js).
import * as THREE from "../../vendor/three.module.js";
import { crearEntorno } from "./entorno.js?v=c9be13e-2612041823";
import { construirCiudad, crearMateriales, LIMITES } from "./city.js?v=c9be13e-2612041823";
import { construirDetalles, construirTerrazas } from "./detalles.js?v=c9be13e-2612041823";
import { nodo } from "./layout.js?v=c9be13e-2612041823";
import { construirGrafo, Trafico } from "./trafico.js?v=c9be13e-2612041823";
import { cargarVehiculos } from "./vehiculos.js?v=c9be13e-2612041823";
import { Conduccion, rutaPorNodos } from "./conduccion.js?v=c9be13e-2612041823";
import { InstalacionSolar } from "./solar.js?v=c9be13e-2612041823";
import { InstalacionDatos } from "./datos.js?v=c9be13e-2612041823";
import { InstalacionPiscina } from "./piscina.js?v=c9be13e-2612041823";
import { InstalacionFrio } from "./frio.js?v=c9be13e-2612041823";
import { InstalacionFuga } from "./fuga.js?v=c9be13e-2612041823";
import { InstalacionAerotermia } from "./aerotermia.js?v=c9be13e-2612041823";
import { CAPA_INTERIOR } from "./escena.js?v=c9be13e-2612041823";
import { Jugador } from "./jugador.js?v=c9be13e-2612041823";
import { Audio } from "./audio.js?v=c9be13e-2612041823";
import { jugarMision } from "./mision.js?v=c9be13e-2612041823";
import { construirBase, construirPortal } from "./base.js?v=c9be13e-2612041823";
import { Paseantes } from "./paseantes.js?v=c9be13e-2612041823";
import { construirPuerto } from "./puerto.js?v=c9be13e-2612041823";
import { construirSuper } from "./super.js?v=c9be13e-2612041823";
import { AGUA_Y } from "./layout.js?v=c9be13e-2612041823";
import { CamaraCiudad, ALTO_MAX } from "./camara.js?v=c9be13e-2612041823";
import { Marcadores, Dialogo } from "./ui.js?v=c9be13e-2612041823";
import { MISIONES, TEXTOS } from "./misiones.js?v=c9be13e-2612041823";
import { PerfHud } from "../hud.js?v=c9be13e-2612041823";
import { updateTweens, wait } from "../anim.js?v=c9be13e-2612041823";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const OFICIO = params.get("oficio") || "electricista";
const app = $("#app");

// ---------- Render ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("#scene"), antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 1, 2400);

function tamano() {
  const w = app.clientWidth, h = app.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener("resize", tamano);
tamano();
// Si el móvil pierde el contexto gráfico (poca memoria, app en segundo plano…), se pide un toque para seguir.
renderer.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); window.__guardia?.perdido(); });

// Pantalla de carga: porcentaje que sube suave hacia el progreso real y frases que van cambiando.
let progresoReal = 0, progresoVisto = 0;
THREE.DefaultLoadingManager.onProgress = (_u, hechos, total) => { progresoReal = Math.max(progresoReal, (95 * hechos) / total); };
const cargado = new Promise((r) => (THREE.DefaultLoadingManager.onLoad = r));
const FRASES = [
  "Encendiendo las farolas…", "Lucía está ordenando los avisos del día…", "Cargando herramientas en la furgoneta…",
  "Comprobando la tensión: 230 V, todo en orden.", "Pintando los pasos de cebra…", "Repartiendo cascos y chalecos…",
  "Despertando al tráfico de la ciudad…", "Limpiando las placas solares de la azotea…", "Pelando cables con cuidado…",
  "Buscando el diferencial que ha saltado…", "Calentando la furgoneta de Kämpe…",
];
let fraseIdx = 0;
const relojFrases = setInterval(() => {
  const el = $("#carga-frase");
  el.classList.add("fuera");
  setTimeout(() => { fraseIdx = (fraseIdx + 1) % FRASES.length; el.textContent = FRASES[fraseIdx]; el.classList.remove("fuera"); }, 350);
}, 2200);
const relojPct = setInterval(() => {
  progresoVisto += (progresoReal - progresoVisto) * 0.12 + 0.05;
  progresoVisto = Math.min(progresoVisto, progresoReal + 0.5, 100);
  $("#carga-num").textContent = Math.floor(progresoVisto);
  window.__progreso = Math.floor(progresoReal); // la guardia de carga (js/guardia.js) vigila que avance
  $("#carga-barra").style.width = `${progresoVisto}%`;
}, 50);

const entorno = crearEntorno(renderer, scene);
const mats = crearMateriales();
const ciudad = construirCiudad(scene, mats);
const texFollaje = new THREE.TextureLoader().load("assets/tex/follaje/color.jpg");
texFollaje.colorSpace = THREE.SRGBColorSpace;
// Misiones del oficio elegido que ya se pueden jugar (las demás no salen en el mapa).
const ACTIVAS = (MISIONES[OFICIO] || []).filter((m) => m.activa && ciudad.sitios[m.sitio]);
// Sin árboles delante de la base ni de los sitios de misión (taparían la escena), y azotea libre para las placas.
ciudad.sitios.solar.edificio.libre = true;
const despejar = [ciudad.base, ciudad.sitios.super.puerta, ...ACTIVAS.map((m) => ciudad.sitios[m.sitio].puerta)].map((p) => ({ x: p.x, z: p.z, r: 24 }));
const base = construirBase(scene, ciudad.base, mats);
// Puerta de cristal en cada sitio de misión (se abre al entrar el jugador).
// El supermercado tiene su propia fachada con puerta automática (se construye siempre: es parte de la ciudad).
const tienda = construirSuper(scene, ciudad.sitios.super);
const portales = Object.fromEntries(ACTIVAS.map((m) => [m.id, m.sitio === "super" ? tienda : construirPortal(scene, ciudad.sitios[m.sitio].puerta, ciudad.sitios[m.sitio].normal)]));
construirDetalles(scene, ciudad, texFollaje, despejar, base.arboles);
const paseantes = new Paseantes(scene);
const puerto = construirPuerto(scene, ciudad.costa, AGUA_Y);
// Terrazas de bar en dos aceras (aquí sonará el murmullo de gente).
const TERRAZAS = [
  { x: nodo(2, 1).x - 6.1, z: nodo(2, 1).z + 20, ux: 0, uz: 1, ry: 0 },
  { x: nodo(2, 3).x + 22, z: nodo(2, 3).z + 6.1, ux: 1, uz: 0, ry: Math.PI / 2 },
];
const terrazas = construirTerrazas(scene, TERRAZAS);
const grafo = construirGrafo();
// Vehículos fotográficos (GLB de Blender): la furgoneta de Kämpe y los coches del tráfico.
const vehiculos = await cargarVehiculos();
const trafico = new Trafico(scene, grafo, vehiculos.modelos, { coches: 54 });
const audio = new Audio();
const sonidos = audio.cargar();

// Furgoneta de Kämpe aparcada frente a la base, en el carril que baja hacia el sur (nodos 1,4 → 1,5).
const furgo = vehiculos.furgoneta;
scene.add(furgo);
const conduccion = new Conduccion(scene, trafico, furgo, audio);
const carrilBase = grafo.carriles.find((c) => c.desde === "1,4" && c.hasta === "1,5");
// La furgoneta vuelve a este sitio antes de cada misión.
const sBase = () => Math.max(6, ciudad.base.z - carrilBase.pts[0][1]);
conduccion.aparcar(carrilBase, sBase());

// Escenas de trabajo de las misiones del oficio (ocultas hasta que se usen).
const ESCENAS = { solar: InstalacionSolar, datos: InstalacionDatos, piscina: InstalacionPiscina, frio: InstalacionFrio, fuga: InstalacionFuga, aerotermia: InstalacionAerotermia };
const escenas = Object.fromEntries(ACTIVAS.map((m) => [m.id, new ESCENAS[m.escena](scene, ciudad.sitios[m.sitio], audio)]));
// Las salas interiores están en otra capa: el sol y la luz del cielo también las iluminan.
entorno.sol.layers.enable(CAPA_INTERIOR);
entorno.cielo.layers.enable(CAPA_INTERIOR);
// Fundido a negro corto para entrar y salir de las salas interiores.
// Fundido suave (con aceleración y frenada): baja en 0,32 s y sube en 0,5 s.
const fundido = (on) => { $("#fundido").classList.toggle("on", on); return wait(on ? 0.34 : 0.5); };
const interior = (esc, on) => {
  esc.entrar?.(on);
  camera.layers.set(on ? CAPA_INTERIOR : 0);
};
const jugadorListo = Jugador.crear(scene, OFICIO);
const cam = new CamaraCiudad(camera, $("#scene"), LIMITES);
const marcadores = new Marcadores(camera, $("#marcadores"));
const dialogo = new Dialogo(audio);
const hud = new PerfHud(renderer, $("#hud"));
if (params.get("hud") !== "1") $("#hud").classList.add("off");

const estado = { fase: "carga", hechas: new Set() };
window.__game = { estado, hud, cam, ciudad, scene, renderer, trafico, conduccion, paseantes, audio, dialogo, escenas, vistaTodos: () => vistaTodos() };

// ---------- Marcadores de misión del oficio (solo las que ya se pueden jugar) ----------
for (const m of ACTIVAS) {
  marcadores.add({
    id: m.id, pos: ciudad.sitios[m.sitio].marcador, img: `assets/items/${m.foto}.jpg`, etiqueta: m.etiqueta,
    onTap: (id) => tocarMision(id),
  });
}
marcadores.mostrar(false);

async function tocarMision(id) {
  if (["bienvenida", "ciudad"].includes(estado.fase)) audio.efecto("validar", 0.8, { eco: true });
  // Durante la bienvenida de Lucía también se puede tocar un aviso: se cierra el diálogo y se entra.
  if (estado.fase === "bienvenida") { dialogo.cerrar(); cam.activa = true; estado.fase = "ciudad"; }
  if (estado.fase !== "ciudad") return;
  const m = ACTIVAS.find((x) => x.id === id);
  estado.fase = "mision";
  cam.activa = false;
  const ctx = {
    scene, camera, cam, dialogo, jugador: await jugadorListo, furgo, conduccion, audio, escena: escenas[m.id], marcadores, app,
    oficio: OFICIO, sitio: ciudad.sitios[m.sitio], base: ciudad.base, ruta: rutaPorNodos(grafo, m.ruta), siguiendo: false,
    sombra: entorno.modoSombra, portal: portales[m.id], fundido, interior,
    volverABase: () => conduccion.aparcar(carrilBase, sBase()),
  };
  estado.ctx = ctx;
  paseantes.pausaTienda = m.sitio === "super"; // los clientes del súper no se cruzan con el jugador
  await jugarMision(ctx, m);
  paseantes.pausaTienda = false;
  estado.hechas.add(id);
  marcadores.marcarHecho(id);
  // Sin vuelo de cámara: con la pantalla en negro (fundido de la misión) se pone la vista con todos los avisos
  // y se aclara.
  entorno.modoSombra(0);
  cam.v = { ...vistaTodos() }; cam.aplicar();
  marcadores.mostrar(true);
  void fundido(false);
  // Como en la bienvenida: con Lucía hablando, tocar un aviso cierra su diálogo y empieza esa misión.
  estado.fase = "bienvenida";
  await dialogo.decir([TEXTOS[OFICIO].otra]);
  if (estado.fase !== "bienvenida") return; // ya ha empezado otra misión
  cam.activa = true;
  estado.fase = "ciudad";
}

// Vista de juego: cenital inclinada (unos 52°), lo bastante alta para ver varias manzanas en vertical.
const VISTA = { x: 40, z: -35, dist: 150, alto: 200, yaw: 0 };

// Vista con todos los avisos del mapa en pantalla: misma inclinación que VISTA, centrada en los avisos y
// tan alta como haga falta (se prueba subiendo hasta que todos caben, con margen para la etiqueta).
const camPrueba = new THREE.PerspectiveCamera();
function vistaTodos() {
  const pts = ACTIVAS.map((m) => ciudad.sitios[m.sitio].marcador);
  if (!pts.length) return { ...VISTA, y: 0 };
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  camPrueba.copy(camera); camPrueba.fov = 45; camPrueba.aspect = camera.aspect; camPrueba.updateProjectionMatrix();
  const v = new THREE.Vector3();
  // Siempre con la orientación de siempre (el río de izquierda a derecha): se sube hasta que caben todos.
  for (let alto = 150; alto <= ALTO_MAX; alto += 10) {
    // El punto de mira se adelanta un poco hacia la cámara: así los avisos (que flotan altos) quedan centrados.
    const vista = { x: cx, y: 0, z: cz + alto * 0.12, dist: alto * 0.75, alto, yaw: 0 };
    const p = cam.posicion(vista);
    camPrueba.position.set(p.x, p.y, p.z); camPrueba.lookAt(vista.x, 0, vista.z); camPrueba.updateMatrixWorld();
    // Márgenes para el marcador (sale por encima del punto, con la etiqueta encima).
    if (pts.every((q) => { v.copy(q).project(camPrueba); return Math.abs(v.x) < 0.8 && v.y < 0.6 && v.y > -0.6; })) return vista;
  }
  return { x: cx, y: 0, z: cz + ALTO_MAX * 0.12, dist: ALTO_MAX * 0.75, alto: ALTO_MAX, yaw: 0 };
}

// ---------- Arranque ----------
async function arrancar() {
  const jug = await Promise.all([cargado, terrazas, jugadorListo, sonidos]).then((r) => r[2]);
  renderer.shadowMap.needsUpdate = true; // sombra estática: una sola vez
  // Sube todas las texturas a la GPU antes de mostrar nada (si no, dan tirones la primera vez que se ven).
  scene.traverse((o) => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap"]) if (m[k]) renderer.initTexture(m[k]);
  });
  cam.v = { x: 0, z: 40, dist: 330, alto: 420, yaw: 1.3 };
  cam.aplicar();
  // Precompila también lo que empieza oculto (escena solar, jugador, cilindro de destino).
  for (const e of Object.values(escenas)) e.todo(true);
  jug.root.visible = true; conduccion.cil.visible = true;
  $("#carga-frase").textContent = "Preparando la ciudad…";
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  for (const e of Object.values(escenas)) e.todo(false);
  jug.root.visible = false; conduccion.cil.visible = false;
  progresoReal = 100;
  window.__guardia?.listo(); // ya se ve el juego: a partir de aquí un error no recarga la página
  // Música desde la llegada. Si el navegador aún no deja sonar (no se viene de tocar «Jugar»), se pide un toque.
  if (!(await audio.intentar())) {
    $("#carga-frase").textContent = "Toca la pantalla para empezar";
    $("#carga").classList.add("toca");
    await new Promise((r) => addEventListener("pointerdown", r, { once: true }));
    await audio.intentar();
  }
  await wait(0.4);
  clearInterval(relojFrases); clearInterval(relojPct);
  $("#carga-num").textContent = "100"; $("#carga-barra").style.width = "100%";
  $("#carga").classList.add("fuera");
  estado.fase = "intro";
  // Llegada: espiral suave descendiendo hasta la vista de juego.
  await cam.volar(VISTA, 1.8);
  marcadores.mostrar(true);
  await wait(0.3);
  // La gente (calles y parques) se carga en segundo plano mientras habla Lucía.
  void paseantes.cargar(ciudad.base, ciudad.sitios.solar.puerta, despejar.map((d) => ({ ...d, r: 14 })), centrosParques, ciudad.sitios.super);
  estado.fase = "bienvenida";
  await dialogo.decir([`¡Hola! Soy <b>Lucía</b>, de Kämpe. ${TEXTOS[OFICIO].bienvenida}`]);
  if (estado.fase !== "bienvenida") return; // el jugador ya tocó un aviso
  // Se va Lucía y la cámara se aleja hasta ver todos los avisos del mapa.
  estado.fase = "volando";
  await cam.volar(vistaTodos(), 1.2);
  cam.activa = true;
  estado.fase = "ciudad";
}
// La gente de la ciudad no pasea por las escenas de la base ni del sitio de la misión.
const centrosParques = ciudad.parques.map((poly) => {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
});
void arrancar();

// ---------- Bucle ----------
const clock = new THREE.Clock();
let t = 0, vistaAlta = false;

// Cámara de persecución: baja y cerca de la furgoneta (las fachadas y las marcas pasan rápido: sensación
// de velocidad). Mira a un punto de la ruta 14 m por delante, así empieza a girar antes de la curva y la
// sigue con suavidad. El campo de visión se abre un poco con la velocidad. Sin sacudidas (sin mareos).
const adelante = { x: 0, z: 0, tx: 0, tz: 0 };
function seguirFurgoneta(dt) {
  conduccion.puntoAdelante(14, adelante);
  const px = furgo.position.x, pz = furgo.position.z;
  const dx = adelante.x - px, dz = adelante.z - pz;
  if (dx * dx + dz * dz > 0.5) {
    const objetivo = Math.atan2(-dx, -dz); // cámara detrás, mirando hacia el punto adelantado
    let d = objetivo - cam.v.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    cam.v.yaw += d * (1 - Math.exp(-dt * 3));
  }
  const k = 1 - Math.exp(-dt * 2.5), kp = 1 - Math.exp(-dt * 8);
  cam.v.x += ((px + adelante.x) / 2 - cam.v.x) * kp;
  cam.v.z += ((pz + adelante.z) / 2 - cam.v.z) * kp;
  cam.v.dist += (15 - cam.v.dist) * k; cam.v.alto += (8.5 - cam.v.alto) * k; cam.v.y += (1 - cam.v.y) * k;
  const v = conduccion.c ? conduccion.c.v : 0;
  const fov = 50 + 12 * Math.min(1, v / 21);
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 2));
  camera.updateProjectionMatrix();
}

// Murmullo de terraza: sube cuando la cámara está baja y cerca de una terraza.
function sonidoAmbiente() {
  let cerca = 0;
  for (const p of TERRAZAS) {
    const d = Math.hypot(camera.position.x - p.x, camera.position.z - p.z) + camera.position.y * 0.8;
    cerca = Math.max(cerca, 1 - d / 90);
  }
  audio.terraza(cerca);
}

// «Ver otros oficios»: vuelve a la selección con este oficio marcado. Solo se ve con el mapa libre.
const otrosOficios = $("#otros-oficios");
otrosOficios.href = `index.html?oficio=${OFICIO}${params.get("hud") === "1" ? "&hud=1" : ""}`;
otrosOficios.addEventListener("click", (e) => e.stopPropagation());

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  t += dt;
  updateTweens(dt);
  trafico.update(dt);
  trafico.finFrame();
  conduccion.update(dt, t);
  for (const e of Object.values(escenas)) e.update(dt);
  base.update(dt);
  ciudad.update(dt);
  puerto.update(dt, ciudad.marea);
  paseantes.update(dt, camera);
  const ctx = estado.ctx;
  if (ctx?.jugador) ctx.jugador.update(dt);
  if (ctx?.siguiendo) seguirFurgoneta(dt);
  else if (ctx?.seguirJugador && ctx.jugador?.root.visible) {
    // La cámara acompaña al jugador (mismo ángulo y distancia), con suavidad.
    const p = ctx.jugador.root.position, k = 1 - Math.exp(-dt * 3);
    cam.v.x += (p.x - cam.v.x) * k; cam.v.z += (p.z - cam.v.z) * k;
  }
  else if (Math.abs(camera.fov - 45) > 0.05) { camera.fov += (45 - camera.fov) * (1 - Math.exp(-dt * 2)); camera.updateProjectionMatrix(); }
  cam.update(dt);
  entorno.seguirSombra(cam.target);
  entorno.update(dt, camera);
  // Desde muy arriba, las terrazas de bar y el patio de la base son unos pocos píxeles y cuestan ~70 draw
  // calls: se ocultan (vuelven al bajar).
  const alta = camera.position.y > 170;
  if (alta !== vistaAlta) {
    vistaAlta = alta;
    for (const n of ["terrazas", "base"]) { const o = scene.getObjectByName(n); if (o) o.visible = !alta; }
  }
  sonidoAmbiente();
  dialogo.update(dt);
  renderer.render(scene, camera);
  hud.frame(dt);
  marcadores.update(app.clientWidth, app.clientHeight);
  const libre = estado.fase === "ciudad";
  if (otrosOficios.hidden === libre) otrosOficios.hidden = !libre;
});

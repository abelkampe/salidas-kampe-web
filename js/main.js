// Pantalla de selección de oficio: un carrusel de personajes 3D, vertical para móvil y apaisado para el stand.
import * as THREE from "../vendor/three.module.js";
import { RoomEnvironment } from "../vendor/addons/environments/RoomEnvironment.js";
import { loadAvatar, loadClip, bindClip } from "./avatars.js?v=c9be13e-2612041823";
import { PerfHud } from "./hud.js?v=c9be13e-2612041823";
import { tween, updateTweens } from "./anim.js?v=c9be13e-2612041823";
import { Audio } from "./juego/audio.js?v=c9be13e-2612041823";

// Música suave de fondo (arranca con el primer toque: los móviles no dejan sonar antes).
const musica = new Audio();
void musica.cargar(["musica", "validar"]); // música y sonido de «Jugar»

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);

const OFICIOS = [
  {
    id: "electricista", chip: "Electricidad", color: "#EDCD45", name: "Electricista", locked: false,
    text: "Pones luz donde no la hay. Hoy montas placas solares en una azotea y das energía a un centro de datos.",
    missions: ["Placas solares", "Centro de datos"],
  },
  {
    id: "fontanero", chip: "Fontanería", color: "#2A6FDB", name: "Fontanero", locked: false,
    text: "El agua llega limpia a cada grifo y a cada piscina. Hoy encuentras una fuga sin romper la pared y pones a punto una piscina.",
    missions: ["Fuga de agua", "Piscina comunitaria"],
  },
  {
    id: "climatizacion", chip: "Climatización", color: "#E7566D", name: "Especialista en climatización", locked: false,
    text: "Frío y calor donde hacen falta. Hoy salvas las vitrinas de un supermercado y cambias una caldera de gasoil por aerotermia.",
    missions: ["Supermercado", "Aerotermia"],
  },
];

// ---------- Render ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("#scene"), antialias: true, alpha: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

// Luz de estudio: clave cálida, dos contraluces de marca y un relleno suave.
const key = new THREE.DirectionalLight(0xfff1de, 1.7); key.position.set(2.5, 4, 5); scene.add(key);
const rimL = new THREE.DirectionalLight(0x5cc7ac, 3.2); rimL.position.set(-4, 3, -4); scene.add(rimL);
const rimR = new THREE.DirectionalLight(0x6f9dff, 2.4); rimR.position.set(4, 2.5, -3.5); scene.add(rimR);
scene.add(new THREE.HemisphereLight(0x8fa6d8, 0x141a2e, 0.35));

// ---------- Personajes en el carrusel ----------
const SPACING = 2.8;
const carousel = new THREE.Group();
scene.add(carousel);
const glowTex = radialTexture();
const slots = OFICIOS.map((o, i) => {
  const slot = new THREE.Group();
  slot.position.x = i * SPACING;
  // Peana con halo del color del oficio.
  const col = new THREE.Color(o.color);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.06, 48), new THREE.MeshStandardMaterial({ color: 0x0b1634, roughness: 0.5, metalness: 0.4 }));
  base.position.y = -0.03;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.6, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.004;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006;
  slot.add(base, ring, glow, shadow);
  // Contraluz de color propio desde abajo (solo intensidad, nunca se añade ni se quita).
  const under = new THREE.PointLight(col, o.locked ? 0.6 : 1.2, 3, 2);
  under.position.set(0, 0.25, 0.7);
  slot.add(under);
  carousel.add(slot);
  return { ...o, slot, avatar: null, ring, glow, spin: 0, spinVel: 0 };
});

// Carga de personajes y animaciones (reposo y celebración al pulsar Jugar).
const ready = (async () => {
  const idleClip = await loadClip("m_idle_neutral_01");
  const cheerListo = loadClip("m_cheer_01"); // la celebración baja en segundo plano
  await Promise.all(slots.map(async (s, i) => {
    const a = await loadAvatar(s.id);
    s.avatar = a;
    s.idle = bindClip(a, idleClip);
    s.idle.play();
    cheerListo.then((c) => { s.cheer = bindClip(a, c); s.cheer.setLoop(THREE.LoopOnce, 1); });
    a.mixer.update(i * 2.3); // desfase: no respiran a la vez
    s.slot.add(a.root);
  }));
  document.body.classList.add("loaded");
  window.__guardia?.listo();
})();

// ---------- Encuadre (vertical: personaje entero entre la cabecera y el nombre; apaisado: a la izquierda) ----------
// Alto del personaje en el mundo: de la peana (-0,06) a la punta del casco (~1,9), con un poco de aire.
const FIG_BAJO = -0.1, FIG_ALTO = 1.95;
function frame() {
  const W = innerWidth, H = innerHeight, portrait = W / H < 1;
  renderer.setSize(W, H);
  camera.aspect = W / H;
  const z = { cara: [0.42, 1.68], torso: [1.0, 1.3] }[params.get("zoom")]; // ?zoom=cara | ?zoom=torso
  let visH, lookY, fx, fy;
  if (z) { [visH, lookY] = z; fx = 0.5; fy = 0.5; }
  else if (portrait) {
    // Hueco libre medido en el DOM: bajo el título y sobre el nombre del oficio.
    const arriba = $(".top").getBoundingClientRect().bottom + 10;
    const abajo = $("#c-name").getBoundingClientRect().top - 12;
    const hueco = Math.max(abajo - arriba, H * 0.25);
    visH = ((FIG_ALTO - FIG_BAJO) * H) / hueco;
    lookY = (FIG_ALTO + FIG_BAJO) / 2;
    fx = 0.5; fy = (arriba + abajo) / 2 / H;
  } else { visH = 1.95 / 0.74; lookY = 0.95; fx = 0.36; fy = 0.55; }
  const dist = visH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  camera.position.set(0, lookY + 0.1, dist);
  camera.lookAt(0, lookY, 0);
  camera.setViewOffset(W, H, (0.5 - fx) * W, (0.5 - fy) * H, W, H);
  camera.updateProjectionMatrix();
  drawSkyline(portrait, fx, fy);
}
addEventListener("resize", frame);
// El hueco depende de la cabecera y de la hoja: se reencuadra si cambian (fuentes que llegan, texto de otro oficio).
new ResizeObserver(() => frame()).observe($("#sheet"));
document.fonts?.ready.then(frame);

// ---------- Selección ----------
let index = Math.max(0, OFICIOS.findIndex((o) => o.id === params.get("oficio")));

function select(i, instant = false) {
  index = (i + OFICIOS.length) % OFICIOS.length;
  const o = slots[index];
  document.documentElement.style.setProperty("--accent", o.color);
  $("#c-name").textContent = o.name;
  $("#c-text").textContent = o.text;
  $("#play").disabled = o.locked;
  $("#play").classList.toggle("flash", !o.locked);
  $("#play-label").textContent = o.locked ? "Próximamente" : "Jugar";
  $("#note").textContent = "";
  const from = carousel.position.x, to = -index * SPACING;
  if (instant) carousel.position.x = to;
  else tween(0.9, (e) => (carousel.position.x = from + (to - from) * e));
}

$("#prev").onclick = () => select(index - 1);
$("#next").onclick = () => select(index + 1);
addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") select(index - 1);
  if (e.key === "ArrowRight") select(index + 1);
  if (e.key === "w" || e.key === "W") toggleWire();
});
let saliendo = false;
$("#play").onclick = () => {
  const o = slots[index];
  if (o.locked || saliendo) return;
  saliendo = true;
  // Confirmación inmediata: botón en verde con brillo y sonido de validación; enseguida a la carga.
  musica.efecto("validar");
  $("#play").classList.remove("flash"); $("#play").classList.add("ok");
  $("#play-label").textContent = "¡Vamos!";
  // El clip de celebración dura 24 s: solo se usan los primeros segundos y se vuelve al reposo.
  if (o.cheer) { o.cheer.reset().play().crossFadeFrom(o.idle, 0.4, false); o.cheerLeft = 3.4; }
  // A la ciudad con el oficio elegido, con un fundido corto (se oye entero el sonido de validación).
  setTimeout(() => { document.body.style.transition = "opacity 0.35s"; document.body.style.opacity = "0"; }, 550);
  setTimeout(() => { location.href = `juego.html?oficio=${o.id}${params.has("hud") ? "&hud=1" : ""}`; }, 900);
};

// Arrastrar sobre el personaje lo gira (con inercia). Deslizar sobre la hoja cambia de oficio.
let drag = null;
$("#scene").addEventListener("pointerdown", (e) => { drag = { x: e.clientX, t: performance.now() }; });
addEventListener("pointermove", (e) => {
  if (!drag) return;
  const o = slots[index], dx = e.clientX - drag.x, now = performance.now();
  o.spin += dx * 0.012;
  o.spinVel = (dx * 0.012) / Math.max((now - drag.t) / 1000, 0.008);
  drag.x = e.clientX; drag.t = now;
});
addEventListener("pointerup", () => { drag = null; idleSince = clock.elapsedTime; });
let swipe = null;
$("#sheet").addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; swipe = e.clientX; });
$("#sheet").addEventListener("pointerup", (e) => {
  if (swipe === null) return;
  const dx = e.clientX - swipe; swipe = null;
  if (Math.abs(dx) > 40) select(index + (dx < 0 ? 1 : -1));
});

let wire = params.has("wire");
function toggleWire() {
  wire = !wire;
  scene.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.wireframe = wire; });
}
if (wire) { wire = false; toggleWire(); }

// ---------- Fondo: skyline nocturno desenfocado (2D, se dibuja una vez por tamaño) ----------
function drawSkyline(portrait, fx, fy) {
  const c = $("#skyline"), dpr = Math.min(devicePixelRatio, 1.5);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext("2d"), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const horizon = H * (fy + (portrait ? 0.22 : 0.33));
  let rnd = 7;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (const [depth, alpha] of [[0.55, 0.5], [0.8, 0.85]]) {
    let x = -20;
    while (x < W) {
      const bw = (30 + rand() * 70) * dpr * depth * (portrait ? 0.8 : 1.2);
      const bh = (80 + rand() * 260) * dpr * depth * (portrait ? 1.3 : 1.1);
      g.fillStyle = `rgba(${12 + depth * 8}, ${24 + depth * 14}, ${60 + depth * 20}, ${alpha})`;
      g.fillRect(x, horizon - bh, bw, bh);
      for (let wy = horizon - bh + 8 * dpr; wy < horizon - 6 * dpr; wy += 9 * dpr * depth + 4)
        for (let wx = x + 5 * dpr; wx < x + bw - 6 * dpr; wx += 8 * dpr * depth + 3)
          if (rand() < 0.22) {
            const k = rand();
            g.fillStyle = k < 0.65 ? "rgba(255,214,140,0.75)" : k < 0.85 ? "rgba(237,205,69,0.8)" : "rgba(92,199,172,0.8)";
            g.fillRect(wx, wy, 2.4 * dpr * depth, 3 * dpr * depth);
          }
      x += bw + rand() * 10 * dpr;
    }
  }
  // Suelo oscuro bajo el horizonte.
  const fl = g.createLinearGradient(0, horizon, 0, H);
  fl.addColorStop(0, "#0b1634"); fl.addColorStop(1, "#060e28");
  g.fillStyle = fl; g.fillRect(0, horizon, W, H - horizon);
  // Bokeh.
  for (let i = 0; i < 26; i++) {
    const bx = rand() * W, by = horizon - rand() * H * 0.35, br = (6 + rand() * 22) * dpr;
    const grd = g.createRadialGradient(bx, by, 0, bx, by, br);
    const col = rand() < 0.6 ? "255,210,140" : rand() < 0.5 ? "92,199,172" : "111,157,255";
    grd.addColorStop(0, `rgba(${col},0.35)`); grd.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grd; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  }
}

function radialTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.4, "rgba(255,255,255,0.35)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- «Pruébalo en el móvil» ----------
// Si el juego se abre en localhost, scripts/jugar.ps1 habrá dejado la IP del PC en /lan.json:
// se enseña un QR con la misma pantalla para escanearlo con el móvil (misma wifi).
async function showPhoneQr() {
  if (!["localhost", "127.0.0.1"].includes(location.hostname) || !window.qrcode) return;
  try {
    const r = await fetch("/lan.json", { cache: "no-store" });
    if (!r.ok) return;
    const { base } = await r.json();
    const url = new URL(location.pathname.replace(/^\//, "") + location.search, base).href;
    const qr = window.qrcode(0, "M");
    qr.addData(url); qr.make();
    $("#movil-qr").innerHTML = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
    $("#movil-url").textContent = url;
    $("#movil").hidden = false;
    $("#movil-cerrar").onclick = () => ($("#movil").hidden = true);
  } catch { /* sin lan.json: nada que enseñar */ }
}
void showPhoneQr();

// ---------- Bucle ----------
const hud = new PerfHud(renderer, $("#hud"));
void ready.then(() => (hud.extra = slots.map((s) => `${s.id} ${s.avatar.tris.toLocaleString("es-ES")} tris`).join("\n")));
// HUD visible en el stand (apaisado) o con ?hud=1; en el móvil tapa el título.
if (params.get("hud") === "0" || (innerWidth < innerHeight && params.get("hud") !== "1")) $("#hud").classList.add("off");
window.__game = { slots, hud, select, ready, get index() { return index; } };

frame();
select(index, true);
void ready.then(() => renderer.compile(scene, camera));
const clock = new THREE.Clock();
let idleSince = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  updateTweens(dt);
  slots.forEach((s, i) => {
    // Inercia del giro y vuelta suave de frente tras unos segundos sin tocar.
    if (!drag || i !== index) {
      s.spin += s.spinVel * dt;
      s.spinVel *= Math.exp(-dt * 3.5);
      if (t - idleSince > 4 && Math.abs(s.spinVel) < 0.05) {
        const target = Math.round(s.spin / (Math.PI * 2)) * Math.PI * 2;
        s.spin += (target - s.spin) * (1 - Math.exp(-dt * 1.2));
      }
    }
    if (s.avatar) {
      s.avatar.root.rotation.y = s.spin;
      if (s.cheerLeft > 0 && (s.cheerLeft -= dt) <= 0) s.idle.reset().play().crossFadeFrom(s.cheer, 0.7, false);
      s.avatar.mixer.update(dt);
    }
    const on = i === index ? 1 : 0.35;
    s.ring.material.opacity += (on - s.ring.material.opacity) * (1 - Math.exp(-dt * 4));
    s.glow.material.opacity = 0.55 * s.ring.material.opacity;
  });
  renderer.render(scene, camera);
  hud.frame(dt);
});

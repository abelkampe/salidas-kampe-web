// Construcción de la ciudad estática: suelo, aceras, edificios, marcas viales, rotonda y parques.
//
// Rendimiento: toda la geometría estática se fusiona por material (unas 10 draw calls para toda la
// ciudad). Las texturas fotográficas (ambientCG, CC0) se repiten en coordenadas de mundo o de fachada
// en metros, así las ventanas siempre tienen el mismo tamaño. El tono de cada edificio varía con color
// de vértice, sin multiplicar materiales.
import * as THREE from "../../vendor/three.module.js";
import {
  NODOS, PASO, X0, CALZADA, BORDE, BORDILLO, ROTONDA_R, ISLETA_R,
  nodo, esRotonda, barrio, poligonoManzana, rng, SITIOS, BASE_KAMPE, RIO, AGUA_Y,
} from "./layout.js?v=c9be13e-2612041823";

// ---------- Texturas ----------
const texLoader = new THREE.TextureLoader();
const cache = new Map();
function tex(path, { srgb = false, repeat = true } = {}) {
  if (cache.has(path)) return cache.get(path);
  const t = texLoader.load(path);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(path, t);
  return t;
}
// Detalle de cerca: vuelve a leer el mapa de normales a más frecuencia y lo mezcla según la distancia
// a la cámara (aparece poco a poco entre 30 y 6 m). Sin texturas nuevas ni cambios bruscos de nivel.
function conDetalle(mat, escala = 5, fuerza = 0.9) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("mapN.xy *= normalScale;", `
      float fDet = smoothstep(30.0, 6.0, length(vViewPosition));
      vec3 detN = texture2D(normalMap, vNormalMapUv * ${escala.toFixed(1)}).xyz * 2.0 - 1.0;
      mapN = normalize(vec3(mapN.xy + detN.xy * fDet * ${fuerza.toFixed(2)}, mapN.z));
      mapN.xy *= normalScale;`);
  };
  mat.customProgramCacheKey = () => "detalle" + escala;
  return mat;
}

const set = (name, extra = {}) => ({
  map: tex(`assets/tex/${name}/color.jpg`, { srgb: true }),
  normalMap: tex(`assets/tex/${name}/normal.jpg`),
  ...extra,
});

// Tamaño real (m) que cubre una repetición de cada textura de fachada, y altura de planta.
export const FACHADAS = {
  ladrillo: { w: 18, h: 18, planta: 3 },
  ladrillo2: { w: 21, h: 21, planta: 3 },
  oficinas: { w: 28, h: 28, planta: 3.5 },
  cristal: { w: 24, h: 24, planta: 3 },
  chapa: { w: 3, h: 3, planta: 3 },
  // Fachadas generadas con Gemini y recortadas a su periodo real (ventana y planta) para que encajen.
  // base: fracción de la altura de la imagen (desde abajo) justo encima de la barandilla de un balcón; pared:
  // color liso de esa fachada. En las casas, la imagen empieza ahí sobre un paño liso: ventanas con antepecho.
  blanca: { w: 10.96, h: 6.2, planta: 3.1, base: 0.456, pared: [0.95, 0.95, 0.94] },
  ocre: { w: 13.32, h: 6.2, planta: 3.1, base: 0.434, pared: [0.9, 0.66, 0.36] },
  moderna: { w: 17.64, h: 9.3, planta: 3.1 },
  hormigon2: { w: 18, h: 18, planta: 3 },
  revoco: { w: 4, h: 4, planta: 3 },
  tejas: { w: 3, h: 3, planta: 3 },
  piedra: { w: 3, h: 3, planta: 3 },
  hormigon: { w: 12, h: 6, planta: 3 },
};

export function crearMateriales() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    asfalto: conDetalle(std({ ...set("asfalto"), roughnessMap: tex("assets/tex/asfalto/roughness.jpg"), aoMap: tex("assets/tex/asfalto/ao.jpg"), aoMapIntensity: 0.6, color: 0xffffff })),
    acera: std({ ...set("acera"), roughnessMap: tex("assets/tex/acera/roughness.jpg"), aoMap: tex("assets/tex/acera/ao.jpg"), aoMapIntensity: 0.7, color: 0xf2f0ec, normalScale: new THREE.Vector2(0.7, 0.7) }),
    baldosa: std({ ...set("plaza"), roughnessMap: tex("assets/tex/plaza/roughness.jpg"), color: 0xe6ddd0 }),
    chapa: std({ ...set("chapa"), roughnessMap: tex("assets/tex/chapa/roughness.jpg"), metalnessMap: tex("assets/tex/chapa/metalness.jpg"), metalness: 1, vertexColors: true }),
    tejado: std({ ...set("hormigon"), roughness: 0.95, vertexColors: true, color: 0x8d8a85 }),
    ladrillo: std({ ...set("ladrillo"), roughness: 0.85, vertexColors: true }),
    ladrillo2: std({ ...set("ladrillo2"), roughness: 0.85, vertexColors: true }),
    oficinas: std({ ...set("oficinas"), roughness: 0.4, metalness: 0.2, vertexColors: true }),
    cristal: std({ ...set("cristal"), roughness: 0.12, metalness: 0.65, vertexColors: true }),
    hormigon: std({ ...set("hormigon"), roughness: 0.9, vertexColors: true }),
    blanca: std({ map: tex("assets/tex/blanca/color.jpg", { srgb: true }), roughness: 0.8, vertexColors: true }),
    ocre: std({ map: tex("assets/tex/ocre/color.jpg", { srgb: true }), roughness: 0.85, vertexColors: true }),
    moderna: std({ map: tex("assets/tex/moderna/color.jpg", { srgb: true }), roughness: 0.5, metalness: 0.1, vertexColors: true }),
    hormigon2: std({ ...set("hormigon2"), roughness: 0.7, vertexColors: true }),
    revoco: std({ ...set("revoco"), roughness: 0.9, vertexColors: true }),
    tejas: std({ ...set("tejas"), roughness: 0.8, vertexColors: true }),
    piedra: std({ ...set("piedra"), roughness: 0.9, vertexColors: true }),
    agua: std({ color: 0x1d3a40, roughness: 0.1, metalness: 0.1, normalMap: normalesAgua(), normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.2 }),
    marcas: marcasViales(),
    pintura: std({ color: 0xffffff, roughness: 0.6, vertexColors: true }), // bandas de color, puertas
    cesped: std({ map: tex("assets/tex/follaje/color.jpg", { srgb: true }), color: 0x9fb27a, roughness: 1 }),
    // Césped corto de los jardines de las casas (la foto de follaje, de cerca, parecía un seto).
    hierba: std({ map: texHierba(), roughness: 1 }),
  };
}

// Césped: briznas cortas de varios verdes sobre un fondo verde, dibujado una vez (repetible).
function texHierba() {
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d");
  g.fillStyle = "#5f8a3a"; g.fillRect(0, 0, N, N);
  const r = rng(5);
  for (let k = 0; k < 2600; k++) {
    const x = r() * N, y = r() * N, l = 3 + r() * 5, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
    const v = r();
    g.strokeStyle = v < 0.4 ? "#4c7530" : v < 0.8 ? "#73a046" : "#8fbb58";
    g.lineWidth = 1 + r();
    for (const [dx, dy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// Marcas viales (líneas y pasos de cebra). Desde lejos son de 1-2 píxeles de ancho y «bailan» al mover la
// cámara (aliasing: parecía un parpadeo en las calles). Se funden con el asfalto según la distancia: nítidas
// de cerca y al conducir, suaves desde la vista del mapa.
function marcasViales() {
  const m = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.7 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.07, 0.075), 0.95 * smoothstep(100.0, 340.0, length(vViewPosition)));`);
  };
  m.customProgramCacheKey = () => "marcas-viales";
  return m;
}

// Mapa de normales del agua: suma de ondas que encajan en el borde (repetible), hecho una vez al cargar.
function normalesAgua() {
  const N = 256, d = new Uint8Array(N * N * 4);
  const ondas = [[3, 1, 0.9], [-2, 4, 0.6], [5, -3, 0.4], [1, 7, 0.3], [-7, -2, 0.25]];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let dx = 0, dy = 0;
      for (const [kx, ky, a] of ondas) {
        const f = ((kx * x + ky * y) / N) * Math.PI * 2, c = Math.cos(f) * a;
        dx += c * kx * 0.12; dy += c * ky * 0.12;
      }
      const l = Math.hypot(dx, dy, 1), k = (y * N + x) * 4;
      d[k] = (-dx / l * 0.5 + 0.5) * 255; d[k + 1] = (-dy / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l * 0.5 + 0.5) * 255; d[k + 3] = 255;
    }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 14, 1 / 14);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---------- Constructor de geometría (acumula triángulos por material y luego fusiona) ----------
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; }
  tri(a, b, c, na, uva, uvb, uvc, col) {
    this.p.push(...a, ...b, ...c);
    this.n.push(...na, ...na, ...na);
    this.uv.push(...uva, ...uvb, ...uvc);
    for (let k = 0; k < 3; k++) this.c.push(col.r, col.g, col.b);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const WHITE = new THREE.Color(1, 1, 1);
const centroide = (poly) => poly.reduce((s, [x, z]) => [s[0] + x / poly.length, s[1] + z / poly.length], [0, 0]);

// Pared vertical de a→b (puntos [x,z]) entre y0 e y1, mirando hacia fuera de `centro`.
// yTex: altura a la que empieza la textura (por defecto el suelo).
function pared(geo, a, b, y0, y1, centro, fach, col, uOff = 0, haciaDentro = false, yTex = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  if (len < 0.01) return;
  let nx = dz / len, nz = -dx / len;
  const mx = (a[0] + b[0]) / 2 - centro[0], mz = (a[1] + b[1]) / 2 - centro[1];
  if ((nx * mx + nz * mz < 0) !== haciaDentro) { nx = -nx; nz = -nz; [a, b] = [b, a]; }
  const u0 = uOff / fach.w, u1 = (uOff + len) / fach.w, v0 = (y0 - yTex) / fach.h, v1 = (y1 - yTex) / fach.h;
  const A0 = [a[0], y0, a[1]], B0 = [b[0], y0, b[1]], B1 = [b[0], y1, b[1]], A1 = [a[0], y1, a[1]];
  const n = [nx, 0, nz];
  // El orden a→b con la normal hacia fuera da caras en sentido antihorario vistas desde fuera.
  geo.tri(A0, A1, B1, n, [u1, v0], [u1, v1], [u0, v1], col);
  geo.tri(A0, B1, B0, n, [u1, v0], [u0, v1], [u0, v0], col);
}

// Polígono horizontal convexo (abanico) a altura y; UV en metros / escala.
function tapa(geo, poly, y, escala, col, arriba = true) {
  const n = arriba ? [0, 1, 0] : [0, -1, 0];
  const P = poly.map(([x, z]) => [x, y, z]);
  const U = poly.map(([x, z]) => [x / escala, z / escala]);
  // Orden: comprobamos la normal del primer triángulo y lo invertimos si hace falta.
  const e1 = [P[1][0] - P[0][0], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][2] - P[0][2]];
  const ny = e1[1] * e2[0] - e1[0] * e2[1]; // componente y de e1×e2
  const flip = (ny > 0) !== arriba;
  for (let k = 1; k < P.length - 1; k++) {
    if (flip) geo.tri(P[0], P[k + 1], P[k], n, U[0], U[k + 1], U[k], col);
    else geo.tri(P[0], P[k], P[k + 1], n, U[0], U[k], U[k + 1], col);
  }
}

// Prisma: edificio de planta convexa `poly`, altura h, fachada `mat`.
function prisma(G, poly, h, mat, col, r, { y0 = 0 } = {}) {
  const c = centroide(poly);
  const geo = G[mat], fach = FACHADAS[mat];
  let u = Math.floor(r() * 8) * (fach.w / 8); // desplaza el patrón de ventanas entre edificios
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    pared(geo, a, b, y0, y0 + h, c, fach, col, u);
    u += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  // Pretil de 0,9 m alrededor de la cubierta (cara exterior e interior) y tejado de hormigón.
  const dentro = encoger(poly, 0.3);
  const gris = new THREE.Color(0.95, 0.94, 0.92);
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    pared(G.tejado, a, b, y0 + h, y0 + h + 0.9, c, FACHADAS.hormigon, gris);
    pared(G.tejado, dentro[k], dentro[(k + 1) % poly.length], y0 + h, y0 + h + 0.9, c, FACHADAS.hormigon, gris.clone().multiplyScalar(0.8), 0, true);
  }
  tapa(G.tejado, poly, y0 + h + 0.9, 6, gris);
  tapa(G.tejado, dentro, y0 + h + 0.92, 6, gris.clone().multiplyScalar(0.62));
  tapa(G.tejado, dentro, y0 + h + 0.05, 6, col.clone().multiplyScalar(0.72));
  return { poly, interior: dentro, h, top: y0 + h, centro: c, mat };
}

// Polígono convexo encogido d metros hacia su centro (aprox.: desplaza cada vértice hacia el centroide).
function encoger(poly, d) {
  const c = centroide(poly);
  return poly.map(([x, z]) => {
    const dx = c[0] - x, dz = c[1] - z, l = Math.hypot(dx, dz) || 1;
    return [x + (dx / l) * d * 1.3, z + (dz / l) * d * 1.3];
  });
}

// Recorta un polígono convexo: se queda con la parte z <= zc (abajo = false) o z >= zc (abajo = true).
function recortarZ(poly, zc, abajo) {
  const dentro = ([, z]) => (abajo ? z >= zc : z <= zc);
  const res = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    if (dentro(a)) res.push(a);
    if (dentro(a) !== dentro(b)) { const t = (zc - a[1]) / (b[1] - a[1]); res.push([a[0] + (b[0] - a[0]) * t, zc]); }
  }
  return res;
}

// Casa de dos plantas con tejado a dos aguas. Centro (cx, cz), ancho w a lo largo de la fachada,
// fondo d; n = normal de la fachada principal (hacia la calle).
const ZOCALO = new THREE.Color(0.78, 0.74, 0.68);
function casa(G, cx, cz, w, d, n, fach, col, colTejas, r) {
  const [nx, nz] = n, ux = -nz, uz = nx;
  const P = (a, b) => [cx + ux * a + nx * b, cz + uz * a + nz * b];
  // Zócalo de piedra (hasta 0,55 m) y paño liso pintado del color de la fachada (hasta 1,35 m); encima, la
  // foto de fachada desde la barandilla de un balcón. Así ninguna ventana baja hasta el suelo.
  const Z = 0.55, Z2 = 1.35, h = 6.6;
  const F = FACHADAS[fach], colPano = new THREE.Color(...F.pared).multiply(col);
  const poly = [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)];
  const c = [cx, cz];
  let u = Math.floor(r() * 4) * 2.5;
  for (let k = 0; k < 4; k++) {
    const a = poly[k], b = poly[(k + 1) % 4];
    pared(G[fach], a, b, Z2, h, c, F, col, u, false, Z2 - F.base * F.h);
    pared(G.pintura, a, b, Z, Z2, c, { w: 1, h: 1 }, colPano, u);
    pared(G.piedra, a, b, 0, Z, c, FACHADAS.piedra, ZOCALO, u);
    u += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  // Hastiales (triángulos de los lados) en revoco del mismo tono.
  const cum = h + (d / 2) * Math.tan(Math.PI / 6);
  const rv = FACHADAS.revoco, gv = G.revoco;
  for (const s of [-1, 1]) {
    const a = P((s * w) / 2, d / 2), b = P((s * w) / 2, -d / 2), m = P((s * w) / 2, 0);
    const nn = [ux * s, 0, uz * s];
    const A = [a[0], h, a[1]], B = [b[0], h, b[1]], M = [m[0], cum, m[1]];
    const ua = [0, h / rv.h], ub = [d / rv.w, h / rv.h], um = [d / 2 / rv.w, cum / rv.h];
    // Orden antihorario visto desde fuera.
    // (B-A)x(M-A) con B-A horizontal: x = -(B-A).z·dy, z = (B-A).x·dy.
    const dy = M[1] - A[1], cx_ = -(B[2] - A[2]) * dy, cz_ = (B[0] - A[0]) * dy;
    if (cx_ * nn[0] + cz_ * nn[2] > 0) gv.tri(A, B, M, nn, ua, ub, um, col);
    else gv.tri(A, M, B, nn, ua, um, ub, col);
  }
  // Faldones de teja con vuelo.
  const vu = w / 2 + 0.5, vd = d / 2 + 0.6, yb = h - 0.6 * Math.tan(Math.PI / 6);
  const tj = FACHADAS.tejas, gt = G.tejas;
  const largo = Math.hypot(vd, cum - yb);
  const sl = Math.sin(Math.PI / 6), cl = Math.cos(Math.PI / 6);
  for (const s of [1, -1]) {
    const e0 = P(-vu, s * vd), e1 = P(vu, s * vd), r0 = P(-vu, 0), r1 = P(vu, 0);
    const E0 = [e0[0], yb, e0[1]], E1 = [e1[0], yb, e1[1]], R0 = [r0[0], cum, r0[1]], R1 = [r1[0], cum, r1[1]];
    const nn = [nx * s * sl, cl, nz * s * sl];
    const U1 = (2 * vu) / tj.w, V1 = largo / tj.h;
    // (E1-E0)x(R1-E0): si apunta hacia arriba, el orden ya es antihorario visto desde fuera.
    const ax = E1[0] - E0[0], az = E1[2] - E0[2], bx = R1[0] - E0[0], by = R1[1] - E0[1], bz = R1[2] - E0[2];
    const ny = az * bx - ax * bz;
    void by;
    if (ny > 0) { gt.tri(E0, E1, R1, nn, [0, 0], [U1, 0], [U1, V1], colTejas); gt.tri(E0, R1, R0, nn, [0, 0], [U1, V1], [0, V1], colTejas); }
    else { gt.tri(E0, R1, E1, nn, [0, 0], [U1, V1], [U1, 0], colTejas); gt.tri(E0, R0, R1, nn, [0, 0], [0, V1], [U1, V1], colTejas); }
  }
  return { poly, interior: poly, h, top: cum, centro: c, mat: fach, casa: true };
}

const tono = (r, base = 1, varia = 0.12) => {
  const v = base - varia / 2 + r() * varia;
  return new THREE.Color(v, v * (0.98 + r() * 0.04), v * (0.96 + r() * 0.06));
};

// ---------- Manzanas por barrio ----------
// Devuelve los edificios creados (para colocar misiones y objetos de cubierta).
function manzana(G, i, j, r, out) {
  const tipo = barrio(i, j);
  const exterior = poligonoManzana(i, j, BORDE); // fachada
  const edificios = [];

  if (tipo === "r" || tipo === "x") {
    // Bloque de Ensanche: 8 edificios alrededor de un patio, alturas variadas.
    // Cada manzana tiene un estilo de fachada; la variedad viene de manzana a manzana, de alturas y tonos.
    const patio = poligonoManzana(i, j, BORDE + 12, -4);
    const ESTILOS = ["ladrillo", "ladrillo2", "blanca", "ocre", "moderna"];
    const fach = ESTILOS[Math.floor(r() * ESTILOS.length)];
    for (let k = 0; k < 8; k++) {
      const a = exterior[k], b = exterior[(k + 1) % 8], c = patio[(k + 1) % 8], d = patio[k];
      const plantas = 4 + Math.floor(r() * 5);
      const f = fach; // un solo estilo por manzana: dos fachadas distintas en una esquina parecen un mismo edificio mal pintado
      const e = prisma(G, [a, b, c, d], plantas * FACHADAS[f].planta, f, tono(r, 1, 0.18), r);
      e.lado = ["n", "ne", "e", "se", "s", "so", "o", "no"][k];
      e.fachada = [a, b];
      edificios.push(e);
    }
    // Suelo del patio interior.
    tapa(G.tejado, patio, 0.2, 4, new THREE.Color(0.75, 0.75, 0.72));
  } else if (tipo === "c") {
    // Centro: una torre y plaza.
    const a = nodo(i, j), cx = a.x + PASO / 2, cz = a.z + PASO / 2;
    const w = 13 + r() * 4, d = 12 + r() * 4;
    const poly = [[cx - w, cz - d], [cx + w, cz - d], [cx + w, cz + d], [cx - w, cz + d]];
    const mat = ["cristal", "oficinas", "hormigon2"][Math.floor(r() * 3)];
    const e = prisma(G, poly, 30 + Math.floor(r() * 5) * 3.5, mat, tono(r, 1, 0.1), r);
    e.lado = "torre";
    edificios.push(e);
    out.plazas.push(poligonoManzana(i, j, CALZADA / 2 + 0.01));
  } else if (tipo === "h") {
    // Hospital: dos alas en L, fachada clara.
    const a = nodo(i, j), x0 = a.x + BORDE, z0 = a.z + BORDE, x1 = a.x + PASO - BORDE, z1 = a.z + PASO - BORDE;
    const blanco = new THREE.Color(1.25, 1.22, 1.15);
    edificios.push(Object.assign(prisma(G, [[x0 + 7, z0], [x1 - 7, z0], [x1, z0 + 7], [x1, z0 + 16], [x0, z0 + 16], [x0, z0 + 7]], 27, "oficinas", blanco, r), { lado: "n" }));
    edificios.push(Object.assign(prisma(G, [[x0, z0 + 16], [x0 + 16, z0 + 16], [x0 + 16, z1], [x0 + 7, z1], [x0, z1 - 7]], 18, "oficinas", blanco, r), { lado: "o" }));
    out.helipuertos.push({ x: (x0 + x1) / 2, y: 27.05, z: z0 + 8 });
    out.plazas.push(poligonoManzana(i, j, CALZADA / 2 + 0.01));
  } else if (tipo === "d" || tipo === "n" || tipo === "k") {
    // Naves: centro de datos, almacenes y la base de Kämpe.
    const a = nodo(i, j), x0 = a.x + BORDE + 2, z0 = a.z + BORDE + 2, x1 = a.x + PASO - BORDE - 2, z1 = a.z + PASO - BORDE - 2;
    const gris = tipo === "d" ? new THREE.Color(0.82, 0.86, 0.92) : tono(r, 0.95, 0.1);
    if (tipo === "k") {
      // Base: nave al fondo (oeste) y patio delante (este), con banda amarilla Kämpe.
      const poly = [[x0, z0 + 4], [x0 + 22, z0 + 4], [x0 + 22, z1 - 4], [x0, z1 - 4]];
      const e = prisma(G, poly, 9, "chapa", new THREE.Color(1, 1, 1), r);
      e.lado = "e";
      edificios.push(e);
      // Banda amarilla y portón azul marino en la fachada este.
      const fx = x0 + 22.02, c = [x0, (z0 + z1) / 2];
      pared(G.pintura, [fx, z0 + 4], [fx, z1 - 4], 7.25, 8.05, c, { w: 1, h: 1 }, new THREE.Color(0xedcd45));
      pared(G.chapa, [fx + 0.03, (z0 + z1) / 2 - 5], [fx + 0.03, (z0 + z1) / 2 + 5], 0, 5.2, c, { w: 3, h: 3 }, new THREE.Color(0.16, 0.24, 0.42));
      out.base = { x: fx, z: (z0 + z1) / 2 };
    } else {
      const poly = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      const e = prisma(G, poly, tipo === "d" ? 13 : 9 + r() * 3, "hormigon", gris, r);
      e.lado = tipo === "d" ? "datos" : "nave";
      edificios.push(e);
      if (tipo === "d") out.cpd = e;
    }
    out.plazas.push(poligonoManzana(i, j, CALZADA / 2 + 0.01));
  } else if (tipo === "p") {
    out.parques.push(poligonoManzana(i, j, CALZADA / 2 + 0.01));
  } else if (tipo === "u") {
    // Barrio de casas: dos por lado, con jardín delante y árboles en el huerto común del centro.
    const a = nodo(i, j), cx = a.x + PASO / 2, cz = a.z + PASO / 2, F = PASO / 2 - BORDE;
    out.jardines.push(poligonoManzana(i, j, BORDE - 0.5));
    const PINTURAS = [[1, 0.93, 0.86], [1, 0.86, 0.8], [0.95, 0.97, 1], [1, 0.95, 0.75], [0.9, 1, 0.9], [1, 1, 1]];
    for (const n of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      for (const o of [-7, 7]) {
        const ux = -n[1], uz = n[0], fondo = 7.5, ret = 4;
        const px = cx + n[0] * (F - ret - fondo / 2) + ux * o, pz = cz + n[1] * (F - ret - fondo / 2) + uz * o;
        const [rr, gg, bb] = PINTURAS[Math.floor(r() * PINTURAS.length)];
        const col = new THREE.Color(rr, gg, bb).multiplyScalar(0.95 + r() * 0.1);
        const tej = new THREE.Color(1, 0.9 + r() * 0.1, 0.85 + r() * 0.15).multiplyScalar(0.85 + r() * 0.2);
        const e = casa(G, px, pz, 8, fondo, n, r() < 0.7 ? "blanca" : "ocre", col, tej, r);
        e.lado = "casa";
        edificios.push(e);
        // Camino de losas desde la acera hasta la puerta (centro de la fachada).
        const f0 = F - ret - 0.05, f1 = PASO / 2 - (BORDE - 0.5) + 0.2, an = 0.8;
        const q = (a, b) => [cx + n[0] * b + ux * (o + a), cz + n[1] * b + uz * (o + a)];
        tapa(G.baldosa, [q(-an, f0), q(an, f0), q(an, f1), q(-an, f1)], BORDILLO + 0.03, 1.2, WHITE);
        out.accesos.push(q(0, f1));
      }
      // Un árbol por jardín delantero, en el hueco entre las dos casas (no tapa caminos ni puertas).
      out.arboles.push([cx + n[0] * 20.3, cz + n[1] * 20.3, 0.62]);
    }
    // Árboles en las cuatro esquinas del jardín y en el huerto común del centro.
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.arboles.push([cx + sx * 16.5, cz + sz * 16.5, 0.7]);
    for (const [dx, dz] of [[-5, -5], [5, 4], [-4, 6], [6, -6]]) out.arboles.push([cx + dx, cz + dz, 0.85]);
  } else if (tipo === "q") {
    // Plaza mayor: baldosa, fuente en el centro, quiosco y un anillo de árboles.
    const a = nodo(i, j), cx = a.x + PASO / 2, cz = a.z + PASO / 2;
    out.plazas.push(poligonoManzana(i, j, CALZADA / 2 + 0.01));
    out.fuentes.push({ x: cx, z: cz });
    out.quioscos.push({ x: cx + 12, z: cz + 12 });
    for (let k = 0; k < 14; k++) {
      const ang = ((k + 0.5) / 14) * Math.PI * 2;
      out.arboles.push([cx + Math.cos(ang) * 18, cz + Math.sin(ang) * 18, 0.95]);
    }
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
      out.bancos.push({ x: cx + Math.cos(ang) * 8, z: cz + Math.sin(ang) * 8, ry: -ang - Math.PI / 2 });
    }
  } else if (tipo === "w") {
    // Ribera: paseos a los dos lados del río con árboles y bancos mirando al agua.
    const a = nodo(i, j), x0 = a.x + BORDE + 6, x1 = a.x + PASO - BORDE - 6;
    for (let x = x0; x <= x1 + 0.1; x += 8.5) for (const s of [-1, 1]) out.arboles.push([x, s * (RIO + 4.5), 0.9]);
    for (let x = x0 + 4.25; x < x1; x += 17) for (const s of [-1, 1]) out.bancos.push({ x, z: s * (RIO + 1.8), ry: s > 0 ? Math.PI : 0 });
  }
  out.manzanas.set(`${i},${j}`, edificios);
  return edificios;
}

// Bloque de la ciudad lejana: una caja por manzana, con fachada y altura al azar y tejado gris.
function bloqueLejano(G, i, j, r) {
  const a = nodo(i, j), x0 = a.x + BORDE, z0 = a.z + BORDE, x1 = a.x + PASO - BORDE, z1 = a.z + PASO - BORDE;
  const ESTILOS = ["ladrillo", "ladrillo2", "blanca", "ocre", "moderna", "oficinas", "hormigon2"];
  const fach = ESTILOS[Math.floor(r() * ESTILOS.length)];
  const h = (4 + Math.floor(r() * 7)) * FACHADAS[fach].planta;
  const poly = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], c = [(x0 + x1) / 2, (z0 + z1) / 2], col = tono(r, 1, 0.15);
  let u = 0;
  for (let k = 0; k < 4; k++) {
    const p = poly[k], q = poly[(k + 1) % 4];
    pared(G[fach], p, q, 0, h, c, FACHADAS[fach], col, u);
    u += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  // Tejados variados (antes todos grises): teja, terracota, cálidos, pizarra y algún gris claro.
  const TEJADOS = [[1, 1, 1, "tejas"], [0.9, 0.85, 0.82, "tejas"], [0.78, 0.5, 0.38], [0.82, 0.74, 0.62], [0.42, 0.45, 0.5], [0.75, 0.75, 0.72], [0.62, 0.55, 0.5]];
  const tj = TEJADOS[Math.floor(r() * TEJADOS.length)];
  const colT = new THREE.Color(tj[0], tj[1], tj[2]).multiplyScalar(0.92 + r() * 0.16);
  tapa(tj[3] ? G.tejas : G.tejado, poly, h, tj[3] ? 4 : 6, colT);
  // Algunos con un cuerpo más alto retranqueado: la silueta no es plana.
  if (r() < 0.4) {
    const m = 0.28 + r() * 0.12, dx = (x1 - x0) * m, dz = (z1 - z0) * m;
    const p2 = [[x0 + dx, z0 + dz], [x1 - dx, z0 + dz], [x1 - dx, z1 - dz], [x0 + dx, z1 - dz]];
    const h2 = h + (2 + Math.floor(r() * 5)) * FACHADAS[fach].planta;
    let u2 = 0;
    for (let k = 0; k < 4; k++) {
      const p = p2[k], q = p2[(k + 1) % 4];
      pared(G[fach], p, q, h, h2, c, FACHADAS[fach], col, u2);
      u2 += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    tapa(G.tejado, p2, h2, 6, new THREE.Color(0.55 + r() * 0.25, 0.55 + r() * 0.2, 0.55 + r() * 0.15));
  }
}

// ---------- Marcas viales: línea discontinua central y pasos de cebra ----------
function marcas(geo) {
  const col = WHITE, n = [0, 1, 0], y = 0.02;
  const quad = (cx, cz, along, w, l) => {
    // rectángulo centrado en (cx, cz), largo l en dirección `along` ('x' o 'z'), ancho w
    const hx = along === "x" ? l / 2 : w / 2, hz = along === "x" ? w / 2 : l / 2;
    const a = [cx - hx, y, cz - hz], b = [cx + hx, y, cz - hz], c = [cx + hx, y, cz + hz], d = [cx - hx, y, cz + hz];
    geo.tri(a, c, b, n, [0, 0], [1, 1], [1, 0], col);
    geo.tri(a, d, c, n, [0, 0], [0, 1], [1, 1], col);
  };
  const clear = (i, j) => (esRotonda(i, j) ? ROTONDA_R + 3 : 12);
  for (let i = 0; i < NODOS; i++)
    for (let j = 0; j < NODOS; j++) {
      const p = nodo(i, j);
      for (const [di, dj, along] of [[1, 0, "x"], [0, 1, "z"]]) {
        if (i + di >= NODOS || j + dj >= NODOS) continue;
        const q = nodo(i + di, j + dj);
        const s0 = clear(i, j), s1 = PASO - clear(i + di, j + dj);
        // Discontinua: 3 m pintado, 4 m hueco.
        for (let s = s0 + 2; s + 3 < s1 - 2; s += 7) {
          const t = s + 1.5;
          if (along === "x") quad(p.x + t, p.z, "x", 0.15, 3);
          else quad(p.x, p.z + t, "z", 0.15, 3);
        }
        // Pasos de cebra en los dos extremos.
        for (const s of [s0 - 2, s1 + 2]) {
          for (let w = -CALZADA / 2 + 0.6; w < CALZADA / 2 - 0.4; w += 1.1) {
            if (along === "x") quad(p.x + s, p.z + w, "x", 0.55, 3);
            else quad(p.x + w, p.z + s, "z", 0.55, 3);
          }
        }
      }
    }
}

// ---------- Ciudad ----------
export function construirCiudad(scene, mats) {
  const r = rng(14122026);
  const G = {};
  for (const k of Object.keys(mats)) G[k] = new Geo();
  const out = {
    plazas: [], parques: [], jardines: [], helipuertos: [], manzanas: new Map(), base: null, cpd: null, accesos: [],
    arboles: [], fuentes: [], quioscos: [], bancos: [],
  };

  // Manzanas de la ciudad y tres anillos de relleno alrededor (afueras: bloques sencillos, sin árboles ni
  // tráfico) para que, con la cámara alejada, parezca una gran ciudad y no se vea el borde. El río sigue
  // por las afueras sin paseos (solo agua y muelles).
  const AFUERAS = 4;
  const enAfueras = (i, j) => i < -1 || j < -1 || i > NODOS - 1 || j > NODOS - 1;
  for (let i = -AFUERAS; i < NODOS + AFUERAS - 1; i++)
    for (let j = -AFUERAS; j < NODOS + AFUERAS - 1; j++) {
      if (i === NODOS - 1 && j === NODOS - 1) continue;
      if (enAfueras(i, j) && barrio(i, j) === "w") continue;
      manzana(G, i, j, r, out);
    }

  // Costa: la ciudad acaba en el mar por el norte y por el este (después de las afueras). El río desemboca
  // en él. Al sur y al oeste sigue la ciudad lejana.
  const xCosta = X0 + (NODOS + AFUERAS - 1) * PASO + BORDE, zCosta = X0 - AFUERAS * PASO - BORDE;
  out.costa = { x: xCosta, z: zCosta };

  // Ciudad lejana: más allá de las afueras, hasta donde se funde con la niebla, un bloque sencillo por
  // manzana (cuatro fachadas con textura y tejado, ~10 triángulos). Así, con la cámara alejada o en los
  // bordes del mapa, nunca se ve suelo vacío. Va en las mismas mallas por material: no añade draw calls.
  const LEJOS = 22;
  for (let i = -LEJOS; i < NODOS + LEJOS - 1; i++)
    for (let j = -LEJOS; j < NODOS + LEJOS - 1; j++) {
      if (i >= -AFUERAS && i < NODOS + AFUERAS - 1 && j >= -AFUERAS && j < NODOS + AFUERAS - 1) continue;
      if (barrio(i, j) === "w") continue; // el río sigue hasta el mar
      if (i >= NODOS + AFUERAS - 1 || j < -AFUERAS) continue; // al norte y al este, el mar
      bloqueLejano(G, i, j, r);
    }

  // Aceras: losas elevadas con bordillo, una por manzana.
  const acera = new Geo();
  for (let i = -AFUERAS; i < NODOS + AFUERAS - 1; i++)
    for (let j = -AFUERAS; j < NODOS + AFUERAS - 1; j++) {
      if (enAfueras(i, j) && barrio(i, j) === "w") continue;
      const entera = poligonoManzana(i, j, CALZADA / 2);
      // En la fila del río la acera se parte en dos paseos, uno en cada orilla.
      const trozos = barrio(i, j) === "w" ? [recortarZ(entera, -RIO, false), recortarZ(entera, RIO, true)] : [entera];
      for (const poly of trozos) {
        const c = centroide(poly);
        tapa(acera, poly, BORDILLO, 2.4, WHITE); // una repetición = 2,4 m: losas de 60 cm
        for (let k = 0; k < poly.length; k++) pared(acera, poly[k], poly[(k + 1) % poly.length], 0, BORDILLO, c, { w: 2.5, h: 2.5 }, WHITE);
      }
    }
  for (const p of out.jardines) tapa(G.hierba, p, BORDILLO + 0.01, 2.5, WHITE);
  for (const p of out.plazas) tapa(G.baldosa, p, BORDILLO + 0.01, 3, WHITE);
  for (const p of out.parques) tapa(G.cesped, p, BORDILLO + 0.01, 6, WHITE);

  marcas(G.marcas);

  // Rotondas: isleta de césped con bordillo.
  for (let i = 0; i < NODOS; i++)
    for (let j = 0; j < NODOS; j++) {
      if (!esRotonda(i, j)) continue;
      const p = nodo(i, j), poly = [];
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; poly.push([p.x + Math.cos(a) * ISLETA_R, p.z + Math.sin(a) * ISLETA_R]); }
      tapa(G.cesped, poly, 0.3, 6, WHITE);
      const c = [p.x, p.z];
      for (let k = 0; k < 24; k++) pared(acera, poly[k], poly[(k + 1) % 24], 0, 0.3, c, { w: 2, h: 2 }, WHITE);
      out.rotondas = (out.rotondas || []).concat([{ x: p.x, z: p.z }]);
    }

  // Suelo de asfalto bajo todo, menos el cauce del río.
  const ext = (NODOS + LEJOS + 2) * PASO;
  const suelo = new Geo();
  const { x: xC, z: zC } = out.costa;
  tapa(suelo, [[-ext, zC], [xC, zC], [xC, -RIO], [-ext, -RIO]], 0, 6, WHITE);
  tapa(suelo, [[-ext, RIO], [xC, RIO], [xC, ext], [-ext, ext]], 0, 6, WHITE);

  // ---------- Río: muros de los muelles, pretil, agua y un puente de piedra en cada calle ----------
  const pie = new THREE.Color(0.92, 0.9, 0.86), fondo = AGUA_Y - 0.6;
  const puentesX = Array.from({ length: NODOS }, (_, k) => X0 + k * PASO);
  for (const s of [-1, 1]) {
    const z = s * RIO;
    pared(G.piedra, [-ext, z], [xC, z], fondo, BORDILLO, [0, z + s], FACHADAS.piedra, pie); // muro, mira al agua
    // Pretil a lo largo del paseo, cortado donde arrancan los puentes.
    const cortes = [-ext, ...puentesX.flatMap((x) => [x - BORDE, x + BORDE]), xC];
    const zi = z + s * 0.45;
    for (let k = 0; k < cortes.length; k += 2) {
      const xa = cortes[k], xb = cortes[k + 1];
      pared(G.piedra, [xa, z], [xb, z], BORDILLO, 1.05, [0, z + s], FACHADAS.piedra, pie);
      pared(G.piedra, [xa, zi], [xb, zi], BORDILLO, 1.05, [0, z], FACHADAS.piedra, pie.clone().multiplyScalar(0.9));
      tapa(G.piedra, [[xa, z], [xb, z], [xb, zi], [xa, zi]], 1.05, 3, pie);
    }
  }
  const agua = new Geo();
  tapa(agua, [[-ext, -RIO], [xC, -RIO], [xC, RIO], [-ext, RIO]], AGUA_Y, 1, WHITE);
  // Mar: al este y al norte, hasta el horizonte (la misma agua que el río, con sus ondas).
  const mar = 3 * ext;
  tapa(agua, [[xC, -mar], [mar, -mar], [mar, mar], [xC, mar]], AGUA_Y, 1, WHITE);
  tapa(agua, [[-mar, -mar], [xC, -mar], [xC, zC], [-mar, zC]], AGUA_Y, 1, WHITE);
  // Muelle de piedra a lo largo de la costa (con hueco en la desembocadura del río) y paseo marítimo
  // con pretil: una franja de acera de 4 m junto al agua.
  const PASEO = 4;
  // pared(): la normal mira lejos de `centro` (tierra) → cara al mar; con haciaDentro, cara a tierra.
  const muelle = (a, b, interior, centro) => {
    pared(G.piedra, a, b, fondo, 1.05, centro, FACHADAS.piedra, pie);                      // muro + pretil, cara al mar
    pared(G.piedra, interior[0], interior[1], BORDILLO, 1.05, centro, FACHADAS.piedra, pie.clone().multiplyScalar(0.9), 0, true); // pretil, cara al paseo
    tapa(G.piedra, [a, b, interior[1], interior[0]], 1.05, 3, pie);                           // albardilla
  };
  for (const [z0, z1] of [[zC, -RIO], [RIO, ext]]) {
    const c = [xC - 10, (z0 + z1) / 2];
    muelle([xC, z0], [xC, z1], [[xC - 0.45, z0], [xC - 0.45, z1]], c);
    tapa(acera, [[xC - PASEO, z0], [xC, z0], [xC, z1], [xC - PASEO, z1]], BORDILLO, 2.4, WHITE);
  }
  muelle([-ext, zC], [xC, zC], [[-ext, zC + 0.45], [xC, zC + 0.45]], [0, zC + 10]);
  // Paseo marítimo junto a la ciudad: árboles, bancos mirando al mar y farolas.
  out.farolasPaseo = [];
  const zFin = X0 + (NODOS + AFUERAS - 1) * PASO, xIni = X0 - AFUERAS * PASO;
  for (let z = zC + 8, k = 0; z < zFin; z += 16, k++) {
    if (Math.abs(z) < RIO + 3) continue;
    out.arboles.push([xC - 1.7, z, 0.85]);
    if (k % 2 === 0) out.bancos.push({ x: xC - 0.9, z: z + 8, ry: -Math.PI / 2 });
    else out.farolasPaseo.push([xC - 0.8, z + 8, -1, 0]);
  }
  for (let x = xIni + 8, k = 0; x < xC - 4; x += 16, k++) {
    if ([40, 110, 180].some((p) => Math.abs(x - p) < 4)) continue; // arranque de los pantalanes
    out.arboles.push([x, zC + 1.7, 0.85]);
    if (k % 2 === 0) out.bancos.push({ x: x + 8, z: zC + 0.9, ry: Math.PI });
    else out.farolasPaseo.push([x + 8, zC + 0.8, 0, 1]);
  }
  tapa(acera, [[-ext, zC], [xC, zC], [xC, zC + PASEO], [-ext, zC + PASEO]], BORDILLO, 2.4, WHITE);
  for (const x of puentesX) {
    // Tablero: calzada a nivel de la calle, aceras con bordillo y pretiles.
    tapa(suelo, [[x - CALZADA / 2, -RIO], [x + CALZADA / 2, -RIO], [x + CALZADA / 2, RIO], [x - CALZADA / 2, RIO]], 0, 6, WHITE);
    for (const s of [-1, 1]) {
      const xi = x + (s * CALZADA) / 2, xe = x + s * BORDE, xp = xe - s * 0.4;
      const lo = Math.min(xi, xe), hi = Math.max(xi, xe);
      tapa(acera, [[lo, -RIO], [hi, -RIO], [hi, RIO], [lo, RIO]], BORDILLO, 2.4, WHITE);
      pared(acera, [xi, -RIO], [xi, RIO], 0, BORDILLO, [xe, 0], { w: 2.5, h: 2.5 }, WHITE);
      pared(G.piedra, [xe, -RIO], [xe, RIO], -1.4, 1.15, [x, 0], FACHADAS.piedra, pie);
      pared(G.piedra, [xp, -RIO], [xp, RIO], BORDILLO, 1.15, [xe + s * 100, 0], FACHADAS.piedra, pie.clone().multiplyScalar(0.9));
      const pl = Math.min(xp, xe), ph = Math.max(xp, xe);
      tapa(G.piedra, [[pl, -RIO], [ph, -RIO], [ph, RIO], [pl, RIO]], 1.15, 3, pie);
    }
    tapa(G.piedra, [[x - BORDE, -RIO], [x + BORDE, -RIO], [x + BORDE, RIO], [x - BORDE, RIO]], -1.4, 3, pie.clone().multiplyScalar(0.7), false);
    // Dos pilas con tajamar.
    for (const zc of [-5, 5]) {
      const pila = [[x - 6, zc - 1.2], [x + 6, zc - 1.2], [x + 7.5, zc], [x + 6, zc + 1.2], [x - 6, zc + 1.2], [x - 7.5, zc]];
      for (let k = 0; k < pila.length; k++) pared(G.piedra, pila[k], pila[(k + 1) % pila.length], fondo, -1.4, [x, zc], FACHADAS.piedra, pie.clone().multiplyScalar(0.8));
    }
  }

  const group = new THREE.Group();
  group.name = "ciudad";
  const add = (geo, mat, { cast = false, receive = true } = {}) => {
    if (!geo.p.length) return;
    const m = new THREE.Mesh(geo.build(), mat);
    m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  };
  add(suelo, mats.asfalto);
  add(acera, mats.acera);
  for (const k of ["ladrillo", "ladrillo2", "oficinas", "cristal", "hormigon", "chapa", "tejado", "pintura", "blanca", "ocre", "moderna", "hormigon2", "revoco", "tejas", "piedra"]) add(G[k], mats[k], { cast: true });
  const mallaAgua = add(agua, mats.agua);
  mallaAgua.matrixAutoUpdate = true; // sube y baja con la marea
  for (const k of ["baldosa", "cesped", "hierba", "marcas"]) add(G[k], mats[k]);
  scene.add(group);

  out.edificios = [...out.manzanas.values()].flat();
  // El agua se mueve: desplazamos su mapa de normales (sin crear nada por frame).
  const nAgua = mats.agua.normalMap;
  // El río corre hacia el mar (este) a ~0,5 m/s y toda el agua sube y baja suave (marea y oleaje lento):
  // contra los muelles se nota. Solo se mueven el mapa de normales y la altura de una malla.
  let tAgua = 0;
  const res = { marea: 0 };
  const update = (dt) => {
    tAgua += dt;
    nAgua.offset.x -= dt * 0.035; nAgua.offset.y += dt * 0.008 * Math.sin(tAgua * 0.3);
    res.marea = 0.22 * Math.sin(tAgua * 0.45) + 0.06 * Math.sin(tAgua * 1.3);
    mallaAgua.position.y = res.marea;
  };
  return Object.assign(res, { group, ...out, update, sitios: localizarSitios(out) });
}

// ---------- Sitios de misión: edificio, punto del marcador, puerta y aparcamiento ----------
function localizarSitios(out) {
  const res = {};
  const ladoNormal = { n: [0, -1], s: [0, 1], e: [1, 0], o: [-1, 0] };
  const buscar = ([i, j], lado) => {
    const eds = out.manzanas.get(`${i},${j}`) || [];
    return eds.find((e) => e.lado === lado) || eds[0];
  };
  for (const [id, s] of Object.entries(SITIOS)) {
    const e = buscar(s.manzana, s.lado);
    const [nx, nz] = ladoNormal[s.lado] || [0, 1];
    const a = nodo(s.manzana[0], s.manzana[1]);
    const cx = a.x + PASO / 2, cz = a.z + PASO / 2;
    // Puerta: en la fachada del lado indicado, a pie de acera (en las naves, pegada a la pared).
    const fondo = PASO / 2 - BORDE - (s.tipo === "nave" ? 2 : 0);
    const puerta = { x: cx + nx * fondo, z: cz + nz * fondo };
    res[id] = {
      id, tipo: s.tipo, edificio: e,
      marcador: new THREE.Vector3(e.centro[0], e.top + 3, e.centro[1]), // la punta de la chincheta, sobre el tejado
      azotea: new THREE.Vector3(e.centro[0], e.top, e.centro[1]),
      puerta, normal: [nx, nz],
    };
    if (s.tipo === "casa") {
      // La casa de ese lado más al este (deja a su oeste el hueco entre casas, donde va la instalación).
      const casas = (out.manzanas.get(`${s.manzana[0]},${s.manzana[1]}`) || []).filter((x) => x.casa && ((x.centro[0] - cx) * nx + (x.centro[1] - cz) * nz) > 12);
      const c = casas.sort((a, b) => b.centro[0] - a.centro[0])[0] || e;
      res[id].edificio = c;
      res[id].puerta = { x: c.centro[0] + nx * 3.75, z: c.centro[1] + nz * 3.75 };
      res[id].marcador = new THREE.Vector3(c.centro[0], c.top + 3, c.centro[1]);
    }
    if (s.tipo === "patio") {
      // Patio interior del bloque: el aviso flota sobre el centro, por encima del edificio más alto.
      const alto = Math.max(...(out.manzanas.get(`${s.manzana[0]},${s.manzana[1]}`) || [e]).map((x) => x.top));
      res[id].patio = { x: cx, z: cz };
      res[id].marcador = new THREE.Vector3(cx, alto + 3, cz);
    }
  }
  const b = BASE_KAMPE.manzana;
  res.base = { id: "base", puerta: out.base, edificio: buscar(b, BASE_KAMPE.lado) };
  return res;
}

export const LIMITES = { min: X0 - PASO / 2, max: X0 + (NODOS - 1) * PASO + PASO / 2 };

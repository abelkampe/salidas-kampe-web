// Detalle urbano: árboles, farolas, cubiertas (casetones, aires acondicionados, depósitos) y terrazas.
//
// Todo va en InstancedMesh: cientos de piezas en una draw call por tipo. Las matrices se calculan una
// vez (son estáticas). Desde la cámara cenital estas piezas se ven pequeñas, así que se usan formas
// sencillas con buen material. Los modelos de Poly Haven (más pesados) se reservan para lo que la
// cámara ve de cerca: la terraza del bar y los sitios de misión.
import * as THREE from "../../vendor/three.module.js";
import { GLTFLoader } from "../../vendor/addons/loaders/GLTFLoader.js";
import { NODOS, PASO, CALZADA, BORDILLO, RIO, AGUA_Y, nodo, esRotonda, rng } from "./layout.js?v=c9be13e-2612041823";

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

class Lote {
  constructor(geo, mat, max, { cast = true, receive = true } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.castShadow = cast; this.mesh.receiveShadow = receive;
    this.n = 0;
  }
  add(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, color) {
    if (this.n >= this.mesh.count) return;
    Q.setFromAxisAngle(UP, ry); P.set(x, y, z); S.set(sx, sy, sz);
    M.compose(P, Q, S);
    this.mesh.setMatrixAt(this.n, M);
    if (color) this.mesh.setColorAt(this.n, color);
    this.n++;
  }
  fin() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    this.mesh.matrixAutoUpdate = false;
    return this.mesh;
  }
}

export function construirDetalles(scene, ciudad, texFollaje, despejar = [], arbolesExtra = []) {
  const r = rng(77);
  const g = new THREE.Group(); g.name = "detalles";
  const std = (o) => new THREE.MeshStandardMaterial(o);

  // ---------- Árboles: tarjetas cruzadas con foto real recortada (técnica habitual en juegos) ----------
  // Tres planos verticales a 60° con la foto lateral del árbol (con transparencia) y un plano horizontal
  // con la copa vista desde arriba. 8 triángulos por árbol; de lado y desde arriba se ve un árbol de verdad.
  void texFollaje;
  const texArbol = new THREE.TextureLoader().load("assets/tex/arbol/arbol.png");
  texArbol.colorSpace = THREE.SRGBColorSpace; texArbol.anisotropy = 4;
  const matArbol = std({ map: texArbol, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 });
  // Si un árbol queda a menos de 9 m de la cámara se desvanece (trama): nunca tapa un plano cercano.
  matArbol.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", `#include <alphatest_fragment>
      float dCam = length(vViewPosition);
      if (dCam < 9.0) {
        float umbral = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (umbral > smoothstep(5.0, 9.0, dCam)) discard;
      }`);
  };
  const copas = new Lote(tarjetasArbol(), matArbol, 1400);
  const arbol = (x, z, s = 1) => {
    const e = (0.9 + r() * 0.35) * s; // altura base de 8 m
    // Zonas despejadas (base y sitio de la misión): ningún árbol tapa la furgoneta ni al jugador.
    for (const d of despejar) if (Math.hypot(x - d.x, z - d.z) < d.r) return;
    // Nunca delante de un camino de entrada a una casa.
    for (const [ax, az] of ciudad.accesos || []) if (Math.hypot(x - ax, z - az) < 3) return;
    const tinte = new THREE.Color().setHSL(0.25 + r() * 0.04, 0.25 + r() * 0.15, 0.78 + r() * 0.2);
    copas.add(x, BORDILLO, z, e, e, e, r() * 6, tinte);
  };

  // ---------- Farolas (poste, brazo y luminaria) ----------
  const poste = new Lote(new THREE.CylinderGeometry(0.07, 0.1, 1, 6), std({ color: 0x3c4148, roughness: 0.5, metalness: 0.6 }), 520);
  const brazo = new Lote(new THREE.BoxGeometry(1, 0.08, 0.08), std({ color: 0x3c4148, roughness: 0.5, metalness: 0.6 }), 520);
  const cabeza = new Lote(new THREE.BoxGeometry(0.7, 0.12, 0.3), std({ color: 0x2a2e33, emissive: 0xfff1c9, emissiveIntensity: 0.25 }), 520, { cast: false });
  const farola = (x, z, dirX, dirZ) => {
    const h = 7;
    poste.add(x, BORDILLO + h / 2, z, 1, h, 1);
    const ry = Math.atan2(-dirZ, dirX);
    brazo.add(x + dirX * 0.6, BORDILLO + h, z + dirZ * 0.6, 1.2, 1, 1, ry);
    cabeza.add(x + dirX * 1.2, BORDILLO + h - 0.08, z + dirZ * 1.2, 1, 1, 1, ry);
  };

  // Recorremos los tramos de calle y ponemos árboles y farolas en las dos aceras.
  for (let i = 0; i < NODOS; i++)
    for (let j = 0; j < NODOS; j++)
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        if (i + di >= NODOS || j + dj >= NODOS) continue;
        const a = nodo(i, j);
        const ux = di, uz = dj; // dirección de la calle
        const nx = -uz, nz = ux; // normal (hacia un lado)
        const despeje = (ii, jj) => (esRotonda(ii, jj) ? 22 : 16);
        const s0 = despeje(i, j), s1 = PASO - despeje(i + di, j + dj);
        for (const lado of [1, -1]) {
          const off = CALZADA / 2 + 1.1;
          const fase = lado > 0 ? 0 : 4.5;
          for (let s = s0 + fase; s < s1; s += 9) {
            const tz = a.z + uz * s + nz * off * lado;
            if (dj && Math.abs(tz) < RIO + 1) continue; // en los puentes no hay alcorques
            arbol(a.x + ux * s + nx * off * lado, tz, 0.9 + r() * 0.2);
          }
          for (let s = s0 + 2 + (lado > 0 ? 0 : 11); s < s1; s += 22) {
            const px = a.x + ux * s + nx * (CALZADA / 2 + 0.35) * lado, pz = a.z + uz * s + nz * (CALZADA / 2 + 0.35) * lado;
            farola(px, pz, -nx * lado, -nz * lado);
          }
        }
      }

  // Farolas del paseo marítimo.
  for (const [x, z, dx, dz] of ciudad.farolasPaseo || []) farola(x, z, dx, dz);

  // Parques y rotondas: más árboles.
  for (const poly of ciudad.parques) {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    const x0 = Math.min(...xs) + 4, x1 = Math.max(...xs) - 4, z0 = Math.min(...zs) + 4, z1 = Math.max(...zs) - 4;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let k = 0; k < 26; k++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), e = 1.1 + r() * 0.5;
      if (Math.hypot(x - cx, z - cz) > 11) arbol(x, z, e); // claro en el centro: niños jugando y madres charlando
    }
  }
  for (const ro of ciudad.rotondas || []) arbol(ro.x, ro.z, 1.4);
  // Ribera, plaza y jardines de las casas.
  for (const [x, z, e] of ciudad.arboles || []) arbol(x, z, e * (0.9 + r() * 0.25));

  // ---------- Bancos (madera y patas de hierro) ----------
  const madera = std({ color: 0x8a5a33, roughness: 0.8 }), hierro = std({ color: 0x2b2e33, roughness: 0.5, metalness: 0.7 });
  const asiento = new Lote(new THREE.BoxGeometry(1.9, 0.07, 0.5), madera, 200);
  const respaldo = new Lote(new THREE.BoxGeometry(1.9, 0.45, 0.06), madera, 200);
  const patas = new Lote(new THREE.BoxGeometry(1.7, 0.45, 0.45), hierro, 200);
  for (const b of ciudad.bancos || []) {
    const sx = Math.sin(b.ry), cz = Math.cos(b.ry);
    asiento.add(b.x, BORDILLO + 0.46, b.z, 1, 1, 1, b.ry);
    respaldo.add(b.x - sx * 0.25, BORDILLO + 0.78, b.z - cz * 0.25, 1, 1, 1, b.ry);
    patas.add(b.x, BORDILLO + 0.22, b.z, 1, 1, 0.9, b.ry);
  }
  for (const l of [asiento, respaldo, patas]) g.add(l.fin());

  // ---------- Fuente de la plaza y quiosco ----------
  const piedraF = std({ color: 0xa89f90, roughness: 0.85 });
  const aguaF = std({ color: 0x3f7f9c, roughness: 0.05, metalness: 0.3 });
  const malla = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); g.add(m); return m; };
  for (const f of ciudad.fuentes || []) {
    malla(new THREE.CylinderGeometry(6, 6.2, 0.7, 40, 1, true), piedraF, f.x, BORDILLO + 0.35, f.z);
    const borde = malla(new THREE.TorusGeometry(6.05, 0.2, 8, 48), piedraF, f.x, BORDILLO + 0.72, f.z);
    borde.rotation.x = Math.PI / 2; borde.updateMatrix();
    const lam = malla(new THREE.CircleGeometry(5.95, 40), aguaF, f.x, BORDILLO + 0.55, f.z);
    lam.rotation.x = -Math.PI / 2; lam.updateMatrix();
    malla(new THREE.CylinderGeometry(0.5, 0.8, 2.6, 16), piedraF, f.x, BORDILLO + 1.6, f.z);
    malla(new THREE.CylinderGeometry(2, 0.6, 0.35, 28), piedraF, f.x, BORDILLO + 2.9, f.z);
    malla(new THREE.CylinderGeometry(0.25, 0.4, 1.2, 12), piedraF, f.x, BORDILLO + 3.6, f.z);
    malla(new THREE.CylinderGeometry(0.9, 0.3, 0.25, 20), piedraF, f.x, BORDILLO + 4.25, f.z);
  }
  const verde = std({ color: 0x2f5d46, roughness: 0.55, metalness: 0.4 });
  for (const q of ciudad.quioscos || []) {
    malla(new THREE.CylinderGeometry(3.2, 3.4, 0.5, 8), piedraF, q.x, BORDILLO + 0.25, q.z);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      malla(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), verde, q.x + Math.cos(a) * 2.9, BORDILLO + 2, q.z + Math.sin(a) * 2.9);
    }
    malla(new THREE.ConeGeometry(4, 1.8, 8), verde, q.x, BORDILLO + 4.4, q.z);
    malla(new THREE.SphereGeometry(0.25, 8, 6), std({ color: 0xc9a54a, metalness: 0.9, roughness: 0.3 }), q.x, BORDILLO + 5.4, q.z);
  }
  void AGUA_Y;
  // Árboles de jardines concretos (p. ej. el patio de la base): no pasan por la zona despejada.
  const libreAntes = despejar.splice(0);
  for (const [x, z] of arbolesExtra) arbol(x, z, 0.85);
  despejar.push(...libreAntes);

  // ---------- Cubiertas: casetón de escalera, aires acondicionados, depósitos ----------
  const caseton = new Lote(new THREE.BoxGeometry(1, 1, 1), std({ color: 0xcfc8bd, roughness: 0.9 }), 300);
  const aire = new Lote(new THREE.BoxGeometry(1, 1, 1), std({ color: 0xdedfe0, roughness: 0.5, metalness: 0.3 }), 900);
  const ventilador = new Lote(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 10), std({ color: 0x2b2f35, roughness: 0.6 }), 900, { cast: false });
  const deposito = new Lote(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 10), std({ color: 0x9aa3ab, roughness: 0.4, metalness: 0.5 }), 200);
  const dentroDe = (e, f) => {
    const p = e.interior || e.poly, c = e.centro;
    const a = p[Math.floor(r() * p.length)];
    return [c[0] + (a[0] - c[0]) * f * r(), c[1] + (a[1] - c[1]) * f * r()];
  };
  for (const e of ciudad.edificios) {
    if (!e.top || e.libre || e.casa) continue;
    const y = e.top + 0.05;
    const ry = r() * Math.PI;
    if (e.lado === "datos") {
      // Centro de datos: la cubierta llena de enfriadoras en filas.
      const xs = e.poly.map((p) => p[0]), zs = e.poly.map((p) => p[1]);
      for (let x = Math.min(...xs) + 3; x < Math.max(...xs) - 2; x += 3.2)
        for (let z = Math.min(...zs) + 3; z < Math.max(...zs) - 2; z += 4.5) {
          aire.add(x, y + 0.7, z, 2.4, 1.4, 3.2);
          ventilador.add(x, y + 1.43, z - 0.7, 1.6, 1, 1.6); ventilador.add(x, y + 1.43, z + 0.7, 1.6, 1, 1.6);
        }
      continue;
    }
    if (e.lado === "torre") {
      const [cx, cz] = e.centro;
      caseton.add(cx, y + 2, cz, 8, 4, 6);
      for (let k = 0; k < 4; k++) { aire.add(cx - 9 + k * 4.5, y + 0.9, cz + 8, 3, 1.8, 2.4); ventilador.add(cx - 9 + k * 4.5, y + 1.83, cz + 8, 2, 1, 2); }
      continue;
    }
    if (e.lado === "nave" || e.lado === "e" && e.h < 10) {
      const [cx, cz] = dentroDe(e, 0.5);
      aire.add(cx, y + 0.6, cz, 2, 1.2, 2); ventilador.add(cx, y + 1.23, cz, 1.4, 1, 1.4);
      continue;
    }
    // Residencial: casetón, 1-3 aires y a veces un depósito.
    if (r() < 0.8) { const [x, z] = dentroDe(e, 0.5); caseton.add(x, y + 1.3, z, 2.6, 2.6, 3, ry); }
    const na = 1 + Math.floor(r() * 3);
    for (let k = 0; k < na; k++) {
      const [x, z] = dentroDe(e, 0.7);
      aire.add(x, y + 0.45, z, 0.9, 0.9, 0.7, ry);
    }
    if (r() < 0.35) { const [x, z] = dentroDe(e, 0.6); deposito.add(x, y + 0.8, z); }
  }

  for (const l of [copas, poste, brazo, cabeza, caseton, aire, ventilador, deposito]) g.add(l.fin());
  scene.add(g);
  return g;
}

// Geometría de un árbol de 8 m: 3 tarjetas verticales (mitad izquierda del atlas) y la copa desde
// arriba (mitad derecha). Normales hacia arriba: el follaje se ilumina parejo desde cualquier lado.
function tarjetasArbol() {
  const H = 8, W = 6.4, pos = [], uv = [], nor = [];
  const quad = (a, b, c, d, ua, ub, uc, ud) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
    for (let k = 0; k < 6; k++) nor.push(0, 1, 0);
  };
  for (let k = 0; k < 3; k++) {
    const ang = (k * Math.PI) / 3, cx = (Math.cos(ang) * W) / 2, cz = (Math.sin(ang) * W) / 2;
    quad([-cx, 0, -cz], [cx, 0, cz], [cx, H, cz], [-cx, H, -cz], [0, 0], [0.5, 0], [0.5, 1], [0, 1]);
  }
  const y = H * 0.72, R = W * 0.46;
  quad([-R, y, R], [R, y, R], [R, y, -R], [-R, y, -R], [0.5, 0], [1, 0], [1, 1], [0.5, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// ---------- Modelos de Poly Haven para vistas cercanas ----------
const gltf = new GLTFLoader();
export async function cargarProp(nombre) {
  const g = await gltf.loadAsync(`assets/props/${nombre}.glb`);
  g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g.scene;
}

// Terraza de bar: mesas y sillas en la acera de una esquina con chaflán (aquí sonará el murmullo).
export async function construirTerrazas(scene, puntos) {
  const mesa = await cargarProp("outdoor_table_chair_set_01");
  const pizarra = await cargarProp("standing_chalkboard_01");
  const g = new THREE.Group(); g.name = "terrazas";
  for (const p of puntos) {
    for (let k = 0; k < 3; k++) {
      const m = mesa.clone();
      m.position.set(p.x + p.ux * k * 2.4, BORDILLO, p.z + p.uz * k * 2.4);
      m.rotation.y = p.ry;
      g.add(m);
    }
    const c = pizarra.clone();
    c.position.set(p.x - p.ux * 2.2, BORDILLO, p.z - p.uz * 2.2);
    c.rotation.y = p.ry;
    g.add(c);
  }
  scene.add(g);
  return g;
}

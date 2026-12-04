// Vehículos fotográficos: modelos hechos en Blender a partir de 4 vistas ortográficas generadas con
// Gemini (lateral, frente, trasera y planta). Una malla y una textura (atlas) por vehículo: en el
// tráfico, cada modelo es un único InstancedMesh (1 draw call por modelo, sea cual sea el nº de coches).
//
// Cómo se fabrican: scripts/vehiculo_perfiles.py + scripts/blender/vehiculo_foto.py (ver PROCESO.md §9).
// La furgoneta lleva la marca Kämpe (scripts/furgoneta_marca.py) y puertas traseras con bisagra.
import * as THREE from "../../vendor/three.module.js";
import { conReintentos } from "../avatars.js?v=c9be13e-2612041823";
import { GLTFLoader } from "../../vendor/addons/loaders/GLTFLoader.js";

export const COCHES = ["berlina", "todocamino", "urbano"];
// Estos dos salieron de Blender con el morro hacia −x (el juego espera el morro hacia +x, como la berlina y
// la furgoneta): circulaban marcha atrás. Se giran 180° al cargar.
const MORRO_INVERTIDO = new Set(["todocamino", "urbano"]);
const loader = new GLTFLoader();

function materialFoto(viejo) {
  const map = viejo.map;
  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
  // Pintura con algo de reflejo del cielo encima de la foto (la foto ya trae luces y sombras suaves).
  return new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.8 });
}

async function cargar(nombre) {
  const g = await conReintentos(() => loader.loadAsync(`assets/vehiculos/${nombre}.glb`));
  const mats = new Map();
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (!mats.has(o.material)) mats.set(o.material, materialFoto(o.material));
    o.material = mats.get(o.material);
    o.castShadow = true; o.receiveShadow = true;
  });
  return g.scene;
}

// Carga la furgoneta y los coches del tráfico.
export async function cargarVehiculos() {
  const [furgo, ...coches] = await Promise.all(["furgoneta", ...COCHES].map(cargar));
  const modelos = {};
  COCHES.forEach((n, i) => {
    const malla = coches[i].getObjectByProperty("isMesh", true);
    malla.updateWorldMatrix(true, false);
    const geo = malla.geometry.clone().applyMatrix4(malla.matrixWorld);
    if (MORRO_INVERTIDO.has(n)) geo.rotateY(Math.PI);
    geo.computeBoundingBox();
    modelos[n] = { geo, mat: malla.material, L: geo.boundingBox.max.x - geo.boundingBox.min.x };
  });
  return { furgoneta: prepararFurgoneta(furgo), modelos };
}

function prepararFurgoneta(escena) {
  const g = new THREE.Group();
  g.add(escena);
  // Las hojas traseras del modelo son verticales, pero la trasera de la carrocería está inclinada (unos
  // 13 cm más atrás abajo que arriba): la mitad de abajo de las hojas quedaba tapada por las caras oscuras
  // del interior y se veía negra. Se inclinan como la carrocería y se sacan justo por fuera, así se ve
  // entera la foto de la trasera con el logo de Kämpe.
  const body = escena.getObjectByName("carroceria");
  const hoja = escena.getObjectByName("puerta_izq");
  if (body && hoja) {
    hoja.geometry.computeBoundingBox();
    const bb = hoja.geometry.boundingBox, pos = body.geometry.attributes.position;
    const yb = hoja.position.y + bb.min.y, alto = bb.max.y - bb.min.y;
    let xb = Infinity;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - yb) < 0.08 && Math.abs(pos.getZ(i)) < 0.8) xb = Math.min(xb, pos.getX(i));
    let m = Infinity; // pendiente (x por metro de altura) de la superficie más retrasada
    for (let i = 0; i < pos.count; i++) {
      const dy = pos.getY(i) - yb;
      if (dy > 0.3 && dy < alto && Math.abs(pos.getZ(i)) < 0.8) m = Math.min(m, (pos.getX(i) - xb) / dy);
    }
    // La franja del techo por encima de las hojas y el parachoques también salían con el color oscuro del
    // interior: se proyecta en ellas la misma foto trasera que llevan las hojas (u según el ancho, v según
    // la altura, sacados de las coordenadas de la hoja derecha). Lo de detrás de las hojas sigue oscuro.
    const der = escena.getObjectByName("puerta_der");
    if (der && body.geometry.attributes.uv) {
      const pu = der.geometry.attributes.position, uu = der.geometry.attributes.uv;
      let z0 = Infinity, z1 = -Infinity, u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (let i = 0; i < pu.count; i++) {
        const z = der.position.z + pu.getZ(i);
        z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        u0 = Math.min(u0, uu.getX(i)); u1 = Math.max(u1, uu.getX(i)); v0 = Math.min(v0, uu.getY(i)); v1 = Math.max(v1, uu.getY(i));
      }
      const du = (u1 - u0) / (z1 - z0), dv = (v1 - v0) / alto; // v baja al subir (glTF)
      const uv = body.geometry.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const oscuro = uv.getX(i) > 0.97 && uv.getY(i) > 0.97;
        if (!oscuro || pos.getX(i) > xb + 0.3 || (y > yb + 0.05 && y < yb + alto - 0.4)) continue;
        uv.setXY(i, u0 + (pos.getZ(i) - z0) * du, v1 - (y - yb) * dv);
      }
      uv.needsUpdate = true;
    }
    if (Number.isFinite(xb) && Number.isFinite(m) && m >= 0) {
      const d = xb - 0.008 - (hoja.position.x + bb.min.x);
      for (const n of ["puerta_izq", "puerta_der"]) {
        const p = escena.getObjectByName(n);
        if (p) { p.position.x += d; p.rotation.z = -Math.atan(m); }
      }
    }
  }
  const puertas = [];
  for (const [nombre, lado] of [["puerta_izq", 1], ["puerta_der", -1]]) {
    const p = escena.getObjectByName(nombre);
    if (p) puertas.push({ piv: p, lado, base: p.rotation.y });
  }
  g.userData = { L: 5.4, W: 2.0, puertas };
  return g;
}

// Abre o cierra las puertas traseras (0 = cerradas, 1 = abiertas del todo).
export function puertasFurgoneta(furgo, t) {
  for (const { piv, lado, base } of furgo.userData.puertas) piv.rotation.y = base - lado * t * 1.9;
}

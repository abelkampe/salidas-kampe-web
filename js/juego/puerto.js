// Puerto en la costa norte: tres pantalanes de madera con barcos amarrados que se mecen, y unos veleros
// que cruzan despacio mar adentro. Todo sube y baja con la marea de la ciudad (ciudad.marea).
//
// Rendimiento: casco, cabina, mástil y vela son cuatro InstancedMesh (4 draw calls para todos los barcos,
// ~100 triángulos cada uno). Los pantalanes son mallas fijas fusionadas. En el bucle solo se escriben
// matrices (sin crear objetos).
import * as THREE from "../../vendor/three.module.js";

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3();
const std = (o) => new THREE.MeshStandardMaterial(o);

// Casco: caja de 1×1×1 estrechada en la proa (+x) y en la quilla, para que parezca un barco.
function geoCasco() {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    let z = p.getZ(i);
    if (x > 0.2) z *= 0.15;          // proa en punta
    if (y < 0) z *= 0.55;            // quilla más estrecha que la borda
    p.setZ(i, z);
    if (x > 0.2 && y > 0) p.setY(i, y + 0.12); // proa algo más alta
  }
  g.computeVertexNormals();
  return g;
}

export function construirPuerto(scene, costa, AGUA_Y) {
  const g = new THREE.Group(); g.name = "puerto";
  const zC = costa.z, piers = [40, 110, 180];
  const madera = std({ color: 0x8a6a4a, roughness: 0.85 });
  // ---------- Pantalanes: tablero y pilotes ----------
  const LARGO = 38, ANCHO = 3;
  const tablero = new THREE.BoxGeometry(ANCHO, 0.25, LARGO), pilote = new THREE.CylinderGeometry(0.18, 0.18, 4, 6);
  const nPil = piers.length * 2 * 6;
  const tab = new THREE.InstancedMesh(tablero, madera, piers.length), pil = new THREE.InstancedMesh(pilote, madera, nPil);
  let k = 0;
  piers.forEach((x, i) => {
    M.compose(P.set(x, 0.55, zC - LARGO / 2), Q.identity(), S.set(1, 1, 1)); tab.setMatrixAt(i, M);
    for (let s = 0; s < 6; s++) for (const lado of [-1, 1]) {
      M.compose(P.set(x + lado * (ANCHO / 2 - 0.1), -1.3, zC - 3 - s * 6.5), Q.identity(), S); pil.setMatrixAt(k++, M);
    }
  });
  for (const m of [tab, pil]) { m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(m); }

  // ---------- Barcos ----------
  const barcos = [];
  // Amarrados a los dos lados de cada pantalán, con la proa hacia el mar.
  piers.forEach((x) => {
    for (const lado of [-1, 1]) for (let s = 0; s < 2; s++) {
      if ((x + s + lado) % 3 === 0) continue; // algún hueco libre
      barcos.push({ x: x + lado * (ANCHO / 2 + 1.6), z: zC - 10 - s * 13, yaw: Math.PI / 2, largo: 7 + ((x + s) % 3), vela: (s + lado) % 2 === 0, fase: x * 0.13 + s * 2 + lado });
    }
  });
  // Veleros que cruzan mar adentro (de oeste a este y vuelta).
  for (let v = 0; v < 4; v++) barcos.push({ x: -300 + v * 190, z: zC - 140 - v * 45, yaw: 0, largo: 10, vela: true, fase: v * 1.7, navega: 3 + v * 0.6, x0: -400, x1: 900 });
  const n = barcos.length, nVela = barcos.filter((b) => b.vela).length;
  const casco = new THREE.InstancedMesh(geoCasco(), std({ color: 0xffffff, roughness: 0.45 }), n);
  const cabina = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: 0xe8edf2, roughness: 0.4, metalness: 0.1 }), n);
  const mastil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 1, 5), std({ color: 0xd8d8d8, metalness: 0.6, roughness: 0.3 }), nVela);
  const triVela = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.8, 0, 0)]);
  triVela.computeVertexNormals();
  const vela = new THREE.InstancedMesh(triVela, std({ color: 0xfdfcf6, roughness: 0.8, side: THREE.DoubleSide }), nVela);
  // Colores de casco variados (blanco, azul marino, rojo, verde).
  const COL = [0xffffff, 0xffffff, 0x1f3f78, 0xb8322f, 0x2f6b4f, 0xf2f2ee].map((c) => new THREE.Color(c));
  barcos.forEach((b, i) => casco.setColorAt(i, COL[i % COL.length]));
  for (const m of [casco, cabina, mastil, vela]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(m); }
  scene.add(g);

  let t = 0;
  const update = (dt, marea = 0) => {
    t += dt;
    let iv = 0;
    for (let i = 0; i < n; i++) {
      const b = barcos[i];
      if (b.navega) { b.x += b.navega * dt; if (b.x > b.x1) b.x = b.x0; }
      const balanceo = Math.sin(t * 1.3 + b.fase) * 0.05, cabeceo = Math.sin(t * 0.9 + b.fase * 1.7) * 0.03;
      const y = AGUA_Y + marea + Math.sin(t * 1.1 + b.fase) * 0.12;
      Q.setFromEuler(E.set(balanceo, b.yaw, cabeceo, "YXZ"));
      const ancho = b.largo * 0.34;
      M.compose(P.set(b.x, y + 0.35, b.z), Q, S.set(b.largo, 1.1, ancho)); casco.setMatrixAt(i, M);
      // La cabina va un poco hacia popa (−x local).
      V.set(-b.largo * 0.12, 1.15, 0).applyQuaternion(Q);
      M.compose(P.set(b.x + V.x, y + V.y, b.z + V.z), Q, S.set(b.largo * 0.35, 0.8, ancho * 0.7)); cabina.setMatrixAt(i, M);
      if (b.vela) {
        const alto = b.largo * 1.1;
        M.compose(P.set(b.x, y + 0.8 + alto / 2, b.z), Q, S.set(1, alto, 1)); mastil.setMatrixAt(iv, M);
        M.compose(P.set(b.x, y + 1.2, b.z), Q, S.set(b.largo * 0.55, alto * 0.9, 1)); vela.setMatrixAt(iv, M);
        iv++;
      }
    }
    for (const m of [casco, cabina, mastil, vela]) m.instanceMatrix.needsUpdate = true;
  };
  return { group: g, update };
}

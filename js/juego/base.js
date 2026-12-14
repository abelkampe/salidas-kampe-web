// La base de Kämpe vista de cerca: fachada con ventanas, puerta de oficina y el logo sobre el portón,
// y en el patio un pequeño jardín con árboles, bancos y una fuente (para que el plano del encargo no
// sea una explanada vacía).
import * as THREE from "../../vendor/three.module.js";

const std = (o) => new THREE.MeshStandardMaterial(o);

// Portal de un edificio: marco, puerta de cristal con tirador, marquesina y número.
export function construirPortal(scene, puerta, normal) {
  const g = new THREE.Group();
  const [nx, nz] = normal;
  const marco = std({ color: 0x3a3330, roughness: 0.6, metalness: 0.3 });
  const vidrio = std({ color: 0x1b2632, roughness: 0.06, metalness: 0.85 });
  const piedra = std({ color: 0xd8d0c2, roughness: 0.8 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); };
  add(new THREE.BoxGeometry(3.0, 3.3, 0.25), piedra, 0, 1.65, -0.05);      // recercado de piedra
  add(new THREE.BoxGeometry(2.2, 2.7, 0.12), marco, 0, 1.35, 0.05);        // marco
  // Hojas de cristal con bisagra en el marco: se abren hacia dentro cuando entra el jugador.
  const hojas = [-1, 1].map((lado) => {
    const piv = new THREE.Group(); piv.position.set(lado * 0.975, 0, 0.1); g.add(piv);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.5, 0.06), vidrio); h.position.set(-lado * 0.475, 1.3, 0); piv.add(h);
    const tirador = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.06), std({ color: 0xc9ced4, metalness: 1, roughness: 0.2 }));
    tirador.position.set(-lado * 0.85, 1.25, 0.06); piv.add(tirador);
    return { piv, lado };
  });
  add(new THREE.BoxGeometry(3.4, 0.12, 1.3), marco, 0, 3.35, 0.6);         // marquesina
  add(new THREE.BoxGeometry(2.6, 0.18, 0.8), piedra, 0, 0.09, 0.45);       // escalón
  g.position.set(puerta.x + nx * 0.02, 0.15, puerta.z + nz * 0.02);
  g.rotation.y = Math.atan2(nx, nz);
  scene.add(g);
  // 0 = cerradas, 1 = abiertas (unos 80° hacia el interior).
  g.userData.abrir = (t) => { for (const { piv, lado } of hojas) piv.rotation.y = -lado * t * 1.4; };
  return g;
}

export function construirBase(scene, base, mats) {
  const g = new THREE.Group(); g.name = "base";
  const fx = base.x, cz = base.z; // fachada este de la nave (mira a +x) y su centro
  const sombra = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  // --- Fachada: banda de ventanas, puerta de oficina y logo ---
  const cristal = std({ color: 0x1d2a38, roughness: 0.08, metalness: 0.85 });
  const marco = std({ color: 0x2a2f36, roughness: 0.5, metalness: 0.6 });
  for (const [z0, z1] of [[cz - 17, cz - 7], [cz + 7, cz + 17]]) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, z1 - z0), cristal);
    v.position.set(fx + 0.05, 3.6, (z0 + z1) / 2); g.add(v);
    for (let z = z0; z <= z1 + 0.01; z += 2.5) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.08), marco);
      m.position.set(fx + 0.08, 3.6, z); g.add(m);
    }
    const alfeizar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, z1 - z0 + 0.2), marco);
    alfeizar.position.set(fx + 0.1, 2.85, (z0 + z1) / 2); g.add(alfeizar);
  }
  const puerta = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 1.3), cristal);
  puerta.position.set(fx + 0.06, 1.15, cz - 6.6); g.add(puerta);
  const marcoP = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 1.5), marco);
  marcoP.position.set(fx + 0.03, 1.22, cz - 6.6); g.add(marcoP);
  // Logo oficial (kampe-dark.png, texto blanco) sobre un panel azul marino encima del portón.
  const tex = new THREE.TextureLoader().load("assets/ui/kampe-dark.png");
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 6.4), std({ color: 0x0a224d, roughness: 0.45, metalness: 0.2 }));
  panel.position.set(fx + 0.08, 6.1, cz); g.add(sombra(panel));
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  logo.rotation.y = Math.PI / 2; logo.position.set(fx + 0.15, 6.1, cz); g.add(logo);

  // --- Patio: dos jardineras con césped, bancos y una fuente ---
  const borde = std({ color: 0xbdb5a8, roughness: 0.85 });
  const cesped = mats.cesped;
  const xJ = fx + 15.5; // cerca de la acera
  for (const z of [cz - 13, cz + 13]) {
    const caja = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 9), borde);
    caja.position.set(xJ, 0.25, z); g.add(sombra(caja));
    const verde = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 8.6), cesped);
    verde.position.set(xJ, 0.51, z); g.add(verde);
    // Banco de madera mirando al patio.
    const madera = std({ color: 0x8a5a33, roughness: 0.8 });
    const hierro = std({ color: 0x2b2e33, roughness: 0.5, metalness: 0.7 });
    const banco = new THREE.Group();
    for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 1.8), madera); l.position.set(-0.15 + k * 0.13, 0.45, 0); banco.add(l); }
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 1.8), madera); l.position.set(0.32, 0.6 + k * 0.13, 0); banco.add(l); }
    for (const zz of [-0.75, 0.75]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.06), hierro); p.position.set(0.05, 0.22, zz); banco.add(p); }
    banco.position.set(xJ - 3, 0, z); banco.rotation.y = Math.PI;
    banco.traverse((o) => { if (o.isMesh) sombra(o); });
    g.add(banco);
  }
  // Fuente redonda en el centro del patio.
  const piedra = std({ color: 0xcfc8bb, roughness: 0.8 });
  const agua = std({ color: 0x4f86a8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 });
  const fuente = new THREE.Group();
  const vaso = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.4, 0.6, 32, 1, true), piedra);
  vaso.position.y = 0.3; fuente.add(vaso);
  const borde2 = new THREE.Mesh(new THREE.TorusGeometry(2.33, 0.12, 8, 40), piedra);
  borde2.rotation.x = Math.PI / 2; borde2.position.y = 0.6; fuente.add(borde2);
  const lamina = new THREE.Mesh(new THREE.CircleGeometry(2.25, 32), agua);
  lamina.rotation.x = -Math.PI / 2; lamina.position.y = 0.48; fuente.add(lamina);
  const columna = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.3, 16), piedra);
  columna.position.y = 0.95; fuente.add(columna);
  const plato = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.3, 0.2, 24), piedra);
  plato.position.y = 1.6; fuente.add(plato);
  fuente.position.set(fx + 9, 0.15, cz);
  fuente.traverse((o) => { if (o.isMesh) sombra(o); });
  g.add(fuente);
  // Chorro de agua: gotas que suben y caen (instanciadas, sin crear objetos en el bucle).
  const N = 60;
  const gotas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 6, 4), std({ color: 0xdff1ff, roughness: 0.1, transparent: true, opacity: 0.8 }), N);
  gotas.frustumCulled = false;
  g.add(gotas);
  const M = new THREE.Matrix4(), base0 = fuente.position.clone().add(new THREE.Vector3(0, 1.7, 0));
  const fases = Array.from({ length: N }, (_, k) => [k / N, Math.random() * Math.PI * 2, 0.6 + Math.random() * 0.4]);
  let t = 0;
  scene.add(g);
  // Árboles de las jardineras (los añade detalles.js con el resto).
  // Más al fondo del patio para que no tapen el plano del encargo.
  const arboles = [[fx + 6, cz - 15], [fx + 6, cz + 15]];
  return {
    arboles,
    update(dt) {
      t += dt;
      for (let k = 0; k < N; k++) {
        const [f0, ang, r] = fases[k];
        const f = (t * 0.9 + f0) % 1;
        const x = Math.cos(ang) * r * f, z = Math.sin(ang) * r * f, y = 1.6 * f - 2.4 * f * f;
        M.makeTranslation(base0.x + x, base0.y + y, base0.z + z);
        gotas.setMatrixAt(k, M);
      }
      gotas.instanceMatrix.needsUpdate = true;
    },
  };
}

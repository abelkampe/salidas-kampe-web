// Fachada del supermercado del polígono: escaparate de cristal en toda la planta baja (con el interior
// iluminado detrás), marquesina sobre la entrada y gran rótulo «SUPERMERCADO» con focos. Se construye
// siempre (es un edificio de la ciudad), juegue el oficio que juegue.
import * as THREE from "../../vendor/three.module.js";

const std = (o) => new THREE.MeshStandardMaterial(o);

// Interior visto a través del cristal: suelo claro, lineales de colores, luces del techo y cajas.
function texInterior() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 160;
  const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 160);
  gr.addColorStop(0, "#fdf6e3"); gr.addColorStop(0.55, "#f3ead6"); gr.addColorStop(1, "#d9cfba");
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 160);
  for (let x = 20; x < 1024; x += 60) { g.fillStyle = "#ffffff"; g.fillRect(x, 6, 34, 5); } // luces del techo
  const COL = ["#e7566d", "#2a6fdb", "#edcd45", "#5cc7ac", "#ff8a3d", "#8e5bd6", "#2f9a5c", "#ffffff"];
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let x = 0; x < 1024; x += 128) {
    if (x > 200) break; // solo un poco de lineal al fondo: es la zona de la entrada
    g.fillStyle = "#9aa3ad"; g.fillRect(x + 8, 34, 104, 92);   // lineal
    for (let y = 40; y < 120; y += 18) for (let k = x + 12; k < x + 108; k += 7) { g.fillStyle = COL[Math.floor(r() * COL.length)]; g.fillRect(k, y, 5, 13); }
  }
  // Cajas y la entrada automática.
  g.fillStyle = "#3b4450"; g.fillRect(450, 70, 30, 60); g.fillRect(544, 70, 30, 60);
  g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(480, 20, 64, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Rótulo: letras blancas sobre verde con un carrito.
function texRotulo() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#2f9a5c"; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = "#ffffff"; g.font = "800 82px Manrope, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(255,255,255,0.8)"; g.shadowBlur = 10;
  g.fillText("SUPERMERCADO", 560, 68);
  // Carrito sencillo a la izquierda.
  g.lineWidth = 8; g.strokeStyle = "#edcd45"; g.shadowBlur = 0;
  g.beginPath(); g.moveTo(40, 34); g.lineTo(66, 34); g.lineTo(84, 84); g.lineTo(140, 84); g.lineTo(152, 48); g.lineTo(74, 48); g.stroke();
  g.fillStyle = "#edcd45"; g.beginPath(); g.arc(92, 100, 9, 0, 7); g.arc(132, 100, 9, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function construirSuper(scene, sitio) {
  const g = new THREE.Group(); g.name = "super";
  const [nx, nz] = sitio.normal, ux = -nz, uz = nx;
  const ANCHO = 22, ALTO = 3.3;
  // Ejes locales: x a lo largo de la fachada, z hacia la calle.
  g.position.set(sitio.puerta.x, 0, sitio.puerta.z);
  g.rotation.y = Math.atan2(nx, nz);
  void ux; void uz;
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

  // Interior iluminado detrás del cristal: foto de una tienda (fruta, lineales, cajas) a cada lado, la de la
  // derecha en espejo para que no se note la repetición, y en medio la zona de entrada.
  const PUERTA_I = 1.25, LADO_I = ANCHO / 2 - PUERTA_I;
  const foto = new THREE.TextureLoader().load("assets/tex/super/interior.jpg");
  foto.colorSpace = THREE.SRGBColorSpace; foto.anisotropy = 4;
  const fotoEspejo = foto.clone(); fotoEspejo.wrapS = THREE.RepeatWrapping; fotoEspejo.repeat.x = -1; fotoEspejo.offset.x = 1;
  for (const [sx, map] of [[-1, foto], [1, fotoEspejo]]) {
    add(new THREE.PlaneGeometry(LADO_I, ALTO), new THREE.MeshBasicMaterial({ map, color: 0xf0ece4 }), sx * (PUERTA_I + LADO_I / 2), 0.15 + ALTO / 2, 0.04);
  }
  add(new THREE.PlaneGeometry(PUERTA_I * 2, ALTO), new THREE.MeshBasicMaterial({ map: texInterior(), color: 0xe8e4dc }), 0, 0.15 + ALTO / 2, 0.035);
  // Cristal fijo a los lados y, en medio, la puerta automática (dos hojas que se abren deslizando).
  const cristal = std({ color: 0x9fb8c8, transparent: true, opacity: 0.32, metalness: 0.9, roughness: 0.06 });
  const PUERTA = 1.25, lado = (ANCHO / 2 - PUERTA);
  for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(lado, ALTO), cristal, sx * (PUERTA + lado / 2), 0.15 + ALTO / 2, 0.1);
  const perfil = std({ color: 0x3a3f46, metalness: 0.6, roughness: 0.4 });
  const hojas = [-1, 1].map((sx) => {
    const h = new THREE.Group(); h.position.set(sx * PUERTA / 2, 0, 0.16); g.add(h);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(PUERTA, ALTO - 0.2), cristal); v.position.y = 0.15 + (ALTO - 0.2) / 2; h.add(v);
    for (const ex of [-PUERTA / 2, PUERTA / 2]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, ALTO - 0.2, 0.06), perfil); m.position.set(ex, 0.15 + (ALTO - 0.2) / 2, 0); h.add(m); }
    return { h, sx };
  });
  // 0 = cerrada, 1 = abierta (cada hoja se desliza su ancho hacia su lado).
  g.userData.abrir = (t) => { for (const { h, sx } of hojas) h.position.x = sx * PUERTA / 2 + sx * PUERTA * t; };
  // Perfilería: montantes cada 2 m (no delante de la puerta), dintel y zócalo.
  for (let x = -ANCHO / 2; x <= ANCHO / 2 + 0.01; x += 2) if (Math.abs(x) > PUERTA + 0.1) add(new THREE.BoxGeometry(0.1, ALTO, 0.12), perfil, x, 0.15 + ALTO / 2, 0.12);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.12, ALTO, 0.14), perfil, sx * PUERTA, 0.15 + ALTO / 2, 0.12);
  add(new THREE.BoxGeometry(ANCHO + 0.2, 0.14, 0.16), perfil, 0, 0.15 + ALTO, 0.12);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(lado, 0.22, 0.16), perfil, sx * (PUERTA + lado / 2), 0.26, 0.12);

  // Marquesina sobre la entrada con focos hacia abajo.
  add(new THREE.BoxGeometry(7, 0.18, 1.8), std({ color: 0x2b3037, metalness: 0.4, roughness: 0.5 }), 0, ALTO + 0.45, 0.95);
  const foco = new THREE.MeshBasicMaterial({ color: 0xfff1c9, toneMapped: false });
  for (let x = -3; x <= 3.01; x += 1) add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), foco, x, ALTO + 0.35, 1.3);

  // Rótulo con focos encima (brazos y luminarias que lo iluminan).
  const yR = ALTO + 1.6;
  add(new THREE.BoxGeometry(14.4, 1.7, 0.3), std({ color: 0x24804b, roughness: 0.6 }), 0, yR, 0.2);
  add(new THREE.PlaneGeometry(14, 1.5), new THREE.MeshBasicMaterial({ map: texRotulo(), toneMapped: false, color: 0xf2f2f2 }), 0, yR, 0.36);
  const brazo = std({ color: 0x2b3037, metalness: 0.6, roughness: 0.4 });
  const luzRotulo = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  for (let x = -6; x <= 6.01; x += 2) {
    add(new THREE.BoxGeometry(0.05, 0.05, 0.7), brazo, x, yR + 1.0, 0.55);
    const l = add(new THREE.BoxGeometry(0.3, 0.1, 0.18), luzRotulo, x, yR + 0.98, 0.9); l.rotation.x = 0.5;
  }
  // Halo de luz sobre el rótulo (plano aditivo, simula el baño de los focos).
  const halo = add(new THREE.PlaneGeometry(14.6, 2.2), new THREE.MeshBasicMaterial({ color: 0xfff3d0, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }), 0, yR + 0.2, 0.38);
  halo.renderOrder = 2;

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  scene.add(g);
  return g;
}

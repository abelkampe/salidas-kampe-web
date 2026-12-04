// Escena de la misión «Supermercado» (climatización, frío comercial): las vitrinas de frío se calientan.
//   1 · compresor: la central de frío aparece al fondo del pasillo y arrancan sus ventiladores
//   2 · gas refrigerante: botella con mangueras; las tuberías de cobre se tienden por el techo hasta las vitrinas
//   3 · termostato: el controlador se enciende y las vitrinas iluminan el producto
//   final: el cristal de las vitrinas se escarcha y la temperatura cae de 12 °C a 2 °C
//
// Sala interior bajo tierra en la capa 1 (fundido al entrar). Productos y estantes con InstancedMesh.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=c9be13e-2612041823";
import { std, malla, capaInterior, sala, texBaldosa, Tubo, Pantalla, aparecer } from "./escena.js?v=c9be13e-2612041823";

const VITRINAS = 5, ANCHO_V = 2.5, ALTO_V = 2.1, FONDO_V = 0.85;
const Z_MURO = -3.6;      // pared de las vitrinas
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);

export class InstalacionFrio {
  constructor(scene, sitio, audio) {
    this.audio = audio;
    this.interior = true;
    const O = new THREE.Vector3(sitio.puerta.x, -300, sitio.puerta.z);
    this.O = O;
    const g = new THREE.Group(); g.position.copy(O); this.g = g;

    // ---------- Sala: suelo blanco brillante, paredes claras con franja de color, techo con luces ----------
    const suelo = texBaldosa("#d9d3c8", "#b5ad9f", { grosor: 2 }); suelo.repeat.set(32, 16);
    g.add(sala(16, 8, 3.6, {
      suelo: std({ map: suelo, roughness: 0.25, metalness: 0.05 }),
      pared: std({ color: 0xcfd6cf, roughness: 0.85 }),
      techo: std({ color: 0xc9ccce, roughness: 0.9 }),
    }));
    const luz = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const z of [-2.2, 0.6, 3.0]) for (let x = -6; x <= 6; x += 3) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.3), luz); l.position.set(x, 3.58, z); g.add(l);
    }
    // Franja verde de marca de súper sobre las vitrinas, con rótulo.
    malla(new THREE.BoxGeometry(14, 0.4, 0.04), std({ color: 0x2f9a5c, roughness: 0.6 }), -0.5, 3.3, Z_MURO + 0.02, g);

    // ---------- Vitrinas murales: mueble, estantes, producto y puertas de cristal ----------
    const mueble = std({ color: 0x3b4450, roughness: 0.45, metalness: 0.4 });
    const interiorV = std({ color: 0x9aa5b1, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0 });
    this.interiorV = interiorV;
    this.posV = [];
    for (let k = 0; k < VITRINAS; k++) {
      const x = -5.6 + k * (ANCHO_V + 0.08) + ANCHO_V / 2, z = Z_MURO + FONDO_V / 2;
      this.posV.push(x);
      malla(new THREE.BoxGeometry(ANCHO_V, 0.25, FONDO_V), mueble, x, 0.125, z, g);          // zócalo
      malla(new THREE.BoxGeometry(ANCHO_V, 0.3, FONDO_V), mueble, x, ALTO_V + 0.15, z, g);   // copete
      malla(new THREE.BoxGeometry(ANCHO_V, ALTO_V - 0.25, 0.04), interiorV, x, (ALTO_V + 0.25) / 2, Z_MURO + 0.03, g); // fondo
      for (const dx of [-ANCHO_V / 2 + 0.03, ANCHO_V / 2 - 0.03]) malla(new THREE.BoxGeometry(0.06, ALTO_V, FONDO_V), mueble, x + dx, ALTO_V / 2, z, g);
    }
    const nEst = VITRINAS * 4;
    const estantes = new THREE.InstancedMesh(new THREE.BoxGeometry(ANCHO_V - 0.1, 0.025, FONDO_V - 0.15), std({ color: 0xcfd5db, metalness: 0.6, roughness: 0.35 }), nEst);
    let e = 0;
    for (const x of this.posV) for (let n = 0; n < 4; n++) estantes.setMatrixAt(e++, M.compose(P.set(x, 0.45 + n * 0.42, Z_MURO + 0.4), Q.identity(), S.set(1, 1, 1)));
    g.add(estantes);
    // Producto: cada estante lleva una familia, como en un súper de verdad: botellas de zumo, bricks de
    // leche (blancos con una franja de color), yogures (vaso blanco y tapa de color) y quesos en cuña.
    // Una InstancedMesh por pieza (8 draw calls para todo el producto).
    const C = (h) => new THREE.Color(h);
    const piezas = {
      botella: { geo: new THREE.CylinderGeometry(0.034, 0.038, 0.24, 10), mat: std({ roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.92 }) },
      tapon: { geo: new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), mat: std({ roughness: 0.5 }) },
      brick: { geo: new THREE.BoxGeometry(0.075, 0.2, 0.07), mat: std({ color: 0xf7f7f4, roughness: 0.6 }) },
      franja: { geo: new THREE.BoxGeometry(0.078, 0.06, 0.073), mat: std({ roughness: 0.5 }) },
      vaso: { geo: new THREE.CylinderGeometry(0.042, 0.034, 0.075, 12), mat: std({ color: 0xfbfbf8, roughness: 0.5 }) },
      tapa: { geo: new THREE.CylinderGeometry(0.044, 0.044, 0.01, 12), mat: std({ roughness: 0.3, metalness: 0.4 }) },
      queso: { geo: new THREE.CylinderGeometry(0.07, 0.07, 0.06, 3, 1, false, 0, Math.PI * 0.6), mat: std({ roughness: 0.7 }) },
    };
    for (const p of Object.values(piezas)) p.lista = [];
    const ZUMOS = ["#ff8a1d", "#e8402f", "#f4c430", "#5cb85c"].map(C), TAPONES = ["#2a6fdb", "#e7566d", "#2f9a5c"].map(C);
    const LECHE = ["#2a6fdb", "#2a6fdb", "#e7566d", "#2f9a5c", "#8e5bd6"].map(C), YOGUR = ["#e7566d", "#f4c430", "#8e5bd6", "#5cc7ac", "#ff8a3d"].map(C);
    const QUESO = ["#f2c14e", "#f6d77a", "#e9a93c"].map(C);
    this.posV.forEach((x, v) => {
      for (let n = 0; n < 4; n++) {
        const y0 = 0.465 + n * 0.42, familia = (n + v) % 4;
        let k = 0;
        for (let s = -ANCHO_V / 2 + 0.14; s < ANCHO_V / 2 - 0.1; s += familia === 3 ? 0.17 : 0.1, k++) {
          for (const fz of [0.2, 0.36, 0.52]) {
            const px = x + s, pz = Z_MURO + fz;
            if (familia === 0) {
              const c = ZUMOS[Math.floor(k / 3) % ZUMOS.length];
              piezas.botella.lista.push([px, y0 + 0.12, pz, c]);
              piezas.tapon.lista.push([px, y0 + 0.255, pz, TAPONES[Math.floor(k / 3) % TAPONES.length]]);
            } else if (familia === 1) {
              piezas.brick.lista.push([px, y0 + 0.1, pz, null]);
              piezas.franja.lista.push([px, y0 + 0.11, pz, LECHE[Math.floor(k / 4) % LECHE.length]]);
            } else if (familia === 2) {
              for (const dy of [0, 0.085]) {
                piezas.vaso.lista.push([px, y0 + 0.038 + dy, pz, null]);
                piezas.tapa.lista.push([px, y0 + 0.08 + dy, pz, YOGUR[Math.floor(k / 3) % YOGUR.length]]);
              }
            } else {
              piezas.queso.lista.push([px, y0 + 0.03, pz, QUESO[k % QUESO.length]]);
            }
          }
        }
      }
    });
    for (const p of Object.values(piezas)) {
      if (!p.lista.length) continue;
      const m = new THREE.InstancedMesh(p.geo, p.mat, p.lista.length);
      p.lista.forEach(([x, y, z, c], i) => { m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.identity(), S.set(1, 1, 1))); if (c) m.setColorAt(i, c); });
      g.add(m);
    }
    // Tiras de precios en el canto de cada estante (blanco con banda amarilla).
    const precios = new THREE.InstancedMesh(new THREE.BoxGeometry(ANCHO_V - 0.1, 0.035, 0.01), std({ color: 0xf4e7a1, roughness: 0.6 }), nEst);
    let pe = 0;
    for (const x of this.posV) for (let n = 0; n < 4; n++) precios.setMatrixAt(pe++, M.compose(P.set(x, 0.445 + n * 0.42, Z_MURO + 0.4 + (FONDO_V - 0.15) / 2 + 0.005), Q.identity(), S.set(1, 1, 1)));
    g.add(precios);
    // Cristal: puertas con marco y una capa de escarcha encima (shader: crece desde los bordes del marco).
    this.escarcha = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { hielo: { value: 0 }, t: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float hielo, t; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 q = vUv * vec2(1.0, 1.7);
          float borde = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)) * 2.0;
          float n = ruido(q * 6.0) * 0.7 + ruido(q * 17.0) * 0.3;
          // Escarcha desde el marco hacia dentro, con borde irregular; el centro del cristal queda limpio.
          float f = smoothstep(hielo * 0.42, hielo * 0.42 - 0.16, borde + (n - 0.5) * 0.3);
          float cristales = smoothstep(0.78, 0.86, ruido(q * 38.0)) * f;
          vec3 col = mix(vec3(0.8, 0.9, 1.0), vec3(1.0), cristales);
          float a = 0.07 + f * 0.7 + cristales * 0.2;
          gl_FragColor = vec4(col, a * min(1.0, hielo * 3.0 + 0.4));
        }`,
    });
    const marco = std({ color: 0x3a3f46, metalness: 0.6, roughness: 0.35 });
    for (const x of this.posV) for (const dx of [-ANCHO_V / 4, ANCHO_V / 4]) {
      const vid = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO_V / 2 - 0.06, ALTO_V - 0.35), this.escarcha);
      vid.position.set(x + dx, (ALTO_V + 0.2) / 2, Z_MURO + FONDO_V + 0.01); vid.renderOrder = 3; g.add(vid);
      malla(new THREE.BoxGeometry(0.035, ALTO_V - 0.3, 0.04), marco, x + dx + ANCHO_V / 4 - 0.02, (ALTO_V + 0.2) / 2, Z_MURO + FONDO_V + 0.02, g);
      malla(new THREE.BoxGeometry(0.03, 0.5, 0.05), std({ color: 0xc9ced4, metalness: 1, roughness: 0.2 }), x + dx - ANCHO_V / 4 + 0.12, 1.15, Z_MURO + FONDO_V + 0.05, g);
    }
    // Góndola baja enfrente (pasillo de súper) con producto seco.
    malla(new THREE.BoxGeometry(9, 1.3, 1.0), std({ color: 0xdfe3e7, roughness: 0.6 }), -0.8, 0.65, 2.4, g);
    const cajas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.32, 0.2), std({ roughness: 0.7 }), 60);
    for (let k = 0; k < 60; k++) {
      const fila = k % 2, s = Math.floor(k / 2);
      cajas.setMatrixAt(k, M.compose(P.set(-5.1 + s * 0.29, 0.25 + fila * 0.45, 1.86), Q.identity(), S.set(1, 1, 1)));
      cajas.setColorAt(k, [...ZUMOS, ...LECHE, ...QUESO][(k * 7) % 12]);
    }
    g.add(cajas);

    // Pantalla de temperatura sobre las vitrinas.
    this.temp = new Pantalla(1.5, 0.5);
    this.temp.poner("12 °C", "#ff3b30");
    // Cuelga del techo por delante de las tuberías, sobre la vitrina del centro.
    this.temp.mesh.position.set(this.posV[2], 2.8, Z_MURO + 0.64);
    g.add(this.temp.mesh);
    malla(new THREE.BoxGeometry(1.6, 0.6, 0.05), std({ color: 0x15181c, roughness: 0.5 }), this.posV[2], 2.8, Z_MURO + 0.61, g);
    for (const dx of [-0.6, 0.6]) malla(new THREE.CylinderGeometry(0.01, 0.01, 0.5), std({ color: 0x9aa3ad, metalness: 0.8 }), this.posV[2] + dx, 3.35, Z_MURO + 0.61, g);

    // ---------- 1 · Central de frío (compresor) al fondo ----------
    const compresor = new THREE.Group(); compresor.position.set(-7.2, 0, -2.0); g.add(compresor);
    const chapa = std({ color: 0x9aa3ad, metalness: 0.55, roughness: 0.4 });
    malla(new THREE.BoxGeometry(1.0, 1.5, 1.8), chapa, 0, 0.75, 0, compresor);
    this.ventiladores = [];
    for (const dz of [-0.45, 0.45]) {
      malla(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 24), std({ color: 0x2b3037, roughness: 0.6 }), 0.51, 1.0, dz, compresor).rotation.z = Math.PI / 2;
      const aspas = new THREE.Group(); aspas.position.set(0.54, 1.0, dz); compresor.add(aspas);
      for (let a = 0; a < 4; a++) { const b = malla(new THREE.BoxGeometry(0.02, 0.6, 0.1), std({ color: 0x5b636d, metalness: 0.5 }), 0, 0, 0, aspas); b.rotation.x = (a * Math.PI) / 4; }
      this.ventiladores.push(aspas);
    }
    malla(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 16), std({ color: 0x2f6b4f, roughness: 0.5 }), 0.75, 0.25, 0.4, compresor); // compresor «scroll» verde
    compresor.scale.setScalar(0.001); compresor.visible = false;
    this.compresor = compresor;

    // ---------- 2 · Gas refrigerante y tuberías de cobre por el techo ----------
    const gas = new THREE.Group(); gas.position.set(-6.3, 0, -0.6); g.add(gas);
    malla(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 16), std({ color: 0x7fb6e0, roughness: 0.35, metalness: 0.4 }), 0, 0.3, 0, gas);
    malla(new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x7fb6e0, roughness: 0.35, metalness: 0.4 }), 0, 0.6, 0, gas);
    malla(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), std({ color: 0xc9a227, metalness: 1, roughness: 0.3 }), 0, 0.82, 0, gas);
    gas.scale.setScalar(0.001); gas.visible = false;
    this.gas = gas;
    const v = (a, b, c) => new THREE.Vector3(a, b, c);
    this.mangueras = [
      new Tubo([v(-6.3, 0.88, -0.6), v(-6.4, 1.3, -1.0), v(-6.75, 1.2, -1.6)], 0.022, std({ color: 0x2a6fdb, roughness: 0.6 }), { segmentos: 30, lados: 6 }),
      new Tubo([v(-6.3, 0.88, -0.6), v(-6.2, 1.2, -1.2), v(-6.7, 1.0, -2.4)], 0.022, std({ color: 0xd8322f, roughness: 0.6 }), { segmentos: 30, lados: 6 }),
    ];
    // Cobre: de la central sube al techo y corre sobre las vitrinas, con una bajada a cada una.
    this.cobre = std({ color: 0xd9824c, metalness: 0.45, roughness: 0.35, emissive: 0x6fd0ff, emissiveIntensity: 0 });
    const pts = [v(-7.2, 1.5, -2.0), v(-7.2, 3.3, -2.0), v(-6.6, 3.3, Z_MURO + 0.45)];
    for (const x of this.posV) pts.push(v(x - 0.4, 3.3, Z_MURO + 0.45), v(x - 0.4, 2.45, Z_MURO + 0.45), v(x, 2.45, Z_MURO + 0.45), v(x + 0.4, 2.45, Z_MURO + 0.45), v(x + 0.4, 3.3, Z_MURO + 0.45));
    this.cobreTubo = new Tubo(pts, 0.03, this.cobre, { curva: false, segmentos: 260, lados: 6 });
    g.add(this.cobreTubo.mesh, ...this.mangueras.map((m) => m.mesh));

    // ---------- 3 · Termostato en el lateral de la primera vitrina ----------
    const termo = new THREE.Group(); termo.position.set(this.posV[VITRINAS - 1] + ANCHO_V / 2 + 0.06, 1.55, Z_MURO + FONDO_V - 0.1); g.add(termo);
    termo.rotation.y = Math.PI / 2;
    malla(new THREE.BoxGeometry(0.34, 0.2, 0.06), std({ color: 0x15181c, roughness: 0.5 }), 0, 0, 0, termo);
    this.termoPantalla = new Pantalla(0.24, 0.1, { px: 128 });
    this.termoPantalla.poner("", "#ff3b30");
    this.termoPantalla.mesh.position.z = 0.032; termo.add(this.termoPantalla.mesh);
    termo.scale.setScalar(0.001); termo.visible = false;
    this.termo = termo;

    capaInterior(g);
    g.visible = false;
    scene.add(g);
    this.pasos = [() => this.ponerCompresor(), () => this.cargarGas(), () => this.ponerTermostato()];
    this.ruidos = ["frio1", "frio2", "frio3"];
  }

  // Vista del trabajo: desde el pasillo, en diagonal hacia las vitrinas y la central del fondo.
  get plano() { const O = this.O; return { x: O.x - 2.6, y: O.y + 1.4, z: O.z - 2.2, dist: 8.2, alto: 1.5, yaw: 1.05 }; }
  // Gran final: la cámara se acerca a las vitrinas escarchadas con la temperatura encima.
  get planoFinal() { const O = this.O; return { x: O.x + 0.3, y: O.y + 1.8, z: O.z - 3.0, dist: 5.6, alto: 0.4, yaw: 0.45 }; }

  entrar(v) { this.g.visible = v; }
  todo(v) {
    this.g.visible = v;
    for (const o of [this.compresor, this.gas, this.termo]) { o.visible = v; o.scale.setScalar(v ? 1 : 0.001); }
    for (const t of [this.cobreTubo, ...this.mangueras]) t.crecer(v ? 1 : 0);
  }

  async ponerCompresor() {
    await aparecer(this.compresor, 0.5);
    this.giro = 1; // arrancan los ventiladores
    await wait(0.8);
  }

  async cargarGas() {
    await aparecer(this.gas, 0.4);
    await tween(0.5, (_e, t) => { for (const m of this.mangueras) m.crecer(t); }, (t) => t);
    await tween(1.6, (_e, t) => { this.cobreTubo.crecer(t); this.cobre.emissiveIntensity = 0.35 * t; }, (t) => t);
    this.audio?.efecto("clic", 0.6);
  }

  async ponerTermostato() {
    await aparecer(this.termo, 0.4);
    this.termoPantalla.poner("2.0", "#ff3b30");
    await tween(0.6, (e) => { this.interiorV.emissiveIntensity = e * 0.55; });
  }

  // Gran final: escarcha en el cristal de todas las vitrinas y la temperatura baja a 2 °C.
  async final() {
    await tween(2.2, (e) => {
      this.escarcha.uniforms.hielo.value = e;
      const grados = 12 - 10 * e;
      this.temp.poner(`${grados.toFixed(0)} °C`, e < 0.98 ? (e < 0.5 ? "#ffb02e" : "#6fd0ff") : "#6fd0ff");
      this.cobre.emissiveIntensity = 0.35 + 0.4 * Math.sin(e * Math.PI);
    });
    this.temp.poner("2 °C", "#6fd0ff");
    await wait(0.8);
  }

  update(dt) {
    if (!this.g.visible) return;
    this.escarcha.uniforms.t.value += dt;
    if (this.giro) for (const a of this.ventiladores) a.rotation.x += dt * 14;
  }
}

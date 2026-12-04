// Escena de la misión «Centro de datos» (electricista): sala de servidores con dos filas de racks.
//   1 · bandeja portacables: los tramos bajan del techo y se encajan sobre cada fila
//   2 · cable de red: los cables se tienden solos por la bandeja y bajan a cada rack
//   3 · regleta de rack (PDU): una regleta por rack, se enciende su piloto
//   final: los racks arrancan en cascada por el pasillo con LEDs verdes y la cámara recorre el pasillo
//
// La sala está bajo tierra, en la capa 1 (solo se ve al entrar, con fundido). Racks, LEDs, tramos y
// bajantes son InstancedMesh: unas 15 draw calls para toda la sala.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=c9be13e-2612041823";
import { std, capaInterior, sala, texCanvas, texBaldosa, Tubo, Pantalla } from "./escena.js?v=c9be13e-2612041823";

const N = 11;               // racks por fila
const PASO = 0.64;          // separación entre racks (m)
const FILA_Z = 1.2;         // eje de cada fila respecto al pasillo (pasillo frío de 1,2 m: caben las dos filas en vertical)
const ALTO_RACK = 2.05, FONDO = 1.05, ANCHO = 0.6;
const TECHO = 3.2, Y_BANDEJA = 2.5;
const LEDS = 14;            // pilotos por rack
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const C = new THREE.Color();
const OFF = new THREE.Color(0x101418);

export class InstalacionDatos {
  constructor(scene, sitio, audio) {
    this.audio = audio;
    this.interior = true;
    const O = new THREE.Vector3(sitio.puerta.x, -300, sitio.puerta.z);
    this.O = O;
    const g = new THREE.Group(); g.position.copy(O); this.g = g;

    // ---------- Sala: suelo técnico perforado, paredes gris claro, techo con luminarias ----------
    const suelo = texBaldosa("#b4bcc6", "#7d8794", { puntos: true }); suelo.repeat.set(30, 12);
    const techo = texBaldosa("#d9dee4", "#b3bbc5", { grosor: 2 }); techo.repeat.set(18, 7);
    g.add(sala(18, 7, TECHO, {
      suelo: std({ map: suelo, roughness: 0.55, metalness: 0.15 }),
      pared: std({ color: 0x7f8b9a, roughness: 0.9 }),
      techo: std({ map: techo, roughness: 0.9 }),
    }));
    const luz = new THREE.MeshBasicMaterial({ color: 0xf2f7ff });
    for (const z of [-2.4, 0, 2.4]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(13, 0.03, 0.22), luz);
      l.position.set(-0.5, TECHO - 0.02, z); g.add(l);
    }
    // Rejilla de climatización en el suelo del pasillo (pasillo frío) y franja amarilla de seguridad.
    const rejilla = texCanvas(64, 64, (c, w) => { c.fillStyle = "#7b858f"; c.fillRect(0, 0, w, w); c.fillStyle = "#3d454e"; for (let y = 4; y < w; y += 8) c.fillRect(4, y, w - 8, 4); }, { repetir: [1, 1] });
    for (let k = 0; k < 6; k++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), std({ map: rejilla, roughness: 0.7, metalness: 0.4 }));
      r.rotation.x = -Math.PI / 2; r.position.set(-3 + k * 1.28, 0.003, 0); g.add(r);
    }

    // ---------- Racks: puerta perforada hacia el pasillo ----------
    const puerta = texCanvas(128, 256, (c, w, h) => {
      c.fillStyle = "#15181c"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#2b3037";
      for (let y = 18; y < h - 14; y += 5) for (let x = 12 + ((y / 5) % 2) * 2.5; x < w - 16; x += 5) c.fillRect(x, y, 2.2, 2.2);
      c.fillStyle = "#9aa3ad"; c.fillRect(w - 13, h * 0.42, 4, 34); // tirador
      c.fillStyle = "#0c0e10"; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6);
    });
    const negro = std({ color: 0x1a1d21, roughness: 0.6, metalness: 0.5 });
    const frente = std({ map: puerta, roughness: 0.5, metalness: 0.6 });
    this.racks = new THREE.InstancedMesh(new THREE.BoxGeometry(ANCHO, ALTO_RACK, FONDO), [negro, negro, negro, negro, frente, negro], N * 2);
    this.posRack = [];
    let i = 0;
    for (const lado of [-1, 1]) for (let k = 0; k < N; k++) {
      const x = -4.6 + k * PASO, z = lado * FILA_Z;
      // El frente (+z del modelo) mira al pasillo (z = 0).
      Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, lado < 0 ? 0 : Math.PI);
      this.racks.setMatrixAt(i++, M.compose(P.set(x, ALTO_RACK / 2, z), Q, S.set(1, 1, 1)));
      this.posRack.push({ x, z, lado, k });
    }
    g.add(this.racks);
    // Pilotos: columna de LEDs en cada puerta. Apagados hasta el final.
    this.leds = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.03), new THREE.MeshBasicMaterial({ toneMapped: false }), N * 2 * LEDS);
    let j = 0;
    for (const r of this.posRack) for (let n = 0; n < LEDS; n++) {
      const zf = r.z - r.lado * (FONDO / 2 + 0.004);
      Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, r.lado < 0 ? 0 : Math.PI);
      const col = n % 2, fila = Math.floor(n / 2);
      this.leds.setMatrixAt(j, M.compose(P.set(r.x - r.lado * (-0.17 + col * 0.09), 0.42 + fila * 0.24, zf), Q, S.set(1, 1, 1)));
      this.leds.setColorAt(j++, OFF);
    }
    g.add(this.leds);
    this.ledFase = Array.from({ length: j }, (_, n) => ((n * 7919) % 97) / 97);
    this.encendidos = 0; // 0..1: hasta dónde ha llegado la cascada del final

    // ---------- 1 · Bandeja portacables (rejilla amarilla) sobre cada fila ----------
    const amarillo = std({ color: 0xe8c22e, roughness: 0.45, metalness: 0.55 });
    const fondoB = new THREE.BoxGeometry(PASO, 0.015, 0.34), lateral = new THREE.BoxGeometry(PASO, 0.07, 0.015);
    // Un tramo = fondo + dos laterales fusionados en una geometría.
    const tramo = mergeSimple([fondoB, lateral.clone().translate(0, 0.035, 0.17), lateral.clone().translate(0, 0.035, -0.17)]);
    this.tramos = new THREE.InstancedMesh(tramo, amarillo, N * 2 + 4);
    this.posTramo = [];
    for (const lado of [-1, 1]) for (let k = 0; k < N; k++) this.posTramo.push([-4.6 + k * PASO, lado * FILA_Z, 0]);
    // Tramo transversal sobre el pasillo, al fondo (por ahí llegan los cables del armario de comunicaciones).
    for (let k = 0; k < 4; k++) this.posTramo.push([-5.25, -0.9 + k * 0.6, 1]);
    this.tramos.count = 0;
    this.tramos.frustumCulled = false;
    g.add(this.tramos);
    // Varillas que cuelgan del techo (aparecen con la bandeja).
    this.varillas = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, TECHO - Y_BANDEJA), std({ color: 0x9aa3ad, metalness: 0.8, roughness: 0.3 }), 16);
    let v = 0;
    for (const lado of [-1, 1]) for (let k = 0; k < 8; k++) {
      this.varillas.setMatrixAt(v++, M.compose(P.set(-4.6 + k * PASO * 1.45, (TECHO + Y_BANDEJA) / 2, lado * FILA_Z), Q.identity(), S.set(1, 1, 1)));
    }
    this.varillas.visible = false;
    g.add(this.varillas);
    // Armario de comunicaciones al fondo, de donde salen los cables.
    const armario = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 1.0), [negro, negro, negro, negro, frente, negro]);
    armario.position.set(-6.2, 1.1, 0); armario.rotation.y = Math.PI / 2; g.add(armario);

    // ---------- 2 · Cables de red: tres por fila, por la bandeja, y una bajante a cada rack ----------
    const COLORES = [0x2a6fdb, 0x2a6fdb, 0x5cc7ac];
    this.cables = [];
    for (const lado of [-1, 1]) COLORES.forEach((col, n) => {
      const dz = (n - 1) * 0.08, y = Y_BANDEJA + 0.03 + (n === 1 ? 0.02 : 0);
      const pts = [
        new THREE.Vector3(-6.2, 2.2, 0), new THREE.Vector3(-6.0, Y_BANDEJA + 0.03, lado * 0.25),
        new THREE.Vector3(-5.25, y, lado * (FILA_Z - 0.2) + dz), new THREE.Vector3(-4.9, y, lado * FILA_Z + dz),
        new THREE.Vector3(-4.6 + (N - 1) * PASO + 0.2, y, lado * FILA_Z + dz),
      ];
      const t = new Tubo(pts, 0.018, std({ color: col, roughness: 0.55, emissive: col, emissiveIntensity: 0 }), { segmentos: 90, lados: 6 });
      g.add(t.mesh); this.cables.push(t);
    });
    // Bajantes: de la bandeja al techo de cada rack.
    this.bajantes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1), std({ color: 0x2a6fdb, roughness: 0.6 }), N * 2);
    this.bajantes.count = 0; this.bajantes.frustumCulled = false;
    g.add(this.bajantes);

    // ---------- 3 · Regletas (PDU): tira roja vertical a un lado de cada puerta, con piloto ----------
    this.pdus = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 1.55, 0.04), std({ color: 0x8a2522, roughness: 0.5, metalness: 0.3 }), N * 2);
    this.pdus.count = 0; this.pdus.frustumCulled = false;
    g.add(this.pdus);
    this.pilotos = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0x48a8ff, toneMapped: false }), N * 2);
    this.pilotos.count = 0; this.pilotos.frustumCulled = false;
    g.add(this.pilotos);
    // Pantalla del cuadro general al fondo: tensión de la sala.
    this.pantalla = new Pantalla(0.9, 0.36);
    this.pantalla.poner("— — —", "#ff3b30");
    this.pantalla.mesh.position.set(-6.75, 2.55, 0); this.pantalla.mesh.rotation.y = Math.PI / 2;
    g.add(this.pantalla.mesh);

    capaInterior(g);
    g.visible = false;
    scene.add(g);
    this.pasos = [() => this.bandeja(), () => this.cablear(), () => this.regletas()];
    this.ruidos = ["datos1", "datos2", "datos3"];
  }

  // Vista del trabajo: desde la entrada, alta (cerca del techo) mirando por el pasillo: se ven las dos filas
  // de racks y, por encima, la bandeja y los cables.
  get plano() { const O = this.O; return { x: O.x - 1.8, y: O.y + 1.1, z: O.z, dist: 7.2, alto: 1.9, yaw: Math.PI / 2 }; }
  // Gran final: la cámara baja a la altura de los ojos y avanza por el pasillo entre los LEDs.
  get planoFinal() { const O = this.O; return { x: O.x - 3.4, y: O.y + 1.25, z: O.z, dist: 5.6, alto: 0.25, yaw: Math.PI / 2 + 0.05 }; }

  entrar(v) { this.g.visible = v; }
  todo(v) {
    this.g.visible = v;
    this.tramos.count = v ? this.posTramo.length : 0; this.varillas.visible = v;
    for (const c of this.cables) c.crecer(v ? 1 : 0);
    this.bajantes.count = this.pdus.count = this.pilotos.count = v ? N * 2 : 0;
  }

  async bandeja() {
    this.varillas.visible = true;
    const n = this.posTramo.length;
    const dur = 0.35, paso = 1.7 / n;
    await tween(1.7 + dur, (_e, t) => {
      const tt = t * (1.7 + dur);
      let visibles = 0;
      for (let k = 0; k < n; k++) {
        const lt = (tt - k * paso) / dur;
        if (lt <= 0) break;
        const e = Math.min(1, lt), ease = 1 - (1 - e) ** 3;
        const [x, z, giro] = this.posTramo[k];
        Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, giro ? Math.PI / 2 : 0);
        this.tramos.setMatrixAt(k, M.compose(P.set(x, Y_BANDEJA + (1 - ease) * 0.6, z), Q, S.set(1, 1, 1)));
        visibles = k + 1;
      }
      this.tramos.count = visibles;
      this.tramos.instanceMatrix.needsUpdate = true;
    }, (t) => t);
    this.audio?.efecto("clic");
  }

  async cablear() {
    // Los cables avanzan por la bandeja; cuando el frente pasa por encima de un rack, baja su cable.
    const xIni = -5.0, xFin = -4.6 + (N - 1) * PASO;
    await tween(1.8, (_e, t) => {
      for (const c of this.cables) c.crecer(t);
      const frente = xIni + (xFin - xIni) * Math.min(1, t * 1.08);
      let n = 0;
      for (const r of this.posRack) {
        if (r.x > frente) continue;
        const largo = Y_BANDEJA - ALTO_RACK;
        this.bajantes.setMatrixAt(n++, M.compose(P.set(r.x + 0.12, ALTO_RACK + largo / 2, r.z + r.lado * 0.2), Q.identity(), S.set(1, largo, 1)));
      }
      this.bajantes.count = n;
      this.bajantes.instanceMatrix.needsUpdate = true;
    }, (t) => t);
    this.audio?.efecto("clic", 0.6);
  }

  async regletas() {
    const n = this.posRack.length;
    await tween(1.3, (_e, t) => {
      const visibles = Math.min(n, Math.floor(t * n * 1.05));
      for (let k = 0; k < visibles; k++) {
        const r = this.posRack[k];
        const zf = r.z - r.lado * (FONDO / 2 + 0.03);
        Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, r.lado < 0 ? 0 : Math.PI);
        this.pdus.setMatrixAt(k, M.compose(P.set(r.x + r.lado * 0.25, 1.0, zf), Q, S.set(1, 1, 1)));
        this.pilotos.setMatrixAt(k, M.compose(P.set(r.x + r.lado * 0.25, 1.72, zf - r.lado * 0.027), Q, S.set(1, 1, 1)));
      }
      this.pdus.count = this.pilotos.count = visibles;
      this.pdus.instanceMatrix.needsUpdate = this.pilotos.instanceMatrix.needsUpdate = true;
    }, (t) => t);
    this.pantalla.poner("230 V", "#2bd47a");
  }

  // Gran final: cascada de LEDs verdes por el pasillo (desde el fondo hacia la cámara) y cables que brillan.
  async final() {
    await tween(1.6, (e) => {
      this.encendidos = e;
      for (const c of this.cables) c.mesh.material.emissiveIntensity = 0.5 * Math.sin(e * Math.PI) + 0.15;
    }, (t) => t);
    await wait(1.4);
  }

  update(dt) {
    if (!this.g.visible || this.encendidos <= 0) return;
    this.t = (this.t || 0) + dt;
    // Cada rack se enciende cuando le llega la cascada (empieza en el fondo, k = 0); luego sus LEDs parpadean.
    let j = 0;
    for (const r of this.posRack) {
      const llega = r.k / (N - 1) * 0.85;
      const on = this.encendidos >= llega;
      for (let n = 0; n < LEDS; n++, j++) {
        if (!on) { this.leds.setColorAt(j, OFF); continue; }
        const f = this.ledFase[j];
        const blink = Math.sin(this.t * (6 + f * 18) + f * 40) > -0.35 ? 1 : 0.25;
        if (n === 0) C.setRGB(0.2, 1.6, 0.5);                               // piloto de encendido: verde fijo
        else if (f > 0.9) C.setRGB(1.6, 0.9, 0.1).multiplyScalar(blink);    // alguno ámbar
        else if (f > 0.75) C.setRGB(0.2, 0.7, 1.8).multiplyScalar(blink);   // actividad de red: azul
        else C.setRGB(0.15, 1.5, 0.45).multiplyScalar(blink);
        this.leds.setColorAt(j, C);
      }
    }
    this.leds.instanceColor.needsUpdate = true;
  }
}

// Fusión mínima de BoxGeometry no indexadas (evita cargar BufferGeometryUtils solo para esto).
function mergeSimple(geos) {
  const nonIdx = geos.map((g) => g.toNonIndexed());
  const out = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "uv"]) {
    const arrs = nonIdx.map((g) => g.attributes[k].array);
    const total = arrs.reduce((a, b) => a + b.length, 0);
    const buf = new Float32Array(total);
    let o = 0; for (const a of arrs) { buf.set(a, o); o += a.length; }
    out.setAttribute(k, new THREE.BufferAttribute(buf, nonIdx[0].attributes[k].itemSize));
  }
  return out;
}

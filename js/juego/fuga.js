// Escena de la misión «Fuga en el baño» (fontanero, aviso del seguro): mancha de humedad en la pared.
//   1 · detector de fugas: la pared se vuelve de rayos X; se ven las tuberías y el agua saliendo a chorro
//   2 · llave de corte: aparece la llave, se gira la palanca y el chorro se para
//   3 · tubo multicapa: el tramo roto desaparece y el nuevo se tiende entre dos racores
//   final: el agua vuelve a correr por las tuberías, la pared se cierra y la mancha se seca
//
// Sala interior bajo tierra en la capa 1 (fundido al entrar). Las tuberías están detrás de la pared del
// fondo: la pared es transparente a medias durante los rayos X y se ven a través de ella.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=c9be13e-2612041823";
import { Reflector } from "../../vendor/addons/objects/Reflector.js";
import { std, malla, capaInterior, texCanvas, Tubo, aparecer, CAPA_INTERIOR } from "./escena.js?v=c9be13e-2612041823";

// Baldosa hidráulica (suelo de baño de toda la vida): 4×4 piezas de 20 cm con tres dibujos distintos
// girados al azar, en azul marino, terracota, crema y verde agua. Dibujada una vez en un canvas.
function texHidraulica() {
  return texCanvas(512, 512, (c, w) => {
    const T = w / 4, AZUL = "#1f3a5f", TERRA = "#c8643b", CREMA = "#efe6d2", VERDE = "#3f8f8a";
    let s = 3; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      c.save(); c.translate(i * T + T / 2, j * T + T / 2); c.rotate(Math.floor(rnd() * 4) * Math.PI / 2);
      const h = T / 2;
      c.fillStyle = CREMA; c.fillRect(-h, -h, T, T);
      const tipo = (i + j) % 3;
      if (tipo === 0) {        // flor de cuatro pétalos con centro terracota
        c.fillStyle = AZUL;
        for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.ellipse(0, -h * 0.45, h * 0.22, h * 0.42, 0, 0, 7); c.fill(); }
        c.fillStyle = TERRA; c.beginPath(); c.arc(0, 0, h * 0.2, 0, 7); c.fill();
      } else if (tipo === 1) { // rombos concéntricos
        for (const [r, col] of [[0.95, AZUL], [0.72, CREMA], [0.5, VERDE], [0.28, CREMA]]) {
          c.fillStyle = col; c.beginPath(); c.moveTo(0, -h * r); c.lineTo(h * r, 0); c.lineTo(0, h * r); c.lineTo(-h * r, 0); c.fill();
        }
      } else {                 // cuartos de círculo en las esquinas (forman círculos entre piezas)
        c.fillStyle = TERRA;
        for (const [x, y] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, h * 0.55, 0, 7); c.fill(); }
        c.fillStyle = AZUL; c.beginPath(); c.arc(0, 0, h * 0.32, 0, 7); c.fill();
      }
      // Desgaste suave y junta fina.
      c.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.06})`; c.fillRect(-h, -h, T, T);
      c.strokeStyle = "rgba(60,50,40,0.55)"; c.lineWidth = 2; c.strokeRect(-h, -h, T, T);
      c.restore();
    }
  }, { repetir: [1, 1] });
}

const ANCHO = 5, FONDO = 5, ALTO = 2.7;
const ZP = -FONDO / 2;            // pared del fondo (la de la fuga)
const ZT = ZP - 0.1;              // tuberías, 10 cm dentro de la pared
const YT = 0.95;                  // altura de la tubería horizontal
const XF = 0.42;                  // dónde está la fuga
const GOTAS = 90;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);

export class InstalacionFuga {
  constructor(scene, sitio, audio) {
    this.audio = audio;
    this.interior = true;
    const O = new THREE.Vector3(sitio.puerta.x, -300, sitio.puerta.z);
    this.O = O;
    const g = new THREE.Group(); g.position.copy(O); this.g = g;

    // ---------- Baño: suelo de gres, alicatado blanco hasta media altura, pintura azul pálido arriba ----------
    const suelo = texHidraulica(); suelo.repeat.set(FONDO / 0.8, FONDO / 0.8); // piezas de 20 cm
    const pl = (w, h, mat, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); g.add(m); return m; };
    pl(ANCHO, FONDO, std({ map: suelo, roughness: 0.45 }), 0, 0, 0, 0, -Math.PI / 2);
    pl(ANCHO, FONDO, std({ color: 0xf2f2ee, roughness: 0.9 }), 0, ALTO, 0, 0, Math.PI / 2);
    const alicatado = (rep) => texCanvas(256, 256, (c, w, h) => {
      c.fillStyle = "#dfe9ef"; c.fillRect(0, 0, w, h);                // pintura de arriba
      c.fillStyle = "#f7f8f8"; c.fillRect(0, h * 0.45, w, h * 0.55);  // azulejo
      c.fillStyle = "#cfd6db";
      for (let x = 0; x <= w; x += 16) c.fillRect(x, h * 0.45, 1.5, h * 0.55);
      for (let y = h * 0.45; y <= h; y += 16) c.fillRect(0, y, w, 1.5);
      c.fillStyle = "#2a6fdb"; c.fillRect(0, h * 0.45 - 4, w, 5);   // cenefa azul
    }, { repetir: rep });
    const pared = std({ map: alicatado([1, 1]), roughness: 0.4 });
    pl(FONDO, ALTO, pared, -ANCHO / 2, ALTO / 2, 0, Math.PI / 2);
    pl(FONDO, ALTO, pared, ANCHO / 2, ALTO / 2, 0, -Math.PI / 2);
    pl(ANCHO, ALTO, pared, 0, ALTO / 2, FONDO / 2, Math.PI);
    // Pared de la fuga: se vuelve transparente con los rayos X (por eso es un material aparte).
    this.paredFuga = std({ map: alicatado([1, 1]), roughness: 0.4, transparent: true, opacity: 1 });
    pl(ANCHO, ALTO, this.paredFuga, 0, ALTO / 2, ZP).renderOrder = 2;
    // Hueco de la pared (ladrillo oscuro) detrás de las tuberías.
    pl(ANCHO, ALTO, std({ color: 0x1b2a44, roughness: 0.95 }), 0, ALTO / 2, ZP - 0.25);
    // Mancha de humedad sobre la fuga.
    // Mancha de humedad: muchas manchas redondas difusas superpuestas (borde irregular y suave) y un
    // cerco algo más oscuro, como las de verdad.
    const mancha = texCanvas(256, 256, (c, w) => {
      let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 70; k++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * w * 0.26;
        const x = w / 2 + Math.cos(a) * d, y = w * 0.56 + Math.sin(a) * d * 0.9, r = w * (0.06 + rnd() * 0.1);
        const gr = c.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, "rgba(120,88,50,0.16)"); gr.addColorStop(0.75, "rgba(110,80,45,0.12)"); gr.addColorStop(1, "rgba(110,80,45,0)");
        c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
      const gr = c.createRadialGradient(w / 2, w * 0.6, w * 0.05, w / 2, w * 0.58, w * 0.3);
      gr.addColorStop(0, "rgba(90,64,36,0.35)"); gr.addColorStop(1, "rgba(90,64,36,0)");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
    });
    this.matMancha = new THREE.MeshBasicMaterial({ map: mancha, transparent: true, depthWrite: false, opacity: 1 });
    pl(1.1, 1.1, this.matMancha, XF + 0.05, 1.25, ZP + 0.01).renderOrder = 3;

    // ---------- Lavabo, espejo, inodoro y toallero ----------
    const loza = std({ color: 0xfbfbfa, roughness: 0.2 });
    const cromo = std({ color: 0xe8ecef, metalness: 1, roughness: 0.15 });
    malla(new THREE.BoxGeometry(0.62, 0.16, 0.46), loza, -0.55, 0.85, ZP + 0.23, g);
    malla(new THREE.CylinderGeometry(0.07, 0.09, 0.7, 12), loza, -0.55, 0.4, ZP + 0.18, g);
    malla(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8), cromo, -0.55, 1.0, ZP + 0.06, g);
    malla(new THREE.BoxGeometry(0.02, 0.02, 0.14), cromo, -0.55, 1.08, ZP + 0.12, g);
    // Espejo de verdad: refleja el baño (solo se dibuja estando dentro; su cámara ve la capa de la sala).
    malla(new THREE.BoxGeometry(0.66, 0.81, 0.02), std({ color: 0xc9ced4, metalness: 1, roughness: 0.25 }), -0.55, 1.65, ZP + 0.01, g);
    this.espejo = new Reflector(new THREE.PlaneGeometry(0.6, 0.75), { textureWidth: 512, textureHeight: 640, color: 0xd8e2e8 });
    this.espejo.position.set(-0.55, 1.65, ZP + 0.022);
    this.espejo.camera.layers.set(CAPA_INTERIOR);
    g.add(this.espejo);
    // Pared de enfrente (la que sale en el espejo): ventana con luz de día y una toalla amarilla colgada.
    const ventana = new THREE.Group(); ventana.position.set(-0.4, 1.6, FONDO / 2 - 0.02); ventana.rotation.y = Math.PI; g.add(ventana);
    malla(new THREE.PlaneGeometry(0.9, 1.0), new THREE.MeshBasicMaterial({ color: 0xdff1ff }), 0, 0, 0, ventana);
    const marcoV = std({ color: 0xffffff, roughness: 0.5 });
    for (const [w, h, x, y] of [[1.0, 0.06, 0, 0.53], [1.0, 0.06, 0, -0.53], [0.06, 1.1, 0.48, 0], [0.06, 1.1, -0.48, 0], [0.04, 1.0, 0, 0], [0.9, 0.04, 0, 0.1]]) malla(new THREE.BoxGeometry(w, h, 0.05), marcoV, x, y, 0.02, ventana);
    malla(new THREE.BoxGeometry(0.5, 0.03, 0.03), cromo, 0.7, 1.35, FONDO / 2 - 0.05, g);
    malla(new THREE.BoxGeometry(0.42, 0.7, 0.04), std({ color: 0xedcd45, roughness: 0.95 }), 0.7, 1.0, FONDO / 2 - 0.07, g);
    const inodoro = new THREE.Group(); inodoro.position.set(1.55, 0, ZP + 0.35); g.add(inodoro);
    malla(new THREE.CylinderGeometry(0.2, 0.17, 0.4, 16), loza, 0, 0.2, 0.1, inodoro);
    malla(new THREE.BoxGeometry(0.42, 0.42, 0.18), loza, 0, 0.62, -0.22, inodoro);
    malla(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16), std({ color: 0xffffff, roughness: 0.4 }), 0, 0.42, 0.1, inodoro);
    malla(new THREE.TorusGeometry(0.12, 0.012, 6, 20), cromo, -1.5, 1.2, ZP + 0.04, g);
    malla(new THREE.BoxGeometry(0.9, 0.02, 0.55), std({ color: 0x2a6fdb, roughness: 0.95 }), 0.2, 0.01, ZP + 1.0, g); // alfombrilla

    // ---------- Tuberías detrás de la pared ----------
    // Agua fría (azul claro) y caliente (rojo) en multicapa blanco con bandas; suben al lavabo.
    this.matFria = std({ color: 0x8ec5ff, roughness: 0.4, emissive: 0x2a8cff, emissiveIntensity: 0 });
    this.matCaliente = std({ color: 0xff8f80, roughness: 0.4, emissive: 0xff4a2a, emissiveIntensity: 0 });
    const v = (x, y, z = ZT) => new THREE.Vector3(x, y, z);
    this.fria = [
      new Tubo([v(-2.4, YT), v(XF - 0.25, YT)], 0.034, this.matFria, { curva: false, segmentos: 30 }),
      new Tubo([v(XF + 0.25, YT), v(2.4, YT)], 0.034, this.matFria, { curva: false, segmentos: 30 }),
      new Tubo([v(-0.62, YT), v(-0.62, 1.05)], 0.026, this.matFria, { curva: false, segmentos: 6 }),
    ];
    this.caliente = [
      new Tubo([v(-2.4, YT - 0.18), v(2.4, YT - 0.18)], 0.034, this.matCaliente, { curva: false, segmentos: 40 }),
      new Tubo([v(-0.48, YT - 0.18), v(-0.48, 1.05)], 0.026, this.matCaliente, { curva: false, segmentos: 8 }),
    ];
    for (const t of [...this.fria, ...this.caliente]) { t.crecer(1); g.add(t.mesh); }
    // Tramo roto (oscuro, con una grieta) donde está la fuga.
    this.roto = new THREE.Group(); this.roto.position.set(XF, YT, ZT); g.add(this.roto);
    const tramo = malla(new THREE.CylinderGeometry(0.034, 0.034, 0.5, 10), std({ color: 0x7a6a5a, roughness: 0.8 }), 0, 0, 0, this.roto);
    tramo.rotation.z = Math.PI / 2;
    malla(new THREE.BoxGeometry(0.04, 0.075, 0.075), std({ color: 0x2b1d14, roughness: 0.9 }), 0, 0.005, 0.01, this.roto);
    // Tramo nuevo (multicapa blanco) con dos racores de latón.
    this.nuevo = new Tubo([v(XF - 0.25, YT), v(XF + 0.25, YT)], 0.036, std({ color: 0xf4f6f7, roughness: 0.35, emissive: 0x8ec5ff, emissiveIntensity: 0.4 }), { curva: false, segmentos: 16 });
    g.add(this.nuevo.mesh);
    const laton = std({ color: 0xc9a227, metalness: 0.9, roughness: 0.3 });
    this.racores = [-1, 1].map((s) => { const r = malla(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 10), laton, XF + s * 0.25, YT, ZT, g); r.rotation.z = Math.PI / 2; r.scale.setScalar(0.001); r.visible = false; return r; });

    // ---------- Chorro de agua: gotas que salen de la grieta ----------
    this.gotas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 6, 4), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, toneMapped: false }), GOTAS);
    this.gotas.frustumCulled = false;
    this.estadoGotas = Array.from({ length: GOTAS }, (_, i) => ({ t: (i / GOTAS) * 0.9, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0 }));
    this.chorro = 1; // 1 = sale agua, 0 = cerrado
    g.add(this.gotas);
    // Charco al pie de la pared (dentro del hueco).
    this.charco = malla(new THREE.CircleGeometry(0.35, 20), std({ color: 0x5aa8e0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7 }), XF, 0.01, ZT - 0.05, g);
    this.charco.rotation.x = -Math.PI / 2;

    // ---------- 2 · Llave de corte (latón con palanca roja) ----------
    const llave = new THREE.Group(); llave.position.set(XF - 0.62, YT, ZT); g.add(llave);
    const cuerpo = malla(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12), laton, 0, 0, 0, llave); cuerpo.rotation.z = Math.PI / 2;
    malla(new THREE.SphereGeometry(0.05, 12, 8), laton, 0, 0, 0, llave);
    this.palanca = new THREE.Group(); this.palanca.position.set(0, 0.05, 0.02); llave.add(this.palanca);
    malla(new THREE.BoxGeometry(0.03, 0.03, 0.03), laton, 0, 0, 0, this.palanca);
    malla(new THREE.BoxGeometry(0.2, 0.025, 0.035), std({ color: 0xd8322f, roughness: 0.5 }), 0.1, 0.02, 0, this.palanca);
    llave.scale.setScalar(0.001); llave.visible = false;
    this.llave = llave;

    // ---------- 1 · Rayos X: rejilla azul que barre la pared ----------
    this.rayos = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { k: { value: 0 }, t: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float k, t; varying vec2 vUv;
        void main(){
          vec2 g = abs(fract(vUv * vec2(25.0, 13.5)) - 0.5);
          float rejilla = 1.0 - smoothstep(0.44, 0.5, max(g.x, g.y));
          float barrido = exp(-pow((vUv.x - fract(t * 0.35) * 1.3 + 0.15) * 9.0, 2.0));
          float borde = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          vec3 col = vec3(0.2, 0.65, 1.0) * (rejilla * 0.18 + barrido * 0.55 + 0.03);
          gl_FragColor = vec4(col * k * borde, 1.0);
        }`,
    });
    pl(ANCHO, ALTO, this.rayos, 0, ALTO / 2, ZP + 0.02).renderOrder = 4;
    // Lámpara del techo.
    malla(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, ALTO - 0.03, 0.4, g);

    capaInterior(g);
    g.visible = false;
    scene.add(g);
    this.pasos = [() => this.detectar(), () => this.cortar(), () => this.cambiarTramo()];
    this.ruidos = ["fuga1", "fuga2", "fuga3"];
  }

  // Vista del trabajo: de frente a la pared de la fuga, con el lavabo a la izquierda.
  get plano() { const O = this.O; return { x: O.x + 0.08, y: O.y + 1.1, z: O.z + ZP, dist: 3.8, alto: 0.2, yaw: 0 }; }
  // Gran final: la cámara se aparta y gira un poco; se ve el baño entero con la pared ya cerrada.
  get planoFinal() { const O = this.O; return { x: O.x + 0.25, y: O.y + 1.2, z: O.z + ZP, dist: 4.7, alto: 0.5, yaw: 0.32 }; }

  entrar(v) { this.g.visible = v; }
  todo(v) {
    this.g.visible = v;
    this.llave.visible = v; this.llave.scale.setScalar(v ? 1 : 0.001);
    for (const r of this.racores) { r.visible = v; r.scale.setScalar(v ? 1 : 0.001); }
    this.nuevo.crecer(v ? 1 : 0);
  }

  async detectar() {
    // La pared se vuelve transparente y azulada: aparecen las tuberías y el chorro.
    await tween(1.2, (e) => {
      this.paredFuga.opacity = 1 - 0.88 * e;
      this.paredFuga.color.setRGB(1 - 0.5 * e, 1 - 0.25 * e, 1);
      this.matMancha.opacity = 1 - 0.6 * e;
      this.rayos.uniforms.k.value = e;
      this.matFria.emissiveIntensity = 0.8 * e; this.matCaliente.emissiveIntensity = 0.7 * e;
    });
    this.audio?.efecto("clic", 0.5);
    await wait(0.4);
  }

  async cortar() {
    await aparecer(this.llave, 0.45);
    await tween(0.5, (e) => { this.palanca.rotation.y = -e * Math.PI / 2; });
    this.chorro = 0;
    await wait(0.6);
  }

  async cambiarTramo() {
    await tween(0.4, (e) => this.roto.scale.setScalar(Math.max(0.001, 1 - e)));
    this.roto.visible = false;
    await tween(0.8, (_e, t) => this.nuevo.crecer(t), (t) => t);
    await Promise.all(this.racores.map((r) => aparecer(r, 0.35)));
  }

  // Gran final: abre la llave, el agua corre (las tuberías laten), la pared se cierra y la mancha se seca.
  async final() {
    this.palanca.rotation.y = 0;
    await tween(1.4, (e) => {
      const pulso = 0.6 + 0.6 * Math.sin(e * Math.PI * 4);
      this.matFria.emissiveIntensity = pulso; this.matCaliente.emissiveIntensity = pulso * 0.8;
      this.charco.material.opacity = 0.7 * (1 - e);
    });
    await tween(1.0, (e) => {
      this.paredFuga.opacity = 0.12 + 0.88 * e;
      this.paredFuga.color.setRGB(0.5 + 0.5 * e, 0.75 + 0.25 * e, 1);
      this.rayos.uniforms.k.value = 1 - e;
      this.matMancha.opacity = 0.4 * (1 - e);
    });
    this.charco.visible = false;
    await wait(0.6);
  }

  update(dt) {
    if (!this.g.visible) return;
    this.rayos.uniforms.t.value += dt;
    // Gotas: salen de la grieta hacia delante y caen; cuando se cierra la llave ya no salen nuevas.
    for (let i = 0; i < GOTAS; i++) {
      const d = this.estadoGotas[i];
      d.t += dt;
      if (d.t > 0.9) {
        if (!this.chorro) { this.gotas.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
        d.t -= 0.9;
        d.x = XF + (Math.random() - 0.5) * 0.03; d.y = YT + 0.02; d.z = ZT + 0.02;
        d.vx = (Math.random() - 0.5) * 0.6; d.vy = 0.6 + Math.random() * 0.9; d.vz = 0.03 + Math.random() * 0.05;
      }
      if (d.vy === 0 && d.vx === 0) { this.gotas.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
      d.vy -= 9.8 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z = Math.min(ZT + 0.07, d.z + d.vz * dt);
      if (d.y < 0.02) { d.y = 0.02; d.vx = d.vy = 0; }
      this.gotas.setMatrixAt(i, M.compose(P.set(d.x, d.y, d.z), Q.identity(), S.set(1, 1.8, 1)));
    }
    this.gotas.instanceMatrix.needsUpdate = true;
  }
}

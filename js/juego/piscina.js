// Escena de la misión «Piscina comunitaria» (fontanero): en el patio interior de un bloque de pisos,
// arranque de temporada. El agua está verde y turbia desde el principio (se ve desde el mapa).
//   1 · bomba: aparece junto al cuarto de depuración y se tiende el tubo desde el skimmer
//   2 · filtro de arena: aparece el depósito y el tubo sigue hasta las boquillas de retorno
//   3 · clorador salino: el equipo se enciende en la pared y burbujea la célula
//   final: el agua se aclara por zonas, desde las boquillas hasta toda la piscina (de verde a azul)
//
// Exterior: no hay fundido, la cámara baja al patio por encima de los tejados.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=c9be13e-2612041823";
import { std, malla, texBaldosa, Tubo, Pantalla, aparecer } from "./escena.js?v=c9be13e-2612041823";

const Y0 = 0.2;          // suelo del patio
const CUBIERTA = 0.42;   // altura de la playa de la piscina
const LARGO = 11, ANCHO = 5.4;
const ESC = 1.5;         // los equipos van algo grandes: se leen mejor desde arriba
// Bomba y filtro en la playa, entre el cuarto de depuración y la piscina, sin tocar el borde del vaso
// (el vaso llega a x = 5,85 con el bordillo; el filtro mide 0,75 m de radio a escala 1,5).
const BX = 6.75, BZ = -3.15, FX = 7.55, FZ = -1.5;

export class InstalacionPiscina {
  constructor(scene, sitio, audio) {
    this.audio = audio;
    this.interior = false;
    const { x, z } = sitio.patio;
    this.c = new THREE.Vector3(x, CUBIERTA, z);
    const g = new THREE.Group(); g.position.set(x, 0, z); this.g = g;

    // ---------- Playa de baldosa clara, borde blanco y agua ----------
    const piedra = texBaldosa("#f0d9b5", "#c9a983", { grosor: 3 }); piedra.repeat.set(17, 13);
    malla(new THREE.BoxGeometry(17, CUBIERTA - Y0, 13), std({ map: piedra, roughness: 0.85 }), 0, (CUBIERTA + Y0) / 2, 0, g).castShadow = false;
    const blanco = std({ color: 0xf6f4ef, roughness: 0.5 });
    for (const [w, d, px, pz] of [[LARGO + 0.7, 0.35, 0, -ANCHO / 2 - 0.175], [LARGO + 0.7, 0.35, 0, ANCHO / 2 + 0.175], [0.35, ANCHO, -LARGO / 2 - 0.175, 0], [0.35, ANCHO, LARGO / 2 + 0.175, 0]]) {
      malla(new THREE.BoxGeometry(w, 0.1, d), blanco, px, CUBIERTA + 0.05, pz, g);
    }
    this.agua = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, frente: { value: 0 }, brillo: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float t, frente, brillo; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 p = vec2(vUv.x * ${(LARGO / ANCHO).toFixed(3)}, vUv.y);
          // Fondo de gresite: cuadrícula fina y dos calles oscuras.
          vec2 g = fract(vUv * vec2(44.0, 22.0));
          float junta = step(0.9, max(g.x, g.y));
          float calle = smoothstep(0.012, 0.0, abs(vUv.y - 0.33)) + smoothstep(0.012, 0.0, abs(vUv.y - 0.67));
          // Cáusticas: red fina de líneas claras que se deforma despacio (dos capas de ruido «plegado»).
          float w1 = abs(ruido(p * 9.0 + vec2(t * 0.25, t * 0.12)) - 0.5);
          float w2 = abs(ruido(p * 13.0 - vec2(t * 0.18, -t * 0.2)) - 0.5);
          float caus = pow(1.0 - smoothstep(0.0, 0.07, min(w1, w2)), 2.0);
          vec3 claro = mix(vec3(0.03, 0.42, 0.66), vec3(0.12, 0.66, 0.84), smoothstep(0.0, 1.0, vUv.y * 0.5 + 0.25));
          claro = mix(claro, vec3(0.03, 0.22, 0.45), calle * 0.6 + junta * 0.15) + caus * 0.16;
          float n = ruido(p * 6.0 + t * 0.05) * 0.6 + ruido(p * 17.0 - t * 0.03) * 0.4;
          // Agua verde turbia: oscura, con manchas de algas y reflejo del cielo que se mueve (no parece césped).
          vec3 turbio = mix(vec3(0.05, 0.16, 0.11), vec3(0.15, 0.26, 0.1), n);
          turbio += caus * vec3(0.05, 0.07, 0.05);                                   // ondas que se mueven
          float brillo2 = abs(ruido(p * 4.0 + vec2(t * 0.35, t * 0.1)) - 0.5);
          turbio += vec3(0.14, 0.17, 0.18) * (1.0 - smoothstep(0.0, 0.03, brillo2)); // reflejo del cielo en la superficie
          // Zonas: el agua se aclara desde las dos boquillas de retorno (lado largo de abajo).
          float d = min(distance(p, vec2(0.6, 0.0)), distance(p, vec2(${(LARGO / ANCHO - 0.6).toFixed(3)}, 0.0)));
          float limpio = 1.0 - smoothstep(frente - 0.25, frente, d + n * 0.18);
          vec3 col = mix(turbio, claro, limpio);
          col += vec3(0.6, 0.9, 1.0) * brillo * caus * limpio * 0.6;
          // Junto a las paredes el agua es más oscura (da profundidad al vaso).
          float bx = min(vUv.x, 1.0 - vUv.x) * ${LARGO.toFixed(1)}, by = min(vUv.y, 1.0 - vUv.y) * ${ANCHO.toFixed(1)};
          col *= 0.62 + 0.38 * smoothstep(0.0, 0.45, min(bx, by));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const agua = new THREE.Mesh(new THREE.PlaneGeometry(LARGO, ANCHO), this.agua);
    agua.rotation.x = -Math.PI / 2; agua.position.y = CUBIERTA + 0.02; agua.receiveShadow = false;
    g.add(agua);
    // Escalera de acero en una esquina.
    const acero = std({ color: 0xdfe4ea, metalness: 0.95, roughness: 0.18 });
    for (const dz of [-0.28, 0.28]) {
      const pts = [[0, 0.1, 0.35], [0, 0.95, 0.05], [0, 0.95, -0.35], [0, 0.2, -0.55]].map(([a, b, c]) => new THREE.Vector3(-LARGO / 2 + 1.4 + dz, CUBIERTA + b - 0.3, ANCHO / 2 + c - 0.1));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 6), acero));
    }
    // Tumbonas y sombrilla (vida en el patio).
    const tela = std({ color: 0xffffff, roughness: 0.7 }), azul = std({ color: 0x2a6fdb, roughness: 0.6 });
    for (let k = 0; k < 3; k++) {
      const tg = new THREE.Group(); tg.position.set(-3 + k * 1.6, CUBIERTA, -ANCHO / 2 - 1.9); g.add(tg);
      malla(new THREE.BoxGeometry(0.75, 0.08, 1.9), k === 1 ? azul : tela, 0, 0.32, 0, tg);
      const resp = malla(new THREE.BoxGeometry(0.75, 0.07, 0.75), k === 1 ? azul : tela, 0, 0.6, -0.95, tg); resp.rotation.x = 0.85;
      malla(new THREE.BoxGeometry(0.7, 0.28, 0.06), std({ color: 0x9aa3ad, metalness: 0.7, roughness: 0.3 }), 0, 0.14, 0.7, tg);
    }
    const sombrilla = new THREE.Group(); sombrilla.position.set(1.9, CUBIERTA, -ANCHO / 2 - 2.2); g.add(sombrilla);
    malla(new THREE.CylinderGeometry(0.04, 0.04, 2.4), acero, 0, 1.2, 0, sombrilla);
    malla(new THREE.ConeGeometry(1.5, 0.5, 8, 1, true), std({ color: 0xedcd45, roughness: 0.8, side: THREE.DoubleSide }), 0, 2.35, 0, sombrilla);

    // ---------- Cuarto de depuración en la esquina ----------
    const caseta = new THREE.Group(); caseta.position.set(6.9, CUBIERTA, -4.6); g.add(caseta);
    malla(new THREE.BoxGeometry(2.6, 2.1, 2.0), std({ color: 0xe3d3b8, roughness: 0.9 }), 0, 1.05, 0, caseta);
    malla(new THREE.BoxGeometry(2.8, 0.12, 2.2), std({ color: 0x9b968f, roughness: 0.9 }), 0, 2.16, 0, caseta);
    malla(new THREE.BoxGeometry(0.9, 1.8, 0.05), std({ color: 0x3d4a5a, roughness: 0.6, metalness: 0.4 }), 0.6, 0.9, 1.01, caseta);
    // Skimmer en el borde de la piscina (de aquí sale el tubo hacia la bomba).
    const skX = LARGO / 2 - 0.9, skZ = -ANCHO / 2 - 0.22;
    malla(new THREE.BoxGeometry(0.4, 0.04, 0.3), std({ color: 0xffffff, roughness: 0.4 }), skX, CUBIERTA + 0.105, skZ, g);

    // ---------- 1 · Bomba ----------
    const bomba = new THREE.Group(); bomba.position.set(BX, CUBIERTA, BZ); g.add(bomba);
    const azulB = std({ color: 0x1f5fbf, roughness: 0.35, metalness: 0.2 }), gris = std({ color: 0x8c949c, roughness: 0.5, metalness: 0.3 });
    malla(new THREE.BoxGeometry(0.8, 0.06, 0.4), gris, 0, 0.03, 0, bomba);
    const motor = malla(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 16), azulB, 0.16, 0.24, 0, bomba); motor.rotation.z = Math.PI / 2;
    malla(new THREE.CylinderGeometry(0.16, 0.16, 0.36, 16), gris, -0.2, 0.24, 0, bomba);
    malla(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), std({ color: 0x8fd3ff, roughness: 0.1, transparent: true, opacity: 0.7 }), -0.2, 0.44, 0, bomba);
    bomba.scale.setScalar(0.001); bomba.visible = false;
    this.bomba = bomba;
    const pvc = std({ color: 0xf0f0ec, roughness: 0.45 });
    const v = (a, b, c) => new THREE.Vector3(a, CUBIERTA + b, c);
    this.tubo1 = new Tubo([v(skX, 0.08, skZ), v(skX, 0.08, BZ), v(BX - 0.45 * ESC, 0.08, BZ), v(BX - 0.3 * ESC, 0.36, BZ)], 0.05, pvc, { curva: false, segmentos: 60 });
    g.add(this.tubo1.mesh);

    // ---------- 2 · Filtro de arena ----------
    const filtro = new THREE.Group(); filtro.position.set(FX, CUBIERTA, FZ); g.add(filtro);
    const tanque = std({ color: 0x55718f, roughness: 0.35, metalness: 0.2 });
    malla(new THREE.CylinderGeometry(0.45, 0.42, 0.75, 20), tanque, 0, 0.42, 0, filtro);
    malla(new THREE.SphereGeometry(0.45, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), tanque, 0, 0.8, 0, filtro);
    malla(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 12), std({ color: 0x2b2f35, roughness: 0.5 }), 0, 1.3, 0, filtro);
    malla(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), std({ color: 0xffffff, roughness: 0.3 }), 0.12, 1.32, 0.08, filtro).rotation.x = 0.5;
    malla(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20), gris, 0, 0.03, 0, filtro);
    filtro.scale.setScalar(0.001); filtro.visible = false;
    this.filtro = filtro;
    // De la bomba al filtro y del filtro a las dos boquillas de retorno (lado largo de abajo de la piscina).
    const rz = ANCHO / 2 + 0.2;
    this.tubo2 = new Tubo([
      v(BX + 0.4 * ESC, 0.3, BZ), v(FX, 0.3, BZ), v(FX, 0.3, FZ - 0.5 * ESC),
      v(FX, 1.95, FZ - 0.1), v(FX, 1.95, FZ), // sube a la válvula de arriba
    ], 0.05, pvc, { curva: false, segmentos: 60 });
    this.tubo3 = new Tubo([
      v(FX, 0.1, FZ + 0.5 * ESC), v(FX, 0.1, rz + 0.3),
      v(-LARGO / 2 + 0.6 * ANCHO / 1, 0.1, rz + 0.3), v(-LARGO / 2 + 0.6 * ANCHO / 1, 0.1, rz - 0.1),
    ], 0.045, pvc, { curva: false, segmentos: 90 });
    g.add(this.tubo2.mesh, this.tubo3.mesh);

    // ---------- 3 · Clorador salino: equipo en la pared del cuarto y célula en el tubo de retorno ----------
    const clorador = new THREE.Group(); clorador.position.set(6.9 - 0.75, CUBIERTA + 1.25, -4.6 + 1.03); g.add(clorador);
    malla(new THREE.BoxGeometry(0.42, 0.55, 0.12), std({ color: 0xf7f7f5, roughness: 0.4 }), 0, 0, 0, clorador);
    this.pantalla = new Pantalla(0.3, 0.14, { px: 160 });
    this.pantalla.poner("", "#2bd47a");
    this.pantalla.mesh.position.set(0, 0.1, 0.062); clorador.add(this.pantalla.mesh);
    const celula = malla(new THREE.CylinderGeometry(0.1, 0.1, 0.45, 14), std({ color: 0xbfe6ff, roughness: 0.05, transparent: true, opacity: 0.6 }), FX, CUBIERTA + 0.1, 0.6, g);
    celula.rotation.x = Math.PI / 2;
    clorador.scale.setScalar(0.001); clorador.visible = false; celula.visible = false;
    this.clorador = clorador; this.celula = celula;

    // El patio está casi siempre a la sombra de los edificios: la piscina no recibe esa sombra (se ve a pleno
    // sol, con colores cálidos, como en verano).
    g.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
    scene.add(g);
    this.pasos = [() => this.ponerBomba(), () => this.ponerFiltro(), () => this.ponerClorador()];
    this.ruidos = ["piscina1", "piscina2", "piscina3"];
  }

  // Vista del trabajo: dentro del patio, alta, mirando a la esquina de los equipos con la piscina delante.
  get plano() { const c = this.c; return { x: c.x + 2.6, y: CUBIERTA, z: c.z - 1.2, dist: 12.5, alto: 17, yaw: -0.95 }; }
  // Gran final: sube por encima del bloque; la piscina se ve en medio del patio y la ciudad alrededor.
  get planoFinal() { const c = this.c; return { x: c.x, y: CUBIERTA, z: c.z + 0.5, dist: 11, alto: 50, yaw: -0.6 }; }

  todo(v) {
    for (const o of [this.bomba, this.filtro, this.clorador]) { o.visible = v; o.scale.setScalar(v ? ESC : 0.001); }
    this.celula.visible = v;
    for (const t of [this.tubo1, this.tubo2, this.tubo3]) t.crecer(v ? 1 : 0);
  }

  async ponerBomba() {
    await aparecer(this.bomba, 0.5, ESC);
    await tween(1.1, (_e, t) => this.tubo1.crecer(t), (t) => t);
    this.audio?.efecto("clic", 0.6);
  }

  async ponerFiltro() {
    await aparecer(this.filtro, 0.5, ESC);
    await tween(0.7, (_e, t) => this.tubo2.crecer(t), (t) => t);
    await tween(1.1, (_e, t) => this.tubo3.crecer(t), (t) => t);
    this.audio?.efecto("clic", 0.6);
  }

  async ponerClorador() {
    this.celula.visible = true;
    await aparecer(this.clorador, 0.45, ESC);
    this.pantalla.poner("SAL OK", "#2bd47a", { tam: 0.5 });
    this.agitar = 1; // el agua empieza a moverse (circula)
    await wait(0.6);
  }

  // Gran final: el agua se aclara por zonas, de verde turbio a azul limpio, y brillan las cáusticas.
  async final() {
    await tween(2.2, (e) => { this.agua.uniforms.frente.value = e * 2.9; this.agua.uniforms.brillo.value = Math.sin(e * Math.PI) * 1.2; });
    this.agua.uniforms.brillo.value = 0.25;
    await wait(0.8);
  }

  update(dt) { this.agua.uniforms.t.value += dt * (this.agitar ? 1.6 : 0.4); }
}

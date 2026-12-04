// Escena de la misión «Aerotermia» (climatización): una casa con caldera de gasoil que echa humo.
//   1 · bomba de calor: el depósito de gasoil se va, aparece la máquina en el jardín, arranca el ventilador
//       y la chimenea deja de echar humo
//   2 · depósito de agua caliente: aparece junto a la pared y se tienden los tubos hasta la casa
//   3 · vaso de expansión: se monta en la pared y el circuito se llena
//   final: la máquina «aspira» la energía del aire (partículas azules) y la casa pasa de azul frío a
//          naranja cálido, como vista con una cámara térmica
//
// Exterior (en el jardín de una casa del barrio de casas). Solo para casas cuya fachada mira al sur.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=c9be13e-2612041823";
import { std, malla, Tubo, Pantalla, aparecer, texCanvas } from "./escena.js?v=c9be13e-2612041823";

const PARTICULAS = 60;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);

export class InstalacionAerotermia {
  constructor(scene, sitio, audio) {
    this.audio = audio;
    this.interior = false;
    const e = sitio.edificio; // la casa (8 m de ancho, 7,5 de fondo, 6,2 de alto; fachada al sur)
    const [hx, hz] = e.centro;
    this.h = { x: hx, z: hz, alto: e.h, cum: e.top };
    // Lado oeste de la casa (hacia el hueco entre casas): ahí va la instalación.
    const xp = hx - 4, zf = hz + 3.75; // pared oeste y fachada
    const g = new THREE.Group(); this.g = g;

    // ---------- Antes: depósito de gasoil verde y chimenea con humo ----------
    const gasoil = new THREE.Group(); gasoil.position.set(xp - 1.4, 0.15, hz + 0.5); g.add(gasoil);
    const verde = std({ color: 0x3f6b3a, roughness: 0.6, metalness: 0.3 });
    const tq = malla(new THREE.CylinderGeometry(0.55, 0.55, 1.8, 18), verde, 0, 0.75, 0, gasoil); tq.rotation.x = Math.PI / 2;
    for (const dz of [-0.6, 0.6]) malla(new THREE.BoxGeometry(0.9, 0.2, 0.12), std({ color: 0x55504a }), 0, 0.1, dz, gasoil);
    this.gasoil = gasoil;
    const chimenea = malla(new THREE.BoxGeometry(0.55, 1.6, 0.55), std({ color: 0xa8573f, roughness: 0.9 }), hx - 2.2, e.top - 0.2, hz - 0.6, g);
    this.bocaChimenea = new THREE.Vector3(hx - 2.2, e.top + 0.65, hz - 0.6);
    void chimenea;
    const texHumo = texCanvas(64, 64, (c, w) => {
      const gr = c.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
      gr.addColorStop(0, "rgba(90,90,92,0.85)"); gr.addColorStop(1, "rgba(90,90,92,0)");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
    });
    this.humo = Array.from({ length: 9 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texHumo, transparent: true, depthWrite: false }));
      s.userData.t = i / 9; g.add(s); return s;
    });
    this.humea = 1;

    // ---------- 1 · Bomba de calor (unidad exterior blanca con ventilador) ----------
    const bomba = new THREE.Group(); bomba.position.set(xp - 0.45, 0.15, zf - 1.3); bomba.rotation.y = -Math.PI / 2; g.add(bomba);
    malla(new THREE.BoxGeometry(1.1, 0.85, 0.42), std({ color: 0xf3f4f5, roughness: 0.35 }), 0, 0.55, 0, bomba);
    malla(new THREE.CylinderGeometry(0.31, 0.31, 0.03, 24), std({ color: 0x23272d, roughness: 0.6 }), -0.17, 0.55, 0.215, bomba).rotation.x = Math.PI / 2;
    this.aspas = new THREE.Group(); this.aspas.position.set(-0.17, 0.55, 0.235); bomba.add(this.aspas);
    for (let a = 0; a < 3; a++) { const b = malla(new THREE.BoxGeometry(0.08, 0.5, 0.01), std({ color: 0x6b737c }), 0, 0, 0, this.aspas); b.rotation.z = (a * Math.PI * 2) / 3; }
    for (const dx of [-0.4, 0.4]) malla(new THREE.BoxGeometry(0.08, 0.13, 0.4), std({ color: 0x55504a }), dx, 0.07, 0, bomba);
    bomba.scale.setScalar(0.001); bomba.visible = false;
    this.bomba = bomba;
    // Punto por donde «entra» el aire (delante del ventilador), en coordenadas de mundo.
    this.bocaBomba = new THREE.Vector3(xp - 0.45 - 0.5, 0.7, zf - 1.3 + 0.17);

    // ---------- 2 · Depósito de agua caliente (alto, blanco) ----------
    const deposito = new THREE.Group(); deposito.position.set(xp - 0.45, 0.15, hz - 0.9); g.add(deposito);
    malla(new THREE.CylinderGeometry(0.32, 0.32, 1.7, 20), std({ color: 0xf7f7f5, roughness: 0.3 }), 0, 0.9, 0, deposito);
    malla(new THREE.SphereGeometry(0.32, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xf7f7f5, roughness: 0.3 }), 0, 1.75, 0, deposito);
    this.panelDep = new Pantalla(0.18, 0.09, { px: 96 });
    this.panelDep.poner("", "#2bd47a");
    this.panelDep.mesh.position.set(-0.33, 1.2, 0); this.panelDep.mesh.rotation.y = -Math.PI / 2; deposito.add(this.panelDep.mesh);
    deposito.scale.setScalar(0.001); deposito.visible = false;
    this.deposito = deposito;
    // Tubos aislados (negros) de la bomba al depósito y a la pared de la casa.
    const aislado = std({ color: 0x1d2024, roughness: 0.8 });
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    this.tubos = [
      new Tubo([v(xp - 0.45, 0.45, zf - 1.3 - 0.55), v(xp - 0.45, 0.45, hz - 0.5), v(xp - 0.45, 0.6, hz - 0.62)], 0.045, aislado, { curva: false, segmentos: 30 }),
      new Tubo([v(xp - 0.2, 1.4, hz - 0.9), v(xp - 0.03, 1.4, hz - 0.9), v(xp - 0.03, 2.3, hz - 0.9)], 0.04, aislado, { curva: false, segmentos: 24 }),
    ];
    for (const t of this.tubos) g.add(t.mesh);

    // ---------- 3 · Vaso de expansión (rojo) en la pared ----------
    const vaso = new THREE.Group(); vaso.position.set(xp - 0.2, 1.75, hz + 0.25); g.add(vaso);
    malla(new THREE.SphereGeometry(0.2, 18, 12), std({ color: 0xd8322f, roughness: 0.35, metalness: 0.2 }), 0, 0, 0, vaso).scale.set(1, 1.15, 0.75);
    malla(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), std({ color: 0xc9a227, metalness: 0.9, roughness: 0.3 }), 0.17, 0, 0, vaso).rotation.z = Math.PI / 2;
    vaso.scale.setScalar(0.001); vaso.visible = false;
    this.vaso = vaso;


    // ---------- Final: «cámara térmica» sobre la casa y partículas de aire ----------
    this.termica = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { k: { value: 0 }, calor: { value: 0 }, t: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float k, calor, t; varying vec2 vUv; varying vec3 vP;
        void main(){
          float y = vP.y / ${e.h.toFixed(2)} + 0.5;
          float bandas = 0.5 + 0.5 * sin(y * 18.0 - t * 4.0);
          vec3 frio = vec3(0.15, 0.4, 1.0), caliente = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.2), bandas * y);
          vec3 col = mix(frio, caliente, calor);
          float borde = 1.0 - smoothstep(0.0, 0.18, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
          gl_FragColor = vec4(col * (0.5 + 0.5 * borde + 0.35 * bandas * calor) * k, 1.0);
        }`,
    });
    const caja = new THREE.Mesh(new THREE.BoxGeometry(8.3, e.h + 0.2, 7.8), this.termica);
    caja.position.set(hx, 0.15 + e.h / 2, hz); caja.renderOrder = 6;
    g.add(caja);
    this.parts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7fd6ff, toneMapped: false, transparent: true, opacity: 0.9 }), PARTICULAS);
    this.parts.frustumCulled = false; this.parts.count = 0;
    this.estPart = Array.from({ length: PARTICULAS }, () => ({ t: Math.random(), a: Math.random() * 6.28, r: 2 + Math.random() * 2.5, y: 0.3 + Math.random() * 3 }));
    g.add(this.parts);
    this.aspira = 0;

    g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    scene.add(g);
    this.pasos = [() => this.ponerBomba(), () => this.ponerDeposito(), () => this.ponerVaso()];
    this.ruidos = ["aero1", "aero2", "aero3"];
  }

  // Vista del trabajo: desde la acera, en el hueco entre las dos casas: jardín, pared y chimenea.
  get plano() { const h = this.h; return { x: h.x - 4.6, y: 1.1, z: h.z + 1.0, dist: 11, alto: 4.8, yaw: -0.55 }; }
  // Gran final: se aleja y sube un poco para ver la casa entera brillar.
  get planoFinal() { const h = this.h; return { x: h.x - 2.0, y: 2.6, z: h.z, dist: 19, alto: 9.5, yaw: -0.95 }; }

  todo(v) {
    for (const o of [this.bomba, this.deposito, this.vaso]) { o.visible = v; o.scale.setScalar(v ? 1 : 0.001); }
    for (const t of this.tubos) t.crecer(v ? 1 : 0);
    this.parts.count = v ? PARTICULAS : 0;
  }

  async ponerBomba() {
    // El depósito de gasoil se hunde y desaparece; entra la bomba de calor y se apaga el humo.
    await tween(0.6, (e) => { this.gasoil.position.y = 0.15 - e * 1.4; this.gasoil.scale.setScalar(1 - e * 0.6); });
    this.gasoil.visible = false;
    this.humea = 0;
    await aparecer(this.bomba, 0.5);
    this.gira = 1;
    await wait(0.5);
  }

  async ponerDeposito() {
    await aparecer(this.deposito, 0.5);
    await tween(1.0, (_e, t) => { this.tubos[0].crecer(Math.min(1, t * 1.6)); this.tubos[1].crecer(Math.max(0, t * 1.6 - 0.6)); }, (t) => t);
    this.panelDep.poner("55°", "#2bd47a");
  }

  async ponerVaso() {
    await aparecer(this.vaso, 0.45);
    await wait(0.5);
  }

  async final() {
    this.aspira = 1;
    this.parts.count = PARTICULAS;
    await tween(2.2, (e) => {
      this.termica.uniforms.k.value = Math.min(1, e * 2.2) * (e > 0.85 ? (1 - e) / 0.15 * 0.4 + 0.6 : 1);
      this.termica.uniforms.calor.value = Math.min(1, Math.max(0, (e - 0.2) / 0.55));
    });
    await wait(0.8);
  }

  update(dt) {
    this.termica.uniforms.t.value += dt;
    if (this.gira) this.aspas.rotation.z -= dt * 12;
    // Humo de la chimenea (mientras haya caldera de gasoil).
    for (const s of this.humo) {
      s.userData.t += dt * 0.25;
      if (s.userData.t > 1) { s.userData.t -= 1; if (!this.humea) s.userData.fin = true; }
      const t = s.userData.t;
      s.visible = !s.userData.fin;
      s.position.set(this.bocaChimenea.x + t * 1.2, this.bocaChimenea.y + t * 3.5, this.bocaChimenea.z - t * 0.6);
      s.scale.setScalar(0.6 + t * 2.2);
      s.material.opacity = (1 - t) * 0.75;
    }
    // Partículas de aire que entran en espiral al ventilador.
    if (this.aspira && this.parts.count) {
      for (let i = 0; i < PARTICULAS; i++) {
        const p = this.estPart[i];
        p.t += dt * 0.6;
        if (p.t > 1) { p.t -= 1; p.a = Math.random() * 6.28; p.r = 2 + Math.random() * 2.5; p.y = 0.3 + Math.random() * 3; }
        const k = p.t * p.t, ang = p.a + p.t * 3;
        const b = this.bocaBomba;
        P.set(b.x - Math.abs(Math.cos(ang)) * p.r * (1 - k), b.y + (p.y - b.y) * (1 - k), b.z + Math.sin(ang) * p.r * (1 - k));
        this.parts.setMatrixAt(i, M.compose(P, Q.identity(), S.setScalar(1 - k * 0.7)));
      }
      this.parts.instanceMatrix.needsUpdate = true;
    }
  }
}

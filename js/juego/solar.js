// Escena de la misión «Placas solares» en la azotea: estructura → paneles → inversor, y el gran final
// con la energía bajando al edificio. Todo se crea al cargar (oculto) para que no haya tirones.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=c9be13e-2612041823";

const ARRIBA = new THREE.Vector3(0, 1, 0);
// Centro del panel sobre la cubierta (m): por encima del pretil de 0,9 m para que se vea desde la calle.
const ALTO_PANEL = 1.05;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

export class InstalacionSolar {
  constructor(scene, sitio, audio) {
    const edificio = sitio.edificio;
    this.audio = audio;
    const [a, b] = edificio.fachada; // arista exterior (fachada a la calle)
    const c = edificio.centro;
    this.y = edificio.top + 0.08;
    // Ejes locales de la cubierta: u a lo largo de la fachada, w hacia dentro (patio).
    const u = new THREE.Vector2(b[0] - a[0], b[1] - a[1]); const L = u.length(); u.normalize();
    let w = new THREE.Vector2(-u.y, u.x);
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if ((c[0] - mid[0]) * w.x + (c[1] - mid[1]) * w.y < 0) w.negate();
    this.u = u; this.w = w; this.origen = mid; this.L = L;

    // Rejilla de paneles: columnas a lo largo de la fachada, 3 filas hacia dentro.
    const cols = Math.min(14, Math.floor((L - 8) / 1.15)), filas = 3;
    this.n = cols * filas;
    this.pos = [];
    for (let f = 0; f < filas; f++)
      for (let k = 0; k < cols; k++) {
        const du = (k - (cols - 1) / 2) * 1.15, dw = 2.6 + f * 2.7;
        this.pos.push([mid[0] + u.x * du + w.x * dw, mid[1] + u.y * du + w.y * dw]);
      }
    // Los paneles miran a la calle (alejándose del patio), inclinados 22°.
    this.yaw = Math.atan2(-w.x, -w.y);
    this.inclinacion = THREE.MathUtils.degToRad(22);

    const tex = new THREE.TextureLoader().load("assets/tex/panel/color.jpg");
    tex.colorSpace = THREE.SRGBColorSpace;
    const alu = new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.35, metalness: 0.85 });
    const celula = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.18, metalness: 0.5, emissive: 0x1d3c7a, emissiveIntensity: 0 });
    this.celula = celula;
    // Caras del BoxGeometry: +x, -x, +y, -y, +z, -z → solo la de arriba lleva las células.
    this.paneles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.04, 1.7), [alu, alu, celula, alu, alu, alu], this.n);
    this.paneles.castShadow = true; this.paneles.receiveShadow = true;
    this.paneles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Estructura: un triángulo (pata delantera, trasera y carril) por panel.
    this.patas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05), alu, this.n * 2);
    this.carriles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 1), alu, filas * 2);
    for (const m of [this.paneles, this.patas, this.carriles]) { m.frustumCulled = false; m.visible = false; scene.add(m); }

    // Inversor en el casetón: caja blanca con pantalla.
    const inv = new THREE.Group();
    const caja = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.22), new THREE.MeshStandardMaterial({ color: 0xf3f4f5, roughness: 0.4 }));
    const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
    pantalla.position.set(0, 0.15, 0.112);
    inv.add(caja, pantalla);
    this.pantalla = pantalla;
    const ip = [mid[0] + w.x * 11 + u.x * (L / 2 - 4), mid[1] + w.y * 11 + u.y * (L / 2 - 4)];
    const peana = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x9b968f, roughness: 0.9 }));
    peana.position.y = -0.62; inv.add(peana);
    inv.position.set(ip[0], this.y + 0.88, ip[1]);
    inv.rotation.y = this.yaw + Math.PI;
    inv.visible = false; scene.add(inv);
    this.inversor = inv;

    // Cable desde el campo de paneles hasta el inversor y luego por la fachada hasta abajo.
    const p0 = this.pos[this.n - 1];
    const puntos = [
      new THREE.Vector3(p0[0], this.y + 0.15, p0[1]),
      new THREE.Vector3(ip[0], this.y + 0.15, ip[1] - 0.0),
      new THREE.Vector3(ip[0], this.y + 0.8, ip[1]),
    ];
    this.cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos), 24, 0.035, 6),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xedcd45, emissiveIntensity: 0 }));
    this.cable.visible = false; scene.add(this.cable);
    this.curvaCable = new THREE.CatmullRomCurve3(puntos);
    this.centro = new THREE.Vector3(mid[0] + w.x * 5, this.y, mid[1] + w.y * 5);
    // Forma común de las escenas de trabajo (ver escena.js).
    this.interior = false;
    this.pasos = [() => this.estructura(), () => this.paneles_(), () => this.inversor_()];
    this.ruidos = ["obra1", "obra2", "obra3"]; // taladro en los raíles, paneles y llave, inversor y conectores
  }

  get plano() { const c = this.centro; return { x: c.x, y: c.y, z: c.z, dist: 21, alto: 12, yaw: this.yaw + 0.35 }; }
  // Plano amplio y bajo: placas en primer término, los edificios alrededor y el cielo.
  get planoFinal() { const c = this.centro; return { x: c.x, y: c.y + 2, z: c.z, dist: 46, alto: 13, yaw: this.yaw + 1.1 }; }
  final() { return this.energia(); }

  // Precompilación: lo enseña un instante para que el primer uso no dé tirones.
  todo(v) { for (const m of [this.paneles, this.patas, this.carriles, this.inversor, this.cable]) m.visible = v; }

  matrizPanel(k, alto, giro = 0) {
    const [x, z] = this.pos[k];
    P.set(x, this.y + ALTO_PANEL + alto, z);
    E.set(this.inclinacion, this.yaw + giro, 0, "YXZ");
    Q.setFromEuler(E); S.set(1, 1, 1);
    return M.compose(P, Q, S);
  }

  // Altura del carril bajo el panel a una distancia d hacia la calle (d > 0) o hacia el patio (d < 0).
  hCarril(d) { return ALTO_PANEL - d * Math.tan(this.inclinacion) - 0.06; }

  async estructura() {
    this.patas.visible = this.carriles.visible = true;
    let p = 0;
    for (let k = 0; k < this.n; k++) {
      const [x, z] = this.pos[k];
      for (const [d, h] of [[0.45, this.hCarril(0.45)], [-0.45, this.hCarril(-0.45)]]) {
        P.set(x - this.w.x * d, this.y + h / 2, z - this.w.y * d); Q.identity(); S.set(1, h, 1);
        this.patas.setMatrixAt(p++, M.compose(P, Q, S));
      }
    }
    this.patas.count = 0;
    this.patas.instanceMatrix.needsUpdate = true;
    // Carriles a lo largo de cada fila.
    const cols = this.n / 3;
    for (let f = 0; f < 3; f++) {
      const a = this.pos[f * cols], b = this.pos[f * cols + cols - 1];
      for (const [k, d] of [[0, 0.45], [1, -0.45]]) {
        P.set((a[0] + b[0]) / 2 - this.w.x * d, this.y + this.hCarril(d), (a[1] + b[1]) / 2 - this.w.y * d);
        Q.setFromAxisAngle(ARRIBA, Math.atan2(b[0] - a[0], b[1] - a[1]));
        S.set(1, 1, Math.hypot(b[0] - a[0], b[1] - a[1]) + 1.2);
        this.carriles.setMatrixAt(f * 2 + k, M.compose(P, Q, S));
      }
    }
    this.carriles.count = 0;
    this.carriles.instanceMatrix.needsUpdate = true;
    const total = p;
    await tween(2.2, (e) => {
      this.patas.count = Math.floor(total * e);
      this.carriles.count = Math.min(6, Math.floor(6 * e * 1.5));
    }, (t) => t);
    this.patas.count = total; this.carriles.count = 6;
    this.audio?.efecto("clic");
  }

  async paneles_() {
    this.paneles.visible = true;
    this.paneles.count = this.n;
    const ocultar = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < this.n; k++) this.paneles.setMatrixAt(k, ocultar);
    const dur = 0.55, paso = 0.07;
    const totalT = this.n * paso + dur;
    let ultimoClic = -1;
    await tween(totalT, (_e, t) => {
      const tt = t * totalT;
      for (let k = 0; k < this.n; k++) {
        const lt = (tt - k * paso) / dur;
        if (lt <= 0) continue;
        const e = Math.min(1, lt), ease = 1 - (1 - e) ** 3;
        this.paneles.setMatrixAt(k, this.matrizPanel(k, (1 - ease) * 9, (1 - ease) * 1.2));
        if (e >= 1 && k > ultimoClic && k % 3 === 0) { ultimoClic = k; this.audio?.efecto("clic", 0.5); }
      }
      this.paneles.instanceMatrix.needsUpdate = true;
    }, (t) => t);
  }

  async inversor_() {
    this.inversor.visible = true;
    this.inversor.scale.setScalar(0.01);
    await tween(0.5, (e) => this.inversor.scale.setScalar(0.01 + e));
    this.audio?.efecto("clic");
    this.cable.visible = true;
    const total = this.cable.geometry.index.count;
    await tween(1.2, (e) => this.cable.geometry.setDrawRange(0, Math.floor(total * e)), (t) => t);
    this.pantalla.material.color.setHex(0x2bd47a);
  }

  // Gran final: el sol «enciende» los paneles y el cable se ilumina.
  async energia() {
    await tween(1.5, (e) => { this.celula.emissiveIntensity = 0.9 * Math.sin(e * Math.PI); this.cable.material.emissiveIntensity = e * 1.6; });
    await wait(1.5); // 3 s en total: la tarjeta sale enseguida
  }

  update() {}
}

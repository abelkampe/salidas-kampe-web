// Gente paseando por las aceras cerca de la base y del sitio de la misión: una madre con su hijo y dos
// paseantes. Son avatares realistas de Rocketbox (texturas de 512 px) con animación de andar.
//
// Rendimiento: se cargan en segundo plano después de enseñar la ciudad y solo se dibujan cuando la
// cámara está baja (planos cercanos). Desde la vista general no gastan nada.
import * as THREE from "../../vendor/three.module.js";
import { loadAvatar, loadClip, bindClip } from "../avatars.js?v=c9be13e-2612041823";
import { NODOS, PASO, X0, CALZADA, esRotonda, nodo } from "./layout.js?v=c9be13e-2612041823";

const VEL = 1.15; // m/s

// Copia de un avatar con su propio esqueleto (como SkeletonUtils.clone): la geometría y las texturas
// se comparten, los huesos no, así cada copia anda a su ritmo.
function clonar(avatar) {
  const root = avatar.root.clone(true);
  const huesos = new Map();
  root.traverse((o) => { if (o.isBone) huesos.set(o.name, o); });
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const sk = o.skeleton;
    o.bind(new THREE.Skeleton(sk.bones.map((b) => huesos.get(b.name)), sk.boneInverses), o.bindMatrix);
  });
  const model = root.children[0];
  return { root, model, mixer: new THREE.AnimationMixer(model) };
}

// ---------- Clientes del supermercado ----------
// Cuatro personas que entran en el súper con las manos vacías o salen con bolsas de la compra y se van por
// la acera. Solo se dibujan con la cámara baja y cerca de la tienda; durante la misión del súper, paran.
const VEL_COMPRA = 1.25;
let geoBolsa = null;
function bolsa(color) {
  geoBolsa ??= { cuerpo: new THREE.BoxGeometry(0.26, 0.3, 0.13), asa: new THREE.TorusGeometry(0.06, 0.008, 4, 10, Math.PI) };
  const b = new THREE.Group();
  const c = new THREE.Mesh(geoBolsa.cuerpo, new THREE.MeshStandardMaterial({ color, roughness: 0.7 })); c.position.y = -0.15; b.add(c);
  const a = new THREE.Mesh(geoBolsa.asa, new THREE.MeshStandardMaterial({ color, roughness: 0.7 })); a.position.y = 0.02; b.add(a);
  return b;
}
export class Compradores {
  constructor(scene, plantillas, clips, tienda) {
    const [nx, nz] = tienda.normal, ux = -nz, uz = nx;
    const P = (a, b) => [tienda.puerta.x + ux * a + nx * b, tienda.puerta.z + uz * a + nz * b];
    this.dentro = P(0, -0.8); this.puerta = P(0, 0.4); this.delante = P(0, 4.3);
    this.lejos = [P(-26, 4.3), P(26, 4.3)];
    this.centro = P(0, 3);
    this.t = 0;
    this.gente = Array.from({ length: 4 }, (_, k) => {
      const { avatar, clip } = plantillas[k % plantillas.length];
      const a = clonar(avatar);
      a.root.visible = false;
      a.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      const acc = bindClip(a, clips[clip]); acc.timeScale = VEL_COMPRA / VEL; acc.play();
      a.mixer.update(k * 0.7);
      // Bolsas a los lados, a la altura de la mano (no se pegan al hueso: de lejos basta y no tiemblan).
      const bolsas = new THREE.Group();
      const b1 = bolsa(0xf4f4f0); b1.position.set(-0.3, 0.78, 0.02); bolsas.add(b1);
      if (k % 2 === 0) { const b2 = bolsa(0x2f9a5c); b2.position.set(0.3, 0.78, 0.02); bolsas.add(b2); }
      a.root.add(bolsas);
      scene.add(a.root);
      return { a, bolsas, ruta: null, i: 0, espera: 0.5 + k * 2.6 };
    });
  }

  nuevo(q) {
    const lejos = this.lejos[Math.random() < 0.5 ? 0 : 1];
    const sale = Math.random() < 0.55;
    q.ruta = sale ? [this.dentro, this.puerta, this.delante, lejos] : [lejos, this.delante, this.puerta, this.dentro];
    q.i = 1;
    q.bolsas.visible = sale;
    q.a.root.position.set(q.ruta[0][0], 0.15, q.ruta[0][1]);
  }

  update(dt, camara, pausa) {
    this.t += dt;
    const ver = !pausa && camara.position.y < 70 && Math.hypot(camara.position.x - this.centro[0], camara.position.z - this.centro[1]) < 95;
    for (const q of this.gente) {
      if (!ver) { q.a.root.visible = false; continue; }
      if (q.espera > 0) { q.espera -= dt; q.a.root.visible = false; continue; }
      if (!q.ruta) this.nuevo(q);
      const p = q.a.root.position, [tx, tz] = q.ruta[q.i];
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < 0.1) {
        if (++q.i >= q.ruta.length) { q.ruta = null; q.espera = 1 + Math.random() * 3.5; q.a.root.visible = false; continue; }
        continue;
      }
      const paso = Math.min(d, VEL_COMPRA * dt);
      p.x += (dx / d) * paso; p.z += (dz / d) * paso;
      let g = Math.atan2(dx, dz) - q.a.root.rotation.y; g = Math.atan2(Math.sin(g), Math.cos(g));
      q.a.root.rotation.y += g * Math.min(1, dt * 6);
      q.bolsas.rotation.x = Math.sin(this.t * 7 + q.espera) * 0.12; // se balancean al andar
      q.a.root.visible = true;
      q.a.mixer.update(dt);
    }
  }
}

// ---------- Gente por toda la ciudad ----------
// Un grupo fijo de personas que pasean por las aceras de las calles que mira la cámara. Cuando alguien
// se queda lejos de la vista, reaparece en otra acera cercana: con pocas personas parece que la ciudad
// entera está llena de gente. Solo se dibujan con la cámara baja y si salen en pantalla.
const ACERA_PASEO = CALZADA / 2 + 1.9; // del eje de la calle a la línea por la que andan (entre árboles y fachadas)
const MAX_VISIBLES = 5; // con un corro de parque en pantalla, menos (ver Paseantes.update)
const _dir = new THREE.Vector3(), _M = new THREE.Matrix4(), _F = new THREE.Frustum(), _S = new THREE.Sphere();

class Multitud {
  constructor(scene, plantillas, clips, evitar) {
    this.gente = [];
    this.max = MAX_VISIBLES;
    this.tramos = Multitud.tramos(evitar);
    plantillas.forEach(({ avatar, clip }, k) => {
      for (let c = 0; c < 3; c++) {
        const a = clonar(avatar);
        a.root.visible = false;
        a.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        const acc = bindClip(a, clips[clip]);
        const vel = 0.95 + Math.random() * 0.4;
        acc.timeScale = vel / VEL;
        acc.play();
        a.mixer.update(Math.random() * 2);
        scene.add(a.root);
        this.gente.push({ a, vel, tramo: null, s: 0, dir: 1, id: k * 3 + c });
      }
    });
  }

  // Todos los tramos de acera de la ciudad (dos por calle), calculados una vez.
  static tramos(evitar) {
    const res = [];
    for (let i = 0; i < NODOS; i++)
      for (let j = 0; j < NODOS; j++)
        for (const [di, dj] of [[1, 0], [0, 1]]) {
          if (i + di >= NODOS || j + dj >= NODOS) continue;
          const a = nodo(i, j);
          for (const lado of [1, -1]) {
            const ox = -dj * ACERA_PASEO * lado, oz = di * ACERA_PASEO * lado;
            const s0 = esRotonda(i, j) ? 20 : 10.5, s1 = PASO - (esRotonda(i + di, j + dj) ? 20 : 10.5);
            const t = { x: a.x + ox, z: a.z + oz, ux: di, uz: dj, s0, s1, ocupado: 0 };
            // Fuera las aceras de las escenas de misión (base y edificio de las placas).
            const cerca = evitar.some((e) => {
              const k = Math.min(s1, Math.max(s0, (e.x - t.x) * di + (e.z - t.z) * dj));
              return Math.hypot(t.x + di * k - e.x, t.z + dj * k - e.z) < e.r;
            });
            if (!cerca) res.push(t);
          }
        }
    return res;
  }

  // Pone a alguien en una acera que pase cerca del punto que mira la cámara (cx, cz), justo fuera del
  // encuadre y andando hacia él: entra en escena caminando, nunca aparece de golpe.
  colocar(p, cx, cz) {
    const cand = [];
    for (const t of this.tramos) {
      const k = Math.min(t.s1, Math.max(t.s0, (cx - t.x) * t.ux + (cz - t.z) * t.uz));
      const d = Math.hypot(t.x + t.ux * k - cx, t.z + t.uz * k - cz);
      if (d < 32) cand.push([t, k, d + t.ocupado * 12 + Math.random() * 14]);
    }
    if (!cand.length) return false;
    cand.sort((a, b) => a[2] - b[2]);
    const [t, k] = cand[Math.floor(Math.random() * Math.min(3, cand.length))];
    for (let intento = 0; intento < 6; intento++) {
      const lado = Math.random() < 0.5 ? 1 : -1;
      const s = Math.min(t.s1, Math.max(t.s0, k + lado * (4 + Math.random() * 12)));
      _S.center.set(t.x + t.ux * s, 0.9, t.z + t.uz * s); _S.radius = 1.2;
      if (_F.intersectsSphere(_S) && intento < 5) continue; // mejor fuera de cuadro
      if (p.tramo) p.tramo.ocupado--;
      p.tramo = t; t.ocupado++;
      p.s = s;
      p.dir = k > s ? 1 : -1; // hacia el centro de la vista
      if (Math.abs(k - s) < 1) p.dir = Math.random() < 0.5 ? 1 : -1;
      p.a.root.rotation.y = Math.atan2(t.ux * p.dir, t.uz * p.dir);
      p.a.root.position.set(t.x + t.ux * s, 0.15, t.z + t.uz * s);
      return true;
    }
    return false;
  }

  update(dt, camara) {
    const baja = camara.position.y < 75;
    if (!baja) { for (const p of this.gente) p.a.root.visible = false; return; }
    // Punto del suelo al que mira la cámara (como mucho a 80 m).
    camara.getWorldDirection(_dir);
    const t = _dir.y < -0.05 ? Math.min(80, -camara.position.y / _dir.y) : 40;
    const cx = camara.position.x + _dir.x * t, cz = camara.position.z + _dir.z * t;
    _F.setFromProjectionMatrix(_M.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse));
    let visibles = 0, recolocadas = 0;
    for (const p of this.gente) {
      const pos = p.a.root.position;
      // Quien está fuera de cuadro y lejos de la vista vuelve a entrar por una acera cercana.
      if ((!p.tramo || (!p.enCuadro && Math.hypot(pos.x - cx, pos.z - cz) > 36)) && recolocadas < 2) {
        recolocadas++;
        if (!this.colocar(p, cx, cz)) { p.a.root.visible = false; continue; }
      }
      if (!p.tramo) continue;
      const tr = p.tramo;
      p.s += p.vel * dt * p.dir;
      if (p.s > tr.s1 || p.s < tr.s0) { p.s = Math.min(tr.s1, Math.max(tr.s0, p.s)); p.dir = -p.dir; }
      pos.set(tr.x + tr.ux * p.s, 0.15, tr.z + tr.uz * p.s);
      const yaw = Math.atan2(tr.ux * p.dir, tr.uz * p.dir);
      let d = yaw - p.a.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.a.root.rotation.y += d * Math.min(1, dt * 4);
      _S.center.set(pos.x, 0.9, pos.z); _S.radius = 1.2;
      p.enCuadro = _F.intersectsSphere(_S);
      const ver = p.enCuadro && visibles < this.max && camara.position.distanceTo(_S.center) < 80;
      p.a.root.visible = ver;
      if (ver) { visibles++; p.a.mixer.update(dt); }
    }
  }
}

function enElSitio(clip) {
  for (const t of clip.tracks) {
    if (!t.name.endsWith(".position") || !/Bip01$|Bip01_Pelvis$/.test(t.name.split(".")[0])) continue;
    const v = t.values, x0 = v[0], z0 = v[2];
    for (let k = 0; k < v.length; k += 3) { v[k] = x0; v[k + 2] = z0; }
  }
  return clip;
}

// ruta: [[x, z], [x, z]] ida y vuelta. lado: desplazamiento lateral (el niño va al lado de su madre).
const GRUPOS = (base, sitio) => [
  { quien: ["madre", "nino"], ruta: [[base.x + 22.5, base.z - 20], [base.x + 22.5, base.z + 22]], clip: ["f", "m"], escala: [1, 0.72], lado: [0, 0.75], fase: 0 },
  { quien: ["paseante1"], ruta: [[base.x + 34, base.z + 20], [base.x + 34, base.z - 24]], clip: ["m"], escala: [1], lado: [0], fase: 0.4 },
  { quien: ["paseante2"], ruta: [[sitio.x - 1.5, sitio.z - 22], [sitio.x - 1.5, sitio.z + 20]], clip: ["f"], escala: [1], lado: [0], fase: 0.2 },
];

// ---------- Parques: niños jugando y madres charlando ----------
// En el claro del centro de cada parque: un corro de tres madres que hablan, escuchan y se ríen (cada una con
// su gesto, mirando al centro del corro) y tres niños: dos se persiguen en círculo y otro salta y aplaude.
// Solo se dibujan con la cámara baja y cerca (cada persona son ~9.000 triángulos).
class Parques {
  constructor(scene, centros, plantillas, clips) {
    this.corros = centros.map(([cx, cz], n) => {
      const gente = [];
      const madres = [plantillas.madre, plantillas.paseante2, plantillas.madre];
      const gestos = ["talk1", "listen", "talk2"];
      const mx = cx - 5, mz = cz - 2.5;
      madres.forEach((tpl, k) => {
        const a = clonar(tpl);
        const ang = (k / 3) * Math.PI * 2 + n;
        a.root.position.set(mx + Math.cos(ang) * 1.15, 0.15, mz + Math.sin(ang) * 1.15);
        a.root.rotation.y = Math.atan2(mx - a.root.position.x, mz - a.root.position.z);
        const acc = bindClip(a, clips[gestos[k]]); acc.play(); a.mixer.update(k * 2.1 + n);
        gente.push({ a, tipo: "madre", acc, clips: [clips[gestos[k]], clips.laugh], cambio: 5 + k * 2.3 });
      });
      const kx = cx + 4.5, kz = cz + 3;
      [plantillas.nino, plantillas.nina].forEach((tpl, k) => {
        const a = clonar(tpl); a.root.scale.setScalar(0.7);
        const acc = bindClip(a, clips.mWalk); acc.timeScale = 1.7; acc.play(); // pasos rápidos de niño corriendo
        gente.push({ a, tipo: "corre", ang: k * Math.PI, r: 3.2, cx: kx, cz: kz, w: 1.15 });
      });
      const a = clonar(plantillas.nina); a.root.scale.setScalar(0.66);
      a.root.position.set(kx, 0.15, kz);
      const salto = bindClip(a, clips.fCheer), palmas = bindClip(a, clips.clap);
      salto.play();
      gente.push({ a, tipo: "salta", acciones: [salto, palmas], cual: 0, cambio: 3.6 });
      for (const p of gente) {
        p.a.root.visible = false;
        p.a.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        scene.add(p.a.root);
      }
      return { cx, cz, gente, visible: false };
    });
  }

  update(dt, camara) {
    for (const c of this.corros) {
      const ver = camara.position.y < 45 && Math.hypot(camara.position.x - c.cx, camara.position.z - c.cz) < 70;
      if (ver !== c.visible) { c.visible = ver; for (const p of c.gente) p.a.root.visible = ver; }
      if (!ver) continue;
      for (const p of c.gente) {
        if (p.tipo === "corre") {
          p.ang += p.w * dt;
          p.a.root.position.set(p.cx + Math.cos(p.ang) * p.r, 0.15, p.cz + Math.sin(p.ang) * p.r);
          p.a.root.rotation.y = Math.atan2(-Math.sin(p.ang), Math.cos(p.ang)); // tangente al círculo
        } else if ((p.cambio -= dt) <= 0) {
          if (p.tipo === "madre") {
            // De vez en cuando se ríe y vuelve a su gesto.
            const sig = p.acc.getClip() === p.clips[0] ? p.clips[1] : p.clips[0];
            const nueva = p.a.mixer.clipAction(sig);
            nueva.reset().play().crossFadeFrom(p.acc, 0.6, false);
            p.acc = nueva; p.cambio = sig === p.clips[1] ? 3 : 6 + Math.random() * 4;
          } else {
            const [a0, a1] = p.cual ? [p.acciones[1], p.acciones[0]] : p.acciones;
            a1.reset().play().crossFadeFrom(a0, 0.4, false);
            p.cual = 1 - p.cual; p.cambio = 3.6;
          }
        }
        p.a.mixer.update(dt);
      }
    }
  }
}

export class Paseantes {
  constructor(scene) { this.scene = scene; this.grupos = []; this.listos = false; this.multitud = null; this.parques = null; }

  async cargar(base, sitio, evitar = [], centrosParques = [], tienda = null) {
    const [m, f] = await Promise.all([loadClip("m_walk_neutral_01"), loadClip("f_walk_neutral_01")]);
    const clips = { m: enElSitio(m), f: enElSitio(f) };
    for (const g of GRUPOS(base, sitio)) {
      const gente = await Promise.all(g.quien.map((n) => loadAvatar(n)));
      gente.forEach((a, i) => {
        a.root.scale.multiplyScalar(g.escala[i]);
        a.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        const acc = bindClip(a, clips[g.clip[i]]);
        acc.play();
        acc.timeScale = g.escala[i] < 1 ? 1.25 : 1; // el niño da pasos más cortos y rápidos
        a.mixer.update(Math.random() * 2);
        a.root.visible = false;
        this.scene.add(a.root);
      });
      const [p0, p1] = g.ruta;
      this.grupos.push({ ...g, gente, largo: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), s: g.fase * 40, dir: 1 });
    }
    // La gente del resto de la ciudad: copias de los tres adultos.
    const adultos = this.grupos.flatMap((g) => g.gente.map((a, i) => ({ avatar: a, clip: g.clip[i], escala: g.escala[i] }))).filter((x) => x.escala === 1);
    this.multitud = new Multitud(this.scene, adultos, clips, evitar);
    if (tienda) this.compradores = new Compradores(this.scene, adultos, clips, tienda);
    this.listos = true;
    // Parques (se cargan después: no retrasan a la gente de las calles).
    if (centrosParques.length) {
      const nombres = ["f_gestic_talk_neutral_01", "f_gestic_talk_relaxed_01", "f_gestic_listen_neutral_01", "f_gestic_laugh_low", "f_cheer_01", "m_claphands_01"];
      const [talk1, talk2, listen, laugh, fCheer, clap] = await Promise.all(nombres.map(loadClip));
      const nina = await loadAvatar("nina");
      const tpl = (id) => this.grupos.flatMap((g) => g.gente.map((a, i) => [g.quien[i], a])).find(([q]) => q === id)?.[1];
      this.parques = new Parques(this.scene, centrosParques,
        { madre: tpl("madre"), paseante2: tpl("paseante2"), nino: tpl("nino"), nina },
        { talk1, talk2, listen, laugh, fCheer, clap, mWalk: clips.m });
    }
  }

  update(dt, camara) {
    if (!this.listos) return;
    // Si hay un corro de parque a la vista, menos gente por las aceras (cada persona son ~9.000 triángulos).
    this.parques?.update(dt, camara);
    this.multitud.max = this.parques?.corros.some((c) => c.visible) ? 2 : MAX_VISIBLES;
    this.multitud.update(dt, camara);
    this.compradores?.update(dt, camara, this.pausaTienda);
    const baja = camara.position.y < 45;
    for (const g of this.grupos) {
      // Solo se dibujan si la cámara está baja y a menos de 60 m (cada persona son ~9.000 triángulos).
      const p = g.gente[0].root.position;
      const cerca = baja && Math.hypot(camara.position.x - (p.x || g.ruta[0][0]), camara.position.z - (p.z || g.ruta[0][1])) < 60;
      for (const a of g.gente) a.root.visible = cerca;
      if (!cerca) continue;
      g.s += VEL * dt * g.dir;
      if (g.s > g.largo) { g.s = g.largo; g.dir = -1; }
      if (g.s < 0) { g.s = 0; g.dir = 1; }
      const [p0, p1] = g.ruta;
      const ux = (p1[0] - p0[0]) / g.largo, uz = (p1[1] - p0[1]) / g.largo;
      const yaw = Math.atan2(ux * g.dir, uz * g.dir);
      g.gente.forEach((a, i) => {
        const lat = g.lado[i];
        a.root.position.set(p0[0] + ux * g.s - uz * lat, 0.15, p0[1] + uz * g.s + ux * lat);
        // Giro suave al dar la vuelta.
        let d = yaw - a.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        a.root.rotation.y += d * Math.min(1, dt * 5);
        a.mixer.update(dt);
      });
    }
  }
}
export { THREE };

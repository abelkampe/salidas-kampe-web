// El personaje del jugador en la ciudad: el mismo avatar realista de la selección (Rocketbox),
// con animaciones de reposo y de andar. Camina por una lista de puntos a velocidad de paso real.
import * as THREE from "../../vendor/three.module.js";
import { loadAvatar, loadClip, bindClip } from "../avatars.js?v=c9be13e-2612041823";
import { tween } from "../anim.js?v=c9be13e-2612041823";

const VEL_PASO = 1.35; // m/s, a juego con la animación de andar

// Quita el desplazamiento horizontal de la raíz de un clip (anda en el sitio; lo movemos nosotros).
function enElSitio(clip) {
  for (const t of clip.tracks) {
    if (!t.name.endsWith(".position") || !/Bip01$|Bip01_Pelvis$|Hips$/.test(t.name.split(".")[0])) continue;
    const v = t.values, x0 = v[0], z0 = v[2];
    for (let k = 0; k < v.length; k += 3) { v[k] = x0; v[k + 2] = z0; }
  }
  return clip;
}

export class Jugador {
  static async crear(scene, oficio) {
    const [a, idle, walk] = await Promise.all([
      loadAvatar(oficio), loadClip("m_idle_neutral_01"), loadClip("m_walk_neutral_01"),
    ]);
    return new Jugador(scene, a, idle, enElSitio(walk));
  }

  constructor(scene, avatar, idle, walk) {
    this.a = avatar;
    this.root = avatar.root;
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(this.root);
    this.idle = bindClip(avatar, idle);
    this.walk = bindClip(avatar, walk);
    this.idle.play();
    this.andando = false;
    this.root.visible = false;
  }

  colocar(x, z, mirarX, mirarZ) {
    this.root.position.set(x, 0.15, z);
    if (mirarX !== undefined) this.root.rotation.y = Math.atan2(mirarX - x, mirarZ - z);
    this.root.visible = true;
    this.root.scale.setScalar(1);
  }

  // Camina por los puntos [[x, z], …]. Gira suave hacia cada tramo. rapidez 2 = paso ligero (el doble de
  // rápido, y la animación de andar también va al doble para que los pies no patinen).
  async andar(puntos, rapidez = 1) {
    this.walk.timeScale = rapidez;
    this.walk.reset().play().crossFadeFrom(this.idle, 0.25, false);
    for (const [x, z] of puntos) {
      const p0 = this.root.position.clone(), d = Math.hypot(x - p0.x, z - p0.z);
      if (d < 0.05) continue;
      const yaw0 = this.root.rotation.y, yaw1 = Math.atan2(x - p0.x, z - p0.z);
      let dy = yaw1 - yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      await tween(d / (VEL_PASO * rapidez), (e, t) => {
        this.root.position.x = p0.x + (x - p0.x) * t;
        this.root.position.z = p0.z + (z - p0.z) * t;
        this.root.rotation.y = yaw0 + dy * Math.min(1, t * 4);
      }, (t) => t);
    }
    this.idle.reset().play().crossFadeFrom(this.walk, 0.3, false);
  }

  // Desaparece al entrar en un sitio o en la furgoneta. Sin encogerse: se veía como un salto de tamaño.
  async ocultar() {
    this.root.visible = false;
  }

  update(dt) { if (this.root.visible) this.a.mixer.update(dt); }
}

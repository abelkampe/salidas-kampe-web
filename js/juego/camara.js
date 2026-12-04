// Cámara de la ciudad: vista cenital inclinada que se desplaza arrastrando (con inercia y límites),
// y vuelos suaves entre vistas (smootherstep en posición y punto de mira: sin mareos).
import * as THREE from "../../vendor/three.module.js";
import { tween, smoother } from "../anim.js?v=c9be13e-2612041823";

// Altura segura sobre los tejados (las torres más altas rondan los 45 m).
const ALTURA_SEGURA = 58;
export const ALTO_MAX = 720; // zoom máximo: se ven todos los avisos del mapa
const tramo = (t, a, b) => smoother(Math.min(1, Math.max(0, (t - a) / (b - a))));

export class CamaraCiudad {
  constructor(camera, dom, limites) {
    this.camera = camera;
    this.lim = limites;
    this.v = { x: 0, y: 0, z: 0, dist: 95, alto: 125, yaw: 0 }; // vista actual (y = altura del punto de mira)
    this.vel = { x: 0, z: 0 };
    this.arrastre = null;
    this.activa = false;
    this.target = new THREE.Vector3();
    // Zoom: pellizco con dos dedos en el móvil y rueda del ratón en el PC. Cambia la altura y la
    // distancia a la vez (misma inclinación), entre ver gente y coches de cerca y la ciudad entera.
    this.dedos = new Map();
    this.pellizco = null;
    dom.addEventListener("wheel", (e) => { if (this.activa) { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); } }, { passive: false });
    dom.addEventListener("pointerdown", (e) => {
      if (!this.activa) return;
      this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.dedos.size === 2) {
        const [a, b] = [...this.dedos.values()];
        this.pellizco = Math.hypot(a.x - b.x, a.y - b.y);
        this.arrastre = null;
        return;
      }
      this.arrastre = { x: e.clientX, y: e.clientY, t: performance.now(), movido: 0 };
      this.vel.x = this.vel.z = 0;
    });
    const soltar = (e) => { this.dedos.delete(e.pointerId); if (this.dedos.size < 2) this.pellizco = null; };
    addEventListener("pointerup", soltar);
    addEventListener("pointercancel", soltar);
    addEventListener("pointermove", (e) => {
      if (this.dedos.has(e.pointerId)) this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pellizco && this.dedos.size === 2 && this.activa) {
        const [a, b] = [...this.dedos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoom(this.pellizco / Math.max(d, 1));
        this.pellizco = d;
        return;
      }
      if (!this.arrastre || !this.activa) return;
      const a = this.arrastre, dx = e.clientX - a.x, dy = e.clientY - a.y, now = performance.now();
      const k = (this.v.alto / innerHeight) * 1.6; // metros por píxel aproximados a esta altura
      const mx = -dx * k, mz = -dy * k;
      this.mover(mx, mz);
      const dt = Math.max((now - a.t) / 1000, 0.008);
      this.vel.x = mx / dt; this.vel.z = mz / dt;
      a.x = e.clientX; a.y = e.clientY; a.t = now; a.movido += Math.abs(dx) + Math.abs(dy);
    });
    addEventListener("pointerup", () => { this.arrastre = null; });
  }

  // f > 1 aleja, f < 1 acerca. Límites: no bajar entre los tejados (35 m) ni subir más de ALTO_MAX.
  zoom(f) {
    const alto = THREE.MathUtils.clamp(this.v.alto * f, 35, ALTO_MAX);
    const k = alto / this.v.alto;
    this.v.alto = alto;
    this.v.dist *= k;
  }

  mover(dx, dz) {
    const c = Math.cos(this.v.yaw), s = Math.sin(this.v.yaw);
    this.v.x = THREE.MathUtils.clamp(this.v.x + dx * c + dz * s, this.lim.min, this.lim.max);
    this.v.z = THREE.MathUtils.clamp(this.v.z - dx * s + dz * c, this.lim.min, this.lim.max);
  }

  aplicar() {
    const { x, y = 0, z, dist, alto, yaw } = this.v;
    this.camera.position.set(x + Math.sin(yaw) * dist, y + alto, z + Math.cos(yaw) * dist);
    this.target.set(x, y, z);
    this.camera.lookAt(this.target);
    // Plano cercano según la altura: desde arriba nada está cerca de la cámara, y un plano cercano de 1 m
    // dejaba sin precisión al búfer de profundidad: marcas viales, pasos de cebra y aceras (a 1-2 cm del
    // asfalto) parpadeaban en la vista del mapa (z-fighting). Abajo y dentro de las salas, cerca (0,3 m).
    const cerca = THREE.MathUtils.clamp((alto + dist * 0.2) * 0.15, 0.3, 90);
    if (Math.abs(this.camera.near - cerca) > this.camera.near * 0.08) { this.camera.near = cerca; this.camera.updateProjectionMatrix(); }
  }

  // Vuelo suave a otra vista. La duración crece con la distancia recorrida (entre 2 y 7 s).
  // «Grúa»: si un extremo está a ras de calle y hay que recorrer distancia, la cámara sube primero por
  // encima de los tejados, viaja por arriba y baja en vertical al final (nunca atraviesa edificios).
  async volar(dest, duracion, rapidez = 1) {
    const a = { y: 0, ...this.v }, b = { ...a, y: 0, ...dest };
    let dyaw = b.yaw - a.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    const posA = this.posicion(a), posB = this.posicion(b);
    const lejos = Math.hypot(posB.x - posA.x, posB.z - posA.z) > 25;
    const grua = lejos && Math.min(posA.y, posB.y) < ALTURA_SEGURA;
    const d = Math.hypot(b.x - a.x, b.z - a.z) + Math.abs(b.alto - a.alto) + Math.abs(dyaw) * 80;
    const T = duracion ?? THREE.MathUtils.clamp(1.6 + d / 90 + (grua ? 1.5 : 0), 2, 8) / rapidez;
    const activa = this.activa;
    this.activa = false;
    const tmp = { ...a };
    await tween(T, (_e, t) => {
      if (!grua) {
        const e = smoother(t);
        for (const k of ["x", "y", "z", "dist", "alto"]) this.v[k] = a[k] + (b[k] - a[k]) * e;
        this.v.yaw = a.yaw + dyaw * e;
        return;
      }
      // Recorrido horizontal en el tramo central; subida al principio y bajada al final.
      const h = tramo(t, 0.2, 0.8);
      for (const k of ["x", "z", "dist", "y"]) tmp[k] = a[k] + (b[k] - a[k]) * h;
      tmp.yaw = a.yaw + dyaw * h;
      const sube = tramo(t, 0, 0.3), baja = tramo(t, 0.7, 1);
      const hA = posA.y, hB = posB.y, hSeg = Math.max(ALTURA_SEGURA, hA, hB);
      const altCam = t < 0.5 ? hA + (hSeg - hA) * sube : hSeg + (hB - hSeg) * baja;
      tmp.alto = altCam - tmp.y;
      Object.assign(this.v, tmp);
    }, (t) => t);
    Object.assign(this.v, b);
    this.activa = activa;
  }

  // Posición de cámara de una vista (sin tocar la cámara).
  posicion(v) {
    const y = v.y || 0;
    return { x: v.x + Math.sin(v.yaw) * v.dist, y: y + v.alto, z: v.z + Math.cos(v.yaw) * v.dist };
  }

  update(dt) {
    if (this.activa && !this.arrastre && (this.vel.x || this.vel.z)) {
      this.mover(this.vel.x * dt, this.vel.z * dt);
      const f = Math.exp(-dt * 4);
      this.vel.x *= f; this.vel.z *= f;
      if (Math.abs(this.vel.x) + Math.abs(this.vel.z) < 0.5) this.vel.x = this.vel.z = 0;
    }
    this.aplicar();
  }

  // ¿Fue un toque (sin arrastrar)? Para no lanzar acciones al soltar tras desplazar el mapa.
  get fueToque() { return !this.arrastre || this.arrastre.movido < 8; }
}

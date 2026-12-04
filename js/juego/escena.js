// Piezas comunes de las escenas de trabajo de las misiones (placas, centro de datos, piscina, frío).
//
// Cada escena es una clase con la misma forma, y mision.js no sabe nada de lo que pasa dentro:
//   interior      true = sala cerrada: se entra con un fundido a negro y la cámara solo ve la capa 1
//   plano         vista de cámara mientras se trabaja { x, y, z, dist, alto, yaw }
//   planoFinal    vista del gran final (la cámara vuela ahí mientras corre final())
//   pasos         tres funciones async, una por objeto, en el orden de mision.objetos
//   ruidos        tres sonidos de obra (claves de audio.js), uno por paso
//   final()       gran final, ~3 s
//   todo(v)       lo enseña todo un instante para precompilar (sin tirones la primera vez)
//   update(dt)    animaciones que siguen solas (LEDs, ventiladores, agua)
import * as THREE from "../../vendor/three.module.js";
import { tween } from "../anim.js?v=c9be13e-2612041823";

export const std = (o) => new THREE.MeshStandardMaterial(o);
export const CAPA_INTERIOR = 1;

// Las salas interiores están en la capa 1: la cámara las ve solo al entrar (y entonces no ve la ciudad).
// No reciben ni proyectan la sombra del sol (están bajo tierra, lejos de todo).
export function capaInterior(obj) {
  obj.traverse((o) => { o.layers.set(CAPA_INTERIOR); o.castShadow = false; o.receiveShadow = false; });
  return obj;
}

// Malla con posición, giro y sombra en una línea.
export function malla(geo, mat, x = 0, y = 0, z = 0, padre = null) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  padre?.add(m);
  return m;
}

// Textura de canvas dibujada una vez.
export function texCanvas(w, h, dibujar, { repetir = null, srgb = true } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  dibujar(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repetir[0], repetir[1]); }
  t.anisotropy = 4;
  return t;
}

// Baldosas: cuadrícula con juntas finas (suelo técnico, azulejo, piscina).
export function texBaldosa(fondo, junta, { px = 128, grosor = 3, puntos = false } = {}) {
  return texCanvas(px, px, (g, w) => {
    g.fillStyle = fondo; g.fillRect(0, 0, w, w);
    if (puntos) { // baldosa perforada del suelo técnico
      g.fillStyle = junta;
      for (let y = 14; y < w - 8; y += 10) for (let x = 14; x < w - 8; x += 10) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
    }
    g.fillStyle = junta; g.fillRect(0, 0, w, grosor); g.fillRect(0, 0, grosor, w);
  }, { repetir: [1, 1] });
}

// Pantalla con texto (temperatura, tensión…): canvas que se redibuja solo cuando cambia el texto.
export class Pantalla {
  constructor(ancho, alto, { px = 256, fondo = "#05080d" } = {}) {
    this.c = document.createElement("canvas");
    this.c.width = px; this.c.height = Math.round((px * alto) / ancho);
    this.g = this.c.getContext("2d");
    this.fondo = fondo;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.texto = null;
  }

  poner(texto, color = "#ff3b30", { tam = 0.62, fuente = "Bungee, Manrope, sans-serif" } = {}) {
    const clave = texto + color;
    if (clave === this.texto) return;
    this.texto = clave;
    const { g, c } = this;
    g.fillStyle = this.fondo; g.fillRect(0, 0, c.width, c.height);
    if (texto) {
      g.font = `${Math.round(c.height * tam)}px ${fuente}`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.shadowColor = color; g.shadowBlur = c.height * 0.12;
      g.fillStyle = color; g.fillText(texto, c.width / 2, c.height * 0.54);
    }
    this.tex.needsUpdate = true;
  }
}

// Tubo (cable, tubería) que «se tiende solo»: crece a lo largo de su recorrido con setDrawRange.
export class Tubo {
  constructor(puntos, radio, mat, { segmentos = 64, lados = 8, curva = true } = {}) {
    const ruta = curva
      ? new THREE.CatmullRomCurve3(puntos, false, "catmullrom", 0.1)
      : new THREE.CurvePath();
    if (!curva) for (let k = 0; k < puntos.length - 1; k++) ruta.add(new THREE.LineCurve3(puntos[k], puntos[k + 1]));
    this.mesh = new THREE.Mesh(new THREE.TubeGeometry(ruta, segmentos, radio, lados, false), mat);
    this.mesh.castShadow = true;
    this.total = this.mesh.geometry.index.count;
    this.crecer(0);
  }

  crecer(e) {
    // Se corta por anillos completos para que el extremo no quede «roto».
    const anillo = this.mesh.geometry.parameters.radialSegments * 6;
    this.mesh.geometry.setDrawRange(0, Math.floor((this.total * e) / anillo) * anillo);
    this.mesh.visible = e > 0;
  }
}

// Aparece con un pequeño rebote (de 0 a su tamaño), como las piezas que «se montan».
export function aparecer(obj, dur = 0.45, escala = 1) {
  obj.visible = true;
  return tween(dur, (_e, t) => {
    const s = t < 1 ? 1 - Math.pow(1 - t, 3) * Math.cos(t * 4.2) : 1; // sube, se pasa un poco y se asienta
    obj.scale.setScalar(Math.max(0.001, s * escala));
  }, (t) => t);
}

// Sala cerrada vista desde dentro: suelo, techo y cuatro paredes que miran hacia dentro.
export function sala(largo, ancho, alto, { suelo, pared, techo }) {
  const g = new THREE.Group();
  const plano = (w, h, mat, x, y, z, rx, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); g.add(m); return m;
  };
  plano(largo, ancho, suelo, 0, 0, 0, -Math.PI / 2, 0);
  plano(largo, ancho, techo, 0, alto, 0, Math.PI / 2, 0);
  plano(largo, alto, pared, 0, alto / 2, -ancho / 2, 0, 0);
  plano(largo, alto, pared, 0, alto / 2, ancho / 2, 0, Math.PI);
  plano(ancho, alto, pared, -largo / 2, alto / 2, 0, 0, Math.PI / 2);
  plano(ancho, alto, pared, largo / 2, alto / 2, 0, 0, -Math.PI / 2);
  return g;
}

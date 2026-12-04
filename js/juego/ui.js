// Interfaz HTML sobre el 3D: marcadores de misión, diálogo de la coordinadora y avisos arcade.
import * as THREE from "../../vendor/three.module.js";

const $ = (s) => document.querySelector(s);

// ---------- Marcadores ----------
// Círculo con foto, flecha diagonal hacia el edificio y etiqueta. Se proyectan desde 3D cada frame
// (solo se escribe el transform; nada de crear objetos en el bucle).
export class Marcadores {
  constructor(camera, contenedor) {
    this.camera = camera;
    this.box = contenedor;
    this.items = [];
    this.v = new THREE.Vector3();
    this.visibles = true;
  }

  add({ id, pos, img, etiqueta, bloqueado = false, onTap }) {
    const el = document.createElement("div");
    el.className = "mk" + (bloqueado ? " bloqueado" : "");
    // Chincheta: una sola pieza (círculo con la foto y punta hacia abajo); la punta señala el edificio.
    el.innerHTML = `<div class="flota"><button aria-label="${etiqueta}">
      <span class="pin"><span class="foto"><img src="${img}" alt="" /></span></span></button><span class="etiqueta">${etiqueta}</span></div>`;
    el.querySelector("button").addEventListener("click", (e) => { e.stopPropagation(); onTap?.(id); });
    el.querySelector(".etiqueta").style.top = "-108px";
    this.box.append(el);
    const it = { id, pos, el, etiquetaEl: el.querySelector(".etiqueta") };
    this.items.push(it);
    return it;
  }

  marcarHecho(id) {
    const it = this.items.find((m) => m.id === id);
    if (!it) return;
    it.el.classList.add("hecho");
    it.etiquetaEl.textContent = "✔ COMPLETADA";
  }

  mostrar(v) { this.visibles = v; for (const it of this.items) it.el.classList.toggle("oculto", !v); }

  update(w, h) {
    if (!this.visibles) return;
    for (const it of this.items) {
      this.v.copy(it.pos).project(this.camera);
      const fuera = this.v.z > 1 || Math.abs(this.v.x) > 1.3 || Math.abs(this.v.y) > 1.3;
      it.el.style.display = fuera ? "none" : "";
      if (fuera) continue;
      const x = (this.v.x * 0.5 + 0.5) * w, y = (-this.v.y * 0.5 + 0.5) * h;
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
}

// ---------- Diálogo de la coordinadora ----------
// Texto que se escribe solo, labios mientras escribe y parpadeo cada pocos segundos.
// Toca para completar la frase; toca otra vez (o «Continuar») para pasar a la siguiente.
export class Dialogo {
  constructor(audio) {
    this.audio = audio;
    this.el = $("#dialogo");
    this.txt = $("#dlg-texto");
    this.btn = $("#dlg-seguir");
    this.img = $("#sec");
    this.frames = ["base", "habla", "parpadeo"].map((n) => {
      const i = new Image(); i.src = `assets/ui/secretaria/${n}.jpg`; return i.src;
    });
    this.t = 0; this.parpadeo = 2.5; this.cola = []; this.escribiendo = false; this.resolver = null;
    // Toca en cualquier sitio para avanzar (no solo en «Continuar»). Los botones que no deben pasar el
    // diálogo (marcadores, acciones) paran la propagación. Se ignoran los toques de los primeros 250 ms:
    // el mismo toque que cerró otra cosa no debe saltarse la frase nueva.
    this.desde = 0;
    addEventListener("click", () => { if (performance.now() - this.desde > 250) this.tocar(); });
  }

  // Muestra varias frases seguidas; resuelve cuando el jugador pasa la última.
  decir(frases) {
    this.cola = [...frases];
    this.el.hidden = false;
    this.desde = performance.now();
    this.siguiente();
    return new Promise((r) => (this.resolver = r));
  }

  siguiente() {
    if (!this.cola.length) {
      this.el.hidden = true;
      const r = this.resolver; this.resolver = null; r?.();
      return;
    }
    this.frase = this.cola.shift();
    this.pos = 0; this.escribiendo = true; this.btn.hidden = true;
    this.txt.innerHTML = "";
  }

  tocar() {
    if (this.el.hidden) return;
    this.audio?.efecto("dialogo", 0.7, { eco: true });
    // Un toque basta: aunque la frase se esté escribiendo, se pasa (nada de tocar dos veces).
    this.escribiendo = false;
    this.siguiente();
  }

  // Cierra sin esperar al jugador; quien esperaba el diálogo sigue.
  cerrar() { this.cola = []; this.el.hidden = true; const r = this.resolver; this.resolver = null; r?.(); }

  update(dt) {
    if (this.el.hidden) return;
    this.t += dt;
    let frame = 0;
    if (this.escribiendo) {
      this.pos = Math.min(this.frase.length, this.pos + dt * 70);
      // Se escribe por caracteres pero respetando <b>…</b>: se recorta el texto plano y se reconstruye.
      this.txt.innerHTML = recortarHTML(this.frase, Math.floor(this.pos));
      frame = Math.floor(this.t * 9) % 2 === 0 ? 1 : 0; // labios
      if (this.pos >= this.frase.length) { this.escribiendo = false; this.btn.hidden = false; this.txt.innerHTML = this.frase; }
    }
    this.parpadeo -= dt;
    if (this.parpadeo < 0.12 && !this.escribiendo) frame = 2;
    if (this.parpadeo < 0) this.parpadeo = 2.5 + Math.random() * 2.5;
    const src = this.frames[frame];
    if (this.img.src !== src) this.img.src = src;
  }
}

function recortarHTML(html, n) {
  let out = "", visto = 0, i = 0;
  while (i < html.length && visto < n) {
    if (html[i] === "<") { const j = html.indexOf(">", i); out += html.slice(i, j + 1); i = j + 1; continue; }
    out += html[i++]; visto++;
  }
  if ((out.match(/<b>/g) || []).length > (out.match(/<\/b>/g) || []).length) out += "</b>";
  return out;
}

// ---------- Aviso arcade ----------
// Rótulo arcade. «malo» = variante roja (p. ej. «¡POR AHÍ NO!»). El texto admite <br>.
export function aviso(texto, { malo = false } = {}) {
  const el = $("#aviso");
  el.hidden = !texto;
  if (!texto) return;
  const plano = texto.replace(/<br\s*\/?>/g, "\n");
  if (el.dataset.texto === plano && el.classList.contains("malo") === malo) return; // no reiniciar la animación
  el.dataset.texto = plano;
  el.classList.toggle("malo", malo);
  el.innerHTML = "";
  const capa = document.createElement("span");
  capa.className = "capa"; capa.dataset.texto = plano;
  const t = document.createElement("span"); t.textContent = plano;
  capa.append(t); el.append(capa);
  el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
}

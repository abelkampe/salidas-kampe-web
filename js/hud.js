// HUD de rendimiento: polígonos y draw calls en pantalla, FPS y "tirones" (frames > 33 ms).
// Presupuesto pensado para un PC de stand normal y móviles de gama media (modo casa).
export const BUDGET = { triangles: 150_000, calls: 120 };
// Pantalla de selección: 3 personajes de ~10k tris. En la ciudad irán versiones más ligeras (LOD).

export class PerfHud {
  constructor(renderer, el) {
    this.renderer = renderer;
    this.el = el;
    this.frames = 0; this.acc = 0; this.worst = 0; this.hitches = 0; this.warmup = 2;
    el.addEventListener("click", () => el.classList.toggle("hidden"));
    addEventListener("keydown", (e) => { if (e.key === "p" || e.key === "P") el.classList.toggle("hidden"); });
  }

  // Llamar DESPUÉS de renderer.render() (info.render se reinicia en cada render).
  frame(dt) {
    const r = this.renderer.info.render, m = this.renderer.info.memory;
    this.tris = r.triangles; this.calls = r.calls; this.points = r.points;
    this.frames++; this.acc += dt; this.worst = Math.max(this.worst, dt);
    if (this.warmup > 0) this.warmup -= dt; else if (dt > 1 / 30) this.hitches++;
    if (this.acc < 0.5) return;

    const fps = this.frames / this.acc;
    const cls = (v, budget) => (v <= budget * 0.7 ? "ok" : v <= budget ? "warn" : "bad");
    this.el.innerHTML =
      `<span class="${fps >= 55 ? "ok" : fps >= 30 ? "warn" : "bad"}">FPS ${fps.toFixed(0).padStart(3)}</span>` +
      `  peor ${(this.worst * 1000).toFixed(0)} ms\n` +
      `<span class="${cls(this.tris, BUDGET.triangles)}">tris  ${this.tris.toLocaleString("es-ES")} / ${BUDGET.triangles.toLocaleString("es-ES")}</span>\n` +
      `<span class="${cls(this.calls, BUDGET.calls)}">calls ${this.calls} / ${BUDGET.calls}</span>\n` +
      `geo ${m.geometries}  tex ${m.textures}  pts ${this.points}\n` +
      `<span class="${this.hitches ? "warn" : "ok"}">tirones ${this.hitches}</span>` +
      (this.extra ? `
${this.extra}` : "");
    this.frames = 0; this.acc = 0; this.worst = 0;
  }
}

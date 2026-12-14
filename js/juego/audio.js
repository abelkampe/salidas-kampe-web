// Sonido con Web Audio: música suave en bucle, ambiente de ciudad (tráfico lejano y murmullo de terraza
// que sube al acercarse), motor de la furgoneta que cambia con la velocidad, y efectos cortos.
// Todo se precarga al arrancar; nada se decodifica en mitad del juego. El navegador solo deja sonar
// tras un toque del jugador: se desbloquea en el primer toque.
const ARCHIVOS = {
  musica: "musica.mp3", trafico: "trafico.mp3", terraza: "terraza.mp3", motor: "motor.mp3",
  claxon: "claxon.mp3", bien: "bien.mp3", mal: "mal.mp3", celebracion: "celebracion.mp3", validar: "validar.mp3",
  // Un sonido de confirmación por acción: pasar el diálogo, objetivos (furgoneta, edificio) y piezas.
  dialogo: "dialogo.mp3", objetivo: "objetivo.mp3", pieza: "pieza.mp3",
  obra1: "obra-taladro.mp3", obra2: "obra-paneles.mp3", obra3: "obra-inversor.mp3", whoosh: "whoosh.mp3", clic: "clic.mp3",
  // Ruidos de obra de cada misión (uno por pieza).
  datos1: "obra-datos-bandeja.mp3", datos2: "obra-datos-cable.mp3", datos3: "obra-datos-pdu.mp3",
  piscina1: "obra-piscina-bomba.mp3", piscina2: "obra-piscina-filtro.mp3", piscina3: "obra-piscina-clorador.mp3",
  frio1: "obra-frio-compresor.mp3", frio2: "obra-frio-gas.mp3", frio3: "obra-frio-termostato.mp3",
  fuga1: "obra-fuga-detector.mp3", fuga2: "obra-fuga-llave.mp3", fuga3: "obra-fuga-tubo.mp3",
  aero1: "obra-aero-bomba.mp3", aero2: "obra-aero-deposito.mp3", aero3: "obra-aero-vaso.mp3",
};
const VOL = { musica: 0.32, trafico: 0.22, terraza: 0.0, motor: 0.0, claxon: 0.45, bien: 0.7, mal: 0.55, celebracion: 0.75, validar: 0.85, dialogo: 0.8, objetivo: 0.9, pieza: 0.85, obra1: 0.35, obra2: 0.7, obra3: 0.7, whoosh: 0.5, clic: 0.5 };
for (const k of ["datos", "piscina", "frio", "fuga", "aero"]) for (const n of [1, 2, 3]) VOL[k + n] = 0.7;
// Duración máxima de algunos efectos (s), con desvanecido al final. El error nuevo ya es corto y suave: sin recorte.
const DUR = {};
const EVENTOS = ["pointerdown", "touchend", "click", "keydown"];

export class Audio {
  constructor() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.buf = {};
    this.bucles = {};
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    // El navegador puede exigir un toque: se reintenta en cada toque hasta que el audio suene.
    const quitar = async () => {
      await this.intentar();
      if (this.bucles.musica) for (const ev of EVENTOS) removeEventListener(ev, quitar, true);
    };
    for (const ev of EVENTOS) addEventListener(ev, quitar, true);
  }

  // Arranca el audio si el navegador ya lo deja (p. ej. Chrome cuando el jugador acaba de tocar «Jugar»
  // en la selección). Resuelve con true si suena.
  // Sin permiso, resume() no falla: se queda pendiente para siempre. Por eso nunca se espera más de 300 ms.
  async intentar() {
    try { await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 300))]); } catch { /* sin permiso todavía */ }
    if (this.ctx.state === "running") this.arrancarBucles();
    return this.ctx.state === "running";
  }

  // solo: lista de sonidos a cargar (por defecto, todos). La selección de oficio solo usa la música.
  async cargar(solo) {
    const lista = Object.entries(ARCHIVOS).filter(([k]) => !solo || solo.includes(k));
    await Promise.all(lista.map(async ([k, f]) => {
      try {
        const r = await fetch(`assets/audio/${f}`);
        if (!r.ok) return;
        this.buf[k] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch { /* sin ese sonido */ }
    }));
    if (this.ctx.state === "running") this.arrancarBucles();
  }

  arrancarBucles() {
    if (this.bucles.musica || !this.buf.musica) return;
    for (const k of ["musica", "trafico", "terraza", "motor"]) {
      if (!this.buf[k]) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buf[k]; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = VOL[k];
      src.connect(g).connect(this.master);
      src.start(0, Math.random() * this.buf[k].duration);
      this.bucles[k] = { src, g };
    }
  }

  // Volumen suave (sin saltos) de un bucle.
  nivel(k, v, seg = 0.4) {
    const b = this.bucles[k]; if (!b) return;
    b.g.gain.setTargetAtTime(v, this.ctx.currentTime, seg / 3);
  }

  motor(encendido) { this.nivel("motor", encendido ? 0.35 : 0, 0.8); }
  // El motor sube de tono con la velocidad (y baja suave al frenar o girar).
  motorVel(v) {
    const b = this.bucles.motor; if (!b) return;
    b.src.playbackRate.setTargetAtTime(0.85 + Math.min(1, v) * 0.45, this.ctx.currentTime, 0.25);
  }
  // Murmullo de terraza según la distancia de la cámara (0 = encima, 1 = lejos).
  terraza(cercania) { this.nivel("terraza", 0.5 * Math.max(0, Math.min(1, cercania)), 0.6); }

  // eco: repetición suave (retardo con realimentación y filtro de graves), como en los menús de juego.
  efecto(k, vol = 1, { eco = false } = {}) {
    const b = this.buf[k]; if (!b || this.ctx.state === "closed") return;
    // Si el contexto aún no corre (el toque que lo desbloquea es este mismo), se pide arrancar y el sonido
    // queda programado: suena en cuanto arranca, unos milisegundos después.
    if (this.ctx.state !== "running") this.ctx.resume();
    const src = this.ctx.createBufferSource(); src.buffer = b;
    const g = this.ctx.createGain(); g.gain.value = VOL[k] * vol;
    src.connect(g).connect(this.master);
    if (eco) {
      const d = this.ctx.createDelay(1), fb = this.ctx.createGain(), filtro = this.ctx.createBiquadFilter(), mezcla = this.ctx.createGain();
      d.delayTime.value = 0.14; fb.gain.value = 0.38; filtro.type = "lowpass"; filtro.frequency.value = 3200; mezcla.gain.value = 0.45;
      g.connect(d); d.connect(filtro); filtro.connect(fb); fb.connect(d); filtro.connect(mezcla); mezcla.connect(this.master);
      // Se desconecta al apagarse la cola del eco (no se acumulan nodos).
      setTimeout(() => { for (const n of [d, fb, filtro, mezcla]) n.disconnect(); }, (b.duration + 1.6) * 1000);
    }
    const t0 = this.ctx.currentTime;
    src.start(t0);
    if (DUR[k]) {
      g.gain.setValueAtTime(VOL[k] * vol, t0 + DUR[k] * 0.4);
      g.gain.linearRampToValueAtTime(0, t0 + DUR[k]);
      src.stop(t0 + DUR[k] + 0.02);
    }
  }
}

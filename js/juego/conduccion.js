// Conducción de la furgoneta: sin joystick. La furgoneta sigue la ruta sola y nunca se para: antes de cada
// giro (y de la rotonda) sale «DESLIZA» hacia el lado que toca. Si el jugador desliza bien, suena el acierto;
// si no desliza a tiempo, el aviso desaparece y la furgoneta gira igual. Los coches que van delante de ella
// por la ruta van a su ritmo (no la frenan) y tienen verde en los cruces.
//
// La furgoneta entra en la simulación de tráfico como un coche más (los de detrás frenan y hacen cola
// de forma natural). Flechas brillantes en el asfalto marcan el camino; un cilindro de luz marca el destino.
import * as THREE from "../../vendor/three.module.js";
import { aviso } from "./ui.js?v=c9be13e-2612041823";

const $ = (s) => document.querySelector(s);
const tmp = { x: 0, z: 0, tx: 0, tz: 0 };

// ---------- Ruta por nodos: ["1,4", "1,5", …] → lista de tramos (carril, conector, carril…) ----------
export function rutaPorNodos(grafo, nodos) {
  const ruta = [];
  const carril = (a, b) => grafo.carriles.find((c) => c.desde === a && c.hasta === b);
  for (let k = 0; k < nodos.length - 1; k++) {
    const c = carril(nodos[k], nodos[k + 1]);
    if (!c) throw new Error(`No hay calle de ${nodos[k]} a ${nodos[k + 1]}`);
    if (ruta.length) {
      const prev = ruta[ruta.length - 1];
      const con = prev.sig.find((x) => x.salida === c);
      if (!con) throw new Error(`No hay giro en ${nodos[k]}`);
      ruta.push(con);
    }
    ruta.push(c);
  }
  return ruta;
}

// Textura de flecha (chevron) para el asfalto.
// Flecha con halo: núcleo casi blanco, cuerpo amarillo y resplandor ancho y difuso (un «bloom» pintado en
// la textura, que con mezcla aditiva brilla sobre el asfalto sin coste de posproceso en el móvil).
function texChevron() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  const trazo = () => { g.beginPath(); g.moveTo(52, 196); g.lineTo(128, 72); g.lineTo(204, 196); g.stroke(); };
  g.lineCap = "round"; g.lineJoin = "round";
  g.shadowColor = "rgba(255, 214, 80, 0.9)";
  for (const [ancho, blur, color] of [[70, 40, "rgba(237,205,69,0.18)"], [46, 24, "rgba(237,205,69,0.45)"], [30, 10, "#ffd84a"], [12, 0, "#fff7d1"]]) {
    g.shadowBlur = blur; g.strokeStyle = color; g.lineWidth = ancho; trazo();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Cilindro de luz del destino: un resplandor que se apaga hacia arriba y aros brillantes que suben sin
// parar desde el suelo. El anillo del suelo late (se ensancha y se estrecha).
function cilindroDestino() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, color: { value: new THREE.Color(0xedcd45) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform float t; uniform vec3 color; varying vec2 vUv;
      void main(){ float fade = pow(1.0 - vUv.y, 1.4);
        float r = fract(vUv.y * 3.0 - t * 0.55);            // tres aros a la vez, siempre hacia arriba
        float aro = smoothstep(0.0, 0.05, r) * (1.0 - smoothstep(0.05, 0.16, r));
        gl_FragColor = vec4(color * (0.5 + 1.1 * aro), fade * (0.32 + 0.68 * aro)); }`,
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 7, 32, 1, true), mat);
  m.position.y = 3.5;
  m.renderOrder = 5;
  const anillo = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 40), new THREE.MeshBasicMaterial({ color: 0xedcd45, transparent: true, opacity: 0.9, depthWrite: false }));
  anillo.rotation.x = -Math.PI / 2; anillo.position.y = -3.45;
  m.add(anillo);
  m.userData.anillo = anillo;
  m.visible = false;
  return m;
}

export class Conduccion {
  constructor(scene, trafico, furgo, audio) {
    this.scene = scene;
    this.tr = trafico;
    this.furgo = furgo;
    this.audio = audio;
    this.flechas = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: texChevron(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff }), 400);
    this.flechas.count = 0; this.flechas.frustumCulled = false; this.flechas.renderOrder = 4;
    this.flechas.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.flechas);
    this.cil = cilindroDestino();
    scene.add(this.cil);
    this.activo = false;
    this.col = new THREE.Color();
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    this.y = new THREE.Vector3(0, 1, 0);
    this.swipe = null;
    addEventListener("pointerdown", (e) => { if (this.esperando) this.swipe = { x: e.clientX, y: e.clientY }; });
    addEventListener("pointerup", (e) => {
      if (!this.esperando || !this.swipe) return;
      const dx = e.clientX - this.swipe.x, dy = e.clientY - this.swipe.y; this.swipe = null;
      if (Math.hypot(dx, dy) < 40) return;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "izq" : "der") : dy < 0 ? "recto" : null;
      if (dir) this.decidir(dir);
    });
  }

  // Coloca la furgoneta aparcada junto a la acera en un carril (sin entrar todavía en el tráfico).
  // Los coches que pasen por ese carril se apartan para dejar medio metro de margen.
  aparcar(tramo, s) {
    tramo.muestra(s, tmp);
    const dx = -tmp.tz, dz = tmp.tx; // derecha del carril
    this.furgo.position.set(tmp.x + dx * APARCADA, 0, tmp.z + dz * APARCADA);
    this.furgo.rotation.y = Math.atan2(-tmp.tz, tmp.tx);
    this.aparcada = { tramo, s };
    this.tr.obstaculos = this.tr.obstaculos.filter((o) => o.id !== "furgo");
    this.tr.obstaculos.push({ id: "furgo", tramo, s0: s - 3.2, s1: s + 3.2, aparta: 1.0 });
  }

  // Empieza el viaje por `ruta` hasta la distancia `sFinal` del último tramo. Resuelve al llegar.
  // vInicial > 0: sale ya lanzada desde el carril (conducción corta), sin la maniobra de salir de la acera.
  conducir(ruta, sFinal, { vInicial = 0 } = {}) {
    this.ruta = ruta;
    const c = {
      id: -1, jugador: true, L: 5.4, tramo: ruta[0], s: this.aparcada.s + 2.7, v: vInicial, hint: 0, siguiente: null, espera: 0,
      ruta, rutaIdx: 0, vmax: V_FURGO, parada: null, modelo: null,
    };
    this.c = c;
    ruta[0].coches.push(c);
    this.tr.lista.push(c);
    this.decididos = new Set();
    // Puntos de decisión: conectores con giro, y todas las entradas a rotonda.
    // Sin decisiones: la furgoneta gira sola por la ruta y no sale ninguna indicación («DESLIZA», «¡POR AHÍ
    // NO!»). La conducción es un paseo corto y rápido; las flechas del asfalto marcan el camino.
    this.decisiones = new Set();
    this.sFinal = sFinal;
    this.tr.obstaculos = this.tr.obstaculos.filter((o) => o.id !== "furgo"); // ya no está aparcada
    this.colocarFlechas();
    // Más coches de frente por las calles de la ruta (traídos de lejos, fuera de cuadro).
    const opuestos = ruta.filter((t) => t.tipo === "carril")
      .map((t) => this.tr.g.carriles.find((o) => o.desde === t.hasta && o.hasta === t.desde)).filter(Boolean);
    this.tr.reforzar(opuestos, 3, this.furgo.position);
    // Distancia total hasta el destino (para el contador).
    this.total = ruta.slice(0, -1).reduce((a, t) => a + t.len, 0) + sFinal - this.c.s;
    this.base0 = this.c.s;
    this.distEl = $("#distancia"); this.distNum = $("#dist-num"); this.distVista = -1; this.distTramo = -1;
    this.distEl.hidden = false; this.distEl.classList.remove("cerca");
    const fin = ruta[ruta.length - 1];
    fin.muestra(sFinal, tmp);
    this.cil.position.set(tmp.x, 3.5, tmp.z);
    this.cil.visible = true;
    this.activo = true;
    this.tSalida = vInicial > 0 ? 1 : 0; // transición de la acera al carril
    this.audio?.motor(true);
    return new Promise((r) => (this.alLlegar = r));
  }

  colocarFlechas() {
    let n = 0;
    this.puntos = [];
    let acum = 0;
    this.ruta.forEach((t, i) => {
      const s0 = i === 0 ? this.aparcada.s + 6 : 0;
      const s1 = i === this.ruta.length - 1 ? this.sFinal - 4 : t.len;
      for (let s = s0; s < s1; s += 4.2) {
        t.muestra(s, tmp);
        this.p.set(tmp.x, 0.06, tmp.z);
        this.q.setFromAxisAngle(this.y, Math.atan2(tmp.tx, tmp.tz) + Math.PI);
        this.m.compose(this.p, this.q, this.s);
        this.flechas.setMatrixAt(n, this.m);
        this.puntos.push({ i, s, g: acum + s });
        if (++n >= 400) break;
      }
      acum += t.len;
    });
    this.flechas.count = n;
    this.flechas.instanceMatrix.needsUpdate = true;
  }

  decidir(dir) {
    const i = this.esperando;
    const con = this.ruta[i];
    const esperado = con.rotonda && con.giro === "recto" ? "recto" : con.giro;
    if (dir === esperado) {
      this.decididos.add(i);
      this.esperando = null;
      this.c.parada = null;
      $("#giro").hidden = true;
      aviso("");
      this.audio?.efecto("bien");
    } else {
      aviso("¡POR AHÍ<br>NO!", { malo: true });
      this.audio?.efecto("mal");
      setTimeout(() => { if (this.esperando === i) aviso(""); }, 900);
    }
  }

  update(dt, t) {
    if (this.cil.visible) {
      this.cil.material.uniforms.t.value = t;
      const lat = 1 + 0.16 * Math.sin(t * 3.2);
      this.cil.userData.anillo.scale.set(lat, lat, 1);
    }
    if (!this.activo) return;
    const c = this.c;
    // Decisiones: el aviso «DESLIZA» sale 40 m antes del cruce con la furgoneta en marcha (nunca se para).
    const sigIdx = c.rutaIdx + 1;
    const resto = c.tramo.len - c.s;
    if (this.decisiones.has(sigIdx) && !this.decididos.has(sigIdx)) {
      if (resto < 40 && this.esperando !== sigIdx) {
        this.esperando = sigIdx;
        const con = this.ruta[sigIdx];
        const dir = con.rotonda && con.giro === "recto" ? "recto" : con.giro;
        const g = $("#giro"); g.hidden = false; g.className = "giro " + dir;
      }
    } else if (c.rutaIdx === this.ruta.length - 1) {
      // Llegada: el modelo de tráfico empezaba a frenar muy lejos y se arrastraba unos 5 s. Ahora va a su
      // velocidad hasta FRENADA m del destino y frena de una vez, parándose justo en el cilindro (< 1 s).
      const d = this.sFinal - c.s;
      if (!c.guion && d < FRENADA) { c.guion = true; c.aFreno = (c.v * c.v) / (2 * Math.max(d, 0.5)); }
      if (c.guion) {
        c.v = Math.max(0, c.v - c.aFreno * dt);
        c.s = Math.min(this.sFinal, c.s + c.v * dt);
        if (c.v < 0.05 || c.s >= this.sFinal - 0.02) { c.v = 0; return this.llegar(); }
      }
    }
    // Ya está en el giro y no ha deslizado: se quita la indicación y sigue (la ruta ya sabe por dónde).
    if (this.esperando != null && c.rutaIdx >= this.esperando) {
      this.decididos.add(this.esperando);
      this.esperando = null;
      $("#giro").hidden = true;
      aviso("");
    }
    // Escolta: los coches que van por delante en la ruta (hasta 130 m) van más rápido que la furgoneta y
    // no paran en semáforos: se apartan de su camino. Si uno está cerca (< 40 m) y va más lento que ella
    // (p. ej. acaba de incorporarse desde parado), recibe un empujón extra para que no la frene.
    const lim = this.tr.t + 0.4;
    let dist = -c.s;
    // Los que van a meterse en la ruta por delante (vienen de una calle lateral) también escoltan.
    const delante = new Set();
    for (let k = c.rutaIdx + 1, dd = c.tramo.len - c.s; k < Math.min(this.ruta.length, c.rutaIdx + 6) && dd < 130; k++) { delante.add(this.ruta[k]); dd += this.ruta[k].len; }
    // Los que ya están cruzando el próximo cruce de la furgoneta (por otra trayectoria) aceleran para
    // dejarlo libre antes de que llegue: así nadie se cruza por delante de ella.
    const nodo = this.tr.prioridad?.nodo;
    for (const o of this.tr.lista) {
      if (o !== c && nodo && o.tramo.tipo === "conector" && o.tramo.nodo === nodo && !this.ruta.includes(o.tramo)) {
        o.escolta = lim;
        o.v = Math.min(13, o.v + 9 * dt);
      }
      if (o === c || !o.siguiente || !delante.has(o.siguiente) || this.ruta.includes(o.tramo)) continue;
      o.escolta = lim;
      if (o.v < c.v + 2) o.v = Math.min(c.v + 2, o.v + 10 * dt);
    }
    for (let k = c.rutaIdx; k < Math.min(this.ruta.length, c.rutaIdx + 6) && dist < 130; k++) {
      for (const o of this.ruta[k].coches) {
        if (o === c || (k === c.rutaIdx && o.s <= c.s)) continue;
        const d = dist + o.s;
        if (d >= 130) continue;
        o.escolta = lim;
        if (d < 40 && o.v < c.v + 2) o.v = Math.min(c.v + 2, o.v + 10 * dt);
      }
      dist += this.ruta[k].len;
    }
    // Furgoneta: posición sobre el carril (con salida suave desde la acera al arrancar).
    c.hint = c.tramo.muestraSuave(c.s - c.L / 2, tmp, c.hint);
    this.tSalida = Math.min(1, this.tSalida + dt / 1.6);
    const lado = (1 - smooth(this.tSalida)) * APARCADA;
    this.furgo.position.set(tmp.x - tmp.tz * lado, 0, tmp.z + tmp.tx * lado);
    // Orientación amortiguada: la furgoneta gira con suavidad, sin saltos.
    const objetivo = Math.atan2(-tmp.tz, tmp.tx);
    let d = objetivo - this.furgo.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.furgo.rotation.y += d * (1 - Math.exp(-dt * 9));
    this.audio?.motorVel(c.v / V_FURGO);
    // Ola verde: el próximo cruce de la ruta se pone verde para la furgoneta (y para los coches que van
    // delante de ella), así no se queda atascada detrás de un semáforo. Si va a girar, solo su carril tiene
    // verde: los que vienen de frente esperan. Mientras cruza (conector) se mantiene la misma prioridad.
    if (c.tramo.tipo === "carril") {
      const sig = this.ruta[c.rutaIdx + 1];
      const gira = sig && sig.tipo === "conector" && sig.giro !== "recto";
      this.tr.prioridad = { nodo: c.tramo.hasta, eje: c.tramo.eje, carril: gira ? c.tramo : null, propio: c.tramo };
    }
    // Flechas: solo las que quedan por delante, con una onda de brillo que avanza.
    let gVan = 0;
    for (let k = 0; k < c.rutaIdx; k++) gVan += this.ruta[k].len;
    gVan += c.s;
    for (let k = 0; k < this.puntos.length; k++) {
      const d = this.puntos[k].g - gVan;
      // Onda de brillo que avanza hacia delante; nunca se apaga del todo (siempre se ve el camino).
      const a = d < 3 ? 0 : 0.55 + 0.75 * Math.max(0, Math.sin(t * 4.5 - k * 0.55)) ** 2;
      this.col.setRGB(a, a, a);
      this.flechas.setColorAt(k, this.col);
    }
    if (this.flechas.instanceColor) this.flechas.instanceColor.needsUpdate = true;
    // Contador de metros: baja según se acerca; da un pequeño salto cada 25 m.
    const faltan = Math.max(0, Math.round(this.total - (gVan - this.base0)));
    if (faltan !== this.distVista) {
      this.distVista = faltan;
      this.distNum.textContent = faltan;
      const tramo = Math.floor(faltan / 25);
      if (tramo !== this.distTramo) {
        if (this.distTramo >= 0) this.distNum.parentElement.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
        this.distTramo = tramo;
      }
      this.distEl.classList.toggle("cerca", faltan < 60);
    }
  }

  // Punto de la ruta `adelante` metros por delante de la furgoneta (para que la cámara anticipe las curvas).
  puntoAdelante(adelante, out) {
    const c = this.c;
    let i = c.rutaIdx, s = c.s - c.L / 2 + adelante;
    while (i < this.ruta.length - 1 && s > this.ruta[i].len) { s -= this.ruta[i].len; i++; }
    this.ruta[i].muestra(Math.min(s, this.ruta[i].len), out);
    return out;
  }

  llegar() {
    this.activo = false;
    this.distEl.hidden = true;
    this.tr.prioridad = null;
    this.flechas.count = 0;
    this.cil.visible = true;
    this.audio?.motor(false);
    $("#giro").hidden = true;
    aviso("");
    // La furgoneta se queda aparcada: sale del tráfico y se arrima a la acera.
    const c = this.c;
    const arr = c.tramo.coches; arr.splice(arr.indexOf(c), 1);
    this.tr.lista.splice(this.tr.lista.indexOf(c), 1);
    this.aparcar(c.tramo, c.s);
    this.alLlegar?.();
  }

  // Puntos alrededor de la furgoneta (en coordenadas de mundo). En España el conductor va a la izquierda
  // (lado de la calzada): para subir, el jugador rodea el morro desde la acera hasta la puerta del conductor.
  punto(adelante, derecha) {
    const yaw = this.furgo.rotation.y, fx = Math.cos(yaw), fz = -Math.sin(yaw); // delante
    const rx = -fz, rz = fx; // derecha (acera)
    return [this.furgo.position.x + fx * adelante + rx * derecha, this.furgo.position.z + fz * adelante + rz * derecha];
  }
  puertaConductor() { return this.punto(1.25, -1.45); }
  // Camino desde la acera hasta la puerta del conductor rodeando el morro (y al revés para bajar).
  caminoASubir() { return [this.punto(3.4, 1.7), this.punto(3.6, 0), this.punto(3.4, -1.7), this.puertaConductor()]; }
  caminoABajar() { return [this.punto(3.4, -1.7), this.punto(3.6, 0), this.punto(3.4, 1.7), this.punto(2.2, 2.4)]; }
  // Bajar rodeando la trasera (así la cámara lo ve pasar por detrás de la furgoneta) hasta la acera.
  caminoABajarPorDetras() { return [this.punto(0.6, -1.6), this.punto(-3.5, -1.5), this.punto(-3.9, 0), this.punto(-3.5, 1.7), this.punto(-2.4, 2.6)]; }
  trasera() {
    const yaw = this.furgo.rotation.y, fx = Math.cos(yaw), fz = -Math.sin(yaw);
    return new THREE.Vector3(this.furgo.position.x - fx * 3.2, 1.2, this.furgo.position.z - fz * 3.2);
  }
}

const smooth = (t) => t * t * (3 - 2 * t);
// Desplazamiento de la furgoneta aparcada respecto al eje del carril, hacia la acera (m).
const APARCADA = 1.35;
const FRENADA = 4; // m antes del destino en los que la furgoneta frena: a 21 m/s se para en ~0,4 s (frenazo de arcade)
export const V_FURGO = 21; // m/s (75 km/h): la conducción es corta y tiene que sentirse rápida

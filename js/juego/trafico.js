// Tráfico: grafo de carriles, giros en los cruces, rotonda, semáforos y coches que guardan distancia.
//
// - Carril: tramo recto por la derecha (se circula por la derecha) entre dos cruces.
// - Conector: curva dentro del cruce que une un carril que llega con otro que sale (recto, izquierda,
//   derecha). En la rotonda el conector da la vuelta en sentido antihorario visto desde arriba.
// - Cada coche sigue una ruta (carril → conector → carril…) con un modelo de seguimiento sencillo
//   (IDM): acelera hasta su velocidad y frena según la distancia al de delante, al semáforo o a la rotonda.
//
// Rendimiento: el bucle no crea objetos (vectores y matrices reutilizados); los coches se dibujan con
// InstancedMesh (4 draw calls por modelo de coche).
import * as THREE from "../../vendor/three.module.js";
import { NODOS, PASO, CARRIL, ROTONDA_R, nodo, esRotonda, rng } from "./layout.js?v=c9be13e-2612041823";

const DESPEJE = 10.5; // distancia del centro del cruce al final del carril (línea de detención)
const R_ANILLO = 9.4; // radio del carril de la rotonda

// ---------- Trayectorias ----------
class Tramo {
  constructor(pts, tipo) {
    this.tipo = tipo; // "carril" | "conector"
    this.pts = pts; // [x, z] …
    this.cum = [0];
    for (let k = 1; k < pts.length; k++) this.cum.push(this.cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    this.len = this.cum[this.cum.length - 1];
    this.sig = []; // tramos siguientes
    this.coches = [];
  }
  // Escribe en out {x, z, tx, tz} el punto a distancia s (hint = índice de segmento para acelerar).
  muestra(s, out, hint = 0) {
    let k = Math.min(hint, this.pts.length - 2);
    while (k > 0 && this.cum[k] > s) k--;
    while (k < this.pts.length - 2 && this.cum[k + 1] < s) k++;
    const a = this.pts[k], b = this.pts[k + 1], l = this.cum[k + 1] - this.cum[k] || 1;
    // Sin recortar t: antes del inicio o pasado el final, el tramo se prolonga en su misma dirección.
    // (Recortarlo hacía que dos muestras cayeran en el mismo punto, dirección nula y giro brusco.)
    const t = (s - this.cum[k]) / l;
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t;
    out.tx = (b[0] - a[0]) / l; out.tz = (b[1] - a[1]) / l;
    return k;
  }
  // Como muestra(), pero con la dirección calculada entre dos puntos separados 2,4 m: en las curvas el
  // giro es continuo (no a saltos en cada segmento de la polilínea).
  muestraSuave(s, out, hint = 0) {
    const k = this.muestra(s, out, hint);
    const x = out.x, z = out.z;
    this.muestra(s + 1.2, tmpB, k);
    const ax = tmpB.x, az = tmpB.z;
    this.muestra(s - 1.2, tmpB, Math.max(0, k - 1));
    let dx = ax - tmpB.x, dz = az - tmpB.z; const l = Math.hypot(dx, dz) || 1;
    out.x = x; out.z = z; out.tx = dx / l; out.tz = dz / l;
    return k;
  }
}
const tmpB = { x: 0, z: 0, tx: 0, tz: 0 };

function bezier(p0, c, p1, n = 10) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
  }
  return out;
}
function cruceRectas(p, u, q, v) {
  // p + a·u = q + b·v → devuelve el punto o null si son paralelas
  const d = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(d) < 1e-4) return null;
  const a = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / d;
  return [p[0] + u[0] * a, p[1] + u[1] * a];
}

export function construirGrafo() {
  const carriles = [];
  const llegan = new Map(), salen = new Map(); // "i,j" → carriles
  const key = (i, j) => `${i},${j}`;
  const despeje = (i, j) => (esRotonda(i, j) ? ROTONDA_R + 0.5 : DESPEJE);
  for (let i = 0; i < NODOS; i++)
    for (let j = 0; j < NODOS; j++)
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= NODOS || jj >= NODOS) continue;
        const a = nodo(i, j), b = nodo(ii, jj), u = [di, dj], der = [-dj, di];
        const p0 = [a.x + u[0] * despeje(i, j) + der[0] * CARRIL, a.z + u[1] * despeje(i, j) + der[1] * CARRIL];
        const p1 = [b.x - u[0] * despeje(ii, jj) + der[0] * CARRIL, b.z - u[1] * despeje(ii, jj) + der[1] * CARRIL];
        const c = new Tramo([p0, p1], "carril");
        Object.assign(c, { desde: key(i, j), hasta: key(ii, jj), u, eje: di !== 0 ? "EW" : "NS" });
        carriles.push(c);
        if (!llegan.has(c.hasta)) llegan.set(c.hasta, []);
        if (!salen.has(c.desde)) salen.set(c.desde, []);
        llegan.get(c.hasta).push(c); salen.get(c.desde).push(c);
      }
  const conectores = [];
  for (let i = 0; i < NODOS; i++)
    for (let j = 0; j < NODOS; j++) {
      const k = key(i, j), entra = llegan.get(k) || [], sale = salen.get(k) || [];
      const n = nodo(i, j), rot = esRotonda(i, j);
      for (const L of entra)
        for (const O of sale) {
          if (O.hasta === L.desde) continue; // sin cambios de sentido
          const pa = L.pts[1], pb = O.pts[0];
          const cr = L.u[0] * O.u[1] - L.u[1] * O.u[0];
          const giro = cr > 0.5 ? "der" : cr < -0.5 ? "izq" : "recto";
          let pts;
          if (rot) {
            // Entra al anillo, gira en sentido antihorario (visto desde arriba = ángulo decreciente) y sale.
            const ti = Math.atan2(pa[1] - n.z, pa[0] - n.x) - 0.25, to = Math.atan2(pb[1] - n.z, pb[0] - n.x) + 0.25;
            let d = ti - to; while (d <= 0) d += Math.PI * 2; while (d > Math.PI * 2) d -= Math.PI * 2;
            pts = [pa];
            const pasos = Math.max(4, Math.round((d * R_ANILLO) / 1.6));
            for (let q = 0; q <= pasos; q++) { const t = ti - (d * q) / pasos; pts.push([n.x + Math.cos(t) * R_ANILLO, n.z + Math.sin(t) * R_ANILLO]); }
            pts.push(pb);
          } else {
            const c = cruceRectas(pa, L.u, pb, O.u) || [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
            pts = bezier(pa, c, pb, giro === "recto" ? 2 : 18);
          }
          const C = new Tramo(pts, "conector");
          Object.assign(C, { nodo: k, rotonda: rot, giro, entrada: L, salida: O, centro: n });
          C.sig = [O];
          L.sig.push(C);
          conectores.push(C);
        }
    }
  return { carriles, conectores, todos: [...carriles, ...conectores], llegan, salen };
}

// ---------- Semáforos ----------
// En cada cruce normal: fase NS verde / EW verde, alternando, con un rojo total corto entre medias.
const CICLO = 9, AMBAR = 2;
function verde(nodoKey, eje, t) {
  const [i, j] = nodoKey.split(",").map(Number);
  const tt = (t + (i * 3.7 + j * 5.3)) % (CICLO * 2);
  const fase = tt < CICLO ? "NS" : "EW", dentro = tt % CICLO;
  return fase === eje && dentro < CICLO - AMBAR;
}

// ---------- Colores del tráfico ----------
// Cada modelo es una foto con su color. Para que no todos los coches sean iguales, cada instancia lleva un
// giro de tono (solo en la pintura: píxeles saturados; cristales, ruedas y cromados no cambian) y un brillo
// (los coches grises pasan de casi negros a casi blancos). Todo en el shader: sigue siendo 1 draw call.
const TONOS = [0, 0, 2.2, 4.1, 1.1, 3.3, 5.2, 0.6]; // rad; el 0 repetido deja más coches con su color original
function colores(im, mat, r) {
  const n = im.count, tono = new Float32Array(n), brillo = new Float32Array(n);
  for (let k = 0; k < n; k++) { tono[k] = TONOS[Math.floor(r() * TONOS.length)]; brillo[k] = 0.55 + r() * 0.75; }
  im.geometry = im.geometry.clone(); // los atributos por instancia van en la geometría de este InstancedMesh
  im.geometry.setAttribute("tono", new THREE.InstancedBufferAttribute(tono, 1));
  im.geometry.setAttribute("brillo", new THREE.InstancedBufferAttribute(brillo, 1));
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float tono;\nattribute float brillo;\nvarying float vTono;\nvarying float vBrillo;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTono = tono; vBrillo = brillo;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vTono; varying float vBrillo;
vec3 girarTono(vec3 c, float a) {
  const mat3 aYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 aRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = aYIQ * c; float h = atan(y.z, y.y) + a, ch = length(y.yz);
  return aRGB * vec3(y.x, ch * cos(h), ch * sin(h));
}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
{ vec3 c = diffuseColor.rgb; float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float pintura = smoothstep(0.12, 0.3, sat);
  c = mix(c, girarTono(c, vTono), pintura);
  float gris = 1.0 - pintura, luz = dot(c, vec3(0.333));
  c = mix(c, c * vBrillo, gris * smoothstep(0.25, 0.45, luz)); // solo carrocería clara gris, no lunas ni ruedas
  diffuseColor.rgb = clamp(c, 0.0, 1.0); }`);
  };
  mat.customProgramCacheKey = () => "trafico-colores";
}

// ---------- Simulación ----------
const V_ESCOLTA = 27; // bastante más que la furgoneta (21 m/s): se aleja de ella en vez de frenarla
const V_ESCOLTA_GIRO = 17; // y gira más rápido que ella (14 m/s)
const V_CRUCERO = 10, V_GIRO = 6.5, A_MAX = 2.2, B_COMODO = 3.2, S0 = 2.2, T_HUECO = 1.1;
const tmp = { x: 0, z: 0, tx: 0, tz: 0 };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);

export class Trafico {
  // modelos: { nombre: { geo, mat, L } } (vehículos fotográficos de vehiculos.js)
  constructor(scene, grafo, modelosVeh, { coches = 40, semilla = 3 } = {}) {
    this.g = grafo;
    this.t = 0;
    this.r = rng(semilla);
    this.lista = [];
    // Vehículos aparcados que invaden un poco el carril: los coches se apartan al pasar.
    this.obstaculos = [];
    // Un InstancedMesh por modelo de coche (malla y textura únicas).
    const reparto = Object.keys(modelosVeh).map((n) => [n, 1 / Object.keys(modelosVeh).length]);
    this.modelos = {};
    for (const [nombre, frac] of reparto) {
      const m = modelosVeh[nombre], n = Math.max(1, Math.round(coches * frac));
      const im = new THREE.InstancedMesh(m.geo, m.mat, n);
      colores(im, m.mat, this.r);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
      this.modelos[nombre] = { partes: { cuerpo: im }, lista: [im], n, L: m.L, usados: 0 };
    }
    // Coloca los coches repartidos por los carriles, separados.
    const carriles = grafo.carriles.slice().sort(() => this.r() - 0.5);
    let ci = 0;
    for (const [nombre] of reparto) {
      const mod = this.modelos[nombre];
      for (let k = 0; k < mod.n; k++) {
        const tramo = carriles[ci++ % carriles.length];
        const s = 2 + (tramo.coches.length * (mod.L + 6));
        if (s > tramo.len - mod.L) continue;
        const coche = { id: this.lista.length, modelo: mod, idx: mod.usados++, L: mod.L, tramo, s, v: V_CRUCERO * 0.6, hint: 0, siguiente: null, espera: 0 };
        tramo.coches.push(coche);
        this.lista.push(coche);
      }
      for (const p of mod.lista) p.count = mod.usados;
    }
  }

  // Elige el siguiente tramo al final de un carril (prefiere seguir recto).
  elegir(coche) {
    const ops = coche.tramo.sig;
    if (!ops.length) return null;
    if (coche.ruta) return coche.ruta[coche.rutaIdx + 1] || null;
    const rectos = ops.filter((o) => o.giro === "recto");
    if (rectos.length && this.r() < 0.55) return rectos[Math.floor(this.r() * rectos.length)];
    return ops[Math.floor(this.r() * ops.length)];
  }

  // Distancia libre por delante (al coche de delante o a un obstáculo) y velocidad del de delante.
  // Se escriben en c.gap y c.vl (sin crear arrays: nada de basura en el bucle).
  huecoDelante(c) {
    let gap = Infinity, vl = 0;
    for (const o of c.tramo.coches) if (o !== c && o.s > c.s && o.s - o.L - c.s < gap) { gap = o.s - o.L - c.s; vl = o.v; }
    if (gap === Infinity) {
      const resto = c.tramo.len - c.s;
      if (!c.siguiente) c.siguiente = this.elegir(c);
      const sig = c.siguiente;
      if (sig) {
        let min = null;
        for (const o of sig.coches) if (!min || o.s < min.s) min = o;
        if (min) { gap = resto + min.s - min.L; vl = min.v; }
        // Un paso más (los conectores son cortos).
        else if (sig.sig[0]) {
          const s2 = c.ruta ? c.ruta[c.rutaIdx + 2] : sig.sig[0];
          if (s2) { for (const o of s2.coches) if (!min || o.s < min.s) min = o; if (min) { gap = resto + sig.len + min.s - min.L; vl = min.v; } }
        }
      }
    }
    // Semáforo / ceda el paso al final de un carril (no para la furgoneta ni para los que la escoltan).
    if (c.tramo.tipo === "carril" && !c.jugador && !(c.escolta > this.t)) {
      const resto = c.tramo.len - c.s;
      if (resto < 30) {
        const sig = c.siguiente || (c.siguiente = this.elegir(c));
        let parar = false;
        if (sig?.rotonda) parar = this.ocupadaRotonda(sig, c);
        else if (sig) {
          const p = this.prioridad;
          // Prioridad de la furgoneta: verde para su eje; si va a girar, verde solo para su carril (los que
          // vienen de frente también esperan, y se ve la cola parada mientras gira).
          // Si la furgoneta sigue recto, los de frente que giran a la izquierda (cruzarían su trayectoria) esperan.
          const luz = p && p.nodo === c.tramo.hasta
            ? (p.carril ? c.tramo === p.carril : p.eje === c.tramo.eje && (c.tramo === p.propio || sig.giro !== "izq"))
            : verde(c.tramo.hasta, c.tramo.eje, this.t);
          parar = !luz && resto > 1.5;
        }
        if (parar && resto - 0.8 < gap) { gap = Math.max(0, resto - 0.8); vl = 0; }
      }
    }
    // Parada forzada (la furgoneta esperando al jugador).
    if (c.parada !== undefined && c.parada !== null) {
      const d = c.parada - c.s;
      // + S0: el modelo deja S0 metros de margen ante un obstáculo; así se para justo en la línea.
      if (d >= -0.5 && d + S0 < gap) { gap = Math.max(0, d) + S0 - 0.2; vl = 0; }
    }
    c.gap = gap; c.vl = vl;
  }

  // ¿Hay un coche en el anillo a punto de pasar por delante de la entrada?
  ocupadaRotonda(conector, yo) {
    const n = conector.centro, a0 = Math.atan2(conector.pts[0][1] - n.z, conector.pts[0][0] - n.x);
    for (const c of this.g.conectores) {
      if (!c.rotonda || c.nodo !== conector.nodo) continue;
      for (const o of c.coches) {
        if (o === yo || o.s < 3) continue;
        o.tramo.muestra(o.s, tmp, o.hint);
        let d = Math.atan2(tmp.z - n.z, tmp.x - n.x) - a0; // los coches avanzan con ángulo decreciente
        while (d < 0) d += Math.PI * 2;
        if (d < 1.1) return true;
      }
    }
    return false;
  }

  pasar(c) {
    const sig = c.siguiente || this.elegir(c);
    if (!sig) { c.s = c.tramo.len; c.v = 0; return false; }
    c.s -= c.tramo.len;
    const arr = c.tramo.coches, k = arr.indexOf(c);
    if (k >= 0) { arr[k] = arr[arr.length - 1]; arr.pop(); }
    c.tramo = sig; c.hint = 0; c.siguiente = null;
    if (c.ruta) c.rutaIdx++;
    sig.coches.push(c);
    c.onTramo?.(sig);
    return true;
  }

  update(dt) {
    this.t += dt;
    for (const c of this.lista) {
      if (c.guion) continue; // la furgoneta en su frenada final: la mueve conduccion.js
      const enGiro = c.tramo.tipo === "conector" && c.tramo.giro !== "recto";
      // Escolta: va delante de la furgoneta por su ruta y lleva su ritmo (para no frenarla).
      const rapido = c.jugador || c.escolta > this.t;
      const v0 = enGiro ? (c.jugador ? 14 : rapido ? V_ESCOLTA_GIRO : V_GIRO) : c.jugador ? c.vmax : rapido ? V_ESCOLTA : V_CRUCERO;
      this.huecoDelante(c);
      const gap = c.gap, vl = c.vl;
      const sEst = S0 + c.v * T_HUECO + (c.v * (c.v - vl)) / (2 * Math.sqrt(A_MAX * B_COMODO));
      const am = c.jugador ? 8 : rapido ? 11 : A_MAX;
      let a = am * (1 - (c.v / v0) ** 4) - am * (sEst / Math.max(gap, 0.1)) ** 2;
      if (gap < 0.3) a = -20;
      c.v = Math.max(0, Math.min(v0 * 1.05, c.v + a * dt));
      c.s += c.v * dt;
      c.espera = c.v < 0.3 ? c.espera + dt : 0;
      if (c.s >= c.tramo.len) this.pasar(c);
      if (!c.jugador) this.dibujar(c);
    }
  }

  // Más tráfico en sentido contrario por la ruta de la furgoneta: lleva coches lejanos (más de `lejos` m
  // de `centro`, fuera de cuadro) a esos carriles, repartidos y con hueco entre ellos.
  reforzar(carriles, porCarril, centro, lejos = 150) {
    const libres = this.lista.filter((c) => {
      if (c.jugador || carriles.includes(c.tramo) || c.tramo.tipo !== "carril") return false;
      c.tramo.muestra(c.s, tmp);
      return Math.hypot(tmp.x - centro.x, tmp.z - centro.z) > lejos;
    }).sort(() => this.r() - 0.5); // mezclados: si no, todos salían del mismo modelo
    for (const t of carriles) {
      for (let k = 0; k < porCarril && libres.length; k++) {
        const c = libres.pop();
        const s = t.len * (0.2 + 0.6 * (k + 0.5) / porCarril);
        if (t.coches.some((o) => Math.abs(o.s - s) < o.L + 6)) { libres.push(c); continue; }
        const arr = c.tramo.coches, i = arr.indexOf(c);
        if (i >= 0) { arr[i] = arr[arr.length - 1]; arr.pop(); }
        Object.assign(c, { tramo: t, s, v: V_CRUCERO * 0.8, hint: 0, siguiente: null, espera: 0 });
        t.coches.push(c);
      }
    }
  }

  dibujar(c) {
    const sc = c.s - c.L / 2;
    c.hint = c.tramo.muestraSuave(sc, tmp, c.hint);
    // Esquiva suave hacia el centro de la calzada al pasar junto a un vehículo aparcado.
    let lat = 0;
    for (const o of this.obstaculos) {
      if (o.tramo !== c.tramo) continue;
      const d = sc < o.s0 ? o.s0 - sc : sc > o.s1 ? sc - o.s1 : 0;
      if (d < 9) { const w = 1 - d / 9; lat = -o.aparta * w * w * (3 - 2 * w); }
    }
    P.set(tmp.x - tmp.tz * lat, 0, tmp.z + tmp.tx * lat);
    Q.setFromAxisAngle(Y, Math.atan2(-tmp.tz, tmp.tx));
    M.compose(P, Q, S1);
    for (const p of c.modelo.lista) p.setMatrixAt(c.idx, M);
  }

  finFrame() {
    for (const k in this.modelos) for (const p of this.modelos[k].lista) p.instanceMatrix.needsUpdate = true;
  }
}

export { DESPEJE, R_ANILLO, verde, PASO };

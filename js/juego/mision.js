// Una misión de principio a fin. Es la plantilla común de todas: lo que cambia de una misión a otra son
// los textos (misiones.js) y la escena de trabajo (solar.js, datos.js, piscina.js, frio.js…; ver escena.js).
// Todo va rápido (una partida de feria dura 2-4 minutos):
//   encargo (fundido rápido al jugador y la furgoneta, un toque) → tres toques para cargar la furgoneta → corte al último tramo y conducción
//   corta (6-8 s) → la cámara va directa al sitio → tres piezas → gran final → tarjeta → mapa.
import * as THREE from "../../vendor/three.module.js";
import { tween, wait } from "../anim.js?v=13f8515-2612141726";
import { aviso } from "./ui.js?v=13f8515-2612141726";
import { OBJETOS } from "./misiones.js?v=13f8515-2612141726";
import { puertasFurgoneta } from "./vehiculos.js?v=13f8515-2612141726";

const $ = (s) => document.querySelector(s);

// ---------- Recoger el material ----------
// Las 3 piezas de la misión en el centro de la pantalla, sobre el plano del jugador y la furgoneta. Un globo
// que bota señala la siguiente («Toca para coger…») y salta a la de al lado al cogerla. Se pueden coger en
// cualquier orden. alCoger(id, boton) se llama en cada toque (ahí sale volando la pieza a la furgoneta).
function recogerObjetos(ids, alCoger, audio) {
  const box = $("#rec-slots"), globo = $("#rec-globo"), txt = globo.firstElementChild;
  box.innerHTML = "";
  const faltan = new Set(ids);
  return new Promise((resolver) => {
    const slots = ids.map((id, k) => {
      const b = document.createElement("button");
      b.className = "rec-slot";
      b.style.animationDelay = `${0.08 * k}s`;
      b.innerHTML = `<img src="assets/items/${id}.jpg" alt="" /><span>${OBJETOS[id] || id}</span>`;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!faltan.has(id)) return;
        faltan.delete(id);
        b.classList.remove("activo"); b.classList.add("cogido");
        audio?.efecto("bien");
        alCoger(id, b);
        siguiente();
      });
      box.append(b);
      return b;
    });
    const siguiente = () => {
      const k = ids.findIndex((id) => faltan.has(id));
      if (k < 0) {
        globo.hidden = true;
        setTimeout(() => { $("#recoger").hidden = true; resolver(); }, 450);
        return;
      }
      slots.forEach((s, i) => s.classList.toggle("activo", i === k));
      txt.innerHTML = `Toca para coger<br><b>${OBJETOS[ids[k]] || ids[k]}</b>`;
      // El globo se centra sobre la pieza sin salirse de la pantalla; si hace falta, solo se mueve la flecha.
      const centro = slots[k].offsetLeft + slots[k].offsetWidth / 2;
      const zona = box.getBoundingClientRect(), ancho = txt.offsetWidth, margen = 10;
      const min = margen - zona.left + ancho / 2, max = innerWidth - margen - zona.left - ancho / 2;
      const x = Math.min(Math.max(centro, min), max);
      globo.style.left = `${x}px`;
      txt.style.setProperty("--flecha", `${centro - x}px`);
    };
    $("#recoger").hidden = false;
    globo.hidden = false;
    requestAnimationFrame(siguiente); // tras maquetar, para conocer la posición de cada hueco
  });
}

// Sprite redondo con la foto de un objeto (para que «vuele» a la furgoneta).
function spriteObjeto(id) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g = c.getContext("2d");
      g.fillStyle = "#edcd45"; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(64, 64, 55, 0, 7); g.clip(); g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128);
      g.drawImage(img, 9, 9, 110, 110); g.restore();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
      s.scale.setScalar(1.4); s.renderOrder = 10;
      res(s);
    };
    img.src = `assets/items/${id}.jpg`;
  });
}

// Objetivo de misión: marcador que bota sobre un punto 3D y franja inferior con el texto. Resuelve al
// tocar en cualquier sitio de la pantalla (no hace falta acertar en un botón).
function objetivo(cam3, pos, titulo, app, audio) {
  const mk = $("#objetivo"), pr = $("#prompt");
  $("#prompt-titulo").innerHTML = titulo;
  pr.hidden = false; mk.hidden = !pos;
  const v = new THREE.Vector3();
  let vivo = true;
  const mover = () => {
    if (!vivo || !pos) return;
    v.copy(pos).project(cam3);
    mk.style.transform = `translate(${((v.x * 0.5 + 0.5) * app.clientWidth).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * app.clientHeight).toFixed(1)}px)`;
    requestAnimationFrame(mover);
  };
  mover();
  return new Promise((r) => setTimeout(() => addEventListener("pointerup", () => {
    vivo = false; mk.hidden = true; pr.hidden = true;
    audio?.efecto("objetivo", 1, { eco: true });
    r();
  }, { once: true }), 300));
}

export async function jugarMision(ctx, mision) {
  const { scene, camera, cam, dialogo, jugador, furgo, conduccion, audio, sitio, escena, marcadores, app, ruta } = ctx;
  marcadores.mostrar(false);
  // Sin vuelo de cámara: fundido a negro corto y aparece el plano del jugador con la furgoneta.
  await ctx.fundido(true);
  ctx.volverABase(); // la furgoneta espera en la base (tras otra misión se había quedado en aquel sitio)
  ctx.sombra(26); // planos cercanos: sombra nítida que incluye furgoneta y jugador

  // 1 · En la base: el jugador junto a la furgoneta y Lucía da el encargo (tras el fundido, sin vuelo).
  // Plano: el jugador a la derecha, en la acera junto a la cabina, y a la izquierda el lateral de la
  // furgoneta con el logo de Kämpe, a la altura de los ojos.
  const yv = furgo.rotation.y, fx = Math.cos(yv), fz = -Math.sin(yv); // delante de la furgoneta
  const rx = -fz, rz = fx; // derecha (hacia la acera)
  const fp = furgo.position;
  const px = fp.x + fx * 1.4 + rx * 2.1, pz = fp.z + fz * 1.4 + rz * 2.1;
  jugador.colocar(px, pz, px + rx * 5 - fx * 2, pz + rz * 5 - fz * 2); // mirando hacia la cámara
  const logoX = fp.x - fx * 0.9 + rx * 1.0, logoZ = fp.z - fz * 0.9 + rz * 1.0;
  const tx = (logoX + px) / 2, tz = (logoZ + pz) / 2;
  cam.v = { x: tx, y: 1.5, z: tz, dist: 10.5, alto: 0.7, yaw: Math.atan2(rx, rz) + 0.12 }; cam.aplicar();
  void ctx.fundido(false); // Lucía aparece mientras se aclara la imagen
  await dialogo.decir(mision.encargo);

  // 2 · Recoger: tres toques y listo. Cada pieza vuela desde su hueco hasta la caja de la furgoneta (sin
  // esperar a que lleguen).
  void tween(0.5, (e) => puertasFurgoneta(furgo, e));
  const sprites = new Map(await Promise.all(mision.objetos.map(async (id) => [id, await spriteObjeto(id)])));
  const hasta = conduccion.trasera();
  const ndc = new THREE.Vector3();
  await recogerObjetos(mision.objetos, (id, boton) => {
    const s = sprites.get(id);
    const r = boton.getBoundingClientRect(), a = app.getBoundingClientRect();
    ndc.set(((r.left + r.width / 2 - a.left) / a.width) * 2 - 1, -((r.top + r.height / 2 - a.top) / a.height) * 2 + 1, 0.5).unproject(camera);
    const desde = camera.position.clone().add(ndc.sub(camera.position).normalize().multiplyScalar(5));
    scene.add(s);
    audio?.efecto("whoosh");
    void tween(0.55, (e) => {
      s.position.lerpVectors(desde, hasta, e);
      s.position.y += Math.sin(e * Math.PI) * 1.4;
      s.scale.setScalar(1.1 * (1 - e * 0.6));
    }).then(() => { scene.remove(s); s.material.map.dispose(); s.material.dispose(); audio?.efecto("clic", 0.6); });
  }, audio);

  // 3 · Conducir: el jugador ya está en la furgoneta. Corte rápido (fundido) al último tramo antes del sitio
  // y la furgoneta sale ya lanzada: unos 6-8 s con un giro.
  const { tramos, s0 } = tramoFinal(ruta, sitio.puerta);
  const destino = proyectar(tramos[tramos.length - 1], sitio.puerta);
  await ctx.fundido(true);
  jugador.ocultar();
  puertasFurgoneta(furgo, 0);
  conduccion.aparcar(tramos[0], s0);
  ctx.siguiendo = true;
  ctx.sombra(40);
  const fy = furgo.rotation.y;
  cam.v = { x: furgo.position.x + Math.cos(fy) * 7, y: 1, z: furgo.position.z - Math.sin(fy) * 7, dist: 15, alto: 8.5, yaw: Math.atan2(-Math.cos(fy), Math.sin(fy)) };
  cam.aplicar();
  const llegada = conduccion.conducir(tramos, destino + 2.7, { vInicial: 14 });
  void ctx.fundido(false);
  await llegada;
  ctx.siguiendo = false;
  conduccion.cil.visible = false;
  ctx.sombra(26);

  // 4 · Trabajo: la cámara va directa al sitio. Exterior: vuelo rápido al tejado o al patio. Interior: fundido
  // corto y la cámara aparece dentro de la sala.
  if (escena.interior) {
    await ctx.fundido(true);
    ctx.interior(escena, true);
    cam.v = { ...escena.plano }; cam.aplicar();
    await ctx.fundido(false);
  } else {
    await cam.volar(escena.plano, 1.3);
  }
  const bandeja = $("#bandeja");
  bandeja.innerHTML = "";
  const orden = mision.objetos;
  const botones = orden.map((id) => { const b = document.createElement("button"); b.innerHTML = `<img src="assets/items/${id}.jpg" alt="" />`; bandeja.append(b); return b; });
  bandeja.hidden = false;
  const indicacion = $("#bandeja-texto");
  indicacion.innerHTML = `Toca los objetos de abajo para realizar <b>${mision.trabajo || "el trabajo"}</b>`;
  indicacion.hidden = false;
  for (let k = 0; k < orden.length; k++) {
    botones[k].classList.add("toca");
    await new Promise((r) => (botones[k].onclick = (e) => { e.stopPropagation(); r(); }));
    audio?.efecto("pieza", 1, { eco: true });
    botones[k].classList.remove("toca"); botones[k].classList.add("hecho");
    audio?.efecto(escena.ruidos[k]);
    // Arriba, lo que se está haciendo («Montando la estructura…») mientras dura la animación.
    const accion = $("#accion");
    accion.textContent = mision.acciones?.[k] || "Trabajando…";
    accion.hidden = false;
    await escena.pasos[k]();
    accion.hidden = true;
  }
  bandeja.hidden = true;
  indicacion.hidden = true;

  // 5 · Gran final: como mucho 3 s hasta la tarjeta (vuelo de cámara y animación a la vez).
  audio?.efecto("celebracion");
  aviso(mision.completado || "¡TRABAJO<br>COMPLETADO!");
  if (!escena.interior) ctx.sombra(55);
  await Promise.all([cam.volar(escena.planoFinal, 3), escena.final()]);
  aviso("");

  // 6 · Tarjeta de la salida profesional. Al seguir, vuelta directa al mapa (main.js).
  $("#t-foto").src = `assets/ui/salidas/${mision.salida}.jpg`;
  $("#t-titulo").textContent = mision.tarjeta.titulo;
  $("#t-texto").textContent = mision.tarjeta.texto;
  $("#t-curso").textContent = mision.tarjeta.curso;
  $("#tarjeta").hidden = false;
  // «¡Infórmate en Kämpe!» abre la página de la Feria Emplea Valencia 2026 en kampe.pro en otra pestaña (el juego sigue aquí); la cruz solo cierra.
  await new Promise((r) => {
    $("#t-cerrar").onclick = (e) => { e.stopPropagation(); r(); };
    $("#t-info").onclick = (e) => { e.stopPropagation(); r(); };
  });
  $("#tarjeta").hidden = true;
  // Fundido a negro; la vuelta al mapa (con todos los avisos) la pone main.js antes de aclarar.
  await ctx.fundido(true);
  if (escena.interior) ctx.interior(escena, false);
}

// Último tramo de la ruta para la conducción corta: el carril anterior al último giro (desde ~55 m antes
// del cruce), el giro y el carril del sitio. Si la ruta no tiene giro, solo el último carril.
function tramoFinal(ruta, puerta) {
  if (ruta.length >= 3) {
    const tramos = ruta.slice(-3);
    return { tramos, s0: Math.max(3, tramos[0].len - 55) };
  }
  const t = ruta[ruta.length - 1];
  return { tramos: [t], s0: Math.max(3, proyectar(t, puerta) - 80) };
}

// Distancia a lo largo de un carril del punto más cercano a {x, z}.
function proyectar(tramo, p) {
  const [a, b] = tramo.pts;
  const ux = (b[0] - a[0]) / tramo.len, uz = (b[1] - a[1]) / tramo.len;
  return Math.max(4, Math.min(tramo.len - 2, (p.x - a[0]) * ux + (p.z - a[1]) * uz));
}

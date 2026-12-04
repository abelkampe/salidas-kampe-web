// Personajes realistas: avatares de Microsoft Rocketbox (licencia MIT), con esqueleto y animaciones.
// https://github.com/microsoft/Microsoft-Rocketbox — ver assets/personajes/CREDITOS.md
//
// Los FBX originales piden texturas .tga de 2048 px; aquí se sirven JPG de 1024 px (mismo nombre,
// otra extensión) para que pesen poco en el móvil.
import * as THREE from "../vendor/three.module.js";
import { FBXLoader } from "../vendor/addons/loaders/FBXLoader.js";

const manager = new THREE.LoadingManager();
// Los mapas especulares no se sirven (MeshStandard no los usa): se cambian por un píxel en línea.
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
manager.setURLModifier((url) => (/_specular\.tga$/i.test(url) ? PIXEL : url.replace(/\.tga$/i, ".jpg")));
manager.addHandler(/\.tga$/i, new THREE.TextureLoader(manager));
const loader = new FBXLoader(manager);

const ROUGHNESS = { head: 0.58, body: 0.85, helmet: 0.38, tools: 0.5 };
const HEIGHT = 1.8; // metros

function toStandard(old) {
  const part = Object.keys(ROUGHNESS).find((k) => old.name.toLowerCase().includes(k)) || "body";
  const m = new THREE.MeshStandardMaterial({
    name: old.name,
    map: old.map || null,
    normalMap: old.normalMap || null,
    roughness: ROUGHNESS[part],
    metalness: 0,
    transparent: false,
  });
  if (m.normalMap) m.normalScale.set(1, 1);
  old.dispose();
  return m;
}

// Reintenta una descarga hasta 3 veces (con la red de una feria, un fallo suelto no debe parar el juego).
export async function conReintentos(fn, veces = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= veces - 1) throw e;
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
}

export async function loadAvatar(id) {
  const fbx = await conReintentos(() => loader.loadAsync(`assets/personajes/${id}/${id}.fbx`));
  let tris = 0;
  fbx.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(toStandard) : toStandard(o.material);
    o.frustumCulled = false; // el bounding box de un SkinnedMesh no sigue a la animación
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  // Normaliza a 1,80 m con los pies en el suelo (los FBX vienen en centímetros).
  const box = new THREE.Box3().setFromObject(fbx);
  const wrap = new THREE.Group();
  const k = HEIGHT / (box.max.y - box.min.y);
  fbx.scale.setScalar(fbx.scale.x * k);
  fbx.position.y -= box.min.y * k;
  wrap.add(fbx);
  return { root: wrap, model: fbx, tris: Math.round(tris), mixer: new THREE.AnimationMixer(fbx) };
}

// Carga un clip ya convertido a JSON optimizado (scripts/convertir_animaciones.mjs): de 2-4 MB en FBX
// a 15-130 KB comprimidos.
export async function loadClip(file) {
  const json = await conReintentos(async () => {
    const r = await fetch(`assets/anim/${file}.json`);
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.json();
  });
  return THREE.AnimationClip.parse(json);
}

export function bindClip(avatar, clip) {
  const names = new Map();
  avatar.model.traverse((o) => names.set(o.name, o));
  // Los clips son de adulto (huesos «Bip01…»). Algunos avatares, como el niño, nombran su esqueleto
  // «Bip02…»: se renombran las pistas a su prefijo. La altura de la cadera del clip es de adulto, así que
  // las posiciones del hueso raíz se escalan a la del avatar (si no, flotaría).
  let prefijo = "Bip01";
  avatar.model.traverse((o) => { if (o.isBone && /^Bip\d+$/.test(o.name)) prefijo = o.name; });
  const tracks = [];
  for (const t of clip.tracks) {
    const [hueso, prop] = t.name.split(".");
    const nombre = prefijo === "Bip01" ? hueso : hueso.replace(/^Bip01/, prefijo);
    if (!names.has(nombre)) continue;
    if (nombre === hueso) { tracks.push(t); continue; }
    const c = t.clone();
    c.name = `${nombre}.${prop}`;
    if (prop === "position" && nombre === prefijo) {
      const reposo = names.get(nombre).position.length(), v = c.values;
      const clipLen = Math.hypot(v[0], v[1], v[2]);
      if (reposo > 0 && clipLen > 0) { const k = reposo / clipLen; for (let i = 0; i < v.length; i++) v[i] *= k; }
    }
    tracks.push(c);
  }
  return avatar.mixer.clipAction(new THREE.AnimationClip(clip.name, clip.duration, tracks));
}

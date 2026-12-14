// Cielo, sol y luz ambiente: día despejado de cielo azul con nubes que se mueven despacio.
//
// Rendimiento: el cielo es una única cúpula con un degradado en shader (azul intenso arriba, claro en el
// horizonte, halo alrededor del sol), sin tone mapping para que el azul sea el que se ve. El mapa de entorno para los
// reflejos se calcula UNA vez a partir del cielo. La sombra del sol se dibuja una sola vez
// (shadowMap.autoUpdate = false): la ciudad no se mueve, así que la sombra estática sale gratis cada
// frame. Lo que se mueve (coches, gente) usa una sombra falsa bajo sus pies.
// Nubes: una cúpula con shader que proyecta una textura de ruido (generada una vez en un canvas) sobre
// un plano alto y la desplaza con el viento. Una draw call, dos lecturas de textura por píxel de cielo.
import * as THREE from "../../vendor/three.module.js";

export const SOL = { elevacion: 42, azimut: 62 }; // grados
const CENIT = 0x2f6fd0, HORIZONTE = 0xc9ddf2; // azul de día despejado

export function crearEntorno(renderer, scene) {
  const phi = THREE.MathUtils.degToRad(90 - SOL.elevacion), theta = THREE.MathUtils.degToRad(SOL.azimut);
  const dirSol = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  const sky = crearCielo(dirSol);

  // Entorno para reflejos (cristal, coches) a partir del cielo, una vez.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(sky.clone());
  const nubes = crearNubes(dirSol);
  envScene.add(nubes.malla.clone());
  const env = pmrem.fromScene(envScene, 0, 1, 5000).texture;
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.85;
  scene.add(sky, nubes.malla);

  // Neblina azulada clara que funde el horizonte con el cielo.
  scene.fog = new THREE.Fog(HORIZONTE, 800, 2000);

  const sol = new THREE.DirectionalLight(0xfff3e2, 2.7);
  sol.position.copy(dirSol).multiplyScalar(400);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  const s = sol.shadow.camera;
  s.left = -230; s.right = 230; s.top = 230; s.bottom = -230; s.near = 10; s.far = 900;
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.6;
  scene.add(sol, sol.target);

  const cielo = new THREE.HemisphereLight(0xb4d0ff, 0x6b604f, 0.95);
  scene.add(cielo);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  // Modo sombra: radio 0 = sombra estática de toda la ciudad (vista general); radio > 0 = sombra nítida
  // y dinámica en ese radio alrededor de `centro` (planos cercanos: incluye furgoneta, jugador y coches).
  let radioActual = 0;
  const modoSombra = (radio) => {
    if (radio === radioActual) return;
    radioActual = radio;
    const R = radio || 230;
    s.left = -R; s.right = R; s.top = R; s.bottom = -R;
    s.updateProjectionMatrix();
    sol.shadow.normalBias = radio ? 0.04 : 0.6;
    sol.shadow.bias = radio ? -0.0002 : -0.0006;
    renderer.shadowMap.autoUpdate = !!radio;
    if (!radio) { sol.position.copy(dirSol).multiplyScalar(400); sol.target.position.set(0, 0, 0); sol.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }
  };
  const seguirSombra = (centro) => {
    if (!radioActual) return;
    // Ajusta al tamaño del texel para que la sombra no «tiemble» al moverse la cámara.
    const paso = (radioActual * 2) / sol.shadow.mapSize.x;
    const cx = Math.round(centro.x / paso) * paso, cz = Math.round(centro.z / paso) * paso;
    sol.target.position.set(cx, 0, cz);
    sol.position.set(cx + dirSol.x * 150, dirSol.y * 150, cz + dirSol.z * 150);
    sol.target.updateMatrixWorld();
  };
  // Las nubes acompañan a la cámara (están «en el infinito») y avanzan con el viento.
  const update = (dt, camara) => {
    nubes.malla.position.copy(camara.position);
    sky.position.copy(camara.position);
    nubes.tiempo.value += dt;
  };
  return { sky, sol, cielo, dirSol, modoSombra, seguirSombra, update };
}

function crearCielo(dirSol) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { cenit: { value: new THREE.Color(CENIT) }, horizonte: { value: new THREE.Color(HORIZONTE) }, sol: { value: dirSol.clone() } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 cenit, horizonte, sol;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonte, cenit, pow(h, 0.55));
        float s = max(dot(d, normalize(sol)), 0.0);
        col += vec3(1.0, 0.95, 0.85) * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.18); // disco y halo del sol
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -2;
  return m;
}

// Textura de nubes repetible: ruido fractal sobre una rejilla periódica, calculado una vez (256 px).
function texturaNubes() {
  const N = 256, rejilla = 8, octavas = 5;
  const datos = new Uint8Array(N * N * 4);
  let semilla = 11;
  const rnd = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const capas = [];
  for (let o = 0; o < octavas; o++) {
    const g = rejilla << o, v = new Float32Array(g * g);
    for (let i = 0; i < v.length; i++) v[i] = rnd();
    capas.push({ g, v });
  }
  const suave = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let s = 0, amp = 0.5, tot = 0;
      for (const { g, v } of capas) {
        const fx = (x / N) * g, fy = (y / N) * g;
        const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = suave(fx - x0), ty = suave(fy - y0);
        const x1 = (x0 + 1) % g, y1 = (y0 + 1) % g;
        const a = v[y0 * g + x0], b = v[y0 * g + x1], c = v[y1 * g + x0], d = v[y1 * g + x1];
        s += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
        tot += amp; amp *= 0.5;
      }
      const k = (y * N + x) * 4, val = Math.round((s / tot) * 255);
      datos[k] = datos[k + 1] = datos[k + 2] = datos[k + 3] = val;
    }
  const t = new THREE.DataTexture(datos, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

function crearNubes(dirSol) {
  const tiempo = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ruido: { value: texturaNubes() }, tiempo, sol: { value: dirSol.clone() } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position; // la cúpula está centrada en la cámara: la posición local es la dirección
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // al fondo, como el cielo
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D ruido; uniform float tiempo; uniform vec3 sol;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.015) discard;
        // Proyección sobre un plano alto: las nubes se aplastan hacia el horizonte como en la realidad.
        vec2 uv = d.xz / d.y * 0.22;
        vec2 viento = vec2(0.006, 0.0025) * tiempo;
        float n = texture2D(ruido, uv + viento).r * 0.65 + texture2D(ruido, uv * 2.7 - viento * 1.6).r * 0.35;
        float a = smoothstep(0.52, 0.76, n);
        a *= smoothstep(0.015, 0.2, d.y); // se desvanecen en el horizonte
        // Más brillantes del lado del sol, base algo gris.
        float luz = 0.82 + 0.18 * max(dot(d, normalize(sol)), 0.0);
        vec3 col = mix(vec3(0.78, 0.82, 0.9), vec3(1.0), smoothstep(0.55, 0.9, n)) * luz;
        gl_FragColor = vec4(col, a * 0.92);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false,
  });
  const malla = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  malla.renderOrder = -1; malla.frustumCulled = false;
  return { malla, tiempo };
}

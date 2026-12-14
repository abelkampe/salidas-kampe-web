// Trazado de la ciudad: cuadrícula de calles, manzanas con chaflán (estilo Ensanche) y una rotonda.
// Todo en metros. x hacia el este, z hacia el sur, y hacia arriba.
//
//   nodos (cruces) en una cuadrícula NODOS × NODOS separados PASO metros
//   calzada de CALZADA m (un carril por sentido) + acera de ACERA m a cada lado
//   manzanas de PASO − 2·(CALZADA/2 + ACERA) m con chaflanes de CHAFLAN m

export const NODOS = 6;
export const PASO = 60;
export const X0 = -((NODOS - 1) * PASO) / 2; // -150
export const CALZADA = 9;
export const ACERA = 3;
export const CARRIL = CALZADA / 4; // desplazamiento del eje del carril respecto al eje de la calle (2,25 m)
export const BORDE = CALZADA / 2 + ACERA; // del eje de la calle a la fachada (7,5 m)
export const CHAFLAN = 7;
export const BORDILLO = 0.15;

// Rotondas (índice de nodo). Radio exterior de la calzada de la rotonda e isleta central.
export const ROTONDAS = new Set(["3,3"]);
export const ROTONDA_R = 13;
export const ISLETA_R = 6;

export const nodo = (i, j) => ({ x: X0 + i * PASO, z: X0 + j * PASO });
export const esRotonda = (i, j) => ROTONDAS.has(`${i},${j}`);

// Barrios por manzana (i, j = índice de la manzana, 0..NODOS-2). La manzana (i, j) va del nodo (i, j) al (i+1, j+1).
// r = residencial, c = centro (torres), h = hospital, d = centro de datos, n = nave, k = base Kämpe, p = parque
// u = casas con jardín, q = plaza con fuente, w = río (paseos a los lados y puentes en cada calle)
const MAPA = [
  // i: 0    1    2    3    4
  ["r", "r", "c", "u", "h"], // j = 0 (norte)
  ["u", "r", "c", "r", "r"], // j = 1
  ["w", "w", "w", "w", "w"], // j = 2 (el río cruza la ciudad de este a oeste)
  ["p", "r", "q", "n", "d"], // j = 3
  ["k", "u", "p", "n", "n"], // j = 4 (sur)
];
export const FILA_RIO = 2;
export const barrio = (i, j) => MAPA[j]?.[i] ?? (j === FILA_RIO ? "w" : "x"); // x = afueras
// Cauce del río (z entre −RIO y +RIO), lámina de agua y altura del muro de los muelles.
export const RIO = 15, AGUA_Y = -2.2;

// Sitios de misión de los tres oficios (manzana y lado de la fachada: n, s, e, o).
// tipo «nave»: la fachada está 2 m detrás de la acera (la puerta va pegada a la pared).
// tipo «patio»: la misión es en el patio interior del bloque (el aviso flota sobre el patio).
// tipo «casa»: barrio de casas; el sitio es la casa del lado indicado más al este y la puerta es la suya.
export const SITIOS = {
  farola: { manzana: [1, 0], lado: "s", tipo: "calle" },
  solar: { manzana: [3, 1], lado: "o", tipo: "azotea" },
  cargador: { manzana: [1, 3], lado: "n", tipo: "garaje" },
  hospital: { manzana: [4, 0], lado: "o", tipo: "edificio" },
  datos: { manzana: [4, 3], lado: "n", tipo: "nave" },
  piscina: { manzana: [4, 1], lado: "o", tipo: "patio" },
  super: { manzana: [3, 4], lado: "n", tipo: "nave" },
  fuga: { manzana: [1, 1], lado: "s", tipo: "edificio" },
  aerotermia: { manzana: [0, 1], lado: "s", tipo: "casa" },
};
export const BASE_KAMPE = { manzana: [0, 4], lado: "e" };

// Chaflán de cada esquina de una manzana: más grande si la esquina da a una rotonda (para que quepa).
export function chaflanes(i, j) {
  const c = (ni, nj) => (esRotonda(ni, nj) ? CHAFLAN + 8 : CHAFLAN);
  return [c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1)]; // NO, NE, SE, SO
}

// Polígono de una manzana con chaflanes, a `retranqueo` m del eje de la calle.
// Orden: empieza en el lado norte y gira en sentido horario visto desde arriba (norte = −z).
export function poligonoManzana(i, j, retranqueo, extra = 0) {
  const a = nodo(i, j), b = nodo(i + 1, j + 1);
  const x0 = a.x + retranqueo, x1 = b.x - retranqueo, z0 = a.z + retranqueo, z1 = b.z - retranqueo;
  const [no, ne, se, so] = chaflanes(i, j).map((c) => c + extra);
  return [
    [x0 + no, z0], [x1 - ne, z0], [x1, z0 + ne], [x1, z1 - se],
    [x1 - se, z1], [x0 + so, z1], [x0, z1 - so], [x0, z0 + no],
  ];
}

// Generador pseudoaleatorio con semilla: la ciudad sale siempre igual.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

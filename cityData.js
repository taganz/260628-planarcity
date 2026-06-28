// ---------------------------------------------------------------------------
// "Personalidad" de ciudad — esquema esperado de la futura extracción por IA
// (punto 4 de los requisitos). Por ahora se define a mano; cuando exista un
// pipeline de visión que produzca este mismo JSON, bastará con sustituir
// CURRENT_CITY sin tocar streetGenerator.js ni renderer.js.
//
// {
//   ejes_principales: [{ nombre, start_point:{x,y} (% del canvas), direction (0-360, 0=norte),
//                         width: "callejon"|"calle"|"avenida"|"bulevar", curvature: "recta"|"leve"|"ondulada" }],
//   contornos:        [{ tipo: "litoral"|"montaña"|"rio", posicion: "norte"|"sur"|"este"|"oeste", curvature }],
//   plazas:           [{ nombre, tamaño: "pequeña"|"mediana"|"grande", posicion:{x,y} }],
//   barrios:          [{ nombre, density: "alta"|"media"|"baja"|"vacía", block_size: "pequeño"|"mediano"|"grande"|null, type }]
// }
// ---------------------------------------------------------------------------

const CITY_BARCELONA = {
  ejes_principales: [
    { nombre: "Gran Via", start_point: { x: 0, y: 65 }, direction: 90, width: "bulevar", curvature: "recta" },
    { nombre: "Diagonal", start_point: { x: 0, y: 30 }, direction: -78, width: "bulevar", curvature: "recta" },
    { nombre: "Passeig de Gràcia", start_point: { x: 50, y: 0 }, direction: 0, width: "avenida", curvature: "recta" },
    { nombre: "La Rambla", start_point: { x: 48, y: 0 }, direction: 5, width: "avenida", curvature: "leve" }
  ],
  contornos: [
    { tipo: "litoral", posicion: "sur", curvature: "ondulada" },
    { tipo: "montaña", posicion: "norte", curvature: "ondulada" }
  ],
  plazas: [
    { nombre: "Plaça Catalunya", tamaño: "grande", posicion: { x: 50, y: 70 } },
    { nombre: "Plaça Espanya", tamaño: "mediana", posicion: { x: 35, y: 60 } }
  ],
  barrios: [
    { nombre: "Eixample", density: "alta", block_size: "pequeño-uniforme", type: "residencial" },
    { nombre: "Gràcia", density: "media", block_size: "pequeño-irregular", type: "histórico" },
    { nombre: "Ciutadella", density: "vacía", block_size: null, type: "parque" }
  ]
};

let currentCity = "RANDOM";

// ---------------------------------------------------------------------------
// Generador de ciudad aleatoria. Poner currentCity = "RANDOM" para que cada
// regenerate() (ver sketch.js) construya una personalidad nueva a partir de
// estos rangos, en vez de usar un dataset fijo.
// ---------------------------------------------------------------------------

const EJES_PRINCIPALES_MIN = 4;
const EJES_PRINCIPALES_MAX = 8;
const CONTORNOS_MIN = 1;
const CONTORNOS_MAX = 2;
const PLAZAS_MIN = 3;
const PLAZAS_MAX = 8;
const BARRIOS_MIN = 3;
const BARRIOS_MAX = 6;

function randInt(min, max) {
  return Math.floor(random(min, max + 1));
}

function weightedPick(options) {
  const total = options.reduce((sum, [, w]) => sum + w, 0);
  let r = random(total);
  for (const [value, w] of options) {
    if (r < w) return value;
    r -= w;
  }
  return options[options.length - 1][0];
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random(i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randomEjePrincipal(i, forceBulevar) {
  const width = forceBulevar
    ? "bulevar"
    : weightedPick([["calle", 5], ["avenida", 3.5], ["bulevar", 1]]);
  const curvature = weightedPick([["recta", 5], ["leve", 3], ["ondulada", 2]]);
  return {
    nombre: `Eje Principal ${i + 1}`,
    start_point: { x: random(10, 90), y: random(10, 90) },
    direction: random(0, 360),
    width,
    curvature
  };
}

function randomContornoSet(count) {
  const posiciones = shuffleArray(["norte", "sur", "este", "oeste"]).slice(0, count);
  const tipos = ["litoral", "montaña", "río"];
  return posiciones.map((posicion) => ({
    tipo: weightedPick(tipos.map((t) => [t, 1])),
    posicion,
    curvature: "ondulada"
  }));
}

function plazaPosFitsContornos(x, y, contornos) {
  const margin = 18;
  for (const c of contornos) {
    if (c.posicion === "sur" && y > 100 - margin) return false;
    if (c.posicion === "norte" && y < margin) return false;
    if (c.posicion === "este" && x > 100 - margin) return false;
    if (c.posicion === "oeste" && x < margin) return false;
  }
  return true;
}

// Las plazas se crean donde confluyen dos ejes (punto 3: "nodos destacados
// donde confluyen varias aristas"), no en posiciones sueltas. direction está
// en grados respecto al norte sobre el canvas real, así que la intersección
// se calcula en espacio píxel (con w,h) y se vuelve a expresar en % para
// mantener el esquema de datos. dirToVec vive en streetGenerator.js.
function lineIntersection(l1, l2) {
  const denom = l1.dx * l2.dy - l1.dy * l2.dx;
  if (Math.abs(denom) < 1e-6) return null; // ejes paralelos
  const t = ((l2.x - l1.x) * l2.dy - (l2.y - l1.y) * l2.dx) / denom;
  return { x: l1.x + l1.dx * t, y: l1.y + l1.dy * t };
}

function axisPixelLine(eje, w, h) {
  const { dx, dy } = dirToVec(eje.direction);
  return { x: (eje.start_point.x / 100) * w, y: (eje.start_point.y / 100) * h, dx, dy };
}

function computeAxisIntersections(ejes, w, h) {
  const lines = ejes.map((e) => axisPixelLine(e, w, h));
  const candidates = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const pt = lineIntersection(lines[i], lines[j]);
      if (!pt) continue;
      const x = (pt.x / w) * 100, y = (pt.y / h) * 100;
      if (x < 8 || x > 92 || y < 8 || y > 92) continue; // fuera del canvas (con margen)
      candidates.push({ x, y });
    }
  }
  return shuffleArray(candidates);
}

function randomPlaza(i, posicion) {
  return {
    nombre: `Plaza ${i + 1}`,
    "tamaño": weightedPick([["pequeña", 2], ["mediana", 3], ["grande", 1]]),
    posicion
  };
}

function randomBarrio(i) {
  const density = weightedPick([["alta", 3], ["media", 4], ["baja", 3], ["vacía", 1]]);
  if (density === "vacía") {
    return { nombre: `Barrio ${i + 1}`, density, block_size: null, type: "parque" };
  }
  const sizeBase = weightedPick([["pequeño", 3], ["mediano", 3], ["grande", 2]]);
  const sizeMod = weightedPick([["uniforme", 1], ["irregular", 1]]);
  const type = weightedPick(
    ["residencial", "comercial", "industrial", "histórico", "litoral"].map((t) => [t, 1])
  );
  return { nombre: `Barrio ${i + 1}`, density, block_size: `${sizeBase}-${sizeMod}`, type };
}

function generateRandomCityData(w, h) {
  const nEjes = randInt(EJES_PRINCIPALES_MIN, EJES_PRINCIPALES_MAX);
  const nContornos = randInt(CONTORNOS_MIN, CONTORNOS_MAX);
  const nPlazas = randInt(PLAZAS_MIN, PLAZAS_MAX);
  const nBarrios = randInt(BARRIOS_MIN, BARRIOS_MAX);

  const ejes_principales = Array.from({ length: nEjes }, (_, i) => randomEjePrincipal(i, i === 0));
  const contornos = randomContornoSet(Math.min(nContornos, 4));

  // candidatas = intersecciones de ejes que no caen en zona de contorno;
  // si hay menos intersecciones válidas que nPlazas, se generan menos plazas
  // (no se inventan posiciones sueltas para no romper la regla de confluencia)
  const candidates = computeAxisIntersections(ejes_principales, w, h)
    .filter((p) => plazaPosFitsContornos(p.x, p.y, contornos));
  const nPlazasReal = Math.min(nPlazas, candidates.length);

  return {
    ejes_principales,
    contornos,
    plazas: Array.from({ length: nPlazasReal }, (_, i) => randomPlaza(i, candidates[i])),
    barrios: Array.from({ length: nBarrios }, (_, i) => randomBarrio(i))
  };
}

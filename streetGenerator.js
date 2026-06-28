// ---------------------------------------------------------------------------
// streetGenerator.js
// Convierte una "personalidad" de ciudad (cityData.js) en una estructura
// geométrica (CityGraph) lista para dibujar. No calcula intersecciones reales
// ni caras de grafo planar: los barrios son zonas implícitas, asignadas por
// cercanía a un punto ancla (ver classifyPoint). Suficiente fidelidad para
// que el resultado se lea como ciudad sin la complejidad de un planar face
// traversal real.
// ---------------------------------------------------------------------------

const WIDTH_WEIGHT = { callejon: 1, calle: 2, avenida: 3.2, bulevar: 4.5 };
const CURVATURE_AMP = { recta: 0, leve: 0.006, ondulada: 0.022 };
const BLOCKSIZE_MULT = { "pequeño": 1, "mediano": 1.8, "grande": 3 };
const DENSITY_SPACING = { alta: 1, media: 1.7, baja: 2.6 };

function widthKey(w) {
  // tolera acentos/variantes ("bulevar", "avenida", etc.)
  return (w || "calle").toLowerCase();
}

function parseBlockSize(blockSize) {
  if (!blockSize) return { sizeKey: "mediano", irregular: false };
  const parts = blockSize.split("-");
  const sizeKey = parts[0] in BLOCKSIZE_MULT ? parts[0] : "mediano";
  const irregular = parts[1] === "irregular";
  return { sizeKey, irregular };
}

function dirToVec(deg) {
  const rad = radians(deg);
  return { dx: sin(rad), dy: -cos(rad) }; // 0 = norte (arriba), sentido horario
}

// Recorta la recta P0 + t*dir contra el rectángulo [0,w]x[0,h]. Devuelve [tmin,tmax] o null.
function clipLineToRect(x0, y0, dx, dy, w, h) {
  let tmin = -Infinity, tmax = Infinity;
  const axes = [[x0, dx, 0, w], [y0, dy, 0, h]];
  for (const [p0, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (p0 < lo || p0 > hi) return null;
      continue;
    }
    let t1 = (lo - p0) / d, t2 = (hi - p0) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  if (tmin > tmax) return null;
  return [tmin, tmax];
}

function buildAxis(eje, w, h, idx) {
  const x0 = (eje.start_point.x / 100) * w;
  const y0 = (eje.start_point.y / 100) * h;
  const { dx, dy } = dirToVec(eje.direction);
  const reach = w + h;
  const range = clipLineToRect(x0, y0, dx, dy, w, h) || [-reach, reach];
  const minDim = Math.min(w, h);
  const amp = (CURVATURE_AMP[eje.curvature] ?? CURVATURE_AMP.recta) * minDim;
  const noiseOff = idx * 1000 + 7;
  const N = 48;
  const points = [];
  for (let i = 0; i <= N; i++) {
    const t = lerp(range[0], range[1], i / N);
    const bx = x0 + dx * t, by = y0 + dy * t;
    const offset = amp ? (noise(noiseOff + i * 0.15) - 0.5) * 2 * amp : 0;
    points.push({ x: bx - dy * offset, y: by + dx * offset });
  }
  return { nombre: eje.nombre, width: widthKey(eje.width), curvature: eje.curvature, points };
}

function buildContorno(contorno, w, h, idx) {
  const pos = contorno.posicion;
  const horizontal = pos === "norte" || pos === "sur";
  const marginFrac = 0.12;
  const amp = Math.min(w, h) * 0.045;
  const noiseOff = idx * 2000 + 13;
  const N = 40;

  const baseline = pos === "sur" ? h * (1 - marginFrac)
    : pos === "norte" ? h * marginFrac
    : pos === "este" ? w * (1 - marginFrac)
    : w * marginFrac; // oeste

  function waveAt(coord) {
    const u = coord / (horizontal ? w : h);
    return baseline + (noise(noiseOff + u * 6) - 0.5) * 2 * amp;
  }

  const points = [];
  for (let i = 0; i <= N; i++) {
    if (horizontal) {
      const x = (i / N) * w;
      points.push({ x, y: waveAt(x) });
    } else {
      const y = (i / N) * h;
      points.push({ x: waveAt(y), y });
    }
  }

  const buffer = Math.min(w, h) * 0.015;
  let excluded;
  if (pos === "sur") excluded = (x, y) => y > waveAt(x) - buffer;
  else if (pos === "norte") excluded = (x, y) => y < waveAt(x) + buffer;
  else if (pos === "este") excluded = (x, y) => x > waveAt(y) - buffer;
  else if (pos === "oeste") excluded = (x, y) => x < waveAt(y) + buffer;
  else excluded = () => false;

  return { tipo: contorno.tipo, posicion: pos, points, excluded };
}

function sizeToRadius(tamano, w, h) {
  const minDim = Math.min(w, h);
  const map = { "pequeña": 0.018, "mediana": 0.03, "grande": 0.045 };
  return minDim * (map[tamano] ?? 0.03);
}

function buildPlaza(plaza, w, h) {
  return {
    nombre: plaza.nombre,
    x: (plaza.posicion.x / 100) * w,
    y: (plaza.posicion.y / 100) * h,
    radius: sizeToRadius(plaza["tamaño"], w, h)
  };
}

function namesRelated(a, b) {
  if (!a || !b) return false;
  const na = a.toLowerCase(), nb = b.toLowerCase();
  return na.includes(nb) || nb.includes(na);
}

function pickFallbackAnchor(index, w, h, isExcluded) {
  const golden = 137.50776;
  let angle = index * golden + random(-10, 10);
  for (let attempt = 0; attempt < 30; attempt++) {
    const radius = (0.15 + 0.1 * attempt) * Math.min(w, h);
    const rad = radians(angle);
    let x = w / 2 + radius * cos(rad);
    let y = h / 2 + radius * sin(rad);
    x = constrain(x, w * 0.08, w * 0.92);
    y = constrain(y, h * 0.08, h * 0.92);
    if (!isExcluded(x, y)) return { x, y };
    angle += 15;
  }
  return { x: w / 2, y: h / 2 };
}

function assignBarrioAnchors(barrios, plazas, w, h, isExcluded) {
  return barrios.map((b, i) => {
    const matched = plazas.find((p) => namesRelated(p.nombre, b.nombre));
    const anchor = matched ? { x: matched.x, y: matched.y } : pickFallbackAnchor(i, w, h, isExcluded);
    return { ...b, anchor };
  });
}

function classifyPoint(x, y, barriosWithAnchors) {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < barriosWithAnchors.length; i++) {
    const a = barriosWithAnchors[i].anchor;
    const d = (x - a.x) ** 2 + (y - a.y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function centerPeripheryMult(x, y, w, h) {
  const cx = w / 2, cy = h / 2;
  const d = dist(x, y, cx, cy) / dist(0, 0, cx, cy);
  return lerp(0.85, 1.6, constrain(d, 0, 1));
}

function isPointExcluded(x, y, contornos, plazas) {
  for (const c of contornos) if (c.excluded(x, y)) return true;
  for (const p of plazas) if (dist(x, y, p.x, p.y) < p.radius * 1.4) return true;
  return false;
}

function generateBlocksForBarrio(barrio, barrioIndex, allBarrios, w, h, contornos, plazas) {
  const minDim = Math.min(w, h);
  const blocks = [];

  if (barrio.density === "vacía") {
    const spacing = minDim * 0.022;
    for (let gx = 0; gx < w; gx += spacing) {
      for (let gy = 0; gy < h; gy += spacing) {
        const jitter = spacing * 0.4;
        const x = gx + random(-jitter, jitter);
        const y = gy + random(-jitter, jitter);
        if (x < 0 || y < 0 || x > w || y > h) continue;
        if (classifyPoint(x, y, allBarrios) !== barrioIndex) continue;
        if (isPointExcluded(x, y, contornos, plazas)) continue;
        if (random() > 0.55) continue; // textura suelta, no una retícula
        blocks.push({ x, y, size: spacing * 0.18, kind: "dot" });
      }
    }
    return blocks;
  }

  const { sizeKey, irregular } = parseBlockSize(barrio.block_size);
  const baseUnit = minDim * 0.02;
  const densityMult = DENSITY_SPACING[barrio.density] ?? DENSITY_SPACING.media;
  const sizeMult = BLOCKSIZE_MULT[sizeKey] ?? BLOCKSIZE_MULT.mediano;
  const jitterFrac = irregular ? 0.45 : 0.22;
  const rotRange = irregular ? 12 : 3;

  for (let gx = 0; gx < w; gx += baseUnit) {
    for (let gy = 0; gy < h; gy += baseUnit) {
      const x = gx + random(-baseUnit * 0.3, baseUnit * 0.3);
      const y = gy + random(-baseUnit * 0.3, baseUnit * 0.3);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      if (classifyPoint(x, y, allBarrios) !== barrioIndex) continue;
      if (isPointExcluded(x, y, contornos, plazas)) continue;

      const spacing = baseUnit * sizeMult * densityMult * centerPeripheryMult(x, y, w, h);
      // sub-muestreo: solo se conserva una manzana cada ~spacing/baseUnit pasos
      const keepProb = (baseUnit * baseUnit) / (spacing * spacing);
      if (random() > keepProb) continue;

      const jitter = spacing * jitterFrac;
      blocks.push({
        x: x + random(-jitter, jitter),
        y: y + random(-jitter, jitter),
        size: spacing * random(0.55, 0.8),
        rot: radians(random(-rotRange, rotRange)),
        kind: "block"
      });
    }
  }
  return blocks;
}

function generateCity(cityData, w, h) {
  const axes = cityData.ejes_principales.map((e, i) => buildAxis(e, w, h, i));
  const contornos = cityData.contornos.map((c, i) => buildContorno(c, w, h, i));
  const plazas = cityData.plazas.map((p) => buildPlaza(p, w, h));

  const isExcluded = (x, y) => isPointExcluded(x, y, contornos, plazas);
  const barriosWithAnchors = assignBarrioAnchors(cityData.barrios, plazas, w, h, isExcluded);

  const barrios = barriosWithAnchors.map((b, i) => ({
    ...b,
    blocks: generateBlocksForBarrio(b, i, barriosWithAnchors, w, h, contornos, plazas)
  }));

  return { w, h, axes, contornos, plazas, barrios };
}

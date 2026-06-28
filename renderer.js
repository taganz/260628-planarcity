// ---------------------------------------------------------------------------
// renderer.js
// Dibujo monocromático (fase 1 de los requisitos, punto 5). El color de tinta
// y de papel están aislados en dos constantes para que una futura fase de
// color (verde parques, azul agua, etc.) sea un cambio localizado aquí.
// ---------------------------------------------------------------------------

let INK_COLOR, PAPER_COLOR;

function initRenderColors() {
  INK_COLOR = color(25, 22, 20);
  PAPER_COLOR = color(247, 244, 236);
}

function renderCity(graph) {
  if (!INK_COLOR) initRenderColors();
  background(PAPER_COLOR);
  push();
  drawContornos(graph);
  drawBarrios(graph);
  drawAxes(graph);
  drawPlazas(graph);
  pop();
}

function drawContornos(graph) {
  const minDim = Math.min(graph.w, graph.h);
  for (const c of graph.contornos) {
    noFill();
    stroke(INK_COLOR);
    strokeWeight(2);
    beginShape();
    for (const pt of c.points) vertex(pt.x, pt.y);
    endShape();

    const outward =
      c.posicion === "sur" ? { x: 0, y: 1 } :
      c.posicion === "norte" ? { x: 0, y: -1 } :
      c.posicion === "este" ? { x: 1, y: 0 } :
      { x: -1, y: 0 };
    const tickLen = minDim * 0.012;
    strokeWeight(1);
    for (let i = 0; i < c.points.length; i += 3) {
      const pt = c.points[i];
      line(pt.x, pt.y, pt.x + outward.x * tickLen, pt.y + outward.y * tickLen);
    }
  }
}

function drawBarrios(graph) {
  noStroke();
  for (const barrio of graph.barrios) {
    for (const b of barrio.blocks) {
      if (b.kind === "dot") {
        fill(red(INK_COLOR), green(INK_COLOR), blue(INK_COLOR), 110);
        noStroke();
        ellipse(b.x, b.y, b.size, b.size);
      } else {
        noFill();
        stroke(INK_COLOR);
        strokeWeight(1);
        push();
        translate(b.x, b.y);
        rotate(b.rot || 0);
        rectMode(CENTER);
        rect(0, 0, b.size, b.size);
        pop();
      }
    }
  }
}

function drawAxes(graph) {
  const minDim = Math.min(graph.w, graph.h);
  const scaleFactor = minDim / 900;
  noFill();
  for (const axis of graph.axes) {
    const weight = (WIDTH_WEIGHT[axis.width] ?? WIDTH_WEIGHT.calle) * scaleFactor;
    stroke(INK_COLOR);
    if (axis.width === "bulevar") {
      const gap = weight * 2.2;
      drawOffsetPolyline(axis.points, gap / 2, weight * 0.85);
      drawOffsetPolyline(axis.points, -gap / 2, weight * 0.85);
    } else {
      strokeWeight(weight);
      beginShape();
      for (const pt of axis.points) vertex(pt.x, pt.y);
      endShape();
    }
  }
}

function drawOffsetPolyline(points, offset, weight) {
  strokeWeight(weight);
  beginShape();
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    const nx = -ty, ny = tx;
    vertex(points[i].x + nx * offset, points[i].y + ny * offset);
  }
  endShape();
}

function drawPlazas(graph) {
  for (const p of graph.plazas) {
    noStroke();
    fill(PAPER_COLOR);
    ellipse(p.x, p.y, p.radius * 2.2, p.radius * 2.2);
    noFill();
    stroke(INK_COLOR);
    strokeWeight(1.5);
    ellipse(p.x, p.y, p.radius * 2, p.radius * 2);
  }
}

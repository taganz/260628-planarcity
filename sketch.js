// ---------------------------------------------------------------------------
// sketch.js — orquestación p5: genera una vez (ilustración estática) y
// permite regenerar con una nueva semilla pulsando "r".
// ---------------------------------------------------------------------------

let cityGraph;
let activeCityData;

function resolveCityData() {
  return currentCity === "RANDOM" ? generateRandomCityData(width, height) : currentCity;
}

function regenerate() {
  const seed = Math.floor(random(100000));
  randomSeed(seed);
  noiseSeed(seed);
  activeCityData = resolveCityData();
  cityGraph = generateCity(activeCityData, width, height);
  renderCity(cityGraph);
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  noLoop();
  regenerate();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  regenerate();
}

function keyPressed() {
  if (key === "r" || key === "R") {
    regenerate();
  }
  if (key === "j" || key === "J") {
    console.log(JSON.stringify(activeCityData, null, 2));
  }
}

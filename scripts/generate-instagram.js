// ---------------------------------------------------------------------------
// generate-instagram.js — abre sketch.js en un navegador headless con un
// viewport fijo, captura el canvas N veces (regenerando semilla entre cada
// captura) y guarda los PNG resultantes en una carpeta de salida.
//
// Uso:
//   node scripts/generate-instagram.js [cantidad] [ancho] [alto] [carpetaSalida]
//   npm run generate -- 10
//   npm run generate -- 10 1080 1350 ./output
// ---------------------------------------------------------------------------

const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer");

const COUNT = parseInt(process.argv[2] || "10", 10);
const WIDTH = parseInt(process.argv[3] || "1080", 10);
const HEIGHT = parseInt(process.argv[4] || "1080", 10);
const OUT_DIR = path.resolve(process.argv[5] || "./output");
const INDEX_PATH = path.resolve(__dirname, "..", "index.html");

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  await page.setViewport({ width: WIDTH, height: HEIGHT });
  await page.goto(`file://${INDEX_PATH}`, { waitUntil: "load" });

  // Espera a que p5 haya creado el canvas (setup() llama a regenerate()).
  await page.waitForSelector("canvas");

  const canvas = await page.$("canvas");
  const timestamp = Date.now();

  for (let i = 0; i < COUNT; i++) {
    if (i > 0) {
      await page.keyboard.press("r");
    }
    const fileName = `planarcity_${timestamp}_${String(i + 1).padStart(3, "0")}.png`;
    await canvas.screenshot({ path: path.join(OUT_DIR, fileName) });
    console.log(`Guardada ${fileName}`);
  }

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

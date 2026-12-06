// Prepara Tesseract (OCR da foto) per funzionare SENZA internet: copia in public/ocr/tesseract/ il lavoratore,
// il motore wasm e la lingua italiana. Solo per la build «Turni Locale» (VITE_APP=locale, da ambiente o da .env):
// nelle altre build la cartella viene tolta, cosi' l'app con Supabase non diventa piu' pesante.
import { existsSync, mkdirSync, copyFileSync, rmSync, readFileSync } from "node:fs";

const DEST = "public/ocr/tesseract";
function appLocale() {
  if (process.env.VITE_APP) return process.env.VITE_APP === "locale";
  try { return /^VITE_APP=locale\s*$/m.test(readFileSync(".env", "utf-8")); } catch { return false; }
}

if (!appLocale()) {
  rmSync(DEST, { recursive: true, force: true });
  process.exit(0);
}
mkdirSync(DEST, { recursive: true });
const file = [
  ["node_modules/tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["node_modules/@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz", "ita.traineddata.gz"],
];
for (const [da, a] of file) {
  if (!existsSync(da)) { console.error("Manca " + da); process.exit(1); }
  copyFileSync(da, `${DEST}/${a}`);
}
console.log("Tesseract locale pronto in " + DEST);

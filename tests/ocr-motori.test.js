import { test } from "node:test";
import assert from "node:assert/strict";
import { paroleDaBlocchi, leggiConMotore, MOTORI_OCR, righeDaDizionarioDictionary,
  decodificaCTC, paroleDaRiga, sha256Hex, MODELLI_SHA256, dimensioneDetezione,
  estraiBox, contieneFraseIntera, unisciRigheOcr, raggruppaRighePaddle,
  confrontaResocontiLettori, filtraRigheOcrConTestoPdf } from "../src/35-ocr-motori.js";

test("paroleDaBlocchi appiattisce blocks > paragraphs > lines > words", () => {
  const blocks = [
    { paragraphs: [ { lines: [ { words: [ { text: "a" }, { text: "b" } ] }, { words: [ { text: "c" } ] } ] } ] },
    { paragraphs: [ { lines: [ { words: [ { text: "d" } ] } ] } ] },
  ];
  assert.deepEqual(paroleDaBlocchi(blocks).map(w => w.text), ["a", "b", "c", "d"]);
});

test("paroleDaBlocchi tollera strutture vuote o mancanti", () => {
  assert.deepEqual(paroleDaBlocchi(null), []);
  assert.deepEqual(paroleDaBlocchi([{}]), []);
  assert.deepEqual(paroleDaBlocchi([{ paragraphs: [{}] }]), []);
});

test("leggiConMotore: motore sconosciuto o non ancora disponibile segnala l'errore", async () => {
  await assert.rejects(() => leggiConMotore("inesistente", null), e => e.isMotoreNonDisponibile === true);
});

test("MOTORI_OCR elenca tesseract e paddle", () => {
  assert.deepEqual(MOTORI_OCR, ["tesseract", "paddle"]);
});

test("Paddle limita la dimensione di rilevamento preservando le proporzioni", () => {
  assert.deepEqual(dimensioneDetezione(4000, 2000), {
    width:1600, height:800, scaleX:2.5, scaleY:2.5,
  });
});

test("Paddle scala i box dalle dimensioni reali della mappa al canvas", () => {
  const boxes = estraiBox(new Float32Array(16).fill(1), 4, 4, 40, 80);
  assert.equal(boxes.length, 1);
  assert.deepEqual(boxes[0], { x0:0, y0:0, x1:40, y1:80, score:1 });
});

test("matching OCR richiede parole intere per evitare falsi positivi sulle label brevi", () => {
  assert.equal(contieneFraseIntera("Programma", "P"), false);
  assert.equal(contieneFraseIntera("Turno P dalle 06:00", "P"), true);
  assert.equal(contieneFraseIntera("FU Primo turno", "Primo"), true);
});

test("risultati personali discordanti vengono ignorati, mentre Stella unisce fasce distinte", () => {
  const a = { righe:[{ dateKey:"2026-07-01", modelloId:"primo" }] };
  const b = { righe:[{ dateKey:"2026-07-01", modelloId:"secondo" }] };
  assert.deepEqual(unisciRigheOcr([a, b], "personale"), { righe:[], conflitti:1 });
  assert.deepEqual(unisciRigheOcr([a, b], "stella"), {
    righe:[a.righe[0], b.righe[0]], conflitti:0,
  });
});

test("decodificaCTC collassa ripetizioni e scarta il blank", () => {
  const scores = new Float32Array([
    0.1, 0.8, 0.1,
    0.1, 0.8, 0.1,
    0.9, 0.05, 0.05,
    0.1, 0.1, 0.8,
  ]);
  assert.equal(decodificaCTC(scores, 4, ["a", "b"]).text, "ab");
});

test("righeDaDizionarioDictionary aggiunge il carattere spazio", () => {
  assert.deepEqual(righeDaDizionarioDictionary("a\nb\n"), ["a", "b", " "]);
});

test("paroleDaRiga divide il testo mantenendo bbox e confidenza", () => {
  const words = paroleDaRiga("Primo Secondo", { x0: 10, y0: 20, x1: 110, y1: 30 }, 87);
  assert.deepEqual(words.map(w => w.text), ["Primo", "Secondo"]);
  assert.equal(words[0].confidence, 87);
  assert.equal(words[1].bbox.x1, 110);
});

test("sha256Hex calcola l'impronta SHA-256 corretta", async () => {
  const buf = new TextEncoder().encode("abc");
  assert.equal(await sha256Hex(buf), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("i modelli bundled in public/ hanno l'impronta SHA-256 attesa", async () => {
  const { readFile } = await import("node:fs/promises");
  for(const [nome, atteso] of Object.entries(MODELLI_SHA256)){
    const buf = await readFile(new URL(`../public/ocr/pp-ocrv5-mobile/${nome}`, import.meta.url));
    assert.equal(await sha256Hex(buf), atteso, nome);
  }
});

test("Paddle: le caselle sulla stessa altezza diventano una riga sola, da sinistra a destra", () => {
  const box = (x0, y0, x1, y1, text) => ({ text, bbox: { x0, y0, x1, y1 } });
  const righe = raggruppaRighePaddle([
    box(200, 100, 300, 120, "PRIMO"), box(10, 102, 60, 121, "Martedì 1"),
    box(10, 150, 60, 170, "Giovedì 3"), box(200, 151, 300, 171, "NOTTE"),
  ]);
  assert.deepEqual(righe, ["Martedì 1 PRIMO", "Giovedì 3 NOTTE"]);
});

test("il confronto OCR mostra solo date discordanti e identifica il risultato di ogni lettore", () => {
  const differenze = confrontaResocontiLettori([
    { nome:"Testo PDF", trovatiElenco:[
      { data:"2026-12-01", titolo:"Primo" },
      { data:"2026-12-02", titolo:"Secondo" },
    ] },
    { nome:"Tesseract", trovatiElenco:[
      { data:"2026-12-01", titolo:"Primo" },
      { data:"2026-12-02", titolo:"Primo" },
    ] },
    { nome:"PaddleOCR", trovatiElenco:[
      { data:"2026-12-01", titolo:"Primo" },
    ] },
  ]);
  assert.deepEqual(differenze, [{
    data:"2026-12-02",
    lettori:[
      { nome:"Testo PDF", errore:"", turni:["Secondo"] },
      { nome:"Tesseract", errore:"", turni:["Primo"] },
      { nome:"PaddleOCR", errore:"", turni:[] },
    ],
  }]);
});

test("il testo PDF validato impedisce di importare turni OCR discordanti", () => {
  const attesi = [
    { dateKey:"2026-12-01", modelloId:"primo" },
    { dateKey:"2026-12-03", modelloId:"notte" },
  ];
  const letti = [
    ...attesi,
    { dateKey:"2026-12-29", modelloId:"primo" },
    { dateKey:"2026-12-03", modelloId:"secondo" },
  ];
  assert.deepEqual(filtraRigheOcrConTestoPdf(letti, attesi), attesi);
});

test("cropAndResizeRgba: il riempimento a destra e' 0 (neutro) e non nero", async () => {
  const { cropAndResizeRgba } = await import("../src/35-ocr-motori.js");
  const w = 40, h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const { tensor, width } = cropAndResizeRgba(rgba, w, h, { x0: 0, y0: 0, x1: w, y1: h });
  assert.equal(width, 320);
  assert.equal(tensor[0], 1);
  assert.equal(tensor[319], 0);
});

test("sogliaAdattiva: testo scuro su fondo colorato resta nero, il fondo diventa bianco", async () => {
  const { sogliaAdattiva } = await import("../src/35-ocr-motori.js");
  const w = 60, h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for(let i = 0; i < w * h; i++){ rgba[i*4] = 120; rgba[i*4+1] = 120; rgba[i*4+2] = 120; rgba[i*4+3] = 255; }
  const testo = (30 * w + 30) * 4;
  rgba[testo] = rgba[testo+1] = rgba[testo+2] = 20;
  sogliaAdattiva(rgba, w, h, 12);
  assert.equal(rgba[0], 255);
  assert.equal(rgba[testo], 0);
});

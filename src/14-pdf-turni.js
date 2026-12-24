// ═══════════════════════════════════════════════════════════════
// 14-pdf-turni.js — Lettura diretta del PDF "Calendario turni" (turni
// personali) SENZA OCR: il PDF ha un livello di testo, quindi
// si legge il testo esatto con pdf.js e si ricostruisce il JSON
// [{ "data":"YYYY-MM-DD", "turno":"Primo|Secondo|Terzo|Notte" }].
// Gira interamente nel browser (nessuna API, nessun server).
// ═══════════════════════════════════════════════════════════════

import { trovaGiorniInTesto } from "./39-formato-giorno.js";

const MESI = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
  luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12,
};

// Il PDF scrive "Notturno": nell'app il modello si chiama "Notte".
const TURNO_APP = { primo: "Primo", secondo: "Secondo", terzo: "Terzo", notturno: "Notte" };

// Riga tipo: "Gio. 01 Secondo", "Sab. 17 Notturno".
// Riposo settimanale / Art.19 / Non lavoro non combaciano -> ignorati.
const RIGA_RE = /(?:Lun|Mar|Mer|Gio|Ven|Sab|Dom)\.\s*(\d{1,2})\s+(Primo|Secondo|Terzo|Notturno)\b/gi;

// Riga del formato nuovo: giorno + data (qualsiasi variante riconosciuta da
// 39-formato-giorno.js) seguita dal turno: "Mercoledì 04/11/0026 Primo".
const TURNO_INIZIO_RE = /^\s*(Primo|Secondo|Terzo|Notturno)\b/i;
const MESE_ANNO_RE = /\b(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(\d{4})\b/i;

// Totali stampati in fondo al PDF, usati come controllo di coerenza
// ("Giorni primo turno = 9" nel formato vecchio, "Giorni primo turno 9" nel nuovo).
const TOTALI_RE = {
  Primo:   /giorni\s+primo\s+turno\s*=?\s*(\d+)/i,
  Secondo: /giorni\s+secondo\s+turno\s*=?\s*(\d+)/i,
  Terzo:   /giorni\s+terzo\s+turno\s*=?\s*(\d+)/i,
  Notte:   /giorni\s+(?:turno\s+)?notturno\s*=?\s*(\d+)/i,
};

// Funzione pura (testabile senza browser): da testo del PDF a risultato.
export function parseTestoCalendarioTurni(testo) {
  const t = (testo || "").replace(/\s+/g, " ");

  const turni = [];
  const viste = new Set();
  const annoTitolo = MESE_ANNO_RE.exec(t);
  const nuove = [];
  for (const g of trovaGiorniInTesto(t, { richiediMese: true })) {
    const mt = TURNO_INIZIO_RE.exec(g.resto);
    if (!mt) continue; // riposo, assenza, Art.19, Non lavoro...
    const anno = g.anno ?? (annoTitolo ? parseInt(annoTitolo[1], 10) : null);
    if (anno == null) continue;
    nuove.push({ giorno: g.giorno, mese: g.mese, anno, turno: mt[1] });
  }
  if (nuove.length > 0) {
    for (const m of nuove) {
      const data = `${m.anno}-${String(m.mese).padStart(2, "0")}-${String(m.giorno).padStart(2, "0")}`;
      if (viste.has(data)) continue;
      viste.add(data);
      turni.push({ data, turno: TURNO_APP[m.turno.toLowerCase()] });
    }
  } else {
    const mTit = /Calendario\s+turni\s*-\s*([A-Za-zàèéìòù]+)\s+(\d{4})/i.exec(t);
    if (!mTit) return { ok: false, motivo: "Titolo \"Calendario turni - Mese Anno\" non trovato", turni: [] };
    const mese = MESI[mTit[1].toLowerCase()];
    const anno = mTit[2];
    if (!mese) return { ok: false, motivo: `Mese non riconosciuto: ${mTit[1]}`, turni: [] };
    for (const m of t.matchAll(RIGA_RE)) {
      const giorno = parseInt(m[1], 10);
      if (giorno < 1 || giorno > 31 || viste.has(giorno)) continue;
      viste.add(giorno);
      turni.push({
        data: `${anno}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`,
        turno: TURNO_APP[m[2].toLowerCase()],
      });
    }
  }

  // Controllo con i totali del PDF (se presenti).
  const trovati = { Primo: 0, Secondo: 0, Terzo: 0, Notte: 0 };
  for (const x of turni) trovati[x.turno]++;
  const attesi = {};
  let haTotali = false;
  for (const [k, re] of Object.entries(TOTALI_RE)) {
    const mm = re.exec(t);
    if (mm) { attesi[k] = parseInt(mm[1], 10); haTotali = true; }
  }
  const discrepanze = Object.keys(attesi).filter((k) => attesi[k] !== trovati[k]);

  return {
    ok: turni.length > 0 && discrepanze.length === 0,
    motivo: turni.length === 0
      ? "Nessun turno trovato nel PDF"
      : discrepanze.length
        ? "I conteggi non tornano con i totali del PDF: " +
          discrepanze.map((k) => `${k} letti ${trovati[k]} / attesi ${attesi[k]}`).join(", ")
        : "",
    haTotali, trovati, attesi, turni,
  };
}

// Legge il file PDF nel browser e restituisce il risultato del parsing.
// Disegna la prima pagina del PDF in un'immagine PNG, cosi' i due motori OCR
// (Tesseract e Paddle) leggono il PDF come leggono una foto.
export async function renderPdfInImmagine(file, larghezza = 1100) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pagina = await pdf.getPage(1);
  const base = pagina.getViewport({ scale: 1 });
  const viewport = pagina.getViewport({ scale: larghezza / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pagina.render({ canvasContext: ctx, canvas, viewport }).promise;
  const blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Immagine del PDF non creata"))), "image/png"));
  const nome = (file.name || "calendario-turni").replace(/\.pdf$/i, "");
  return new File([blob], `${nome}.png`, { type: "image/png" });
}

// Disegna TUTTE le pagine del PDF (fino a [maxPagine]) in immagini: i prospetti COT hanno una pagina
// per gruppo di fasce orarie, e la prima da sola non basta.
export async function renderPdfInImmagini(file, larghezza = 1100, maxPagine = 6) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const nome = (file.name || "calendario-turni").replace(/\.pdf$/i, "");
  const immagini = [];
  for (let n = 1; n <= Math.min(pdf.numPages, maxPagine); n++) {
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const viewport = pagina.getViewport({ scale: larghezza / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await pagina.render({ canvasContext: ctx, canvas, viewport }).promise;
    const blob = await new Promise((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error("Immagine del PDF non creata"))), "image/png"));
    immagini.push(new File([blob], `${nome}-p${n}.png`, { type: "image/png" }));
  }
  return immagini;
}

// Gira un'immagine di [gradi] (multipli di 90, in senso orario): per le scansioni arrivate di traverso.
export async function ruotaImmagine(file, gradi) {
  const bitmap = await createImageBitmap(file);
  try {
    const dritta = gradi % 180 === 0;
    const canvas = document.createElement("canvas");
    canvas.width = dritta ? bitmap.width : bitmap.height;
    canvas.height = dritta ? bitmap.height : bitmap.width;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((gradi * Math.PI) / 180);
    ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const blob = await new Promise((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error("Immagine ruotata non creata"))), "image/png"));
    return new File([blob], `${(file.name || "pagina").replace(/\.png$/i, "")}-r${gradi}.png`, { type: "image/png" });
  } finally {
    bitmap.close();
  }
}

export async function leggiPdfCalendarioTurni(file) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;

  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let testo = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const pagina = await pdf.getPage(p);
    const c = await pagina.getTextContent();
    testo += c.items.map((i) => i.str).join(" ") + "\n";
  }
  return parseTestoCalendarioTurni(testo);
}

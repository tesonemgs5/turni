import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { valutaPrivacy, bloccaRete } from "../src/59-privacy-locale.js";

const leggi = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf-8");

// ── Sigillo: quando l'utente deve essere avvisato ───────────────────────────
const I = "abc123";

test("build locale con rete bloccata: primo avvio salva il sigillo, poi ok", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "bloccata", sigillo: null, impronta: I }), { stato: "primo_avvio", motivo: null, salva: true });
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "bloccata", sigillo: I, impronta: I }), { stato: "ok", motivo: null, salva: true });
});

test("il paletto e' stato modificato (impronta diversa): AVVISO, anche con la rete bloccata e anche offline", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "bloccata", sigillo: "vecchia", impronta: I }), { stato: "rimossa", motivo: "paletto_modificato", salva: false });
  assert.equal(valutaPrivacy({ locale: true, rete: "inconcludente", sigillo: "vecchia", impronta: I }).stato, "rimossa");
});

test("stesso paletto ma il sistema consente internet: AVVISO", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "aperta", sigillo: I, impronta: I }), { stato: "rimossa", motivo: "rete_aperta", salva: false });
});

test("build non locale con un sigillo gia' presente: AVVISO", () => {
  assert.equal(valutaPrivacy({ locale: false, rete: "aperta", sigillo: I, impronta: I }).motivo, "versione_senza_blocco");
  assert.equal(valutaPrivacy({ locale: false, rete: "bloccata", sigillo: I, impronta: I }).stato, "rimossa");
});

test("dopo «Accetta» la stessa situazione non riavvisa, una nuova si'", () => {
  assert.equal(valutaPrivacy({ locale: true, rete: "aperta", sigillo: I, impronta: I, accettata: `${I}|rete_aperta` }).stato, "accettata");
  assert.equal(valutaPrivacy({ locale: false, rete: "aperta", sigillo: I, impronta: I, accettata: `${I}|rete_aperta` }).stato, "rimossa");
});

test("il vecchio sigillo (prima dell'impronta) vale come uguale", () => {
  assert.equal(valutaPrivacy({ locale: true, rete: "bloccata", sigillo: "blocco-rete-v1", impronta: I }).stato, "ok");
});

test("senza sigillo e senza blocco completo: nessun avviso e nessun sigillo (web, app con Supabase)", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "aperta", sigillo: null, impronta: I }), { stato: "non_protetta", motivo: null, salva: false });
  assert.deepEqual(valutaPrivacy({ locale: false, rete: "aperta", sigillo: null, impronta: I }), { stato: "non_protetta", motivo: null, salva: false });
});

test("verifica inconcludente (offline) con paletto uguale: mai avviso e mai sigillo", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "inconcludente", sigillo: I, impronta: I }), { stato: "inconcludente", motivo: null, salva: false });
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "inconcludente", sigillo: null, impronta: I }), { stato: "inconcludente", motivo: null, salva: false });
});

// ── Blocco software della rete ──────────────────────────────────────────────
test("bloccaRete: fetch verso internet rifiutato, data: e file dell'app (stessa origine) consentiti", async () => {
  const salvato = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket, location: globalThis.location };
  try {
    globalThis.location = { href: "https://localhost/index.html", origin: "https://localhost" };
    bloccaRete();
    await assert.rejects(() => fetch("https://example.com/x"), /Rete bloccata/);
    await assert.rejects(() => fetch("//example.com/x"), /Rete bloccata/);
    const r = await fetch("data:text/plain;base64,Y2lhbw==");
    assert.equal(await r.text(), "ciao");
    // un file dell'app: non deve essere fermato dal blocco (qui in Node non c'e' il server, quindi fallisce per altro)
    await assert.rejects(() => fetch("./ocr/pp-ocrv5-mobile/modello.onnx"), (e) => !/Rete bloccata/.test(String(e && e.message)));
    if (typeof salvato.WebSocket === "function") assert.throws(() => new globalThis.WebSocket("wss://example.com"), /Rete bloccata/);
  } finally {
    globalThis.fetch = salvato.fetch;
    if (salvato.WebSocket) globalThis.WebSocket = salvato.WebSocket;
    if (salvato.location === undefined) delete globalThis.location; else globalThis.location = salvato.location;
  }
});

// ── PALETTO: se qualcuno lo toglie, questi test falliscono e resta scritto nello storico ──
test("PALETTO: il workflow dell'APK locale toglie INTERNET e fallisce se l'APK lo ha", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.match(w, /sed -i '\/android\.permission\.INTERNET\/d/);
  assert.match(w, /AAPT" dump permissions/);
  assert.match(w, /grep -qi 'android\.permission\.INTERNET'/);
  assert.match(w, /exit 1/);
  assert.match(w, /VITE_APP=locale/);
});

test("PALETTO: la build locale non contiene chiavi Supabase", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.doesNotMatch(w, /SUPABASE_URL|SUPABASE_ANON_KEY/);
});

test("PALETTO: l'app locale spegne la rete come primissima cosa e controlla il sigillo", () => {
  const main = leggi("src/09-main.jsx");
  const primoImport = main.split(/\r?\n/).find((r) => r.startsWith("import "));
  assert.match(primoImport, /59-privacy-locale/);
  assert.match(main, /GuardiaPrivacy/);
  assert.match(leggi("src/59-privacy-locale.js"), /if \(APP_LOCALE\) bloccaRete\(\);/);
});

test("PALETTO: nell'APK locale non si può installare niente da fuori e non c'è aggiornamento da rete", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.match(w, /REQUEST_INSTALL_PACKAGES/);
  assert.match(leggi("src/02-Modelli.jsx"), /inApk\(\)&&!APP_LOCALE/);
});

test("PALETTO: l'impronta del paletto viene calcolata alla build e usata dall'app", () => {
  assert.match(leggi("vite.config.js"), /__IMPRONTA_PALETTO__/);
  assert.match(leggi("src/59-privacy-locale.js"), /IMPRONTA_PALETTO/);
  assert.match(leggi("src/60-privacy-ui.jsx"), /Lo sviluppatore torna nella disponibilità dell'applicazione/);
});

test("OCR senza internet: Tesseract locale solo nella build locale", () => {
  assert.match(leggi("tool/copia-tesseract.mjs"), /VITE_APP/);
  assert.match(leggi("src/35-ocr-motori.js"), /percorsiLocali/);
  assert.match(leggi("package.json"), /"prebuild": "node tool\/copia-tesseract\.mjs"/);
});

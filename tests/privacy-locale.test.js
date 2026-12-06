import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { valutaPrivacy, attivaFirewall, richiestaConsentita, HOST_CONSENTITI } from "../src/59-privacy-locale.js";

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

// ── Firewall: elenco chiuso di indirizzi, solo lettura ──────────────────────
test("consentiti: dati interni, file dell'app e SOLO le release di questo progetto in lettura", () => {
  const prima = globalThis.location;
  try {
    globalThis.location = { href: "https://localhost/index.html", origin: "https://localhost" };
    assert.equal(richiestaConsentita("data:text/plain;base64,aGk="), true);
    assert.equal(richiestaConsentita("blob:https://localhost/1234"), true);
    assert.equal(richiestaConsentita("./ocr/pp-ocrv5-mobile/m.onnx"), true);
    assert.equal(richiestaConsentita("https://api.github.com/repos/tesonemgs5/turni/releases/latest"), true);
    assert.equal(richiestaConsentita("https://github.com/tesonemgs5/turni/releases/download/canale-aggiornamenti-locale/patches.json"), true);
    assert.equal(richiestaConsentita("https://objects.githubusercontent.com/abc"), true);
  } finally { if (prima === undefined) delete globalThis.location; else globalThis.location = prima; }
});

test("rifiutati: altri indirizzi, invii con corpo, POST, trucchi con indirizzi simili", () => {
  const prima = globalThis.location;
  try {
    globalThis.location = { href: "https://localhost/index.html", origin: "https://localhost" };
    assert.equal(richiestaConsentita("https://example.com/x"), false);
    assert.equal(richiestaConsentita("//example.com/x"), false);
    assert.equal(richiestaConsentita("https://api.github.com/repos/altro/repo/releases"), false);
    assert.equal(richiestaConsentita("https://api.github.com/repos/tesonemgs5/turni-altro/x"), false);
    assert.equal(richiestaConsentita("https://objects.githubusercontent.com.evil.com/x"), false);
    assert.equal(richiestaConsentita("https://api.github.com/repos/tesonemgs5/turni/issues", "POST"), false);
    assert.equal(richiestaConsentita("https://api.github.com/repos/tesonemgs5/turni/releases", "GET", true), false);
  } finally { if (prima === undefined) delete globalThis.location; else globalThis.location = prima; }
});

test("attivaFirewall: fetch verso indirizzi non consentiti rifiutato, data: consentito", async () => {
  const salvato = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket, location: globalThis.location };
  try {
    globalThis.location = { href: "https://localhost/index.html", origin: "https://localhost" };
    attivaFirewall();
    await assert.rejects(() => fetch("https://example.com/x"), /Rete bloccata/);
    await assert.rejects(() => fetch("//example.com/x"), /Rete bloccata/);
    await assert.rejects(() => fetch("https://api.github.com/repos/tesonemgs5/turni/releases", { method: "POST", body: "x" }), /Rete bloccata/);
    const r = await fetch("data:text/plain;base64,Y2lhbw==");
    assert.equal(await r.text(), "ciao");
    if (typeof salvato.WebSocket === "function") assert.throws(() => new globalThis.WebSocket("wss://example.com"), /Rete bloccata/);
  } finally {
    globalThis.fetch = salvato.fetch;
    if (salvato.WebSocket) globalThis.WebSocket = salvato.WebSocket;
    if (salvato.location === undefined) delete globalThis.location; else globalThis.location = salvato.location;
  }
});

// ── PALETTO: se qualcuno lo toglie, questi test falliscono e resta scritto nello storico ──
test("PALETTO: l'elenco chiuso degli indirizzi e' esattamente questo (allargarlo richiede di cambiare questo test)", () => {
  assert.deepEqual([...HOST_CONSENTITI], [
    "https://api.github.com/repos/tesonemgs5/turni/",
    "https://github.com/tesonemgs5/turni/releases/download/",
    "https://objects.githubusercontent.com/",
    "https://release-assets.githubusercontent.com/",
  ]);
});

test("PALETTO: la build locale non contiene chiavi Supabase e viene costruita come app locale", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.doesNotMatch(w, /SUPABASE_URL|SUPABASE_ANON_KEY/);
  assert.match(w, /VITE_APP=locale/);
  assert.match(w, /com\.turni\.locale/);
});

test("PALETTO: l'app locale mette il firewall come primissima cosa e controlla il sigillo", () => {
  const main = leggi("src/09-main.jsx");
  const primoImport = main.split(/\r?\n/).find((r) => r.startsWith("import "));
  assert.match(primoImport, /59-privacy-locale/);
  assert.match(main, /GuardiaPrivacy/);
  assert.match(leggi("src/59-privacy-locale.js"), /if \(APP_LOCALE\) attivaFirewall\(\);/);
});

test("AGGIORNAMENTI: l'app locale ha release e canale propri e non tocca quelli dell'app principale", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.match(w, /TAG="locale-\$\{VERSION\}#\$\{APK_BUILD_NUM\}"/);
  assert.match(w, /--prerelease --latest=false/);
  assert.match(w, /canale-aggiornamenti-locale/);
  assert.match(leggi(".github/workflows/build-apk.yml"), /startswith\(\\"locale-\\"\) \| not/);
  assert.match(leggi("src/36-aggiornamento-piano.js"), /canale-aggiornamenti-locale/);
  assert.match(leggi("src/12-avviso-aggiornamento.jsx"), /PREFISSO_TAG_LOCALE/);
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

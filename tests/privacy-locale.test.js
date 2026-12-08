import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { valutaPrivacy, attivaFirewall, classificaRichiesta, decisioneSalvata, provaRete, impostaChiediAUtente, HOST_LETTURA_NOTI } from "../src/59-privacy-locale.js";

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

// ── Controllo delle connessioni: internet libero, ma l'utente decide sugli indirizzi nuovi ──
function conLocation(fn) {
  const prima = globalThis.location;
  globalThis.location = { href: "https://localhost/index.html", origin: "https://localhost" };
  try { return fn(); } finally { if (prima === undefined) delete globalThis.location; else globalThis.location = prima; }
}

test("passano in silenzio: dati interni, file dell'app e lettura delle release di questo progetto", () => conLocation(() => {
  assert.equal(classificaRichiesta("data:text/plain;base64,aGk="), "interna");
  assert.equal(classificaRichiesta("blob:https://localhost/1234"), "interna");
  assert.equal(classificaRichiesta("./ocr/pp-ocrv5-mobile/m.onnx"), "interna");
  assert.equal(classificaRichiesta("https://api.github.com/repos/tesonemgs5/turni/releases/latest"), "nota");
  assert.equal(classificaRichiesta("https://github.com/tesonemgs5/turni/releases/download/canale-aggiornamenti-locale/patches.json"), "nota");
  assert.equal(classificaRichiesta("https://objects.githubusercontent.com/abc"), "nota");
}));

test("servono il permesso dell'utente: altri indirizzi, invii di dati, POST, indirizzi che somigliano", () => conLocation(() => {
  for (const u of ["https://example.com/x", "//example.com/x", "https://api.github.com/repos/altro/repo/releases",
    "https://api.github.com/repos/tesonemgs5/turni-altro/x", "https://objects.githubusercontent.com.evil.com/x"]) {
    assert.equal(classificaRichiesta(u), "da_chiedere", u);
  }
  assert.equal(classificaRichiesta("https://api.github.com/repos/tesonemgs5/turni/issues", "POST"), "da_chiedere");
  assert.equal(classificaRichiesta("https://api.github.com/repos/tesonemgs5/turni/releases", "GET", true), "da_chiedere");
}));

test("scelte salvate dall'utente per indirizzo", () => {
  assert.equal(decisioneSalvata({ "script.google.com": "sempre" }, "script.google.com"), "sempre");
  assert.equal(decisioneSalvata({ "x.com": "mai" }, "x.com"), "mai");
  assert.equal(decisioneSalvata({}, "nuovo.com"), null);
});

test("attivaFirewall: indirizzo nuovo = chiede all'utente; nega -> la richiesta non parte; consente -> parte", async () => {
  const salvato = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket, location: globalThis.location, ls: globalThis.localStorage };
  const memoria = new Map();
  globalThis.localStorage = { getItem: (k) => (memoria.has(k) ? memoria.get(k) : null), setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
  try {
    globalThis.location = { href: "https://localhost/index.html", origin: "https://localhost" };
    attivaFirewall();
    assert.equal(await provaRete(), "bloccata");                       // controllo presente
    const domande = [];
    impostaChiediAUtente(async (info) => { domande.push(info); return "nega"; });
    await assert.rejects(() => fetch("https://example.com/x", { method: "POST", body: "dati" }), /Rete bloccata/);
    assert.equal(domande.length, 1);
    assert.equal(domande[0].host, "example.com");
    assert.equal(domande[0].invia, true);
    // dati interni: nessuna domanda
    const r = await fetch("data:text/plain;base64,Y2lhbw==");
    assert.equal(await r.text(), "ciao");
    assert.equal(domande.length, 1);
    // «Nega sempre»: la volta dopo non chiede piu'
    impostaChiediAUtente(async (info) => { domande.push(info); return "mai"; });
    await assert.rejects(() => fetch("https://spia.example/x"), /Rete bloccata/);
    await assert.rejects(() => fetch("https://spia.example/y"), /Rete bloccata/);
    assert.equal(domande.length, 2);
    assert.equal(memoria.has("turnipm_registro_rete"), false); // nessun registro delle connessioni
  } finally {
    impostaChiediAUtente(null);
    globalThis.fetch = salvato.fetch;
    if (salvato.WebSocket) globalThis.WebSocket = salvato.WebSocket;
    if (salvato.location === undefined) delete globalThis.location; else globalThis.location = salvato.location;
    if (salvato.ls === undefined) delete globalThis.localStorage; else globalThis.localStorage = salvato.ls;
  }
});

test("senza il controllo (fetch normale) la verifica dice che non c'e'", async () => {
  const f = globalThis.fetch;
  try { globalThis.fetch = async () => ({}); assert.equal(await provaRete(), "aperta"); }
  finally { globalThis.fetch = f; }
});

// ── PALETTO: se qualcuno lo toglie, questi test falliscono e resta scritto nello storico ──
test("PALETTO: le sole connessioni in silenzio sono la lettura delle release del progetto (allargarle richiede di cambiare questo test)", () => {
  assert.deepEqual([...HOST_LETTURA_NOTI], [
    "https://api.github.com/repos/tesonemgs5/turni/",
    "https://github.com/tesonemgs5/turni/releases/download/",
    "https://objects.githubusercontent.com/",
    "https://release-assets.githubusercontent.com/",
  ]);
});

test("PALETTO: la build locale NON ha il client Supabase: solo l'indirizzo del server di verifica dei token", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.doesNotMatch(w, /VITE_SUPABASE_URL=|VITE_SUPABASE_ANON_KEY=/);       // il client Supabase dell'app non viene configurato
  assert.match(w, /VITE_ATTIVAZIONE_URL=%s\\nVITE_ATTIVAZIONE_CHIAVE=%s/);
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
  assert.match(leggi("vite.config.js"), /improntaPaletto\(\)/);
  const v = leggi("tool/impronta-paletto.mjs");
  for (const parte of ["59-privacy-locale.js", "60-privacy-ui.jsx", "android/app/src/main/java", "AndroidManifest.xml", "build.gradle", "dependencies"]) assert.ok(v.includes(parte), "impronta senza: " + parte);
  assert.match(leggi("src/60-privacy-ui.jsx"), /Lo sviluppatore torna nella disponibilità dell'applicazione/);
});

test("OCR senza internet: Tesseract locale solo nella build locale", () => {
  assert.match(leggi("tool/copia-tesseract.mjs"), /VITE_APP/);
  assert.match(leggi("src/35-ocr-motori.js"), /percorsiLocali/);
  assert.match(leggi("package.json"), /"prebuild": "node tool\/copia-tesseract\.mjs"/);
});

test("PUBBLICO: il workflow firma l'APK con un'attestazione e segnala nelle novita' se l'impronta del paletto cambia", () => {
  const w = leggi(".github/workflows/build-apk-locale.yml");
  assert.match(w, /attest-build-provenance/);
  assert.match(w, /attestations: write/);
  assert.match(w, /ATTENZIONE PRIVACY/);
  assert.match(w, /<!-- impronta:%s -->/);
  assert.match(w, /node tool\/impronta-paletto\.mjs/);
});

test("README: descrive Turni Locale e rimanda ai documenti pubblici", () => {
  const r = leggi("README.md");
  for (const parte of ["Turni Locale", "PRIVACY-LOCALE.md", "INFORMATIVA-PRIVACY-LOCALE.md", "password-attivazione-locale.yml", "Solo manuale"]) assert.ok(r.includes(parte), "README senza: " + parte);
});

test("TOKEN: l'unica richiesta con dati consentita in silenzio e' la chiamata usa_token al server di verifica", () => conLocation(() => {
  const reg = "https://x.supabase.co";
  assert.equal(classificaRichiesta(reg + "/rest/v1/rpc/usa_token", "POST", true, reg), "nota");
  assert.equal(classificaRichiesta(reg + "/rest/v1/rpc/altra_funzione", "POST", true, reg), "da_chiedere");
  assert.equal(classificaRichiesta(reg + "/rest/v1/token_usati", "POST", true, reg), "da_chiedere");
  assert.equal(classificaRichiesta(reg + "/rest/v1/rpc/usa_token", "GET", false, reg), "da_chiedere");
  assert.equal(classificaRichiesta("https://altro.example/rest/v1/rpc/usa_token", "POST", true, reg), "da_chiedere");
  assert.equal(classificaRichiesta(reg + "/rest/v1/rpc/usa_token", "POST", true, ""), "da_chiedere"); // senza server configurato
}));

test("TOKEN: i workflow dell'APK autorizzato e dello stato esistono e non espongono il token", () => {
  const w = leggi(".github/workflows/apk-autorizzato-locale.yml");
  assert.match(w, /attiva-locale\.mjs --apk/);
  assert.match(w, /::add-mask::/);
  assert.match(w, /retention-days: 1/);
  assert.match(w, /apksigner/);
  assert.match(w, /token-attivazione\.json/);
  assert.match(leggi(".github/workflows/stato-apk-locale.yml"), /stato-apk\.mjs/);
});

test("TOKEN: l'app usa il token incorporato e lo segna come usato prima di attivarsi", () => {
  const ui = leggi("src/62-attivazione-ui.jsx");
  assert.match(ui, /token-attivazione\.json/);
  assert.ok(ui.indexOf("segnaTokenUsato") < ui.indexOf("CHIAVE_ATTIVAZIONE_SALVATA, { nonce"), "il server va interrogato prima di salvare l'attivazione");
});

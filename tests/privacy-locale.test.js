import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { valutaPrivacy, bloccaRete } from "../src/59-privacy-locale.js";

const leggi = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf-8");

// ── Sigillo: quando l'utente deve essere avvisato ───────────────────────────
test("build locale con rete bloccata: primo avvio salva il sigillo, poi ok", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "bloccata", sigillo: null }), { stato: "primo_avvio", salva: true });
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "bloccata", sigillo: "blocco-rete-v1" }), { stato: "ok", salva: true });
});

test("sigillo presente ma il blocco non c'e' piu' (internet consentito o build non locale): AVVISO", () => {
  assert.equal(valutaPrivacy({ locale: true, rete: "aperta", sigillo: "blocco-rete-v1" }).stato, "rimossa");
  assert.equal(valutaPrivacy({ locale: false, rete: "aperta", sigillo: "blocco-rete-v1" }).stato, "rimossa");
  assert.equal(valutaPrivacy({ locale: false, rete: "bloccata", sigillo: "blocco-rete-v1" }).stato, "rimossa");
});

test("senza sigillo e senza blocco completo: nessun avviso e nessun sigillo (web, app con Supabase)", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "aperta", sigillo: null }), { stato: "non_protetta", salva: false });
  assert.deepEqual(valutaPrivacy({ locale: false, rete: "aperta", sigillo: null }), { stato: "non_protetta", salva: false });
});

test("verifica inconcludente (offline): mai avviso e mai sigillo", () => {
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "inconcludente", sigillo: "blocco-rete-v1" }), { stato: "inconcludente", salva: false });
  assert.deepEqual(valutaPrivacy({ locale: true, rete: "inconcludente", sigillo: null }), { stato: "inconcludente", salva: false });
});

// ── Blocco software della rete ──────────────────────────────────────────────
test("bloccaRete: fetch verso internet rifiutato, data: ancora consentito", async () => {
  const salvato = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket };
  try {
    bloccaRete();
    await assert.rejects(() => fetch("https://example.com/x"), /Rete bloccata/);
    const r = await fetch("data:text/plain;base64,Y2lhbw==");
    assert.equal(await r.text(), "ciao");
    if (typeof salvato.WebSocket === "function") assert.throws(() => new globalThis.WebSocket("wss://example.com"), /Rete bloccata/);
  } finally {
    globalThis.fetch = salvato.fetch;
    if (salvato.WebSocket) globalThis.WebSocket = salvato.WebSocket;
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

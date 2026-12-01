import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { idDispositivo, intestazioneDispositivo, filtraModificheAltriDispositivi, impostazioniScrittaDaMe, unisciConfigPerReport, leggiStatoModificaDispositivo, marcaDispositivoInModifica, autorizzaRicezioneSupabase, aggiornaRevisioneBaseLocale, righeModificateDaAltri, haPassaggioRuoloConfermato } from "../src/44-id-dispositivo.js";

test("l'ID dispositivo ha il formato D-XXXXXX ed e' stabile", () => {
  const a = idDispositivo();
  assert.match(a, /^D-[A-Z0-9]{6}$/);
  assert.equal(idDispositivo(), a);
});

test("l'intestazione per Supabase contiene l'ID nel formato che lo script SQL legge", () => {
  const h = intestazioneDispositivo();
  assert.match(h, /dev=D-[A-Z0-9]{6}$/);
  assert.ok(h.includes(idDispositivo()));
});

const ch = () => ({
  server_now: "2026-11-27T10:00:00Z",
  events: [{ id: "e1", modificato_da: "D-AAAAAA" }, { id: "e2", modificato_da: "D-BBBBBB" }, { id: "e3" }],
  modelli: [{ id: "m1", modificato_da: "D-AAAAAA" }],
  calendars: [], rotazioni: [], colori: [], gruppi: [],
  eliminati: [{ tabella: "events", id: "x" }],
});

test("sincronizzazione: si tolgono le righe gia' scritte da questo dispositivo", () => {
  const r = filtraModificheAltriDispositivi(ch(), "D-AAAAAA");
  assert.deepEqual(r.events.map((x) => x.id), ["e2", "e3"]); // altro dispositivo e origine ignota restano
  assert.deepEqual(r.modelli, []);
  assert.equal(r._scartateMie, 2);
});

test("le eliminazioni e il resto della risposta non si toccano", () => {
  const r = filtraModificheAltriDispositivi(ch(), "D-AAAAAA");
  assert.equal(r.eliminati.length, 1);
  assert.equal(r.server_now, "2026-11-27T10:00:00Z");
});

test("il ruolo in modifica resta persistito finché non viene autorizzata la ricezione", () => {
  const precedente = globalThis.localStorage;
  const dati = new Map();
  globalThis.localStorage = {
    getItem: (key) => dati.get(key) ?? null,
    setItem: (key, value) => dati.set(key, String(value)),
    removeItem: (key) => dati.delete(key),
  };
  try {
    const marker = marcaDispositivoInModifica("2026-11-30T10:00:00.000Z", "2026-11-30T09:00:00.000Z");
    assert.equal(leggiStatoModificaDispositivo().id, marker.id);
    assert.equal(leggiStatoModificaDispositivo().cursoreBase, "2026-11-30T09:00:00.000Z");
    marcaDispositivoInModifica();
    assert.equal(leggiStatoModificaDispositivo().revisioneBase, null);
    aggiornaRevisioneBaseLocale(12);
    assert.equal(leggiStatoModificaDispositivo().revisioneBase, 12);
    autorizzaRicezioneSupabase();
    assert.equal(leggiStatoModificaDispositivo(), null);
  } finally {
    if (precedente === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = precedente;
  }
});

test("il ruolo locale resta protetto finché un altro dispositivo non registra una revisione successiva", () => {
  const locale = { id:"D-AAAAAA", revisioneBase:7 };
  assert.equal(haPassaggioRuoloConfermato(locale, { device_id:"D-AAAAAA", revisione:8 }, "D-AAAAAA"), false);
  assert.equal(haPassaggioRuoloConfermato(locale, { device_id:"D-BBBBBB", revisione:7 }, "D-AAAAAA"), false);
  assert.equal(haPassaggioRuoloConfermato(locale, { device_id:"D-BBBBBB", revisione:8 }, "D-AAAAAA"), true);
  assert.equal(haPassaggioRuoloConfermato({ ...locale, revisioneBase:null }, { device_id:"D-BBBBBB", revisione:8 }, "D-AAAAAA"), false);
  assert.equal(haPassaggioRuoloConfermato(locale, null, "D-AAAAAA"), false);
});

test("il rilevamento dei conflitti considera solo modifiche remote con autore noto", () => {
  assert.deepEqual(righeModificateDaAltri({
    events: [
      { id: "local", modificato_da: "D-AAAAAA" },
      { id: "remote", modificato_da: "D-BBBBBB" },
      { id: "legacy" },
    ],
    modelli: [{ id: "m1", modificato_da: "D-CCCCCC" }],
  }, "D-AAAAAA").map((r) => r.id), ["remote", "m1"]);
});

test("lo script Supabase registra ID, data/ora, ruolo attivo e cancellazioni", async () => {
  const sql = await readFile(new URL("../dispositivo-id.sql", import.meta.url), "utf8");
  assert.match(sql, /add column if not exists modificato_da text/i);
  assert.match(sql, /add column if not exists modificato_il timestamptz/i);
  assert.match(sql, /create table if not exists public\.dispositivi_stato/i);
  assert.match(sql, /before insert or update or delete/i);
  assert.match(sql, /create or replace function public\.rilascia_dispositivo_modifica/i);
});

test("senza ID o senza risposta non cambia niente", () => {
  const x = ch();
  assert.equal(filtraModificheAltriDispositivi(x, ""), x);
  assert.equal(filtraModificheAltriDispositivi(null, "D-AAAAAA"), null);
});

test("impostazioni: scritte da me solo se l'ID coincide", () => {
  assert.equal(impostazioniScrittaDaMe({ modificato_da: "D-AAAAAA" }, "D-AAAAAA"), true);
  assert.equal(impostazioniScrittaDaMe({ modificato_da: "D-BBBBBB" }, "D-AAAAAA"), false);
  assert.equal(impostazioniScrittaDaMe({}, "D-AAAAAA"), false);
  assert.equal(impostazioniScrittaDaMe(null, "D-AAAAAA"), false);
});

// ── unione per report (a tre vie) ──
const cfg = (n) => ({ ordine: n });
test("report uguali: nessuna modifica e niente da rimandare", () => {
  const r = unisciConfigPerReport({ locale: { a: cfg(1) }, server: { a: cfg(1) }, base: { a: cfg(1) } });
  assert.deepEqual(r.merged, { a: cfg(1) });
  assert.equal(r.daRinviare, false);
});

test("modifica locale non ancora sul server: resta il locale e va rimandata (non torna indietro)", () => {
  const r = unisciConfigPerReport({ locale: { a: cfg("B") }, server: { a: cfg("A") }, base: { a: cfg("A") } });
  assert.deepEqual(r.merged.a, cfg("B"));
  assert.deepEqual(r.tenuti, ["a"]);
  assert.equal(r.daRinviare, true);
});

test("modifica di un altro dispositivo: vale il server", () => {
  const r = unisciConfigPerReport({ locale: { a: cfg("A") }, server: { a: cfg("Q") }, base: { a: cfg("A") } });
  assert.deepEqual(r.merged.a, cfg("Q"));
  assert.deepEqual(r.applicati, ["a"]);
  assert.equal(r.daRinviare, false);
});

test("modificato in tutti e due i posti: si tiene il locale e si segnala il conflitto", () => {
  const r = unisciConfigPerReport({ locale: { a: cfg("B") }, server: { a: cfg("Q") }, base: { a: cfg("A") } });
  assert.deepEqual(r.merged.a, cfg("B"));
  assert.deepEqual(r.conflitti, ["a"]);
  assert.equal(r.daRinviare, true);
});

test("report solo locale resta (e va rimandato), report solo server si aggiunge", () => {
  const r = unisciConfigPerReport({ locale: { l: cfg(1) }, server: { s: cfg(2) }, base: {} });
  assert.deepEqual(Object.keys(r.merged).sort(), ["l", "s"]);
  assert.deepEqual(r.applicati, ["s"]);
  assert.equal(r.daRinviare, true);
});

test("l'ordine delle chiavi non conta e un report non tocca gli altri", () => {
  const r = unisciConfigPerReport({
    locale: { a: { x: 1, y: 2 }, b: cfg("L") },
    server: { a: { y: 2, x: 1 }, b: cfg("S") },
    base: { a: { x: 1, y: 2 }, b: cfg("S") },
  });
  assert.deepEqual(r.merged.b, cfg("L"));
  assert.deepEqual(r.tenuti, ["b"]);
});

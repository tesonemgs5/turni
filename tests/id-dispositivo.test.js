import test from "node:test";
import assert from "node:assert/strict";
import { idDispositivo, intestazioneDispositivo, filtraModificheAltriDispositivi, impostazioniScrittaDaMe } from "../src/44-id-dispositivo.js";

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

test("sincronizzazione automatica: si tolgono solo le righe scritte da questo dispositivo", () => {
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

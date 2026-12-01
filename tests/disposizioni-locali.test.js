import test from "node:test";
import assert from "node:assert/strict";
import { aggiungiVersioneLocale, elencoVersioniLocali, versioneLocale, unisciVersioniRemote } from "../src/49-disposizioni-locali.js";

function nuovaMemoria() {
  const m = new Map();
  globalThis.localStorage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
const dati = n => ({ voci: Array.from({ length: n }, (_, i) => ({ modello_id: "m" + i })), fasce: [], coloriExtra: [] });

test("salva e rilegge le versioni solo in locale, tenendo le ultime N", () => {
  nuovaMemoria();
  for (let i = 0; i < 5; i++) assert.ok(aggiungiVersioneLocale({ n_modelli: 3, dati: dati(3) }, 3, new Date(2026, 11, 1, 10, i)));
  const lista = elencoVersioniLocali();
  assert.equal(lista.length, 3);
  assert.ok(lista[0].salvato_il > lista[2].salvato_il);
  assert.equal(versioneLocale(lista[0].id).dati.voci.length, 3);
  assert.equal(lista[0].dati, undefined);
});

test("porta in locale le versioni di Supabase senza duplicarle", () => {
  nuovaMemoria();
  const righe = [{ id: 7, salvato_il: "2026-11-30T10:00:00Z", n_modelli: 2, dati: dati(2) }];
  assert.equal(unisciVersioniRemote(righe, 20).aggiunte, 1);
  assert.equal(unisciVersioniRemote(righe, 20).aggiunte, 0);
  assert.equal(elencoVersioniLocali().length, 1);
});

test("se la scrittura locale fallisce non finge di aver salvato", () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem() {} };
  assert.equal(aggiungiVersioneLocale({ n_modelli: 1, dati: dati(1) }), null);
});

import test from "node:test";
import assert from "node:assert/strict";
import { chiaveArchivioLocale, normalizzaChiaveArchivio, CHIAVE_LOCALE, CHIAVE_CACHE_VECCHIA } from "../src/48-archivio-locale.js";

function memoriaFinta({ quotaPiena = false } = {}) {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (quotaPiena && k === CHIAVE_LOCALE) throw new Error("QuotaExceededError"); m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    _m: m,
  };
}

test("sposta la vecchia cache nell'archivio locale e toglie la vecchia", () => {
  globalThis.localStorage = memoriaFinta();
  const dati = JSON.stringify({ calendars: [{ id: "c" }], events: { "2026-12-01": { c: [{ id: "e1" }] } } });
  localStorage.setItem(CHIAVE_CACHE_VECCHIA, dati);
  assert.equal(chiaveArchivioLocale(), CHIAVE_LOCALE);
  assert.equal(localStorage.getItem(CHIAVE_LOCALE), dati);
  assert.equal(localStorage.getItem(CHIAVE_CACHE_VECCHIA), null);
});

test("e' idempotente e non sovrascrive l'archivio locale gia' presente", () => {
  globalThis.localStorage = memoriaFinta();
  localStorage.setItem(CHIAVE_LOCALE, '{"nuovo":1}');
  localStorage.setItem(CHIAVE_CACHE_VECCHIA, '{"vecchio":1}');
  assert.equal(chiaveArchivioLocale(), CHIAVE_LOCALE);
  assert.equal(localStorage.getItem(CHIAVE_LOCALE), '{"nuovo":1}');
  assert.equal(chiaveArchivioLocale(), CHIAVE_LOCALE);
});

test("se la copia non riesce (spazio pieno) la vecchia resta e si continua a usare quella", () => {
  globalThis.localStorage = memoriaFinta({ quotaPiena: true });
  localStorage.setItem(CHIAVE_CACHE_VECCHIA, '{"dati":1}');
  assert.equal(chiaveArchivioLocale(), CHIAVE_CACHE_VECCHIA);
  assert.equal(localStorage.getItem(CHIAVE_CACHE_VECCHIA), '{"dati":1}');
});

test("senza dati usa la chiave nuova; i backup vecchi vengono rimappati", () => {
  globalThis.localStorage = memoriaFinta();
  assert.equal(chiaveArchivioLocale(), CHIAVE_LOCALE);
  assert.equal(normalizzaChiaveArchivio(CHIAVE_CACHE_VECCHIA), CHIAVE_LOCALE);
  assert.equal(normalizzaChiaveArchivio("altra"), "altra");
});

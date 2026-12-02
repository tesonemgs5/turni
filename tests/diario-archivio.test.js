import test from "node:test";
import assert from "node:assert/strict";

const memoria = new Map();
globalThis.localStorage = { getItem: k => (memoria.has(k) ? memoria.get(k) : null), setItem: (k, v) => memoria.set(k, String(v)), removeItem: k => memoria.delete(k) };
const d = await import("../src/50-diario-archivio.js");

const cal = [{ id: "c1", name: "FU" }, { id: "c2", name: "PR" }];
const eventi = { "2026-12-01": { c1: [{ id: "a" }], c2: [{ id: "b" }] }, "2026-12-03": { c1: [{ id: "c" }] } };

test("fotografia: conta i turni per calendario e vede archivio vuoto", () => {
  memoria.clear();
  assert.deepEqual(d.fotografiaArchivio(), []);
  assert.match(d.descriviArchivio([])[0], /vuoto/);
  memoria.set("turnipm_locale_v1", JSON.stringify({ events: eventi, calendars: cal, _savedAt: Date.now() - 5 * 60000 }));
  const f = d.fotografiaArchivio();
  assert.equal(f.length, 1);
  assert.equal(f[0].totale, 3);
  assert.deepEqual(f[0].perCalendario, { FU: 2, PR: 1 });
  assert.match(d.descriviArchivio(f)[0], /3 turni \(FU 2, PR 1\).*5 minuti fa/);
});

test("confronto memoria/archivio: segnala le differenze", () => {
  memoria.clear();
  memoria.set("turnipm_locale_v1", JSON.stringify({ events: eventi, calendars: cal }));
  const f = d.fotografiaArchivio();
  assert.match(d.descriviConfronto({ totale: 3, perCalendario: { FU: 2, PR: 1 } }, f), /uguali/);
  assert.match(d.descriviConfronto({ totale: 1, perCalendario: { FU: 1 } }, f), /2 turni in più/);
  assert.match(d.descriviConfronto({ totale: 5, perCalendario: {} }, f), /2 turni in meno/);
});

test("archivio illeggibile e vecchia chiave vengono segnalati", () => {
  memoria.clear();
  memoria.set("turnipm_cache_v1", "{non json");
  const f = d.fotografiaArchivio();
  assert.equal(f[0].chiave, "turnipm_cache_v1");
  assert.match(d.descriviArchivio(f)[0], /ILLEGGIBILE/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { righeStoricoDaDiff } from "../src/50-storico-eventi.js";
import { controlliCoerenza } from "../src/51-controlli-coerenza.js";

const mappa = (arr) => new Map(arr.map(([id, dk, cid, label, modelloId]) => [id, { dk, cid, ev: { id, label, modelloId } }]));
const info = { dispositivo: "D-ABC123", quando: new Date("2026-12-04T10:00:00Z"), nomeCal: (c) => (c === "T" ? "TURNI" : "PR"), modelli: [{ id: "m1", titolo: "P RC PI", inizio: "00:00", fine: "24:00" }], ordineA: new Map([["m1", 3]]), ordineB: new Map([["m1", 7]]) };

test("storico: creato, modificato e cancellato con chi, quando, modello e ordine A/B", () => {
  const A = mappa([["a", "2026-11-11", "T", "X", "m1"], ["b", "2026-11-12", "T", "Y"]]);
  const B = mappa([["a", "2026-11-13", "T", "X", "m1"], ["c", "2026-11-14", "PR", "Z", "m1"]]);
  const r = righeStoricoDaDiff(A, B, info, ["label"]);
  const per = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(per.c.az, "+"); assert.equal(per.c.disp, "D-ABC123"); assert.equal(per.c.cal, "PR");
  assert.equal(per.c.modello, "P RC PI 00:00–24:00"); assert.equal(per.c.ordA, 3); assert.equal(per.c.ordB, 7);
  assert.equal(per.a.az, "~"); assert.match(per.a.cambi[0], /giorno 2026-11-11→2026-11-13/);
  assert.equal(per.b.az, "−"); assert.equal(per.c.ts, "2026-12-04T10:00:00.000Z");
});

test("coerenza: nessuna anomalia quando e' tutto a posto", () => {
  const modelli = [{ id: "pi", titolo: "PIANO INCENTIVANTE" }, { id: "rc", titolo: "PI RECUPERO COMPENSATIVO" }];
  const events = { "2026-10-18": { T: [{ id: "1", modelloId: "pi" }] }, "2026-11-11": { T: [{ id: "2", modelloId: "rc" }] } };
  assert.deepEqual(controlliCoerenza({ events, modelli, calendars: [] }), []);
});

test("coerenza: due riposi PI lo stesso giorno in calendari diversi (TURNI e PR) sono ammessi", () => {
  const modelli = [{ id: "pi", titolo: "PIANO INCENTIVANTE" }, { id: "rc", titolo: "PI RECUPERO COMPENSATIVO" }, { id: "prc", titolo: "P RECUPERO COMPENSATIVO PI" }];
  const events = {
    "2026-10-18": { T: [{ id: "1", modelloId: "pi" }] }, "2026-10-25": { T: [{ id: "3", modelloId: "pi" }] },
    "2026-11-11": { T: [{ id: "2", modelloId: "rc" }], PR: [{ id: "4", modelloId: "prc" }] },
  };
  assert.deepEqual(controlliCoerenza({ events, modelli, calendars: [{ id: "T", name: "TURNI" }, { id: "PR", name: "PR" }] }), []);
});

test("coerenza: due riposi PI lo stesso giorno nello STESSO calendario sono segnalati", () => {
  const modelli = [{ id: "pi", titolo: "PIANO INCENTIVANTE" }, { id: "rc", titolo: "PI RECUPERO COMPENSATIVO" }];
  const events = {
    "2026-10-18": { T: [{ id: "1", modelloId: "pi" }] }, "2026-10-25": { T: [{ id: "3", modelloId: "pi" }] },
    "2026-11-11": { T: [{ id: "2", modelloId: "rc" }, { id: "4", modelloId: "rc" }] },
  };
  const an = controlliCoerenza({ events, modelli, calendars: [{ id: "T", name: "TURNI" }] });
  assert.equal(an.length, 1); assert.equal(an[0].tipo, "doppio-riposo"); assert.match(an[0].testo, /stesso calendario \(TURNI\)/);
});

test("coerenza: stesso id in piu' giorni e riposi senza domenica", () => {
  const modelli = [{ id: "rc", titolo: "PI RECUPERO COMPENSATIVO" }];
  const events = { "2026-11-11": { T: [{ id: "9", modelloId: "rc" }] }, "2026-11-12": { T: [{ id: "9", modelloId: "rc" }] } };
  const tipi = controlliCoerenza({ events, modelli, calendars: [] }).map((a) => a.tipo).sort();
  assert.deepEqual(tipi, ["duplicato", "riposo-senza-domenica"]);
});

import { righeSenzaPassaggioLocale } from "../src/44-id-dispositivo.js";

test("Supabase diretto: righe senza ID dispositivo valido sono segnalate, quelle di un dispositivo no", () => {
  const ch = {
    events: [
      { id: "a", modificato_da: "D-ABC123", date_key: "2026-11-11", label: "X" },
      { id: "b", modificato_da: null, date_key: "2026-11-12", label: "Y" },
      { id: "c", modificato_da: "script", date_key: "2026-11-13", label: "Z" },
    ],
    modelli: [{ id: "m", modificato_da: "", titolo: "PI" }],
  };
  const r = righeSenzaPassaggioLocale(ch);
  assert.deepEqual(r.map((x) => `${x.tabella}:${x.id}`).sort(), ["events:b", "events:c", "modelli:m"]);
  assert.deepEqual(righeSenzaPassaggioLocale({ events: [{ id: "a", modificato_da: "D-ABC123" }] }), []);
});

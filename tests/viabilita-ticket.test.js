import test from "node:test";
import assert from "node:assert/strict";
import { quotaOrariaViabilita, viabilitaGiorno, haTicket, mappaModelliFasce, assegnaModelliAFascia } from "../src/57-viabilita-ticket.js";

test("quota oraria = importo / 6,25: 15 -> 2,40; 10 -> 1,60; 20 -> 3,20", () => {
  assert.equal(quotaOrariaViabilita(15), 2.4);
  assert.equal(quotaOrariaViabilita(10), 1.6);
  assert.equal(quotaOrariaViabilita(20), 3.2);
});

test("da 6h15 in su prende tutto, anche con 8 ore", () => {
  assert.deepEqual(viabilitaGiorno(15, 375), { importo: 15, scalato: 0, oreScalate: 0, minutiMancanti: 0 });
  assert.equal(viabilitaGiorno(10, 390).importo, 10);
  assert.equal(viabilitaGiorno(10, 480).importo, 10);
});

test("turno 6h30 con mezz'ora presa (6h00): -2,40 su 15, -1,60 su 10", () => {
  assert.equal(viabilitaGiorno(15, 360).importo, 12.6);
  assert.equal(viabilitaGiorno(10, 360).importo, 8.4);
});

test("turno 6h15 con mezz'ora presa (5h45): -2,40 su 15, -1,60 su 10", () => {
  const a = viabilitaGiorno(15, 345), b = viabilitaGiorno(10, 345);
  assert.equal(a.scalato, 2.4); assert.equal(a.importo, 12.6);
  assert.equal(b.scalato, 1.6); assert.equal(b.importo, 8.4);
});

test("ogni frazione di ora conta un'ora intera", () => {
  assert.equal(viabilitaGiorno(15, 374).oreScalate, 1);      // 1 minuto in meno
  assert.equal(viabilitaGiorno(15, 315).oreScalate, 1);      // 60 minuti in meno
  assert.equal(viabilitaGiorno(15, 314).oreScalate, 2);      // 61 minuti in meno
  assert.equal(viabilitaGiorno(15, 314).importo, 10.2);
});

test("non scende mai sotto zero", () => {
  assert.equal(viabilitaGiorno(15, 0).importo, 0);
  assert.equal(viabilitaGiorno(10, 10).importo, 0);
});

test("ticket: da 6h01 (361 minuti); 6h00 precise no", () => {
  assert.equal(haTicket(360), false);
  assert.equal(haTicket(361), true);
  assert.equal(haTicket(375), true);
  assert.equal(haTicket(300), false);
});

test("fasce: un modello vale per una sola fascia", () => {
  const f = [{ id: "a", importo: 15, modelli: ["m1", "m2"] }, { id: "b", importo: 10, modelli: ["m2", "m3"] }];
  const m = mappaModelliFasce(f);
  assert.equal(m.get("m2").id, "a");
  assert.equal(m.get("m3").id, "b");
  assert.equal(m.get("zz"), undefined);
});

test("assegnare i modelli a una fascia li toglie dalle altre", () => {
  const f = [{ id: "a", importo: 15, modelli: ["m1", "m2"] }, { id: "b", importo: 10, modelli: ["m3"] }];
  const r = assegnaModelliAFascia(f, "b", ["m2", "m3"]);
  assert.deepEqual(r.find((x) => x.id === "a").modelli, ["m1"]);
  assert.deepEqual(r.find((x) => x.id === "b").modelli.sort(), ["m2", "m3"]);
});

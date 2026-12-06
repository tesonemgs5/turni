import test from "node:test";
import assert from "node:assert/strict";
import { quotaOrariaViabilita, viabilitaGiorno, haTicket, mappaModelliFasce, assegnaModelliAFascia } from "../src/57-viabilita-ticket.js";

test("quota oraria = importo / 6,25: 15 -> 2,40; 10 -> 1,60; 20 -> 3,20", () => {
  assert.equal(quotaOrariaViabilita(15), 2.4);
  assert.equal(quotaOrariaViabilita(10), 1.6);
  assert.equal(quotaOrariaViabilita(20), 3.2);
});

test("nessun minuto preso: prende il massimo, anche con 8 ore", () => {
  assert.deepEqual(viabilitaGiorno(15, 375, 375), { importo: 15, scalato: 0, oreScalate: 0, minutiMancanti: 0 });
  assert.equal(viabilitaGiorno(10, 390, 390).importo, 10);
  assert.equal(viabilitaGiorno(10, 480, 480).importo, 10);
  assert.equal(viabilitaGiorno(15, 375, 450).importo, 15); // protrazione: mai oltre il massimo
});

test("modello 6h15 che diventa 6h05 (10 minuti presi): -1 ora", () => {
  assert.equal(viabilitaGiorno(15, 375, 365).scalato, 2.4);
  assert.equal(viabilitaGiorno(10, 375, 365).scalato, 1.6);
});

test("modello 6h30 che diventa 6h20 (10 minuti presi): -1 ora, 15 -> 12,60 e 10 -> 8,40", () => {
  assert.equal(viabilitaGiorno(15, 390, 380).importo, 12.6);
  assert.equal(viabilitaGiorno(10, 390, 380).importo, 8.4);
});

test("mezz'ora presa: -2,40 su 15 e -1,60 su 10, sia da 6h15 che da 6h30", () => {
  for (const previsti of [375, 390]) {
    assert.equal(viabilitaGiorno(15, previsti, previsti - 30).scalato, 2.4);
    assert.equal(viabilitaGiorno(10, previsti, previsti - 30).scalato, 1.6);
  }
});

test("ogni frazione di ora conta un'ora intera", () => {
  assert.equal(viabilitaGiorno(15, 375, 374).oreScalate, 1);   // 1 minuto preso
  assert.equal(viabilitaGiorno(15, 375, 315).oreScalate, 1);   // 60 minuti
  assert.equal(viabilitaGiorno(15, 375, 314).oreScalate, 2);   // 61 minuti
  assert.equal(viabilitaGiorno(15, 375, 314).importo, 10.2);
});

test("non scende mai sotto zero", () => {
  assert.equal(viabilitaGiorno(15, 375, 0).importo, 0);
  assert.equal(viabilitaGiorno(10, 375, 10).importo, 0);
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

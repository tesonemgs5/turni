import test from "node:test";
import assert from "node:assert/strict";
import { attivitaDaRuns, nettoGiorno, serieNette, sommaFinestra, giornoDaCuiLeggere, intervalli, unisciAttivita, aggiungiGiorni } from "../src/56-statistiche-nette.js";

const run = (name, event, sha, giorno) => ({ name, event, head_sha: sha, created_at: giorno + "T10:00:00Z" });

test("un push fa partire piu' workflow: 1 push, checkout contati per workflow", () => {
  const a = attivitaDaRuns([
    run("CI", "push", "s1", "2026-12-04"), run("Build APK", "push", "s1", "2026-12-04"),
    run("Build Web", "push", "s1", "2026-12-04"), run("Build Windows", "push", "s1", "2026-12-04"),
    run("Anti-pausa Supabase", "schedule", "s0", "2026-12-04"),
  ]);
  assert.deepEqual(a["2026-12-04"], { push: 1, checkout: 5, run: 5 });
});

test("due push distinti nello stesso giorno = 2", () => {
  const a = attivitaDaRuns([run("CI", "push", "a", "2026-12-04"), run("CI", "push", "b", "2026-12-04")]);
  assert.equal(a["2026-12-04"].push, 2);
});

test("workflow sconosciuto = 1 checkout", () => {
  assert.equal(attivitaDaRuns([run("Nuovo", "push", "a", "2026-12-04")])["2026-12-04"].checkout, 1);
});

test("netto: tolti checkout e 1 clone per push; mai sotto zero", () => {
  assert.deepEqual(nettoGiorno({ cloni: 79, visualizzazioni: 5 }, { push: 3, checkout: 18 }), { cloni: 58, visualizzazioni: 4 });
  assert.deepEqual(nettoGiorno({ cloni: 17, visualizzazioni: 0 }, { push: 5, checkout: 21 }), { cloni: 0, visualizzazioni: 0 });
});

test("giorni senza mia attivita': netto = totale", () => {
  assert.deepEqual(nettoGiorno({ cloni: 3, visualizzazioni: 2 }, undefined), { cloni: 3, visualizzazioni: 2 });
});

test("serie e somma sulla finestra: ultimi 2 giorni", () => {
  const g = { "2026-12-02": { cloni: 88, visualizzazioni: 4 }, "2026-12-03": { cloni: 96, visualizzazioni: 10 }, "2026-12-04": { cloni: 79, visualizzazioni: 5 } };
  const att = { "2026-12-03": { push: 1, checkout: 10 }, "2026-12-04": { push: 0, checkout: 0 } };
  const s = serieNette(g, att);
  assert.equal(s[1].cloni, 85);
  const f = sommaFinestra(s, 2);
  assert.deepEqual(f, { giorni: 2, cloni: 85 + 79, cloniGrezzi: 175, vis: 9 + 5, visGrezze: 15 });
  assert.equal(sommaFinestra(s, null).giorni, 3);
});

test("da quale giorno rileggere: dall'ultimo memorizzato -1, o dal primo giorno, max 90 giorni", () => {
  assert.equal(giornoDaCuiLeggere({ fino: "2026-12-03" }, "2026-11-21", "2026-12-05"), "2026-12-02");
  assert.equal(giornoDaCuiLeggere(null, "2026-11-21", "2026-12-05"), "2026-11-21");
  assert.equal(giornoDaCuiLeggere(null, "2026-01-01", "2026-12-05"), aggiungiGiorni("2026-12-05", -89));
});

test("intervalli da 14 giorni coprono tutto senza buchi", () => {
  const i = intervalli("2026-11-21", "2026-12-05");
  assert.deepEqual(i, [["2026-11-21", "2026-12-04"], ["2026-12-05", "2026-12-05"]]);
  assert.deepEqual(intervalli("2026-12-05", "2026-12-05"), [["2026-12-05", "2026-12-05"]]);
});

test("unisci: i giorni riletti sostituiscono i vecchi, i piu' vecchi restano (memoria oltre i 90 giorni)", () => {
  const cache = { fino: "2026-12-03", giorni: { "2026-08-01": { push: 2, checkout: 9 }, "2026-12-02": { push: 1, checkout: 1 }, "2026-12-03": { push: 9, checkout: 9 } } };
  const u = unisciAttivita(cache, { "2026-12-03": { push: 1, checkout: 4 } }, "2026-12-02", "2026-12-05");
  assert.deepEqual(Object.keys(u.giorni).sort(), ["2026-08-01", "2026-12-03"]);
  assert.equal(u.giorni["2026-12-03"].push, 1);
  assert.equal(u.fino, "2026-12-05");
});

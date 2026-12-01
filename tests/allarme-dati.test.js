import test from "node:test";
import assert from "node:assert/strict";

const memoria = new Map();
globalThis.localStorage = {
  getItem: k => (memoria.has(k) ? memoria.get(k) : null),
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: k => memoria.delete(k),
};
const m = await import("../src/47-allarme-dati.js");

const ev = (id, label = "FU PRIMO") => ({ id, label });
const eventi = (...lista) => Object.fromEntries(lista.map(([dk, cid, e]) => [dk, { [cid]: [e] }]));

test("eventiScomparsi trova solo i turni che non ci sono piu' (uno spostamento non conta)", () => {
  const prima = eventi(["2026-12-01", "FU", ev("a")], ["2026-12-03", "FU", ev("b")]);
  const dopo = eventi(["2026-12-05", "FU", ev("a")]);
  assert.deepEqual(m.eventiScomparsi(prima, dopo).map(x => x.id), ["b"]);
  assert.deepEqual(m.eventiScomparsi(undefined, dopo), []);
});

test("motivo allarme: azione recente, contesto dichiarato o remoto = normale; silenzioso = allarme", () => {
  const scomparsi = [{ id: "a", dk: "2026-12-01", label: "x" }];
  const adesso = 1_000_000;
  assert.equal(m.motivoAllarmeRimozione({ scomparsi: [], adesso, ultimaInterazioneMs: 0 }), null);
  assert.equal(m.motivoAllarmeRimozione({ scomparsi, remoto: true, adesso, ultimaInterazioneMs: 0 }), null);
  assert.equal(m.motivoAllarmeRimozione({ scomparsi, contesto: "Eliminazione eventi importati", adesso, ultimaInterazioneMs: 0 }), null);
  assert.equal(m.motivoAllarmeRimozione({ scomparsi, adesso, ultimaInterazioneMs: adesso - 5000 }), null);
  assert.match(m.motivoAllarmeRimozione({ scomparsi, adesso, ultimaInterazioneMs: adesso - 60000 }), /senza nessuna azione/);
  assert.match(m.motivoAllarmeRimozione({ scomparsi, contesto: "Importazione turni", adesso, ultimaInterazioneMs: adesso - 1000 }), /importazione non deve mai togliere/i);
});

test("registro e controllo all'avvio: segnala i turni persi, non quelli aggiunti", () => {
  memoria.clear();
  const salvati = eventi(["2026-12-01", "FU", ev("a")], ["2026-12-03", "FU", ev("b")]);
  m.aggiornaRegistroEventi(salvati);
  memoria.set("turnipm_locale_v1", JSON.stringify({ events: eventi(["2026-12-01", "FU", ev("a")], ["2026-12-09", "FU", ev("nuovo")]) }));
  assert.deepEqual(m.controlloAvvio().map(x => x.id), ["b"]);
  memoria.set("turnipm_locale_v1", JSON.stringify({ events: salvati }));
  assert.deepEqual(m.controlloAvvio(), []);
});

test("allarmi: restano finche' non confermati e non si ripetono", () => {
  memoria.clear();
  const visti = [];
  const smetti = m.registraListenerAllarmiDati(l => visti.push(l.length));
  const sc = [{ id: "a", dk: "2026-12-01", label: "FU PRIMO" }];
  const a1 = m.registraAllarmeDati({ tipo: "scomparsi", motivo: "senza nessuna azione dell'utente", scomparsi: sc });
  assert.equal(m.registraAllarmeDati({ tipo: "scomparsi", scomparsi: sc }), null);
  assert.equal(m.leggiAllarmiDati().length, 1);
  assert.deepEqual(m.leggiAllarmiDati()[0].righe, ["2026-12-01 · FU PRIMO"]);
  m.confermaAllarmeDati(a1.id);
  assert.equal(m.leggiAllarmiDati().length, 0);
  assert.ok(visti.includes(1) && visti.at(-1) === 0);
  assert.equal(m.registraAllarmeDati({ tipo: "scomparsi", scomparsi: sc }), null);
  assert.ok(m.registraAllarmeDati({ tipo: "scomparsi", scomparsi: [{ id: "b", dk: "2026-12-03", label: "FU" }] }));
  smetti();
});

test("turni solo nel salvataggio e non in memoria = invisibili", () => {
  const salvati = eventi(["2026-12-01", "FU", ev("a")], ["2026-12-03", "FU", ev("b")]);
  const memoriaApp = eventi(["2026-12-03", "FU", ev("b")]);
  assert.deepEqual(m.eventiSoloNelSalvato(memoriaApp, salvati).map(x => x.id), ["a"]);
});

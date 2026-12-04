import test from "node:test";
import assert from "node:assert/strict";
import { abbinaPianoIncentivanteRiposi, chiaveOccorrenza } from "../src/43-collegamenti-pi.js";

const pi = (id, dateKey) => ({ id, dateKey });
const occ = (r, dateKey, id) => r.perOccorrenza[chiaveOccorrenza(dateKey, id)];

test("regola invariata: il 1° riposo con la 1ª domenica, il 2° con la 2ª", () => {
  const r = abbinaPianoIncentivanteRiposi(
    [pi("a", "2026-10-18"), pi("b", "2026-10-25"), pi("c", "2026-11-01")],
    [pi("r1", "2026-11-10"), pi("r2", "2026-11-11")],
  );
  assert.equal(occ(r, "2026-10-18", "a").collegatoDateKey, "2026-11-10");
  assert.equal(occ(r, "2026-10-25", "b").collegatoDateKey, "2026-11-11");
  assert.equal(occ(r, "2026-11-01", "c").collegatoDateKey, null);
  assert.equal(occ(r, "2026-11-10", "r1").collegatoDateKey, "2026-10-18");
  assert.equal(occ(r, "2026-11-11", "r2").collegatoDateKey, "2026-10-25");
});

test("un riposo e' collegato a UNA sola domenica e viceversa (collegamenti reciproci)", () => {
  const r = abbinaPianoIncentivanteRiposi(
    [pi("a", "2026-10-18"), pi("b", "2026-10-25"), pi("c", "2026-11-22")],
    [pi("r1", "2026-11-11"), pi("r2", "2026-11-13"), pi("r3", "2026-11-14")],
  );
  const usati = new Set();
  for (const d of ["2026-10-18", "2026-10-25", "2026-11-22"]) {
    const id = { "2026-10-18": "a", "2026-10-25": "b", "2026-11-22": "c" }[d];
    const rip = occ(r, d, id).collegatoDateKey;
    assert.ok(rip && !usati.has(rip), "riposo gia' usato: " + rip);
    usati.add(rip);
  }
});

test("due domeniche con lo stesso id non condividono piu' lo stesso riposo", () => {
  // Caso reale: 18/10 e 25/10 con lo stesso id "X" mostravano entrambe lo stesso riposo.
  const r = abbinaPianoIncentivanteRiposi(
    [pi("X", "2026-10-18"), pi("X", "2026-10-25")],
    [pi("r1", "2026-11-11"), pi("r2", "2026-11-13")],
  );
  assert.equal(occ(r, "2026-10-18", "X").collegatoDateKey, "2026-11-11");
  assert.equal(occ(r, "2026-10-25", "X").collegatoDateKey, "2026-11-13");
  assert.deepEqual(r.duplicati, { X: ["2026-10-18", "2026-10-25"] });
});

test("lo stesso evento visto da piu' calendari (stessa data e id) conta una volta sola", () => {
  const r = abbinaPianoIncentivanteRiposi(
    [pi("a", "2026-10-18"), pi("a", "2026-10-18")],
    [pi("r1", "2026-11-11")],
  );
  assert.equal(Object.keys(r.duplicati).length, 0);
  assert.equal(occ(r, "2026-10-18", "a").collegatoDateKey, "2026-11-11");
});

test("senza domeniche o senza riposi non si rompe niente", () => {
  const r = abbinaPianoIncentivanteRiposi([], [pi("r1", "2026-11-11")]);
  assert.equal(occ(r, "2026-11-11", "r1").collegatoDateKey, null);
  assert.deepEqual(abbinaPianoIncentivanteRiposi(undefined, undefined).perEvento, {});
});

test("perEvento (per id) resta disponibile con la prima occorrenza", () => {
  const r = abbinaPianoIncentivanteRiposi([pi("a", "2026-10-18")], [pi("r1", "2026-11-11")]);
  assert.equal(r.perEvento.a.collegatoDateKey, "2026-11-11");
  assert.equal(r.perEvento.r1.collegatoDateKey, "2026-10-18");
});

import { scegliUnoPerGiorno, abbinaConRegolaGiorno } from "../src/43-collegamenti-pi.js";

const ev = (id, dateKey, calId) => ({ id, dateKey, calId });
const ctxBase = { calPrincipaleId: "T", giorniConTurno: new Set(), ordineCal: new Map([["T", 0], ["FU", 1], ["PR", 2]]) };

test("caso reale: P RC PI in PR e PI RC in TURNI lo stesso giorno scalano UNA sola domenica", () => {
  const dom = [ev("d1", "2026-10-18", "T"), ev("d2", "2026-10-25", "T"), ev("d3", "2026-11-01", "T"), ev("d4", "2026-11-22", "T")];
  const rc = [
    ev("a", "2026-11-11", "T"), ev("p1", "2026-11-11", "PR"),
    ev("b", "2026-11-13", "T"), ev("p2", "2026-11-13", "PR"),
    ev("c", "2026-12-04", "T"),
  ];
  const r = abbinaConRegolaGiorno(dom, rc, ctxBase);
  assert.equal(occ(r, "2026-11-11", "a").collegatoDateKey, "2026-10-18");
  assert.equal(occ(r, "2026-11-13", "b").collegatoDateKey, "2026-10-25");
  assert.equal(occ(r, "2026-12-04", "c").collegatoDateKey, "2026-11-01");
  assert.equal(occ(r, "2026-11-11", "p1").escluso, true);
  assert.equal(occ(r, "2026-11-13", "p2").escluso, true);
});

test("TURNI vuoto: vale il riposo programmato in PR (figurativo)", () => {
  const r = abbinaConRegolaGiorno([ev("d1", "2026-10-18", "T")], [ev("p", "2026-11-11", "PR")], ctxBase);
  assert.equal(occ(r, "2026-11-11", "p").collegatoDateKey, "2026-10-18");
  assert.equal(occ(r, "2026-11-11", "p").programmato, true);
});

test("TURNI ha un altro turno vero: il riposo programmato in PR non scala niente", () => {
  const ctx = { ...ctxBase, giorniConTurno: new Set(["2026-11-11"]) };
  const r = abbinaConRegolaGiorno([ev("d1", "2026-10-18", "T")], [ev("p", "2026-11-11", "PR")], ctx);
  assert.equal(occ(r, "2026-11-11", "p").escluso, true);
  assert.equal(occ(r, "2026-10-18", "d1").collegatoDateKey, null);
});

test("al massimo un riposo al giorno anche fra calendari non principali", () => {
  const s = scegliUnoPerGiorno([ev("x", "2026-11-11", "PR"), ev("y", "2026-11-11", "FU")], ctxBase);
  assert.equal(s.contati.length, 1);
  assert.equal(s.contati[0].id, "y");
  assert.equal(s.esclusi.length, 1);
});

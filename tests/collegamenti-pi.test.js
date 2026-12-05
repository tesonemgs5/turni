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

// ── Scadenza del riposo PI: 2 mesi dopo la domenica ─────────────────────────
import { scadenzaRiposoPI, giorniAllaScadenza, riposiPIDaUsare } from "../src/43-collegamenti-pi.js";

test("scadenza = data della domenica + 2 mesi (il giorno si accorcia a fine mese)", () => {
  assert.equal(scadenzaRiposoPI("2026-12-06"), "2027-02-06");
  assert.equal(scadenzaRiposoPI("2026-10-18"), "2026-12-18");
  assert.equal(scadenzaRiposoPI("2026-12-27"), "2027-02-27");
  assert.equal(scadenzaRiposoPI("2026-12-31"), "2027-02-28");
  assert.equal(scadenzaRiposoPI("2027-12-31"), "2028-02-29");
  assert.equal(scadenzaRiposoPI("non-una-data"), null);
});

test("giorni alla scadenza: 0 il giorno stesso, negativi dopo", () => {
  assert.equal(giorniAllaScadenza("2027-02-06", "2027-02-06"), 0);
  assert.equal(giorniAllaScadenza("2027-02-06", "2027-01-27"), 10);
  assert.equal(giorniAllaScadenza("2027-02-06", "2027-02-07"), -1);
});

test("un riposo preso entro la scadenza scala la domenica (ultimo giorno incluso)", () => {
  const r = abbinaPianoIncentivanteRiposi([pi("a", "2026-10-18")], [pi("r1", "2026-12-18")], { oggi: "2026-12-20" });
  assert.equal(occ(r, "2026-10-18", "a").collegatoDateKey, "2026-12-18");
  assert.equal(occ(r, "2026-10-18", "a").stato, "usato");
});

test("un riposo preso dopo la scadenza non scala quel credito: passa al successivo valido", () => {
  const r = abbinaPianoIncentivanteRiposi(
    [pi("a", "2026-10-04"), pi("b", "2026-11-29")],
    [pi("r1", "2026-12-10")], // a scade il 04/12, b scade il 29/01
    { oggi: "2026-12-11" },
  );
  assert.equal(occ(r, "2026-10-04", "a").collegatoDateKey, null);
  assert.equal(occ(r, "2026-10-04", "a").stato, "perso");
  assert.equal(occ(r, "2026-11-29", "b").collegatoDateKey, "2026-12-10");
  assert.equal(occ(r, "2026-12-10", "r1").collegatoDateKey, "2026-11-29");
});

test("stato dei crediti non usati: da usare / perso, con giorni rimasti", () => {
  const r = abbinaPianoIncentivanteRiposi(
    [pi("a", "2026-09-27"), pi("b", "2026-12-06")], [], { oggi: "2026-12-05" },
  );
  const a = occ(r, "2026-09-27", "a"), b = occ(r, "2026-12-06", "b");
  assert.equal(a.scade, "2026-11-27");
  assert.equal(a.stato, "perso");
  assert.equal(b.scade, "2027-02-06");
  assert.equal(b.stato, "da_usare");
  assert.equal(b.giorniRimasti, 63);
});

test("riepilogo: solo i riposi ancora da usare, dal piu' vicino alla scadenza", () => {
  const ctx = { calPrincipaleId: "c1", giorniConTurno: new Set(), ordineCal: new Map([["c1", 0]]), oggi: "2026-12-05" };
  const r = abbinaConRegolaGiorno(
    [
      { id: "b", dateKey: "2026-12-06", calId: "c1" },
      { id: "a", dateKey: "2026-10-25", calId: "c1" },
      { id: "x", dateKey: "2026-09-27", calId: "c1" }, // gia' perso
    ],
    [],
    ctx,
  );
  const lista = riposiPIDaUsare(r.perOccorrenza);
  assert.deepEqual(lista.map((x) => x.dateKey), ["2026-10-25", "2026-12-06"]);
  assert.equal(lista[0].scade, "2026-12-25");
  assert.equal(lista[0].giorniRimasti, 20);
});

test("riepilogo: i riposi persi, dal piu' recente", async () => {
  const { riposiPIPersi } = await import("../src/43-collegamenti-pi.js");
  const ctx = { calPrincipaleId: "c1", giorniConTurno: new Set(), ordineCal: new Map([["c1", 0]]), oggi: "2026-12-05" };
  const r = abbinaConRegolaGiorno([
    { id: "x", dateKey: "2026-09-27", calId: "c1" }, { id: "y", dateKey: "2026-10-04", calId: "c1" }, { id: "b", dateKey: "2026-12-06", calId: "c1" },
  ], [], ctx);
  assert.deepEqual(riposiPIPersi(r.perOccorrenza).map((x) => x.dateKey), ["2026-10-04", "2026-09-27"]);
});

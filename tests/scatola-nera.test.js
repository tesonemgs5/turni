import test from "node:test";
import assert from "node:assert/strict";
const m = await import("../src/51-scatola-nera.js");

const nodo = (tag, props = {}, parent = null) => ({ tagName: tag, parentElement: parent, textContent: props.testo || "", isContentEditable: !!props.edit,
  getAttribute: k => (props.attr || {})[k] ?? null });
const senzaStile = () => ({ cursor: "auto" });

test("tocco: nome del pulsante, mai coordinate; campi di testo mai letti", () => {
  const bottone = nodo("BUTTON", { testo: "  Elimina   tutto  " });
  const dentro = nodo("SPAN", { testo: "Elimina tutto" }, bottone);
  assert.equal(m.descriviTocco(dentro, { stile: senzaStile }), "Elimina tutto");
  assert.equal(m.descriviTocco(nodo("INPUT", { testo: "password segreta" }), { stile: senzaStile }), "(campo di testo)");
  assert.equal(m.descriviTocco(nodo("DIV", { edit: true, testo: "scrivo qui" }), { stile: senzaStile }), "(campo di testo)");
  assert.equal(m.descriviTocco(nodo("DIV", { testo: "testo semplice" }), { stile: senzaStile }), null);
  const cella = nodo("DIV", { testo: "x".repeat(80) });
  assert.equal(m.descriviTocco(cella, { stile: () => ({ cursor: "pointer" }) }).length, 24);
  assert.equal(m.descriviTocco(nodo("DIV", { attr: { role: "button", "aria-label": "Mese" }, testo: "ignorato" }), { stile: senzaStile }), "Mese");
});

test("tipo di avvio: refresh, apertura normale, sessione", () => {
  assert.match(m.tipoAvvio({ type: "reload" }, true), /refresh.*stessa sessione/);
  assert.match(m.tipoAvvio({ type: "navigate" }, false), /apertura normale.*NUOVA sessione/);
  assert.match(m.tipoAvvio(null), /sconosciuto/);
});

test("le tracce si scrivono tutte insieme", () => {
  const scritte = [];
  // senza window: avviaScatolaNera imposta lo scrittore e basta
  m.avviaScatolaNera({ scrivi: v => scritte.push(v) });
  m.traccia("Tocco", "OK"); m.traccia("Pagina", "Calendario");
  assert.equal(m.svuotaTracce(), 2);
  assert.equal(scritte.length, 1);
  assert.deepEqual(scritte[0].map(x => x.categoria), ["Tocco", "Pagina"]);
  assert.equal(m.svuotaTracce(), 0);
});

test("ordine locale→Supabase: scrittura senza locale e cancellazione prima del locale sono violazioni", () => {
  const locali = new Set(["a", "b"]);
  const ops = [
    { tipo: "upsert", table: "events", payload: { id: "a" } },       // ok: c'e' in locale
    { tipo: "upsert", table: "events", payload: { id: "z" } },       // violazione: non in locale
    { tipo: "delete", table: "events", match: { id: "b" } },         // violazione: ancora in locale
    { tipo: "delete", table: "events", match: { id: "gone" } },      // ok: gia' tolto in locale
    { tipo: "upsert", table: "models", payload: { id: "m" } },       // altra tabella: ignorata
  ];
  assert.deepEqual(m.violazioniOrdineLocale(ops, locali).map(v => `${v.tipo}:${v.id}`), ["upsert:z", "delete:b"]);
});

test("ordine locale→Supabase: una modifica seguita dalla cancellazione dello stesso turno non e' una violazione", () => {
  const ops = [
    { tipo: "update", table: "events", match: { id: "x" }, payload: { label: "A" } },
    { tipo: "delete", table: "events", match: { id: "x" } },
  ];
  assert.deepEqual(m.violazioniOrdineLocale(ops, new Set()), []);
});

test("tocco perso: solo se dito fermo, nessun click e nessun annullamento", () => {
  assert.equal(m.toccoPerso({ spostamento: 2 }), true);
  assert.equal(m.toccoPerso({ spostamento: 2, clickArrivato: true }), false);
  assert.equal(m.toccoPerso({ spostamento: 40 }), false);       // scorrimento
  assert.equal(m.toccoPerso({ spostamento: 0, annullato: true }), false); // il sistema ha preso il gesto
});

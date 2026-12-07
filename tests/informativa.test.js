import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sezioniInformativa, testoInformativa, markdownInformativa, VERSIONE_INFORMATIVA, FORNITORE_NOME, FORNITORE_CONTATTO } from "../src/63-informativa.js";

const leggi = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf-8");

test("l'informativa copre i punti essenziali", () => {
  const t = testoInformativa().toLowerCase();
  for (const parola of ["solo sul tuo telefono", "non invia", "github", "indirizzo ip", "garante", "senza garanzie", "indicativi", "avviso rosso", "backup", "registro rete"]) {
    assert.ok(t.includes(parola), "manca: " + parola);
  }
});

test("nessun segnaposto lasciato nel testo e versione in formato data", () => {
  assert.doesNotMatch(testoInformativa(), /\[|\]|TODO|XXX/);
  assert.match(VERSIONE_INFORMATIVA, /^\d{4}-\d{2}-\d{2}$/);
});

test("nome e contatto compaiono se compilati, altrimenti testo generico", () => {
  const con = testoInformativa("Mario Rossi", "mario@example.com");
  assert.match(con, /Mario Rossi/); assert.match(con, /mario@example\.com/);
  assert.match(testoInformativa("", ""), /chi ti ha fornito l'app/);
  assert.equal(typeof FORNITORE_NOME, "string"); assert.equal(typeof FORNITORE_CONTATTO, "string");
});

test("il file pubblico INFORMATIVA-PRIVACY-LOCALE.md e' identico al testo dell'app", () => {
  assert.equal(leggi("INFORMATIVA-PRIVACY-LOCALE.md"), markdownInformativa());
});

test("l'informativa e' la prima schermata dell'app locale, prima dell'attivazione", () => {
  const main = leggi("src/09-main.jsx");
  assert.match(main, /<GateInformativa><GateAttivazione>/);
  assert.match(leggi("src/02-Modelli.jsx"), /<InformativaPrivacy T=\{T\}\/>/);
  assert.ok(sezioniInformativa().length >= 8);
});

test("INFORMATIVA: dice come disattivare gli aggiornamenti e indica l'email di contatto (senza telefono)", () => {
  const t = testoInformativa();
  assert.match(t, /disattivare gli aggiornamenti automatici/);
  assert.match(t, /«Solo manuale»/);
  assert.match(t, /Controlla aggiornamenti ora/);
  assert.equal(FORNITORE_CONTATTO, "infoesuggerimenti@gmail.com");
  assert.match(t, /Per domande scrivi a infoesuggerimenti@gmail\.com\./);
  assert.doesNotMatch(t, /\+?\d[\d\s]{8,}\d/); // nessun numero di telefono
});

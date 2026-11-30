import test from "node:test";
import assert from "node:assert/strict";
import {
  estraiBackupModello,
  estraiBackupResto,
  normalizzaBackupCompleto,
} from "../src/46-ripristino-backup.js";

const backupCompleto = () => ({
  calendars: [],
  events: [],
  modelli: [],
  rotazioni: [],
  colori: [],
  gruppi_modelli: [],
  autocomplete_valori: [],
  user_settings: {},
});

test("valida il formato completo e rifiuta i backup parziali", () => {
  assert.deepEqual(normalizzaBackupCompleto(JSON.stringify(backupCompleto())), backupCompleto());
  assert.throws(() => normalizzaBackupCompleto({ ...backupCompleto(), events: null }), /events/);
});

test("valida che i dati di un backup per modello corrispondano alla selezione", () => {
  const backup = { modello: { id: "m1" }, eventi: [] };
  assert.deepEqual(estraiBackupModello(backup, "m1"), backup);
  assert.throws(() => estraiBackupModello(backup, "m2"), /non corrisponde/);
});

test("estrae solo le parti del backup resto effettivamente richieste", () => {
  const backup = { data: { impostazioni: {}, eventi: [], gruppi: [] } };
  assert.deepEqual(estraiBackupResto(backup, ["eventi"]), {
    impostazioni: {},
    eventi: [],
    gruppi: [],
  });
  assert.throws(() => estraiBackupResto({ data: {} }, ["gruppi"]), /gruppi/);
});

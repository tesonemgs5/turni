import test from "node:test";
import assert from "node:assert/strict";
import { categoriaLog, voceInFiltro, iconaLog, FILTRI_LOG } from "../src/52-categorie-log.js";

const op = (contesto, extra = {}) => ({ tipo: "operazione", contesto, origine: "locale", ...extra });

test("le voci della scatola nera non finiscono in Salvataggi/Operazioni", () => {
  assert.equal(categoriaLog(op("Traccia · Tocco", { chiave: "traccia|Tocco|1" })), "tocchi");
  assert.equal(categoriaLog(op("Traccia · Pagina", { chiave: "traccia|Pagina|1" })), "pagine");
  assert.equal(categoriaLog(op("Traccia · Finestra")), "pagine");
  assert.equal(categoriaLog(op("Traccia · Ciclo di vita")), "ciclo");
  assert.equal(categoriaLog(op("Traccia · Connessione")), "ciclo");
  assert.equal(categoriaLog(op("Traccia · Cache")), "ciclo");
  assert.equal(categoriaLog(op("Traccia · Percorso dati")), "percorso");
  assert.equal(categoriaLog(op("Traccia · Cancellazione")), "percorso");
  assert.equal(categoriaLog(op("Stato dati: apertura app")), "stato");
  assert.equal(categoriaLog(op("🚨 ALLARME DATI (scomparsi)")), "allarmi");
  assert.equal(categoriaLog(op("🚨 Supabase ha scritto su un dispositivo in modalità modifica")), "allarmi");
});

test("categorie esistenti invariate", () => {
  assert.equal(categoriaLog(op("Salvataggio locale")), "salvataggi");
  assert.equal(categoriaLog(op("Importazione turni", { chiave: "Importazione|x" })), "salvataggi");
  assert.equal(categoriaLog(op("Importazione turni", { origine: "remoto" })), "operazioni");
  assert.equal(categoriaLog(op("Widget schermata Home")), "widget");
  assert.equal(categoriaLog(op("Report modelli")), "report");
  assert.equal(categoriaLog({ tipo: "errore", contesto: "Importazione" }), "errori");
  assert.equal(categoriaLog({ tipo: "controllo", contesto: "Controllo Supabase" }), "supabase");
});

test("filtro Errori include allarmi e voci con esito Errore; gli altri filtri sono esclusivi", () => {
  const allarme = op("🚨 ALLARME DATI (avvio)");
  const impErr = op("Import foto (Tesseract)", { esito: "Errore", chiave: "a|b" });
  const tocco = op("Traccia · Tocco");
  assert.ok(voceInFiltro(allarme, "errori") && voceInFiltro(allarme, "allarmi"));
  assert.ok(voceInFiltro(impErr, "errori"));
  assert.ok(!voceInFiltro(tocco, "errori") && !voceInFiltro(tocco, "salvataggi") && !voceInFiltro(tocco, "operazioni"));
  assert.ok(voceInFiltro(tocco, "tocchi") && voceInFiltro(tocco, "tutto"));
  assert.equal(iconaLog("tocchi", true), "👆 ");
  assert.equal(iconaLog("operazioni", true), "💾 ");
  assert.ok(FILTRI_LOG.length >= 12);
});

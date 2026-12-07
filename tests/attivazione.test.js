import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { idDispositivo, verificaCodice, FORMATO_ID, CHIAVE_PUBBLICA_ATTIVAZIONE, messaggioAttivazione } from "../src/61-attivazione.js";
import { createPrivateKey, sign } from "node:crypto";
import { estraiId } from "../tool/attiva-locale.mjs";

// Chiavi di prova (NON quelle vere): la chiave privata vera non e' in nessun file.
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const pubProva = Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url").toString("base64");
const firma = (id, scadenza, chiave = privateKey) => `${scadenza}.${sign(null, Buffer.from(messaggioAttivazione(id, scadenza)), chiave).toString("base64url")}`;
const ID = idDispositivo("android-id-di-prova");
const OGGI = "2026-12-07";

test("ID telefono: formato fisso, stabile, diverso per telefoni diversi", () => {
  assert.match(ID, FORMATO_ID);
  assert.equal(idDispositivo("android-id-di-prova"), ID);
  assert.notEqual(idDispositivo("altro-telefono"), ID);
});

test("codice valido per il telefono giusto: senza scadenza e con scadenza", () => {
  assert.deepEqual(verificaCodice(firma(ID, "0"), ID, OGGI, pubProva), { valido: true, motivo: "ok", scadenza: "0" });
  assert.equal(verificaCodice(firma(ID, "2027-01-31"), ID, OGGI, pubProva).valido, true);
  assert.equal(verificaCodice(firma(ID, "2026-12-07"), ID, OGGI, pubProva).valido, true); // ultimo giorno incluso
});

test("NON CONDIVISIBILE: lo stesso codice su un altro telefono non vale", () => {
  const altro = idDispositivo("telefono-di-un-amico");
  assert.equal(verificaCodice(firma(ID, "0"), altro, OGGI, pubProva).motivo, "firma");
});

test("codice scaduto, manomesso, di un'altra chiave o malformato: rifiutato", () => {
  assert.equal(verificaCodice(firma(ID, "2026-12-06"), ID, OGGI, pubProva).motivo, "scaduto");
  const c = firma(ID, "2026-12-07");
  assert.equal(verificaCodice(c.replace("2026-12-07", "2099-12-31"), ID, OGGI, pubProva).motivo, "firma"); // scadenza allungata a mano
  const altraChiave = generateKeyPairSync("ed25519").privateKey;
  assert.equal(verificaCodice(firma(ID, "0", altraChiave), ID, OGGI, pubProva).motivo, "firma");
  assert.equal(verificaCodice("", ID, OGGI, pubProva).motivo, "assente");
  assert.equal(verificaCodice("abc", ID, OGGI, pubProva).motivo, "formato");
  assert.equal(verificaCodice("0.corto", ID, OGGI, pubProva).motivo, "formato");
});

test("il codice si puo' incollare con spazi e a capo", () => {
  const c = firma(ID, "0");
  assert.equal(verificaCodice("  " + c.slice(0, 40) + "\n" + c.slice(40) + " ", ID, OGGI, pubProva).valido, true);
});

test("la chiave pubblica incorporata e' una chiave Ed25519 di 32 byte", () => {
  assert.equal(Buffer.from(CHIAVE_PUBBLICA_ATTIVAZIONE, "base64").length, 32);
});

test("SICUREZZA: nessuna chiave privata nel repository; l'app locale e' bloccata dall'attivazione", () => {
  const radice = new URL("../", import.meta.url).pathname;
  const marcatore = ["BEGIN", "PRIVATE", "KEY"].join(" ");
  const visita = (dir) => readdirSync(dir).flatMap((n) => {
    if (["node_modules", ".git", "dist", "release-builds"].includes(n)) return [];
    const p = dir + "/" + n;
    return statSync(p).isDirectory() ? visita(p) : (/\.(js|mjs|jsx|ts|md|yml|json|py|java)$/.test(n) ? [p] : []);
  });
  for (const cartella of ["src", "tool", ".github", "tests"]) {
    for (const f of visita(radice + cartella)) assert.ok(!readFileSync(f, "utf-8").includes(marcatore), "chiave privata in " + f);
  }
  assert.match(readFileSync(radice + "src/09-main.jsx", "utf-8"), /<GateAttivazione>/);
  assert.match(readFileSync(radice + ".github/workflows/attiva-dispositivo-locale.yml", "utf-8"), /secrets\.ATTIVAZIONE_CHIAVE_PRIVATA/);
});

test("dal messaggio ricevuto si ricava l'ID da solo", () => {
  assert.equal(estraiId("Richiesta di attivazione di Turni Locale. ID del mio telefono: 1a2b-3c4d-5e6f"), "1A2B-3C4D-5E6F");
  assert.equal(estraiId("  1A2B-3C4D-5E6F "), "1A2B-3C4D-5E6F");
});

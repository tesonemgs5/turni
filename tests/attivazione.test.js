import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { idDispositivo, verificaPassword, messaggioPassword, statoAttivazione, scadenzaAttivazione, segnaTokenUsato, CHIAVE_PUBBLICA_ATTIVAZIONE } from "../src/61-attivazione.js";
import { generaTokenApk } from "../tool/attiva-locale.mjs";
import { tabellaStato } from "../tool/stato-apk.mjs";

// Chiavi di prova (NON quelle vere): la chiave privata vera non e' in nessun file.
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const pubProva = Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url").toString("base64");
const ORA = Date.UTC(2026, 11, 7, 12, 0, 0);
const NONCE = "a1b2c3d4e5f60718";
const crea = (fineMin, giorni = 0, nonce = NONCE, chiave = privateKey) =>
  `${fineMin}.${giorni}.${nonce}.${sign(null, Buffer.from(messaggioPassword(fineMin, giorni, nonce)), chiave).toString("base64url")}`;
const fineTra = (minuti) => Math.floor(ORA / 60000) + minuti;

test("password valida dentro la finestra", () => {
  const v = verificaPassword(crea(fineTra(20)), ORA, [], pubProva);
  assert.deepEqual(v, { valido: true, motivo: "ok", nonce: NONCE, giorni: 0 });
  assert.equal(verificaPassword(crea(fineTra(0)), ORA, [], pubProva).valido, true); // ultimo minuto incluso
});

test("MONOUSO: scaduta la finestra non vale piu', su nessun telefono", () => {
  const p = crea(fineTra(20));
  assert.equal(verificaPassword(p, ORA + 21 * 60000, [], pubProva).motivo, "finestra_scaduta");
});

test("MONOUSO: dopo l'uso quel numero risulta usato e non si puo' riusare", () => {
  const p = crea(fineTra(20));
  assert.equal(verificaPassword(p, ORA, [NONCE], pubProva).motivo, "gia_usata");
  assert.equal(verificaPassword(p, ORA, ["altro"], pubProva).valido, true);
});

test("password manomessa o di un'altra chiave: rifiutata", () => {
  const p = crea(fineTra(20));
  const lunga = p.replace(`${fineTra(20)}.`, `${fineTra(99999)}.`);          // finestra allungata a mano
  assert.equal(verificaPassword(lunga, ORA + 3600000, [], pubProva).motivo, "firma");
  assert.equal(verificaPassword(p.replace(".0.", ".9999."), ORA, [], pubProva).motivo, "firma"); // durata cambiata
  const altra = generateKeyPairSync("ed25519").privateKey;
  assert.equal(verificaPassword(crea(fineTra(20), 0, NONCE, altra), ORA, [], pubProva).motivo, "firma");
  assert.equal(verificaPassword("", ORA, [], pubProva).motivo, "assente");
  assert.equal(verificaPassword("abc", ORA, [], pubProva).motivo, "formato");
  assert.equal(verificaPassword(`${fineTra(20)}.0.${NONCE}.corta`, ORA, [], pubProva).motivo, "formato");
});

test("la password si puo' incollare con spazi e a capo", () => {
  const p = crea(fineTra(20));
  assert.equal(verificaPassword("  " + p.slice(0, 50) + "\n" + p.slice(50) + " ", ORA, [], pubProva).valido, true);
});

test("durata dell'attivazione: 0 = mai; N giorni = scadenza", () => {
  assert.equal(scadenzaAttivazione(0), "0");
  assert.equal(scadenzaAttivazione(30, new Date(2026, 11, 7)), "2027-01-06");
  assert.equal(verificaPassword(crea(fineTra(20), 30), ORA, [], pubProva).giorni, 30);
});

test("NON CONDIVISIBILE: l'attivazione e' legata al telefono; dati copiati altrove non partono", () => {
  const io = idDispositivo("android-id-mio"), altro = idDispositivo("android-id-di-un-amico");
  const record = { nonce: NONCE, id: io, scade: "0" };
  assert.deepEqual(statoAttivazione(record, io, "2026-12-07"), { attivo: true, motivo: "ok", scade: "0" });
  assert.equal(statoAttivazione(record, altro, "2026-12-07").motivo, "altro_telefono");
  assert.equal(statoAttivazione(null, io, "2026-12-07").motivo, "assente");
});

test("attivazione a tempo: ultimo giorno incluso, poi scaduta", () => {
  const id = idDispositivo("x");
  const r = { nonce: NONCE, id, scade: "2026-12-31" };
  assert.equal(statoAttivazione(r, id, "2026-12-31").attivo, true);
  assert.equal(statoAttivazione(r, id, "2027-01-01").motivo, "scaduta");
});

test("impronta del telefono: formato fisso, stabile, diversa per telefoni diversi", () => {
  const a = idDispositivo("uno");
  assert.match(a, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.equal(idDispositivo("uno"), a);
  assert.notEqual(idDispositivo("due"), a);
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
  assert.match(readFileSync(radice + ".github/workflows/password-attivazione-locale.yml", "utf-8"), /secrets\.ATTIVAZIONE_CHIAVE_PRIVATA/);
});

test("token dell'APK: finestra 0 = nessuna scadenza di tempo, vale finche' non e' usato", () => {
  const t = crea(0, 0, "1111222233334444");
  assert.equal(verificaPassword(t, ORA, [], pubProva).valido, true);
  assert.equal(verificaPassword(t, ORA + 400 * 86400000, [], pubProva).valido, true);   // anche un anno dopo
  assert.equal(verificaPassword(t, ORA, ["1111222233334444"], pubProva).motivo, "gia_usata");
});

test("server di verifica: primo uso = nuovo; secondo = gia' usato; guasti = errore", async () => {
  const reg = { url: "https://x.example", chiave: "k" };
  const chiamate = [];
  const finto = (risposta) => async (url, init) => { chiamate.push({ url, init }); return risposta; };
  assert.equal(await segnaTokenUsato(NONCE, reg, finto({ ok: true, json: async () => true })), "nuovo");
  assert.equal(await segnaTokenUsato(NONCE, reg, finto({ ok: true, json: async () => false })), "gia_usato");
  assert.equal(await segnaTokenUsato(NONCE, reg, finto({ ok: false, json: async () => true })), "errore");
  assert.equal(await segnaTokenUsato(NONCE, reg, finto({ ok: true, json: async () => "boh" })), "errore");
  assert.equal(await segnaTokenUsato(NONCE, reg, async () => { throw new Error("rete"); }), "errore");
  assert.equal(await segnaTokenUsato(NONCE, null), "errore");
  // al server arriva SOLO il numero casuale
  assert.equal(chiamate[0].url, "https://x.example/rest/v1/rpc/usa_token");
  assert.equal(chiamate[0].init.method, "POST");
  assert.deepEqual(JSON.parse(chiamate[0].init.body), { p_nonce: NONCE });
});

test("token APK: con una chiave diversa da quella dell'app non si puo' generare", () => {
  const altra = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" });
  assert.throws(() => generaTokenApk(altra, 0), /non corrisponde/);
});

test("tabella APK autorizzati: disponibile / usato", () => {
  const registro = [{ n: 7, nonce: "aaaaaaaaaaaaaaaa", creato: "2026-12-07T10:00:00Z", giorni: 0 }, { n: 8, nonce: "bbbbbbbbbbbbbbbb", creato: "2026-12-07T11:30:00Z", giorni: 30 }];
  const t = tabellaStato(registro, [{ nonce: "bbbbbbbbbbbbbbbb", usato_il: "2026-12-07T12:15:00+00:00" }]);
  assert.match(t, /\| 7 \| `aaaaaaaa` .* senza scadenza \| disponibile \|/);
  assert.match(t, /\| 8 \| `bbbbbbbb` .* 30 giorni \| \*\*usato\*\* il 2026-12-07 12:15 \|/);
  assert.match(tabellaStato([], []), /nessun APK creato/);
});

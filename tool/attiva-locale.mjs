// Genera il codice di attivazione di «Turni Locale» per un telefono.
//   ATTIVAZIONE_CHIAVE_PRIVATA="$(cat chiave.pem)" node tool/attiva-locale.mjs 1A2B-3C4D-5E6F [giorni]
// giorni = validita' (0 o omesso = senza scadenza). In GitHub si usa il workflow «Attiva dispositivo Locale»,
// che legge la chiave dal segreto del repository.
import { createPrivateKey, sign } from "node:crypto";
import { messaggioAttivazione, verificaCodice, FORMATO_ID } from "../src/61-attivazione.js";

const giornoLocale = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Accetta anche tutto il messaggio ricevuto («Richiesta di attivazione… ID: 1A2B-3C4D-5E6F»): ne ricava l'ID.
export function estraiId(testo) {
  const m = String(testo || "").toUpperCase().match(/[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}/);
  return m ? m[0] : String(testo || "").trim().toUpperCase();
}

export function generaCodice(privataPem, id, giorni = 0, adesso = new Date()) {
  if (!FORMATO_ID.test(id)) throw new Error("ID non valido: deve essere come 1A2B-3C4D-5E6F");
  const n = Number(giorni) || 0;
  if (n < 0 || !Number.isInteger(n)) throw new Error("Giorni non validi");
  let scadenza = "0";
  if (n > 0) { const d = new Date(adesso); d.setDate(d.getDate() + n); scadenza = giornoLocale(d); }
  const firma = sign(null, Buffer.from(messaggioAttivazione(id, scadenza)), createPrivateKey(privataPem)).toString("base64url");
  const codice = `${scadenza}.${firma}`;
  // Controllo di sicurezza: il codice deve risultare valido con la chiave pubblica incorporata nell'app.
  const v = verificaCodice(codice, id, giornoLocale(adesso));
  if (!v.valido) throw new Error("La chiave privata non corrisponde alla chiave pubblica dell'app");
  return codice;
}

if (process.argv[1] && process.argv[1].endsWith("attiva-locale.mjs")) {
  try {
    const pem = process.env.ATTIVAZIONE_CHIAVE_PRIVATA;
    if (!pem) throw new Error("Manca ATTIVAZIONE_CHIAVE_PRIVATA");
    console.log(generaCodice(pem, estraiId(process.argv[2]), process.argv[3] || 0));
  } catch (e) { console.error("Errore: " + e.message); process.exit(1); }
}

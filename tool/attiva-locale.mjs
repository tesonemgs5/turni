// Genera un TOKEN MONOUSO di attivazione per «Turni Locale» (nessun ID da conoscere).
//   ATTIVAZIONE_CHIAVE_PRIVATA="$(cat chiave.pem)" node tool/attiva-locale.mjs [minuti] [giorni]   -> password a tempo
//   ATTIVAZIONE_CHIAVE_PRIVATA="$(cat chiave.pem)" node tool/attiva-locale.mjs --apk [giorni]      -> token per un APK
// minuti = per quanto tempo la password si puo' usare (predefinito 20); giorni = durata dell'attivazione
// dopo l'uso (0 o omesso = senza scadenza). In GitHub: workflow «Password attivazione Locale» e «APK autorizzato Locale».
import { createPrivateKey, sign, randomBytes } from "node:crypto";
import { messaggioPassword, verificaPassword } from "../src/61-attivazione.js";

export function generaPassword(privataPem, minuti = 20, giorni = 0, adesso = Date.now()) {
  const m = Number(minuti), g = Number(giorni) || 0;
  if (!Number.isInteger(m) || m < 1 || m > 1440) throw new Error("Minuti non validi (da 1 a 1440)");
  if (!Number.isInteger(g) || g < 0 || g > 36500) throw new Error("Giorni non validi");
  const fineMin = Math.floor(adesso / 60000) + m;
  const nonce = randomBytes(8).toString("hex");
  const firma = sign(null, Buffer.from(messaggioPassword(fineMin, g, nonce)), createPrivateKey(privataPem)).toString("base64url");
  const password = `${fineMin}.${g}.${nonce}.${firma}`;
  // Controllo di sicurezza: deve risultare valida con la chiave pubblica incorporata nell'app.
  if (!verificaPassword(password, adesso).valido) throw new Error("La chiave privata non corrisponde alla chiave pubblica dell'app");
  return { password, fineMin };
}

// Token da incorporare in un APK: nessuna finestra (0), vale finche' non viene usato la prima volta.
export function generaTokenApk(privataPem, giorni = 0) {
  const g = Number(giorni) || 0;
  if (!Number.isInteger(g) || g < 0 || g > 36500) throw new Error("Giorni non validi");
  const nonce = randomBytes(8).toString("hex");
  const firma = sign(null, Buffer.from(messaggioPassword(0, g, nonce)), createPrivateKey(privataPem)).toString("base64url");
  const token = `0.${g}.${nonce}.${firma}`;
  if (!verificaPassword(token, Date.now()).valido) throw new Error("La chiave privata non corrisponde alla chiave pubblica dell'app");
  return { token, nonce };
}

if (process.argv[1] && process.argv[1].endsWith("attiva-locale.mjs")) {
  try {
    const pem = process.env.ATTIVAZIONE_CHIAVE_PRIVATA;
    if (!pem) throw new Error("Manca ATTIVAZIONE_CHIAVE_PRIVATA");
    if (process.argv[2] === "--apk") {
      const { token, nonce } = generaTokenApk(pem, process.argv[3] || 0);
      console.log(`NONCE=${nonce}`);
      console.log(token);
      process.exit(0);
    }
    const { password, fineMin } = generaPassword(pem, process.argv[2] || 20, process.argv[3] || 0);
    console.log(`SCADE_FINESTRA_MIN=${fineMin}`);
    console.log(password);
  } catch (e) { console.error("Errore: " + e.message); process.exit(1); }
}

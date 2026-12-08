// ═══════════════════════════════════════════════════════════════
// 61-attivazione.js — Attivazione di «Turni Locale» con una PASSWORD MONOUSO.
//
// Ogni APK autorizzato porta con se' un TOKEN MONOUSO (file token-attivazione.json dentro l'APK); in alternativa
// si puo' scrivere a mano una password equivalente. Il token e' una firma digitale (Ed25519) generata solo da chi ha
// la chiave privata (segreto ATTIVAZIONE_CHIAVE_PRIVATA del repository, mai nell'app) di:
//   «finestra di validita' (0 = nessuna) + durata dell'attivazione + numero casuale».
//  - MONOUSO: alla prima attivazione l'app segna il numero casuale come USATO nell'elenco online dei token
//    (funzione usa_token, vedi 59-privacy-locale.js). Un secondo tentativo, su qualunque telefono, risponde
//    «token gia' usato». Dopo l'attivazione il controllo si spegne e l'app non contatta piu' il server.
//  - NON CONDIVISIBILE: l'attivazione si lega a QUEL telefono (impronta salvata sull'app): dati copiati
//    su un altro telefono non partono, e l'APK copiato ha il token gia' usato.
//  - GDPR: al server arriva SOLO il numero casuale del token (nessun ID di telefono, nome o contatto).
//    L'impronta del telefono resta sul telefono. L'elenco contiene solo numeri casuali e date.
// Limiti onesti: e' un controllo; chi smonta e modifica l'APK puo' aggirarlo.
// ═══════════════════════════════════════════════════════════════
import nacl from "tweetnacl";

// Chiave pubblica (32 byte, base64). La chiave privata corrispondente NON e' in nessun file del repository.
export const CHIAVE_PUBBLICA_ATTIVAZIONE = "8kxESDMu07TEi4F30wAYGT+KwERqdfwCAb/RIWRh5S8=";
export const CHIAVE_ATTIVAZIONE_SALVATA = "turnipm_attivazione_v2";   // { nonce, id, scade }
export const CHIAVE_PASSWORD_USATE = "turnipm_password_usate";        // [nonce, ...]

const enc = new TextEncoder();
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
function daBase64(testo) {
  const bin = atob(String(testo).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// Impronta del telefono (12 caratteri esadecimali) ricavata dall'identificativo del telefono con un sale fisso
// dell'app. Serve SOLO a legare l'attivazione al telefono: non viene mostrata ne' inviata.
export function idDispositivo(idGrezzo) {
  const h = hex(nacl.hash(enc.encode(`turni-locale-id|${idGrezzo}`))).slice(0, 12).toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`;
}

// Il testo che viene firmato. fineMin = fine della finestra in minuti dal 1970 (UTC); giorni = durata
// dell'attivazione (0 = senza scadenza); nonce = numero casuale (16 caratteri esadecimali).
export const messaggioPassword = (fineMin, giorni, nonce) => `turni-locale-pwd|v2|${fineMin}|${giorni}|${nonce}`;

// password = "<fineMin>.<giorni>.<nonce>.<firma base64url>"; oraMs = Date.now(); usate = elenco dei nonce gia' usati.
// ritorna { valido, motivo: "ok" | "assente" | "formato" | "firma" | "finestra_scaduta" | "gia_usata", nonce, giorni }
export function verificaPassword(password, oraMs, usate = [], chiavePubblica = CHIAVE_PUBBLICA_ATTIVAZIONE) {
  const pulita = String(password || "").replace(/\s+/g, "");
  if (!pulita) return { valido: false, motivo: "assente", nonce: null, giorni: 0 };
  const m = /^(\d{1,9})\.(\d{1,5})\.([0-9a-f]{16})\.([A-Za-z0-9_-]+)$/.exec(pulita);
  if (!m) return { valido: false, motivo: "formato", nonce: null, giorni: 0 };
  const [, fineMin, giorniTxt, nonce, firmaTxt] = m;
  const giorni = Number(giorniTxt);
  let firma;
  try { firma = daBase64(firmaTxt); } catch { return { valido: false, motivo: "formato", nonce, giorni }; }
  if (firma.length !== 64) return { valido: false, motivo: "formato", nonce, giorni };
  let ok = false;
  try { ok = nacl.sign.detached.verify(enc.encode(messaggioPassword(fineMin, giorni, nonce)), firma, daBase64(chiavePubblica)); } catch { ok = false; }
  if (!ok) return { valido: false, motivo: "firma", nonce, giorni };
  if (usate.includes(nonce)) return { valido: false, motivo: "gia_usata", nonce, giorni };
  // fineMin = 0 significa «nessuna finestra» (token incorporato nell'APK: vale finche' non viene usato).
  if (Number(fineMin) > 0 && Math.floor(oraMs / 60000) > Number(fineMin)) return { valido: false, motivo: "finestra_scaduta", nonce, giorni };
  return { valido: true, motivo: "ok", nonce, giorni };
}

const giornoLocale = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Scadenza dell'attivazione ("0" = mai) a partire da oggi.
export function scadenzaAttivazione(giorni, adesso = new Date()) {
  if (!giorni) return "0";
  const d = new Date(adesso); d.setDate(d.getDate() + giorni);
  return giornoLocale(d);
}

// Attivazione salvata sul telefono: { nonce, id, scade }. oggi = "AAAA-MM-GG". idCorrente = impronta di questo telefono.
// ritorna { attivo, motivo: "ok" | "assente" | "altro_telefono" | "scaduta", scade }
export function statoAttivazione(record, idCorrente, oggi) {
  if (!record || !record.nonce) return { attivo: false, motivo: "assente", scade: null };
  if (record.id !== idCorrente) return { attivo: false, motivo: "altro_telefono", scade: record.scade };
  if (record.scade && record.scade !== "0" && String(oggi) > record.scade) return { attivo: false, motivo: "scaduta", scade: record.scade };
  return { attivo: true, motivo: "ok", scade: record.scade };
}

// Segna il token come usato sul server di verifica. registro = { url, chiave }.
// ritorna "nuovo" (primo uso: via libera) | "gia_usato" | "errore" (server non raggiungibile o risposta strana).
export async function segnaTokenUsato(nonce, registro, fetchFn = globalThis.fetch) {
  if (!registro || !registro.url || !registro.chiave) return "errore";
  try {
    const r = await fetchFn(`${registro.url}/rest/v1/rpc/usa_token`, {
      method: "POST",
      headers: { apikey: registro.chiave, Authorization: `Bearer ${registro.chiave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_nonce: nonce }),
    });
    if (!r.ok) return "errore";
    const v = await r.json();
    return v === true ? "nuovo" : v === false ? "gia_usato" : "errore";
  } catch { return "errore"; }
}

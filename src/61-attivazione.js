// ═══════════════════════════════════════════════════════════════
// 61-attivazione.js — Attivazione di «Turni Locale» con una PASSWORD MONOUSO.
//
// L'APK da solo non funziona: chiede una password. La password la genera solo chi ha la chiave privata
// (segreto ATTIVAZIONE_CHIAVE_PRIVATA del repository, mai nell'app) ed e' una firma digitale (Ed25519) di:
//   «finestra di validita' + durata dell'attivazione + numero casuale».
// Nessun ID da scambiare, nessun server, nessun registro, niente da cancellare:
//  - MONOUSO: la password vale solo per pochi minuti (la «finestra») e una volta usata l'app la ricorda
//    come usata. Passata la finestra non funziona piu' su nessun telefono.
//  - NON CONDIVISIBILE: alla prima attivazione l'app si lega a QUEL telefono (impronta del telefono salvata
//    sull'app). Un APK o dei dati copiati su un altro telefono non partono; per un altro telefono serve
//    un'altra password, che puoi dare solo tu.
//  - GDPR: dall'app non parte niente e a te non arriva niente. L'impronta del telefono resta sul telefono.
// Limiti onesti: e' un controllo offline. Chi smonta e modifica l'APK puo' aggirarlo; chi cambia l'orologio
// del telefono puo' allungare la finestra della password.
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
  if (Math.floor(oraMs / 60000) > Number(fineMin)) return { valido: false, motivo: "finestra_scaduta", nonce, giorni };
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

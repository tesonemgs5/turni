// ═══════════════════════════════════════════════════════════════
// 61-attivazione.js — Attivazione su autorizzazione dell'app «Turni Locale».
//
// L'APK da solo non funziona: all'avvio mostra un ID del telefono e chiede un CODICE. Il codice lo genera
// solo chi ha la chiave privata (nel segreto ATTIVAZIONE_CHIAVE_PRIVATA del repository, mai nell'app né
// nel codice) ed e' una firma digitale (Ed25519) di «ID telefono + scadenza». L'app controlla la firma
// con la chiave PUBBLICA qui sotto, senza internet e senza server.
//  - Un APK copiato su un altro telefono ha un ID diverso: il codice non vale, l'app resta bloccata.
//  - Un codice girato a un altro telefono non vale (firmato per un ID preciso).
//  - L'ID e' un'impronta del telefono: non contiene dati personali e lo manda solo l'utente, a mano.
// Limite onesto: e' un controllo offline, non una cassaforte. Chi smonta e modifica l'APK puo' aggirarlo.
// ═══════════════════════════════════════════════════════════════
import nacl from "tweetnacl";

// Chiave pubblica (32 byte, base64). La chiave privata corrispondente NON e' in nessun file del repository.
export const CHIAVE_PUBBLICA_ATTIVAZIONE = "8kxESDMu07TEi4F30wAYGT+KwERqdfwCAb/RIWRh5S8=";
export const CHIAVE_ATTIVAZIONE_SALVATA = "turnipm_attivazione";

const enc = new TextEncoder();
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
function daBase64(testo) {
  const bin = atob(String(testo).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ID mostrato all'utente: 12 caratteri esadecimali ricavati dall'identificativo del telefono (con un sale
// fisso dell'app), a gruppi di 4: es. 1A2B-3C4D-5E6F.
export function idDispositivo(idGrezzo) {
  const h = hex(nacl.hash(enc.encode(`turni-locale-id|${idGrezzo}`))).slice(0, 12).toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`;
}
export const FORMATO_ID = /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/;

// Il testo che viene firmato. scadenza = "0" (mai) oppure "AAAA-MM-GG" (ultimo giorno valido).
export const messaggioAttivazione = (id, scadenza) => `turni-locale|${id}|${scadenza}`;

// codice = "<scadenza>.<firma in base64url>". oggi = "AAAA-MM-GG".
// ritorna { valido, motivo: "ok" | "assente" | "formato" | "firma" | "scaduto", scadenza }
export function verificaCodice(codice, id, oggi, chiavePubblica = CHIAVE_PUBBLICA_ATTIVAZIONE) {
  const pulito = String(codice || "").replace(/\s+/g, "");
  if (!pulito) return { valido: false, motivo: "assente", scadenza: null };
  const punto = pulito.indexOf(".");
  const scadenza = punto > 0 ? pulito.slice(0, punto) : "";
  if (!/^(0|\d{4}-\d{2}-\d{2})$/.test(scadenza)) return { valido: false, motivo: "formato", scadenza: null };
  let firma;
  try { firma = daBase64(pulito.slice(punto + 1)); } catch { return { valido: false, motivo: "formato", scadenza }; }
  if (firma.length !== 64) return { valido: false, motivo: "formato", scadenza };
  let ok = false;
  try { ok = nacl.sign.detached.verify(enc.encode(messaggioAttivazione(id, scadenza)), firma, daBase64(chiavePubblica)); } catch { ok = false; }
  if (!ok) return { valido: false, motivo: "firma", scadenza };
  if (scadenza !== "0" && String(oggi) > scadenza) return { valido: false, motivo: "scaduto", scadenza };
  return { valido: true, motivo: "ok", scadenza };
}

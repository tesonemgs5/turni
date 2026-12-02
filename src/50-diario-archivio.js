// ═══════════════════════════════════════════════════════════════
// DIARIO DELL'ARCHIVIO LOCALE — per capire DOVE e QUANDO i turni spariscono.
// Registra nel Log cosa c'e' davvero nell'archivio locale del telefono:
//  - all'apertura dell'app (cosa e' stato ritrovato),
//  - quando l'app va in secondo piano o si chiude (cosa c'era in memoria e cosa nell'archivio).
// Confrontando le due voci si capisce se i turni li ha persi il telefono tra una chiusura
// e la riapertura (archivio svuotato/ripristinato), oppure l'app durante l'uso.
// Solo letture: non modifica mai i dati.
// ═══════════════════════════════════════════════════════════════
import { CHIAVE_LOCALE, CHIAVE_CACHE_VECCHIA } from "./48-archivio-locale.js";

function deposito() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

function contaEventi(events, calendars) {
  const nomi = new Map((calendars || []).map(c => [String(c.id), c.name || String(c.id).slice(0, 6)]));
  const perCalendario = {};
  let totale = 0;
  for (const perCal of Object.values(events || {})) {
    for (const [cid, lista] of Object.entries(perCal || {})) {
      const n = (lista || []).length;
      if (!n) continue;
      const nome = nomi.get(String(cid)) || String(cid).slice(0, 6);
      perCalendario[nome] = (perCalendario[nome] || 0) + n;
      totale += n;
    }
  }
  return { totale, perCalendario };
}

// Fotografia dell'archivio locale (tutte le chiavi dove i dati dell'app possono stare).
export function fotografiaArchivio() {
  const d = deposito();
  const out = [];
  if (!d) return out;
  for (const chiave of [CHIAVE_LOCALE, CHIAVE_CACHE_VECCHIA]) {
    let raw = null;
    try { raw = d.getItem(chiave); } catch { raw = null; }
    if (raw === null) continue;
    try {
      const dati = JSON.parse(raw);
      const { totale, perCalendario } = contaEventi(dati.events, dati.calendars);
      out.push({ chiave, byte: raw.length, totale, perCalendario, salvatoAlle: dati._savedAt || null });
    } catch (e) {
      out.push({ chiave, byte: raw.length, totale: null, perCalendario: {}, salvatoAlle: null, errore: String(e?.message || e) });
    }
  }
  return out;
}

export function fotografiaMemoria(store) {
  const { totale, perCalendario } = contaEventi(store?.events, store?.calendars);
  return { totale, perCalendario };
}

const kb = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
const elencoCal = per => Object.entries(per).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k} ${v}`).join(", ") || "nessuno";
function fa(ts, adesso) {
  if (!ts) return "ora del salvataggio sconosciuta";
  const min = Math.round((adesso - ts) / 60000);
  if (min < 1) return "meno di 1 minuto fa";
  if (min < 120) return `${min} minuti fa`;
  return `${Math.round(min / 60)} ore fa`;
}

export function descriviArchivio(foto, adesso = Date.now()) {
  if (!foto.length) return ["Archivio locale: NESSUNA chiave dati trovata (vuoto)."];
  return foto.map(f => f.errore
    ? `Archivio ${f.chiave}: ILLEGGIBILE (${f.errore}), ${kb(f.byte)}`
    : `Archivio ${f.chiave}: ${f.totale} turni (${elencoCal(f.perCalendario)}), ${kb(f.byte)}, ultimo salvataggio ${fa(f.salvatoAlle, adesso)}`);
}

export function descriviConfronto(memoria, foto) {
  const principale = foto.find(f => f.totale !== null) || null;
  if (!principale) return `Memoria dell'app: ${memoria.totale} turni (${elencoCal(memoria.perCalendario)}). Archivio locale: non leggibile.`;
  const diff = principale.totale - memoria.totale;
  const esito = diff === 0 ? "uguali" : (diff > 0 ? `ATTENZIONE: nell'archivio ci sono ${diff} turni in più della memoria` : `l'archivio ha ${-diff} turni in meno della memoria (non ancora salvati?)`);
  return `Memoria dell'app: ${memoria.totale} turni (${elencoCal(memoria.perCalendario)}). Archivio locale: ${principale.totale} turni (${elencoCal(principale.perCalendario)}) → ${esito}.`;
}

// Info sul deposito del telefono: lo svuotamento da parte del sistema si vede qui.
export async function infoDepositoTelefono() {
  const righe = [];
  try {
    if (typeof navigator !== "undefined" && navigator.storage) {
      if (navigator.storage.persisted) righe.push(`Archivio permanente concesso dal sistema: ${(await navigator.storage.persisted()) ? "sì" : "NO (il sistema può svuotarlo)"}`);
      if (navigator.storage.estimate) {
        const e = await navigator.storage.estimate();
        righe.push(`Spazio usato dall'app: ${kb(e.usage || 0)} su ${kb(e.quota || 0)}`);
      }
    }
  } catch { /* informazione facoltativa */ }
  return righe;
}

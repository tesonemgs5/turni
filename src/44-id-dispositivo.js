// ═══════════════════════════════════════════════════════════════
// 44-id-dispositivo.js — ID e ruolo locale del dispositivo.
// Ogni telefono/PC ha un ID fisso (D-XXXXXX), creato la prima volta e salvato in locale.
//  - Finisce in ogni voce del Log, cosi' si vede da quale dispositivo e' partita l'azione.
//  - Viaggia verso Supabase dentro l'intestazione X-Client-Info (gia' ammessa dal server): uno script SQL
//    (dispositivo-id.sql) la scrive su ogni riga modificata (colonna modificato_da).
//  - Il trigger Supabase registra l'ultimo dispositivo che ha scritto; quel dispositivo resta solo-invio.
//  - Gli altri dispositivi ricevono gli aggiornamenti; un conflitto offline viene risolto prima dell'invio.
// ═══════════════════════════════════════════════════════════════

const CHIAVE = "turnipm_id_dispositivo";
const CHIAVE_MODIFICA = "turnipm_dispositivo_in_modifica_v1";
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // senza lettere/cifre che si confondono (0/O, 1/I)
const FORMATO = /^D-[A-Z0-9]{6}$/;
let memoria = null;
let modificaMemoria = null;

function genera() {
  let s = "D-";
  for (let i = 0; i < 6; i++) s += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
  return s;
}

export function idDispositivo() {
  try {
    if (typeof localStorage !== "undefined") {
      let v = localStorage.getItem(CHIAVE);
      if (!v || !FORMATO.test(v)) { v = genera(); localStorage.setItem(CHIAVE, v); }
      return v;
    }
  } catch (e) { /* si ripiega sulla memoria */ }
  if (!memoria) memoria = genera();
  return memoria;
}

// Testo per l'intestazione X-Client-Info: lo script SQL ne ricava l'ID con "dev=<ID>".
export function intestazioneDispositivo() {
  return `turni-app dev=${idDispositivo()}`;
}

export function leggiStatoModificaDispositivo() {
  try {
    const raw = localStorage.getItem(CHIAVE_MODIFICA);
    if (!raw) return modificaMemoria;
    const stato = JSON.parse(raw);
    return stato && stato.id === idDispositivo() && typeof stato.modificatoIl === "string"
      ? stato
      : null;
  } catch {
    return modificaMemoria;
  }
}

export function marcaDispositivoInModifica(modificatoIl = new Date().toISOString(), cursoreBase = null, revisioneBase = null) {
  const precedente = leggiStatoModificaDispositivo();
  const stato = {
    id: idDispositivo(),
    modificatoIl,
    cursoreBase: precedente?.cursoreBase || cursoreBase,
    revisioneBase: precedente?.revisioneBase ?? revisioneBase,
  };
  modificaMemoria = stato;
  try {
    localStorage.setItem(CHIAVE_MODIFICA, JSON.stringify(stato));
  } catch (e) {
    console.warn("Impossibile persistere lo stato del dispositivo in modifica:", e);
  }
  return stato;
}

export function aggiornaRevisioneBaseLocale(revisione) {
  const revNum = Number(revisione);
  if (!Number.isFinite(revNum)) return null;
  const attuale = leggiStatoModificaDispositivo();
  if (!attuale) return null;
  const stato = { ...attuale, revisioneBase: revNum };
  modificaMemoria = stato;
  try {
    localStorage.setItem(CHIAVE_MODIFICA, JSON.stringify(stato));
  } catch (e) {
    console.warn("Impossibile aggiornare la revisione base locale:", e);
  }
  return stato;
}

export function autorizzaRicezioneSupabase() {
  modificaMemoria = null;
  try {
    localStorage.removeItem(CHIAVE_MODIFICA);
  } catch (e) {
    console.warn("Impossibile aggiornare lo stato del dispositivo:", e);
  }
}

export function haPassaggioRuoloConfermato(statoLocale, statoServer, mioId) {
  if (!statoLocale || !statoServer || !mioId || statoServer.device_id === mioId) return false;
  const base = statoLocale.revisioneBase;
  const revisione = statoServer.revisione;
  if (base === null || base === undefined || revisione === null || revisione === undefined) return false;
  const baseNum = Number(base);
  const revisioneNum = Number(revisione);
  return Number.isFinite(baseNum) && Number.isFinite(revisioneNum) && revisioneNum > baseNum;
}

// Tabelle di get_changes che portano righe con "modificato_da".
const TABELLE_RIGHE = ["events", "modelli", "calendars", "rotazioni", "colori", "gruppi", "autocomplete_valori"];

export function righeModificateDaAltri(ch, mioId) {
  if (!ch || !mioId) return [];
  return TABELLE_RIGHE.flatMap((t) =>
    Array.isArray(ch[t])
      ? ch[t].filter((r) => r && r.modificato_da && r.modificato_da !== mioId)
      : []
  );
}

// Righe arrivate da Supabase che NON sono passate dal locale di nessun dispositivo: senza ID dispositivo
// valido in modificato_da (scritte direttamente su Supabase, da script, dashboard o altro). Il flusso
// giusto e' sempre: locale di un dispositivo -> Supabase -> altri dispositivi. Qui si trovano le eccezioni.
export function righeSenzaPassaggioLocale(ch) {
  if (!ch) return [];
  return TABELLE_RIGHE.flatMap((t) =>
    Array.isArray(ch[t])
      ? ch[t].filter((r) => r && r.id != null && (!r.modificato_da || !FORMATO.test(String(r.modificato_da))))
        .map((r) => ({ tabella: t, id: String(r.id), dk: r.date_key || "?", nome: r.label || r.titolo || r.name || r.nome || String(r.id).slice(0, 8), motivo: "nessun dispositivo l'ha salvata in locale prima" }))
      : []
  );
}

// In qualunque sincronizzazione, toglie le righe gia' scritte da QUESTO dispositivo:
// Supabase ne conserva il backup, ma non deve rimandarne l'eco allo stesso dispositivo.
// Le righe di altri dispositivi e quelle senza origine nota restano; le eliminazioni non hanno origine.
export function filtraModificheAltriDispositivi(ch, mioId) {
  if (!ch || !mioId) return ch;
  const out = { ...ch };
  let scartate = 0;
  for (const t of TABELLE_RIGHE) {
    if (!Array.isArray(ch[t])) continue;
    out[t] = ch[t].filter((r) => {
      const mio = r && r.modificato_da === mioId;
      if (mio) scartate++;
      return !mio;
    });
  }
  return { ...out, _scartateMie: scartate };
}

// Riga delle impostazioni (user_settings): vero se l'ultima scrittura e' di questo dispositivo.
export function impostazioniScrittaDaMe(riga, mioId) {
  return !!(riga && mioId && riga.modificato_da === mioId);
}

// ── Unione delle impostazioni dei report (conteggio_configs) fra questo dispositivo e il server ──
// Confronto a TRE vie con "base" = valore del server all'ultima sincronizzazione, report per report:
//  - uguali                              -> niente da fare
//  - server invariato dalla base         -> il locale e' piu' nuovo: si TIENE e si rimanda al backup
//  - locale invariato dalla base         -> l'ha cambiato un altro dispositivo: vale il server
//  - cambiati entrambi (conflitto)       -> si tiene il locale (regola 1) e si segnala
//  - solo locale                         -> si tiene; solo server -> si aggiunge
// Mai si perde un report locale, e un report locale piu' nuovo non viene piu' riportato al valore vecchio.
function stabileJson(v) {
  const ord = (x) => (Array.isArray(x) ? x.map(ord)
    : (x && typeof x === "object") ? Object.keys(x).sort().reduce((o, k) => { o[k] = ord(x[k]); return o; }, {})
    : x);
  return JSON.stringify(ord(v === undefined ? null : v));
}
export function unisciConfigPerReport({ locale, server, base }) {
  const L = locale || {}, S = server || {}, B = base || {};
  const eq = (a, b) => stabileJson(a) === stabileJson(b);
  const merged = {}, applicati = [], tenuti = [], conflitti = [];
  let daRinviare = false;
  for (const id of new Set([...Object.keys(L), ...Object.keys(S)])) {
    const inL = id in L, inS = id in S, inB = id in B;
    if (inL && inS) {
      if (eq(L[id], S[id])) merged[id] = L[id];
      else if (inB && eq(S[id], B[id])) { merged[id] = L[id]; tenuti.push(id); daRinviare = true; }
      else if (inB && eq(L[id], B[id])) { merged[id] = S[id]; applicati.push(id); }
      else { merged[id] = L[id]; conflitti.push(id); daRinviare = true; }
    } else if (inL) {
      merged[id] = L[id]; daRinviare = true;
    } else {
      merged[id] = S[id]; applicati.push(id);
    }
  }
  return { merged, applicati, tenuti, conflitti, daRinviare };
}

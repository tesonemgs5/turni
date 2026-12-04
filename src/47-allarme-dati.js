// ═══════════════════════════════════════════════════════════════
// ALLARME «DATI SCOMPARSI IN LOCALE» — controlli SOLO sul telefono.
// Flusso: input nell'app → salvataggio locale → copia di backup su Supabase.
// Qui non si guarda mai Supabase: se i dati spariscono dal locale, l'app deve
// avvisare in modo impossibile da ignorare, e l'avviso resta finche' l'utente
// non lo conferma (anche dopo un riavvio dell'app).
// Tre controlli:
//  1) «scomparsi»: un salvataggio locale toglie turni senza che l'utente l'abbia chiesto;
//  2) «avvio»: all'apertura il salvataggio locale ha meno turni dell'ultimo salvataggio riuscito;
//  3) «invisibili»: il salvataggio locale contiene turni che l'app non ha in memoria (non si vedono).
// ═══════════════════════════════════════════════════════════════

import { chiaveArchivioLocale } from "./48-archivio-locale.js";
const CHIAVE_REGISTRO = "turnipm_registro_eventi_v1";
const CHIAVE_ALLARMI = "turnipm_allarmi_dati_v1";
const CHIAVE_CONFERMATI = "turnipm_allarmi_dati_confermati_v1";
// Un'azione dell'utente (tocco, tasto) vale come «richiesta» per le modifiche nei 20 secondi dopo.
export const FINESTRA_INTERAZIONE_MS = 20000;
const MAX_RIGHE_ALLARME = 60;
const MAX_CONFERMATI = 100;

let ultimaInterazione = 0;
const ascoltatori = new Set();
let registratore = null;
// Chi usa questo modulo puo' collegare il Log: ogni allarme viene scritto anche li'.
export function impostaRegistratoreAllarmi(fn) { registratore = typeof fn === "function" ? fn : null; }

function deposito() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

export function segnaInterazioneUtente(ts = Date.now()) { ultimaInterazione = ts; }
export function ultimaInterazioneUtente() { return ultimaInterazione; }

if (typeof window !== "undefined" && window.addEventListener) {
  ["pointerdown", "touchstart", "keydown", "click"].forEach(nome =>
    window.addEventListener(nome, () => { ultimaInterazione = Date.now(); }, { capture: true, passive: true }));
}

export function appiattisciEventi(events) {
  const mappa = new Map();
  for (const [dk, perCal] of Object.entries(events || {})) {
    for (const [cid, lista] of Object.entries(perCal || {})) {
      for (const ev of (lista || [])) {
        if (ev && ev.id != null) mappa.set(String(ev.id), { dk, cid, label: ev.label || "(senza nome)" });
      }
    }
  }
  return mappa;
}

export function eventiScomparsi(eventiPrima, eventiDopo) {
  if (!eventiPrima || !eventiDopo) return [];
  const prima = appiattisciEventi(eventiPrima);
  const dopo = appiattisciEventi(eventiDopo);
  const persi = [];
  for (const [id, info] of prima) if (!dopo.has(id)) persi.push({ id, ...info });
  return persi;
}

// Dice se la sparizione e' sospetta. null = tutto normale.
export function motivoAllarmeRimozione({ scomparsi, remoto = false, contesto = null, adesso = Date.now(), ultimaInterazioneMs = ultimaInterazione }) {
  if (!scomparsi || scomparsi.length === 0) return null;
  if (remoto) return null; // modifica arrivata da un altro dispositivo: voluta
  if (contesto && /^importazione/i.test(String(contesto))) return `durante «${contesto}»: un'importazione non deve mai togliere turni`;
  if (contesto) return null; // eliminazione dichiarata dall'app (es. «Eliminazione eventi importati»)
  if (adesso - ultimaInterazioneMs <= FINESTRA_INTERAZIONE_MS) return null; // l'utente ha appena toccato lo schermo
  return "senza nessuna azione dell'utente";
}

// ── registro dell'ultimo salvataggio riuscito (solo id + data + nome) ──
export function aggiornaRegistroEventi(events) {
  try {
    const d = deposito(); if (!d || events === undefined) return;
    const righe = [];
    for (const [id, info] of appiattisciEventi(events)) righe.push([id, info.dk, info.cid, info.label]);
    d.setItem(CHIAVE_REGISTRO, JSON.stringify(righe));
  } catch { /* il registro e' un controllo in piu': non deve mai bloccare un salvataggio */ }
}

export function controlloAvvio() {
  try {
    const d = deposito(); if (!d) return [];
    const rawReg = d.getItem(CHIAVE_REGISTRO); const rawCache = d.getItem(chiaveArchivioLocale());
    if (!rawReg || !rawCache) return [];
    const registro = JSON.parse(rawReg); const cache = JSON.parse(rawCache);
    if (!Array.isArray(registro) || !cache || typeof cache !== "object") return [];
    const presenti = appiattisciEventi(cache.events);
    return registro.filter(r => !presenti.has(String(r[0]))).map(r => ({ id: String(r[0]), dk: r[1], cid: r[2], label: r[3] }));
  } catch { return []; }
}

export function eventiSoloNelSalvato(eventiMemoria, eventiSalvati) {
  if (!eventiMemoria || !eventiSalvati) return [];
  return eventiScomparsi(eventiSalvati, eventiMemoria);
}

// ── allarmi persistenti ──
export function leggiAllarmiDati() {
  try {
    const d = deposito(); const v = d ? JSON.parse(d.getItem(CHIAVE_ALLARMI) || "[]") : [];
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function scriviAllarmi(lista) { try { const d = deposito(); if (d) d.setItem(CHIAVE_ALLARMI, JSON.stringify(lista)); } catch { /* nessuna azione */ } }
function leggiConfermati() {
  try {
    const d = deposito(); const v = d ? JSON.parse(d.getItem(CHIAVE_CONFERMATI) || "[]") : [];
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function segnaChiaveConfermata(chiave) {
  if (!chiave) return;
  try {
    const d = deposito(); if (!d) return;
    const lista = leggiConfermati().filter(c => c !== chiave);
    lista.push(chiave);
    d.setItem(CHIAVE_CONFERMATI, JSON.stringify(lista.slice(-MAX_CONFERMATI)));
  } catch { /* nessuna azione */ }
}
function notifica() { const lista = leggiAllarmiDati(); ascoltatori.forEach(a => { try { a(lista); } catch { /* ascoltatore rotto */ } }); }

export function registraListenerAllarmiDati(ascoltatore) {
  if (typeof ascoltatore !== "function") return () => {};
  ascoltatori.add(ascoltatore);
  try { ascoltatore(leggiAllarmiDati()); } catch { /* ascoltatore rotto */ }
  return () => ascoltatori.delete(ascoltatore);
}

const DESCRIZIONI = {
  scomparsi: "Il telefono ha TOLTO questi turni dal salvataggio locale e non risulta una tua azione.",
  avvio: "All'apertura dell'app il salvataggio locale NON contiene più questi turni, che erano stati salvati correttamente l'ultima volta.",
  invisibili: "Questi turni SONO nel salvataggio locale ma l'app non li ha in memoria: per questo non li vedi nel calendario. È un errore dell'app.",
  coerenza: "I dati salvati hanno un'anomalia (vedi il motivo). Non è stato perso niente: serve a farti controllare.",
  "supabase-diretto": "Queste righe sono arrivate dal backup SENZA essere passate dal salvataggio locale di nessun dispositivo (scritte direttamente su Supabase). Ora Supabase le sta copiando nel telefono: il flusso giusto è telefono prima, Supabase dopo.",
  ordine: "Un dato stava andando su Supabase SALTANDO il salvataggio locale (o cancellato su Supabase prima che sul telefono). Il flusso deve essere sempre: telefono prima, Supabase dopo.",
};

export function registraAllarmeDati({ tipo, motivo = "", contesto = "", scomparsi = [], quando = new Date() }) {
  if (!scomparsi.length) return null;
  const chiave = `${tipo}|${scomparsi.map(s => s.id).sort().join(",")}`;
  const esistenti = leggiAllarmiDati();
  if (esistenti.some(a => a.chiave === chiave) || leggiConfermati().includes(chiave)) return null;
  const ordinati = [...scomparsi].sort((a, b) => String(a.dk).localeCompare(String(b.dk)));
  const allarme = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, chiave, tipo,
    ts: quando.toISOString(), descrizione: DESCRIZIONI[tipo] || "", motivo, contesto,
    totale: scomparsi.length,
    righe: ordinati.slice(0, MAX_RIGHE_ALLARME).map(s => `${s.dk} · ${s.label}`),
  };
  scriviAllarmi([...esistenti, allarme]);
  try { registratore?.(allarme); } catch { /* il Log non deve bloccare l'allarme */ }
  notifica();
  return allarme;
}

export function confermaAllarmeDati(id) {
  const tutti = leggiAllarmiDati(); const trovato = tutti.find(a => a.id === id); if (trovato?.chiave) segnaChiaveConfermata(trovato.chiave); scriviAllarmi(tutti.filter(a => a.id !== id));
  notifica();
}

// All'apertura del bundle, prima di qualsiasi salvataggio: il registro dell'ultimo salvataggio
// riuscito si confronta con cio' che e' davvero nel salvataggio locale.
export function eseguiControlloAvvio() {
  const mancanti = controlloAvvio();
  if (mancanti.length) registraAllarmeDati({ tipo: "avvio", motivo: "all'apertura dell'app", scomparsi: mancanti });
  return mancanti;
}
if (typeof window !== "undefined") { try { eseguiControlloAvvio(); } catch { /* nessuna azione */ } }

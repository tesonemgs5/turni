import { vociViabilita } from "./57-viabilita-ticket";
import { chiaveArchivioLocale, normalizzaChiaveArchivio } from "./48-archivio-locale.js";
import { useState, useMemo, useRef, useEffect } from "react";
import { confermaPersistenzaLocale, registraErrorePersistenzaLocale } from "./45-persistenza-locale.js";
import { righeStoricoDaDiff, aggiungiAlloStorico } from "./50-storico-eventi.js";
import { controlliCoerenza } from "./51-controlli-coerenza.js";
import { calcolaOrdineVisuale } from "./26-ordine-modelli.js";
import { ordineAttivo } from "./21-ordine.js";
import { aggiornaRegistroEventi, eventiScomparsi, motivoAllarmeRimozione, registraAllarmeDati, impostaRegistratoreAllarmi } from "./47-allarme-dati.js";
import { ElencoModelliTendine, PulsanteOrdineAB } from "./23-tendine-modelli";
import { ColorPickerModal, nomeDelColore as nomeDelColoreShared, ConfermaEliminazione, preparaFixCursore, SmartTimeInput } from "./05-Comuni";
import { oraInMinuti, calcolaAnteprimaReperibilita, costruisciMatriceGriglia, infoGriglia } from "./25-calcoli-rotazione";
import { impostaInclusioneModelloReport, statoInclusioneModelloReport } from "./27-report-modelli";
import { idDispositivo, leggiStatoModificaDispositivo } from "./44-id-dispositivo";

export { oraInMinuti, calcolaAnteprimaReperibilita, costruisciMatriceGriglia, infoGriglia } from "./25-calcoli-rotazione";

// ═══════════════════════════════════════════════════════════════════════
// 04-Rotazione.jsx — RICOSTRUITO
// ═══════════════════════════════════════════════════════════════════════
//
// Il file originale con questo nome non è mai stato recuperato (in due
// tentativi separati). Questo file è stato ricostruito da zero deducendo
// ogni funzione dal modo in cui viene usata in 01-App.jsx e 06-Logica.jsx.
//
// ⚠️ SEZIONI DA VERIFICARE A MANO (comportamento dedotto, non certo):
//   - FASCE_AUTOMATICHE_DEFAULT / getColorByTime / getColorLabel
//     (bande orarie automatiche per colorare i modelli — le fasce esatte
//     che usavi prima non sono note, ho messo 4 fasce standard)
//   - categoriaTurnoAutomatica / categoriaAppAutoAutomatica
//     (classificazione automatica 1°/2° turno e app/auto per i report)
//   - isModelloTurnazioneDefault (quali modelli contano come "turnazione
//     standard 6h15" nei report)
//   - getShiftBand (mai effettivamente chiamata da nessuna parte nel
//     codice che ho — presente solo per compatibilità di import)
//   - ModelForm — la parte "conteggio per report" (getConteggioConfig/
//     updateConteggioConfig) NON è inclusa: non avevo abbastanza contesto
//     sulla struttura dei report per ricostruirla senza rischiare di
//     rompere quella funzionalità. Il resto del form (titolo, nome
//     visualizzato, durata, orari, colore, categoria) è completo.
//   - ModelloCard / RotazioneCard — presenti per sicurezza (import
//     probabili da 02-Modelli.jsx, che non ho in questa sessione), sono
//     card di visualizzazione a basso rischio.
//
// Le 3 funzioni withEvento* (che toccano i dati reali dei turni) sono
// scritte nel modo più conservativo possibile: sempre immutabili (mai
// mutano lo store originale), sempre con deep-enough clone della sola
// porzione .events toccata.
// ═══════════════════════════════════════════════════════════════════════


// ─────────────────────────────────────────────────────────────────────
// COSTANTI DI BASE
// ─────────────────────────────────────────────────────────────────────

export const MONTHS = [
  "Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno",
  "Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre",
];
export const NOMI_MESI_IT = MONTHS;

// Indicizzato come Date.getDay(): 0=Domenica..6=Sabato
export const NOMI_GIORNI_IT = ["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
export const DAYS = ["Lun","Mar","Mer","Gio","Ven","Sab","Dom"];

export const PALETTE = [
  "#ef4444","#f97316","#f59e0b","#eab308","#84cc16","#22c55e",
  "#10b981","#14b8a6","#06b6d4","#0ea5e9","#3b82f6","#6366f1",
  "#8b5cf6","#a855f7","#d946ef","#ec4899","#64748b","#78716c",
];

export const COLORE_H24 = "#64748b";

// Bande orarie automatiche di default, usate per colorare/etichettare i
// modelli in base all'orario di inizio (colByTime/colLabel). Formato
// allineato a quello letto/scritto dalla UI Impostazioni (updateFascia,
// 02-Modelli.jsx) e salvato su Supabase in fasce_automatiche: color (hex),
// from/to in MINUTI dalla mezzanotte (non stringhe "HH:MM").
export const FASCE_AUTOMATICHE_DEFAULT = [
  { key:"mattina",     label:"PRIMO",    color:"#FFEB3C", from:360,  to:705  }, // 06:00–11:45
  { key:"pomeriggio",  label:"SECONDO",  color:"#FAC02E", from:706,  to:960  }, // 11:46–16:00
  { key:"terzo_turno", label:"3° TURNO", color:"#90CAF8", from:961,  to:1080 }, // 16:01–18:00
  { key:"notte",       label:"NOTTE",    color:"#1E40AF", from:1081, to:359  }, // 18:01–05:59 (attraversa la mezzanotte)
];


export const NB = {
  padding:"10px 14px", borderRadius:10, fontWeight:700, fontSize:13,
  cursor:"pointer", border:"none",
};

// Scala di dimensioni font usata (in origine) per gli stili condivisi tra
// 02-Modelli.jsx e 03-Calendario.jsx. Importata ma non referenziata
// direttamente nei file recuperati: valori standard forniti per
// compatibilità, da aggiustare se in qualche punto dell'interfaccia i
// testi risultano di dimensione diversa da quella attesa.
export const FONT_SIZE = {
  xs: 11, sm: 12, base: 13, md: 14, lg: 16, xl: 18, xxl: 22,
};


// ─────────────────────────────────────────────────────────────────────
// UTILITY DI DATA / ORARIO
// ─────────────────────────────────────────────────────────────────────

export function dkey(year, monthIndex0, day) {
  return `${year}-${String(monthIndex0 + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function daysInMonth(year, monthIndex0) {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function firstDay(year, monthIndex0) {
  // Colonna (0=Lunedì..6=Domenica) su cui cade il giorno 1 del mese, nella
  // griglia del calendario che parte da Lunedì. Date.getDay() usa invece
  // 0=Domenica..6=Sabato: va convertito, altrimenti ogni mese che inizia
  // di Domenica (getDay()===0) risulterebbe con "zero celle vuote" prima
  // del giorno 1 invece di 6, sfalsando tutta la griglia di conseguenza.
  const dow = new Date(year, monthIndex0, 1).getDay();
  return (dow + 6) % 7;
}

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Genera un UUID v4 valido. In precedenza restituiva una stringa tipo
// "local_xxx_yyy": funzionava per lo stato locale, ma quando lo stesso id
// veniva scritto anche nel payload verso Supabase (colonna "id" di tipo
// uuid) il database rifiutava l'insert con errore 22P02 "invalid input
// syntax for type uuid". Usiamo crypto.randomUUID() quando disponibile
// (browser moderni in contesto sicuro), con un fallback manuale altrimenti,
// così l'id è sempre valido sia in locale sia su Supabase.
export function generaIdLocale() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback RFC4122 v4 senza crypto.randomUUID (es. contesto non sicuro).
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizzaOraHHMM(v) {
  if (!v) return "";
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2}):?(\d{2})$/);
  if (!m) return s;
  return `${String(m[1]).padStart(2, "0")}:${m[2]}`;
}

export function minsOf(hhmm) {
  return oraInMinuti(normalizzaOraHHMM(hhmm));
}

function addMinutiAOra(hhmm, minutiDaAggiungere) {
  const base = oraInMinuti(normalizzaOraHHMM(hhmm));
  if (base == null) return "";
  const tot = (base + minutiDaAggiungere) % (24 * 60);
  const h = Math.floor(tot / 60), m = tot % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function calcFine6h15(inizio) {
  return addMinutiAOra(inizio, 6 * 60 + 15);
}
export function calcFine6h30(inizio) {
  return addMinutiAOra(inizio, 6 * 60 + 30);
}

export function calcFineModello(mod) {
  if (!mod) return "";
  if (mod.tempo === "h24") return "";
  if ((mod.tempo === "6h15" || mod.tempo === "6h 15m") && mod.inizio) return calcFine6h15(mod.inizio);
  if ((mod.tempo === "6h30" || mod.tempo === "6h 30m") && mod.inizio) return calcFine6h30(mod.inizio);
  return mod.fine || "";
}

export function minutiTurnoModello(mod) {
  if (!mod) return 0;
  if (mod.tempo === "6h15") return 375;
  if (mod.tempo === "6h30") return 390;
  const a = oraInMinuti(mod.inizio), b = oraInMinuti(calcFineModello(mod));
  if (a == null || b == null) return 0;
  return b >= a ? b - a : (24 * 60 - a) + b;
}

export function calcDurata(inizio, fine) {
  const a = oraInMinuti(inizio), b = oraInMinuti(fine);
  if (a == null || b == null) return 0;
  return b >= a ? b - a : (24 * 60 - a) + b;
}

// Formatta un numero di minuti (accetta anche stringa, anche negativo, es.
// da calcDurata o dal "-durata" dei "meno_recupero") in "Nh Mm" per la sola
// visualizzazione in UI. Non altera il valore numerico usato nei calcoli:
// va chiamata solo al momento del render, mai al posto di calcDurata.
export function formattaDurataHM(minutiTotali) {
  const n = typeof minutiTotali === "string" ? parseInt(minutiTotali, 10) : minutiTotali;
  if (n == null || isNaN(n)) return "";
  const negativo = n < 0;
  const assoluto = Math.abs(n);
  const ore = Math.floor(assoluto / 60);
  const minuti = assoluto % 60;
  const testo = ore > 0 ? `${ore}h ${minuti}m` : `${minuti}m`;
  return negativo ? `-${testo}` : testo;
}

export function sameData(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return a === b;
  }
}

export function fmtDataIT(dateKey) {
  if (!dateKey) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  return `${NOMI_GIORNI_IT[dt.getDay()]} ${d}/${m}/${y}`;
}

export function getContrastTextColor(hex) {
  if (!hex) return "#fff";
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map(c => c + c).join("") : h;
  if (full.length !== 6) return "#fff";
  const r = parseInt(full.slice(0, 2), 16), g = parseInt(full.slice(2, 4), 16), b = parseInt(full.slice(4, 6), 16);
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma > 0.6 ? "#111827" : "#ffffff";
}

// Bande orarie: dato un orario di inizio, trova la fascia automatica di
// appartenenza (per colore/etichetta di default dei modelli).
function trovaFascia(tIn, fasce) {
  const lista = fasce && fasce.length ? fasce : FASCE_AUTOMATICHE_DEFAULT;
  const m = oraInMinuti(tIn);
  if (m == null) return lista[0];
  for (const f of lista) {
    const da = f.from, a = f.to;
    if (da == null || a == null) continue;
    if (da === a) continue; // fascia "riposo" senza intervallo, salta
    if (da < a) { if (m >= da && m <= a) return f; } // fine inclusa (come i valori salvati)
    else { if (m >= da || m <= a) return f; } // fascia che attraversa la mezzanotte
  }
  return lista[0];
}

export function getColorByTime(tIn, fasceAutomatiche) {
  const f = trovaFascia(tIn, fasceAutomatiche);
  return f?.color || PALETTE[0];
}
export function getColorLabel(tIn, fasceAutomatiche) {
  const f = trovaFascia(tIn, fasceAutomatiche);
  return f?.label || "";
}

// Usata per l'asse "1°/2° turno" nei report:
// 1) Riconoscimento da titolo/label (PRIMO/1°/MATTINA -> primo; SECONDO/2°/POMERIGGIO/NOTTE/3° -> secondo).
// 2) Per orario: 06:00-11:45 -> primo; >11:45 o notte (<06:00) -> secondo.
export function categoriaTurnoAutomatica(mod) {
  if (!mod) return null;
  const t = `${mod.titolo || ""} ${mod.label || ""}`.toUpperCase();
  if (t.includes("PRIMO") || t.includes("1°") || t.includes("1 TURNO") || t.includes("MATTINA")) return "primo";
  if (t.includes("SECONDO") || t.includes("2°") || t.includes("2 TURNO") || t.includes("POMERIGGIO") || t.includes("NOTTE") || t.includes("3°")) return "secondo";
  const m = oraInMinuti(mod.inizio);
  if (m == null) return null;
  return (m >= oraInMinuti("06:00") && m <= oraInMinuti("11:45")) ? "primo" : "secondo";
}

// Usata per l'asse "app/auto" nei report: se il titolo/etichetta del
// modello contiene la parola "APP" viene classificato come "app",
// altrimenti "auto". Da verificare rispetto al criterio reale.
export function categoriaAppAutoAutomatica(mod) {
  if (!mod) return null;
  const t = `${mod.titolo || ""} ${mod.label || ""}`.toUpperCase();
  return t.includes("APP") ? "app" : "auto";
}

// Un modello conta come "turnazione standard 6h15" se la sua durata è
// esattamente 6h15 (375 minuti tra inizio e fine).
export function isModelloTurnazioneDefault(mod) {
  if (!mod || mod.tempo === "h24") return false;
  if (mod.tempo === "6h15") return true;
  return minutiTurnoModello(mod) === 375;
}

// Non risulta chiamata da nessuna parte nel codice disponibile: presente
// solo per soddisfare l'import. Ritorna la stessa cosa di getColorLabel.
export function getShiftBand(tIn, fasceAutomatiche) {
  return getColorLabel(tIn, fasceAutomatiche);
}

// ─────────────────────────────────────────────────────────────────────
// FESTIVITÀ — catalogo unico (nazionali + mobili + regionali + patroni)
// ─────────────────────────────────────────────────────────────────────
// Un solo elenco per TUTTE le festività selezionabili dall'utente in
// Impostazioni -> Festivi. Ogni voce ha una chiave stabile (`key`) che è
// ciò che viene salvato in store.nationalHolsEnabled / Supabase
// (national_hols_enabled): i nomi e le categorie possono cambiare senza
// rompere le preferenze già salvate, le chiavi no.
//
// Due forme possibili per la data:
//   - FISSA:  { m, d }            es. Natale { m:12, d:25 }
//   - MOBILE: { off: <giorni> }   offset in giorni rispetto alla Pasqua
//                                 di quell'anno (Pasquetta = off:1)
// Le mobili NON hanno data in catalogo: viene calcolata ogni volta per
// l'anno richiesto, quindi il ricalcolo annuale è automatico e non
// richiede alcun aggiornamento manuale del codice.
//
// Categorie (`cat`), usate solo per raggruppare la lista nella UI:
//   nazionale | mobile | regionale | patrono

// Domenica di Pasqua per l'anno indicato (calendario gregoriano,
// algoritmo di Meeus/Jones/Butcher). Restituisce { m, d } con mese
// 1-based, coerente con il resto del catalogo.
export function calcolaPasqua(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * mm + 114) / 31);
  const giorno = ((h + l - 7 * mm + 114) % 31) + 1;
  return { m: mese, d: giorno };
}

// Data ottenuta spostando la Pasqua di `off` giorni (off può essere
// negativo: Venerdì Santo = -2, Carnevale = -47).
function dataDaPasqua(year, off) {
  const p = calcolaPasqua(year);
  const dt = new Date(year, p.m - 1, p.d + off);
  return { m: dt.getMonth() + 1, d: dt.getDate() };
}

export const FESTIVITA_CATALOGO = [
  // ── Festività nazionali civili e religiose a data fissa ────────────
  { key:"capodanno",    cat:"nazionale", name:"Capodanno",                    m:1,  d:1  },
  { key:"epifania",     cat:"nazionale", name:"Epifania",                     m:1,  d:6  },
  { key:"liberazione",  cat:"nazionale", name:"Festa della Liberazione",      m:4,  d:25 },
  { key:"lavoro",       cat:"nazionale", name:"Festa dei Lavoratori",         m:5,  d:1  },
  { key:"repubblica",   cat:"nazionale", name:"Festa della Repubblica",       m:6,  d:2  },
  { key:"ferragosto",   cat:"nazionale", name:"Ferragosto — Assunzione",      m:8,  d:15 },
  { key:"ognissanti",   cat:"nazionale", name:"Ognissanti",                   m:11, d:1  },
  { key:"immacolata",   cat:"nazionale", name:"Immacolata Concezione",        m:12, d:8  },
  { key:"natale",       cat:"nazionale", name:"Natale",                       m:12, d:25 },
  { key:"santostefano", cat:"nazionale", name:"Santo Stefano",                m:12, d:26 },

  // ── Festività mobili legate alla Pasqua (ricalcolate ogni anno) ────
  { key:"carnevale",    cat:"mobile", name:"Martedì Grasso (Carnevale)",      off:-47 },
  { key:"ceneri",       cat:"mobile", name:"Mercoledì delle Ceneri",          off:-46 },
  { key:"domenicapalme",cat:"mobile", name:"Domenica delle Palme",            off:-7  },
  { key:"giovedisanto", cat:"mobile", name:"Giovedì Santo",                   off:-3  },
  { key:"venerdisanto", cat:"mobile", name:"Venerdì Santo",                   off:-2  },
  { key:"sabatosanto",  cat:"mobile", name:"Sabato Santo",                    off:-1  },
  { key:"pasqua",       cat:"mobile", name:"Pasqua",                          off:0   },
  { key:"pasquetta",    cat:"mobile", name:"Lunedì dell'Angelo (Pasquetta)",  off:1   },
  { key:"ascensione",   cat:"mobile", name:"Ascensione",                      off:39  },
  { key:"pentecoste",   cat:"mobile", name:"Pentecoste",                      off:49  },
  { key:"lunpentecoste",cat:"mobile", name:"Lunedì di Pentecoste",            off:50  },
  { key:"corpusdomini", cat:"mobile", name:"Corpus Domini",                   off:60  },

  // ── Ricorrenze regionali / statutarie ──────────────────────────────
  { key:"reg_sardegna", cat:"regionale", luogo:"Sardegna",  name:"Sa Die de sa Sardigna",          m:4,  d:28 },
  { key:"reg_sicilia",  cat:"regionale", luogo:"Sicilia",   name:"Autonomia siciliana",            m:5,  d:15 },
  { key:"reg_friuli",   cat:"regionale", luogo:"Friuli-VG", name:"Festa della Patria del Friuli",  m:4,  d:3  },
  { key:"reg_sudtirol", cat:"regionale", luogo:"Alto Adige",name:"Sacro Cuore di Gesù (Herz-Jesu)",m:6,  d:20 },
  { key:"reg_valdaosta",cat:"regionale", luogo:"Valle d'Aosta", name:"Sant'Orso",                  m:2,  d:1  },
  { key:"reg_trentino", cat:"regionale", luogo:"Trentino",  name:"San Vigilio",                    m:6,  d:26 },

  // ── Patroni: Italia e Europa ───────────────────────────────────────
  { key:"pat_italia",    cat:"patrono", luogo:"ITALIA",  name:"San Francesco d'Assisi — Patrono d'Italia", m:10, d:4  },
  { key:"pat_italia_cat",cat:"patrono", luogo:"ITALIA",  name:"Santa Caterina da Siena — Patrona d'Italia", m:4, d:29 },
  { key:"pat_padrepio",  cat:"patrono", luogo:"ITALIA",  name:"San Pio da Pietrelcina (Padre Pio)", m:9,  d:23 },
  { key:"pat_sanantonio",cat:"patrono", luogo:"ITALIA",  name:"Sant'Antonio Abate",                 m:1,  d:17 },
  { key:"pat_sangiuseppe",cat:"patrono",luogo:"ITALIA",  name:"San Giuseppe (Festa del Papà)",      m:3,  d:19 },

  // ── Patroni delle città (capoluoghi e principali centri) ───────────
  { key:"pat_agrigento",  cat:"patrono", luogo:"Agrigento",       name:"San Gerlando",                  m:2,  d:25 },
  { key:"pat_alessandria",cat:"patrono", luogo:"Alessandria",     name:"San Baudolino",                 m:11, d:10 },
  { key:"pat_ancona",     cat:"patrono", luogo:"Ancona",          name:"San Ciriaco",                   m:5,  d:4  },
  { key:"pat_aosta",      cat:"patrono", luogo:"Aosta",           name:"San Grato",                     m:9,  d:7  },
  { key:"pat_arezzo",     cat:"patrono", luogo:"Arezzo",          name:"San Donato",                    m:8,  d:7  },
  { key:"pat_ascoli",     cat:"patrono", luogo:"Ascoli Piceno",   name:"Sant'Emidio",                   m:8,  d:5  },
  { key:"pat_assisi",     cat:"patrono", luogo:"Assisi",          name:"San Francesco",                 m:10, d:4  },
  { key:"pat_asti",       cat:"patrono", luogo:"Asti",            name:"San Secondo",                   m:3,  d:30 },
  { key:"pat_avellino",   cat:"patrono", luogo:"Avellino",        name:"San Modestino",                 m:2,  d:14 },
  { key:"pat_bari",       cat:"patrono", luogo:"Bari",            name:"San Nicola",                    m:12, d:6  },
  { key:"pat_barletta",   cat:"patrono", luogo:"Barletta",        name:"San Ruggero",                   m:12, d:30 },
  { key:"pat_belluno",    cat:"patrono", luogo:"Belluno",         name:"San Martino",                   m:11, d:11 },
  { key:"pat_benevento",  cat:"patrono", luogo:"Benevento",       name:"San Bartolomeo",                m:8,  d:24 },
  { key:"pat_bergamo",    cat:"patrono", luogo:"Bergamo",         name:"Sant'Alessandro",               m:8,  d:26 },
  { key:"pat_biella",     cat:"patrono", luogo:"Biella",          name:"Santo Stefano",                 m:12, d:26 },
  { key:"pat_bologna",    cat:"patrono", luogo:"Bologna",         name:"San Petronio",                  m:10, d:4  },
  { key:"pat_bolzano",    cat:"patrono", luogo:"Bolzano",         name:"Santa Maria Assunta",           m:8,  d:15 },
  { key:"pat_brescia",    cat:"patrono", luogo:"Brescia",         name:"Santi Faustino e Giovita",      m:2,  d:15 },
  { key:"pat_brindisi",   cat:"patrono", luogo:"Brindisi",        name:"San Teodoro d'Amasea",          m:9,  d:7  },
  { key:"pat_cagliari",   cat:"patrono", luogo:"Cagliari",        name:"Sant'Efisio",                   m:5,  d:1  },
  { key:"pat_caltaniss",  cat:"patrono", luogo:"Caltanissetta",   name:"San Michele Arcangelo",         m:9,  d:29 },
  { key:"pat_campobasso", cat:"patrono", luogo:"Campobasso",      name:"San Giorgio",                   m:4,  d:23 },
  { key:"pat_caserta",    cat:"patrono", luogo:"Caserta",         name:"Sant'Anna",                     m:7,  d:26 },
  { key:"pat_catania",    cat:"patrono", luogo:"Catania",         name:"Sant'Agata",                    m:2,  d:5  },
  { key:"pat_catanzaro",  cat:"patrono", luogo:"Catanzaro",       name:"San Vitaliano",                 m:7,  d:16 },
  { key:"pat_chieti",     cat:"patrono", luogo:"Chieti",          name:"San Giustino",                  m:5,  d:11 },
  { key:"pat_como",       cat:"patrono", luogo:"Como",            name:"Sant'Abbondio",                 m:8,  d:31 },
  { key:"pat_cosenza",    cat:"patrono", luogo:"Cosenza",         name:"Madonna del Pilerio",           m:2,  d:12 },
  { key:"pat_cremona",    cat:"patrono", luogo:"Cremona",         name:"Sant'Omobono",                  m:11, d:13 },
  { key:"pat_crotone",    cat:"patrono", luogo:"Crotone",         name:"San Dionigi",                   m:10, d:9  },
  { key:"pat_cuneo",      cat:"patrono", luogo:"Cuneo",           name:"San Michele Arcangelo",         m:9,  d:29 },
  { key:"pat_enna",       cat:"patrono", luogo:"Enna",            name:"Maria SS. della Visitazione",   m:7,  d:2  },
  { key:"pat_ferrara",    cat:"patrono", luogo:"Ferrara",         name:"San Giorgio",                   m:4,  d:23 },
  { key:"pat_firenze",    cat:"patrono", luogo:"Firenze",         name:"San Giovanni Battista",         m:6,  d:24 },
  { key:"pat_foggia",     cat:"patrono", luogo:"Foggia",          name:"Madonna dei Sette Veli",        m:3,  d:22 },
  { key:"pat_forli",      cat:"patrono", luogo:"Forlì",           name:"Madonna del Fuoco",             m:2,  d:4  },
  { key:"pat_frosinone",  cat:"patrono", luogo:"Frosinone",       name:"San Silverio",                  m:6,  d:20 },
  { key:"pat_genova",     cat:"patrono", luogo:"Genova",          name:"San Giovanni Battista",         m:6,  d:24 },
  { key:"pat_gorizia",    cat:"patrono", luogo:"Gorizia",         name:"Santi Ilario e Taziano",        m:3,  d:16 },
  { key:"pat_grosseto",   cat:"patrono", luogo:"Grosseto",        name:"San Lorenzo",                   m:8,  d:10 },
  { key:"pat_imperia",    cat:"patrono", luogo:"Imperia",         name:"San Leonardo",                  m:11, d:6  },
  { key:"pat_isernia",    cat:"patrono", luogo:"Isernia",         name:"San Pietro Celestino",          m:5,  d:19 },
  { key:"pat_laquila",    cat:"patrono", luogo:"L'Aquila",        name:"San Massimo",                   m:6,  d:10 },
  { key:"pat_laspezia",   cat:"patrono", luogo:"La Spezia",       name:"San Giuseppe",                  m:3,  d:19 },
  { key:"pat_latina",     cat:"patrono", luogo:"Latina",          name:"San Marco",                     m:4,  d:25 },
  { key:"pat_lecce",      cat:"patrono", luogo:"Lecce",           name:"Sant'Oronzo",                   m:8,  d:26 },
  { key:"pat_lecco",      cat:"patrono", luogo:"Lecco",           name:"San Nicolò",                    m:12, d:6  },
  { key:"pat_livorno",    cat:"patrono", luogo:"Livorno",         name:"Santa Giulia",                  m:5,  d:22 },
  { key:"pat_lodi",       cat:"patrono", luogo:"Lodi",            name:"San Bassiano",                  m:1,  d:19 },
  { key:"pat_lucca",      cat:"patrono", luogo:"Lucca",           name:"San Paolino",                   m:7,  d:12 },
  { key:"pat_macerata",   cat:"patrono", luogo:"Macerata",        name:"San Giuliano",                  m:8,  d:31 },
  { key:"pat_mantova",    cat:"patrono", luogo:"Mantova",         name:"Sant'Anselmo",                  m:3,  d:18 },
  { key:"pat_massa",      cat:"patrono", luogo:"Massa",           name:"San Francesco",                 m:10, d:4  },
  { key:"pat_matera",     cat:"patrono", luogo:"Matera",          name:"Madonna della Bruna",           m:7,  d:2  },
  { key:"pat_messina",    cat:"patrono", luogo:"Messina",         name:"Madonna della Lettera",         m:6,  d:3  },
  { key:"pat_milano",     cat:"patrono", luogo:"Milano",          name:"Sant'Ambrogio",                 m:12, d:7  },
  { key:"pat_modena",     cat:"patrono", luogo:"Modena",          name:"San Geminiano",                 m:1,  d:31 },
  { key:"pat_monza",      cat:"patrono", luogo:"Monza",           name:"San Giovanni Battista",         m:6,  d:24 },
  { key:"pat_napoli",     cat:"patrono", luogo:"Napoli",          name:"San Gennaro",                   m:9,  d:19 },
  { key:"pat_novara",     cat:"patrono", luogo:"Novara",          name:"San Gaudenzio",                 m:1,  d:22 },
  { key:"pat_nuoro",      cat:"patrono", luogo:"Nuoro",           name:"Madonna delle Grazie",          m:9,  d:8  },
  { key:"pat_oristano",   cat:"patrono", luogo:"Oristano",        name:"Sant'Archelao",                 m:2,  d:13 },
  { key:"pat_padova",     cat:"patrono", luogo:"Padova",          name:"Sant'Antonio da Padova",        m:6,  d:13 },
  { key:"pat_palermo",    cat:"patrono", luogo:"Palermo",         name:"Santa Rosalia",                 m:7,  d:15 },
  { key:"pat_parma",      cat:"patrono", luogo:"Parma",           name:"Sant'Ilario",                   m:1,  d:13 },
  { key:"pat_pavia",      cat:"patrono", luogo:"Pavia",           name:"San Siro",                      m:12, d:9  },
  { key:"pat_perugia",    cat:"patrono", luogo:"Perugia",         name:"Sant'Ercolano",                 m:3,  d:1  },
  { key:"pat_pesaro",     cat:"patrono", luogo:"Pesaro",          name:"San Terenzio",                  m:9,  d:24 },
  { key:"pat_pescara",    cat:"patrono", luogo:"Pescara",         name:"San Cetteo",                    m:10, d:10 },
  { key:"pat_piacenza",   cat:"patrono", luogo:"Piacenza",        name:"Sant'Antonino",                 m:7,  d:4  },
  { key:"pat_pisa",       cat:"patrono", luogo:"Pisa",            name:"San Ranieri",                   m:6,  d:17 },
  { key:"pat_pistoia",    cat:"patrono", luogo:"Pistoia",         name:"San Jacopo",                    m:7,  d:25 },
  { key:"pat_pordenone",  cat:"patrono", luogo:"Pordenone",       name:"San Marco",                     m:4,  d:25 },
  { key:"pat_potenza",    cat:"patrono", luogo:"Potenza",         name:"San Gerardo",                   m:5,  d:30 },
  { key:"pat_prato",      cat:"patrono", luogo:"Prato",           name:"Santo Stefano",                 m:12, d:26 },
  { key:"pat_ragusa",     cat:"patrono", luogo:"Ragusa",          name:"San Giovanni Battista",         m:8,  d:29 },
  { key:"pat_ravenna",    cat:"patrono", luogo:"Ravenna",         name:"Sant'Apollinare",               m:7,  d:23 },
  { key:"pat_reggiocal",  cat:"patrono", luogo:"Reggio Calabria", name:"San Giorgio",                   m:4,  d:23 },
  { key:"pat_reggioem",   cat:"patrono", luogo:"Reggio Emilia",   name:"San Prospero",                  m:11, d:24 },
  { key:"pat_rieti",      cat:"patrono", luogo:"Rieti",           name:"Santa Barbara",                 m:12, d:4  },
  { key:"pat_rimini",     cat:"patrono", luogo:"Rimini",          name:"San Gaudenzio",                 m:10, d:14 },
  { key:"pat_roma",       cat:"patrono", luogo:"Roma",            name:"Santi Pietro e Paolo",          m:6,  d:29 },
  { key:"pat_rovigo",     cat:"patrono", luogo:"Rovigo",          name:"San Bellino",                   m:11, d:26 },
  { key:"pat_salerno",    cat:"patrono", luogo:"Salerno",         name:"San Matteo",                    m:9,  d:21 },
  { key:"pat_sassari",    cat:"patrono", luogo:"Sassari",         name:"San Nicola",                    m:12, d:6  },
  { key:"pat_savona",     cat:"patrono", luogo:"Savona",          name:"N.S. della Misericordia",       m:3,  d:18 },
  { key:"pat_siena",      cat:"patrono", luogo:"Siena",           name:"Sant'Ansano",                   m:12, d:1  },
  { key:"pat_siracusa",   cat:"patrono", luogo:"Siracusa",        name:"Santa Lucia",                   m:12, d:13 },
  { key:"pat_sondrio",    cat:"patrono", luogo:"Sondrio",         name:"Santi Gervasio e Protasio",     m:6,  d:19 },
  { key:"pat_taranto",    cat:"patrono", luogo:"Taranto",         name:"San Cataldo",                   m:5,  d:10 },
  { key:"pat_teramo",     cat:"patrono", luogo:"Teramo",          name:"San Berardo",                   m:12, d:19 },
  { key:"pat_terni",      cat:"patrono", luogo:"Terni",           name:"San Valentino",                 m:2,  d:14 },
  { key:"pat_torino",     cat:"patrono", luogo:"Torino",          name:"San Giovanni Battista",         m:6,  d:24 },
  { key:"pat_trapani",    cat:"patrono", luogo:"Trapani",         name:"Sant'Alberto degli Abati",      m:8,  d:7  },
  { key:"pat_trento",     cat:"patrono", luogo:"Trento",          name:"San Vigilio",                   m:6,  d:26 },
  { key:"pat_treviso",    cat:"patrono", luogo:"Treviso",         name:"San Liberale",                  m:4,  d:27 },
  { key:"pat_trieste",    cat:"patrono", luogo:"Trieste",         name:"San Giusto",                    m:11, d:3  },
  { key:"pat_udine",      cat:"patrono", luogo:"Udine",           name:"Santi Ermacora e Fortunato",    m:7,  d:12 },
  { key:"pat_varese",     cat:"patrono", luogo:"Varese",          name:"San Vittore",                   m:5,  d:8  },
  { key:"pat_venezia",    cat:"patrono", luogo:"Venezia",         name:"San Marco",                     m:4,  d:25 },
  { key:"pat_verbania",   cat:"patrono", luogo:"Verbania",        name:"San Vittore",                   m:5,  d:8  },
  { key:"pat_vercelli",   cat:"patrono", luogo:"Vercelli",        name:"Sant'Eusebio",                  m:8,  d:1  },
  { key:"pat_verona",     cat:"patrono", luogo:"Verona",          name:"San Zeno",                      m:5,  d:21 },
  { key:"pat_vibo",       cat:"patrono", luogo:"Vibo Valentia",   name:"Santa Maria Maggiore",          m:8,  d:5  },
  { key:"pat_vicenza",    cat:"patrono", luogo:"Vicenza",         name:"Madonna di Monte Berico",       m:9,  d:8  },
  { key:"pat_viterbo",    cat:"patrono", luogo:"Viterbo",         name:"Santa Rosa",                    m:9,  d:4  },
];

// Etichette leggibili delle categorie, per i titoli dei gruppi nella UI.
export const FESTIVITA_CATEGORIE = [
  { cat:"nazionale", label:"FESTIVITÀ NAZIONALI" },
  { cat:"mobile",    label:"FESTIVITÀ MOBILI (ricalcolate ogni anno)" },
  { cat:"regionale", label:"RICORRENZE REGIONALI" },
  { cat:"patrono",   label:"SANTI PATRONI — CITTÀ" },
];

// Chiavi attive di default (fallback di store.nationalHolsEnabled finché
// l'utente non personalizza la selezione in Impostazioni -> Festivi):
// le 10 festività nazionali riconosciute per legge più Pasqua e
// Pasquetta. I patroni restano spenti perché valgono solo nella propria
// città: è l'utente a scegliere la sua.
export const FESTIVITA_DEFAULT_ATTIVE = [
  "capodanno", "epifania", "pasqua", "pasquetta", "liberazione", "lavoro",
  "repubblica", "ferragosto", "ognissanti", "immacolata", "natale",
  "santostefano",
];

// Mantenuto per compatibilità con gli import esistenti: la stessa lista
// di patroni, derivata dal catalogo unico invece di essere duplicata.
export const SANTI_PATRONI_CITTA = FESTIVITA_CATALOGO
  .filter(f => f.cat === "patrono")
  .map(f => ({ citta: f.luogo, nome: f.name, d: f.d, m: f.m }));

// Cache per anno del catalogo risolto: resolveFestivitaCatalogo viene
// chiamata a ogni render del calendario e per ogni giorno da isFestivo,
// quindi ricalcolare Pasqua ogni volta sarebbe uno spreco.
const _catalogoPerAnno = new Map();

// Catalogo completo con le date CONCRETE dell'anno richiesto: le voci
// fisse riportano la loro m/d, quelle mobili la data calcolata a partire
// dalla Pasqua di quell'anno. Cambiando anno il ricalcolo è automatico.
export function resolveFestivitaCatalogo(year) {
  const y = Number(year) || new Date().getFullYear();
  if (_catalogoPerAnno.has(y)) return _catalogoPerAnno.get(y);
  const risolto = FESTIVITA_CATALOGO.map(f => {
    if (typeof f.off === "number") {
      const { m, d } = dataDaPasqua(y, f.off);
      return { ...f, m, d, y, mobile: true };
    }
    return { ...f, y, mobile: false };
  });
  _catalogoPerAnno.set(y, risolto);
  return risolto;
}

// Normalizza il parametro delle festività attive nelle tre forme
// accettate: array di chiavi, false (nessuna), true/undefined (usa le
// predefinite — NON tutto il catalogo, che includerebbe i patroni di
// ogni città d'Italia).
function chiaviAttive(nationalHolsEnabled) {
  if (nationalHolsEnabled === false) return [];
  if (Array.isArray(nationalHolsEnabled)) return nationalHolsEnabled;
  return FESTIVITA_DEFAULT_ATTIVE;
}

// Festività EFFETTIVAMENTE attive per un anno, con data risolta.
export function italianHols(year, nationalHolsEnabled = true) {
  const keys = chiaviAttive(nationalHolsEnabled);
  if (keys.length === 0) return [];
  return resolveFestivitaCatalogo(year).filter(f => keys.includes(f.key));
}

// nationalHolsEnabled: array di chiavi, oppure true/undefined (attive di
// default) o false (nessuna). extraHols: festivi PERSONALIZZATI definiti
// a mano dall'utente, nel formato salvato in store.extraHols
// ({name, d, m}, con m 1-based come inserito dall'utente — es. 9 per
// settembre: NON va convertito a 0-based, altrimenti il confronto con il
// mese del dateKey (anch'esso 1-based) fallisce sempre). Un extraHol può
// avere anche `y`: in quel caso vale solo per quell'anno (data personale
// non ricorrente), altrimenti si ripete ogni anno.
// Solo le FESTIVITA' (nazionali attive + personalizzate), senza considerare la domenica: serve a distinguere
// «domenica» da «festività» (es. fasce dell'indennità di servizio).
export function isFestivita(dateKey, nationalHolsEnabled = true, extraHols = []) {
  if (!dateKey) return false;
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return false;
  const keys = chiaviAttive(nationalHolsEnabled);
  if (keys.length > 0) {
    const attive = resolveFestivitaCatalogo(y).filter(f => keys.includes(f.key));
    if (attive.some(h => h.m === m && h.d === d)) return true;
  }
  return (extraHols || []).some(h =>
    !h.importante && +h.m === m && +h.d === d && (h.y == null || +h.y === y));
}

export function isFestivo(dateKey, nationalHolsEnabled = true, extraHols = []) {
  if (!dateKey) return false;
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return false;
  const dow = new Date(y, m - 1, d).getDay();
  if (dow === 0) return true; // domenica
  const keys = chiaviAttive(nationalHolsEnabled);
  if (keys.length > 0) {
    const attive = resolveFestivitaCatalogo(y).filter(f => keys.includes(f.key));
    if (attive.some(h => h.m === m && h.d === d)) return true;
  }
  // Le voci con importante:true sono i "giorni importanti" (⭐): non sono festivi.
  return (extraHols || []).some(h =>
    !h.importante && +h.m === m && +h.d === d && (h.y == null || +h.y === y));
}


// ─────────────────────────────────────────────────────────────────────
// LOCALSTORAGE — cache locale (calendari/eventi/modelli/impostazioni)
// ─────────────────────────────────────────────────────────────────────

// I dati dell'app stanno nell'archivio locale (vedi 48-archivio-locale.js): turnipm_locale_v1.

export function saveToLocalStorage(events, calendars, modelli, calId, extra = {}) {
  try {
    // Molte chiamate a questa funzione (es. dopo aggiungere/modificare un
    // singolo evento) passano solo events/calendars/modelli, SENZA extra
    // (impostazioni: tema, colori, fasce, festività attive...). Se qui
    // scrivessimo solo i campi ricevuti, ogni salvataggio "parziale"
    // cancellerebbe dalla cache le impostazioni salvate in precedenza
    // (es. da un caricamento completo), perché localStorage.setItem
    // sovrascrive l'intera voce. Per questo prima leggiamo quanto già
    // presente in cache e facciamo merge: i campi non passati in questa
    // chiamata restano quelli già salvati, invece di sparire — è proprio
    // questo il bug che causava il ritorno dei festivi/colori di default
    // al primo render, ad ogni piccola modifica successiva al calendario.
    let precedente = {};
    const raw = localStorage.getItem(chiaveArchivioLocale());
    if (raw) {
      precedente = JSON.parse(raw);
      if (!precedente || typeof precedente !== "object" || Array.isArray(precedente)) {
        throw new Error("Cache locale esistente non valida: scrittura annullata per proteggere i dati.");
      }
    }
    // Rete di sicurezza: un valore NON passato (undefined) non deve mai cancellare
    // quello già in cache (prima, un "modelli" undefined azzerava tutti i modelli
    // salvati sul dispositivo: al riavvio senza rete sparivano).
    const payload = {
      ...precedente,
      ...(events !== undefined ? { events } : {}),
      ...(calendars !== undefined ? { calendars } : {}),
      ...(modelli !== undefined ? { modelli } : {}),
      ...(calId !== undefined ? { calId } : {}),
      ...extra, _savedAt: Date.now(),
    };
    // Il Log nasce da qui, nel momento in cui il dato viene salvato in locale:
    // si registra solo ciò che è davvero cambiato rispetto alla cache precedente.
    registraDifferenzeLocali(precedente, { events: payload.events, calendars: payload.calendars, modelli: payload.modelli });
    localStorage.setItem(chiaveArchivioLocale(), JSON.stringify(payload));
    confermaPersistenzaLocale(chiaveArchivioLocale());
    aggiornaRegistroEventi(payload.events); // registro dell'ultimo salvataggio riuscito (controllo all'avvio)
    return true;
  } catch (e) {
    registraErrorePersistenzaLocale(chiaveArchivioLocale(), e);
    console.warn("saveToLocalStorage fallito:", e);
    return false;
  }
}

export function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(chiaveArchivioLocale());
    if (!raw) return null;
    const dati = JSON.parse(raw);
    if (!dati || typeof dati !== "object" || Array.isArray(dati)) throw new Error("Cache locale non valida.");
    return dati;
  } catch (e) {
    registraErrorePersistenzaLocale(chiaveArchivioLocale(), e);
    return null;
  }
}

// <<EXTRAHOLS_OPS
// GIORNI IMPORTANTI (stella + motivo) e FESTIVI PERSONALI: prima in locale, poi su Supabase.
// Ogni modifica viene scritta SUBITO nella cache locale e registrata come "operazione" in coda
// (per giorno, non per intero elenco). Quando c'e' linea l'operazione viene applicata all'elenco
// che c'e' sul server in quel momento: cosi' le modifiche fatte da telefono e da PC si sommano
// invece di sovrascriversi, e nulla va perso se si e' senza connessione.
const LS_EXTRAHOLS_OPS = "turnipm_extrahols_ops_v1";
export function leggiOpExtraHols() {
  try {
    const v = JSON.parse(localStorage.getItem(LS_EXTRAHOLS_OPS) || "[]");
    if (!Array.isArray(v)) throw new Error("Coda giorni importanti non valida.");
    return v;
  }
  catch (e) { registraErrorePersistenzaLocale(LS_EXTRAHOLS_OPS, e); return []; }
}
export function scriviOpExtraHols(ops) {
  try { localStorage.setItem(LS_EXTRAHOLS_OPS, JSON.stringify(ops || [])); confermaPersistenzaLocale(LS_EXTRAHOLS_OPS); return true; }
  catch (e) { registraErrorePersistenzaLocale(LS_EXTRAHOLS_OPS, e); console.warn("scriviOpExtraHols fallito:", e); return false; }
}
export function chiaveVoceExtraHols(h) {
  if (!h) return "";
  return h.importante ? `I|${h.y}|${h.m}|${h.d}` : `F|${h.name}|${h.y ?? ""}|${h.m}|${h.d}`;
}
export function applicaOpExtraHols(lista, ops) {
  const l = [...(lista || [])];
  for (const o of (ops || [])) {
    const k = chiaveVoceExtraHols(o.voce);
    const idx = l.findIndex(h => chiaveVoceExtraHols(h) === k);
    if (o.op === "del") { if (idx >= 0) l.splice(idx, 1); }
    else if (idx >= 0) l[idx] = o.voce;
    else l.push(o.voce);
  }
  return l;
}
export function diffExtraHolsInOps(vecchia, nuova) {
  const mV = new Map((vecchia || []).map(h => [chiaveVoceExtraHols(h), h]));
  const mN = new Map((nuova || []).map(h => [chiaveVoceExtraHols(h), h]));
  const nuovoId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ops = [];
  for (const [k, h] of mN) if (!mV.has(k) || JSON.stringify(mV.get(k)) !== JSON.stringify(h)) ops.push({ id: nuovoId(), op: "set", voce: h, ts: Date.now() });
  for (const [k, h] of mV) if (!mN.has(k)) ops.push({ id: nuovoId(), op: "del", voce: h, ts: Date.now() });
  return ops;
}
export function saveExtraHolsLocale(extraHols) {
  try {
    let precedente = {};
    const raw = localStorage.getItem(chiaveArchivioLocale());
    if (raw) {
      precedente = JSON.parse(raw);
      if (!precedente || typeof precedente !== "object" || Array.isArray(precedente)) throw new Error("Cache locale non valida.");
    }
    localStorage.setItem(chiaveArchivioLocale(), JSON.stringify({ ...precedente, extraHols, _savedAt: Date.now() }));
    confermaPersistenzaLocale(chiaveArchivioLocale());
    return true;
  } catch (e) { registraErrorePersistenzaLocale(chiaveArchivioLocale(), e); console.warn("saveExtraHolsLocale fallito:", e); return false; }
}
// EXTRAHOLS_OPS>>

// Salva nella STESSA cache (turnipm_cache_v1, merge come saveToLocalStorage)
// i dati che prima esistevano SOLO in RAM perché arrivavano unicamente da
// Supabase ad ogni avvio: rotazioni, colori extra, autocomplete, indennità,
// valore ticket, configurazioni conteggio ed elenco dei report. Senza questo, un riavvio
// dell'app senza connessione li faceva ripartire vuoti anche se l'utente
// li aveva già impostati — l'app deve restare funzionante offline dopo il primo render.
// Per i dati gestiti da stato, la chiama l'useEffect in 06-Logica.jsx; saveSettings
// la usa direttamente per report e configurazioni, prima dell'invio remoto.
export function saveDatiSessioneLocale({ rotazioni, coloriExtra, gruppi, autocompleteValori, indennita, valoreTicket, conteggioConfigs, reports }) {
  try {
    let precedente = {};
    const raw = localStorage.getItem(chiaveArchivioLocale());
    if (raw) {
      precedente = JSON.parse(raw);
      if (!precedente || typeof precedente !== "object" || Array.isArray(precedente)) throw new Error("Cache locale non valida.");
    }
    const payload = {
      ...precedente,
      ...(rotazioni !== undefined ? { rotazioni } : {}),
      ...(coloriExtra !== undefined ? { coloriExtra } : {}),
      ...(gruppi !== undefined ? { gruppi } : {}),
      ...(autocompleteValori !== undefined ? { autocompleteValori } : {}),
      ...(indennita !== undefined ? { indennita } : {}),
      ...(valoreTicket !== undefined ? { valoreTicket } : {}),
      ...(conteggioConfigs !== undefined ? { conteggioConfigs } : {}),
      ...(reports !== undefined ? { reports } : {}),
      _savedAt: Date.now(),
    };
    localStorage.setItem(chiaveArchivioLocale(), JSON.stringify(payload));
    confermaPersistenzaLocale(chiaveArchivioLocale());
    return true;
  } catch (e) {
    registraErrorePersistenzaLocale(chiaveArchivioLocale(), e);
    console.warn("saveDatiSessioneLocale fallito:", e);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────
// BACKUP LOCALE COMPLETO — export/import, indipendente da Supabase.
// ─────────────────────────────────────────────────────────────────────
// Legge/scrive le chiavi applicative locali, escludendo identità del device,
// cursori e code di sincronizzazione che non devono essere copiati su un altro dispositivo.
const BACKUP_LOCALE_VERSIONE = 1;

// Categorie selezionabili per il backup: ogni voce elenca i CAMPI dentro
// turnipm_cache_v1 che rappresenta (la cache principale mescola più tipi
// di dato nella stessa chiave localStorage), più eventuali CHIAVI intere
// di localStorage a sé stanti (log, coda sync...). "obbligatorio: true"
// segna le categorie che, se disattivate, romperebbero la coerenza di un
// import successivo (es. escludere "calendari" ma includere "eventi" che
// li referenziano) — restano selezionabili ma con un avviso, non bloccate,
// perché un export mirato (es. solo per ispezionare) può comunque avere
// senso senza quel vincolo.
// Anticipate qui (erano dichiarate più sotto, vicino alle funzioni di
// log): servono a CATEGORIE_BACKUP_LOCALE qui sotto. In JS, una `const` di
// modulo referenziata PRIMA della propria dichiarazione testuale genera un
// ReferenceError al caricamento del modulo (temporal dead zone) — la
// prima stesura di questo file aveva CATEGORIE_BACKUP_LOCALE sopra queste
// costanti e mandava in crash l'intera app all'avvio.
const LS_LOG_ERRORI_KEY = "turnipm_log_errori_v1";
const LS_ERRORI_SILENZIATI_KEY = "turnipm_errori_silenziati_v1";
const LS_CODA_SYNC_KEY = "turnipm_coda_sync_v1";
const LS_REGISTRO_IMPORT_KEY = "turnipm_registro_import_v1";
const CHIAVI_NON_TRASFERIBILI = new Set([
  "turnipm_id_dispositivo", "turnipm_dispositivo_in_modifica_v1", "turnipm_device_revision_v1",
  "turnipm_sync_cursore", "turnipm_base_conteggio_configs_v1", "turnipm_coda_sync_v1",
  "turnipm_extrahols_ops_v1", "turnipm_pull_da_supabase", "turnipm_gruppi_caricati_v1",
  "turnipm_sync_conflitto_locale_v1", "turnipm_sheets_config_v1",
]);

export const CATEGORIE_BACKUP_LOCALE = [
  { id: "calendari", label: "Calendari", campiCache: ["calendars"], obbligatorio: true },
  { id: "eventi", label: "Eventi/turni", campiCache: ["events"], obbligatorio: true },
  { id: "modelli", label: "Modelli", campiCache: ["modelli","gruppi"], obbligatorio: true },
  { id: "rotazioni", label: "Rotazioni", campiCache: ["rotazioni"] },
  { id: "coloriIndennita", label: "Colori extra e indennità", campiCache: ["coloriExtra","indennita","valoreTicket","conteggioConfigs"] },
  { id: "autocomplete", label: "Autocomplete (suggerimenti)", campiCache: ["autocompleteValori"] },
  { id: "impostazioni", label: "Impostazioni e aspetto", campiCache: ["theme","extraHols","fasceAutomatiche","sundayColor","holidayColor","nationalHolsEnabled","calEventRows","calRow1Field","calRow2Field","reportSettings","calId"] },
  { id: "report", label: "Report salvati", campiCache: ["reports"] },
  { id: "logTecnici", label: "Log ed errori (tecnico)", chiaviIntere: [LS_LOG_ERRORI_KEY, LS_ERRORI_SILENZIATI_KEY, LS_CODA_SYNC_KEY, LS_REGISTRO_IMPORT_KEY] },
];

// dataInizio/dataFine (stringhe "YYYY-MM-DD", opzionali): se presenti,
// filtrano SOLO gli eventi dentro la cache principale (turnipm_cache_v1),
// che sono organizzati come { [dateKey]: { [calendarId]: [eventi] } } con
// dateKey nello stesso formato "YYYY-MM-DD" — il confronto è quindi un
// confronto di stringhe, corretto perché il formato è a lunghezza fissa e
// ordinabile lessicograficamente.
//
// categorie (array di id da CATEGORIE_BACKUP_LOCALE, opzionale): se
// presente, include SOLO i campi delle categorie scelte. Le chiavi di
// localStorage non coperte da nessuna categoria elencata sopra (es.
// syncMode, cache_selectedCalIds, disposizioneModelliBackup...) sono
// sempre incluse comunque: sono impostazioni minori/di sessione, non dati
// dell'utente da poter escludere consapevolmente, ed escluderle non
// avrebbe un beneficio reale mentre rischierebbe comportamenti strani al
// riavvio dopo un import parziale.
export function esportaBackupLocaleCompleto({ dataInizio = "", dataFine = "", categorie = null } = {}) {
  const filtraPerData = !!(dataInizio || dataFine);
  const filtraPerCategoria = Array.isArray(categorie);
  const categorieSelezionate = filtraPerCategoria ? new Set(categorie) : null;

  // Campi cache da includere e chiavi intere da escludere, derivati dalle
  // categorie scelte (solo se il filtro categoria è attivo).
  let campiCacheInclusi = null; // null = tutti
  let chiaviIntereEscluse = new Set();
  if (filtraPerCategoria) {
    for (const cat of CATEGORIE_BACKUP_LOCALE) {
      if (categorieSelezionate.has(cat.id)) continue;
      (cat.chiaviIntere||[]).forEach(k=>chiaviIntereEscluse.add(k));
    }
    campiCacheInclusi = new Set();
    for (const cat of CATEGORIE_BACKUP_LOCALE) {
      if (categorieSelezionate.has(cat.id)) {
        (cat.campiCache||[]).forEach(c=>campiCacheInclusi.add(c));
      }
    }
  }

  const chiaveDatiApp = chiaveArchivioLocale();
  const chiavi = {};
  let nChiavi = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k == null) continue;
      if (CHIAVI_NON_TRASFERIBILI.has(k)) continue;
      if (filtraPerCategoria && chiaviIntereEscluse.has(k)) continue; // categoria "log tecnici" ecc. deselezionata
      let valoreGrezzo = null;
      try { valoreGrezzo = localStorage.getItem(k); } catch { continue; }
      if (valoreGrezzo == null) continue;
      // Ogni valore viene salvato così com'è (stringa grezza) E, quando è
      // JSON valido, anche già parsato: questo rende il file leggibile e
      // ispezionabile da un umano (utile per verificare "c'è davvero
      // tutto?" aprendo il .json in un editor), mentre l'import userà
      // sempre e solo il valore grezzo per scrivere su localStorage,
      // garantendo un ripristino byte-per-byte identico all'originale.
      let valoreJson = undefined;
      try { valoreJson = JSON.parse(valoreGrezzo); } catch { /* non è JSON: resta solo grezzo, va bene comunque */ }

      if (k === chiaveDatiApp && valoreJson && typeof valoreJson === "object") {
        let cacheRisultante = valoreJson;

        if (filtraPerData) {
          // Struttura reale (confermata in 06-Logica.jsx, caricamento da
          // Supabase): events = { [dateKey]: { [calendarId]: [eventi] } } —
          // la DATA è la chiave esterna, il calendario quella interna. La
          // primissima versione di questo filtro aveva le due chiavi
          // invertite: confrontava un id calendario con una stringa data,
          // il confronto falliva sempre e il filtro svuotava
          // silenziosamente tutti gli eventi anche con un periodo che li
          // copriva tutti (es. dal 2023 a oggi → 0 eventi).
          const eventsOriginali = cacheRisultante.events || {};
          const eventsFiltrati = {};
          for (const dateKey of Object.keys(eventsOriginali)) {
            const dentroInizio = !dataInizio || dateKey >= dataInizio;
            const dentroFine = !dataFine || dateKey <= dataFine;
            if (dentroInizio && dentroFine) eventsFiltrati[dateKey] = eventsOriginali[dateKey];
          }
          cacheRisultante = { ...cacheRisultante, events: eventsFiltrati };
        }

        if (filtraPerCategoria) {
          // Tiene solo i campi delle categorie selezionate, cancellando
          // (impostando a un valore vuoto coerente col tipo) quelli delle
          // categorie escluse, invece di rimuovere la chiave: un import
          // successivo che fa merge con una cache preesistente (vedi
          // saveToLocalStorage) si aspetta comunque la forma giusta, non
          // "undefined" per un campo che il resto del codice legge sempre
          // come oggetto o array.
          const cacheFiltrataCategorie = {};
          for (const campo of Object.keys(cacheRisultante)) {
            if (campo.startsWith("_")) { cacheFiltrataCategorie[campo] = cacheRisultante[campo]; continue; } // meta-campi tecnici (_savedAt...)
            if (campiCacheInclusi.has(campo)) cacheFiltrataCategorie[campo] = cacheRisultante[campo];
          }
          cacheRisultante = cacheFiltrataCategorie;
        }

        valoreJson = cacheRisultante;
        valoreGrezzo = JSON.stringify(cacheRisultante);
      }

      chiavi[k] = { grezzo: valoreGrezzo, ...(valoreJson !== undefined ? { json: valoreJson } : {}) };
      nChiavi++;
    }
  } catch (e) {
    console.warn("esportaBackupLocaleCompleto: errore durante la scansione di localStorage:", e);
  }
  return {
    _tipo: "turnipm_backup_locale",
    _versione: BACKUP_LOCALE_VERSIONE,
    _esportatoIl: new Date().toISOString(),
    _numeroChiavi: nChiavi,
    _filtroPeriodo: filtraPerData ? { dataInizio: dataInizio||null, dataFine: dataFine||null } : null,
    _filtroCategorie: filtraPerCategoria ? categorie : null,
    localStorage: chiavi,
  };
}

// Scrive 1:1 ogni chiave del backup in localStorage (sovrascrivendo quelle
// esistenti con lo stesso nome), poi disattiva syncMode per evitare che al
// prossimo avvio Supabase (se e quando torna la linea) sovrascriva quanto
// appena ripristinato prima che l'utente abbia potuto verificarlo o
// riportarlo lui stesso sul cloud. Ritorna un riepilogo (quante chiavi
// scritte, eventuali errori) invece di lanciare eccezioni silenziose, così
// chi chiama questa funzione può mostrare un esito chiaro all'utente.
export function importaBackupLocaleCompleto(backup) {
  const risultato = { ok: false, chiaviScritte: 0, chiaviTotali: 0, errori: [], messaggio: "", filtroPeriodo: null };
  if (!backup || typeof backup !== "object" || backup._tipo !== "turnipm_backup_locale" || !backup.localStorage) {
    risultato.messaggio = "Il file selezionato non è un backup locale valido di questa app.";
    return risultato;
  }
  risultato.filtroPeriodo = backup._filtroPeriodo || null;
  const chiavi = backup.localStorage;
  const nomiChiavi = Object.keys(chiavi);
  const trasferibili = nomiChiavi.filter(k=>!CHIAVI_NON_TRASFERIBILI.has(k));
  risultato.chiaviTotali = trasferibili.length;
  for (const k of trasferibili) {
    try {
      const voce = chiavi[k];
      // grezzo è la fonte di verità per l'import: è esattamente ciò che
      // c'era in localStorage al momento dell'export, senza passare da un
      // giro di JSON.parse/stringify che potrebbe alterare formattazione
      // o precisione numerica di casi limite.
      const valore = (voce && typeof voce === "object" && "grezzo" in voce) ? voce.grezzo : JSON.stringify(voce);
      localStorage.setItem(normalizzaChiaveArchivio(k), valore);
      risultato.chiaviScritte++;
    } catch (e) {
      risultato.errori.push({ chiave: k, errore: String(e && e.message || e) });
    }
  }
  // Sync disattivata dopo l'import: i dati locali appena ripristinati
  // restano quelli in uso finché l'utente stesso non riaccende la
  // sincronizzazione (vedi toggle in Impostazioni), invece di rischiare
  // che un successivo avvio online li sovrascriva silenziosamente.
  try { localStorage.setItem("syncMode", "off"); } catch { /* non bloccante */ }
  risultato.ok = risultato.errori.length === 0;
  risultato.messaggio = risultato.ok
    ? `Importazione completata: ${risultato.chiaviScritte} elementi ripristinati. Sincronizzazione con Supabase disattivata: riattivala dalle Impostazioni quando vuoi tornare a sincronizzare.`
    : `Importati ${risultato.chiaviScritte}/${risultato.chiaviTotali} elementi, con ${risultato.errori.length} errori. Sincronizzazione con Supabase disattivata.`;
  return risultato;
}

// Svuota solo la cache locale dei dati app (eventi/calendari/modelli),
// usata prima di forzare un ricaricamento completo dal server. Non tocca
// log errori, coda sync o altre chiavi: quelle restano gestite dalle loro
// funzioni dedicate.
export function clearLocalStorageCache() {
  try {
    registraTracce([{ ts: Date.now(), categoria: "Cache", testo: "SVUOTA CACHE: cancellato l'archivio locale dei dati (tasto dell'app)" }]);
    localStorage.removeItem(chiaveArchivioLocale());
  } catch (e) {
    console.warn("clearLocalStorageCache fallito:", e);
  }
}


// ─────────────────────────────────────────────────────────────────────
// ERRORI — coda per il modale, log persistente, silenziamento per
// contesto, listener registrabile dal componente principale.
// ─────────────────────────────────────────────────────────────────────
// (LS_LOG_ERRORI_KEY, LS_ERRORI_SILENZIATI_KEY, LS_CODA_SYNC_KEY sono
// dichiarate più sopra, vicino a CATEGORIE_BACKUP_LOCALE che le usa prima
// di questo punto nel file — vedi commento lì.)

let _listenerCodaErrori = null;

export function registraListenerCodaErrori(cb) {
  _listenerCodaErrori = cb || null;
}

const MAX_VOCI_LOG = 1000;      // numero massimo di voci del Log
const MAX_BYTE_LOG = 200000;    // ~200 KB: oltre, si scartano prime le voci piu' vecchie
function scriviVociLog(voci) {
  try {
    const log = leggiLogErrori();
    for (const voce of voci) {
      log.push(voce);
      // Ogni voce ha un id e viene marcata "da inviare" alla tabella log_attivita di Supabase.
      if (voce && typeof voce === "object") {
        if (!voce.id) voce.id = generaIdLocale();
        voce._dirty = true; voce._rev = (voce._rev || 0) + 1;
      }
    }
    // Oltre i limiti si scartano per prime le operazioni piu' vecchie (frequenti e
    // meno critiche): gli errori restano il piu' a lungo possibile.
    const togliOperazioni = (lista, quante) => {
      let da = quante;
      const dopo = lista.filter(v => {
        if (da > 0 && v && v.tipo === "operazione") { da--; return false; }
        return true;
      });
      return da > 0 ? dopo.slice(da) : dopo;
    };
    let tagliato = log;
    if (tagliato.length > MAX_VOCI_LOG) tagliato = togliOperazioni(tagliato, tagliato.length - MAX_VOCI_LOG);
    let json = JSON.stringify(tagliato);
    while (json.length > MAX_BYTE_LOG && tagliato.length > 100) {
      tagliato = togliOperazioni(tagliato, Math.max(10, Math.floor(tagliato.length * 0.05)));
      json = JSON.stringify(tagliato);
    }
    localStorage.setItem(LS_LOG_ERRORI_KEY, json);
    confermaPersistenzaLocale(LS_LOG_ERRORI_KEY);
    notificaLogSync();
  } catch (e) {
    registraErrorePersistenzaLocale(LS_LOG_ERRORI_KEY, e);
    console.warn("scriviLogErrori fallito:", e);
  }
}
function scriviLogErrori(voce) { scriviVociLog([voce]); }

// Scatola nera: gruppo di tracce (pagine, tocchi, ciclo di vita) scritto in UNA sola volta.
export function registraTracce(tracce) {
  if (!Array.isArray(tracce) || !tracce.length) return;
  const dispositivo = idDispositivo();
  scriviVociLog(tracce.map(t => ({
    id: generaIdLocale(), ts: new Date(t.ts).toISOString(), tipo: "operazione",
    contesto: `Traccia · ${t.categoria}`, message: t.testo, chiave: `traccia|${t.categoria}|${t.ts}`,
    conteggio: 1, dettagli: [], dettagliTotali: 0, idsAttesa: [], idsTotali: 0, idsFacoltativi: [], idsFacoltativiTot: 0,
    origine: "locale", dispositivo, inCoda: false,
  })));
}

export function leggiLogErrori() {
  try {
    const raw = localStorage.getItem(LS_LOG_ERRORI_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    registraErrorePersistenzaLocale(LS_LOG_ERRORI_KEY, e);
    return [];
  }
}

export function cancellaLogErrori() {
  try {
    localStorage.removeItem(LS_LOG_ERRORI_KEY);
  } catch (e) {
    console.warn("cancellaLogErrori fallito:", e);
  }
}

export function leggiErroriSilenziati() {
  try {
    const raw = localStorage.getItem(LS_ERRORI_SILENZIATI_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function impostaSilenziamentoErrore(contesto, silenziato) {
  try {
    const attuali = leggiErroriSilenziati();
    const senza = attuali.filter(c => c !== contesto);
    const nuovi = silenziato ? [...senza, contesto] : senza;
    localStorage.setItem(LS_ERRORI_SILENZIATI_KEY, JSON.stringify(nuovi));
  } catch (e) {
    console.warn("impostaSilenziamentoErrore fallito:", e);
  }
}

// segnala un errore: lo scrive sempre nel Log persistente, e — se il
// contesto non è stato silenziato dall'utente — lo accoda anche per il
// modale a schermo tramite il listener registrato dal componente App.
export function segnalaErrore(error, contesto) {
  if (error && error.backupDisattivato) return; // backup Supabase non collegato: non e' un errore
  const voce = {
    id: generaIdLocale(),
    ts: new Date().toISOString(),
    contesto,
    message: error?.message || String(error || "Errore sconosciuto"),
    dispositivo: idDispositivo(),
  };
  scriviLogErrori(voce);
  const silenziati = leggiErroriSilenziati();
  if (!silenziati.includes(contesto) && _listenerCodaErrori) {
    _listenerCodaErrori(voce);
  }
  console.error(`[${contesto}]`, error);
}

// Come segnalaErrore, ma non apre mai il modale — solo Log. Usata nei
// cicli dove serve un riepilogo unico invece di N popup.
export function segnalaErroreSoloLog(error, contesto) {
  if (error && error.backupDisattivato) return; // backup Supabase non collegato: non e' un errore
  const voce = {
    id: generaIdLocale(),
    ts: new Date().toISOString(),
    contesto,
    message: error?.message || String(error || "Errore sconosciuto"),
    dispositivo: idDispositivo(),
  };
  scriviLogErrori(voce);
  console.error(`[${contesto}] (solo log)`, error);
}

// ─────────────────────────────────────────────────────────────────────
// CONTROLLO STRUTTURA SUPABASE
// Verifica (in sola lettura) che tutte le tabelle usate dall'app e la
// funzione get_user_data esistano. Le tabelle mancanti sono una causa di
// conflitti di sincronizzazione. Risultato nel Log (contesto "Controllo Supabase").
// ─────────────────────────────────────────────────────────────────────
export const CONTESTO_CONTROLLO_SUPABASE = "Controllo Supabase";
export const TABELLE_SUPABASE_ATTESE = [
  "calendars","events","modelli","rotazioni","user_settings","backups",
  "autocomplete_valori","disposizione_auto","log_attivita","modelli_sortorder_backup",
  "impostazioni_backup","colori","gruppi_modelli",
];
const COLONNE_SUPABASE_ATTESE = {
  gruppi_modelli: ["ordine_modelli"],
};
function classificaErroreSupabase(err){
  const code = String(err?.code||""); const msg = String(err?.message||"");
  if(code==="42P01" || code==="PGRST205" || code==="PGRST202" || /does not exist|could not find the (table|column|function)/i.test(msg)) return "mancante";
  if(code==="42501" || /permission denied|row-level security/i.test(msg)) return "permessi";
  return "errore";
}
export async function verificaStrutturaSupabase(supabase, userId, { popup=true } = {}){
  const problemi = []; // { nome, tipo, dettaglio }
  for(const t of TABELLE_SUPABASE_ATTESE){
    try{
      const { error } = await supabase.from(t).select("*", { head:true }).limit(1);
      if(error){
        problemi.push({ nome:t, tipo:classificaErroreSupabase(error), dettaglio:error.message||error.code||"" });
        continue;
      }
      for(const colonna of COLONNE_SUPABASE_ATTESE[t]||[]){
        const { error:erroreColonna } = await supabase.from(t).select(colonna, { head:true }).limit(1);
        if(erroreColonna) problemi.push({
          nome:`${t}.${colonna}`,
          tipo:classificaErroreSupabase(erroreColonna),
          dettaglio:erroreColonna.message||erroreColonna.code||"",
          sql: t==="gruppi_modelli" && colonna==="ordine_modelli"
            ? "ALTER TABLE public.gruppi_modelli ADD COLUMN IF NOT EXISTS ordine_modelli TEXT NOT NULL DEFAULT 'manuale' CHECK (ordine_modelli IN ('manuale', 'orario', 'alfabetico'));"
            : null,
        });
      }
    }catch(e){ problemi.push({ nome:t, tipo:"errore", dettaglio:e?.message||String(e) }); }
  }
  try{
    const { error } = await supabase.rpc("get_user_data", { p_user_id:userId }, { head:true });
    if(error) problemi.push({ nome:"get_user_data (funzione)", tipo:classificaErroreSupabase(error), dettaglio:error.message||error.code||"" });
  }catch(e){ problemi.push({ nome:"get_user_data (funzione)", tipo:"errore", dettaglio:e?.message||String(e) }); }

  try{ localStorage.setItem("turnipm_check_struttura_ts", String(Date.now())); }catch(e){}
  const ts = new Date().toISOString();
  if(problemi.length===0){
    scriviLogErrori({ id:generaIdLocale(), ts, contesto:CONTESTO_CONTROLLO_SUPABASE, tipo:"controllo",
      message:`✅ Struttura OK: ${TABELLE_SUPABASE_ATTESE.length} tabelle, colonne verificate e funzione get_user_data presenti.` });
    return { ok:true, problemi };
  }
  const icona = {mancante:"❌ mancante", permessi:"⚠️ senza permessi", errore:"⚠️ errore"};
  const righe = problemi.map(x=>`${icona[x.tipo]||x.tipo}: ${x.nome}${x.dettaglio?` — ${x.dettaglio}`:""}`);
  problemi.forEach(x=>{
    scriviLogErrori({ id:generaIdLocale(), ts, contesto:CONTESTO_CONTROLLO_SUPABASE,
      message:`${icona[x.tipo]||x.tipo}: ${x.nome}${x.dettaglio?` — ${x.dettaglio}`:""}` });
  });
  if(popup) segnalaErrore(new Error(`Supabase: struttura incompleta (${problemi.length}).\n`+righe.join("\n")), CONTESTO_CONTROLLO_SUPABASE);
  return { ok:false, problemi };
}

// ─────────────────────────────────────────────────────────────────────
// REGISTRO DELLE OPERAZIONI (log attività)
// Nasce nel momento in cui un dato viene SALVATO IN LOCALE: saveToLocalStorage
// confronta la cache precedente con quella nuova e scrive nel Log solo ciò che
// è davvero cambiato (turni, modelli, calendari), con l'elenco preciso.
// Ogni voce ha due spunte:
//   💾 locale  → il dato è già nella cache del dispositivo (nasce con la voce)
//   ☁️ Supabase → si completa quando Supabase conferma ogni singola riga
// Le voci vengono inviate anche alla tabella "log_attivita" di Supabase.
// ─────────────────────────────────────────────────────────────────────
const MAX_DETTAGLI = 400;
const MAX_IDS_ATTESA = 2000;

let _listenerLogSync = null;
export function registraListenerLogSync(cb) { _listenerLogSync = typeof cb === "function" ? cb : null; }
function notificaLogSync() { try { if (_listenerLogSync) _listenerLogSync(); } catch { /* non blocca */ } }

function sporca(v) { v._dirty = true; v._rev = (v._rev || 0) + 1; }

function salvaLogCompleto(log) {
  try {
    localStorage.setItem(LS_LOG_ERRORI_KEY, JSON.stringify(log));
    confermaPersistenzaLocale(LS_LOG_ERRORI_KEY);
    notificaLogSync();
  } catch (e) { registraErrorePersistenzaLocale(LS_LOG_ERRORI_KEY, e); console.warn("salvaLogCompleto fallito:", e); }
}

// Righe già confermate da Supabase (serve quando il salvataggio remoto avviene
// PRIMA di quello locale: la voce nasce già con la spunta completa).
const _confermati = new Map();
function giaConfermato(id) { const t = _confermati.get(String(id)); return !!t && (Date.now() - t) < 600000; }

let _contestoLog = null;
export function segnaContestoLog(testo) { _contestoLog = { testo, ts: Date.now() }; }
let _sorgenteLog = "locale";
export function impostaSorgenteLog(s) { _sorgenteLog = s || "locale"; }

const forma = (n, sing, plur) => `${n} ${n === 1 ? sing : plur}`;
function testoRiepilogo(etichetta, c) {
  const p = [];
  if (c.aggiunti) p.push(forma(c.aggiunti, "aggiunto", "aggiunti"));
  if (c.eliminati) p.push(forma(c.eliminati, "eliminato", "eliminati"));
  if (c.modificati) p.push(forma(c.modificati, "modificato", "modificati"));
  if (c.riordinati) p.push(forma(c.riordinati, "riordinato", "riordinati"));
  return `${etichetta}: ${p.join(", ")}`;
}

function nz(x) { return (x === undefined || x === null || x === "") ? null : x; }
function uguali(a, b) { a = nz(a); b = nz(b); return a === b || JSON.stringify(a) === JSON.stringify(b); }
function fmtVal(v) {
  if (nz(v) === null) return "—";
  if (typeof v === "object") { try { return JSON.stringify(v).slice(0, 40); } catch { return "[…]"; } }
  const s = String(v);
  return s.length > 40 ? s.slice(0, 37) + "…" : s;
}

// opzioni: { chiave, dettagli:[], ids:[], conteggi:{}, etichetta, supabase:"n/a", origine, esito }
export function registraAttivita(contesto, message, extra = {}) {
  try {
    const ora = Date.now();
    const chiave = extra.chiave || contesto;
    const dettagli = Array.isArray(extra.dettagli) ? extra.dettagli : [];
    const ids = Array.isArray(extra.ids) ? extra.ids.map(String) : [];
    const idsAttesa = extra.supabase === "n/a" ? [] : ids.filter(id => !giaConfermato(id));
    // "Facoltativi": righe che cambiano solo di posizione (rinumerazioni a cascata): se
    // arriva la conferma di Supabase meglio, ma se non arriva NON è un allarme.
    const idsFac = Array.isArray(extra.idsFacoltativi) ? extra.idsFacoltativi.map(String).filter(id => !giaConfermato(id)) : [];
    const nFac = Array.isArray(extra.idsFacoltativi) ? extra.idsFacoltativi.length : 0;
    const log = leggiLogErrori();
    let voce = null;
    for (let i = log.length - 1, n = 0; i >= 0 && n < 8; i--, n++) {
      const v = log[i];
      if (v && v.tipo === "operazione" && v.chiave === chiave
          && ora - new Date(v.tsUltimo || v.ts).getTime() < 8000) { voce = v; break; }
    }
    if (voce) {
      voce.conteggio = (voce.conteggio || 1) + 1;
      voce.tsUltimo = new Date(ora).toISOString();
      voce.dettagli = [...(voce.dettagli || []), ...dettagli].slice(0, MAX_DETTAGLI);
      voce.dettagliTotali = (voce.dettagliTotali || 0) + dettagli.length;
      voce.idsAttesa = [...new Set([...(voce.idsAttesa || []), ...idsAttesa])].slice(0, MAX_IDS_ATTESA);
      voce.idsTotali = (voce.idsTotali || 0) + ids.length;
      voce.idsFacoltativi = [...new Set([...(voce.idsFacoltativi || []), ...idsFac])].slice(0, MAX_IDS_ATTESA);
      voce.idsFacoltativiTot = (voce.idsFacoltativiTot || 0) + nFac;
      if (voce.conteggi && extra.conteggi) {
        for (const k of Object.keys(extra.conteggi)) voce.conteggi[k] = (voce.conteggi[k] || 0) + extra.conteggi[k];
        voce.message = testoRiepilogo(extra.etichetta || contesto, voce.conteggi);
      }
      sporca(voce);
      salvaLogCompleto(log);
      return voce.id;
    }
    const nuova = {
      id: generaIdLocale(),
      ts: new Date(ora).toISOString(),
      tipo: "operazione",
      contesto: contesto || "Operazione",
      message,
      chiave,
      conteggio: 1,
      ...(extra.conteggi ? { conteggi: { ...extra.conteggi } } : {}),
      dettagli: dettagli.slice(0, MAX_DETTAGLI),
      dettagliTotali: dettagli.length,
      idsAttesa: idsAttesa.slice(0, MAX_IDS_ATTESA),
      idsTotali: ids.length,
      idsFacoltativi: idsFac.slice(0, MAX_IDS_ATTESA),
      idsFacoltativiTot: nFac,
      origine: extra.origine || "locale",
      dispositivo: idDispositivo(),
      inCoda: false,
      ...(extra.esito ? { esito: extra.esito } : {}),
    };
    scriviLogErrori(nuova);
    return nuova.id;
  } catch (e) {
    console.warn("registraAttivita fallito:", e);
    return null;
  }
}

// Ogni allarme «dati scomparsi» viene scritto anche nel Log, con ID dispositivo (campo «dispositivo» della voce).
impostaRegistratoreAllarmi(a => registraAttivita(`🚨 ALLARME DATI (${a.tipo})`, `${a.descrizione} Turni coinvolti: ${a.totale}${a.motivo ? ` · ${a.motivo}` : ""}`,
  { chiave: `allarme|${a.id}`, supabase: "n/a", esito: "Errore", dettagli: a.righe }));

// Supabase ha confermato queste righe: completa la seconda spunta delle voci.
export function confermaSupabase(ids) {
  try {
    const lista = (Array.isArray(ids) ? ids : [ids]).filter(x => x !== undefined && x !== null && x !== "").map(String);
    if (!lista.length) return;
    const ora = Date.now();
    for (const id of lista) _confermati.set(id, ora);
    if (_confermati.size > 5000) for (const [k, t] of _confermati) if (ora - t > 600000) _confermati.delete(k);
    const set = new Set(lista);
    const log = leggiLogErrori();
    let cambiato = false;
    for (let i = log.length - 1, n = 0; i >= 0 && n < 150; i--, n++) {
      const v = log[i];
      if (!v || v.tipo !== "operazione") continue;
      const att = v.idsAttesa || [], fac = v.idsFacoltativi || [];
      if (!att.length && !fac.length) continue;
      const restanti = att.filter(id => !set.has(id));
      const facRestanti = fac.filter(id => !set.has(id));
      if (restanti.length !== att.length || facRestanti.length !== fac.length) {
        v.idsAttesa = restanti;
        v.idsFacoltativi = facRestanti;
        if (!restanti.length && restanti.length !== att.length) { v.inCoda = false; v.tsSupabase = new Date(ora).toISOString(); }
        sporca(v); cambiato = true;
      }
    }
    if (cambiato) salvaLogCompleto(log);
  } catch { /* il log non deve mai bloccare l'app */ }
}

// Il salvataggio remoto è finito in coda (offline): la spunta mostra "in coda".
export function segnaInCodaSupabase(ids) {
  try {
    const set = new Set((Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(String));
    if (!set.size) return;
    const log = leggiLogErrori();
    let cambiato = false;
    for (let i = log.length - 1, n = 0; i >= 0 && n < 150; i--, n++) {
      const v = log[i];
      if (!v || v.tipo !== "operazione" || !v.idsAttesa || !v.idsAttesa.length) continue;
      if (v.idsAttesa.some(id => set.has(id)) && !v.inCoda) { v.inCoda = true; sporca(v); cambiato = true; }
    }
    if (cambiato) salvaLogCompleto(log);
  } catch { /* ignora */ }
}

// Esito del salvataggio su Google Sheets: segna le operazioni recenti ancora senza esito.
export function segnaEsitoSheets(esito) {
  try {
    const log = leggiLogErrori();
    const ora = Date.now();
    let cambiato = false;
    for (let i = log.length - 1, n = 0; i >= 0 && n < 150; i--, n++) {
      const v = log[i];
      if (!v || v.tipo !== "operazione" || v.origine === "remoto") continue;
      if (ora - new Date(v.ts).getTime() > 600000) break;
      if (v.sheets === "ok" || v.sheets === esito) continue;
      v.sheets = esito; sporca(v); cambiato = true;
    }
    if (cambiato) salvaLogCompleto(log);
  } catch { /* il log non deve mai bloccare l'app */ }
}

// Testo della terza spunta (📊) per una voce del log. "attivo" = Sheets configurato e sync acceso.
export function statoSheetsVoce(v, attivo) {
  if (!v || v.tipo !== "operazione" || v.origine === "remoto") return null;
  if (v.sheets === "ok") return { icona: "📊", testo: "Sheets ✓", colore: "ok" };
  if (v.sheets === "coda") return { icona: "🕓", testo: "Sheets: in coda, senza rete", colore: "attesa" };
  if (v.sheets === "errore") return { icona: "⚠️", testo: "Sheets: NON salvato", colore: "errore" };
  if (attivo && Date.now() - new Date(v.ts).getTime() < 90000) return { icona: "📊", testo: "Sheets: in corso…", colore: "attesa" };
  return null;
}

// Per le operazioni senza elenco di righe (es. Salva disposizione): esito esplicito.
export function aggiornaEsitoVoceLog(idVoce, esito) {
  try {
    if (!idVoce) return;
    const log = leggiLogErrori();
    const v = log.find(x => x && x.id === idVoce);
    if (!v) return;
    v.esito = esito;
    if (esito === "ok") v.tsSupabase = new Date().toISOString();
    sporca(v);
    salvaLogCompleto(log);
  } catch { /* ignora */ }
}

// Testo della seconda spunta (☁️) per una voce del log.
// Il backup su Supabase non e' attivo (modalita' locale / build senza Supabase): nel Log non si mostra nessuno stato di backup.
let backupSpento = false;
export function impostaBackupAttivoLog(attivo) { backupSpento = !attivo; }

export function statoSupabaseVoce(v) {
  if (!v || v.tipo !== "operazione") return null;
  if (backupSpento) return null; // senza backup collegato lo stato del backup non esiste
  if (v.origine === "remoto") return { icona: "☁️", testo: "arrivato dal backup", colore: "ok" };
  if (v.esito) {
    if (v.esito === "ok") return { icona: "☁️", testo: "Backup ✓", colore: "ok" };
    if (v.esito === "coda") return { icona: "🕓", testo: "Backup: in coda", colore: "attesa" };
    if (v.esito === "errore") return { icona: "⚠️", testo: "Backup non riuscito (i dati sono al sicuro in locale)", colore: "errore" };
    return { icona: "☁️", testo: "Backup: in corso…", colore: "attesa" };
  }
  const tot = v.idsTotali || 0;
  if (!tot) {
    if ((v.idsFacoltativiTot || 0) > 0) {
      return (v.idsFacoltativi || []).length === 0
        ? { icona: "☁️", testo: "Backup ✓", colore: "ok" }
        : { icona: "☁️", testo: "Backup: riordino non verificato", colore: "attesa" };
    }
    return null;
  }
  const rest = (v.idsAttesa || []).length;
  if (rest === 0) return { icona: "☁️", testo: "Backup ✓", colore: "ok" };
  const ok = Math.max(0, tot - rest);
  if (v.inCoda) return { icona: "🕓", testo: `Backup: in coda (${ok}/${tot})`, colore: "attesa" };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { icona: "🕓", testo: `Backup: in coda, senza rete (${ok}/${tot})`, colore: "attesa" };
  if (Date.now() - new Date(v.ts).getTime() > 120000) return { icona: "⚠️", testo: `Backup non ancora confermato (${ok}/${tot})`, colore: "errore" };
  return { icona: "☁️", testo: `Backup: ${ok}/${tot}…`, colore: "attesa" };
}

// ── Confronto cache precedente / nuova: cosa è cambiato ──────────────
const CAMPI_EVENTO = ["label", "color", "allDay", "tIn", "tOut", "place", "note", "modelloId", "rotazioneId",
  "collega", "auto", "importId", "protPagFine", "protRecFine"];
const CAMPI_MODELLO = ["titolo", "label", "inizio", "fine", "tempo", "colore", "coloreCustom", "calendarId",
  "posizione", "categoria", "categoriaAppAuto", "turnoVuoto", "appAutoVuoto", "visibileAncheIn"];

function dataIt(dk) {
  try {
    const [y, m, d] = String(dk).split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  } catch { return String(dk); }
}
function nomeCal(cals, id) {
  const c = (cals || []).find(x => String(x.id) === String(id));
  return c?.name || c?.nome || String(id).slice(0, 6);
}
function appiattisciEventi(events) {
  const m = new Map();
  for (const [dk, calMap] of Object.entries(events || {}))
    for (const [cid, lista] of Object.entries(calMap || {}))
      for (const ev of (lista || [])) if (ev && ev.id !== undefined && ev.id !== null) m.set(String(ev.id), { dk, cid, ev });
  return m;
}
const ordina = (x, y) => (x.k === y.k ? x.t.localeCompare(y.t) : String(x.k).localeCompare(String(y.k)));

function diffEventi(prec, nuovo) {
  const A = appiattisciEventi(prec.events), B = appiattisciEventi(nuovo.events);
  const cals = nuovo.calendars || prec.calendars;
  const agg = [], eli = [], mod = [], ids = [];
  for (const [id, b] of B) {
    const a = A.get(id);
    const desc = `${dataIt(b.dk)} · ${nomeCal(cals, b.cid)} · ${b.ev.label || "(senza nome)"}`;
    if (!a) { agg.push({ k: b.dk, t: `+ ${desc}` }); ids.push(id); continue; }
    const cambi = [];
    if (a.dk !== b.dk) cambi.push(`giorno ${a.dk}→${b.dk}`);
    if (String(a.cid) !== String(b.cid)) cambi.push(`calendario ${nomeCal(cals, a.cid)}→${nomeCal(cals, b.cid)}`);
    for (const f of CAMPI_EVENTO) if (!uguali(a.ev[f], b.ev[f])) cambi.push(`${f}: ${fmtVal(a.ev[f])}→${fmtVal(b.ev[f])}`);
    if (cambi.length) { mod.push({ k: b.dk, t: `~ ${desc}: ${cambi.join("; ")}` }); ids.push(id); }
  }
  for (const [id, a] of A) if (!B.has(id)) {
    eli.push({ k: a.dk, t: `− ${dataIt(a.dk)} · ${nomeCal(prec.calendars || cals, a.cid)} · ${a.ev.label || "(senza nome)"}` });
    ids.push(id);
  }
  if (!agg.length && !eli.length && !mod.length) return null;
  return {
    conteggi: { aggiunti: agg.length, eliminati: eli.length, modificati: mod.length },
    dettagli: [...agg.sort(ordina), ...eli.sort(ordina), ...mod.sort(ordina)].map(x => x.t),
    ids,
  };
}

// Postazione come si legge nel Log: A.000100, B.000200...
const postazione = (n, lettera) => `${lettera || ordineAttivo()}.${String(n ?? 0).padStart(6, "0")}`;

function diffModelli(prec, nuovo) {
  const A = new Map((prec.modelli || []).map(m => [String(m.id), m]));
  const B = new Map((nuovo.modelli || []).map(m => [String(m.id), m]));
  // Il nome di un modello da solo non lo identifica (ce ne sono tanti con lo stesso nome): nel Log si aggiunge sempre l'orario.
  const nome = m => { const t = m.titolo || m.label || String(m.id).slice(0, 8); return (m.inizio || m.fine) ? `${t} ${m.inizio || "–"}–${m.fine || "–"}` : t; };
  const agg = [], eli = [], mod = [], riord = [], ids = [], idsFac = [];
  for (const [id, b] of B) {
    const a = A.get(id);
    if (!a) { agg.push(`+ ${nome(b)}`); ids.push(id); continue; }
    const cambi = [];
    for (const f of CAMPI_MODELLO) if (!uguali(a[f], b[f])) cambi.push(`${f}: ${fmtVal(a[f])}→${fmtVal(b[f])}`);
    if (cambi.length) { mod.push(`~ ${nome(b)}: ${cambi.join("; ")}`); ids.push(id); }
    // Il passaggio A/B scambia soltanto le due postazioni in memoria: non e' uno spostamento.
    const soloScambio = a.sortOrder === b.sortOrderAltro && a.sortOrderAltro === b.sortOrder;
    if (!soloScambio && !uguali(a.sortOrder ?? 0, b.sortOrder ?? 0)) {
      riord.push(`↕ ${nome(b)}: posizione ${postazione(a.sortOrder)}→${postazione(b.sortOrder)}`);
      if (!cambi.length) idsFac.push(id);
    }
    if (!soloScambio && !uguali(a.sortOrderAltro ?? 0, b.sortOrderAltro ?? 0)) {
      const altra = ordineAttivo() === "A" ? "B" : "A";
      riord.push(`↕ ${nome(b)}: posizione ${postazione(a.sortOrderAltro, altra)}→${postazione(b.sortOrderAltro, altra)}`);
    }
  }
  for (const [id, a] of A) if (!B.has(id)) { eli.push(`− ${nome(a)}`); ids.push(id); }
  if (!agg.length && !eli.length && !mod.length && !riord.length) return null;
  return {
    conteggi: { aggiunti: agg.length, eliminati: eli.length, modificati: mod.length, riordinati: riord.length },
    dettagli: [...agg, ...eli, ...mod, ...riord],
    ids, idsFac,
  };
}

function diffCalendari(prec, nuovo) {
  const A = new Map((prec.calendars || []).map(c => [String(c.id), c]));
  const B = new Map((nuovo.calendars || []).map(c => [String(c.id), c]));
  const nome = c => c.name || c.nome || String(c.id).slice(0, 6);
  const agg = [], eli = [], mod = [], ids = [];
  for (const [id, b] of B) {
    const a = A.get(id);
    if (!a) { agg.push(`+ ${nome(b)}`); ids.push(id); continue; }
    const cambi = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      if (typeof a[k] !== "function" && typeof b[k] !== "function" && !uguali(a[k], b[k])) cambi.push(`${k}: ${fmtVal(a[k])}→${fmtVal(b[k])}`);
    if (cambi.length) { mod.push(`~ ${nome(b)}: ${cambi.join("; ")}`); ids.push(id); }
  }
  for (const [id, a] of A) if (!B.has(id)) { eli.push(`− ${nome(a)}`); ids.push(id); }
  if (!agg.length && !eli.length && !mod.length) return null;
  return {
    conteggi: { aggiunti: agg.length, eliminati: eli.length, modificati: mod.length },
    dettagli: [...agg, ...eli, ...mod], ids,
  };
}

function registraDifferenzeLocali(prec, nuovo) {
  try {
    const remoto = _sorgenteLog === "remoto";
    _sorgenteLog = "locale"; // vale solo per questo salvataggio
    const ctx = _contestoLog && (Date.now() - _contestoLog.ts) < 2000 ? _contestoLog.testo : null;
    _contestoLog = null; // l'etichetta vale solo per questo salvataggio
    const base = remoto ? "Aggiornamento da Supabase" : (ctx || "Salvataggio locale");
    // ALLARME: turni tolti dal salvataggio locale senza che l'utente l'abbia chiesto.
    try {
      const scomparsi = eventiScomparsi(prec.events, nuovo.events);
      const motivo = motivoAllarmeRimozione({ scomparsi, remoto, contesto: ctx });
      if (motivo) registraAllarmeDati({ tipo: "scomparsi", motivo, contesto: ctx || "Salvataggio locale", scomparsi });
    } catch (e) { console.warn("controllo turni scomparsi fallito:", e); }
    // Storico durevole degli eventi (chi, quando, cosa, modello, ordine A e B) e controlli di coerenza: solo in locale.
    try {
      if (prec.events && nuovo.events) {
        const calsS = nuovo.calendars || prec.calendars;
        const modS = nuovo.modelli || prec.modelli || [];
        const A = appiattisciEventi(prec.events), B = appiattisciEventi(nuovo.events);
        const mainId = (calsS || []).find(c => c.isMain)?.id;
        const ordMappa = (o) => { try { return new Map(calcolaOrdineVisuale(modS, prec.gruppi || [], mainId, o).map((m, i) => [String(m.id), i])); } catch { return new Map(); } };
        const infoS = { dispositivo: idDispositivo(), origine: remoto ? "remoto" : "locale", contesto: ctx || "", nomeCal: (c) => nomeCal(calsS, c), modelli: modS };
        let righe = righeStoricoDaDiff(A, B, infoS, CAMPI_EVENTO);
        if (righe.length) righe = righeStoricoDaDiff(A, B, { ...infoS, ordineA: ordMappa("A"), ordineB: ordMappa("B") }, CAMPI_EVENTO);
        aggiungiAlloStorico(righe);
        if (righe.length) {
          for (const an of controlliCoerenza({ events: nuovo.events, modelli: modS, calendars: calsS })) {
            registraAllarmeDati({ tipo: "coerenza", motivo: an.testo, contesto: "Controllo di coerenza", scomparsi: [{ id: an.chiave, dk: "?", label: an.testo }] });
            registraAttivita("⚠️ Controllo di coerenza", an.testo, { chiave: `coerenza|${an.chiave}`, supabase: "n/a", esito: "Errore", ids: an.ids });
          }
        }
      }
    } catch (e) { console.warn("storico eventi / controlli di coerenza falliti:", e); }
    const blocchi = [];
    if (prec.events && nuovo.events) { const d = diffEventi(prec, nuovo); if (d) blocchi.push(["Turni", "ev", d]); }
    if (prec.modelli && nuovo.modelli) { const d = diffModelli(prec, nuovo); if (d) blocchi.push(["Modelli", "mod", d]); }
    if (prec.calendars && nuovo.calendars) { const d = diffCalendari(prec, nuovo); if (d) blocchi.push(["Calendari", "cal", d]); }
    // Aggiornamento arrivato da Supabase: si annotano ID dispositivo e stato «in modifica».
    // Un dispositivo in modifica NON dovrebbe ricevere nulla da Supabase: se succede si segnala.
    let inModifica = false;
    try { inModifica = !!leggiStatoModificaDispositivo(); } catch { inModifica = false; }
    const noteRicezione = remoto ? [`Dispositivo: ${idDispositivo()} · modalità modifica: ${inModifica ? "SÌ" : "no"}`] : [];
    if (remoto && inModifica && blocchi.length) {
      registraAttivita("🚨 Supabase ha scritto su un dispositivo in modalità modifica",
        `Il dispositivo ${idDispositivo()} era in modalità modifica (ricezione da Supabase sospesa) ma ha ricevuto modifiche.`,
        { chiave: `ricezione-vietata|${Date.now()}`, supabase: "n/a", esito: "Errore", dettagli: blocchi.map(([e, , d]) => testoRiepilogo(e, d.conteggi)) });
    }
    for (const [etichetta, cod, d] of blocchi) {
      registraAttivita(base, testoRiepilogo(etichetta, d.conteggi), {
        chiave: `${base}|${cod}`, dettagli: [...noteRicezione, ...d.dettagli], ids: d.ids, idsFacoltativi: d.idsFac || [], conteggi: d.conteggi, etichetta,
        origine: remoto ? "remoto" : "locale", supabase: remoto ? "n/a" : undefined,
      });
    }
  } catch (e) { console.warn("registraDifferenzeLocali fallito:", e); }
}

// ── "Salva disposizione": cosa è cambiato rispetto all'ultimo salvataggio ──
function normRigaDisposizione(v) {
  return {
    colore: v.colore || null, colore_custom: (v.colore_custom ?? v.coloreCustom) || null,
    titolo: v.titolo || "", label: v.label || "", inizio: v.inizio || null, fine: v.fine || null,
    tempo: v.tempo || "custom", calendar_id: (v.calendar_id ?? v.calendarId) || null,
    sort_order: (v.sort_order ?? v.sortOrder) || 0,
    sort_order_a: (v.sort_order_a ?? null),
    gruppo_a: (v.gruppo_a !== undefined ? v.gruppo_a : v.gruppoA) || null,
    gruppo_b: (v.gruppo_b !== undefined ? v.gruppo_b : v.gruppoB) || null,
  };
}
export function diffDisposizione(prec, righe, fasce, coloriExtra, sundayCol, holidayCol, gruppi) {
  const idsCambiati = new Set();
  const dettagli = [];
  const conteggi = { aggiunti: 0, eliminati: 0, modificati: 0, riordinati: 0, spostatiGruppo: 0 };
  const vecchi = new Map((prec?.voci || []).map(v => [String(v.modello_id || v.id), v]));
  const nuovi = new Map(righe.map(r => [String(r.modello_id), r]));
  const nomeDi = r => { const t = r.titolo || r.label || String(r.modello_id || r.id).slice(0, 8); return (r.inizio || r.fine) ? `${t} ${r.inizio || "–"}–${r.fine || "–"}` : t; };
  const CAMPI = [["colore", "colore"], ["colore_custom", "colore personalizzato"], ["titolo", "titolo"],
    ["label", "etichetta"], ["inizio", "inizio"], ["fine", "fine"], ["tempo", "tipo orario"], ["calendar_id", "calendario"]];
  for (const [id, n] of nuovi) {
    const v = vecchi.get(id);
    if (!v) { conteggi.aggiunti++; idsCambiati.add(id); dettagli.push(`+ ${nomeDi(n)}`); continue; }
    const a = normRigaDisposizione(v), b = normRigaDisposizione(n);
    const cambi = [];
    for (const [k, etichetta] of CAMPI) if (!uguali(a[k], b[k])) cambi.push(`${etichetta}: ${fmtVal(a[k])}→${fmtVal(b[k])}`);
    if (cambi.length) { conteggi.modificati++; idsCambiati.add(id); dettagli.push(`~ ${nomeDi(n)}: ${cambi.join("; ")}`); }
    if (!uguali(a.sort_order, b.sort_order)) {
      conteggi.riordinati++; idsCambiati.add(id);
      dettagli.push(`↕ ${nomeDi(n)}: posizione ${a.sort_order}→${b.sort_order}`);
    }
    if (a.sort_order_a !== null && b.sort_order_a !== null && !uguali(a.sort_order_a, b.sort_order_a) && uguali(a.sort_order, b.sort_order)) {
      conteggi.riordinati++; idsCambiati.add(id);
      dettagli.push(`↕ ${nomeDi(n)}: posizione (ordine A) ${a.sort_order_a}→${b.sort_order_a}`);
    }
    if (!uguali(a.gruppo_a, b.gruppo_a) || !uguali(a.gruppo_b, b.gruppo_b)) {
      conteggi.spostatiGruppo++; idsCambiati.add(id);
      dettagli.push(`⇄ ${nomeDi(n)}: cambiato gruppo`);
    }
  }
  for (const [id, v] of vecchi) if (!nuovi.has(id)) { conteggi.eliminati++; dettagli.push(`− ${nomeDi(v)} (non più presente)`); }
  let impostazioniCambiate = false;
  if (prec) {
    if (!uguali(prec.fasce ?? null, fasce)) { impostazioniCambiate = true; dettagli.push("~ fasce orarie automatiche modificate"); }
    if (!uguali(prec.coloriExtra ?? null, coloriExtra)) { impostazioniCambiate = true; dettagli.push(`~ colori extra: ${(prec.coloriExtra || []).length}→${(coloriExtra || []).length}`); }
    if (!uguali(prec.sundayColor ?? null, sundayCol)) { impostazioniCambiate = true; dettagli.push(`~ colore domeniche: ${fmtVal(prec.sundayColor)}→${fmtVal(sundayCol)}`); }
    if (!uguali(prec.holidayColor ?? null, holidayCol)) { impostazioniCambiate = true; dettagli.push(`~ colore festivi: ${fmtVal(prec.holidayColor)}→${fmtVal(holidayCol)}`); }
  }
  // Menu (gruppi a tendina): nomi e posizione. Se la copia precedente non li conosceva, vale come cambiato.
  let gruppiCambiati = false;
  if (prec && Array.isArray(gruppi)) {
    const chiave = l => JSON.stringify([...(l || [])].map(g => [g.id, g.calendar_id || null, g.ordine, g.nome, g.sort_order || 0, g.ordine_modelli||"manuale"]).sort((x, y) => String(x[0]).localeCompare(String(y[0]))));
    if (!Array.isArray(prec.gruppi) ? gruppi.length > 0 : chiave(prec.gruppi) !== chiave(gruppi)) {
      gruppiCambiati = true; dettagli.push("~ menu (gruppi): nomi o posizione cambiati");
    }
  }
  const nessunaModifica = !!prec && idsCambiati.size === 0 && conteggi.eliminati === 0 && !impostazioniCambiate && !gruppiCambiati;
  const parti = [];
  if (conteggi.aggiunti) parti.push(forma(conteggi.aggiunti, "modello aggiunto", "modelli aggiunti"));
  if (conteggi.modificati) parti.push(forma(conteggi.modificati, "modello modificato", "modelli modificati"));
  if (conteggi.riordinati) parti.push(forma(conteggi.riordinati, "riordinato", "riordinati"));
  if (conteggi.eliminati) parti.push(forma(conteggi.eliminati, "eliminato", "eliminati"));
  if (conteggi.spostatiGruppo) parti.push(forma(conteggi.spostatiGruppo, "spostato di gruppo", "spostati di gruppo"));
  if (gruppiCambiati) parti.push("menu (gruppi)");
  if (impostazioniCambiate) parti.push("impostazioni (fasce/colori)");
  return { nessunaModifica, idsCambiati, dettagli, conteggi, impostazioniCambiate, gruppiCambiati, riepilogo: parti.join(", ") };
}

// ── Invio del log a Supabase (tabella log_attivita) ──────────────────
export function leggiLogDaSincronizzare(max = 100) {
  return leggiLogErrori().filter(v => v && v._dirty && v.id).slice(0, max);
}
export function segnaLogSincronizzato(inviati) {
  try {
    const rev = new Map((inviati || []).map(x => [x.id, x.rev]));
    const log = leggiLogErrori();
    let cambiato = false;
    for (const v of log) {
      if (v && v._dirty && rev.has(v.id) && (v._rev || 0) === rev.get(v.id)) { delete v._dirty; cambiato = true; }
    }
    if (cambiato) localStorage.setItem(LS_LOG_ERRORI_KEY, JSON.stringify(log)); // senza notificare: nessun giro a vuoto
  } catch { /* ignora */ }
}
export function voceLogPerSupabase(v, userId) {
  const { idsAttesa, _dirty, _rev, dettagli, ...resto } = v;
  const st = statoSupabaseVoce(v);
  let dati = null;
  try { dati = JSON.stringify(resto).length < 20000 ? resto : { troncato: true }; } catch { dati = null; }
  return {
    id: String(v.id), user_id: userId, ts: v.ts, ts_ultimo: v.tsUltimo || null,
    tipo: v.tipo || "errore", contesto: String(v.contesto || ""), messaggio: String(v.message || v.messaggio || ""),
    stato_supabase: st ? st.testo : null, origine: v.origine || "locale", conteggio: v.conteggio || 1,
    ids_totali: v.idsTotali || 0, ids_in_attesa: (idsAttesa || []).length,
    dettagli: Array.isArray(dettagli) && dettagli.length ? dettagli : null,
    dati,
    dispositivo: typeof navigator !== "undefined" ? String(navigator.userAgent || "").slice(0, 160) : null,
    versione_app: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : null,
    aggiornato_il: new Date().toISOString(),
  };
}

// Dettaglio dell'ultima importazione (aggiunti / modificati / non modificati /
// non riconosciuti): lo scrive la logica di import, lo legge il riepilogo del dialog.
let _ultimoDettaglioImport = null;
export function impostaDettaglioImport(d) { _ultimoDettaglioImport = d || null; }
export function leggiDettaglioImport() { return _ultimoDettaglioImport; }

// Problemi rilevati durante un import (righe mancanti/sospette): salvati
// nel Log come voci dedicate, consultabili in Impostazioni -> Log.
export function registraProblemiImport(mancanti = [], sospetti = []) {
  if ((mancanti?.length || 0) === 0 && (sospetti?.length || 0) === 0) return;
  scriviLogErrori({
    id: generaIdLocale(),
    ts: new Date().toISOString(),
    contesto: "Import",
    message: `Import completato con avvisi: ${mancanti.length} mancanti, ${sospetti.length} sospetti.`,
    mancanti, sospetti,
  });
}

// Registro import problematici: elenco delle sessioni di import che hanno
// generato avvisi (righe mancanti/sospette), consultabile e cancellabile
// dall'utente in Impostazioni -> Log import.
// (LS_REGISTRO_IMPORT_KEY dichiarata più sopra, vicino a CATEGORIE_BACKUP_LOCALE.)

export function leggiRegistroImportProblemi() {
  try {
    const raw = localStorage.getItem(LS_REGISTRO_IMPORT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function cancellaRegistroImportProblemi() {
  try {
    localStorage.removeItem(LS_REGISTRO_IMPORT_KEY);
  } catch (e) {
    console.warn("cancellaRegistroImportProblemi fallito:", e);
  }
}

function scriviRegistroImportProblemi(voce) {
  try {
    const registro = leggiRegistroImportProblemi();
    registro.unshift(voce);
    localStorage.setItem(LS_REGISTRO_IMPORT_KEY, JSON.stringify(registro.slice(0, 50)));
  } catch (e) {
    console.warn("scriviRegistroImportProblemi fallito:", e);
  }
}

// Ripulisce testo grezzo (spesso output di OCR esterno, es. screenshot
// di un turnario incollato) prima di passarlo a JSON.parse: rimuove i fence
// markdown ```json ... ``` (o ``` ... ```) se presenti, e taglia via
// eventuale testo prima della prima { o [ e dopo l'ultima } o ] --
// artefatti tipici di OCR che aggiungono frasi introduttive o note
// finali attorno al JSON vero e proprio.
export function estraiJsonDaTesto(testo) {
  let t = String(testo || "").trim();

  // Rimuove fence markdown tipo ```json ... ``` o ``` ... ```
  const fenceMatch = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    t = fenceMatch[1].trim();
  }

  // Trova il primo carattere di apertura ({ o [) e l'ultimo di chiusura
  // corrispondente, per scartare testo estraneo prima/dopo.
  const primaGraffa = t.indexOf("{");
  const primaQuadra = t.indexOf("[");
  let inizio = -1;
  if (primaGraffa === -1) inizio = primaQuadra;
  else if (primaQuadra === -1) inizio = primaGraffa;
  else inizio = Math.min(primaGraffa, primaQuadra);

  if (inizio > 0) {
    const ultimaGraffa = t.lastIndexOf("}");
    const ultimaQuadra = t.lastIndexOf("]");
    const fine = Math.max(ultimaGraffa, ultimaQuadra);
    if (fine > inizio) {
      t = t.slice(inizio, fine + 1);
    }
  }

  return t.trim();
}

// Prova a interpretare testo "a blocchi" (non JSON) tipo export turnario
// incollato a mano: righe del tipo "NomeGiorno GG/MM/AAAA" seguite da righe
// "Campo: valore" (es. "Turno: 06:00-14:00"), fino alla riga vuota o al
// prossimo blocco data. Restituisce un array di righe nello stesso formato
// "canonico" prodotto da normalizzaRigheImportGrezzo (data, titolo,
// oraInizio, oraFine, auto, collega, note), oppure [] se non riconosce
// nessun blocco.
export function normalizzaTestoGrezzoTurni(testo) {
  const righe = String(testo || "").split(/\r?\n/);
  const risultato = [];
  const regexData = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/;

  let corrente = null;

  for (const rigaGrezza of righe) {
    const riga = rigaGrezza.trim();
    if (!riga) continue;

    const matchData = riga.match(regexData);
    if (matchData) {
      if (corrente && (corrente.titolo || corrente.oraInizio)) {
        risultato.push(corrente);
      }
      let [, gg, mm, aaaa] = matchData;
      if (aaaa.length === 2) aaaa = "20" + aaaa;
      const data = `${aaaa}-${mm.padStart(2, "0")}-${gg.padStart(2, "0")}`;
      corrente = { data, titolo: "", oraInizio: "", oraFine: "", auto: "", collega: "", note: "" };
      continue;
    }

    if (!corrente) continue;

    const matchCampo = riga.match(/^([A-Za-zÀ-ú]+)\s*[:\-]\s*(.+)$/);
    if (matchCampo) {
      const chiave = matchCampo[1].toLowerCase();
      const valore = matchCampo[2].trim();
      if (chiave.includes("turno") || chiave.includes("titolo")) corrente.titolo = valore;
      else if (chiave.includes("inizio")) corrente.oraInizio = valore;
      else if (chiave.includes("fine")) corrente.oraFine = valore;
      else if (chiave.includes("auto")) corrente.auto = valore;
      else if (chiave.includes("collega")) corrente.collega = valore;
      else if (chiave.includes("nota")) corrente.note = valore;
      else corrente.note = corrente.note ? `${corrente.note} ${valore}` : valore;
    } else if (!corrente.titolo) {
      corrente.titolo = riga;
    } else {
      corrente.note = corrente.note ? `${corrente.note} ${riga}` : riga;
    }
  }
  if (corrente && (corrente.titolo || corrente.oraInizio)) {
    risultato.push(corrente);
  }

  return risultato;
}

// Normalizza un JSON "grezzo" (parsato ma di forma libera, spesso output
// di un OCR esterno) nel formato canonico [{data, titolo, oraInizio,
// oraFine, auto, collega, note}]. Gestisce le varianti più comuni:
// - array piatto già nel formato giusto (o quasi)
// - oggetto singolo invece di array (un solo giorno)
// - annidato sotto una chiave contenitore (es. { turni: [...] }, { giorni: [...] })
// - "giorno" numerico invece di "data" completa (richiede year/month)
// - "orario" come intervallo unico "HH:MM-HH:MM" invece di oraInizio/oraFine separati
export function normalizzaRigheImportGrezzo(parsed, year, month) {
  if (parsed == null) return [];

  // Se è annidato sotto una chiave contenitore comune, scendi di un livello.
  if (!Array.isArray(parsed) && typeof parsed === "object") {
    const chiaviContenitore = ["turni", "giorni", "data", "items", "results", "eventi"];
    const chiaveTrovata = chiaviContenitore.find(
      (k) => Array.isArray(parsed[k])
    );
    if (chiaveTrovata) {
      parsed = parsed[chiaveTrovata];
    } else {
      // Oggetto singolo: trattalo come array di un elemento.
      parsed = [parsed];
    }
  }

  if (!Array.isArray(parsed)) return [];

  const risultato = [];
  for (const voceGrezza of parsed) {
    if (!voceGrezza || typeof voceGrezza !== "object") continue;

    let data = voceGrezza.data || voceGrezza.date || "";
    // "giorno" numerico invece di data completa: ricostruiscila da year/month.
    if (!data && (voceGrezza.giorno != null || voceGrezza.day != null)) {
      const gg = Number(voceGrezza.giorno ?? voceGrezza.day);
      if (Number.isFinite(gg) && gg > 0 && year && month) {
        data = `${year}-${String(month).padStart(2, "0")}-${String(gg).padStart(2, "0")}`;
      }
    }
    if (!data) continue;

    let oraInizio = voceGrezza.oraInizio || voceGrezza.inizio || voceGrezza.start || "";
    let oraFine = voceGrezza.oraFine || voceGrezza.fine || voceGrezza.end || "";
    // "orario" come intervallo unico "HH:MM-HH:MM" da spezzare.
    if (!oraInizio && !oraFine && voceGrezza.orario) {
      const matchOrario = String(voceGrezza.orario).match(/(\d{1,2}[:.]\d{2})\s*-\s*(\d{1,2}[:.]\d{2})/);
      if (matchOrario) {
        oraInizio = matchOrario[1].replace(".", ":");
        oraFine = matchOrario[2].replace(".", ":");
      }
    }

    risultato.push({
      data,
      titolo: voceGrezza.titolo || voceGrezza.title || voceGrezza.turno || "",
      oraInizio,
      oraFine,
      auto: voceGrezza.auto || "",
      collega: voceGrezza.collega || voceGrezza.collegaCon || "",
      note: voceGrezza.note || voceGrezza.notes || "",
    });
  }

  return risultato;
}


// Coda di sincronizzazione offline: operazioni (insert/update/delete) da
// riprovare quando torna la connessione.
export function leggiCodaSync() {
  try {
    const raw = localStorage.getItem(LS_CODA_SYNC_KEY);
    if (!raw) return [];
    const coda = JSON.parse(raw);
    if (!Array.isArray(coda)) throw new Error("Coda di sincronizzazione locale non valida.");
    return coda;
  } catch (e) {
    registraErrorePersistenzaLocale(LS_CODA_SYNC_KEY, e);
    return [];
  }
}

export function scriviCodaSync(coda) {
  try {
    localStorage.setItem(LS_CODA_SYNC_KEY, JSON.stringify(coda || []));
    confermaPersistenzaLocale(LS_CODA_SYNC_KEY);
    return true;
  } catch (e) {
    registraErrorePersistenzaLocale(LS_CODA_SYNC_KEY, e);
    console.warn("scriviCodaSync fallito:", e);
    return false;
  }
}


// ─────────────────────────────────────────────────────────────────────
// MUTAZIONI IMMUTABILI DELLO STORE EVENTI — store.events[dateKey][calId]
// = [array di eventi, ognuno con .id]. Scritte nel modo più conservativo
// possibile: nuovi oggetti/array ad ogni livello toccato, il resto dello
// store (calendars, theme, fasceAutomatiche, ecc.) resta lo stesso
// riferimento, non viene mai clonato o alterato.
// ─────────────────────────────────────────────────────────────────────

export function withEventoAggiunto(store, dateKey, calId, evento) {
  const eventiEsistentiGiorno = store.events?.[dateKey] || {};
  const eventiEsistentiCal = eventiEsistentiGiorno[calId] || [];
  return {
    ...store,
    events: {
      ...store.events,
      [dateKey]: {
        ...eventiEsistentiGiorno,
        [calId]: [...eventiEsistentiCal, evento],
      },
    },
  };
}

export function withEventoAggiornato(store, dateKey, calId, eventId, patch) {
  const eventiEsistentiGiorno = store.events?.[dateKey] || {};
  const eventiEsistentiCal = eventiEsistentiGiorno[calId] || [];
  const nuoviEventi = eventiEsistentiCal.map(ev => (ev.id === eventId ? { ...ev, ...patch } : ev));
  return {
    ...store,
    events: {
      ...store.events,
      [dateKey]: {
        ...eventiEsistentiGiorno,
        [calId]: nuoviEventi,
      },
    },
  };
}

export function withEventoRimosso(store, dateKey, calId, eventId) {
  const eventiEsistentiGiorno = store.events?.[dateKey] || {};
  const eventiEsistentiCal = eventiEsistentiGiorno[calId] || [];
  const nuoviEventi = eventiEsistentiCal.filter(ev => ev.id !== eventId);
  return {
    ...store,
    events: {
      ...store.events,
      [dateKey]: {
        ...eventiEsistentiGiorno,
        [calId]: nuoviEventi,
      },
    },
  };
}


// ─────────────────────────────────────────────────────────────────────
// ModelloSelector — dropdown/lista compatta per scegliere un modello
// esistente (usato da RotazioneForm, ReperibilitaFormFields, GrigliaRotazione).
// ─────────────────────────────────────────────────────────────────────

export function ModelloSelector({ T, modelli = [], value, onChange, fasceAutomatiche = [] }) {
  // Stesso sistema della lista Modelli: tendine (gruppi) nell'ordine A o B, con il pulsante A/B.
  const pillola = (m) => {
    const attivo = value === m.id;
    const colore = m.coloreCustom || (m.tempo === "h24" ? COLORE_H24 : getColorByTime(m.inizio, fasceAutomatiche));
    const orario = m.tempo === "h24" ? "H24" : `${m.inizio || "—"} – ${calcFineModello(m) || m.fine || "—"}`;
    return (
      <button key={m.id} type="button" onClick={() => onChange(m.id)}
        style={{
          display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 20,
          border: `1.5px solid ${attivo ? colore : T.border}`,
          background: attivo ? colore : T.s2,
          color: attivo ? getContrastTextColor(colore) : T.text,
          fontSize: 12, fontWeight: 700, cursor: "pointer",
        }}>
        <div style={{ width: 8, height: 8, borderRadius: "50%", background: colore, flexShrink: 0 }} />
        <span>{m.label||m.titolo}</span>
        <span style={{ opacity: 0.85, fontWeight: 600 }}>{orario}</span>
      </button>
    );
  };
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
        <button type="button" onClick={() => onChange(null)}
          style={{
            padding: "6px 10px", borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: "pointer",
            border: `1.5px solid ${!value ? "#ef4444" : T.border}`,
            background: !value ? "#ef4444" : T.s2, color: !value ? "#fff" : T.text,
          }}>
          ✕ Nessuno
        </button>
        <span style={{ flex: 1 }} />
      </div>
      <ElencoModelliTendine chiave="rotazione" modelli={modelli} renderRiga={pillola}
        stileContenitore={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 6, marginBottom: 0 }} />
    </div>
  );
}


// ModelloSelectorCollassabile — variante compatta di ModelloSelector: un
// singolo pulsante che mostra il modello attualmente scelto (o "Nessuno")
// e che apre/chiude, al click, la stessa lista di pill di ModelloSelector
// per cambiare scelta. Usata dove più selettori simili si susseguono in
// verticale (es. i 4 campi della Reperibilità), per evitare di mostrare
// 4 volte l'intera lista dei modelli sempre espansa.
// ─────────────────────────────────────────────────────────────────────

export function ModelloSelectorCollassabile({ T, modelli = [], value, onChange, fasceAutomatiche = [] }) {
  const [aperto, setAperto] = useState(false);
  const modelloScelto = modelli.find(m => m.id === value) || null;
  const coloreScelto = modelloScelto
    ? (modelloScelto.coloreCustom || modelloScelto.colore ||
      (modelloScelto.tempo === "h24" ? COLORE_H24 : getColorByTime(modelloScelto.inizio, fasceAutomatiche)))
    : null;
  const orarioScelto = modelloScelto
    ? (modelloScelto.tempo === "h24" ? "H24" : `${modelloScelto.inizio || "—"} – ${calcFineModello(modelloScelto) || modelloScelto.fine || "—"}`)
    : null;

  return (
    <div>
      <button type="button" onClick={() => setAperto(a => !a)}
        style={{
          width: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 8,
          padding: "9px 12px", borderRadius: 10, cursor: "pointer", textAlign: "left",
          border: `1.5px solid ${aperto ? T.sub : T.border}`,
          background: T.s2, color: T.text,
        }}>
        {modelloScelto ? (
          <>
            <div style={{ width: 9, height: 9, borderRadius: "50%", background: coloreScelto, flexShrink: 0 }} />
            <span style={{ fontSize: 13, fontWeight: 700, flex: 1, minWidth: 0,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{modelloScelto.label||modelloScelto.titolo}</span>
            <span style={{ fontSize: 12, opacity: 0.7, fontWeight: 600, flexShrink: 0 }}>{orarioScelto}</span>
          </>
        ) : (
          <span style={{ fontSize: 13, fontWeight: 700, color: T.sub, flex: 1 }}>✕ Nessuno</span>
        )}
        <span style={{ fontSize: 11, color: T.sub, flexShrink: 0, transform: aperto ? "rotate(180deg)" : "none" }}>▾</span>
      </button>
      {aperto && (
        <div style={{ marginTop: 8 }}>
          <ModelloSelector T={T} modelli={modelli} value={value} fasceAutomatiche={fasceAutomatiche}
            onChange={id => { onChange(id); setAperto(false); }} />
        </div>
      )}
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// ModelForm — form di creazione/modifica di un "modello turno".
// NOTA: non include la sezione "conteggio per report" (getConteggioConfig
// / updateConteggioConfig) — vedi avviso in cima al file.
// ─────────────────────────────────────────────────────────────────────

const TEMPI_MODELLO = [
  { key: "6h15", label: "6h 15m" },
  { key: "6h30", label: "6h 30m" },
  { key: "h24", label: "H24" },
  { key: "personalizzato", label: "Orario personalizzato" },
];

export function ModelForm({
  T, form, setForm, accent, dark, fasceAutomatiche, modelli, coloriExtra = [],
  reports = [], getConteggioConfig, updateConteggioConfig, onApplicaScelteReport,
  suggerimentiTitolo = [], suggerimentiNomeVis = [], onRimuoviSuggerimento,
  onSave,
  calendari = [], onCopia, onSposta, onColoreNome, coloriUsatiTutti = null, eventi = null,
}) {
  const [coloreAperto, setColoreAperto] = useState(false);
  const [giorniAperto, setGiorniAperto] = useState(false);
  const [mostraSuggTitolo, setMostraSuggTitolo] = useState(false);
  const [mostraCopia, setMostraCopia] = useState(false);
  const [calDestinazione, setCalDestinazione] = useState([]);
  const [copiaInCorso, setCopiaInCorso] = useState(false);
  const [esitoCopia, setEsitoCopia] = useState("");
  const [mostraSposta, setMostraSposta] = useState(false);
  const [calSposta, setCalSposta] = useState(null);
  const [spostaInCorso, setSpostaInCorso] = useState(false);
  const [esitoSposta, setEsitoSposta] = useState("");
  const [mostraVisualizza, setMostraVisualizza] = useState(false);
  const [reportListaAperta, setReportListaAperta] = useState(false);
  const [reportEspanso, setReportEspanso] = useState(null);
  const [sottomenuEspanso, setSottomenuEspanso] = useState({});
  const accentText = getContrastTextColor(accent);
  const coloreAnteprima = form.coloreCustom || (form.tempo === "h24" ? COLORE_H24 : getColorByTime(form.inizio, fasceAutomatiche));
  const isH24Form = form.tempo === "h24";
  const activeReports = (reports || []).filter(r => r.active);
  const [mostraTuttaPalette, setMostraTuttaPalette] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  // Solo i colori già assegnati a qualche modello esistente (più quello
  // eventualmente già scelto per questo modello, anche se raro nella
  // palette): evita di mostrare 18 pallini quasi tutti inutilizzati.
  const coloriUsati = Array.from(new Set(
    (modelli || []).map(m => m.coloreCustom).filter(Boolean)
  ));
  if (form.coloreCustom && !coloriUsati.includes(form.coloreCustom)) coloriUsati.push(form.coloreCustom);
  const paletteDaMostrare = mostraTuttaPalette ? PALETTE : (coloriUsati.length > 0 ? coloriUsati : PALETTE);

  // Nome del colore attualmente scelto (coloreAnteprima): cerca prima tra le
  // fasce automatiche (PRIMO/SECONDO/3° TURNO/NOTTE), poi H24, poi tra i
  // colori extra con nome assegnato manualmente nella schermata "Colori".
  // Se il colore non ha ancora un nome assegnato da nessuna parte, ricade
  // sul codice esadecimale (stesso comportamento della schermata Colori).
  function nomeDelColore(hex) {
    return nomeDelColoreShared(hex, { fasceAutomatiche, coloriExtra });
  }
  const nomeColoreAnteprima = nomeDelColore(coloreAnteprima);

  // Se l'hex cliccato coincide ESATTAMENTE con quello attuale di una fascia
  // automatica (o con H24), salva coloreCustom=null invece dell'hex: il
  // modello segue sempre quella fascia dinamicamente, così se in futuro
  // l'utente cambia il colore della fascia in Impostazioni, questo modello
  // si aggiorna insieme a tutti gli altri della stessa fascia invece di
  // restare "congelato" al vecchio hex (il drift che causava, ad esempio,
  // un modello 3° TURNO rimasto con un blu ormai superato dagli altri).
  // Un hex realmente personalizzato (che non coincide con nessuna fascia
  // né con H24 nel momento della scelta) resta invece salvato come tale.
  function sceltaColore(hexCliccato) {
    const eUnaFascia = (fasceAutomatiche || FASCE_AUTOMATICHE_DEFAULT).some(f => f.color === hexCliccato);
    const eH24 = hexCliccato === COLORE_H24;
    setForm(prev => ({ ...prev, coloreCustom: hexCliccato })); // colore sempre esplicito
  }

  function campo(label, node) {
    return (
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 6 }}>{label}</div>
        {node}
      </div>
    );
  }

  const inputStyle = {
    width: "100%", boxSizing: "border-box", background: T.s2, border: `1px solid ${T.border}`,
    borderRadius: 8, padding: "10px 12px", color: T.text, fontSize: 14,
  };

  return (
    <div style={{ padding: 16 }}>
      {campo("TITOLO", (
        <div style={{ position: "relative" }}>
          <input value={form.titolo || ""} placeholder="es. MATTINA"
            onFocus={() => setMostraSuggTitolo(true)}
            onBlur={() => setTimeout(() => setMostraSuggTitolo(false), 150)}
            onChange={e => {
              const fix = preparaFixCursore(e);
              setForm(prev => ({ ...prev, titolo: e.target.value.toUpperCase() }));
              fix();
            }}
            style={inputStyle} />
          {mostraSuggTitolo && suggerimentiTitolo.length > 0 && (
            <div style={{
              position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20,
              background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8,
              marginTop: 4, maxHeight: 160, overflowY: "auto",
            }}>
              {suggerimentiTitolo.filter(s => !form.titolo || s.toUpperCase().includes(form.titolo.toUpperCase())).map(s => (
                <div key={s} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "8px 12px", cursor: "pointer", fontSize: 13, color: T.text,
                }}
                  onMouseDown={() => setForm(prev => ({ ...prev, titolo: s }))}>
                  <span>{s}</span>
                  {onRimuoviSuggerimento && (
                    <span onMouseDown={e => { e.stopPropagation(); onRimuoviSuggerimento("titolo", s); }}
                      style={{ color: T.sub, padding: "0 4px" }}>✕</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {campo("NOME VISUALIZZATO (opzionale)", (
        <input value={form.label || ""} placeholder="es. M"
          list="suggerimenti-nome-vis"
          onChange={e => {
            const fix = preparaFixCursore(e);
            setForm(prev => ({ ...prev, label: e.target.value.toUpperCase() }));
            fix();
          }}
          style={inputStyle} />
      ))}
      {suggerimentiNomeVis.length > 0 && (
        <datalist id="suggerimenti-nome-vis">
          {suggerimentiNomeVis.map(s => <option key={s} value={s} />)}
        </datalist>
      )}

      {campo("DURATA", (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {TEMPI_MODELLO.map(t => (
            <button key={t.key} type="button" onClick={() => setForm(prev => ({ ...prev, tempo: t.key }))}
              style={{
                ...NB, background: form.tempo === t.key ? accent : T.s2,
                color: form.tempo === t.key ? accentText : T.text,
                border: `1px solid ${form.tempo === t.key ? accent : T.border}`,
              }}>
              {t.label}
            </button>
          ))}
        </div>
      ))}

      {form.tempo !== "h24" && (
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <div style={{ flex: "0 1 130px" }}>
            <div style={{ fontSize: 9, color: T.sub, marginBottom: 3, fontWeight: 700 }}>ORARIO DI INIZIO</div>
            <input type="time" value={form.inizio || ""} onChange={e => setForm(prev => ({ ...prev, inizio: e.target.value }))}
              style={inputStyle} />
          </div>
          {form.tempo === "personalizzato" ? (
            <div style={{ flex: "0 1 130px" }}>
              <div style={{ fontSize: 9, color: T.sub, marginBottom: 3, fontWeight: 700 }}>ORARIO DI FINE</div>
              <SmartTimeInput consenti24 value={form.fine || ""} onChange={v => setForm(prev => ({ ...prev, fine: v }))}
                style={inputStyle} />
            </div>
          ) : (form.tempo === "6h15" || form.tempo === "6h30") && form.inizio ? (
            <div style={{ flex: "0 1 130px" }}>
              <div style={{ fontSize: 9, color: T.sub, marginBottom: 3, fontWeight: 700 }}>ORARIO DI FINE (auto)</div>
              <input type="time" value={calcFineModello(form) || ""} disabled
                style={{ ...inputStyle, opacity: 0.65, cursor: "not-allowed" }} />
            </div>
          ) : null}
        </div>
      )}

      {campo((
        <div onClick={() => setColoreAperto(v => !v)}
          style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", userSelect: "none" }}>
          <span>{coloreAperto ? "▼" : "▶"}</span>
          <span>COLORE</span>
          <span style={{ width: 16, height: 16, borderRadius: "50%", background: coloreAnteprima, border: `1px solid ${T.border}` }} />
          <span style={{ fontWeight: 600 }}>{nomeColoreAnteprima || ""}</span>
        </div>
      ), (!coloreAperto ? null : (
        <div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            {paletteDaMostrare.map(c => (
              <div key={c} onClick={() => sceltaColore(c)}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer", width: 52 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: "50%", background: c, flexShrink: 0,
                  outline: form.coloreCustom === c ? `3px solid ${T.text}` : "none", outlineOffset: 2,
                }} />
                <div style={{ fontSize: 9, color: T.sub, fontWeight: 700, textAlign: "center", maxWidth: 52,
                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {nomeDelColore(c)}
                </div>
              </div>
            ))}
            {!mostraTuttaPalette && (
              <div onClick={() => setMostraTuttaPalette(true)} title="Scegli tra tutti i colori"
                style={{
                  width: 32, height: 32, borderRadius: "50%", background: T.s2, cursor: "pointer",
                  border: `1px dashed ${T.border}`, display: "flex", alignItems: "center",
                  justifyContent: "center", fontSize: 14, fontWeight: 900, color: T.sub,
                }}>+</div>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button type="button" onClick={() => setShowColorPicker(true)} title="Cambia colore"
              style={{ width: 22, height: 22, borderRadius: "50%", background: coloreAnteprima,
                border: `1px solid ${T.border}`, cursor: "pointer", padding: 0 }} />
            <button type="button" onClick={() => setShowColorPicker(true)}
              style={{ ...NB, background: T.s2, color: T.text, border: `1px solid ${T.border}`, fontSize: 12, padding: "6px 10px" }}>
              {nomeColoreAnteprima || "Scegli colore…"}
            </button>
            <button type="button" onClick={() => setForm(prev => ({ ...prev, coloreCustom: null }))}
              style={{ ...NB, background: T.s2, color: T.text, border: `1px solid ${T.border}`, fontSize: 12, padding: "6px 10px" }}>
              Usa colore automatico (fascia oraria)
            </button>
          </div>
          {showColorPicker && (
            <ColorPickerModal T={T} cur={coloreAnteprima} title="Colore modello"
              coloriUsati={coloriUsatiTutti && coloriUsatiTutti.length ? coloriUsatiTutti : coloriUsati}
              getNomeColore={nomeDelColore}
              onPick={(c, nome) => { sceltaColore(c); if (nome && onColoreNome) onColoreNome(c, nome); }}
              onClose={() => setShowColorPicker(false)} />
          )}
        </div>
      )))}

      {form.id && eventi && (() => {
        const giorni = [];
        Object.entries(eventi).forEach(([dk, calMap]) => {
          Object.values(calMap || {}).forEach(lista => {
            if ((lista || []).some(e => e.modelloId === form.id)) giorni.push(dk);
          });
        });
        const elenco = Array.from(new Set(giorni)).sort();
        return campo((
          <div onClick={() => setGiorniAperto(v => !v)}
            style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", userSelect: "none" }}>
            <span>{giorniAperto ? "▼" : "▶"}</span>
            <span>GIORNI IN CUI È USATO</span>
            <span style={{ fontWeight: 600 }}>{elenco.length}</span>
          </div>
        ), (!giorniAperto ? null : (
          <div style={{ maxHeight: 240, overflowY: "auto", background: T.s2, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 10px" }}>
            {elenco.length === 0
              ? <div style={{ fontSize: 13, color: T.sub }}>Nessun giorno</div>
              : elenco.map(dk => <div key={dk} style={{ fontSize: 13, color: T.text, padding: "3px 0" }}>{fmtDataIT(dk)}</div>)}
          </div>
        )));
      })()}

      {campo("CATEGORIA TURNO (per report Turnazione)", (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {[["primo", "1° turno"], ["secondo", "2° turno"], ["nessuna", "Nessuna"]].map(([val, lab]) => {
            // niente "Automatico": se non c'è una scelta, il pulsante deciso dall'automatismo è PIENO; ritoccando la scelta si torna all'automatico
            const sel = (form.categoria ?? null) === val || ((form.categoria ?? null) === null && val === categoriaTurnoAutomatica(form));
            return (
            <button key={lab} type="button" onClick={() => setForm(prev => { const cur = prev.categoria ?? null; const autoV = categoriaTurnoAutomatica(prev);
                // pulsante pieno (scelto o deciso dall'automatismo) -> Nessuna; Nessuna già attiva -> torna all'automatico
                const next = val === "nessuna" ? (cur === "nessuna" ? null : "nessuna") : ((cur === val || (cur === null && val === autoV)) ? "nessuna" : val);
                return { ...prev, categoria: next }; })}
              style={{
                ...NB, flex: "1 1 28%", fontSize: 12, background: sel ? accent : T.s2,
                color: sel ? accentText : T.text,
                border: `1px solid ${sel ? accent : T.border}`,
              }}>
              {lab}
            </button>
            );
          })}
        </div>
      ))}

      {!isH24Form && campo("CATEGORIA APP/AUTO (per report Turnazione)", (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {[["app", "APP"], ["auto", "AUTO"], ["nessuna", "Nessuna"]].map(([val, lab]) => {
            const sel = (form.categoriaAppAuto ?? null) === val || ((form.categoriaAppAuto ?? null) === null && val === categoriaAppAutoAutomatica(form));
            return (
            <button key={lab} type="button" onClick={() => setForm(prev => { const cur = prev.categoriaAppAuto ?? null; const autoV = categoriaAppAutoAutomatica(prev);
                const next = val === "nessuna" ? (cur === "nessuna" ? null : "nessuna") : ((cur === val || (cur === null && val === autoV)) ? "nessuna" : val);
                return { ...prev, categoriaAppAuto: next }; })}
              style={{
                ...NB, flex: "1 1 28%", fontSize: 12, background: sel ? accent : T.s2,
                color: sel ? accentText : T.text,
                border: `1px solid ${sel ? accent : T.border}`,
              }}>
              {lab}
            </button>
            );
          })}
        </div>
      ))}

      {activeReports.length > 0 && getConteggioConfig && updateConteggioConfig && (()=>{
        // Inclusione/esclusione di QUESTO modello in ciascun report attivo.
        // Stessa logica di statoInclusioneModello usata per il singolo
        // evento (02-Modelli.jsx), applicata qui direttamente al modello:
        // non c'è distinzione "solo questo evento" perché qui la scelta
        // riguarda sempre tutti gli eventi futuri generati da questo modello.
        const modelloFittizio = { id: form.id, tempo: form.tempo, inizio: form.inizio, fine: form.fine };

        // Scelte fatte prima del primo salvataggio (il modello non ha ancora un id): restano nel form e si applicano al salvataggio.
        const pend = (r) => (form.scelteReport || {})[r.id] || {};
        function patch(r, p){
          if(form.id){ if(onApplicaScelteReport) onApplicaScelteReport({ [r.id]: p }); return; }
          setForm(f => {
            const tutte = f.scelteReport || {};
            const prec = tutte[r.id] || {};
            const nuovo = { ...prec, ...p };
            if(p.sottomenu) nuovo.sottomenu = { ...(prec.sottomenu || {}), ...p.sottomenu };
            return { ...f, scelteReport: { ...tutte, [r.id]: nuovo } };
          });
        }

        function statoInclusione(r){
          if(!form.id && pend(r).incluso !== undefined) return pend(r).incluso;
          const cfg = getConteggioConfig(r.id, r.type);
          const id = form.id || "__nuovo_modello__";
          return statoInclusioneModelloReport(r.type, cfg, id, isModelloTurnazioneDefault(modelloFittizio));
        }

        // Incluso / Escluso: stessa funzione per modello nuovo (si applica al salvataggio) e salvato (subito).
        function setInclusione(r, incluso){ patch(r, { incluso }); }

        function setSottomenuGruppo(r, sm, gruppoKey){
          if(!form.id){ patch(r, { incluso:!!gruppoKey, sottomenu: { [sm.id]: gruppoKey || null } }); return; }
          const cfg = getConteggioConfig(r.id, r.type);
          let aggiornato = {...cfg, sottomenu:(cfg.sottomenu || []).map(s => {
            if(s.id !== sm.id) return s;
            const assegnazioni = {...(s.assegnazioni || {})};
            if(gruppoKey) assegnazioni[form.id] = gruppoKey; else delete assegnazioni[form.id];
            return {...s, assegnazioni};
          })};
          if(gruppoKey){
            aggiornato = impostaInclusioneModelloReport(
              r.type, aggiornato, form.id, true, isModelloTurnazioneDefault(modelloFittizio),
              (modelli||[]).map(m=>m.id),
            );
          }
          updateConteggioConfig(r.id, aggiornato);
        }

        return (
          <div style={{ marginBottom: 14 }}>
            <button type="button" onClick={() => setReportListaAperta(v => !v)}
              style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", background: "none",
                border: "none", padding: 0, marginBottom: 8, cursor: "pointer", textAlign: "left" }}>
              <span style={{ fontSize: 11, color: T.sub, fontWeight: 700 }}>CATEGORIA REPORT (per questo modello)</span>
              <span style={{ fontSize: 11, color: T.sub }}>{reportListaAperta ? "▲" : "▼"}</span>
            </button>
            {!form.id && (
              <div style={{ fontSize: 10, color: T.sub, marginBottom: 8 }}>
                Puoi scegliere subito i report: le scelte si applicano quando salvi il modello.
              </div>
            )}
            {reportListaAperta && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {activeReports.map(r => {
                  const incluso = statoInclusione(r);
                  const espanso = reportEspanso === r.id;
                  const cfgReport = getConteggioConfig(r.id, r.type);
                  const sottomenuReport = cfgReport.sottomenu || [];
                  const smEspanso = sottomenuEspanso[r.id] || null;
                  const voci = vociViabilita(r, sottomenuReport);
                  const voce = voci && incluso ? voci.find(v => (form.id ? (v.sm.assegnazioni || {})[form.id] : (pend(r).sottomenu || {})[v.sm.id]) === v.key) : null;
                  const scegliVoce = (scelta) => patch(r, { incluso: !!scelta,
                    sottomenu: Object.fromEntries(voci.map(v => [v.sm.id, scelta && v.sm.id === scelta.sm.id ? v.key : null])) });
                  return (
                    <div key={r.id} style={{ background: incluso ? accent + "1f" : T.s2, borderRadius: 10, overflow: "hidden" }}>
                      <button type="button" onClick={() => setReportEspanso(espanso ? null : r.id)}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                          width: "100%", padding: "9px 12px", border: "none", cursor: "pointer",
                          background: "transparent", textAlign: "left" }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{r.label}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color: incluso ? accent : T.sub }}>
                            {incluso ? `✓ ${voce ? voce.nome : "Incluso"}` : "Escluso"}
                          </span>
                          <span style={{ fontSize: 11, color: T.sub, padding: "2px 4px" }}>{espanso ? "▲" : "▼"}</span>
                        </div>
                      </button>
                      {espanso && voci && (
                        <div style={{ padding: "0 12px 12px", display: "flex", gap: 6 }}>
                          {[["esc", "Escluso", !incluso, () => scegliVoce(null)],
                            ...voci.map(v => [v.sm.id, v.nome, voce === v, () => scegliVoce(v)])].map(([k, l, sel, fn]) => (
                              <button key={k} type="button" onClick={fn}
                                style={{ flex: 1, padding: "10px 4px", borderRadius: 8, cursor: "pointer", fontWeight: 800, fontSize: 12, border: "none",
                                  background: sel ? accent : T.surface, color: sel ? "#fff" : T.sub }}>{l}</button>
                          ))}
                        </div>
                      )}
                      {espanso && !voci && (
                        <div style={{ padding: "0 12px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
                          <div style={{ display: "flex", gap: 6 }}>
                            {[["incluso", true], ["escluso", false]].map(([key, val]) => (
                              <button key={key} type="button" onClick={() => setInclusione(r, val)}
                                style={{ flex: 1, padding: "7px 4px", borderRadius: 8, cursor: "pointer",
                                  fontWeight: 700, fontSize: 11, border: "none",
                                  background: incluso === val ? accent : T.surface,
                                  color: incluso === val ? "#fff" : T.sub }}>
                                {key === "incluso" ? "Incluso" : "Escluso"}
                              </button>
                            ))}
                          </div>
                          {r.type === "turnazione" && (() => {
                            // Gruppo di QUESTO modello in QUESTO report (vale per tutti i suoi eventi, solo qui): non cambia modello ne' altri report.
                            const gm = cfgReport.gruppiManuali || {};
                            const vTurno = form.id ? ((gm[form.id] === "primo" || gm[form.id] === "secondo" || gm[form.id] === "escluso") ? gm[form.id] : "") : (pend(r).turno || "");
                            const vAA = form.id ? (gm[form.id + "_appauto"] || ((gm[form.id] === "app" || gm[form.id] === "auto") ? gm[form.id] : "")) : (pend(r).appauto || "");
                            const effTurno = vTurno ? (vTurno === "escluso" ? null : vTurno) : (form.turnoVuoto ? null : (form.categoria || categoriaTurnoAutomatica(form)));
                            const effAA = vAA ? (vAA === "escluso" ? null : vAA) : (form.appAutoVuoto ? null : (form.categoriaAppAuto || categoriaAppAutoAutomatica(form) || "auto"));
                            const riga = (key, label, eff, chiave) => (
                              <div key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, padding: "3px 0" }}>
                                <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{label}</span>
                                <div style={{ display: "flex", gap: 4 }}>
                                  {[["inc", "Incluso"], ["esc", "Escluso"]].map(([k, l]) => {
                                    const attivo = k === "inc" ? eff === key : eff !== key;
                                    return (
                                      <button key={k} type="button" onClick={() => {
                                        if (k === "inc") patch(r, { [chiave]: key });
                                        else if (eff === key) patch(r, { [chiave]: "escluso" });
                                      }} style={{ padding: "6px 10px", borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 11, border: "none",
                                        background: attivo ? accent : T.surface, color: attivo ? "#fff" : T.sub }}>{l}</button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                            return (
                              <div style={{ background: T.surface, borderRadius: 8, padding: "7px 10px" }}>
                                <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 2 }}>TURNO</div>
                                {riga("primo", "1° TURNO", effTurno, "turno")}
                                {riga("secondo", "2° TURNO", effTurno, "turno")}
                                {form.tempo !== "h24" && (
                                  <>
                                    <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, margin: "6px 0 2px" }}>APP / AUTO</div>
                                    {riga("app", "APP", effAA, "appauto")}
                                    {riga("auto", "AUTO", effAA, "appauto")}
                                  </>
                                )}
                              </div>
                            );
                          })()}
                          {sottomenuReport.map(sm => {
                            const smAperto = smEspanso === sm.id;
                            const gruppoScelto = form.id ? (sm.assegnazioni || {})[form.id] || "" : ((pend(r).sottomenu || {})[sm.id] || "");
                            const gestisceGruppi = sm.tipo === "libero" && (sm.gruppi || []).length > 0;
                            return (
                              <div key={sm.id} style={{ background: T.surface, borderRadius: 8, overflow: "hidden" }}>
                                <button type="button" onClick={() => setSottomenuEspanso(prev => ({ ...prev, [r.id]: smAperto ? null : sm.id }))}
                                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                                    width: "100%", padding: "7px 10px", border: "none", cursor: "pointer",
                                    background: "transparent", textAlign: "left" }}>
                                  <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>
                                    {sm.nome || ((sm.gruppi || []).map(g => g.label).filter(Boolean).join(" · ")) || "Sottomenu"}
                                    {sm.tipo !== "libero" && <span style={{fontWeight:500,color:T.sub}}> · {sm.tipo==="modello"?"Per modello":sm.tipo==="collega"?"Per collega":sm.tipo}</span>}
                                  </span>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <span style={{ fontSize: 10, fontWeight: 800, color: gruppoScelto ? accent : T.sub }}>
                                      {gestisceGruppi ? ((sm.gruppi || []).length === 1 ? (gruppoScelto ? "✓ Incluso" : "Escluso") : ((sm.gruppi || []).find(g => g.key === gruppoScelto)?.label || "Escluso")) : "Automatico"}
                                    </span>
                                    <span style={{ fontSize: 10, color: T.sub }}>{smAperto ? "▲" : "▼"}</span>
                                  </div>
                                </button>
                                {smAperto && gestisceGruppi && (
                                  <div style={{ padding: "0 10px 8px" }}>
                                    {(sm.gruppi || []).map(g => (
                                      <div key={g.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, padding: "3px 0" }}>
                                        {(sm.gruppi || []).length > 1 && <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{g.label || "(senza nome)"}</span>}
                                        <div style={{ display: "flex", gap: 4 }}>
                                          {[["inc", "Incluso"], ["esc", "Escluso"]].map(([k, l]) => {
                                            const attivo = k === "inc" ? gruppoScelto === g.key : gruppoScelto !== g.key;
                                            return (
                                              <button key={k} type="button" onClick={() => {
                                                if (k === "inc") setSottomenuGruppo(r, sm, g.key);
                                                else if (gruppoScelto === g.key) setSottomenuGruppo(r, sm, null);
                                              }} style={{ padding: "6px 10px", borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 11, border: "none",
                                                background: attivo ? accent : T.s2, color: attivo ? "#fff" : T.sub }}>{l}</button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {smAperto && !gestisceGruppi && (
                                  <div style={{padding:"0 10px 10px",fontSize:10,color:T.sub}}>
                                    Questo sottomenu segue l’inclusione del report e si aggiorna automaticamente.
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {(() => {
        const calCorrente = (calendari || []).find(c => c.id === form.calendarId);
        // Calendari in cui esiste già un modello con lo stesso titolo e orario di inizio
        // (le copie fatte in precedenza): utile per non creare duplicati per errore.
        const titoloNorm = (form.titolo || "").trim().toUpperCase();
        const giaPresentiIn = (calendari || []).filter(c =>
          (modelli || []).some(m =>
            (m.calendarId || null) === c.id && m.id !== form.id &&
            (m.titolo || "").trim().toUpperCase() === titoloNorm &&
            (m.inizio || "") === (form.inizio || "") && (m.tempo || "") === (form.tempo || "")
          )
        );
        const altriCalendari = (calendari || []).filter(c => c.id !== form.calendarId);
        // Calendari su cui questo modello è visibile anche in sola lettura
        // tramite "Visualizza" (unica fonte di verità, stesso colore/nome
        // ovunque — diverso da "Copia" che duplica fisicamente il modello).
        const visibileAncheInIds = form.visibileAncheIn || [];
        const calendariVisibiliExtra = (calendari || []).filter(c => visibileAncheInIds.includes(c.id));
        const altriCalendariPerVisualizza = (calendari || []).filter(c => c.id !== form.calendarId);
        return (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, color: T.sub, marginBottom: 8 }}>
              📅 Presente in: <b style={{ color: T.text }}>
                {[calCorrente?.name, ...calendariVisibiliExtra.map(c => c.name)].filter(Boolean).join(", ") || "—"}
              </b>
              {giaPresentiIn.length > 0 && (
                <span> · copia già presente anche in: <b style={{ color: T.text }}>{giaPresentiIn.map(c => c.name).join(", ")}</b></span>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={onSave}
                style={{ flex: 1, background: accent, color: accentText, border: "none", borderRadius: 10,
                  padding: "9px 0", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
                💾 Salva
              </button>
              <button type="button" onClick={() => setMostraVisualizza(v => !v)}
                style={{ flex: 1, background: T.s2, color: T.text, border: `1px solid ${T.border}`, borderRadius: 10,
                  padding: "9px 0", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
                👁️ Visualizza
              </button>
              {onCopia && (
                <button type="button" onClick={() => { setEsitoCopia(""); setCalDestinazione([]); setMostraCopia(v => !v); }}
                  style={{ flex: 1, background: T.s2, color: T.text, border: `1px solid ${T.border}`, borderRadius: 10,
                    padding: "9px 0", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
                  📋 Copia
                </button>
              )}
              {onSposta && (
                <button type="button" onClick={() => { setEsitoSposta(""); setCalSposta(null); setMostraSposta(v => !v); }}
                  style={{ flex: 1, background: T.s2, color: T.text, border: `1px solid ${T.border}`, borderRadius: 10,
                    padding: "9px 0", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
                  ↔️ Sposta
                </button>
              )}
            </div>
            {mostraSposta && onSposta && (
              <div style={{ marginTop: 10, background: T.s2, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
                  Sposta questo modello in (lascia il calendario attuale):
                </div>
                {altriCalendari.length === 0 ? (
                  <div style={{ fontSize: 12, color: T.sub }}>Non ci sono altri calendari.</div>
                ) : altriCalendari.map(c => {
                  const scelto = calSposta === c.id;
                  return (
                    <button key={c.id} type="button" onClick={() => setCalSposta(scelto ? null : c.id)}
                      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                        background: scelto ? `${accent}22` : "transparent",
                        border: `1px solid ${scelto ? accent : T.border}`, borderRadius: 8,
                        padding: "8px 10px", marginBottom: 6, cursor: "pointer", color: T.text, fontSize: 13, fontWeight: 700 }}>
                      <span>{scelto ? "◉" : "○"}</span>
                      <span style={{ flex: 1 }}>{c.name}</span>
                    </button>
                  );
                })}
                {esitoSposta && (
                  <div style={{ fontSize: 12, color: T.text, margin: "4px 0 8px" }}>{esitoSposta}</div>
                )}
                {altriCalendari.length > 0 && (
                  <button type="button" disabled={!calSposta || spostaInCorso}
                    onClick={async () => {
                      setSpostaInCorso(true); setEsitoSposta("");
                      try {
                        const esito = await onSposta(calSposta);
                        setEsitoSposta(esito || "");
                        setCalSposta(null);
                      } catch (e) {
                        setEsitoSposta("❌ Errore durante lo spostamento: " + (e?.message || e));
                      }
                      setSpostaInCorso(false);
                    }}
                    style={{ width: "100%", background: !calSposta || spostaInCorso ? T.border : accent,
                      color: !calSposta || spostaInCorso ? T.sub : accentText,
                      border: "none", borderRadius: 8, padding: "9px 0", fontWeight: 800, fontSize: 13,
                      cursor: !calSposta || spostaInCorso ? "not-allowed" : "pointer" }}>
                    {spostaInCorso ? "⏳ Spostamento…" : (calSposta ? `Sposta in ${(calendari || []).find(c => c.id === calSposta)?.name || ""}` : "Sposta")}
                  </button>
                )}
              </div>
            )}
            {mostraVisualizza && (
              <div style={{ marginTop: 10, background: T.s2, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
                  Rendi visibile anche in (sola visualizzazione):
                </div>
                {altriCalendariPerVisualizza.length === 0 ? (
                  <div style={{ fontSize: 12, color: T.sub }}>Non ci sono altri calendari.</div>
                ) : altriCalendariPerVisualizza.map(c => {
                  const scelto = visibileAncheInIds.includes(c.id);
                  return (
                    <button key={c.id} type="button"
                      onClick={() => setForm(f => {
                        const attuale = f.visibileAncheIn || [];
                        const nuovo = attuale.includes(c.id) ? attuale.filter(x => x !== c.id) : [...attuale, c.id];
                        return { ...f, visibileAncheIn: nuovo };
                      })}
                      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                        background: scelto ? `${accent}22` : "transparent",
                        border: `1px solid ${scelto ? accent : T.border}`, borderRadius: 8,
                        padding: "8px 10px", marginBottom: 6, cursor: "pointer", color: T.text, fontSize: 13, fontWeight: 700 }}>
                      <span>{scelto ? "☑" : "☐"}</span>
                      <span style={{ flex: 1 }}>{c.name}</span>
                    </button>
                  );
                })}
                <div style={{ fontSize: 11, color: T.sub, marginTop: 4 }}>
                  La selezione si applica al salvataggio (💾 Salva).
                </div>
              </div>
            )}
            {mostraCopia && onCopia && (
              <div style={{ marginTop: 10, background: T.s2, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
                  Copia questo modello in:
                </div>
                {altriCalendari.length === 0 ? (
                  <div style={{ fontSize: 12, color: T.sub }}>Non ci sono altri calendari.</div>
                ) : altriCalendari.map(c => {
                  const scelto = calDestinazione.includes(c.id);
                  const gia = giaPresentiIn.some(g => g.id === c.id);
                  return (
                    <button key={c.id} type="button"
                      onClick={() => setCalDestinazione(prev => prev.includes(c.id) ? prev.filter(x => x !== c.id) : [...prev, c.id])}
                      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                        background: scelto ? `${accent}22` : "transparent",
                        border: `1px solid ${scelto ? accent : T.border}`, borderRadius: 8,
                        padding: "8px 10px", marginBottom: 6, cursor: "pointer", color: T.text, fontSize: 13, fontWeight: 700 }}>
                      <span>{scelto ? "☑" : "☐"}</span>
                      <span style={{ flex: 1 }}>{c.name}</span>
                      {gia && <span style={{ fontSize: 10, color: "#f59e0b", fontWeight: 800 }}>già presente</span>}
                    </button>
                  );
                })}
                {esitoCopia && (
                  <div style={{ fontSize: 12, color: T.text, margin: "4px 0 8px" }}>{esitoCopia}</div>
                )}
                {altriCalendari.length > 0 && (
                  <button type="button" disabled={calDestinazione.length === 0 || copiaInCorso}
                    onClick={async () => {
                      setCopiaInCorso(true); setEsitoCopia("");
                      try {
                        const esito = await onCopia(calDestinazione);
                        setEsitoCopia(esito || "");
                        setCalDestinazione([]);
                      } catch (e) {
                        setEsitoCopia("❌ Errore durante la copia: " + (e?.message || e));
                      }
                      setCopiaInCorso(false);
                    }}
                    style={{ width: "100%", background: calDestinazione.length === 0 || copiaInCorso ? T.border : accent,
                      color: calDestinazione.length === 0 || copiaInCorso ? T.sub : accentText,
                      border: "none", borderRadius: 8, padding: "9px 0", fontWeight: 800, fontSize: 13,
                      cursor: calDestinazione.length === 0 || copiaInCorso ? "not-allowed" : "pointer" }}>
                    {copiaInCorso ? "⏳ Copia in corso…" : (calDestinazione.length === 0 ? "Copia" : `Copia in ${calDestinazione.length} ${calDestinazione.length === 1 ? "calendario" : "calendari"}`)}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

// Card di riepilogo di un modello, per le liste (02-Modelli.jsx).
export function ModelloCard({
  T, modello, accent, onEdit, onDelete,
  selectMode, selected, onToggleSelect,
  onMoveUp, onMoveDown,
  isDragging, isDropTarget,
  onTouchStart, onTouchMove, onTouchEnd,
  onDragStart, onDragOver, onDrop, onDragEnd,
  fasceAutomatiche, nomeCalendario = "",
  // Selezione multipla in modalità spostamento (tappa 3): selMulti = questo modello è nella selezione;
  // selMultiAttiva = c'è almeno un modello selezionato (allora il tocco semplice aggiunge/toglie);
  // numSelMulti = quanti sono; onSelezioneLunga = tenuto premuto 500 ms; onToggleSelMulti = tocco.
  selMulti = false, selMultiAttiva = false, numSelMulti = 0, onSelezioneLunga, onToggleSelMulti,
}) {
  // Priorità: colore scelto a mano (coloreCustom) > H24 se il modello è
  // H24 > colore per fascia oraria, SEMPRE ricalcolato al volo con
  // getColorByTime (mai letto da modello.colore, un valore "congelato" al
  // momento del salvataggio che può divergere dall'hex attuale della
  // fascia — es. se la fascia è stata modificata dopo, o per un
  // arrotondamento diverso salvato in passato — causando la stessa fascia
  // oraria a mostrare sfumature leggermente diverse tra un modello e
  // l'altro nella lista).
  const colore = modello.coloreCustom || (modello.tempo === "h24" ? COLORE_H24 : getColorByTime(modello.inizio, fasceAutomatiche));
  const inSpostamento = !!(onMoveUp || onMoveDown || onDragStart);
  const [confermaVisibile, setConfermaVisibile] = useState(false);
  // BUGFIX drag&drop su mobile: l'attributo HTML5 draggable="true" (usato
  // per il drag col mouse su desktop) entra in conflitto con gli handler
  // onTouchStart/onTouchMove/onTouchEnd su touchscreen — il browser mobile
  // tenta di avviare il drag HTML5 nativo (che su touch è inaffidabile o
  // per nulla supportato a seconda del browser) invece di lasciar gestire
  // il gesto ai listener touch custom, bloccando di fatto il trascinamento
  // col dito. Rilevando un dispositivo touch e disattivando draggable in
  // quel caso, il drag&drop passa interamente (e correttamente) alla
  // logica onTouch* già implementata sotto, mentre desktop/mouse continua
  // a usare il drag HTML5 nativo come prima.
  const isTouchDevice = typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);

  // ── LONG-PRESS 250ms per avviare il drag col dito (Android) ──────────
  // Prima il drag partiva al primo tocco (touchAction:"none" sempre attivo +
  // draggingId impostato subito in onTouchStart), quindi non si poteva più
  // scorrere la lista col dito e il drag scattava "sempre". Ora:
  //   1. touchstart  -> parte un timer da LONG_PRESS_MS, il drag NON è attivo
  //                     e il browser può ancora scorrere la lista normalmente.
  //   2. se il dito si muove oltre MOVE_TOLERANCE px PRIMA dello scadere del
  //      timer -> è uno scroll: il timer viene annullato, nessun drag.
  //   3. allo scadere del timer (250ms, dito fermo) -> drag attivo: vibrazione breve
  //      di feedback, si chiama il vero onTouchStart del genitore e da qui in
  //      poi i touchmove vengono passati al genitore e lo scroll è bloccato.
  //   4. touchend/touchcancel -> se il drag era attivo si chiude, altrimenti
  //      si annulla solo il timer.
  // Lo scroll va bloccato con un listener NATIVO non-passive: React registra
  // touchmove come passive, quindi e.preventDefault() dentro onTouchMove di
  // React viene ignorato su Android/Chrome e la lista continuerebbe a scorrere
  // mentre si trascina. Per questo il listener è agganciato a mano via ref.
  const LONG_PRESS_MS = 250; // dimezzato rispetto ai 500ms iniziali
  const MOVE_TOLERANCE = 10; // px di tolleranza durante l'attesa dei 500ms
  const cardRef = useRef(null);
  // Copia "fantasma" della card, a opacita' piena, che segue il dito mentre
  // si trascina: l'originale resta al suo posto semitrasparente come
  // segnaposto, quindi sul telefono si vede sempre cosa si sta spostando.
  const [ghost, setGhost] = useState(null); // {x,y,w,h} oppure null
  const ghostOffset = useRef({ dx: 0, dy: 0, w: 0, h: 0 });
  const lpTimer = useRef(null);
  const lpAttivo = useRef(false);        // true = long-press scaduto, drag in corso
  const lpStart = useRef({ x: 0, y: 0 });
  // Ultimi handler in un ref: il listener nativo è registrato una volta sola
  // ma deve sempre chiamare le versioni più recenti (chiudono su dragOverId ecc.).
  const lpHandlers = useRef({});
  lpHandlers.current = { onTouchStart, onTouchMove, onTouchEnd, onSelezioneLunga };
  const touchAbilitato = !!(onTouchStart || onTouchMove);
  // Selezione multipla: dopo i 250 ms del "sposta", se il dito resta fermo fino a 500 ms il drag si annulla
  // e il modello viene SELEZIONATO. Subito dopo un tocco lungo il click sintetico va ignorato.
  const SELEZIONE_MS = 500;
  const lpTimerSel = useRef(null);
  const ultimoLungo = useRef(0);
  // Mouse (PC): tenere premuto 500 ms SENZA muovere = seleziona; se il mouse si muove parte il trascinamento nativo.
  // Sui telefoni dopo il tocco arrivano anche eventi mouse "finti": si ignorano per 1 s.
  const mouseTimer = useRef(null);
  const mouseStart = useRef({ x: 0, y: 0 });
  const mouseLungoFatto = useRef(false);
  const ultimoTouch = useRef(0);
  function mouseAnnulla() { if (mouseTimer.current) { clearTimeout(mouseTimer.current); mouseTimer.current = null; } }
  function mouseGiu(e) {
    if (e.button !== 0 || Date.now() - ultimoTouch.current < 1000) return;
    if (e.target.closest && e.target.closest("button")) return;
    mouseStart.current = { x: e.clientX, y: e.clientY };
    mouseLungoFatto.current = false;
    mouseAnnulla();
    mouseTimer.current = setTimeout(() => {
      mouseTimer.current = null;
      mouseLungoFatto.current = true;
      ultimoLungo.current = Date.now();
      const h = lpHandlers.current;
      if (h.onSelezioneLunga) h.onSelezioneLunga();
    }, SELEZIONE_MS);
  }
  function mouseMuovi(e) {
    if (!mouseTimer.current) return;
    if (Math.abs(e.clientX - mouseStart.current.x) > MOVE_TOLERANCE || Math.abs(e.clientY - mouseStart.current.y) > MOVE_TOLERANCE) mouseAnnulla();
  }
  function mouseSu() {
    mouseAnnulla();
    if (mouseLungoFatto.current) { mouseLungoFatto.current = false; ultimoLungo.current = Date.now(); } // il click dopo il rilascio non e' un tocco
  }
  useEffect(() => () => mouseAnnulla(), []);
  function lpAnnullaTimerSel() {
    if (lpTimerSel.current) { clearTimeout(lpTimerSel.current); lpTimerSel.current = null; }
  }

  function lpAnnullaTimer() {
    if (lpTimer.current) { clearTimeout(lpTimer.current); lpTimer.current = null; }
    lpAnnullaTimerSel();
  }

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !touchAbilitato) return;

    const onStart = (e) => {
      ultimoTouch.current = Date.now();
      if (e.touches.length !== 1) return;
      // Non avviare il drag se si tocca un pulsante (▲ ▼ 🗑)
      if (e.target.closest && e.target.closest("button")) return;
      lpAttivo.current = false;
      const t = e.touches[0];
      lpStart.current = { x: t.clientX, y: t.clientY };
      lpAnnullaTimer();
      lpTimer.current = setTimeout(() => {
        lpTimer.current = null;
        lpAttivo.current = true;
        try { if (navigator.vibrate) navigator.vibrate(30); } catch (_) {}
        // Fantasma: parte esattamente sopra la card, poi segue il dito
        // mantenendo lo stesso punto di presa (offset dito-card).
        const r = el.getBoundingClientRect();
        ghostOffset.current = { dx: lpStart.current.x - r.left, dy: lpStart.current.y - r.top, w: r.width, h: r.height };
        setGhost({ x: r.left, y: r.top, w: r.width, h: r.height });
        const h = lpHandlers.current;
        if (h.onTouchStart) h.onTouchStart(e);
        // 500 ms in totale, dito fermo: da "sposta" a "seleziona".
        if (h.onSelezioneLunga) {
          lpTimerSel.current = setTimeout(() => {
            lpTimerSel.current = null;
            if (!lpAttivo.current) return;
            lpAttivo.current = false;
            ultimoLungo.current = Date.now();
            try { if (navigator.vibrate) navigator.vibrate([20, 40, 20]); } catch (_) {}
            setGhost(null);
            const hh = lpHandlers.current;
            if (hh.onSelezioneLunga) hh.onSelezioneLunga();
          }, SELEZIONE_MS - LONG_PRESS_MS);
        }
      }, LONG_PRESS_MS);
    };

    const onMove = (e) => {
      const t = e.touches[0];
      if (!lpAttivo.current) {
        // Ancora in attesa dei 500ms: se il dito si sposta è uno scroll.
        if (lpTimer.current) {
          const dx = Math.abs(t.clientX - lpStart.current.x);
          const dy = Math.abs(t.clientY - lpStart.current.y);
          if (dx > MOVE_TOLERANCE || dy > MOVE_TOLERANCE) lpAnnullaTimer();
        }
        return; // nessun preventDefault -> lo scroll nativo funziona
      }
      // Drag attivo: blocca lo scroll della pagina e passa il gesto al genitore.
      if (e.cancelable) e.preventDefault();
      // Se il dito si sposta, è un trascinamento vero: niente selezione a 500 ms.
      if (lpTimerSel.current) {
        const mx = Math.abs(t.clientX - lpStart.current.x), my = Math.abs(t.clientY - lpStart.current.y);
        if (mx > MOVE_TOLERANCE || my > MOVE_TOLERANCE) lpAnnullaTimerSel();
      }
      const o = ghostOffset.current;
      setGhost({ x: t.clientX - o.dx, y: t.clientY - o.dy, w: o.w, h: o.h });
      const h = lpHandlers.current;
      if (h.onTouchMove) h.onTouchMove(e);
    };

    const onEnd = (e) => {
      lpAnnullaTimer();
      if (!lpAttivo.current) return; // tap o scroll normale: nulla da chiudere
      lpAttivo.current = false;
      ultimoLungo.current = Date.now(); // il click che segue il rilascio non deve contare come tocco
      setGhost(null);
      const h = lpHandlers.current;
      if (h.onTouchEnd) h.onTouchEnd(e);
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      lpAnnullaTimer();
      setGhost(null);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [touchAbilitato]);

  return (
    <div data-modello-id={modello.id}
      ref={cardRef}
      draggable={!!onDragStart && !isTouchDevice}
      // Menu contestuale di Android (pressione lunga = "copia/condividi")
      // disattivato in modalità spostamento, altrimenti compare proprio
      // allo scadere del long-press e disturba il drag.
      onContextMenu={touchAbilitato ? (e => e.preventDefault()) : undefined}
      onDragStart={onDragStart ? (e => { mouseAnnulla(); onDragStart(e); }) : undefined}
      onDragOver={onDragOver || undefined}
      onDrop={onDrop || undefined}
      onDragEnd={onDragEnd || undefined}
      onMouseDown={onSelezioneLunga ? mouseGiu : undefined}
      onMouseMove={onSelezioneLunga ? mouseMuovi : undefined}
      onMouseUp={onSelezioneLunga ? mouseSu : undefined}
      onMouseLeave={onSelezioneLunga ? mouseSu : undefined}
      onClick={selectMode ? onToggleSelect : (onToggleSelMulti ? (e => {
        if (Date.now() - ultimoLungo.current < 600) return; // era un tocco lungo / trascinamento, non un tocco
        if (selMultiAttiva || (e && (e.ctrlKey || e.metaKey || e.shiftKey))) onToggleSelMulti();
      }) : undefined)}
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: (selectMode && selected) || selMulti ? `${accent}22` : T.surface,
        border: (selectMode && selected) || selMulti ? `2px solid ${accent}` : `1px solid ${T.border}`,
        borderTop: isDropTarget ? `3px solid ${accent}` : undefined,
        borderRadius: 12, padding: "12px 14px", marginBottom: 8,
        marginTop: isDropTarget ? -2 : 0,
        // Modello in trascinamento: 35% di opacità (cioè 65% di trasparenza
        // sul contenuto), ben visibile ma chiaramente "sollevato" rispetto
        // alle altre card. Il bordo accent lo rende riconoscibile anche
        // sopra sfondi chiari/scuri.
        opacity: isDragging ? 0.35 : 1,
        cursor: selectMode ? "pointer" : (inSpostamento ? "grab" : "default"),
        // Impedisce al browser mobile di intercettare il gesto come scroll
        // verticale della pagina quando si trascina la card col dito: senza
        // questo, su alcuni browser/OS il preventDefault() dentro
        // onTouchMove può essere ignorato (listener trattato come
        // "passive"), e il drag col dito non parte mai o si interrompe
        // subito, pur funzionando regolarmente col mouse su desktop.
        // NON più "none" fisso: con "none" il browser non scorreva mai e il
        // long-press non serviva. Ora il blocco dello scroll avviene solo
        // dopo il long-press, via preventDefault nel listener nativo non-passive
        // (vedi useEffect sopra); "pan-y" lascia lo scroll libero prima.
        touchAction: touchAbilitato ? "pan-y" : undefined,
        // Evita selezione del testo e callout di Android durante il long-press.
        WebkitUserSelect: touchAbilitato ? "none" : undefined,
        userSelect: touchAbilitato ? "none" : undefined,
        WebkitTouchCallout: touchAbilitato ? "none" : undefined,
      }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
        {selMulti && (
          <div style={{ width: 22, height: 22, borderRadius: 11, background: accent, color: getContrastTextColor(accent), flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900 }}>✓</div>
        )}
        <div style={{ width: 28, height: 28, borderRadius: 6, background: colore, flexShrink: 0, alignSelf: "center", marginLeft: 2, marginRight: 2 }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {modello.label||modello.titolo}
          </div>
          <div style={{ fontSize: 18, color: T.sub }}>
            {modello.tempo === "h24" ? "H24" : (() => {
              const fineCalcolata = calcFineModello(modello) || modello.fine || "—";
              const testoOrario = `${modello.inizio || "—"} – ${fineCalcolata}`;
              if (!modello.inizio || fineCalcolata === "—") return testoOrario;
              const minuti = calcDurata(modello.inizio, fineCalcolata);
              const testoDurata = formattaDurataHM(minuti);
              return testoDurata ? `${testoOrario} • ${testoDurata}` : testoOrario;
            })()}
          </div>
          {nomeCalendario && (
            <div style={{ fontSize: 11, color: T.sub, marginTop: 1 }}>📅 {nomeCalendario}</div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        {(onMoveUp || onMoveDown) && (
          <div style={{ display: "flex", flexDirection: "row", gap: 4, marginRight: 4 }}>
            <button type="button" onClick={e => { e.stopPropagation(); onMoveUp && onMoveUp(); }}
              disabled={!onMoveUp}
              style={{ ...NB, background: T.s2, color: onMoveUp ? T.text : T.border, border: `1px solid ${T.border}`,
                padding: "4px 8px", fontSize: 14, lineHeight: 1, cursor: onMoveUp ? "pointer" : "default" }}>▲</button>
            <button type="button" onClick={e => { e.stopPropagation(); onMoveDown && onMoveDown(); }}
              disabled={!onMoveDown}
              style={{ ...NB, background: T.s2, color: onMoveDown ? T.text : T.border, border: `1px solid ${T.border}`,
                padding: "4px 8px", fontSize: 14, lineHeight: 1, cursor: onMoveDown ? "pointer" : "default" }}>▼</button>
          </div>
        )}
        {onDelete && <button onClick={e => { e.stopPropagation(); setConfermaVisibile(true); }}
          style={{ ...NB, background: "none", color: "#ef4444", padding: 8, fontSize: 20, lineHeight: 1 }}>🗑</button>}
      </div>
      {ghost && (
        <div style={{
          position: "fixed", left: ghost.x, top: ghost.y, width: ghost.w, height: ghost.h,
          zIndex: 9999, pointerEvents: "none", boxSizing: "border-box",
          display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
          background: T.surface, border: `2px solid ${accent}`, borderRadius: 12,
          boxShadow: "0 10px 28px rgba(0,0,0,0.35)", transform: "scale(1.03)",
          opacity: 1,
        }}>
          {selMulti && numSelMulti > 1 && (
            <div style={{ position: "absolute", top: -10, right: -6, minWidth: 26, height: 26, padding: "0 7px", boxSizing: "border-box",
              borderRadius: 13, background: accent, color: getContrastTextColor(accent), fontSize: 14, fontWeight: 900,
              display: "flex", alignItems: "center", justifyContent: "center" }}>×{numSelMulti}</div>
          )}
          <div style={{ width: 28, height: 28, borderRadius: 6, background: colore, flexShrink: 0, marginLeft: 2, marginRight: 2 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {modello.label||modello.titolo}
            </div>
            <div style={{ fontSize: 18, color: T.sub }}>
              {modello.tempo === "h24" ? "H24" : `${modello.inizio || "—"} – ${calcFineModello(modello) || modello.fine || "—"}`}
            </div>
          </div>
        </div>
      )}
      {confermaVisibile && (
        <ConfermaEliminazione T={T} testo={`Vuoi eliminare "${modello.label||modello.titolo}"?`}
          onConferma={() => { setConfermaVisibile(false); onDelete(modello); }}
          onAnnulla={() => setConfermaVisibile(false)} />
      )}
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// RotazioneCard — riepilogo di una rotazione nell'elenco.
// ─────────────────────────────────────────────────────────────────────

export function RotazioneCard({ T, rot, accent, onOpen, onEdit, onDelete, onMoveUp, onMoveDown }) {
  const [confermaVisibile, setConfermaVisibile] = useState(false);
  const tipoLabel = rot.tipo === "domeniche" ? "🗓 Domeniche 1/4"
    : rot.tipo === "reperibilita" ? "📞 Reperibilità"
    : rot.tipo === "nlrs_scalante" ? "📅 RS/NL Scalante"
    : "🗓️ Personalizzata";
  return (
    <>
    <div onClick={() => onOpen && onOpen(rot)} style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 14px",
      marginBottom: 8, cursor: onOpen ? "pointer" : "default",
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>{rot.titolo || "Senza nome"}</div>
        <div style={{ fontSize: 18, color: T.sub, marginTop: 2 }}>{tipoLabel}</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        {(onMoveUp || onMoveDown) && (
          <div style={{ display: "flex", flexDirection: "row", gap: 4, marginRight: 4 }}>
            <button type="button" onClick={e => { e.stopPropagation(); onMoveUp && onMoveUp(); }}
              disabled={!onMoveUp}
              style={{ ...NB, background: T.s2, color: onMoveUp ? T.text : T.border, border: `1px solid ${T.border}`,
                padding: "4px 8px", fontSize: 14, lineHeight: 1, cursor: onMoveUp ? "pointer" : "default" }}>▲</button>
            <button type="button" onClick={e => { e.stopPropagation(); onMoveDown && onMoveDown(); }}
              disabled={!onMoveDown}
              style={{ ...NB, background: T.s2, color: onMoveDown ? T.text : T.border, border: `1px solid ${T.border}`,
                padding: "4px 8px", fontSize: 14, lineHeight: 1, cursor: onMoveDown ? "pointer" : "default" }}>▼</button>
          </div>
        )}
        {onEdit && (
          <button onClick={e => { e.stopPropagation(); onEdit(rot); }}
            style={{ ...NB, background: "none", color: accent, padding: 8, fontSize: 20, lineHeight: 1 }}>✎</button>
        )}
        {onDelete && (
          <button onClick={e => { e.stopPropagation(); setConfermaVisibile(true); }}
            style={{ ...NB, background: "none", color: "#ef4444", padding: 8, fontSize: 20, lineHeight: 1 }}>🗑</button>
        )}
      </div>
    </div>
    {confermaVisibile && (
      <ConfermaEliminazione T={T} testo={`Vuoi eliminare "${rot.titolo || 'questa rotazione'}"?`}
        onConferma={() => { setConfermaVisibile(false); onDelete(rot); }}
        onAnnulla={() => setConfermaVisibile(false)} />
    )}
    </>
  );
}


// ─────────────────────────────────────────────────────────────────────
// NLRSScalanteView — vista dettaglio per il tipo "nlrs_scalante"
// (RS venerdì -> NL+7gg, poi giovedì, mercoledì... salta domenica).
// La logica di calcolo/inserimento resta in applyRotazione (06-Logica.jsx,
// invariata); qui si mostra solo un riepilogo dei modelli assegnati.
// ─────────────────────────────────────────────────────────────────────

// NLRSView — vista dettaglio per il tipo "nlrs" (RS/NL fisso, senza scalo
// di giorno ad ogni quartina). Mostra solo i due modelli associati; a
// differenza di NLRSScalanteView non c'è una sequenza di giorni da
// visualizzare perché il giorno di RS/NL resta lo stesso ogni settimana.
export function NLRSView({ rot, T, accent, modelli }) {
  const modRS = modelli.find(m => m.id === rot.modelloRSId);
  const modNL = modelli.find(m => m.id === rot.modelloNLId);

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>MODELLO RS</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: modRS?.coloreCustom || accent }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(modRS?.label||modRS?.titolo) || "— nessun modello —"}</div>
          </div>
        </div>
        <div style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>MODELLO NL</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: modNL?.coloreCustom || accent }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(modNL?.label||modNL?.titolo) || "— nessun modello —"}</div>
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11, color: T.sub, marginTop: 10 }}>
        RS e NL sono fissi: stesso giorno della settimana ad ogni ciclo, senza scalo.
      </div>
    </div>
  );
}

export function NLRSScalanteView({ rot, T, accent, modelli }) {
  const modRS = modelli.find(m => m.id === rot.modelloRSId);
  const modNL = modelli.find(m => m.id === rot.modelloNLId);
  const SEQ_LABEL = ["Ven", "Gio", "Mer", "Mar", "Lun", "Sab"];

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>MODELLO RS</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: modRS?.coloreCustom || accent }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(modRS?.label||modRS?.titolo) || "— nessun modello —"}</div>
          </div>
        </div>
        <div style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>MODELLO NL</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: modNL?.coloreCustom || accent }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(modNL?.label||modNL?.titolo) || "— nessun modello —"}</div>
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 8 }}>
        SEQUENZA DI SCALO (un giorno diverso ogni quartina)
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {SEQ_LABEL.map((g, i) => (
          <div key={g} style={{
            padding: "6px 10px", borderRadius: 8, background: T.s2, border: `1px solid ${T.border}`,
            fontSize: 12, fontWeight: 700, color: T.text,
          }}>
            {i + 1}. {g}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, color: T.sub, marginTop: 10 }}>
        La data effettiva di partenza è agganciata alle quartine (Domeniche 1/4) già presenti a calendario.
      </div>
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// DomenicheView — vista dettaglio per il tipo "domeniche" (1 domenica
// lavoro ogni 4 settimane).
// ─────────────────────────────────────────────────────────────────────

export function DomenicheView({ rot, T, accent, modelli, fasceAutomatiche, sundayColor, onUpdate }) {
  const modLav = modelli.find(m => m.id === rot.modellaLavoroId);
  const modRip = modelli.find(m => m.id === rot.modelloNLId);

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>DOMENICA LAVORO</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: modLav?.coloreCustom || accent }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(modLav?.label||modLav?.titolo) || "— nessun modello —"}</div>
          </div>
        </div>
        <div style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>DOMENICHE RIPOSO</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: modRip?.coloreCustom || accent }} />
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(modRip?.label||modRip?.titolo) || "— nessun modello —"}</div>
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11, color: T.sub }}>
        1 domenica di lavoro ogni 4 settimane, a partire dalla data di applicazione della rotazione.
      </div>
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// PARTE REPERIBILITÀ — turno 14:00-24:00 e turno 00:00-14:00 a scalare
// ogni 8 giorni. (invariato rispetto alla patch già validata)
// ─────────────────────────────────────────────────────────────────────

export function ReperibilitaFormFields({ T, form, setForm, accent, accentText, modelli, fasceAutomatiche = [] }) {
  const mancaQualcheModello = !form.modelloRSId || !form.modelloNLId || !form.modelloG3Id || !form.modelloG4Id;

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 6 }}>
        MODELLO GIORNO 1
      </div>
      <ModelloSelectorCollassabile T={T} modelli={modelli} value={form.modelloRSId} fasceAutomatiche={fasceAutomatiche}
        onChange={id => setForm(prev => ({ ...prev, modelloRSId: id }))} />

      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, margin: "10px 0 6px" }}>
        MODELLO GIORNO 2 (Giorno 1 + 1)
      </div>
      <ModelloSelectorCollassabile T={T} modelli={modelli} value={form.modelloNLId} fasceAutomatiche={fasceAutomatiche}
        onChange={id => setForm(prev => ({ ...prev, modelloNLId: id }))} />

      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, margin: "10px 0 6px" }}>
        MODELLO GIORNO 3 (Giorno 2 + 7)
      </div>
      <ModelloSelectorCollassabile T={T} modelli={modelli} value={form.modelloG3Id} fasceAutomatiche={fasceAutomatiche}
        onChange={id => setForm(prev => ({ ...prev, modelloG3Id: id }))} />

      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, margin: "10px 0 6px" }}>
        MODELLO GIORNO 4 (Giorno 3 + 1)
      </div>
      <ModelloSelectorCollassabile T={T} modelli={modelli} value={form.modelloG4Id} fasceAutomatiche={fasceAutomatiche}
        onChange={id => setForm(prev => ({ ...prev, modelloG4Id: id }))} />

      <div style={{ fontSize: 11, color: T.sub, marginTop: 10, marginBottom: 4 }}>
        Il ciclo genera 4 eventi a catena: Giorno 1 → +1 → Giorno 2 → +7 → Giorno 3 → +1 → Giorno 4.
        Il ciclo successivo riparte 16 giorni dopo il Giorno 1 precedente, con la stessa
        sequenza e gli stessi 4 modelli nello stesso ordine.
      </div>

      {mancaQualcheModello && (
        <div style={{ fontSize: 12, color: "#ef4444", fontWeight: 700, marginTop: 10,
          background: "#ef444422", border: "1px solid #ef4444", borderRadius: 8, padding: "8px 10px" }}>
          ⚠️ Seleziona un modello per tutti e 4 i giorni,
          altrimenti l'applicazione della rotazione non genera tutti gli eventi.
        </div>
      )}
    </div>
  );
}

export function ReperibilitaView({ rot, T, accent, modelli }) {
  const modA = modelli.find(m => m.id === rot.modelloRSId);
  const modB = modelli.find(m => m.id === rot.modelloNLId);
  const modC = modelli.find(m => m.id === rot.modelloG3Id);
  const modD = modelli.find(m => m.id === rot.modelloG4Id);
  const anteprima = calcolaAnteprimaReperibilita(rot, 12);

  const NOMI_GIORNI = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
  const MOD_PER_GIORNO = { 1: modA, 2: modB, 3: modC, 4: modD };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        {[1, 2, 3, 4].map(g => {
          const mod = MOD_PER_GIORNO[g];
          return (
            <div key={g} style={{ flex: "1 1 45%", background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
              <div style={{ fontSize: 10, color: T.sub, fontWeight: 700, marginBottom: 4 }}>GIORNO {g}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: mod?.coloreCustom || accent }} />
                <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{(mod?.label||mod?.titolo) || "— nessun modello —"}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 8 }}>
        ANTEPRIMA (prossimi {anteprima.length} giorni di turno)
      </div>
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
        {anteprima.map((r, i) => {
          const [ry, rm, rd] = r.data.split("-").map(Number);
          const giornoSett = NOMI_GIORNI[new Date(ry, rm - 1, rd).getDay()];
          const mod = MOD_PER_GIORNO[r.giornoCiclo];
          return (
            <div key={r.data + r.giornoCiclo} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "9px 14px", borderBottom: i < anteprima.length - 1 ? `1px solid ${T.border}` : "none"
            }}>
              <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>
                {giornoSett} {rd}/{rm}/{ry}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: mod?.coloreCustom || accent }} />
                <div style={{ fontSize: 12, color: T.sub }}>{(mod?.label||mod?.titolo) || `Giorno ${r.giornoCiclo}`}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// GRIGLIA PERSONALIZZATA — 7 (giorni) x 52 (settimane), a scelta di
// modello da lista. (invariato rispetto alla patch già validata)
// ─────────────────────────────────────────────────────────────────────

const NOMI_GIORNI_GRIGLIA = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

// Scritta di una cella della griglia: occupa tutta la larghezza disponibile (da bordo a bordo)
// e viene allungata in altezza di 1,5 volte rispetto alla proporzione normale.
const FONT_CELLA_GRIGLIA = "800 100px Roboto, system-ui, sans-serif";
let _canvasCella = null;
function larghezzaTestoCella(testo) {
  try {
    _canvasCella = _canvasCella || document.createElement("canvas");
    const ctx = _canvasCella.getContext("2d");
    ctx.font = FONT_CELLA_GRIGLIA;
    return Math.max(20, Math.round(ctx.measureText(testo).width));
  } catch { return Math.max(20, testo.length * 62); }
}
function TestoCellaGriglia({ testo }) {
  const w = larghezzaTestoCella(testo);
  return (
    <svg viewBox={`0 0 ${w} 84`} aria-hidden="true"
      style={{ width: "100%", height: "auto", display: "block", transform: "scaleY(1.5)", overflow: "visible" }}>
      <text x="0" y="74" textLength={w} lengthAdjust="spacingAndGlyphs" fill="currentColor"
        style={{ font: FONT_CELLA_GRIGLIA }}>{testo}</text>
    </svg>
  );
}

export function GrigliaRotazione({ rot, T, accent, modelli, fasceAutomatiche, sundayColor, onUpdate }) {
  const [pallinoAttivo, setPallinoAttivo] = useState(null);
  const [modelloSelezionato, setModelloSelezionato] = useState(null);

  const matrice = useMemo(() => costruisciMatriceGriglia(rot), [rot?.dataInizio]);
  const griglia = rot.griglia || {};

  function coloreDiData(dateKey) {
    const modId = griglia[dateKey];
    if (!modId) return null;
    const mod = modelli.find(m => m.id === modId);
    if (!mod) return accent;
    return mod.coloreCustom || (mod.tempo === "h24" ? COLORE_H24 : getColorByTime(mod.inizio, fasceAutomatiche));
  }

  function clickPallino(dateKey) {
    if (modelloSelezionato !== null) {
      const nuova = { ...griglia };
      if (modelloSelezionato === "__clear__") delete nuova[dateKey];
      else nuova[dateKey] = modelloSelezionato;
      onUpdate(nuova);
      return;
    }
    setPallinoAttivo(dateKey);
  }

  return (
    <div style={{ flex: 1, overflow: "auto", padding: "6px 8px 60px" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 4 }}>
        SELEZIONA UN MODELLO, POI TOCCA I PALLINI DELLA GRIGLIA
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        <button onClick={() => setModelloSelezionato(m => m === "__clear__" ? null : "__clear__")}
          style={{
            display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 20,
            border: `1.5px solid ${modelloSelezionato === "__clear__" ? "#ef4444" : T.border}`,
            background: modelloSelezionato === "__clear__" ? "#ef4444" : T.s2,
            color: modelloSelezionato === "__clear__" ? "#fff" : T.text,
            fontSize: 12, fontWeight: 700, cursor: "pointer"
          }}>
          ✕ Vuoto
        </button>
        {modelli.map(m => {
          const attivo = modelloSelezionato === m.id;
          const colM = m.coloreCustom || (m.tempo === "h24" ? COLORE_H24 : getColorByTime(m.inizio, fasceAutomatiche));
          return (
            <button key={m.id} onClick={() => setModelloSelezionato(cur => cur === m.id ? null : m.id)}
              style={{
                display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 20,
                border: `1.5px solid ${attivo ? colM : T.border}`,
                background: attivo ? colM : T.s2,
                color: attivo ? getContrastTextColor(colM) : T.text,
                fontSize: 12, fontWeight: 700, cursor: "pointer"
              }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: colM }} />
              {m.label||m.titolo}
            </button>
          );
        })}
      </div>

      <div style={{ overflowX: "auto", border: `1px solid ${T.border}`, borderRadius: 10, background: "#ffffff" }}>
        <div style={{ display: "block", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{
              width: 16, flexShrink: 0, fontSize: 10, fontWeight: 700, color: "#0f172a",
              textAlign: "right", paddingRight: 2, position: "sticky", left: 0, background: "#ffffff"
            }} />
            {NOMI_GIORNI_GRIGLIA.map(nomeGiorno => (
              <div key={nomeGiorno} style={{
                flex: 1, minWidth: 0, fontSize: 10, fontWeight: 700, color: "#0f172a", textAlign: "center"
              }}>
                {nomeGiorno}
              </div>
            ))}
          </div>
          {matrice.map((settimana, w) => (
            <div key={w} style={{ display: "flex", alignItems: "center" }}>
              <div style={{
                width: 16, flexShrink: 0, fontSize: 9, fontWeight: 700, color: "#0f172a",
                textAlign: "right", paddingRight: 2, position: "sticky", left: 0, background: "#ffffff"
              }}>
                {w + 1}
              </div>
              {settimana.map((dateKey, g) => {
                const colore = coloreDiData(dateKey);
                const modCella = griglia[dateKey] ? modelli.find(m => m.id === griglia[dateKey]) : null;
                const testoCella = modCella ? (modCella.label || modCella.titolo || "") : "";
                return (
                  <div key={dateKey} title={dateKey} onClick={() => clickPallino(dateKey)}
                    style={{
                      flex: 1, minWidth: 0, height: 34, margin: 2, borderRadius: 12, flexShrink: 0,
                      background: colore || "#ffffff",
                      border: "1.5px solid #000000",
                      cursor: "pointer", boxSizing: "border-box",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      padding: "0 2px", overflow: "hidden",
                      color: colore ? getContrastTextColor(colore) : "#0f172a"
                    }}>{testoCella ? <TestoCellaGriglia testo={testoCella} /> : null}</div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {pallinoAttivo && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 700,
          display: "flex", alignItems: "flex-end"
        }} onClick={() => setPallinoAttivo(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            width: "100%", background: T.surface, borderRadius: "16px 16px 0 0", padding: 16, maxHeight: "70vh", overflowY: "auto"
          }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: T.text, marginBottom: 12 }}>
              {pallinoAttivo}
            </div>
            <ModelloSelector T={T} modelli={modelli} value={griglia[pallinoAttivo] || null} fasceAutomatiche={fasceAutomatiche}
              onChange={id => {
                const nuova = { ...griglia };
                if (id) nuova[pallinoAttivo] = id; else delete nuova[pallinoAttivo];
                onUpdate(nuova);
                setPallinoAttivo(null);
              }} />
          </div>
        </div>
      )}
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// RotazioneForm — form "Nuova rotazione" (i 4 bottoni tipo). NL/RS
// classico rimosso, Reperibilità aggiunta al suo posto.
// ─────────────────────────────────────────────────────────────────────

export function RotazioneForm({ T, form, setForm, accent, modelli, sortedModelli, fasceAutomatiche = [], onSave }) {
  const accentText = getContrastTextColor(accent);
  const listaModelli = sortedModelli || modelli || [];

  const TIPI = [
    { key: "personalizzata", label: "🗓️ Personalizzata" },
    { key: "domeniche",      label: "📅 Domeniche 1/4" },
    { key: "reperibilita",   label: "📞 Reperibilità" },
    { key: "nlrs_scalante",  label: "📆 RS/NL scalante" },
  ];

  function setTipo(tipo) {
    setForm(prev => ({ ...prev, tipo }));
  }

  return (
    <div style={{ padding: 16 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 8 }}>
        TIPO DI ROTAZIONE
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
        {TIPI.map(t => (
          <button key={t.key} type="button" onClick={() => setTipo(t.key)}
            style={{
              background: form.tipo === t.key ? accent : T.s2,
              color: form.tipo === t.key ? accentText : T.text,
              border: `1px solid ${form.tipo === t.key ? accent : T.border}`,
              borderRadius: 10, padding: "12px 10px", fontWeight: 700, fontSize: 13,
              cursor: "pointer", textAlign: "left"
            }}>
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 6 }}>
        TITOLO ROTAZIONE
      </div>
      <input value={form.titolo || ""} onChange={e => {
          const fix = preparaFixCursore(e);
          setForm(prev => ({ ...prev, titolo: e.target.value.toUpperCase() }));
          fix();
        }}
        placeholder="es. Reperibilità Team A"
        style={{ width: "100%", boxSizing: "border-box", background: T.s2, border: `1px solid ${T.border}`,
          borderRadius: 8, padding: "10px 12px", color: T.text, fontSize: 14, marginBottom: 16 }} />

      {form.tipo === "reperibilita" && (
        <ReperibilitaFormFields T={T} form={form} setForm={setForm} accent={accent}
          accentText={accentText} modelli={listaModelli} fasceAutomatiche={fasceAutomatiche} />
      )}

      {form.tipo === "domeniche" && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 6 }}>MODELLO GIORNO LAVORO</div>
          <ModelloSelectorCollassabile T={T} modelli={listaModelli} value={form.modellaLavoroId} fasceAutomatiche={fasceAutomatiche}
            onChange={id => setForm(prev => ({ ...prev, modellaLavoroId: id }))} />
        </div>
      )}

      {form.tipo === "nlrs_scalante" && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, marginBottom: 6 }}>MODELLO RS</div>
          <ModelloSelectorCollassabile T={T} modelli={listaModelli} value={form.modelloRSId} fasceAutomatiche={fasceAutomatiche}
            onChange={id => setForm(prev => ({ ...prev, modelloRSId: id }))} />
          <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, margin: "10px 0 6px" }}>MODELLO NL</div>
          <ModelloSelectorCollassabile T={T} modelli={listaModelli} value={form.modelloNLId} fasceAutomatiche={fasceAutomatiche}
            onChange={id => setForm(prev => ({ ...prev, modelloNLId: id }))} />
        </div>
      )}

      <button onClick={onSave}
        style={{ width: "100%", background: accent, color: accentText, border: "none", borderRadius: 10,
          padding: "13px 0", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
        💾 Salva rotazione
      </button>
    </div>
  );
}

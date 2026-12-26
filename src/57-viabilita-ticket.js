// ═══════════════════════════════════════════════════════════════
// 57-viabilita-ticket.js — regole di Viabilità e Ticket (report dedicati).
//  Viabilità: ogni modello sta in una fascia con il suo importo massimo (10, 15, 20... lo scrivi tu).
//   Il massimo non cresce mai (anche con 8 ore). Per ogni ora, anche solo iniziata, di minuti presi
//   rispetto alla durata del modello si toglie importo ÷ 6,25 (15 € → 2,40 €, 10 € → 1,60 €).
//  Ticket: spetta nei giorni con piu' di 6h00 lavorate (da 6h01 = 361 minuti).
// ═══════════════════════════════════════════════════════════════

export const ORE_SOGLIA_VIABILITA = 6.25;  // 6h15 in ore: serve a ricavare la quota oraria
export const SOGLIA_TICKET_MIN = 361;      // 6h01

const arrotonda = (n) => Math.round(n * 100) / 100;

// Euro tolti per ogni ora (anche solo iniziata) di minuti presi.
export const quotaOrariaViabilita = (importo) => arrotonda((Number(importo) || 0) / ORE_SOGLIA_VIABILITA);

// importo = massimo della fascia; minutiPrevisti = durata del modello (375 = 6h15, 390 = 6h30...);
// minutiEffettivi = minuti lavorati davvero (con protrazioni e minuti presi). Mancanti = presi rispetto al modello.
export function viabilitaGiorno(importo, minutiPrevisti, minutiEffettivi) {
  const max = Number(importo) || 0;
  const mancanti = Math.max(0, (Number(minutiPrevisti) || 0) - (Number(minutiEffettivi) || 0));
  const oreScalate = Math.ceil(mancanti / 60);
  const scalato = Math.min(max, arrotonda(oreScalate * ((max) / ORE_SOGLIA_VIABILITA)));
  return { importo: arrotonda(Math.max(0, max - scalato)), scalato: arrotonda(scalato), oreScalate, minutiMancanti: mancanti };
}

export const haTicket = (minutiGiorno) => (Number(minutiGiorno) || 0) >= SOGLIA_TICKET_MIN;

// fasce: [{ id, importo, modelli:[idModello] }]. Un modello vale per una sola fascia (la prima che lo cita).
export function mappaModelliFasce(fasce) {
  const m = new Map();
  for (const f of fasce || []) for (const id of f.modelli || []) if (!m.has(id)) m.set(id, f);
  return m;
}

// Assegna i modelli a una fascia togliendoli dalle altre.
export function assegnaModelliAFascia(fasce, idFascia, modelli) {
  const nuovi = new Set(modelli);
  return (fasce || []).map((f) => f.id === idFascia
    ? { ...f, modelli: [...nuovi] }
    : { ...f, modelli: (f.modelli || []).filter((id) => !nuovi.has(id)) });
}

// Viabilita' con un sottomenu per importo (10€, 15€...): la scelta e' UNA sola (Escluso oppure l'importo).
// Ritorna le voci {sm, key, nome} oppure null se il report non e' fatto cosi'.
export function vociViabilita(report, sottomenu) {
  if (!/viabilit/i.test(`${report.type || ""} ${report.label || ""}`) || !(sottomenu || []).length) return null;
  if (!sottomenu.every((sm) => sm.tipo === "libero" && (sm.gruppi || []).length === 1)) return null;
  return sottomenu.map((sm) => ({ sm, key: sm.gruppi[0].key, nome: sm.nome || sm.gruppi[0].label || "Sottomenu" }));
}

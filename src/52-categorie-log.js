// Categorie del Log (etichette dei filtri in Impostazioni → Log).
// Una voce appartiene a UNA sola categoria; il filtro «Errori» mostra anche gli allarmi e ogni voce con esito Errore.
export const FILTRI_LOG = [
  ["tutto", "Tutto"], ["errori", "Errori"], ["allarmi", "🚨 Allarmi"], ["operazioni", "Operazioni"],
  ["salvataggi", "Salvataggi"], ["percorso", "Percorso dati"], ["pagine", "Pagine"], ["tocchi", "Tocchi"],
  ["ciclo", "Avvio/chiusura"], ["stato", "Stato dati"], ["report", "Report"], ["widget", "Widget"], ["supabase", "Backup"],
];

const DIARIO = new Set(["allarmi", "tocchi", "pagine", "ciclo", "percorso", "stato"]);
export const eVoceDiario = cat => DIARIO.has(cat);

export function categoriaLog(v) {
  const c = String(v?.contesto || "");
  if (/^🚨/.test(c) || /ALLARME/.test(c)) return "allarmi";
  if (/^Traccia · Tocco/.test(c)) return "tocchi";
  if (/^Traccia · (Pagina|Finestra)/.test(c)) return "pagine";
  if (/^Traccia · (Ciclo di vita|Connessione|Cache)/.test(c)) return "ciclo";
  if (/^Traccia · (Percorso dati|Cancellazione)/.test(c)) return "percorso";
  if (/^Stato dati/.test(c)) return "stato";
  if (/^Widget/i.test(c)) return "widget";
  if (/^Report/i.test(c)) return "report";
  if (c === "Controllo Supabase" || v?.tipo === "controllo") return "supabase";
  if (v?.tipo === "operazione") {
    return v.origine !== "remoto" && (/^Salv/i.test(c) || String(v.chiave || "").includes("|")) ? "salvataggi" : "operazioni";
  }
  return "errori";
}

export function voceInFiltro(v, filtro) {
  if (filtro === "tutto") return true;
  const cat = categoriaLog(v);
  if (filtro === "errori") return cat === "errori" || cat === "allarmi" || v?.esito === "Errore";
  return cat === filtro;
}

export function iconaLog(cat, eOperazione) {
  return ({ allarmi: "🚨 ", tocchi: "👆 ", pagine: "🧭 ", ciclo: "🔄 ", percorso: "🛤️ ", stato: "🗄️ ", widget: "🧩 ", report: "📊 " })[cat]
    || (eOperazione ? "💾 " : "⚠️ ");
}

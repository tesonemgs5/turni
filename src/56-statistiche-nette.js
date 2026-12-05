// ═══════════════════════════════════════════════════════════════
// 56-statistiche-nette.js — Statistiche GitHub "al netto" della tua attivita'.
// GitHub non dice CHI ha visitato o clonato: il netto e' una STIMA.
//  - Cloni: dal totale del giorno si tolgono i checkout dei workflow partiti da un tuo push
//    (CI, Build...) e circa 1 clone per push (la build di Vercel).
//  - Visualizzazioni: si toglie 1 visualizzazione nei giorni in cui hai fatto un push
//    (si presume che tu abbia aperto il repo).
// Giorni in UTC, come i dati di traffico di GitHub.
// ═══════════════════════════════════════════════════════════════

export const REPO_APP = "tesonemgs5/turni";
export const GIORNI_STORICO_RUN = 90; // GitHub conserva le esecuzioni per circa 90 giorni

// Quanti checkout fa un'esecuzione di ciascun workflow. Non elencato = 1.
export const CHECKOUT_PER_WORKFLOW = {
  "CI": 1, "Build APK": 2, "Build Web": 1, "Build Windows": 1,
  "Anti-pausa Supabase": 0, "Anti-disattivazione GitHub": 0, "Riattiva Supabase": 0,
};

const RX = /^(\d{4})-(\d{2})-(\d{2})$/;
export function aggiungiGiorni(dateKey, n) {
  const m = RX.exec(String(dateKey || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

// runs: elenco restituito da GitHub (actions/runs). Ritorna { giorno: { push, checkout, run } }.
export function attivitaDaRuns(runs) {
  const out = {};
  const shaPush = {};
  for (const r of runs || []) {
    const g = String(r.created_at || "").slice(0, 10);
    if (!RX.test(g)) continue;
    if (!out[g]) { out[g] = { push: 0, checkout: 0, run: 0 }; shaPush[g] = new Set(); }
    out[g].run += 1;
    const c = Object.prototype.hasOwnProperty.call(CHECKOUT_PER_WORKFLOW, r.name) ? CHECKOUT_PER_WORKFLOW[r.name] : 1;
    out[g].checkout += c;
    if (r.event === "push" && r.head_sha) shaPush[g].add(r.head_sha);
  }
  for (const g of Object.keys(out)) out[g].push = shaPush[g].size;
  return out;
}

export function nettoGiorno(dato, att) {
  const push = (att && att.push) || 0;
  const checkout = (att && att.checkout) || 0;
  return {
    cloni: Math.max(0, (dato.cloni || 0) - checkout - push),
    visualizzazioni: Math.max(0, (dato.visualizzazioni || 0) - (push > 0 ? 1 : 0)),
  };
}

// giornaliero: { giorno: { visualizzazioni, cloni, ... } } (dal file delle statistiche)
// attivita: { giorno: { push, checkout } } — i giorni mancanti valgono "nessuna attivita'".
export function serieNette(giornaliero, attivita) {
  return Object.keys(giornaliero || {}).sort().map((g) => {
    const d = giornaliero[g] || {};
    const n = nettoGiorno(d, (attivita || {})[g]);
    return {
      giorno: g, push: ((attivita || {})[g] || {}).push || 0,
      cloniGrezzi: d.cloni != null ? d.cloni : null, cloni: d.cloni != null ? n.cloni : null,
      visGrezze: d.visualizzazioni != null ? d.visualizzazioni : null, vis: d.visualizzazioni != null ? n.visualizzazioni : null,
    };
  });
}

// Somma gli ultimi `giorni` giorni (null = tutto).
export function sommaFinestra(serie, giorni) {
  const fetta = giorni ? serie.slice(-giorni) : serie;
  const somma = (k) => fetta.reduce((a, x) => a + (x[k] || 0), 0);
  return { giorni: fetta.length, cloni: somma("cloni"), cloniGrezzi: somma("cloniGrezzi"), vis: somma("vis"), visGrezze: somma("visGrezze") };
}

// Da quale giorno rileggere le esecuzioni: dal giorno prima dell'ultimo gia' memorizzato (l'ultimo giorno
// poteva essere incompleto), altrimenti dal primo giorno delle statistiche, al massimo 90 giorni fa.
export function giornoDaCuiLeggere(cache, primoGiorno, oggi) {
  const limite = aggiungiGiorni(oggi, -(GIORNI_STORICO_RUN - 1));
  let da = cache && cache.fino ? aggiungiGiorni(cache.fino, -1) : primoGiorno;
  if (!da || da < limite) da = limite;
  return da > oggi ? oggi : da;
}

// Intervalli di al massimo 14 giorni (la ricerca di GitHub si ferma a 1000 risultati).
export function intervalli(da, a, passo = 14) {
  const out = [];
  let i = da;
  while (i <= a) {
    const f = aggiungiGiorni(i, passo - 1);
    out.push([i, f < a ? f : a]);
    i = aggiungiGiorni(f, 1);
  }
  return out;
}

// Unisce quanto memorizzato con quanto riletto: i giorni riletti sostituiscono i vecchi.
export function unisciAttivita(cache, nuovi, da, fino) {
  const giorni = { ...((cache && cache.giorni) || {}) };
  for (const g of Object.keys(giorni)) if (g >= da) delete giorni[g];
  Object.assign(giorni, nuovi);
  return { fino, giorni };
}

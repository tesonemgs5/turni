// ═══════════════════════════════════════════════════════════════
// 50-storico-eventi.js — Storico durevole degli eventi, SOLO in locale.
// Ogni creazione / modifica / cancellazione di un evento lascia una riga con: quando, chi (ID dispositivo),
// cosa, dove (giorno, calendario), modello (nome + orario), posizione nell'ordine A e B, origine e motivo.
// Sta in una chiave a parte del Log: i tocchi e le pagine non lo spingono mai fuori.
// ═══════════════════════════════════════════════════════════════

export const CHIAVE_STORICO_EVENTI = "turnipm_storico_eventi_v1";
export const MAX_RIGHE_STORICO = 5000;

function deposito() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

export function leggiStoricoEventi() {
  try {
    const d = deposito(); const v = d ? JSON.parse(d.getItem(CHIAVE_STORICO_EVENTI) || "[]") : [];
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

// Costruisce le righe dalla differenza fra due stati degli eventi.
// A, B: Map(id -> { dk, cid, ev }) come da appiattisciEventi. info: { quando, dispositivo, origine, contesto, nomeCal, modelli, ordineA, ordineB }
export function righeStoricoDaDiff(A, B, info, campiEvento = []) {
  const { quando = new Date(), dispositivo = "?", origine = "locale", contesto = "", nomeCal = (c) => String(c), modelli = [], ordineA = new Map(), ordineB = new Map() } = info || {};
  const ts = (quando instanceof Date ? quando : new Date(quando)).toISOString();
  const mod = new Map((modelli || []).map((m) => [String(m.id), m]));
  const descModello = (id) => {
    const m = id != null ? mod.get(String(id)) : null;
    if (!m) return id ? "modello non trovato" : "libero";
    const t = m.titolo || m.label || String(m.id).slice(0, 8);
    return (m.inizio || m.fine) ? `${t} ${m.inizio || "–"}–${m.fine || "–"}` : t;
  };
  const base = (az, id, x) => ({
    ts, disp: dispositivo, az, id: String(id), dk: x.dk, cal: nomeCal(x.cid), calId: String(x.cid),
    label: x.ev.label || "(senza nome)", modello: descModello(x.ev.modelloId),
    ordA: x.ev.modelloId != null && ordineA.has(String(x.ev.modelloId)) ? ordineA.get(String(x.ev.modelloId)) : null,
    ordB: x.ev.modelloId != null && ordineB.has(String(x.ev.modelloId)) ? ordineB.get(String(x.ev.modelloId)) : null,
    origine, motivo: contesto || (origine === "remoto" ? "aggiornamento da Supabase" : "salvataggio locale"),
  });
  const righe = [];
  for (const [id, b] of B) {
    const a = A.get(id);
    if (!a) { righe.push(base("+", id, b)); continue; }
    const cambi = [];
    if (a.dk !== b.dk) cambi.push(`giorno ${a.dk}→${b.dk}`);
    if (String(a.cid) !== String(b.cid)) cambi.push(`calendario ${nomeCal(a.cid)}→${nomeCal(b.cid)}`);
    for (const f of campiEvento) {
      if (JSON.stringify(a.ev[f] ?? null) !== JSON.stringify(b.ev[f] ?? null)) cambi.push(`${f}: ${String(JSON.stringify(a.ev[f] ?? null)).slice(0, 40)}→${String(JSON.stringify(b.ev[f] ?? null)).slice(0, 40)}`);
    }
    if (cambi.length) righe.push({ ...base("~", id, b), cambi: cambi.slice(0, 12) });
  }
  for (const [id, a] of A) if (!B.has(id)) righe.push(base("−", id, a));
  return righe;
}

export function aggiungiAlloStorico(righe) {
  if (!righe || !righe.length) return;
  try {
    const d = deposito(); if (!d) return;
    const tutto = [...leggiStoricoEventi(), ...righe];
    d.setItem(CHIAVE_STORICO_EVENTI, JSON.stringify(tutto.length > MAX_RIGHE_STORICO ? tutto.slice(-MAX_RIGHE_STORICO) : tutto));
  } catch { /* lo storico e' un controllo in piu': non deve mai bloccare un salvataggio */ }
}

// ═══════════════════════════════════════════════════════════════
// 51-controlli-coerenza.js — Controlli sui dati, SOLO in locale, a ogni salvataggio.
// Non scrivono niente quando e' tutto a posto: restituiscono solo le anomalie.
// ═══════════════════════════════════════════════════════════════

const norm = (t) => String(t || "").trim().toUpperCase().replace(/\s+/g, "");
function tipoPI(titolo) {
  const n = norm(titolo);
  if (n.includes("RCPI") || (n.includes("RECUPERO") && n.includes("PI"))) return "rc_pi";
  if (n.includes("PIANOINCENTIVANTE") || n === "PI") return "piano_incentivante";
  return null;
}
const eDomenica = (dk) => { const [y, m, d] = dk.split("-").map(Number); return new Date(y, m - 1, d).getDay() === 0; };

// events: { dateKey: { calId: [evento] } }; modelli: [{id,titolo}]; calendars: [{id,name|nome}]
// Ritorna [{ tipo, chiave, testo, ids }]
export function controlliCoerenza({ events, modelli, calendars }) {
  const anomalie = [];
  const mod = new Map((modelli || []).map((m) => [String(m.id), m]));
  const nomeCal = (id) => { const c = (calendars || []).find((x) => String(x.id) === String(id)); return c?.name || c?.nome || String(id).slice(0, 6); };
  const dateDiId = new Map();
  const perGiorno = new Map(); // dk|tipo -> [{id, calId}]
  let crediti = 0, consumi = 0;
  for (const [dk, perCal] of Object.entries(events || {})) {
    for (const [calId, lista] of Object.entries(perCal || {})) {
      for (const e of (lista || [])) {
        if (!e || e.id == null) continue;
        const id = String(e.id);
        if (!dateDiId.has(id)) dateDiId.set(id, []);
        dateDiId.get(id).push(dk);
        const m = e.modelloId != null ? mod.get(String(e.modelloId)) : null;
        const t = m ? tipoPI(m.titolo) : null;
        if (!t) continue;
        if (t === "piano_incentivante" && !eDomenica(dk)) continue;
        const k = `${dk}|${t}`;
        if (!perGiorno.has(k)) perGiorno.set(k, []);
        perGiorno.get(k).push({ id, calId });
      }
    }
  }
  for (const [id, date] of dateDiId) {
    const uniche = [...new Set(date)];
    if (uniche.length > 1) anomalie.push({ tipo: "duplicato", chiave: `dup|${id}|${uniche.sort().join(",")}`, testo: `Stesso evento (stesso id) in più giorni: ${uniche.sort().join(", ")}`, ids: [id] });
  }
  for (const [k, lista] of perGiorno) {
    const [dk, t] = k.split("|");
    if (t === "piano_incentivante") crediti += 1; else consumi += 1;
    // Calendari diversi nello stesso giorno sono ammessi: e' un'anomalia solo se
    // lo STESSO calendario ha piu' eventi dello stesso tipo nel giorno.
    const perCalendario = new Map();
    for (const x of lista) {
      if (!perCalendario.has(x.calId)) perCalendario.set(x.calId, []);
      perCalendario.get(x.calId).push(x);
    }
    const doppi = [...perCalendario.entries()].filter(([, l]) => l.length > 1);
    if (doppi.length > 0) {
      const inDoppio = doppi.flatMap(([, l]) => l);
      anomalie.push({
        tipo: "doppio-riposo", chiave: `doppio|${k}|${inDoppio.map((x) => x.id).sort().join(",")}`,
        testo: `${t === "rc_pi" ? "Più riposi PI" : "Più Piani Incentivanti"} lo stesso giorno (${dk}) nello stesso calendario (${doppi.map(([c]) => nomeCal(c)).join(" + ")}): ne conta uno solo`,
        ids: inDoppio.map((x) => x.id),
      });
    }
  }
  if (consumi > crediti) {
    anomalie.push({ tipo: "riposo-senza-domenica", chiave: `senza|${consumi}|${crediti}`, testo: `Ci sono ${consumi} giorni di riposo PI ma solo ${crediti} domeniche di Piano Incentivante: ${consumi - crediti} riposi non hanno una domenica da scalare`, ids: [] });
  }
  return anomalie;
}

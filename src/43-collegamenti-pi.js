// ═══════════════════════════════════════════════════════════════
// 43-collegamenti-pi.js — Abbinamento Piano Incentivante (domenica) ↔ RC PI (riposo).
// Regola (invariata): in ordine di data, il 1° riposo va con la 1ª domenica, il 2° con la 2ª, ecc.
// Novita': ogni evento si distingue per DATA + id, non solo per id. Due eventi con lo stesso id in
// date diverse non si "rubano" piu' il collegamento: ognuno ha il suo, e il problema viene segnalato.
// ═══════════════════════════════════════════════════════════════

export const chiaveOccorrenza = (dateKey, id) => `${dateKey}|${id}`;

// eventiPI / eventiRc: elenchi di { id, dateKey }.
// Ritorna:
//  - perOccorrenza[dateKey|id] = { tipo, collegatoId, collegatoDateKey }
//  - perEvento[id]             = come sopra (prima occorrenza), per compatibilita'
//  - duplicati[id]             = elenco delle date in cui compare lo stesso id (solo se piu' di una)
export function abbinaPianoIncentivanteRiposi(eventiPI, eventiRc) {
  const k = (e) => chiaveOccorrenza(e.dateKey, e.id);
  const unici = (arr) => {
    const viste = new Set();
    return (arr || []).filter((e) => { const c = k(e); if (viste.has(c)) return false; viste.add(c); return true; });
  };
  const cmp = (a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? -1 : 1;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  };
  const pi = unici(eventiPI).sort(cmp);
  const rc = unici(eventiRc).sort(cmp);

  const perOccorrenza = {};
  pi.forEach((e) => { perOccorrenza[k(e)] = { tipo: "piano_incentivante", collegatoId: null, collegatoDateKey: null }; });
  rc.forEach((e) => { perOccorrenza[k(e)] = { tipo: "rc_pi", collegatoId: null, collegatoDateKey: null }; });

  const assegnati = new Set();
  for (const consumo of rc) {
    const credito = pi.find((p) => !assegnati.has(k(p)));
    if (!credito) continue; // nessun Piano Incentivante libero da recuperare
    assegnati.add(k(credito));
    const a = perOccorrenza[k(consumo)], b = perOccorrenza[k(credito)];
    a.collegatoId = credito.id; a.collegatoDateKey = credito.dateKey;
    b.collegatoId = consumo.id; b.collegatoDateKey = consumo.dateKey;
  }

  const perEvento = {};
  const dateDiId = new Map();
  [...pi, ...rc].forEach((e) => {
    if (!perEvento[e.id]) perEvento[e.id] = perOccorrenza[k(e)];
    if (!dateDiId.has(e.id)) dateDiId.set(e.id, []);
    dateDiId.get(e.id).push(e.dateKey);
  });
  const duplicati = {};
  dateDiId.forEach((date, id) => { if (date.length > 1) duplicati[id] = date; });
  return { perEvento, perOccorrenza, duplicati };
}

// ═══════════════════════════════════════════════════════════════
// Regola "un solo evento al giorno" per Piano Incentivante e RC PI.
// - Se nel calendario principale (TURNI) c'e' un evento dello stesso tipo, conta solo quello.
// - Se TURNI ha un altro turno vero (PP a pagamento e PP a protrazione non contano come turni),
//   gli eventi degli altri calendari (FU, PR...) di quel giorno sono annullati.
// - Se TURNI non ha turni veri, vale il primo evento degli altri calendari ("programmato", figurativo).
// - Al massimo un evento al giorno: mai due domeniche scalate nello stesso giorno.
// candidati: [{ id, dateKey, calId }]
// ctx: { calPrincipaleId, giorniConTurno: Set<dateKey>, ordineCal: Map<calId, indice> }
// Ritorna { contati: [{id,dateKey,calId,programmato}], esclusi: [{id,dateKey,calId,motivo}] }
// ═══════════════════════════════════════════════════════════════
export function scegliUnoPerGiorno(candidati, ctx) {
  const { calPrincipaleId, giorniConTurno = new Set(), ordineCal = new Map() } = ctx || {};
  const perGiorno = new Map();
  (candidati || []).forEach((e) => {
    if (!perGiorno.has(e.dateKey)) perGiorno.set(e.dateKey, []);
    perGiorno.get(e.dateKey).push(e);
  });
  const contati = [];
  const esclusi = [];
  const idx = (c) => (ordineCal.has(c) ? ordineCal.get(c) : 999);
  const perId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const [dateKey, lista] of perGiorno) {
    const principali = lista.filter((e) => e.calId === calPrincipaleId).sort(perId);
    const altri = lista.filter((e) => e.calId !== calPrincipaleId)
      .sort((a, b) => idx(a.calId) - idx(b.calId) || perId(a, b));
    let vincente = null;
    if (principali.length > 0) {
      vincente = { ...principali[0], programmato: false };
      principali.slice(1).forEach((e) => esclusi.push({ ...e, motivo: "un solo evento al giorno" }));
      altri.forEach((e) => esclusi.push({ ...e, motivo: "vale TURNI" }));
    } else if (giorniConTurno.has(dateKey)) {
      altri.forEach((e) => esclusi.push({ ...e, motivo: "in TURNI c'e' un altro turno" }));
    } else if (altri.length > 0) {
      vincente = { ...altri[0], programmato: true };
      altri.slice(1).forEach((e) => esclusi.push({ ...e, motivo: "un solo evento al giorno" }));
    }
    if (vincente) contati.push(vincente);
  }
  return { contati, esclusi };
}

// Abbina come prima, ma dopo aver applicato la regola "un solo evento al giorno".
// Gli eventi esclusi restano in perOccorrenza/perEvento con escluso:true e il motivo.
export function abbinaConRegolaGiorno(eventiPI, eventiRc, ctx) {
  const sPI = scegliUnoPerGiorno(eventiPI, ctx);
  const sRc = scegliUnoPerGiorno(eventiRc, ctx);
  const r = abbinaPianoIncentivanteRiposi(sPI.contati, sRc.contati);
  const k = (e) => chiaveOccorrenza(e.dateKey, e.id);
  const segna = (arr, tipo) => arr.forEach((e) => {
    const info = { tipo, collegatoId: null, collegatoDateKey: null, escluso: true, motivoEscluso: e.motivo };
    r.perOccorrenza[k(e)] = info;
    if (!r.perEvento[e.id]) r.perEvento[e.id] = info;
  });
  segna(sPI.esclusi, "piano_incentivante");
  segna(sRc.esclusi, "rc_pi");
  [...sPI.contati, ...sRc.contati].forEach((e) => {
    if (e.programmato && r.perOccorrenza[k(e)]) r.perOccorrenza[k(e)].programmato = true;
  });
  return r;
}

// ═══════════════════════════════════════════════════════════════
// 43-collegamenti-pi.js — Abbinamento Piano Incentivante (domenica) ↔ RC PI (riposo).
// Regola (invariata): in ordine di data, il 1° riposo va con la 1ª domenica, il 2° con la 2ª, ecc.
// Novita': ogni evento si distingue per DATA + id, non solo per id. Due eventi con lo stesso id in
// date diverse non si "rubano" piu' il collegamento: ognuno ha il suo, e il problema viene segnalato.
// ═══════════════════════════════════════════════════════════════

export const chiaveOccorrenza = (dateKey, id) => `${dateKey}|${id}`;

// Un riposo per Piano Incentivante svolto di domenica va usato entro 2 mesi, poi si perde.
export const MESI_VALIDITA_RIPOSO_PI = 2;
export const GIORNI_PREAVVISO_SCADENZA_PI = 30;

// "YYYY-MM-DD" + N mesi (il giorno si accorcia se il mese di arrivo e' piu' corto: 31/12 + 2 mesi = 28/02).
// Ultimo giorno utile per usare il riposo (fino alle 23.59).
export function scadenzaRiposoPI(dateKey, mesi = MESI_VALIDITA_RIPOSO_PI) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ""));
  if (!m) return null;
  const tot = Number(m[2]) - 1 + mesi;
  const anno = Number(m[1]) + Math.floor(tot / 12);
  const mese0 = ((tot % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(anno, mese0 + 1, 0)).getUTCDate();
  const p = (n) => String(n).padStart(2, "0");
  return `${anno}-${p(mese0 + 1)}-${p(Math.min(Number(m[3]), ultimo))}`;
}

// Giorni da oggi alla scadenza (0 = scade oggi, negativo = gia' scaduto). Date "YYYY-MM-DD".
export function giorniAllaScadenza(scade, oggi) {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(scade || ""));
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(oggi || ""));
  if (!a || !b) return null;
  const ms = Date.UTC(+a[1], +a[2] - 1, +a[3]) - Date.UTC(+b[1], +b[2] - 1, +b[3]);
  return Math.round(ms / 86400000);
}

// eventiPI / eventiRc: elenchi di { id, dateKey }.
// opzioni: { oggi: "YYYY-MM-DD" (per stabilire se un riposo non usato e' da usare o perso),
//            mesiValidita: 2 }
// Scadenza: un riposo RC PI puo' scalare solo un Piano Incentivante non ancora scaduto alla data del
// riposo (data della domenica + 2 mesi). Un credito scaduto resta senza collegamento e il riposo passa
// al credito successivo ancora valido.
// Ritorna:
//  - perOccorrenza[dateKey|id] = { tipo, collegatoId, collegatoDateKey,
//        e per i Piani Incentivanti: scade, giorniRimasti, stato: "usato" | "da_usare" | "perso" }
//  - perEvento[id]             = come sopra (prima occorrenza), per compatibilita'
//  - duplicati[id]             = elenco delle date in cui compare lo stesso id (solo se piu' di una)
export function abbinaPianoIncentivanteRiposi(eventiPI, eventiRc, opzioni = {}) {
  const mesi = Number.isInteger(opzioni.mesiValidita) ? opzioni.mesiValidita : MESI_VALIDITA_RIPOSO_PI;
  const oggi = opzioni.oggi || null;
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
    const credito = pi.find((p) => !assegnati.has(k(p)) && scadenzaRiposoPI(p.dateKey, mesi) >= consumo.dateKey);
    if (!credito) continue; // nessun Piano Incentivante libero (e non scaduto) da recuperare
    assegnati.add(k(credito));
    const a = perOccorrenza[k(consumo)], b = perOccorrenza[k(credito)];
    a.collegatoId = credito.id; a.collegatoDateKey = credito.dateKey;
    b.collegatoId = consumo.id; b.collegatoDateKey = consumo.dateKey;
  }

  // Scadenza e stato di ogni Piano Incentivante.
  pi.forEach((e) => {
    const info = perOccorrenza[k(e)];
    const scade = scadenzaRiposoPI(e.dateKey, mesi);
    info.scade = scade;
    info.giorniRimasti = oggi ? giorniAllaScadenza(scade, oggi) : null;
    if (info.collegatoDateKey) info.stato = "usato";
    else if (info.giorniRimasti !== null && info.giorniRimasti < 0) info.stato = "perso";
    else info.stato = "da_usare";
  });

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
  const r = abbinaPianoIncentivanteRiposi(sPI.contati, sRc.contati, { oggi: ctx && ctx.oggi, mesiValidita: ctx && ctx.mesiValidita });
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

// Riposi PI ancora da usare (non scaduti), dal piu' vicino alla scadenza. Per il riepilogo.
// perOccorrenza: quello restituito da abbinaConRegolaGiorno (serve opzioni.oggi).
export function riposiPIDaUsare(perOccorrenza) {
  const lista = [];
  for (const [chiave, info] of Object.entries(perOccorrenza || {})) {
    if (!info || info.escluso || info.tipo !== "piano_incentivante" || info.stato !== "da_usare") continue;
    lista.push({ dateKey: chiave.split("|")[0], scade: info.scade, giorniRimasti: info.giorniRimasti });
  }
  return lista.sort((a, b) => (a.scade < b.scade ? -1 : a.scade > b.scade ? 1 : a.dateKey < b.dateKey ? -1 : 1));
}

// Riposi PI scaduti senza essere stati usati, dal piu' recente. Per il popup.
export function riposiPIPersi(perOccorrenza) {
  const lista = [];
  for (const [chiave, info] of Object.entries(perOccorrenza || {})) {
    if (!info || info.escluso || info.tipo !== "piano_incentivante" || info.stato !== "perso") continue;
    lista.push({ dateKey: chiave.split("|")[0], scade: info.scade });
  }
  return lista.sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.dateKey > b.dateKey ? -1 : 0));
}

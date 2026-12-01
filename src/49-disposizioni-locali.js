// Storico delle versioni automatiche della disposizione modelli: vive in LOCALE.
// Supabase riceve solo una copia di backup; l'elenco e il ripristino leggono da qui.
const CHIAVE_STORICO = "turnipm_disposizioni_auto_v1";

function deposito() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

function leggiTutte() {
  const d = deposito();
  if (!d) return [];
  try {
    const v = JSON.parse(d.getItem(CHIAVE_STORICO) || "[]");
    return Array.isArray(v) ? v.filter(x => x && x.id && x.dati) : [];
  } catch { return []; }
}

function scriviTutte(lista) {
  const d = deposito();
  if (!d) return false;
  try { d.setItem(CHIAVE_STORICO, JSON.stringify(lista)); return d.getItem(CHIAVE_STORICO) !== null; } catch { return false; }
}

function ordinaRecenti(lista) {
  return [...lista].sort((a, b) => String(b.salvato_il).localeCompare(String(a.salvato_il)));
}

// Elenco senza i dati pesanti: {id, salvato_il, n_modelli}
export function elencoVersioniLocali() {
  return ordinaRecenti(leggiTutte()).map(({ id, salvato_il, n_modelli }) => ({ id, salvato_il, n_modelli }));
}

export function versioneLocale(id) {
  return leggiTutte().find(v => String(v.id) === String(id)) || null;
}

// Aggiunge una versione e tiene solo le ultime `max`. Ritorna la versione salvata, o null se la scrittura locale non riesce.
export function aggiungiVersioneLocale({ n_modelli, dati }, max = 20, adesso = new Date()) {
  const voce = {
    id: `loc_${adesso.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
    salvato_il: adesso.toISOString(), n_modelli, dati,
  };
  const lista = ordinaRecenti([voce, ...leggiTutte()]).slice(0, max);
  return scriviTutte(lista) ? voce : null;
}

// Porta in locale le versioni che esistono solo su Supabase (import esplicito). Non duplica quelle gia' importate.
export function unisciVersioniRemote(righe, max = 20) {
  const arrivate = (Array.isArray(righe) ? righe : []).filter(r => r && r.id != null && r.dati);
  if (!arrivate.length) return { aggiunte: 0 };
  const attuali = leggiTutte();
  const noti = new Set(attuali.map(v => String(v.id)));
  const nuove = arrivate
    .map(r => ({ id: `sb_${r.id}`, salvato_il: r.salvato_il || new Date(0).toISOString(), n_modelli: r.n_modelli ?? (r.dati.voci || []).length, dati: r.dati }))
    .filter(v => !noti.has(v.id));
  if (!nuove.length) return { aggiunte: 0 };
  const lista = ordinaRecenti([...attuali, ...nuove]).slice(0, max);
  const ok = scriviTutte(lista);
  return { aggiunte: ok ? nuove.filter(n => lista.some(l => l.id === n.id)).length : 0 };
}

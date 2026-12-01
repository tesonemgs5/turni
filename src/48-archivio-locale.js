// ═══════════════════════════════════════════════════════════════
// ARCHIVIO LOCALE — i dati dell'app vivono in LOCALE, non in una «cache».
// Chiave nuova: turnipm_locale_v1. La vecchia chiave turnipm_cache_v1 viene
// spostata qui una sola volta, in modo sicuro: si copia, si rilegge per
// verificare che sia identica e solo dopo si toglie la vecchia. Se qualcosa
// non va (spazio pieno, ecc.) la vecchia chiave resta e continua a essere usata:
// non si perde mai nulla.
// ═══════════════════════════════════════════════════════════════
export const CHIAVE_LOCALE = "turnipm_locale_v1";
export const CHIAVE_CACHE_VECCHIA = "turnipm_cache_v1";

function deposito() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

// Ritorna la chiave su cui leggere/scrivere i dati dell'app, spostando prima la vecchia cache se serve.
export function chiaveArchivioLocale() {
  const d = deposito();
  if (!d) return CHIAVE_LOCALE;
  try {
    if (d.getItem(CHIAVE_LOCALE) !== null) return CHIAVE_LOCALE;
    const vecchio = d.getItem(CHIAVE_CACHE_VECCHIA);
    if (vecchio === null) return CHIAVE_LOCALE;
    d.setItem(CHIAVE_LOCALE, vecchio);
    if (d.getItem(CHIAVE_LOCALE) !== vecchio) {
      try { d.removeItem(CHIAVE_LOCALE); } catch { /* resta la vecchia */ }
      return CHIAVE_CACHE_VECCHIA;
    }
    try { d.removeItem(CHIAVE_CACHE_VECCHIA); } catch { /* la copia nuova e' gia' valida */ }
    return CHIAVE_LOCALE;
  } catch {
    return CHIAVE_CACHE_VECCHIA;
  }
}

// Nei file di backup fatti con le versioni precedenti i dati hanno il nome vecchio.
export function normalizzaChiaveArchivio(chiave) {
  return chiave === CHIAVE_CACHE_VECCHIA ? CHIAVE_LOCALE : chiave;
}

// Chiede al telefono/browser di non cancellare mai i dati locali per liberare spazio.
export function chiediArchivioPermanente() {
  try {
    if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.persist === "function") {
      navigator.storage.persist().catch(() => {});
    }
  } catch { /* non bloccante */ }
}

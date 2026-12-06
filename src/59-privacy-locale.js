// ═══════════════════════════════════════════════════════════════
// 59-privacy-locale.js — PALETTO PRIVACY dell'app «Turni Locale» (build senza Supabase).
//
// REGOLA: nella versione locale i dati restano SOLO sul telefono. Nessuno, nemmeno chi ha
// sviluppato l'app, deve poterli intercettare. Tre protezioni:
//  1. Sistema operativo: l'APK locale si costruisce SENZA il permesso INTERNET (vedi
//     .github/workflows/build-apk-locale.yml, che fallisce se il permesso c'e'). Android stesso
//     impedisce all'app di usare la rete.
//  2. Blocco software: in questo file fetch, XMLHttpRequest, WebSocket, EventSource e sendBeacon
//     vengono spenti (restano solo i dati interni data:/blob:).
//  3. Sigillo: alla prima apertura protetta si memorizza sul telefono l'IMPRONTA di questo file
//     (calcolata alla build, vedi vite.config.js). A ogni apertura l'app confronta l'impronta della
//     versione installata con quella memorizzata: se questo paletto e' stato modificato, o se il
//     blocco della rete non c'e' piu', mostra a chi la usa un avviso rosso a tutto schermo
//     («lo sviluppatore torna nella disponibilita' dell'app e puo' controllare i dati»), con i
//     pulsanti Accetta / Disinstalla, e lo annota nel suo diario locale.
//     NB: qualunque modifica a QUESTO file cambia l'impronta e fa comparire l'avviso a tutti.
// Togliere questo paletto richiede di modificare di proposito questo file, il workflow e
// tests/privacy-locale.test.js: resta scritto nello storico pubblico del repository.
// ═══════════════════════════════════════════════════════════════

export const APP_LOCALE = Boolean(
  typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_APP === "locale"
);
export const CHIAVE_SIGILLO_PRIVACY = "turnipm_sigillo_privacy_v1";
export const SIGILLO_BLOCCO_RETE = "blocco-rete-v1"; // vecchio formato del sigillo (prima dell'impronta)
export const CHIAVE_ACCETTATA_PRIVACY = "turnipm_privacy_accettata";
// Impronta di questo file, inserita da vite.config.js al momento della build.
export const IMPRONTA_PALETTO = typeof __IMPRONTA_PALETTO__ !== "undefined" ? __IMPRONTA_PALETTO__ : "sviluppo";
export const CHIAVE_AVVISI_PRIVACY = "turnipm_privacy_avvisi";

// La funzione di rete vera, presa PRIMA di spegnerla: serve solo alla verifica del sistema operativo.
const fetchOriginale = typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null;

// Consentiti solo gli indirizzi INTERNI: data:, blob: e i file dell'app stessa (stessa origine, serviti
// dall'APK: non passano dalla rete). Tutto il resto e' rete vera e viene rifiutato.
const urlInterno = (u) => {
  const testo = String((u && u.url) || u || "");
  if (/^(data|blob):/i.test(testo)) return true;
  try {
    const loc = globalThis.location;
    if (!loc || !loc.href) return false;
    return new URL(testo, loc.href).origin === loc.origin;
  } catch { return false; }
};

export function bloccaRete() {
  const g = globalThis;
  const errore = () => new TypeError("Rete bloccata: l'app locale non comunica con internet");
  if (typeof g.fetch === "function") {
    const orig = fetchOriginale;
    g.fetch = (input, init) => (urlInterno(input) && orig ? orig(input, init) : Promise.reject(errore()));
  }
  if (typeof g.XMLHttpRequest === "function") {
    const open = g.XMLHttpRequest.prototype.open;
    g.XMLHttpRequest.prototype.open = function (metodo, url, ...resto) {
      if (!urlInterno(url)) throw errore();
      return open.call(this, metodo, url, ...resto);
    };
  }
  const spento = function () { throw errore(); };
  if (typeof g.WebSocket === "function") g.WebSocket = spento;
  if (typeof g.EventSource === "function") g.EventSource = spento;
  if (g.navigator && typeof g.navigator.sendBeacon === "function") {
    try { g.navigator.sendBeacon = () => false; } catch { /* ignora */ }
  }
}

// Spenge subito la rete, prima che altro codice parta (questo modulo e' il primo import dell'app).
if (APP_LOCALE) bloccaRete();

// Chiede una pagina vera con la funzione originale: se il sistema operativo blocca la rete fallisce subito.
//  "bloccata"      = il sistema non lascia uscire l'app su internet (protezione completa)
//  "aperta"        = la richiesta e' uscita: il sistema consente internet
//  "inconcludente" = telefono offline o nessuna risposta in tempo: non si decide nulla
export async function provaRete(timeoutMs = 4000) {
  if (!fetchOriginale) return "inconcludente";
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "inconcludente";
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  let scaduto = false;
  const t = setTimeout(() => { scaduto = true; if (ctrl) ctrl.abort(); }, timeoutMs);
  try {
    await fetchOriginale("https://www.gstatic.com/generate_204", { mode: "no-cors", cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
    return "aperta";
  } catch {
    return scaduto ? "inconcludente" : "bloccata";
  } finally {
    clearTimeout(t);
  }
}

// Decide lo stato della privacy. sigillo = quello salvato sul telefono (o null); impronta = quella di questa build;
// accettata = condizione gia' accettata dall'utente (o null).
//  ok / primo_avvio : build locale e sistema che blocca la rete (primo_avvio = si salva il sigillo)
//  rimossa          : il sigillo c'era e ora il paletto e' cambiato o il blocco non c'e' piu' -> avviso rosso
//                     (motivo: paletto_modificato | rete_aperta | versione_senza_blocco)
//  accettata        : stessa situazione di "rimossa", ma l'utente l'ha gia' accettata
//  non_protetta     : nessun sigillo e nessun blocco completo (es. versione web o con Supabase)
//  inconcludente    : non si puo' stabilire ora
export function valutaPrivacy({ locale, rete, sigillo, impronta = IMPRONTA_PALETTO, accettata = null }) {
  const sigilloEffettivo = sigillo === SIGILLO_BLOCCO_RETE ? impronta : sigillo; // il vecchio formato vale come uguale
  const esito = (stato, motivo = null, salva = false) => {
    if (stato === "rimossa" && accettata === `${impronta}|${motivo}`) return { stato: "accettata", motivo, salva: false };
    return { stato, motivo, salva };
  };
  if (sigilloEffettivo && sigilloEffettivo !== impronta) return esito("rimossa", "paletto_modificato");
  if (rete === "inconcludente") return { stato: "inconcludente", motivo: null, salva: false };
  if (locale && rete === "bloccata") return { stato: sigillo ? "ok" : "primo_avvio", motivo: null, salva: true };
  if (sigillo) return esito("rimossa", locale ? "rete_aperta" : "versione_senza_blocco");
  return { stato: "non_protetta", motivo: null, salva: false };
}

export function leggiSigillo() {
  try { return localStorage.getItem(CHIAVE_SIGILLO_PRIVACY); } catch { return null; }
}
export function salvaSigillo(impronta = IMPRONTA_PALETTO) {
  try { localStorage.setItem(CHIAVE_SIGILLO_PRIVACY, impronta); } catch { /* ignora */ }
}
export function leggiAccettata() {
  try { return localStorage.getItem(CHIAVE_ACCETTATA_PRIVACY); } catch { return null; }
}
// L'utente ha premuto «Accetta»: da ora il nuovo paletto e' quello di riferimento.
export function accettaCondizione(motivo, impronta = IMPRONTA_PALETTO) {
  try {
    localStorage.setItem(CHIAVE_ACCETTATA_PRIVACY, `${impronta}|${motivo}`);
    if (motivo === "paletto_modificato") localStorage.setItem(CHIAVE_SIGILLO_PRIVACY, impronta);
  } catch { /* ignora */ }
  annotaAvvisoPrivacy("accettato:" + motivo);
}
export function annotaAvvisoPrivacy(stato) {
  try {
    const l = JSON.parse(localStorage.getItem(CHIAVE_AVVISI_PRIVACY) || "[]");
    l.push({ quando: new Date().toISOString(), stato });
    localStorage.setItem(CHIAVE_AVVISI_PRIVACY, JSON.stringify(l.slice(-50)));
  } catch { /* ignora */ }
}

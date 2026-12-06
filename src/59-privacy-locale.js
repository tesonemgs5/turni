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
//  3. Sigillo: alla prima apertura protetta si memorizza un sigillo sul telefono. Se una versione
//     successiva non ha piu' il blocco (permesso internet tornato, o build non locale), l'app
//     mostra a chi la usa un avviso a tutto schermo e lo annota nel suo diario locale.
// Togliere questo paletto richiede di modificare di proposito questo file, il workflow e
// tests/privacy-locale.test.js: resta scritto nello storico pubblico del repository.
// ═══════════════════════════════════════════════════════════════

export const APP_LOCALE = Boolean(
  typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_APP === "locale"
);
export const CHIAVE_SIGILLO_PRIVACY = "turnipm_sigillo_privacy_v1";
export const SIGILLO_BLOCCO_RETE = "blocco-rete-v1";
export const CHIAVE_AVVISI_PRIVACY = "turnipm_privacy_avvisi";

// La funzione di rete vera, presa PRIMA di spegnerla: serve solo alla verifica del sistema operativo.
const fetchOriginale = typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null;

const urlInterno = (u) => /^(data|blob):/i.test(String((u && u.url) || u || ""));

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

// Decide lo stato della privacy. sigillo = quello salvato sul telefono (o null).
//  ok / primo_avvio : build locale e sistema che blocca la rete (primo_avvio = si salva il sigillo)
//  rimossa          : il sigillo c'era e ora il blocco non c'e' piu' -> avviso a chi usa l'app
//  non_protetta     : nessun sigillo e nessun blocco completo (es. versione web o con Supabase)
//  inconcludente    : non si puo' stabilire ora
export function valutaPrivacy({ locale, rete, sigillo }) {
  if (rete === "inconcludente") return { stato: "inconcludente", salva: false };
  if (locale && rete === "bloccata") return { stato: sigillo ? "ok" : "primo_avvio", salva: true };
  if (sigillo) return { stato: "rimossa", salva: false };
  return { stato: "non_protetta", salva: false };
}

export function leggiSigillo() {
  try { return localStorage.getItem(CHIAVE_SIGILLO_PRIVACY); } catch { return null; }
}
export function salvaSigillo() {
  try { localStorage.setItem(CHIAVE_SIGILLO_PRIVACY, SIGILLO_BLOCCO_RETE); } catch { /* ignora */ }
}
export function annotaAvvisoPrivacy(stato) {
  try {
    const l = JSON.parse(localStorage.getItem(CHIAVE_AVVISI_PRIVACY) || "[]");
    l.push({ quando: new Date().toISOString(), stato });
    localStorage.setItem(CHIAVE_AVVISI_PRIVACY, JSON.stringify(l.slice(-50)));
  } catch { /* ignora */ }
}

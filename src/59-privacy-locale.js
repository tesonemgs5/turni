// ═══════════════════════════════════════════════════════════════
// 59-privacy-locale.js — PALETTO PRIVACY dell'app «Turni Locale» (build senza Supabase).
//
// REGOLA: i dati restano SOLO sul telefono. L'app puo' usare internet soltanto per controllare e
// scaricare i propri aggiornamenti da GitHub (elenco chiuso HOST_CONSENTITI qui sotto, solo richieste
// di lettura, senza dati). Nessun altro indirizzo e nessun invio: nessuno, nemmeno chi ha creato l'app,
// deve poter intercettare i dati di chi la usa. Protezioni:
//  1. Firewall software (questo file): fetch, XMLHttpRequest, WebSocket, EventSource e sendBeacon
//     rifiutano tutto cio' che non e' interno (data:, blob:, file dell'app) o nell'elenco chiuso.
//  2. Sigillo: alla prima apertura protetta si memorizza sul telefono l'IMPRONTA di questo file e del
//     plugin Android degli aggiornamenti (calcolata alla build, vedi vite.config.js). A ogni apertura
//     l'app confronta l'impronta della versione installata con quella memorizzata: se il paletto e'
//     stato modificato (ad esempio aggiungendo un indirizzo) o il firewall non c'e' piu', mostra a chi
//     usa l'app un avviso rosso a tutto schermo («lo sviluppatore torna nella disponibilita'
//     dell'app e puo' controllare i dati»), con i pulsanti Accetta / Disinstalla, e lo annota nel
//     suo diario locale.
//     NB: qualunque modifica a QUESTO file cambia l'impronta e fa comparire l'avviso a tutti.
// Togliere o allargare questo paletto richiede di modificare di proposito questo file e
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

// La funzione di rete vera, presa PRIMA di metterci il firewall: serve solo per le richieste consentite.
const fetchOriginale = typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null;

// ELENCO CHIUSO: gli unici indirizzi esterni raggiungibili, solo in lettura (GET/HEAD), senza corpo.
// Sono la pagina delle release di QUESTO progetto su GitHub, da cui l'app si aggiorna.
export const HOST_CONSENTITI = [
  "https://api.github.com/repos/tesonemgs5/turni/",
  "https://github.com/tesonemgs5/turni/releases/download/",
  "https://objects.githubusercontent.com/",
  "https://release-assets.githubusercontent.com/",
];

// Consentiti: indirizzi INTERNI (data:, blob:, file dell'app stessa: stessa origine, non passano dalla rete)
// e gli indirizzi dell'elenco chiuso, solo in lettura e senza corpo. Tutto il resto viene rifiutato.
export function richiestaConsentita(url, metodo = "GET", conCorpo = false) {
  const testo = String((url && url.url) || url || "");
  if (/^(data|blob):/i.test(testo)) return true;
  try {
    const loc = globalThis.location;
    if (loc && loc.href && new URL(testo, loc.href).origin === loc.origin) return true;
  } catch { /* indirizzo non valido: si prosegue e verra' rifiutato */ }
  const m = String(metodo || "GET").toUpperCase();
  if (conCorpo || (m !== "GET" && m !== "HEAD")) return false;
  return HOST_CONSENTITI.some((h) => testo.startsWith(h));
}

export function attivaFirewall() {
  const g = globalThis;
  const errore = () => new TypeError("Rete bloccata: l'app locale non comunica con indirizzi non consentiti");
  if (typeof g.fetch === "function") {
    const orig = fetchOriginale;
    g.fetch = (input, init) => {
      const metodo = (init && init.method) || (input && input.method) || "GET";
      const conCorpo = Boolean((init && init.body != null) || (input && typeof input === "object" && input.body));
      return richiestaConsentita(input, metodo, conCorpo) && orig ? orig(input, init) : Promise.reject(errore());
    };
  }
  if (typeof g.XMLHttpRequest === "function") {
    const open = g.XMLHttpRequest.prototype.open;
    const send = g.XMLHttpRequest.prototype.send;
    g.XMLHttpRequest.prototype.open = function (metodo, url, ...resto) {
      if (!richiestaConsentita(url, metodo, false)) throw errore();
      return open.call(this, metodo, url, ...resto);
    };
    g.XMLHttpRequest.prototype.send = function (corpo) {
      if (corpo != null) throw errore();
      return send.call(this);
    };
  }
  const spento = function () { throw errore(); };
  if (typeof g.WebSocket === "function") g.WebSocket = spento;
  if (typeof g.EventSource === "function") g.EventSource = spento;
  if (g.navigator && typeof g.navigator.sendBeacon === "function") {
    try { g.navigator.sendBeacon = () => false; } catch { /* ignora */ }
  }
}

// Mette subito il firewall, prima che altro codice parta (questo modulo e' il primo import dell'app).
if (APP_LOCALE) attivaFirewall();

// Verifica che il firewall sia attivo: una richiesta verso un indirizzo NON consentito deve essere rifiutata
// dal firewall stesso.
//  "bloccata"      = il firewall rifiuta gli indirizzi non consentiti (protezione attiva)
//  "aperta"        = la richiesta e' uscita: il firewall non c'e' piu'
//  "inconcludente" = non si puo' stabilire (telefono offline, errore diverso)
export async function provaRete() {
  if (typeof globalThis.fetch !== "function") return "inconcludente";
  try {
    await globalThis.fetch("https://www.gstatic.com/generate_204", { mode: "no-cors", cache: "no-store" });
    return "aperta";
  } catch (e) {
    return /Rete bloccata/.test(String((e && e.message) || "")) ? "bloccata" : "inconcludente";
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

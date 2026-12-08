// ═══════════════════════════════════════════════════════════════
// 59-privacy-locale.js — PALETTO PRIVACY dell'app «Turni Locale» (build senza Supabase).
//
// REGOLA: internet e' libero, ma nessuno — nemmeno chi ha creato l'app — deve poter prendere i dati
// di chi la usa senza che l'utente lo sappia. Due protezioni:
//  1. Controllo delle connessioni (questo file): fetch, XMLHttpRequest, sendBeacon, WebSocket ed
//     EventSource passano da qui. Le connessioni dell'app stessa e il controllo degli aggiornamenti
//     (sola lettura da GitHub) passano in silenzio; QUALSIASI altra connessione, o invio di dati,
//     verso un indirizzo nuovo ferma l'app e chiede il permesso all'utente (Consenti / Nega).
//     Tutto finisce nel «Registro rete» visibile in Impostazioni.
//  2. Sigillo: alla prima apertura si memorizza sul telefono l'IMPRONTA delle parti che possono
//     toccare i dati: questo controllo e la sua schermata, tutto il codice Android (nativo), il
//     manifest con i permessi, le librerie e le dipendenze del progetto (calcolata alla build, vedi
//     vite.config.js). A ogni apertura l'app confronta l'impronta installata con quella memorizzata:
//     se e' cambiata (nuovo codice nativo, nuovo permesso, nuova libreria, controllo modificato o
//     tolto) mostra a chi usa l'app un avviso rosso a tutto schermo («lo sviluppatore torna nella
//     disponibilita' dell'app e puo' controllare i dati»), con i pulsanti Accetta / Disinstalla, e
//     lo annota nel suo diario locale.
//     NB: qualunque modifica a QUESTE parti cambia l'impronta e fa comparire l'avviso a tutti.
// Togliere o aggirare il paletto richiede di modificare di proposito questo file, la build e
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

// Connessioni che passano in silenzio: SOLO lettura (GET/HEAD, senza dati) delle release di QUESTO progetto
// su GitHub, da cui l'app si aggiorna.
export const HOST_LETTURA_NOTI = [
  "https://api.github.com/repos/tesonemgs5/turni/",
  "https://github.com/tesonemgs5/turni/releases/download/",
  "https://objects.githubusercontent.com/",
  "https://release-assets.githubusercontent.com/",
];
// Server di verifica dei token monouso (solo la funzione «usa_token»: segna un numero casuale come usato).
// Si configura alla build con VITE_ATTIVAZIONE_URL e VITE_ATTIVAZIONE_CHIAVE (chiave pubblica «anon»).
const ENV = (typeof import.meta !== "undefined" && import.meta.env) || {};
export const REGISTRO_TOKEN = {
  url: String(ENV.VITE_ATTIVAZIONE_URL || "").replace(/\/+$/, ""),
  chiave: String(ENV.VITE_ATTIVAZIONE_CHIAVE || ""),
};
export const CHIAVE_CONSENSI_RETE = "turnipm_consensi_rete";
export const CHIAVE_REGISTRO_RETE = "turnipm_registro_rete";

const hostDi = (testo) => { try { return new URL(testo, globalThis.location && globalThis.location.href).host; } catch { return "(indirizzo non valido)"; } };

// "interna"      = dati interni o file dell'app stessa (non passano dalla rete)
// "nota"         = lettura delle release di questo progetto su GitHub (aggiornamenti)
// "da_chiedere"  = qualsiasi altra cosa: serve il permesso dell'utente
export function classificaRichiesta(url, metodo = "GET", conCorpo = false, registroUrl = REGISTRO_TOKEN.url) {
  const testo = String((url && url.url) || url || "");
  if (/^(data|blob):/i.test(testo)) return "interna";
  try {
    const loc = globalThis.location;
    if (loc && loc.href && new URL(testo, loc.href).origin === loc.origin) return "interna";
  } catch { /* indirizzo non valido: si prosegue */ }
  const m = String(metodo || "GET").toUpperCase();
  // Alla prima attivazione l'app segna il proprio token come usato: UNICA richiesta con dati consentita in silenzio,
  // e contiene solo il numero casuale del token.
  if (registroUrl && m === "POST" && testo === `${registroUrl}/rest/v1/rpc/usa_token`) return "nota";
  if (!conCorpo && (m === "GET" || m === "HEAD") && HOST_LETTURA_NOTI.some((h) => testo.startsWith(h))) return "nota";
  return "da_chiedere";
}

// Decisione gia' presa dall'utente per un indirizzo: "sempre" | "mai" | null.
export const decisioneSalvata = (consensi, host) => (consensi && consensi[host]) || null;

function leggiJson(chiave, vuoto) { try { return JSON.parse(localStorage.getItem(chiave) || "") || vuoto; } catch { return vuoto; } }
function scriviJson(chiave, v) { try { localStorage.setItem(chiave, JSON.stringify(v)); } catch { /* ignora */ } }
export const leggiConsensi = () => leggiJson(CHIAVE_CONSENSI_RETE, {});
export const cancellaConsensi = () => { try { localStorage.removeItem(CHIAVE_CONSENSI_RETE); } catch { /* ignora */ } };
export const leggiRegistroRete = () => leggiJson(CHIAVE_REGISTRO_RETE, []);
function scriviRegistro(voce) {
  const l = leggiRegistroRete();
  l.push({ quando: new Date().toISOString(), ...voce });
  scriviJson(CHIAVE_REGISTRO_RETE, l.slice(-200));
}

// La schermata che chiede il permesso si registra qui (vedi 60-privacy-ui.jsx).
let chiediAUtente = null;
export function impostaChiediAUtente(fn) { chiediAUtente = fn; }

// Decide se una richiesta puo' partire. Ritorna true/false e scrive nel Registro rete.
async function decidi(url, metodo, conCorpo, byte) {
  const tipo = classificaRichiesta(url, metodo, conCorpo);
  if (tipo === "interna") return true;
  const host = hostDi(String(url && url.url ? url.url : url));
  if (tipo === "nota") { scriviRegistro({ host, metodo, esito: metodo === "POST" ? "ok (verifica token)" : "ok (aggiornamenti)" }); return true; }
  const salvata = decisioneSalvata(leggiConsensi(), host);
  if (salvata === "sempre") { scriviRegistro({ host, metodo, invia: conCorpo, esito: "consentita (sempre)" }); return true; }
  if (salvata === "mai") { scriviRegistro({ host, metodo, invia: conCorpo, esito: "negata (sempre)" }); return false; }
  let r = "nega";
  if (chiediAUtente) {
    try { r = await chiediAUtente({ host, metodo, invia: conCorpo, byte: byte || 0 }); } catch { r = "nega"; }
  }
  if (r === "sempre") { const c = leggiConsensi(); c[host] = "sempre"; scriviJson(CHIAVE_CONSENSI_RETE, c); }
  if (r === "mai") { const c = leggiConsensi(); c[host] = "mai"; scriviJson(CHIAVE_CONSENSI_RETE, c); }
  const ok = r === "una_volta" || r === "sempre";
  scriviRegistro({ host, metodo, invia: conCorpo, esito: ok ? (r === "sempre" ? "consentita (sempre)" : "consentita (una volta)") : (r === "mai" ? "negata (sempre)" : "negata") });
  return ok;
}

const dimensione = (corpo) => { try { return typeof corpo === "string" ? corpo.length : (corpo && (corpo.size || corpo.byteLength)) || 0; } catch { return 0; } };

export function attivaFirewall() {
  const g = globalThis;
  const negata = () => new TypeError("Rete bloccata: connessione non consentita dall'utente");
  if (typeof g.fetch === "function") {
    const orig = fetchOriginale;
    const nuova = async (input, init) => {
      const metodo = (init && init.method) || (input && input.method) || "GET";
      const corpo = (init && init.body != null) ? init.body : null;
      const conCorpo = Boolean(corpo != null || (input && typeof input === "object" && input.body));
      if (!(await decidi(input, metodo, conCorpo, dimensione(corpo)))) throw negata();
      return orig(input, init);
    };
    nuova.__turniFirewall = true;
    g.fetch = nuova;
  }
  if (typeof g.XMLHttpRequest === "function") {
    const open = g.XMLHttpRequest.prototype.open;
    const send = g.XMLHttpRequest.prototype.send;
    g.XMLHttpRequest.prototype.open = function (metodo, url, ...resto) {
      this.__turniReq = { metodo, url };
      return open.call(this, metodo, url, ...resto);
    };
    const nuovoSend = function (corpo) {
      const r = this.__turniReq || { metodo: "GET", url: "" };
      decidi(r.url, r.metodo, corpo != null, dimensione(corpo)).then((ok) => {
        if (ok) send.call(this, corpo); else { try { this.abort(); } catch { /* ignora */ } }
      });
    };
    nuovoSend.__turniFirewall = true;
    g.XMLHttpRequest.prototype.send = nuovoSend;
  }
  if (g.navigator && typeof g.navigator.sendBeacon === "function") {
    const beacon = g.navigator.sendBeacon.bind(g.navigator);
    try {
      g.navigator.sendBeacon = (url, dati) => {
        decidi(url, "POST", true, dimensione(dati)).then((ok) => { if (ok) beacon(url, dati); });
        return true;
      };
    } catch { /* ignora */ }
  }
  // WebSocket / EventSource non si possono mettere in attesa: partono solo verso indirizzi gia' consentiti «sempre».
  for (const nome of ["WebSocket", "EventSource"]) {
    const Orig = g[nome];
    if (typeof Orig !== "function") continue;
    g[nome] = function (url, ...resto) {
      const host = hostDi(String(url));
      if (classificaRichiesta(url, "GET", false) === "interna" || decisioneSalvata(leggiConsensi(), host) === "sempre") return new Orig(url, ...resto);
      scriviRegistro({ host, metodo: nome, esito: "negata (serve il consenso)" });
      throw negata();
    };
  }
}

// Mette subito il controllo, prima che altro codice parta (questo modulo e' il primo import dell'app).
if (APP_LOCALE) attivaFirewall();

// Verifica che il controllo delle connessioni sia al suo posto (nessuna richiesta di rete viene fatta).
//  "bloccata"      = il controllo c'e' (protezione attiva)
//  "aperta"        = il controllo non c'e' piu'
export async function provaRete() {
  const g = globalThis;
  const presente = Boolean(g.fetch && g.fetch.__turniFirewall)
    && (typeof g.XMLHttpRequest !== "function" || Boolean(g.XMLHttpRequest.prototype.send && g.XMLHttpRequest.prototype.send.__turniFirewall));
  return presente ? "bloccata" : "aperta";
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

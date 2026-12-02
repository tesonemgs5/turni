// ═══════════════════════════════════════════════════════════════
// SCATOLA NERA — registra nel Log cosa fa l'app e cosa tocca l'utente, in modo leggero.
// Registra: apertura/chiusura/secondo piano, tipo di avvio (nuova sessione o ricarica),
// connessione, pagine e finestre aperte/chiuse, NOME del pulsante toccato.
// NON registra mai: coordinate dei tocchi, testo scritto nei campi, scorrimenti.
// Le voci si accumulano in memoria e si scrivono tutte insieme (una scrittura ogni pochi
// secondi, e subito quando l'app va in secondo piano o si chiude).
// ═══════════════════════════════════════════════════════════════

const RITARDO_SCRITTURA_MS = 4000;
const LUNGHEZZA_MAX_NOME = 24;
let scrivi = null;
let buffer = [];
let timer = null;
let ultimoTocco = { testo: "", ts: 0 };

export function traccia(categoria, testo, ts = Date.now()) {
  buffer.push({ ts, categoria: String(categoria || "Traccia"), testo: String(testo || "") });
  if (!scrivi) return;
  if (!timer) timer = setTimeout(svuotaTracce, RITARDO_SCRITTURA_MS);
}

export function svuotaTracce() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!scrivi || !buffer.length) return 0;
  const voci = buffer; buffer = [];
  try { scrivi(voci); } catch { /* la scatola nera non deve mai bloccare l'app */ }
  return voci.length;
}

// Il pulsante toccato: mai coordinate, mai contenuto dei campi di testo.
export function descriviTocco(bersaglio, { stile = defaultStile } = {}) {
  let nodo = bersaglio;
  for (let livello = 0; nodo && livello < 7; livello++, nodo = nodo.parentElement) {
    const tag = String(nodo.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || nodo.isContentEditable) return "(campo di testo)";
    const ruolo = nodo.getAttribute ? nodo.getAttribute("role") : null;
    let cliccabile = tag === "BUTTON" || tag === "A" || tag === "SUMMARY" || ruolo === "button";
    if (!cliccabile) { try { cliccabile = stile(nodo)?.cursor === "pointer"; } catch { cliccabile = false; } }
    if (!cliccabile) continue;
    const etichetta = (nodo.getAttribute && (nodo.getAttribute("aria-label") || nodo.getAttribute("title"))) || nodo.textContent || "";
    const pulita = String(etichetta).replace(/\s+/g, " ").trim().slice(0, LUNGHEZZA_MAX_NOME);
    return pulita || `(${tag.toLowerCase()} senza nome)`;
  }
  return null;
}
function defaultStile(nodo) { return typeof getComputedStyle === "function" ? getComputedStyle(nodo) : null; }

export function tipoAvvio(nav = (typeof performance !== "undefined" && performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null), sessione = null) {
  const tipo = nav?.type || "sconosciuto";
  const base = tipo === "reload" ? "ricarica della pagina (refresh)" : tipo === "back_forward" ? "indietro/avanti del browser" : tipo === "navigate" ? "apertura normale" : `tipo ${tipo}`;
  if (sessione === true) return `${base}, nella stessa sessione dell'app`;
  if (sessione === false) return `${base}, NUOVA sessione (l'app era stata chiusa)`;
  return base;
}

// Un dito appoggiato su un pulsante senza che arrivi nessun «click» e senza spostamento = tocco perso.
// (Se il dito si e' spostato e' uno scorrimento: normale, non si registra.)
export const SOGLIA_SPOSTAMENTO_PX = 10;
export const ATTESA_CLICK_MS = 700;
export function toccoPerso({ spostamento = 0, annullato = false, clickArrivato = false }) {
  return !clickArrivato && !annullato && spostamento < SOGLIA_SPOSTAMENTO_PX;
}

export function avviaScatolaNera({ scrivi: scrittore }) {
  scrivi = scrittore;
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  let sessioneEsistente = null;
  try { sessioneEsistente = sessionStorage.getItem("turnipm_sessione_v1") === "1"; sessionStorage.setItem("turnipm_sessione_v1", "1"); } catch { sessioneEsistente = null; }
  traccia("Ciclo di vita", `Avvio app: ${tipoAvvio(undefined, sessioneEsistente)}`);
  const alTocco = e => {
    const nome = descriviTocco(e.target);
    if (!nome) return;
    const adesso = Date.now();
    if (nome === ultimoTocco.testo && adesso - ultimoTocco.ts < 400) return;
    ultimoTocco = { testo: nome, ts: adesso };
    traccia("Tocco", nome, adesso);
  };
  // Tocchi persi: dito su un pulsante, nessuno spostamento, nessun click. Coordinate mai registrate.
  let inAttesa = null;
  const allaPressione = e => {
    const nome = descriviTocco(e.target);
    if (!nome || nome === "(campo di testo)") { inAttesa = null; return; }
    const voce = { nome, x: e.clientX, y: e.clientY, spostamento: 0, annullato: false, click: false };
    inAttesa = voce;
    setTimeout(() => {
      if (toccoPerso({ spostamento: voce.spostamento, annullato: voce.annullato, clickArrivato: voce.click })) {
        traccia("Tocco", `TOCCO PERSO (nessun click ricevuto, dito fermo): ${nome}`);
      }
      if (inAttesa === voce) inAttesa = null;
    }, ATTESA_CLICK_MS);
  };
  const alMovimento = e => {
    if (!inAttesa) return;
    inAttesa.spostamento = Math.max(inAttesa.spostamento, Math.hypot((e.clientX || 0) - inAttesa.x, (e.clientY || 0) - inAttesa.y));
  };
  const allAnnullo = () => { if (inAttesa) inAttesa.annullato = true; };
  const alClickPerso = () => { if (inAttesa) inAttesa.click = true; };
  document.addEventListener("pointerdown", allaPressione, { capture: true, passive: true });
  document.addEventListener("pointermove", alMovimento, { capture: true, passive: true });
  document.addEventListener("pointercancel", allAnnullo, { capture: true, passive: true });
  document.addEventListener("click", alClickPerso, { capture: true, passive: true });
  const alVisibilita = () => {
    traccia("Ciclo di vita", document.visibilityState === "hidden" ? "App in secondo piano" : "App tornata in primo piano");
    if (document.visibilityState === "hidden") svuotaTracce();
  };
  const allaChiusura = e => { traccia("Ciclo di vita", `Pagina in chiusura${e?.persisted ? " (resta in memoria)" : ""}`); svuotaTracce(); };
  const allaRiapertura = e => traccia("Ciclo di vita", `Pagina ripristinata${e?.persisted ? " dalla memoria del browser" : ""}`);
  const online = () => traccia("Connessione", "Connessione tornata");
  const offline = () => traccia("Connessione", "Connessione assente");
  document.addEventListener("click", alTocco, { capture: true, passive: true });
  document.addEventListener("visibilitychange", alVisibilita);
  window.addEventListener("pagehide", allaChiusura);
  window.addEventListener("pageshow", allaRiapertura);
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  return () => {
    document.removeEventListener("click", alTocco, { capture: true });
    document.removeEventListener("pointerdown", allaPressione, { capture: true });
    document.removeEventListener("pointermove", alMovimento, { capture: true });
    document.removeEventListener("pointercancel", allAnnullo, { capture: true });
    document.removeEventListener("click", alClickPerso, { capture: true });
    document.removeEventListener("visibilitychange", alVisibilita);
    window.removeEventListener("pagehide", allaChiusura);
    window.removeEventListener("pageshow", allaRiapertura);
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
    svuotaTracce();
  };
}

// Controllo dell'ordine «prima locale, poi Supabase» su un gruppo di scritture sui turni.
// Scritture (inserimenti/modifiche): i turni DEVONO gia' essere nell'archivio locale.
// Cancellazioni: i turni NON devono piu' essere nell'archivio locale.
// Ritorna l'elenco delle violazioni (vuoto = ordine rispettato).
export function violazioniOrdineLocale(ops, idsLocali) {
  const violazioni = [];
  // Una modifica seguita (in coda) dalla cancellazione dello stesso turno e' normale: il turno e' gia' stato tolto in locale.
  const cancellati = new Set((ops || []).filter(o => o?.table === "events" && o.tipo === "delete" && o.match?.id != null).map(o => String(o.match.id)));
  for (const o of ops || []) {
    if (!o || o.table !== "events") continue;
    const id = o.tipo === "delete" ? o.match?.id : (o.payload?.id ?? o.match?.id);
    if (id === undefined || id === null) continue;
    const presente = idsLocali.has(String(id));
    if (o.tipo === "delete" && presente) violazioni.push({ id: String(id), tipo: "delete", motivo: "cancellazione verso Supabase prima di quella locale" });
    if (o.tipo !== "delete" && !presente && !cancellati.has(String(id))) violazioni.push({ id: String(id), tipo: o.tipo || "scrittura", motivo: "scrittura verso Supabase di un turno che non è nell'archivio locale" });
  }
  return violazioni;
}

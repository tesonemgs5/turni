// ─────────────────────────────────────────────────────────────────────────────
// Documenti allegati agli eventi: copie di PROMEMORIA, solo sul telefono.
//  - I file stanno nella memoria privata dell'app (Filesystem, Directory.Data).
//  - L'elenco degli allegati sta in localStorage ("turni_documenti_v1"), separato
//    dagli eventi: non tocca Supabase, la sincronizzazione ne' i backup.
//  - A ogni allegato si sceglie per quanto tempo tenerlo DOPO IL GIORNO DELL'EVENTO
//    (numero + giorno/settimana/mese/anno, predefiniti 1 giorno e 4 mesi, modificabili).
//    Resta fino alle 23.59 del giorno dell'evento; dalle 00.00 del giorno dopo parte
//    il periodo scelto (0 = si cancella alle 00.00 del giorno dopo). Il documento
//    scaduto viene cancellato in automatico (pulisciDocumenti, chiamata all'avvio e
//    quando si riapre l'app).
// ─────────────────────────────────────────────────────────────────────────────

const CHIAVE = "turni_documenti_v1";
const CARTELLA = "documenti";
export const MESI_VALIDITA = 4;
export const MAX_BYTES = 25 * 1024 * 1024;
// Un documento senza evento viene considerato "orfano" solo dopo questo tempo,
// per non cancellare nulla durante sincronizzazioni o form ancora aperti.
export const GIORNI_ATTESA_ORFANI = 30;
// Un documento puo' essere legato a un giorno senza evento: eventId = "giorno:AAAA-MM-GG".
export const PREFISSO_GIORNO = "giorno:";
export function idGiorno(dateKey) {
  return PREFISSO_GIORNO + dateKey;
}

// ── Logica pura (testata in tests/documenti.test.js) ────────────────────────

export function nomeSicuro(nome) {
  const base = String(nome || "documento").normalize("NFC");
  const pulito = base.replace(/[^\p{L}\p{N}._ -]+/gu, "_").replace(/\s+/g, " ").trim();
  return (pulito || "documento").slice(0, 80);
}

function giorniNelMese(anno, mese0) {
  return new Date(Date.UTC(anno, mese0 + 1, 0)).getUTCDate();
}

// "YYYY-MM-DD" + N mesi (il giorno si accorcia se il mese di arrivo e' piu' corto).
export function scadenzaDa(dateKey, mesi = MESI_VALIDITA) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ""));
  if (!m) return null;
  const anno = Number(m[1]);
  const mese0 = Number(m[2]) - 1;
  const giorno = Number(m[3]);
  const tot = mese0 + mesi;
  const annoFine = anno + Math.floor(tot / 12);
  const meseFine0 = ((tot % 12) + 12) % 12;
  const giornoFine = Math.min(giorno, giorniNelMese(annoFine, meseFine0));
  const p = (n) => String(n).padStart(2, "0");
  return `${annoFine}-${p(meseFine0 + 1)}-${p(giornoFine)}`;
}

// ── Periodi di conservazione (selettori numero + tipo) ─────────────────────

export const UNITA_PERIODO = ["giorno", "settimana", "mese", "anno"];
export const MAX_NUMERO_PERIODO = 99;
const CHIAVE_PERIODI = "turni_periodi_documenti_v1";
export const PERIODI_PREDEFINITI = [
  { id: "pred_1_giorno", n: 1, unita: "giorno" },
  { id: "pred_4_mese", n: 4, unita: "mese" },
];

export function periodoValido(p) {
  return !!p && Number.isInteger(p.n) && p.n >= 0 && p.n <= MAX_NUMERO_PERIODO && UNITA_PERIODO.includes(p.unita);
}

// "1 giorno", "0 giorni", "4 mesi", "2 settimane", "1 anno".
export function testoPeriodo(p) {
  if (!periodoValido(p)) return "";
  const plurale = { giorno: "giorni", settimana: "settimane", mese: "mesi", anno: "anni" };
  return `${p.n} ${p.n === 1 ? p.unita : plurale[p.unita]}`;
}

// Ultimo giorno in cui il documento resta (fino alle 23.59): data dell'evento + il periodo.
// Con 0 e' la data dell'evento stessa, quindi si cancella alle 00.00 del giorno dopo.
export function scadenzaPeriodo(dateKey, n, unita) {
  if (unita === "mese") return scadenzaDa(dateKey, n);
  if (unita === "anno") return scadenzaDa(dateKey, n * 12);
  const giorni = unita === "settimana" ? n * 7 : unita === "giorno" ? n : null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ""));
  if (giorni === null || !m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + giorni));
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

// Scadenza di un documento nuovo. Senza un periodo valido: 4 mesi dopo l'evento.
export function scadenzaDocumento(periodo, dateKey) {
  const p = periodoValido(periodo) ? periodo : { n: MESI_VALIDITA, unita: "mese" };
  return { scade: scadenzaPeriodo(dateKey, p.n, p.unita), periodo: { n: p.n, unita: p.unita } };
}

// Periodo scelto per un documento (per mostrarlo selezionato). I documenti allegati prima
// di questa versione non lo hanno: si ricava dalla scadenza provando i periodi salvati
// e quelli piu' comuni. Se non si trova niente: null.
export function periodoDocumento(d) {
  if (!d || d.senzaScadenza) return null;
  if (periodoValido(d.periodo)) return { n: d.periodo.n, unita: d.periodo.unita };
  if (!d.scade || !d.dateKey) return null;
  const candidati = [...leggiPeriodi(), ...PERIODI_PREDEFINITI];
  for (const u of ["giorno", "settimana", "anno", "mese"]) {
    for (let n = 0; n <= 12; n++) candidati.push({ n, unita: u });
  }
  const trovato = candidati.find((c) => scadenzaPeriodo(d.dateKey, c.n, c.unita) === d.scade);
  return trovato ? { n: trovato.n, unita: trovato.unita } : null;
}

export function nuovoIdPeriodo() {
  return "per_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Periodi salvati sul telefono. Mai salvati = predefiniti; se si cancellano tutti resta vuoto.
export function leggiPeriodi() {
  try {
    const grezzo = typeof localStorage !== "undefined" ? localStorage.getItem(CHIAVE_PERIODI) : null;
    if (grezzo === null || grezzo === undefined) return PERIODI_PREDEFINITI.map((x) => ({ ...x }));
    const v = JSON.parse(grezzo);
    if (!Array.isArray(v)) return PERIODI_PREDEFINITI.map((x) => ({ ...x }));
    return v.filter((x) => x && x.id && periodoValido(x));
  } catch (e) {
    return PERIODI_PREDEFINITI.map((x) => ({ ...x }));
  }
}

export function salvaPeriodi(elenco) {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(CHIAVE_PERIODI, JSON.stringify(elenco)); } catch (e) { /* spazio esaurito */ }
}

// Valore con cui parte il selettore: il primo periodo salvato (o 1 giorno).
export function periodoIniziale() {
  const primo = leggiPeriodi()[0];
  return primo ? { n: primo.n, unita: primo.unita } : { n: 1, unita: "giorno" };
}

export function dataISO(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Id dei documenti da cancellare: scaduti (scade < oggi) oppure orfani da piu' di
// GIORNI_ATTESA_ORFANI giorni. Se non si conoscono gli eventi presenti (null o
// vuoto) non si cancella mai nulla per "orfano".
export function documentiDaPulire(elenco, oggiISO, idEventiPresenti, adessoMs) {
  const soglia = GIORNI_ATTESA_ORFANI * 24 * 60 * 60 * 1000;
  const conosco = idEventiPresenti && idEventiPresenti.size > 0;
  const ids = [];
  for (const d of elenco || []) {
    if (!d || !d.id) continue;
    // scadeMs: solo documenti creati con la versione precedente (24 ore dall'allegato).
    const scaduto = d.scadeMs ? adessoMs >= d.scadeMs : (d.scade && d.scade < oggiISO);
    const delGiorno = String(d.eventId || "").startsWith(PREFISSO_GIORNO);
    const orfano = conosco && !delGiorno && !idEventiPresenti.has(d.eventId) && adessoMs - (d.creato || 0) > soglia;
    if (scaduto || orfano) ids.push(d.id);
  }
  return ids;
}

export function idEventiDaStore(store) {
  const ids = new Set();
  const eventi = (store && store.events) || {};
  for (const dKey of Object.keys(eventi)) {
    const perCal = eventi[dKey] || {};
    for (const cId of Object.keys(perCal)) {
      for (const e of perCal[cId] || []) if (e && e.id) ids.add(e.id);
    }
  }
  return ids;
}

// ── Elenco in memoria + localStorage ────────────────────────────────────────

let cache = null;
const ascoltatori = new Set();

function leggi() {
  if (cache) return cache;
  let v = [];
  try {
    v = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(CHIAVE)) || "[]");
  } catch (e) { v = []; }
  cache = Array.isArray(v) ? v : [];
  return cache;
}

function scrivi(nuovo) {
  cache = nuovo;
  try { if (typeof localStorage !== "undefined") localStorage.setItem(CHIAVE, JSON.stringify(nuovo)); } catch (e) { /* spazio esaurito: resta in memoria */ }
  ascoltatori.forEach((f) => { try { f(); } catch (e) { /* ignora */ } });
}

export function sottoscrivi(f) {
  ascoltatori.add(f);
  return () => ascoltatori.delete(f);
}

export function documentiEvento(eventId) {
  if (!eventId) return [];
  return leggi().filter((d) => d.eventId === eventId).sort((a, b) => (a.creato || 0) - (b.creato || 0));
}

export function haDocumenti(eventId) {
  if (!eventId) return false;
  return leggi().some((d) => d.eventId === eventId);
}

// ── File (Filesystem di Capacitor: funziona su telefono e anche sul web) ────

function leggiBase64(file) {
  return new Promise((risolvi, rifiuta) => {
    const r = new FileReader();
    r.onload = () => risolvi(String(r.result || "").split(",")[1] || "");
    r.onerror = () => rifiuta(new Error("Lettura del file non riuscita"));
    r.readAsDataURL(file);
  });
}

function nuovoIdDocumento() {
  return "doc_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function messaggio(e) {
  return String((e && e.message) || e);
}

export async function aggiungiDocumento({ eventId, dateKey, file, periodo }) {
  try {
    if (!eventId || !dateKey || !file) return { ok: false, errore: "Dati mancanti" };
    if (file.size > MAX_BYTES) return { ok: false, errore: "File troppo grande (massimo 25 MB)" };
    const base64 = await leggiBase64(file);
    const id = nuovoIdDocumento();
    const nome = nomeSicuro(file.name);
    const path = `${CARTELLA}/${id}-${nome}`;
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    await Filesystem.writeFile({ path, data: base64, directory: Directory.Data, recursive: true });
    const doc = {
      id, eventId, dateKey, nome: file.name || nome, path,
      mime: file.type || "", size: file.size || 0,
      creato: Date.now(), ...scadenzaDocumento(periodo, dateKey),
    };
    scrivi([...leggi(), doc]);
    return { ok: true, doc };
  } catch (e) {
    return { ok: false, errore: messaggio(e) };
  }
}

async function cancellaFile(path) {
  try {
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    await Filesystem.deleteFile({ path, directory: Directory.Data });
  } catch (e) { /* file gia' assente: va bene */ }
}

export async function eliminaDocumento(id) {
  const d = leggi().find((x) => x.id === id);
  if (!d) return { ok: true };
  await cancellaFile(d.path);
  scrivi(leggi().filter((x) => x.id !== id));
  return { ok: true };
}

// Cambia la scadenza di un documento: stesso calcolo di quando lo si allega
// (data dell'evento + periodo). Toglie la vecchia scadenza a 24 ore, se c'era.
// Con periodo null il documento non si cancella mai (senzaScadenza).
export function cambiaScadenzaDocumento(id, periodo) {
  const d = leggi().find((x) => x.id === id);
  if (!d) return { ok: false };
  if (periodo !== null && !periodoValido(periodo)) return { ok: false };
  scrivi(leggi().map((x) => {
    if (x.id !== id) return x;
    const { scadeMs, scade, senzaScadenza, periodo: _vecchio, ...resto } = x;
    if (periodo === null) return { ...resto, senzaScadenza: true };
    return { ...resto, ...scadenzaDocumento(periodo, x.dateKey) };
  }));
  return { ok: true };
}

export async function eliminaDocumentiEvento(eventId) {
  const daTogliere = leggi().filter((d) => d.eventId === eventId);
  if (daTogliere.length === 0) return 0;
  for (const d of daTogliere) await cancellaFile(d.path);
  scrivi(leggi().filter((d) => d.eventId !== eventId));
  return daTogliere.length;
}

// Invia il documento (mail o altre app) col menu di condivisione di Android.
// Sul web scarica il file.
export async function inviaDocumento(id) {
  try {
    const d = leggi().find((x) => x.id === id);
    if (!d) return { ok: false, errore: "Documento non trovato" };
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) {
      const r = await Filesystem.readFile({ path: d.path, directory: Directory.Data });
      const blob = typeof r.data === "string"
        ? await (await fetch(`data:${d.mime || "application/octet-stream"};base64,${r.data}`)).blob()
        : r.data;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = d.nome;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return { ok: true };
    }
    // Android: la condivisione legge dalla cache, quindi si fa una copia temporanea.
    const { uri } = await copiaInCache(d);
    const { Share } = await import("@capacitor/share");
    await Share.share({ title: d.nome, dialogTitle: "Invia documento", url: uri });
    return { ok: true };
  } catch (e) {
    const msg = messaggio(e);
    if (/cancel|dismiss/i.test(msg)) return { ok: true, annullato: true };
    // Il plugin Share a volte resta bloccato su "condivisione in corso": si apre il file con l'app di sistema.
    if (/in progress/i.test(msg)) return await apriDocumento(id);
    return { ok: false, errore: msg };
  }
}

// Copia temporanea del documento nella cache (serve a Share e ad "apri").
async function copiaInCache(d) {
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  const copia = `invio-${d.id}-${nomeSicuro(d.nome)}`;
  try { await Filesystem.deleteFile({ path: copia, directory: Directory.Cache }); } catch (e) { /* non c'era */ }
  await Filesystem.copy({ from: d.path, directory: Directory.Data, to: copia, toDirectory: Directory.Cache });
  const { uri } = await Filesystem.getUri({ path: copia, directory: Directory.Cache });
  return { copia, uri };
}

// Apre il documento con l'app predefinita di Android (visualizzatore PDF, ecc.).
// Sul web scarica il file.
export async function apriDocumento(id) {
  try {
    const d = leggi().find((x) => x.id === id);
    if (!d) return { ok: false, errore: "Documento non trovato" };
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return await inviaDocumento(id);
    const { copia } = await copiaInCache(d);
    await chiamaNativo("apriFile", { nome: copia, mime: d.mime || "" });
    return { ok: true };
  } catch (e) {
    return { ok: false, errore: messaggio(e) };
  }
}

// Anteprima nell'app (solo immagini): ritorna un indirizzo mostrabile in <img>.
export async function anteprimaDocumento(id) {
  try {
    const d = leggi().find((x) => x.id === id);
    if (!d || !/^image\//.test(d.mime || "")) return null;
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    const r = await Filesystem.readFile({ path: d.path, directory: Directory.Data });
    if (typeof r.data === "string") return `data:${d.mime};base64,${r.data}`;
    return URL.createObjectURL(r.data);
  } catch (e) {
    return null;
  }
}

// Pulizia: scaduti (data evento + periodo scelto) e orfani da tempo.
export async function pulisciDocumenti(idEventiPresenti) {
  const ids = documentiDaPulire(leggi(), dataISO(Date.now()), idEventiPresenti, Date.now());
  if (ids.length === 0) return 0;
  const set = new Set(ids);
  for (const d of leggi()) if (set.has(d.id)) await cancellaFile(d.path);
  scrivi(leggi().filter((d) => !set.has(d.id)));
  return ids.length;
}

// ── File ricevuti da "Condividi" di altre app (solo Android) ─────────────────
// Il plugin nativo copia i file in "in-arrivo" (Directory.Data). Qui si leggono,
// poi si collegano a un evento/giorno (spostandoli nell'archivio) o si scartano.

let pluginNativo = null;
async function chiamaNativo(metodo, opzioni) {
  const C = typeof window !== "undefined" ? window.Capacitor : null;
  if (C && typeof C.nativePromise === "function") return await C.nativePromise("TurniFile", metodo, opzioni || {});
  if (!pluginNativo) {
    const { registerPlugin } = await import("@capacitor/core");
    pluginNativo = registerPlugin("TurniFile");
  }
  return await pluginNativo[metodo](opzioni || {});
}

// Ritorna { items: [{ nome, mime, size, path } | { nome, errore }], inCorso }.
export async function prendiCondivisi() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return { items: [], inCorso: false };
    const r = await chiamaNativo("prendiCondivisi");
    return { items: Array.isArray(r && r.items) ? r.items : [], inCorso: !!(r && r.inCorso) };
  } catch (e) {
    return { items: [], inCorso: false };
  }
}

export async function fileDaCondiviso(voce) {
  try {
    if (!voce?.path) return { ok: false, errore: "File condiviso non disponibile." };
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    const risultato = await Filesystem.readFile({ path: voce.path, directory: Directory.Data });
    const base64 = typeof risultato.data === "string"
      ? risultato.data
      : await leggiBase64(risultato.data);
    const binario = atob(base64);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return {
      ok: true,
      file: new File([bytes], voce.nome || "condiviso", { type: voce.mime || "" }),
    };
  } catch (e) {
    return { ok: false, errore: messaggio(e) };
  }
}

export async function scartaCondiviso(voce) {
  if (!voce || !voce.path) return { ok: true };
  await cancellaFile(voce.path);
  return { ok: true };
}

// Sposta il file ricevuto nell'archivio e lo lega all'evento (o al giorno).
export async function collegaCondiviso({ voce, eventId, dateKey, periodo }) {
  try {
    if (!voce || !voce.path || !eventId || !dateKey) return { ok: false, errore: "Dati mancanti" };
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    const id = nuovoIdDocumento();
    const nome = nomeSicuro(voce.nome);
    const path = `${CARTELLA}/${id}-${nome}`;
    try { await Filesystem.mkdir({ path: CARTELLA, directory: Directory.Data, recursive: true }); } catch (e) { /* esiste gia' */ }
    await Filesystem.rename({ from: voce.path, to: path, directory: Directory.Data, toDirectory: Directory.Data });
    const doc = {
      id, eventId, dateKey, nome: voce.nome || nome, path,
      mime: voce.mime || "", size: voce.size || 0,
      creato: Date.now(), ...scadenzaDocumento(periodo, dateKey),
    };
    scrivi([...leggi(), doc]);
    return { ok: true, doc };
  } catch (e) {
    return { ok: false, errore: messaggio(e) };
  }
}

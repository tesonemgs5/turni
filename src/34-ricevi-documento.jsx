import { useState, useEffect, useRef } from "react";
import { prendiCondivisi, collegaCondiviso, scartaCondiviso, fileDaCondiviso, idGiorno, periodoIniziale, testoPeriodo } from "./32-documenti";
import { SelettoreDurata } from "./33-documenti-ui";
import { NOMI_MESI_IT } from "./04-Rotazione";

// Schermata che si apre quando si condivide un file verso Turni da un'altra app:
// calendario, scelta del giorno e dell'evento (o solo del giorno) a cui legarlo.

const GIORNI = ["L", "M", "M", "G", "V", "S", "D"];
const p2 = (n) => String(n).padStart(2, "0");
const chiave = (y, m0, d) => `${y}-${p2(m0 + 1)}-${p2(d)}`;
const messaggioErrore = (errore) => String((errore && errore.message) || errore || "operazione non riuscita");

function eventiDelGiorno(store, dateKey) {
  const out = [];
  const perCal = (store && store.events && store.events[dateKey]) || {};
  for (const calId of Object.keys(perCal)) {
    const cal = ((store && store.calendars) || []).find((c) => c.id === calId);
    for (const e of perCal[calId] || []) out.push({ e, calNome: cal ? cal.name : "" });
  }
  return out.sort((a, b) => String(a.e.tIn || "").localeCompare(String(b.e.tIn || "")));
}

function giornoHaEventi(store, dateKey) {
  const perCal = (store && store.events && store.events[dateKey]) || {};
  return Object.keys(perCal).some((c) => (perCal[c] || []).length > 0);
}

function dataIt(dateKey) {
  const [y, m, d] = String(dateKey).split("-");
  return `${d}/${m}/${y}`;
}

export function RiceviDocumento({ T, accent, store, onImportFile, sospeso = false }) {
  const oggi = new Date();
  const chiaveOggi = chiave(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  const [coda, setCoda] = useState([]);
  const [errori, setErrori] = useState([]);
  const [mese, setMese] = useState({ y: oggi.getFullYear(), m: oggi.getMonth() });
  const [giorno, setGiorno] = useState(null);
  const [scelta, setScelta] = useState(null); // id evento oppure "giorno"
  const [periodo, setPeriodo] = useState(() => periodoIniziale()); // { n, unita }: per quanto tenerlo dopo il giorno dell'evento
  const [lavoro, setLavoro] = useState(false);
  const [esito, setEsito] = useState("");
  const [fase, setFase] = useState("scelta"); // scelta | importazioni | destinazione | collega
  const [dest, setDest] = useState({ tipo: "", mese: "", anno: "", calId: "" });
  const occupato = useRef(false);

  // Legge i file ricevuti: all'avvio e ogni volta che l'app torna in primo piano.
  async function controlla() {
    if (occupato.current) return;
    occupato.current = true;
    try {
      for (let i = 0; i < 20; i++) {
        const r = await prendiCondivisi();
        const buoni = r.items.filter((x) => x && x.path);
        const falliti = r.items.filter((x) => x && !x.path);
        if (buoni.length) setCoda((c) => [...c, ...buoni]);
        if (falliti.length) setErrori((er) => [...er, ...falliti.map((x) => `${x.nome || "file"}: ${x.errore || "non riuscito"}`)]);
        if (!r.inCorso) break;
        await new Promise((res) => setTimeout(res, 500));
      }
    } finally {
      occupato.current = false;
    }
  }

  useEffect(() => {
    controlla();
    const alRitorno = () => { if (document.visibilityState === "visible") controlla(); };
    document.addEventListener("visibilitychange", alRitorno);
    window.addEventListener("focus", controlla);
    return () => {
      document.removeEventListener("visibilitychange", alRitorno);
      window.removeEventListener("focus", controlla);
    };
  }, []);

  function cambiaMese(delta) {
    setMese((v) => {
      const tot = v.y * 12 + v.m + delta;
      return { y: Math.floor(tot / 12), m: ((tot % 12) + 12) % 12 };
    });
  }

  function scegliGiorno(k) {
    setGiorno(k);
    setScelta(null);
  }

  async function annulla() {
    for (const voce of coda) await scartaCondiviso(voce);
    setCoda([]);
    setGiorno(null);
    setScelta(null);
    setFase("scelta");
    setPeriodo(periodoIniziale());
  }

  // Scarta il file mostrato e passa al successivo (se ce n'e').
  async function scartaPrimo() {
    const voce = coda[0];
    if (voce) await scartaCondiviso(voce);
    setCoda((c) => c.slice(1));
    setGiorno(null);
    setScelta(null);
    setErrori([]);
    setFase("scelta");
    setPeriodo(periodoIniziale());
  }

  async function collega() {
    if (!giorno || !scelta) return;
    setLavoro(true);
    const eventId = scelta === "giorno" ? idGiorno(giorno) : scelta;
    let fatti = 0;
    let errore = "";
    for (const voce of coda) {
      const r = await collegaCondiviso({ voce, eventId, dateKey: giorno, periodo });
      if (!r.ok) { errore = `${voce.nome}: ${r.errore || "non riuscito"}`; break; }
      fatti++;
    }
    setLavoro(false);
    setCoda((c) => c.slice(fatti));
    if (errore) { setErrori((er) => [...er, errore]); return; }
    setGiorno(null);
    setScelta(null);
    setPeriodo(periodoIniziale());
    setEsito(`✅ ${fatti === 1 ? "Documento collegato" : fatti + " documenti collegati"} al ${dataIt(giorno)}`);
    setTimeout(() => setEsito(""), 3500);
  }

  async function importaCon(tipo, destinazione = null) {
    const voce = coda[0];
    if (!voce) return;
    setLavoro(true);
    setErrori([]);
    const risultato = await fileDaCondiviso(voce);
    if (!risultato.ok) {
      setErrori([`${voce.nome}: ${risultato.errore || "lettura non riuscita"}`]);
      setLavoro(false);
      return;
    }
    const nome = String(risultato.file.name || "").toLowerCase();
    const mime = risultato.file.type || "";
    const immagineOPdf = mime === "application/pdf" || mime.startsWith("image/")
      || /\.(pdf|jpe?g|png|webp|heic|heif|tif{1,2})$/i.test(nome);
    const testoJson = /\.(json|txt)$/i.test(nome);
    if ((tipo === "personale" || tipo === "stella") && !immagineOPdf) {
      setErrori(["Turni personali e Turni Stella richiedono un PDF o un’immagine."]);
      setLavoro(false);
      return;
    }
    if (tipo === "json" && !testoJson) {
      setErrori(["Importa da JSON richiede un file .json o .txt. Per PDF o foto scegli Turni personali o Turni Stella."]);
      setLavoro(false);
      return;
    }
    if (tipo === "rotazioni" && !/\.json$/i.test(nome)) {
      setErrori(["Rotazioni richiede il file .json esportato dalla sezione Rotazioni."]);
      setLavoro(false);
      return;
    }
    try {
      onImportFile({ tipo, file: risultato.file, destinazione });
      await scartaCondiviso(voce);
      setCoda((corrente) => corrente.slice(1));
      setFase("scelta");
    } catch (e) {
      setErrori([`${voce.nome}: ${messaggioErrore(e)}`]);
    } finally {
      setLavoro(false);
    }
  }

  const visibile = !sospeso && coda.length > 0;
  const indietroRef = useRef(null);
  indietroRef.current = () => {
    if (lavoro) return;
    if (fase !== "scelta") tornaAllaScelta();
    else scartaPrimo();
  };
  const statoPush = useRef(false);
  useEffect(() => {
    if (!visibile) return undefined;
    window.history.pushState({ riceviDocumento: true }, "");
    statoPush.current = true;
    const alIndietro = () => {
      statoPush.current = false;
      if (indietroRef.current) indietroRef.current();
    };
    window.addEventListener("popstate", alIndietro);
    return () => {
      window.removeEventListener("popstate", alIndietro);
      // Chiusa senza tasto indietro: toglie lo stato aggiunto, cosi' non serve un tap in piu' per uscire.
      if (statoPush.current) {
        statoPush.current = false;
        try { window.history.back(); } catch (e) { /* ignora */ }
      }
    };
  }, [visibile]);
  // Dopo un indietro che lascia la schermata aperta, rimette lo stato per il prossimo.
  useEffect(() => {
    if (visibile && !statoPush.current) {
      window.history.pushState({ riceviDocumento: true }, "");
      statoPush.current = true;
    }
  }, [fase, coda.length]);

  function tornaAllaScelta() {
    setFase("scelta");
    setGiorno(null);
    setScelta(null);
    setErrori([]);
  }

  const toast = esito && (
    <div style={{
      position: "fixed", bottom: 90, left: "50%", transform: "translateX(-50%)", zIndex: 100002,
      background: "rgba(0,0,0,0.8)", color: "#fff", padding: "8px 16px", borderRadius: 20,
      fontSize: 13, fontWeight: 700, pointerEvents: "none", textAlign: "center",
    }}>{esito}</div>
  );

  // Solo errori (nessun file utilizzabile): piccolo avviso.
  if (sospeso || coda.length === 0) {
    return (
      <>
        {toast}
        {errori.length > 0 && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 100001, background: "rgba(0,0,0,0.6)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
          }}>
            <div style={{ background: T.surface, color: T.text, borderRadius: 14, padding: 16, maxWidth: 380, width: "100%" }}>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Documento non ricevuto</div>
              {errori.map((er, i) => <div key={i} style={{ fontSize: 13, marginBottom: 4 }}>{er}</div>)}
              <button type="button" onClick={() => setErrori([])} style={{
                marginTop: 10, width: "100%", background: accent, color: "#fff", border: "none",
                borderRadius: 10, padding: "12px 0", fontWeight: 800, fontSize: 14, cursor: "pointer",
              }}>Chiudi</button>
            </div>
          </div>
        )}
      </>
    );
  }

  const primo = (new Date(mese.y, mese.m, 1).getDay() + 6) % 7;
  const giorniMese = new Date(mese.y, mese.m + 1, 0).getDate();
  const celle = [];
  for (let i = 0; i < primo; i++) celle.push(null);
  for (let d = 1; d <= giorniMese; d++) celle.push(d);
  const eventiGiorno = giorno ? eventiDelGiorno(store, giorno) : [];
  const nomiFile = coda.slice(0, 3).map((v) => v.nome).join(", ") + (coda.length > 3 ? ` e altri ${coda.length - 3}` : "");

  const rigaScelta = (attiva, onClick, children) => (
    <button type="button" onClick={onClick} style={{
      display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
      background: attiva ? `${accent}22` : T.surface, border: `2px solid ${attiva ? accent : T.border}`,
      borderRadius: 10, padding: "10px 12px", marginBottom: 6, cursor: "pointer", color: T.text,
    }}>
      <span style={{ fontSize: 16 }}>{attiva ? "●" : "○"}</span>
      {children}
    </button>
  );

  if (fase === "destinazione") {
    const calendari = (store && store.calendars) || [];
    const pronto = dest.mese !== "" && dest.anno !== "" && dest.calId !== "";
    const tendina = (campo, etichetta, opzioni) => (
      <label style={{ display: "block", fontSize: 13, fontWeight: 800, marginBottom: 10 }}>
        {etichetta}
        <select value={dest[campo]} onChange={(e) => setDest((d) => ({ ...d, [campo]: e.target.value }))}
          style={{ display: "block", width: "100%", marginTop: 4, padding: 11, borderRadius: 10, fontSize: 15,
            background: T.s2, color: T.text, border: `1px solid ${T.border}` }}>
          <option value="">Scegli…</option>
          {opzioni.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </label>
    );
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 100001, background: T.bg, color: T.text,
        display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}>
        <div style={{ width: "100%", maxWidth: 420, background: T.surface, borderRadius: 16, padding: 18, boxSizing: "border-box" }}>
          <div style={{ fontSize: 18, fontWeight: 900, marginBottom: 12 }}>Dove inserire gli eventi?</div>
          {errori.length > 0 && <div role="alert" style={{ color: "#b91c1c", fontSize: 12, marginBottom: 10 }}>{errori.join(" · ")}</div>}
          {tendina("mese", "Mese", NOMI_MESI_IT.map((n, i) => [String(i), n]))}
          {tendina("anno", "Anno", [-1, 0, 1].map((d) => oggi.getFullYear() + d).map((a) => [String(a), a]))}
          {tendina("calId", "Calendario", calendari.map((c) => [c.id, c.name]))}
          <button type="button" disabled={lavoro || !pronto} onClick={() => importaCon(dest.tipo, {
            mese: Number(dest.mese), anno: Number(dest.anno), calId: calendari.find((c) => String(c.id) === dest.calId)?.id,
            nomeCal: calendari.find((c) => String(c.id) === dest.calId)?.name || "",
          })} style={{ width: "100%", background: accent, color: "#fff", border: "none", borderRadius: 10, padding: 13,
            fontWeight: 800, fontSize: 14, opacity: pronto ? 1 : 0.45 }}>Leggi il file</button>
          <button type="button" disabled={lavoro} onClick={() => setFase("importazioni")} style={{ width: "100%", background: "transparent",
            color: T.sub, border: "none", padding: 11, fontWeight: 800, fontSize: 14 }}>‹ Indietro</button>
        </div>
      </div>
    );
  }

  if (fase === "scelta" || fase === "importazioni") {
    const voce = coda[0];
    const azioni = [
      { id: "personale", icona: "👤", titolo: "Turni personali", descrizione: "Leggi tabella personale con PDF o foto" },
      { id: "stella", icona: "⭐", titolo: "Turni Stella", descrizione: "Leggi il prospetto Stella con PDF o foto" },
      { id: "json", icona: "📋", titolo: "Importa da JSON", descrizione: "Apri il lettore di turni da JSON o testo" },
      { id: "rotazioni", icona: "🔄", titolo: "Rotazioni", descrizione: "Importa il JSON esportato dalla sezione Rotazioni" },
    ];
    return (
      <div style={{
        position: "fixed", inset: 0, zIndex: 100001, background: T.bg, color: T.text,
        display: "flex", alignItems: "center", justifyContent: "center", padding: 18,
      }}>
        <div style={{ width: "100%", maxWidth: 420, maxHeight: "90vh", overflowY: "auto",
          background: T.surface, borderRadius: 16, padding: 18, boxSizing: "border-box" }}>
          <div style={{ fontSize: 18, fontWeight: 900, marginBottom: 4 }}>
            {fase === "scelta" ? "File condiviso" : "Scegli cosa importare"}
          </div>
          <div style={{ fontSize: 12, color: T.sub, marginBottom: 14, overflowWrap: "anywhere" }}>
            {voce.nome}
          </div>
          {errori.length > 0 && (
            <div role="alert" style={{ color: "#b91c1c", fontSize: 12, marginBottom: 10 }}>
              {errori.join(" · ")}
            </div>
          )}
          {fase === "scelta" ? (
            <>
              <button type="button" disabled={lavoro} onClick={() => setFase("collega")} style={{
                display: "block", width: "100%", background: accent, color: "#fff", border: "none",
                borderRadius: 10, padding: 13, marginBottom: 8, fontWeight: 800, fontSize: 14,
              }}>📎 Lascia il file negli eventi</button>
              <button type="button" disabled={lavoro} onClick={() => setFase("importazioni")} style={{
                display: "block", width: "100%", background: T.s2, color: T.text,
                border: `1px solid ${T.border}`, borderRadius: 10, padding: 13, fontWeight: 800, fontSize: 14,
              }}>🔎 Leggi i dati dal file</button>
              <button type="button" disabled={lavoro} onClick={scartaPrimo} style={{
                width: "100%", background: "transparent", color: T.sub, border: "none",
                padding: 11, marginTop: 4, fontWeight: 800, fontSize: 14, cursor: "pointer",
              }}>✕ Annulla</button>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, color: T.sub, marginBottom: 10 }}>
                Il file verrà aperto direttamente nell’importatore scelto.
              </div>
              {azioni.map((azione) => (
                <button key={azione.id} type="button" disabled={lavoro}
                  onClick={() => {
                    if (azione.id !== "personale" && azione.id !== "stella") { importaCon(azione.id); return; }
                    setErrori([]);
                    setDest({ tipo: azione.id, mese: "", anno: "", calId: "" });
                    setFase("destinazione");
                  }} style={{
                    display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
                    background: T.surface, color: T.text, border: `1px solid ${T.border}`,
                    borderRadius: 10, padding: 11, marginBottom: 7, cursor: lavoro ? "wait" : "pointer",
                  }}>
                  <span style={{ fontSize: 22 }}>{azione.icona}</span>
                  <span>
                    <strong style={{ display: "block", fontSize: 13 }}>{azione.titolo}</strong>
                    <span style={{ display: "block", fontSize: 11, color: T.sub }}>{azione.descrizione}</span>
                  </span>
                </button>
              ))}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" disabled={lavoro} onClick={tornaAllaScelta} style={{
                  flex: 1, background: "transparent", color: T.sub, border: "none",
                  padding: 9, fontWeight: 700, cursor: "pointer",
                }}>‹ Indietro</button>
                <button type="button" disabled={lavoro} onClick={scartaPrimo} style={{
                  flex: 1, background: "transparent", color: T.sub, border: "none",
                  padding: 9, fontWeight: 700, cursor: "pointer",
                }}>✕ Annulla</button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 100001, background: T.bg, color: T.text, overflowY: "auto",
      padding: "calc(env(safe-area-inset-top, 0px) + 12px) 14px 0",
    }}>
      {toast}
      <div style={{ fontSize: 18, fontWeight: 800 }}>📎 Collega documento</div>
      <div style={{ fontSize: 12, color: T.sub, margin: "2px 0 12px", wordBreak: "break-word" }}>
        {nomiFile} — scegli il giorno e l'evento
      </div>
      <button type="button" disabled={lavoro} onClick={tornaAllaScelta} style={{
        background: "transparent", color: T.sub, border: "none", padding: "0 0 10px",
        fontWeight: 700, cursor: "pointer",
      }}>‹ Indietro alla scelta</button>
      {errori.length > 0 && (
        <div style={{ fontSize: 12, color: "#dc2626", marginBottom: 8 }}>{errori.join(" · ")}</div>
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <button type="button" onClick={() => cambiaMese(-1)} style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, width: 40, height: 36, fontSize: 18, cursor: "pointer" }}>‹</button>
        <div style={{ fontSize: 16, fontWeight: 800 }}>{NOMI_MESI_IT[mese.m]} {mese.y}</div>
        <button type="button" onClick={() => cambiaMese(1)} style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, width: 40, height: 36, fontSize: 18, cursor: "pointer" }}>›</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 10 }}>
        {GIORNI.map((g, i) => <div key={i} style={{ textAlign: "center", fontSize: 11, fontWeight: 800, color: T.sub }}>{g}</div>)}
        {celle.map((d, i) => {
          if (d === null) return <div key={i} />;
          const k = chiave(mese.y, mese.m, d);
          const sel = giorno === k;
          const ha = giornoHaEventi(store, k);
          return (
            <button key={i} type="button" onClick={() => scegliGiorno(k)} style={{
              height: 42, borderRadius: 8, cursor: "pointer", fontWeight: 800, fontSize: 14,
              background: sel ? accent : T.surface, color: sel ? "#fff" : T.text,
              border: `2px solid ${k === chiaveOggi && !sel ? accent : T.border}`,
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.1,
            }}>
              <span>{d}</span>
              <span style={{ fontSize: 8, visibility: ha ? "visible" : "hidden" }}>●</span>
            </button>
          );
        })}
      </div>

      {giorno && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Giorno {dataIt(giorno)}</div>
          {eventiGiorno.length === 0 && (
            <div style={{ fontSize: 12, color: T.sub, marginBottom: 6 }}>Nessun evento in questo giorno.</div>
          )}
          {eventiGiorno.map(({ e, calNome }) => rigaScelta(scelta === e.id, () => setScelta(e.id), (
            <>
              <span style={{ width: 8, alignSelf: "stretch", borderRadius: 4, background: e.color, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 800 }}>{e.label}</span>
                <span style={{ display: "block", fontSize: 11, color: T.sub }}>
                  {[e.tIn ? `${e.tIn}${e.tOut ? " → " + e.tOut : ""}` : "", calNome].filter(Boolean).join(" · ")}
                </span>
              </span>
            </>
          )))}
          {rigaScelta(scelta === "giorno", () => setScelta("giorno"), (
            <span style={{ fontSize: 14, fontWeight: 800 }}>📅 Solo il giorno (senza evento)</span>
          ))}
        </div>
      )}

      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Per quanto tempo tenerlo dopo il giorno dell'evento?</div>
        <SelettoreDurata T={T} accent={accent} valore={periodo} onCambia={setPeriodo} />
      </div>

      <div style={{
        position: "sticky", bottom: 0, background: T.bg, display: "flex", gap: 8,
        padding: "10px 0 calc(env(safe-area-inset-bottom, 0px) + 12px)",
      }}>
        <button type="button" disabled={lavoro} onClick={annulla} style={{
          flex: 1, background: T.surface, color: T.sub, border: `1px solid ${T.border}`,
          borderRadius: 10, padding: "13px 0", fontWeight: 800, fontSize: 15, cursor: "pointer",
        }}>Annulla</button>
        <button type="button" disabled={lavoro || !giorno || !scelta} onClick={collega} style={{
          flex: 2, background: accent, color: "#fff", border: "none", borderRadius: 10, padding: "13px 0",
          fontWeight: 800, fontSize: 15, cursor: "pointer", opacity: (lavoro || !giorno || !scelta) ? 0.45 : 1,
        }}>{lavoro ? "Attendi…" : `Collega (${testoPeriodo(periodo)})`}</button>
      </div>
    </div>
  );
}

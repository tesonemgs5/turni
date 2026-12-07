import { useState, useEffect } from "react";
import { Device } from "@capacitor/device";
import { Share } from "@capacitor/share";
import { APP_LOCALE } from "./59-privacy-locale.js";
import { idDispositivo, verificaCodice, CHIAVE_ATTIVAZIONE_SALVATA } from "./61-attivazione.js";

const oggi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dataIt = (g) => (g && g !== "0" ? g.split("-").reverse().join("/") : "");
const leggi = () => { try { return localStorage.getItem(CHIAVE_ATTIVAZIONE_SALVATA) || ""; } catch { return ""; } };

// Blocca l'app locale finche' non c'e' un codice di attivazione valido per QUESTO telefono.
export function GateAttivazione({ children }) {
  const [stato, setStato] = useState({ fase: "carico", id: "", motivo: null, scadenza: null });
  const [codice, setCodice] = useState("");
  const [errore, setErrore] = useState("");
  const [copiato, setCopiato] = useState(false);

  useEffect(() => {
    if (!APP_LOCALE) return;
    let attivo = true;
    (async () => {
      let grezzo = "sconosciuto";
      try { grezzo = (await Device.getId()).identifier || "sconosciuto"; } catch { /* ID non leggibile: restera' bloccata */ }
      const id = idDispositivo(grezzo);
      const v = verificaCodice(leggi(), id, oggi());
      if (attivo) setStato({ fase: v.valido ? "attivo" : "blocco", id, motivo: v.motivo, scadenza: v.scadenza });
    })();
    return () => { attivo = false; };
  }, []);

  if (!APP_LOCALE || stato.fase === "attivo") return children;
  if (stato.fase === "carico") return <div style={{ position: "fixed", inset: 0, background: "#0f172a" }} />;

  const attiva = () => {
    const v = verificaCodice(codice, stato.id, oggi());
    if (v.valido) {
      try { localStorage.setItem(CHIAVE_ATTIVAZIONE_SALVATA, codice.replace(/\s+/g, "")); } catch { /* ignora */ }
      setStato((s) => ({ ...s, fase: "attivo", scadenza: v.scadenza }));
      return;
    }
    setErrore(v.motivo === "scaduto" ? `Questa attivazione è scaduta il ${dataIt(v.scadenza)}. Chiedi un nuovo codice.`
      : v.motivo === "firma" ? "Questo codice non è valido per questo telefono. Controlla di aver mandato l'ID giusto."
      : "Codice non valido. Incollalo per intero, così come l'hai ricevuto.");
  };
  const copia = async () => { try { await navigator.clipboard.writeText(stato.id); setCopiato(true); setTimeout(() => setCopiato(false), 1500); } catch { /* ignora */ } };
  const invia = async () => { try { await Share.share({ text: `Richiesta di attivazione di Turni Locale. ID del mio telefono: ${stato.id}` }); } catch { copia(); } };
  const incolla = async () => { try { const t = await navigator.clipboard.readText(); if (t) { setCodice(t); setErrore(""); } } catch { setErrore("Non riesco a leggere gli appunti: incolla il codice a mano nel riquadro."); } };
  const scaduta = stato.motivo === "scaduto";
  const btn = { padding: "12px 16px", borderRadius: 12, border: "none", fontWeight: 800, fontSize: 15, cursor: "pointer" };
  return (
    <div style={{ position: "fixed", inset: 0, background: "#0f172a", color: "#f1f5f9", zIndex: 99990, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 22, gap: 14, textAlign: "center", overflowY: "auto" }}>
      <div style={{ fontSize: 44 }}>🔐</div>
      <div style={{ fontSize: 22, fontWeight: 900 }}>{scaduta ? "Attivazione scaduta" : "Turni Locale"}</div>
      <div style={{ fontSize: 14.5, lineHeight: 1.5, maxWidth: 400, color: "#cbd5e1" }}>
        {scaduta ? "Chiedi un nuovo codice mandando di nuovo questo ID." : "Questa app funziona solo dopo l'autorizzazione di chi te l'ha data e solo su questo telefono. Tocca «Richiedi attivazione» per mandare l'ID a chi te l'ha data, poi incolla qui il codice che ricevi."}
      </div>
      <div style={{ fontFamily: "monospace", fontSize: 26, fontWeight: 900, letterSpacing: 2, background: "#1e293b", borderRadius: 12, padding: "12px 18px" }}>{stato.id}</div>
      <div style={{ display: "flex", gap: 10 }}>
        <button onClick={copia} style={{ ...btn, background: "#334155", color: "#f1f5f9" }}>{copiato ? "Copiato ✔" : "Copia ID"}</button>
        <button onClick={invia} style={{ ...btn, background: "#38bdf8", color: "#0f172a" }}>Richiedi attivazione</button>
      </div>
      <button onClick={incolla} style={{ ...btn, background: "#334155", color: "#f1f5f9", width: "100%", maxWidth: 400 }}>Incolla il codice copiato</button>
      <textarea value={codice} onChange={(e) => { setCodice(e.target.value); setErrore(""); }} placeholder="Incolla qui il codice di attivazione" rows={3}
        style={{ width: "100%", maxWidth: 400, background: "#1e293b", color: "#f1f5f9", border: "1px solid #334155", borderRadius: 10, padding: 10, fontSize: 13, fontFamily: "monospace" }} />
      {errore && <div style={{ color: "#fca5a5", fontSize: 13.5, maxWidth: 400 }}>{errore}</div>}
      <button onClick={attiva} disabled={!codice.trim()} style={{ ...btn, width: "100%", maxWidth: 400, background: codice.trim() ? "#22c55e" : "#334155", color: "#0f172a" }}>Attiva</button>
      <div style={{ fontSize: 11.5, color: "#94a3b8", maxWidth: 400, lineHeight: 1.4 }}>L'ID non contiene dati personali e non viene inviato da nessuna parte: lo mandi tu, a mano. Il codice vale solo per questo telefono.</div>
    </div>
  );
}

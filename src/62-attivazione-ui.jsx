import { useState, useEffect } from "react";
import { Device } from "@capacitor/device";
import { APP_LOCALE } from "./59-privacy-locale.js";
import { idDispositivo, verificaPassword, statoAttivazione, scadenzaAttivazione, CHIAVE_ATTIVAZIONE_SALVATA, CHIAVE_PASSWORD_USATE } from "./61-attivazione.js";

const oggi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dataIt = (g) => (g && g !== "0" ? g.split("-").reverse().join("/") : "");
function leggiJson(chiave, vuoto) { try { return JSON.parse(localStorage.getItem(chiave) || "") || vuoto; } catch { return vuoto; } }
function scriviJson(chiave, v) { try { localStorage.setItem(chiave, JSON.stringify(v)); } catch { /* ignora */ } }

// Blocca l'app locale finche' non c'e' un'attivazione valida per QUESTO telefono. L'attivazione si ottiene con una
// password monouso a tempo: dopo l'uso l'app si lega al telefono.
export function GateAttivazione({ children }) {
  const [stato, setStato] = useState({ fase: "carico", id: "", motivo: null, scade: null });
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState("");

  useEffect(() => {
    if (!APP_LOCALE) return;
    let attivo = true;
    (async () => {
      let grezzo = "sconosciuto";
      try { grezzo = (await Device.getId()).identifier || "sconosciuto"; } catch { /* ID non leggibile: restera' bloccata */ }
      const id = idDispositivo(grezzo);
      const st = statoAttivazione(leggiJson(CHIAVE_ATTIVAZIONE_SALVATA, null), id, oggi());
      if (attivo) setStato({ fase: st.attivo ? "attivo" : "blocco", id, motivo: st.motivo, scade: st.scade });
    })();
    return () => { attivo = false; };
  }, []);

  if (!APP_LOCALE || stato.fase === "attivo") return children;
  if (stato.fase === "carico") return <div style={{ position: "fixed", inset: 0, background: "#0f172a" }} />;

  const attiva = () => {
    const v = verificaPassword(password, Date.now(), leggiJson(CHIAVE_PASSWORD_USATE, []));
    if (v.valido) {
      scriviJson(CHIAVE_PASSWORD_USATE, [...leggiJson(CHIAVE_PASSWORD_USATE, []), v.nonce].slice(-200));
      scriviJson(CHIAVE_ATTIVAZIONE_SALVATA, { nonce: v.nonce, id: stato.id, scade: scadenzaAttivazione(v.giorni) });
      setStato((s) => ({ ...s, fase: "attivo" }));
      return;
    }
    setErrore(v.motivo === "finestra_scaduta" ? "Questa password è scaduta. Chiedine una nuova e scrivila subito."
      : v.motivo === "gia_usata" ? "Questa password è già stata usata. Ne serve una nuova."
      : v.motivo === "firma" ? "Password non valida."
      : "Password non valida. Incollala per intero, così come l'hai ricevuta.");
  };
  const incolla = async () => { try { const t = await navigator.clipboard.readText(); if (t) { setPassword(t); setErrore(""); } } catch { setErrore("Non riesco a leggere gli appunti: incolla la password a mano nel riquadro."); } };
  const titolo = stato.motivo === "scaduta" ? "Attivazione scaduta" : stato.motivo === "altro_telefono" ? "App attivata su un altro telefono" : "Turni Locale";
  const testo = stato.motivo === "scaduta" ? `L'attivazione è scaduta il ${dataIt(stato.scade)}. Chiedi una nuova password.`
    : stato.motivo === "altro_telefono" ? "Questa app è legata a un altro telefono. Per usarla qui chiedi una nuova password."
    : "Questa app funziona solo dopo l'autorizzazione di chi te l'ha data. Inserisci la password che ti ha dato: vale una volta sola e per pochi minuti.";
  const btn = { padding: "12px 16px", borderRadius: 12, border: "none", fontWeight: 800, fontSize: 15, cursor: "pointer", width: "100%", maxWidth: 400 };
  return (
    <div style={{ position: "fixed", inset: 0, background: "#0f172a", color: "#f1f5f9", zIndex: 99990, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 22, gap: 14, textAlign: "center", overflowY: "auto" }}>
      <div style={{ fontSize: 44 }}>🔐</div>
      <div style={{ fontSize: 22, fontWeight: 900 }}>{titolo}</div>
      <div style={{ fontSize: 14.5, lineHeight: 1.5, maxWidth: 400, color: "#cbd5e1" }}>{testo}</div>
      <button onClick={incolla} style={{ ...btn, background: "#334155", color: "#f1f5f9" }}>Incolla la password copiata</button>
      <textarea value={password} onChange={(e) => { setPassword(e.target.value); setErrore(""); }} placeholder="Password di attivazione" rows={3}
        style={{ width: "100%", maxWidth: 400, background: "#1e293b", color: "#f1f5f9", border: "1px solid #334155", borderRadius: 10, padding: 10, fontSize: 13, fontFamily: "monospace" }} />
      {errore && <div style={{ color: "#fca5a5", fontSize: 13.5, maxWidth: 400 }}>{errore}</div>}
      <button onClick={attiva} disabled={!password.trim()} style={{ ...btn, background: password.trim() ? "#22c55e" : "#334155", color: "#0f172a" }}>Attiva</button>
      <div style={{ fontSize: 11.5, color: "#94a3b8", maxWidth: 400, lineHeight: 1.4 }}>Non viene inviato niente a nessuno: l'app controlla la password da sola e si lega a questo telefono.</div>
    </div>
  );
}

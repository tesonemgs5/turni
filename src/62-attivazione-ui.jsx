import { useState, useEffect, useRef } from "react";
import { Device } from "@capacitor/device";
import { APP_LOCALE, REGISTRO_TOKEN } from "./59-privacy-locale.js";
import { idDispositivo, verificaPassword, statoAttivazione, scadenzaAttivazione, segnaTokenUsato, CHIAVE_ATTIVAZIONE_SALVATA, CHIAVE_PASSWORD_USATE } from "./61-attivazione.js";

const oggi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dataIt = (g) => (g && g !== "0" ? g.split("-").reverse().join("/") : "");
function leggiJson(chiave, vuoto) { try { return JSON.parse(localStorage.getItem(chiave) || "") || vuoto; } catch { return vuoto; } }
function scriviJson(chiave, v) { try { localStorage.setItem(chiave, JSON.stringify(v)); } catch { /* ignora */ } }

// Il token incorporato nell'APK (file token-attivazione.json, aggiunto quando si crea un «APK autorizzato»), o null.
async function leggiTokenIncorporato() {
  try {
    const r = await fetch("./token-attivazione.json", { cache: "no-store" });
    if (!r.ok) return null;
    const j = JSON.parse(await r.text());
    return typeof j.t === "string" ? j.t : null;
  } catch { return null; }
}

// Verifica il token, lo segna come USATO sul server (solo il numero casuale), poi lega l'app a questo telefono.
// Dopo questo il controllo si spegne: l'app non contatta piu' il server.
async function attivaConToken(token, id) {
  const usate = leggiJson(CHIAVE_PASSWORD_USATE, []);
  const v = verificaPassword(token, Date.now(), usate);
  if (!v.valido) return { ok: false, motivo: v.motivo };
  if (!REGISTRO_TOKEN.url) return { ok: false, motivo: "server" };
  const r = await segnaTokenUsato(v.nonce, REGISTRO_TOKEN);
  if (r === "gia_usato") return { ok: false, motivo: "token_usato" };
  if (r !== "nuovo") return { ok: false, motivo: "server" };
  scriviJson(CHIAVE_PASSWORD_USATE, [...usate, v.nonce].slice(-200));
  scriviJson(CHIAVE_ATTIVAZIONE_SALVATA, { nonce: v.nonce, id, scade: scadenzaAttivazione(v.giorni) });
  return { ok: true };
}

// Blocca l'app locale finche' non c'e' un'attivazione valida per QUESTO telefono.
export function GateAttivazione({ children }) {
  const [stato, setStato] = useState({ fase: "carico", id: "", motivo: null, scade: null });
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState("");
  const [occupato, setOccupato] = useState(false);
  const tokenAuto = useRef(null);

  const provaToken = async (token, id) => {
    setOccupato(true);
    const r = await attivaConToken(token, id);
    setOccupato(false);
    if (r.ok) { setStato((s) => ({ ...s, fase: "attivo" })); return true; }
    return r.motivo;
  };

  useEffect(() => {
    if (!APP_LOCALE) return;
    let attivo = true;
    (async () => {
      let grezzo = "sconosciuto";
      try { grezzo = (await Device.getId()).identifier || "sconosciuto"; } catch { /* ID non leggibile: restera' bloccata */ }
      const id = idDispositivo(grezzo);
      const st = statoAttivazione(leggiJson(CHIAVE_ATTIVAZIONE_SALVATA, null), id, oggi());
      if (!attivo) return;
      if (st.attivo) { setStato({ fase: "attivo", id, motivo: "ok", scade: st.scade }); return; }
      // Non ancora attivata: se questo APK porta un token, si attiva da sola.
      if (st.motivo === "assente") {
        const token = await leggiTokenIncorporato();
        if (!attivo) return;
        if (token) {
          tokenAuto.current = token;
          setStato({ fase: "auto", id, motivo: null, scade: null });
          const esito = await provaToken(token, id);
          if (attivo && esito !== true) setStato({ fase: "blocco", id, motivo: esito, scade: null });
          return;
        }
      }
      setStato({ fase: "blocco", id, motivo: st.motivo, scade: st.scade });
    })();
    return () => { attivo = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!APP_LOCALE || stato.fase === "attivo") return children;
  const sfondo = { position: "fixed", inset: 0, background: "#0f172a", color: "#f1f5f9", zIndex: 99990, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 22, gap: 14, textAlign: "center", overflowY: "auto" };
  if (stato.fase === "carico") return <div style={{ ...sfondo, justifyContent: "center" }} />;
  if (stato.fase === "auto") return <div style={sfondo}><div style={{ fontSize: 44 }}>🔐</div><div style={{ fontSize: 18, fontWeight: 800 }}>Attivazione in corso…</div></div>;

  const riprova = async () => {
    setErrore("");
    const esito = await provaToken(tokenAuto.current || password, stato.id);
    if (esito !== true) setStato((s) => ({ ...s, motivo: esito }));
  };
  const attiva = async () => {
    const esito = await provaToken(password, stato.id);
    if (esito === true) return;
    setErrore(esito === "finestra_scaduta" ? "Questa password è scaduta. Chiedine una nuova e scrivila subito."
      : esito === "gia_usata" || esito === "token_usato" ? "Questa password è già stata usata (token già usato). Ne serve una nuova."
      : esito === "server" ? "Non riesco a contattare il server di verifica. Controlla internet e riprova."
      : esito === "firma" ? "Password non valida."
      : "Password non valida. Incollala per intero, così come l'hai ricevuta.");
  };
  const incolla = async () => { try { const t = await navigator.clipboard.readText(); if (t) { setPassword(t); setErrore(""); } } catch { setErrore("Non riesco a leggere gli appunti: incolla la password a mano nel riquadro."); } };
  const m = stato.motivo;
  const titolo = m === "scaduta" ? "Attivazione scaduta" : m === "altro_telefono" ? "App attivata su un altro telefono"
    : m === "token_usato" ? "Token già usato" : m === "server" ? "Verifica non riuscita" : "Turni Locale";
  const testo = m === "scaduta" ? `L'attivazione è scaduta il ${dataIt(stato.scade)}. Chiedi un nuovo APK o una nuova password.`
    : m === "altro_telefono" ? "Questa app è legata a un altro telefono. Per usarla qui chiedi un nuovo APK."
    : m === "token_usato" ? "Questo APK è già stato attivato su un altro telefono, quindi il suo token è già usato. Chiedi un nuovo APK a chi te l'ha dato."
    : m === "server" ? "Non riesco a contattare il server di verifica. Controlla internet e riprova."
    : m === "firma" || m === "formato" ? "Il token di questo APK non è valido. Chiedi un nuovo APK a chi te l'ha dato."
    : "Questa copia non è autorizzata. Chiedi un APK autorizzato a chi te l'ha dato, oppure scrivi qui la password che ti ha dato: vale una volta sola.";
  const btn = { padding: "12px 16px", borderRadius: 12, border: "none", fontWeight: 800, fontSize: 15, cursor: "pointer", width: "100%", maxWidth: 400 };
  const soloRiprova = m === "server" && tokenAuto.current;
  return (
    <div style={sfondo}>
      <div style={{ fontSize: 44 }}>🔐</div>
      <div style={{ fontSize: 22, fontWeight: 900 }}>{titolo}</div>
      <div style={{ fontSize: 14.5, lineHeight: 1.5, maxWidth: 400, color: "#cbd5e1" }}>{testo}</div>
      {soloRiprova && <button onClick={riprova} disabled={occupato} style={{ ...btn, background: "#38bdf8", color: "#0f172a" }}>{occupato ? "Verifica…" : "Riprova"}</button>}
      {!soloRiprova && m !== "token_usato" && m !== "firma" && m !== "formato" && (<>
        <button onClick={incolla} style={{ ...btn, background: "#334155", color: "#f1f5f9" }}>Incolla la password copiata</button>
        <textarea value={password} onChange={(e) => { setPassword(e.target.value); setErrore(""); }} placeholder="Password di attivazione" rows={3}
          style={{ width: "100%", maxWidth: 400, background: "#1e293b", color: "#f1f5f9", border: "1px solid #334155", borderRadius: 10, padding: 10, fontSize: 13, fontFamily: "monospace" }} />
        {errore && <div style={{ color: "#fca5a5", fontSize: 13.5, maxWidth: 400 }}>{errore}</div>}
        <button onClick={attiva} disabled={!password.trim() || occupato} style={{ ...btn, background: password.trim() && !occupato ? "#22c55e" : "#334155", color: "#0f172a" }}>{occupato ? "Verifica…" : "Attiva"}</button>
      </>)}
      <div style={{ fontSize: 11.5, color: "#94a3b8", maxWidth: 400, lineHeight: 1.4 }}>Alla prima attivazione l'app invia al server di verifica solo il numero casuale del token, per segnarlo come usato. Nessun dato tuo e nessun ID del telefono.</div>
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import { registerPlugin } from "@capacitor/core";
import { APP_LOCALE, IMPRONTA_PALETTO, provaRete, valutaPrivacy, leggiSigillo, salvaSigillo, leggiAccettata, accettaCondizione, annotaAvvisoPrivacy, impostaChiediAUtente, leggiRegistroRete, leggiConsensi, cancellaConsensi } from "./59-privacy-locale.js";

// Plugin nativo presente solo nell'APK «Turni Locale» (apre la disinstallazione di Android).
const Disinstalla = registerPlugin("Disinstalla");

// Verifica la privacy all'avvio. Nell'app con Supabase, se non c'e' mai stato un sigillo, non fa nulla.
export function usePrivacy() {
  const [esito, setEsito] = useState({ stato: "verifica", rete: null, motivo: null });
  const verifica = useCallback(async () => {
    const sigillo = leggiSigillo();
    if (!APP_LOCALE && !sigillo) { setEsito({ stato: "non_protetta", rete: null, motivo: null }); return; }
    setEsito((e) => ({ ...e, stato: "verifica" }));
    const rete = await provaRete();
    const r = valutaPrivacy({ locale: APP_LOCALE, rete, sigillo, impronta: IMPRONTA_PALETTO, accettata: leggiAccettata() });
    if (r.salva) salvaSigillo();
    if (r.stato === "rimossa") annotaAvvisoPrivacy("rimossa:" + r.motivo);
    setEsito({ stato: r.stato, rete, motivo: r.motivo });
  }, []);
  useEffect(() => { verifica(); }, [verifica]);
  return { ...esito, verifica };
}

// Popup che ferma l'app quando prova a collegarsi a un indirizzo nuovo o a inviare dati: decide l'utente.
function AvvisoRete() {
  const [coda, setCoda] = useState([]);
  useEffect(() => {
    impostaChiediAUtente((info) => new Promise((risolvi) => setCoda((q) => [...q, { info, risolvi }])));
    return () => impostaChiediAUtente(null);
  }, []);
  const corrente = coda[0];
  if (!corrente) return null;
  const { info, risolvi } = corrente;
  const scelta = (r) => { risolvi(r); setCoda((q) => q.slice(1)); };
  const bottone = (testo, r, pieno) => (
    <button onClick={() => scelta(r)}
      style={{ padding: "12px 16px", borderRadius: 12, border: pieno ? "none" : "2px solid #fff", background: pieno ? "#fff" : "transparent", color: pieno ? "#7c2d12" : "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
      {testo}
    </button>
  );
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(124,45,18,0.97)", color: "#fff", zIndex: 99998, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 22, textAlign: "center", gap: 14, overflowY: "auto" }}>
      <div style={{ fontSize: 44 }}>🌐</div>
      <div style={{ fontSize: 22, fontWeight: 900, textTransform: "uppercase", lineHeight: 1.2 }}>L'app vuole collegarsi a internet</div>
      <div style={{ fontSize: 17, fontWeight: 800, wordBreak: "break-all" }}>{info.host}</div>
      <div style={{ fontSize: 15, lineHeight: 1.45, maxWidth: 420 }}>
        {info.invia
          ? `Sta cercando di INVIARE dati${info.byte ? ` (circa ${info.byte > 1024 ? Math.round(info.byte / 1024) + " KB" : info.byte + " byte"})` : ""} a questo indirizzo.`
          : "Sta cercando di leggere da questo indirizzo."}
        {" "}Se non te lo aspetti, scegli «Nega».
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: 360 }}>
        {bottone("Nega", "nega", true)}
        {bottone("Consenti questa volta", "una_volta", false)}
        {bottone(`Consenti sempre per ${info.host}`, "sempre", false)}
        {bottone("Nega sempre", "mai", false)}
      </div>
    </div>
  );
}

// Avviso ROSSO a tutto schermo: il paletto e' stato tolto o modificato. Va premuto un pulsante per proseguire.
export function GuardiaPrivacy({ children }) {
  const { stato, motivo, verifica } = usePrivacy();
  const [messaggio, setMessaggio] = useState("");
  if (stato !== "rimossa") return <>{children}{APP_LOCALE && <AvvisoRete />}</>;
  const disinstalla = async () => {
    try { await Disinstalla.disinstalla(); }
    catch { setMessaggio("Per disinstallare: Impostazioni di Android → App → Turni Locale → Disinstalla."); }
  };
  const accetta = () => { accettaCondizione(motivo); verifica(); };
  return (
    <div style={{ position: "fixed", inset: 0, background: "#7f1d1d", color: "#fff", zIndex: 99999, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 22, textAlign: "center", gap: 18, overflowY: "auto" }}>
      <div style={{ fontSize: 56 }}>⚠️</div>
      <div style={{ fontSize: 27, fontWeight: 900, lineHeight: 1.15, textTransform: "uppercase", letterSpacing: 0.5 }}>
        Lo sviluppatore torna nella disponibilità dell'applicazione e può controllare i dati
      </div>
      <div style={{ fontSize: 15, lineHeight: 1.45, maxWidth: 440 }}>
        {motivo === "paletto_modificato"
          ? "La protezione della privacy di questa app è stata modificata rispetto a quando l'hai installata."
          : "Questa versione dell'app non controlla più le connessioni verso internet."}
        {" "}I tuoi dati potrebbero lasciare il telefono. Se non te lo aspettavi, disinstalla l'app e chiedi spiegazioni a chi te l'ha data.
      </div>
      {messaggio && <div style={{ fontSize: 13, background: "rgba(0,0,0,0.3)", borderRadius: 8, padding: "8px 12px", maxWidth: 440 }}>{messaggio}</div>}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
        <button onClick={disinstalla}
          style={{ padding: "14px 24px", borderRadius: 12, border: "none", background: "#fff", color: "#7f1d1d", fontWeight: 900, fontSize: 16, cursor: "pointer" }}>
          Disinstalla
        </button>
        <button onClick={accetta}
          style={{ padding: "14px 24px", borderRadius: 12, border: "2px solid #fff", background: "transparent", color: "#fff", fontWeight: 900, fontSize: 16, cursor: "pointer" }}>
          Accetta e continua
        </button>
      </div>
    </div>
  );
}

// Elenco delle ultime connessioni dell'app e degli indirizzi per cui hai deciso «sempre» o «mai».
function RegistroRete({ T }) {
  const [aperto, setAperto] = useState(false);
  const [, rinfresca] = useState(0);
  const registro = leggiRegistroRete().slice(-15).reverse();
  const consensi = Object.entries(leggiConsensi());
  return (
    <div style={{ marginTop: 10 }}>
      <button onClick={() => setAperto((v) => !v)} style={{ background: "none", border: "none", color: T.text, fontWeight: 800, fontSize: 12.5, cursor: "pointer", padding: 0 }}>
        Registro rete ({registro.length}) {aperto ? "▲" : "▼"}
      </button>
      {aperto && (
        <div style={{ marginTop: 6, fontSize: 12, color: T.sub, lineHeight: 1.5 }}>
          {registro.length === 0 && <div>Nessuna connessione ancora.</div>}
          {registro.map((r, i) => (
            <div key={i}>{new Date(r.quando).toLocaleString("it-IT")} · {r.host} · {r.metodo}{r.invia ? " (invia dati)" : ""} · {r.esito}</div>
          ))}
          {consensi.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <b style={{ color: T.text }}>Scelte salvate:</b> {consensi.map(([h, v]) => `${h}: ${v}`).join(" · ")}
              <div><button onClick={() => { cancellaConsensi(); rinfresca((n) => n + 1); }} style={{ marginTop: 4, padding: "5px 10px", borderRadius: 8, border: `1px solid ${T.border}`, background: "transparent", color: T.text, fontWeight: 700, fontSize: 11.5, cursor: "pointer" }}>Azzera le scelte</button></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Riquadro in Impostazioni: stato della privacy e come verificarla da soli.
export function StatoPrivacy({ T }) {
  const { stato, rete, verifica } = usePrivacy();
  if (!APP_LOCALE && stato === "non_protetta") return null;
  const ok = stato === "ok" || stato === "primo_avvio";
  const colore = ok ? "#22c55e" : stato === "verifica" || stato === "inconcludente" ? T.sub : "#ef4444";
  const titolo = ok ? "🔒 Dati solo su questo telefono"
    : stato === "verifica" ? "🔒 Verifica in corso…"
    : stato === "inconcludente" ? "🔒 Verifica non possibile ora (telefono offline?)"
    : stato === "accettata" ? "⚠️ Protezione tolta: l'hai accettato"
    : "⚠️ Questa versione non controlla più le connessioni";
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
      <div style={{ fontWeight: 900, fontSize: 14, color: colore }}>{titolo}</div>
      <div style={{ fontSize: 12.5, color: T.sub, marginTop: 6, lineHeight: 1.45 }}>
        Questa app tiene i tuoi dati sul telefono: non ha account né sincronizzazione. Internet funziona normalmente, ma se l'app prova a
        inviare dati o a collegarsi a un indirizzo nuovo ti ferma e ti chiede il permesso; tutto resta scritto nel registro qui sotto.
        Se qualcuno modificasse l'app per arrivare ai tuoi dati (nuovo codice Android, nuovi permessi, nuove librerie, o questo controllo),
        alla prima apertura della nuova versione vedi un avviso rosso a tutto schermo.
      </div>
      <div style={{ fontSize: 12.5, color: T.sub, marginTop: 8, lineHeight: 1.45 }}>
        <b style={{ color: T.text }}>Controllo delle connessioni:</b> {rete === "bloccata" ? "attivo ✔" : rete === "aperta" ? "non c'è più ✖" : "non determinato"}.
        Puoi verificarlo anche da Android: Impostazioni → App → «Turni Locale» → Uso dati.
      </div>
      <RegistroRete T={T} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
        <button onClick={verifica} style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${T.border}`, background: "transparent", color: T.text, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>Ripeti verifica</button>
        <span style={{ fontSize: 11, color: T.sub }}>Impronta: {IMPRONTA_PALETTO}</span>
      </div>
    </div>
  );
}

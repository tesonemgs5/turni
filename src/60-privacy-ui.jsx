import { useState, useEffect, useCallback } from "react";
import { registerPlugin } from "@capacitor/core";
import { APP_LOCALE, IMPRONTA_PALETTO, provaRete, valutaPrivacy, leggiSigillo, salvaSigillo, leggiAccettata, accettaCondizione, annotaAvvisoPrivacy } from "./59-privacy-locale.js";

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

// Avviso ROSSO a tutto schermo: il paletto e' stato tolto o modificato. Va premuto un pulsante per proseguire.
export function GuardiaPrivacy({ children }) {
  const { stato, motivo, verifica } = usePrivacy();
  const [messaggio, setMessaggio] = useState("");
  if (stato !== "rimossa") return children;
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
          : "Questa versione dell'app non limita più gli indirizzi a cui può collegarsi."}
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
    : "⚠️ Questa versione non ha più il firewall";
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
      <div style={{ fontWeight: 900, fontSize: 14, color: colore }}>{titolo}</div>
      <div style={{ fontSize: 12.5, color: T.sub, marginTop: 6, lineHeight: 1.45 }}>
        Questa app tiene i tuoi dati solo sul telefono: non ha account né sincronizzazione. Usa internet soltanto per controllare e
        scaricare i suoi aggiornamenti da GitHub (solo lettura, senza inviare niente di tuo). Nessuno, neanche chi l'ha creata, può leggere
        i tuoi turni. Se una versione futura togliesse o allargasse questi limiti, l'app te lo segnala a tutto schermo.
      </div>
      <div style={{ fontSize: 12.5, color: T.sub, marginTop: 8, lineHeight: 1.45 }}>
        <b style={{ color: T.text }}>Controllalo tu:</b> Impostazioni di Android → App → «Turni Locale» → Uso dati: deve restare minimo
        (solo il controllo degli aggiornamenti). Verifica fatta dall'app adesso: {rete === "bloccata" ? "il firewall blocca gli indirizzi non consentiti ✔" : rete === "aperta" ? "il firewall non c'è più ✖" : "non determinata"}.
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
        <button onClick={verifica} style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${T.border}`, background: "transparent", color: T.text, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>Ripeti verifica</button>
        <span style={{ fontSize: 11, color: T.sub }}>Impronta: {IMPRONTA_PALETTO}</span>
      </div>
    </div>
  );
}

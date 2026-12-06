import { useState, useEffect, useCallback } from "react";
import { APP_LOCALE, provaRete, valutaPrivacy, leggiSigillo, salvaSigillo, annotaAvvisoPrivacy, SIGILLO_BLOCCO_RETE } from "./59-privacy-locale.js";

// Verifica la privacy all'avvio. Nell'app con Supabase, se non c'e' mai stato un sigillo, non fa nulla.
export function usePrivacy() {
  const [esito, setEsito] = useState({ stato: "verifica", rete: null });
  const verifica = useCallback(async () => {
    const sigillo = leggiSigillo();
    if (!APP_LOCALE && !sigillo) { setEsito({ stato: "non_protetta", rete: null }); return; }
    setEsito((e) => ({ ...e, stato: "verifica" }));
    const rete = await provaRete();
    const r = valutaPrivacy({ locale: APP_LOCALE, rete, sigillo });
    if (r.salva) salvaSigillo();
    if (r.stato === "rimossa") annotaAvvisoPrivacy("rimossa");
    setEsito({ stato: r.stato, rete });
  }, []);
  useEffect(() => { verifica(); }, [verifica]);
  return { ...esito, verifica };
}

// Avviso a tutto schermo per chi usa l'app quando il blocco della rete e' stato tolto.
export function GuardiaPrivacy({ children }) {
  const { stato } = usePrivacy();
  const [visto, setVisto] = useState(false);
  if (stato === "rimossa" && !visto) {
    return (
      <div style={{ position: "fixed", inset: 0, background: "#450a0a", color: "#fff", zIndex: 99999, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", gap: 16 }}>
        <div style={{ fontSize: 44 }}>⚠️</div>
        <div style={{ fontSize: 20, fontWeight: 900 }}>La protezione della privacy è stata tolta</div>
        <div style={{ fontSize: 15, lineHeight: 1.45, maxWidth: 420 }}>
          Questa versione dell'app non blocca più l'accesso a internet. I tuoi dati potrebbero lasciare il telefono.
          Se non te lo aspettavi, non usare questa versione e chiedi spiegazioni a chi te l'ha data.
        </div>
        <button onClick={() => setVisto(true)}
          style={{ marginTop: 8, padding: "12px 22px", borderRadius: 12, border: "none", background: "#fff", color: "#450a0a", fontWeight: 900, fontSize: 15, cursor: "pointer" }}>
          Ho capito, continuo
        </button>
      </div>
    );
  }
  return children;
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
    : stato === "rimossa" ? "⚠️ Protezione tolta: questa versione può usare internet"
    : "⚠️ Questa versione può usare internet";
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
      <div style={{ fontWeight: 900, fontSize: 14, color: colore }}>{titolo}</div>
      <div style={{ fontSize: 12.5, color: T.sub, marginTop: 6, lineHeight: 1.45 }}>
        Questa app non invia nulla fuori dal telefono: non ha il permesso di usare internet e non ha account né sincronizzazione.
        Nessuno, neanche chi l'ha creata, può leggere i tuoi turni. Se una versione futura togliesse questo blocco, l'app te lo segnala a tutto schermo.
      </div>
      <div style={{ fontSize: 12.5, color: T.sub, marginTop: 8, lineHeight: 1.45 }}>
        <b style={{ color: T.text }}>Controllalo tu:</b> Impostazioni di Android → App → «Turni Locale» → Uso dati: deve restare sempre a 0.
        Qui sotto la verifica fatta dall'app adesso: {rete === "bloccata" ? "il sistema blocca la rete ✔" : rete === "aperta" ? "il sistema consente internet ✖" : "non determinata"}.
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
        <button onClick={verifica} style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${T.border}`, background: "transparent", color: T.text, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>Ripeti verifica</button>
        <span style={{ fontSize: 11, color: T.sub }}>Sigillo: {SIGILLO_BLOCCO_RETE}</span>
      </div>
    </div>
  );
}

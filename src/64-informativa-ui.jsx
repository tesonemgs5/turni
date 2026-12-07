import { useState } from "react";
import { APP_LOCALE } from "./59-privacy-locale.js";
import { sezioniInformativa, VERSIONE_INFORMATIVA, CHIAVE_INFORMATIVA_LETTA } from "./63-informativa.js";

const letta = () => { try { return localStorage.getItem(CHIAVE_INFORMATIVA_LETTA) === VERSIONE_INFORMATIVA; } catch { return false; } };

function Testo({ colore, titoli }) {
  return sezioniInformativa().map((s) => (
    <div key={s.titolo} style={{ marginBottom: 12 }}>
      <div style={{ fontWeight: 800, fontSize: 14, color: titoli }}>{s.titolo}</div>
      <div style={{ fontSize: 13.5, lineHeight: 1.5, color: colore }}>{s.testo}</div>
    </div>
  ));
}

// Prima di tutto (anche prima dell'attivazione): informativa da leggere. Si ripropone se la versione cambia.
export function GateInformativa({ children }) {
  const [ok, setOk] = useState(letta);
  if (!APP_LOCALE || ok) return children;
  const conferma = () => {
    try { localStorage.setItem(CHIAVE_INFORMATIVA_LETTA, VERSIONE_INFORMATIVA); } catch { /* ignora */ }
    setOk(true);
  };
  return (
    <div style={{ position: "fixed", inset: 0, background: "#0f172a", color: "#f1f5f9", zIndex: 99995, display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "18px 20px 8px", fontSize: 20, fontWeight: 900 }}>🔒 Informativa sulla privacy</div>
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 20px 12px" }}>
        <Testo colore="#cbd5e1" titoli="#f1f5f9" />
      </div>
      <div style={{ padding: "10px 20px 22px" }}>
        <button onClick={conferma} style={{ width: "100%", padding: "14px 16px", borderRadius: 12, border: "none", background: "#22c55e", color: "#0f172a", fontWeight: 900, fontSize: 16, cursor: "pointer" }}>
          Ho letto e capito
        </button>
      </div>
    </div>
  );
}

// In Impostazioni: l'informativa si puo' rileggere quando vuoi.
export function InformativaPrivacy({ T }) {
  const [aperta, setAperta] = useState(false);
  if (!APP_LOCALE) return null;
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "12px 16px", marginBottom: 14 }}>
      <button onClick={() => setAperta((v) => !v)} style={{ background: "none", border: "none", padding: 0, color: T.text, fontWeight: 900, fontSize: 14, cursor: "pointer", width: "100%", textAlign: "left" }}>
        📄 Informativa privacy e avvertenze {aperta ? "▲" : "▼"}
      </button>
      {aperta && <div style={{ marginTop: 10 }}><Testo colore={T.sub} titoli={T.text} /></div>}
    </div>
  );
}

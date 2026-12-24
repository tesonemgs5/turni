// Modelli con lo stesso titolo: in elenco il titolo compare una sola volta; toccandolo si scelgono gli orari.
// I modelli restano distinti (identità: nome + durata + orari).
import { useState, Fragment } from "react";

const titoloDi = (m) => String((m && (m.titolo || m.label)) || "").trim().toUpperCase();

export function PerTitolo({ modelli, renderRiga, T, attivo = true }) {
  const [aperti, setAperti] = useState(() => new Set());
  const gruppi = new Map();
  modelli.forEach((m) => {
    const k = (attivo && titoloDi(m)) || "id:" + m.id;
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(m);
  });
  const riga = (m) => renderRiga(m, modelli.indexOf(m), modelli);
  return [...gruppi].map(([k, lista]) => {
    if (lista.length === 1) return <Fragment key={k}>{riga(lista[0])}</Fragment>;
    const aperto = aperti.has(k);
    return (
      <Fragment key={k}>
        <div onClick={() => setAperti((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
          style={{ display: "flex", justifyContent: "space-between", flexBasis: "100%", width: "100%", boxSizing: "border-box",
            padding: "13px 14px", cursor: "pointer", color: T.text, borderBottom: `1px solid ${T.border}` }}>
          <b style={{ fontSize: 15 }}>{lista[0].titolo || lista[0].label}</b>
          <span style={{ fontSize: 12, color: T.sub, fontWeight: 700 }}>{lista.length} orari {aperto ? "▼" : "▶"}</span>
        </div>
        {aperto && lista.map(riga)}
      </Fragment>
    );
  });
}

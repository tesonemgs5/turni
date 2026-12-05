import { useState, useMemo } from "react";
import { riposiPIDaUsare } from "./43-collegamenti-pi.js";

const fmt = (dk) => { const [y, m, d] = String(dk).split("-"); return `${d}/${m}/${y}`; };

// Striscia in alto nel calendario: riposi per Piano Incentivante (domeniche) ancora da usare,
// dal piu' vicino alla scadenza (2 mesi dopo la domenica). Non compare se non ce ne sono.
export function RiepilogoRiposiPI({ calcola, store }) {
  const [aperto, setAperto] = useState(false);
  const lista = useMemo(() => {
    try { return riposiPIDaUsare(calcola().perOccorrenza); } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);
  if (lista.length === 0) return null;
  const primo = lista[0];
  const urgente = primo.giorniRimasti !== null && primo.giorniRimasti <= 30;
  const giorni = (n) => `${n} ${n === 1 ? "giorno" : "giorni"}`;
  return (
    <div style={{ background: urgente ? "#b45309" : "#475569", color: "#fff", padding: "6px 10px", fontSize: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ flex: 1, fontWeight: 800, lineHeight: 1.3 }}>
          {urgente ? "⚠️" : "⏳"} {lista.length === 1 ? "1 riposo PI da usare" : `${lista.length} riposi PI da usare`}
          {` · il primo scade il ${fmt(primo.scade)}`}{primo.giorniRimasti !== null ? ` (${giorni(primo.giorniRimasti)})` : ""}
        </span>
        <button type="button" onClick={() => setAperto((v) => !v)}
          style={{ background: "rgba(255,255,255,0.18)", color: "#fff", border: "none", borderRadius: 6, padding: "4px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
          {aperto ? "Nascondi" : "Dettagli"}
        </button>
      </div>
      {aperto && (
        <div style={{ marginTop: 6, background: "#fff", color: "#000", borderRadius: 8, padding: "8px 10px", maxHeight: 180, overflowY: "auto" }}>
          {lista.map((x) => (
            <div key={x.dateKey} style={{ padding: "2px 0" }}>
              Domenica {fmt(x.dateKey)} → usare entro il <b>{fmt(x.scade)}</b>
              {x.giorniRimasti !== null ? ` · ${x.giorniRimasti === 0 ? "scade oggi" : `mancano ${giorni(x.giorniRimasti)}`}` : ""}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

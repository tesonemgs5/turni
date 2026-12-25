import { useState, useMemo } from "react";
import { riposiPIDaUsare, riposiPIPersi } from "./43-collegamenti-pi.js";

const fmt = (dk) => { const [y, m, d] = String(dk).split("-"); return `${d}/${m}/${y}`; };
const giorni = (n) => `${n} ${n === 1 ? "giorno" : "giorni"}`;

// Pulsante "P" accanto alla matita: apre un popup con i riposi per Piano Incentivante (domeniche)
// ancora da usare (dal piu' vicino alla scadenza, 2 mesi dopo la domenica) e quelli gia' persi.
export function PulsanteRiposiPI({ calcola, store, dark }) {
  const [aperto, setAperto] = useState(false);
  const { daUsare, persi } = useMemo(() => {
    try { const r = calcola().perOccorrenza; return { daUsare: riposiPIDaUsare(r), persi: riposiPIPersi(r) }; }
    catch { return { daUsare: [], persi: [] }; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);
  const urgente = daUsare.some((x) => x.giorniRimasti !== null && x.giorniRimasti <= 21); // 3 settimane
  const fg = dark ? "#f1f5f9" : "#0f172a";
  return (
    <>
      <button onClick={() => setAperto(true)} title="Riposi Piano Incentivante da usare"
        style={{ background: urgente ? "#f59e0b" : (dark ? "#1e293b" : "#f1f5f9"), border: `1.5px solid ${urgente ? "#f59e0b" : (dark ? "#334155" : "#e2e8f0")}`,
          borderRadius: 20, padding: "2px 10px", cursor: "pointer", flexShrink: 0 }}>
        <span style={{ color: urgente ? "#0f172a" : fg, fontSize: 11, fontWeight: 800 }}>P</span>
      </button>
      {aperto && (
        <div onClick={() => setAperto(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: dark ? "#0f172a" : "#fff", color: fg, borderRadius: 14, padding: "14px 16px", width: "100%", maxWidth: 420, maxHeight: "80vh", overflowY: "auto", fontSize: 14 }}>
            <div style={{ fontWeight: 900, fontSize: 15, marginBottom: 8 }}>Riposi Piano Incentivante</div>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>Da usare ({daUsare.length})</div>
            {daUsare.length === 0 && <div style={{ opacity: 0.7, marginBottom: 6 }}>Nessun riposo da usare.</div>}
            {daUsare.map((x) => {
              const forte = x.giorniRimasti !== null && x.giorniRimasti <= 30;
              return (
                <div key={x.dateKey} style={{ padding: "3px 0", fontWeight: forte ? 800 : 500 }}>
                  {forte ? "⚠️" : "⏳"} Domenica {fmt(x.dateKey)} → entro il {fmt(x.scade)}
                  {x.giorniRimasti !== null ? ` · ${x.giorniRimasti === 0 ? "scade oggi" : `mancano ${giorni(x.giorniRimasti)}`}` : ""}
                </div>
              );
            })}
            {persi.length > 0 && (
              <>
                <div style={{ fontWeight: 800, margin: "10px 0 4px" }}>Persi ({persi.length})</div>
                {persi.map((x) => (
                  <div key={x.dateKey} style={{ padding: "3px 0", opacity: 0.8 }}>❌ Domenica {fmt(x.dateKey)} → scaduto il {fmt(x.scade)}</div>
                ))}
              </>
            )}
            <button onClick={() => setAperto(false)}
              style={{ marginTop: 12, width: "100%", padding: 10, borderRadius: 10, border: "none", background: dark ? "#e2e8f0" : "#0f172a", color: dark ? "#0f172a" : "#fff", fontWeight: 800, cursor: "pointer" }}>
              Chiudi
            </button>
          </div>
        </div>
      )}
    </>
  );
}

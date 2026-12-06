import { useState } from "react";
import { assegnaModelliAFascia, quotaOrariaViabilita } from "./57-viabilita-ticket.js";

const euro = (n) => `€ ${(Number(n) || 0).toFixed(2).replace(".", ",")}`;
const nomeModello = (m) => (m.label || m.titolo || "Senza nome") + (m.inizio && m.fine ? ` ${m.inizio}-${m.fine}` : m.tempo && m.tempo !== "personalizzato" ? ` ${m.tempo}` : "");

function Riga({ T, a, b, forte, colore }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "2px 0" }}>
      <span style={{ fontSize: 12, color: T.sub }}>{a}</span>
      <span style={{ fontSize: forte ? 16 : 13, fontWeight: forte ? 900 : 700, color: colore || T.text }}>{b}</span>
    </div>
  );
}

function NomeReport({ T, r, onRename, accent }) {
  const [modifica, setModifica] = useState(false);
  const [nome, setNome] = useState(r.label);
  return modifica ? (
    <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
      <input value={nome} onChange={(e) => setNome(e.target.value)}
        style={{ flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 8px", color: T.text, fontSize: 14 }} />
      <button onClick={() => { onRename(nome.trim() || r.label); setModifica(false); }}
        style={{ padding: "6px 12px", borderRadius: 8, border: "none", background: accent, color: "#fff", fontWeight: 800, cursor: "pointer" }}>OK</button>
    </div>
  ) : (
    <div style={{ marginBottom: 8 }}>
      <span onClick={() => { setNome(r.label); setModifica(true); }} style={{ fontSize: 12, color: accent, cursor: "pointer", textDecoration: "underline" }}>Rinomina «{r.label}»</span>
    </div>
  );
}

// Report «Viabilità»: fasce con importo massimo e modelli. Importi e modelli li scegli tu.
export function ViabilitaReportCard({ T, r, cfg, data, modelli, modelliOrdinati, accent, onRename, onUpdateCfg }) {
  const [aperta, setAperta] = useState(null); // id fascia con l'elenco modelli aperto
  const fasce = cfg.fasceViabilita || [];
  const salva = (nuove) => onUpdateCfg({ ...cfg, tipoReport: "viabilita", fasceViabilita: nuove });
  const lista = (modelliOrdinati && modelliOrdinati.length ? modelliOrdinati : modelli) || [];
  const calcFascia = (id) => (data.fasce || []).find((x) => x.id === id) || { giorni: 0, ore: 0, scalato: 0, totale: 0 };
  const idNuovo = () => "f" + Math.random().toString(36).slice(2, 9);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <NomeReport T={T} r={r} onRename={onRename} accent={accent} />
      <div style={{ fontSize: 11, color: T.sub }}>
        Importo massimo per modello. Per ogni ora, anche solo iniziata, di minuti presi rispetto al modello si toglie importo ÷ 6,25.
      </div>
      {fasce.map((f) => {
        const c = calcFascia(f.id);
        const quota = quotaOrariaViabilita(f.importo);
        const scelti = new Set(f.modelli || []);
        return (
          <div key={f.id} style={{ background: T.surface, borderRadius: 10, padding: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 13, color: T.sub }}>€</span>
              <input type="number" step="0.01" value={f.importo ?? ""} placeholder="importo"
                onChange={(e) => salva(fasce.map((x) => x.id === f.id ? { ...x, importo: e.target.value } : x))}
                style={{ width: 80, background: T.s2, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 8px", color: T.text, fontSize: 15, fontWeight: 800, textAlign: "right" }} />
              <span style={{ fontSize: 11, color: T.sub, flex: 1 }}>{quota > 0 ? `-${euro(quota)} per ogni ora (anche iniziata) presa` : ""}</span>
              <button onClick={() => salva(fasce.filter((x) => x.id !== f.id))}
                style={{ background: "none", border: "none", color: "#ef4444", fontSize: 18, cursor: "pointer", fontWeight: 700 }}>×</button>
            </div>
            <button onClick={() => setAperta(aperta === f.id ? null : f.id)}
              style={{ marginTop: 8, width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.s2, color: T.text, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
              📋 Modelli di questa fascia ({scelti.size}) {aperta === f.id ? "▲" : "▼"}
            </button>
            {aperta === f.id && (
              <div style={{ marginTop: 6, maxHeight: 240, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
                {lista.map((m) => {
                  const on = scelti.has(m.id);
                  return (
                    <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 4px", fontSize: 13, color: T.text, cursor: "pointer" }}>
                      <input type="checkbox" checked={on}
                        onChange={() => salva(assegnaModelliAFascia(fasce, f.id, on ? [...scelti].filter((id) => id !== m.id) : [...scelti, m.id]))} />
                      {nomeModello(m)}
                    </label>
                  );
                })}
                {lista.length === 0 && <div style={{ fontSize: 12, color: T.sub }}>Nessun modello disponibile.</div>}
              </div>
            )}
            <div style={{ marginTop: 8, borderTop: `1px solid ${T.border}`, paddingTop: 6 }}>
              <Riga T={T} a="Turni" b={c.giorni} />
              {c.scalato > 0 && <Riga T={T} a={`Scalato (${c.ore} ${c.ore === 1 ? "ora" : "ore"})`} b={`-${euro(c.scalato)}`} colore="#dc2626" />}
              <Riga T={T} a="Totale fascia" b={euro(c.totale)} forte colore="#22c55e" />
            </div>
          </div>
        );
      })}
      <button onClick={() => salva([...fasce, { id: idNuovo(), importo: "", modelli: [] }])}
        style={{ padding: "9px 0", borderRadius: 10, border: `1px dashed ${T.border}`, background: "transparent", color: accent, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
        + Aggiungi fascia di importo
      </button>
      <div style={{ background: T.surface, borderRadius: 10, padding: "10px 12px" }}>
        <Riga T={T} a="Turni con viabilità" b={data.giorni || 0} />
        {data.scalato > 0 && <Riga T={T} a="Scalato totale" b={`-${euro(data.scalato)}`} colore="#dc2626" />}
        <Riga T={T} a="Totale periodo" b={euro(data.totale)} forte colore="#22c55e" />
      </div>
    </div>
  );
}

// Report «Ticket»: i modelli si scelgono con «Filtra modelli». Spetta da 6h01 lavorate in un giorno.
export function TicketReportCard({ T, r, cfg, data, accent, onRename, onUpdateCfg }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <NomeReport T={T} r={r} onRename={onRename} accent={accent} />
      <div style={{ fontSize: 11, color: T.sub }}>
        Un ticket per ogni giorno con più di 6 ore lavorate (da 6h01, sommando i turni del giorno). Con 6h00 o meno non spetta.
      </div>
      <div style={{ background: T.surface, borderRadius: 10, padding: "10px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: T.text, flex: 1 }}>Valore ticket</span>
          <span style={{ fontSize: 13, color: T.sub }}>€</span>
          <input type="number" step="0.01" value={cfg.valoreTicket ?? ""} placeholder={String(data.valore || "")}
            onChange={(e) => onUpdateCfg({ ...cfg, tipoReport: "ticket", valoreTicket: e.target.value })}
            style={{ width: 80, background: T.s2, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 8px", color: T.text, fontSize: 15, fontWeight: 800, textAlign: "right" }} />
        </div>
        <Riga T={T} a="Ticket maturati" b={data.giorni || 0} />
        <Riga T={T} a="Totale periodo" b={euro(data.totale)} forte colore="#22c55e" />
      </div>
    </div>
  );
}

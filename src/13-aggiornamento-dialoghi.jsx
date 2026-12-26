// Le due finestre dell'aggiornamento, identiche a quelle di DartPDF (Material, tema chiaro):
//  1) "La versione #N e' disponibile (hai la #M). Cosa cambia: ... Aggiornamento: patch, circa N MB"
//     con Piu' tardi / Salta questa versione / Aggiorna ora;
//  2) "Download dell'aggiornamento": intestazione, stato, elenco dei pezzi (spunta blu = fatto,
//     rotella = in corso, cerchio vuoto = da fare, con i MB), barra e Annulla.
import { formatoMb } from "./36-aggiornamento-piano.js"

const C = { sfondo: "#EAE9F2", testo: "#1C1B20", icona: "#44464F", primario: "#505A94", traccia: "#DDDDF2", dim: "rgba(0,0,0,0.5)", blu: "#2196F3", grigio: "#9E9E9E" }
const FONT = "Roboto, 'Segoe UI', system-ui, sans-serif"
const bTesto = { background: "none", border: "none", color: C.primario, fontSize: 16, fontWeight: 500, padding: "10px 12px", cursor: "pointer", fontFamily: FONT }
const bPieno = { background: C.primario, border: "none", color: "#fff", fontSize: 16, fontWeight: 500, padding: "12px 24px", borderRadius: 100, cursor: "pointer", fontFamily: FONT }

const ANIMAZIONI = "@keyframes agg-ruota{to{transform:rotate(360deg)}}@keyframes agg-scorri{0%{left:-40%}100%{left:100%}}"

function Scheda({ children }) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: C.dim, display: "flex",
      alignItems: "center", justifyContent: "center", padding: "0 28px", boxSizing: "border-box" }}>
      <style>{ANIMAZIONI}</style>
      <div style={{ background: C.sfondo, color: C.testo, borderRadius: 28, padding: 24, width: "100%",
        maxWidth: 560, boxSizing: "border-box", fontFamily: FONT, maxHeight: "86vh", overflowY: "auto",
        boxShadow: "0 6px 24px rgba(0,0,0,0.25)" }}>
        {children}
      </div>
    </div>
  )
}

function IconaAggiorna() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill={C.icona} aria-hidden="true">
      <path d="M12 16.5l4-4h-3v-9h-2v9H8l4 4zm9-13h-6v1.99h6v14.03H3V5.49h6V3.5H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2v-14c0-1.11-.9-2-2-2z" />
    </svg>
  )
}

export function DialogoDisponibile({ info, onPiuTardi, onSalta, onAggiorna }) {
  const nuova = info.build ? `#${info.build}` : info.versione
  const mia = info.buildInstallata ? ` (hai la #${info.buildInstallata})` : ""
  const note = info.note && info.note.length ? info.note.join("\n") : "- Miglioramenti e correzioni"
  const testo = `La versione ${nuova} è disponibile${mia}.\n\nCosa cambia:\n${note}\n${info.rigaTipo || ""}`.trim()
  return (
    <Scheda>
      <div style={{ textAlign: "center", marginBottom: 16 }}><IconaAggiorna /></div>
      <div style={{ fontSize: 16, lineHeight: "24px", whiteSpace: "pre-wrap" }}>{testo}</div>
      {info.passi && info.passi.length ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Da scaricare</div>
          {info.passi.map((p, i) => (
            <div key={p.asset + i} style={{ display: "flex", gap: 12, padding: "3px 0", fontSize: 16 }}>
              <div style={{ flex: 1 }}>{p.etichetta}</div>
              <div>{formatoMb(p.size)} MB</div>
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, marginTop: 28 }}>
        <button style={bTesto} onClick={onPiuTardi}>Più tardi</button>
        <button style={bTesto} onClick={onSalta}>Salta questa versione</button>
        <button style={bPieno} onClick={onAggiorna}>Aggiorna ora</button>
      </div>
    </Scheda>
  )
}

// L'installazione consegnata ad Android non e' andata a buon fine: la cache e' gia' stata svuotata,
// "Scarica di nuovo" riparte da zero.
export function DialogoInstallazioneFallita({ target, fallimenti, onRiprova, onChiudi }) {
  const volte = fallimenti > 1 ? ` (tentativo ${fallimenti})` : ""
  return (
    <Scheda>
      <div style={{ textAlign: "center", marginBottom: 16 }}><IconaAggiorna /></div>
      <div style={{ fontSize: 16, lineHeight: "24px", whiteSpace: "pre-wrap" }}>
        {`L'aggiornamento alla #${target} non si è installato${volte}.\n\nHo già svuotato la cache dell'aggiornamento: puoi scaricarlo di nuovo da zero.`}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, marginTop: 28 }}>
        <button style={bTesto} onClick={onChiudi}>Chiudi</button>
        <button style={bPieno} onClick={onRiprova}>Scarica di nuovo</button>
      </div>
    </Scheda>
  )
}

function Barra({ frazione }) {
  const fissa = typeof frazione === "number"
  return (
    <div style={{ position: "relative", height: 4, borderRadius: 2, background: C.traccia, overflow: "hidden" }}>
      {fissa
        ? <div style={{ height: "100%", width: `${Math.max(0, Math.min(1, frazione)) * 100}%`, background: C.primario, transition: "width .15s linear" }} />
        : <div style={{ position: "absolute", top: 0, bottom: 0, width: "40%", background: C.primario, animation: "agg-scorri 1.2s linear infinite" }} />}
    </div>
  )
}

function etichettaStato(s) {
  if (s.fase === "errore") return `Aggiornamento non riuscito: ${s.errore || "errore"}`
  if (s.fase === "installatore") return "Aggiornamento scaricato. Apertura del programma di installazione…"
  if (s.fase === "applico") return "Applico l’aggiornamento…"
  if (s.fase === "scarico" && typeof s.frazione === "number") return `Download… ${Math.round(s.frazione * 100)}%`
  return s.dettaglio ? `Preparazione… ${s.dettaglio}` : "Preparazione…"
}

// Il download NON blocca l'app: riquadro piccolo sopra la barra in basso, il resto resta toccabile.
export function DialogoDownload({ stato, onAnnulla, onChiudi, onRiprova }) {
  const s = stato || {}
  const errore = s.fase === "errore"
  const finito = s.fase === "installatore"
  const indeterminata = s.fase === "applico" || s.fase === "preparazione" || finito
  return (
    <div role="status" style={{ position: "fixed", left: 8, right: 8, bottom: "calc(env(safe-area-inset-bottom, 0px) + 64px)", zIndex: 9999,
      margin: "0 auto", maxWidth: 560, boxSizing: "border-box", padding: "10px 14px", borderRadius: 16,
      background: C.sfondo, color: C.testo, fontFamily: FONT, boxShadow: "0 4px 18px rgba(0,0,0,0.35)" }}>
      <style>{ANIMAZIONI}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: "18px" }}>
          {s.intestazione ? <div style={{ fontWeight: 700 }}>{s.intestazione}</div> : null}
          <div>{etichettaStato(s)}</div>
        </div>
        {errore ? <button style={bTesto} onClick={onRiprova}>Riprova</button> : null}
        {errore || finito
          ? <button style={bTesto} onClick={onChiudi}>Chiudi</button>
          : <button style={bTesto} onClick={onAnnulla}>Annulla</button>}
      </div>
      {errore ? null : <div style={{ marginTop: 6 }}><Barra frazione={indeterminata ? null : s.frazione} /></div>}
    </div>
  )
}

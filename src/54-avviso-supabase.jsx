import { useState, useEffect, useRef } from "react";
import { traccia } from "./51-scatola-nera.js";
import {
  sondaSupabase, sondaSupabaseConRiprove, motivoSonda, avviaWorkflow, attendiRipresa, leggiTokenGh, salvaTokenGh, urlDashboard,
  supabaseAttivoInApp, WORKFLOW_ANTIPAUSA, WORKFLOW_RIATTIVA, REPO_GITHUB,
} from "./53-riattiva-supabase.js";

// ── I DUE PULSANTI MANUALI (popup e Impostazioni) ───────────────────────
//  1) Anti-pausa GitHub: fa partire a mano il workflow «Anti-pausa Supabase».
//  2) Riattiva Supabase: fa partire il workflow «Riattiva Supabase» (ripristino diretto del progetto in pausa).
// Dopo ciascuno si controlla ogni 15 s finche' Supabase torna a rispondere.
export function PulsantiAntipausa({ T, onRipreso, chiudiDopo }) {
  const [fase, setFase] = useState("idle"); // idle | invio | attesa | ok | errore
  const [messaggio, setMessaggio] = useState("");
  const [bozzaToken, setBozzaToken] = useState("");
  const [haToken, setHaToken] = useState(() => !!leggiTokenGh());
  const fermo = useRef(false);
  useEffect(() => { fermo.current = false; return () => { fermo.current = true; }; }, []);

  async function lancia(workflow, etichetta) {
    setMessaggio("");
    if (!haToken) {
      if (!bozzaToken.trim()) { setFase("errore"); setMessaggio("Incolla prima il token GitHub (solo la prima volta)."); return; }
      salvaTokenGh(bozzaToken); setHaToken(true); setBozzaToken("");
    }
    setFase("invio");
    traccia("Connessione", `Pulsante manuale: ${etichetta}`);
    const r = await avviaWorkflow(workflow);
    if (!r.ok) {
      setFase("errore");
      window.alert(`⚠️ ${etichetta} NON partito (${r.motivo}).`);
      if (["token-non-valido", "token-senza-permesso", "manca-token"].includes(r.motivo)) {
        salvaTokenGh(""); setHaToken(false);
        setMessaggio(r.motivo === "token-senza-permesso"
          ? "Il token non ha il permesso «Actions: Read and write» su questo repository, oppure il workflow non esiste ancora su GitHub."
          : "Token GitHub non valido o scaduto. Incolla un token nuovo.");
      } else setMessaggio("Impossibile contattare GitHub (" + r.motivo + "). Riprova, oppure usa «Apri dashboard Supabase».");
      return;
    }
    setFase("attesa"); setMessaggio(`${etichetta}: avviato. Attendo Supabase (di solito 2-5 minuti)…`);
    const tornato = await attendiRipresa({
      siFerma: () => fermo.current,
      alGiro: (sec) => setMessaggio(`${etichetta}: attendo Supabase… ${sec}s`),
    });
    if (fermo.current) return;
    if (tornato) {
      setFase("ok"); setMessaggio("✅ Supabase è di nuovo online.");
      if (onRipreso) onRipreso();
      if (chiudiDopo) setTimeout(chiudiDopo, 1800);
    } else {
      setFase("errore");
      window.alert("⚠️ Supabase non risponde ancora. Controlla il dashboard: potrebbe servire «Resume project» a mano.");
      setMessaggio("Supabase non risponde ancora. Controlla il dashboard (potrebbe servire «Resume project» a mano).");
    }
  }

  async function riprova() {
    traccia("Connessione", "Riprova manuale Supabase");
    setMessaggio("Controllo…");
    const s = await sondaSupabase();
    if (s.vivo) { setFase("ok"); setMessaggio("✅ Supabase risponde."); if (onRipreso) onRipreso(); if (chiudiDopo) setTimeout(chiudiDopo, 1200); }
    else setMessaggio(`Ancora nessuna risposta (${motivoSonda(s)}).`);
  }

  const occupato = fase === "invio" || fase === "attesa";
  const b = { padding: "12px", borderRadius: 12, border: "none", fontWeight: 800, cursor: "pointer", width: "100%", fontSize: 13, boxSizing: "border-box" };
  const contorno = { ...b, background: "transparent", border: `1px solid ${T.border}`, color: T.text };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {!haToken && !occupato && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <input value={bozzaToken} onChange={e => setBozzaToken(e.target.value)} placeholder="Token GitHub (solo la prima volta)" autoComplete="off"
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${T.border}`, background: T.surface, color: T.text, fontSize: 13 }} />
          <div style={{ fontSize: 10.5, color: T.sub }}>Permesso richiesto: «Actions: Read and write» solo su {REPO_GITHUB}. Resta su questo dispositivo.</div>
        </div>
      )}
      {messaggio && <div style={{ fontSize: 12, color: fase === "errore" ? "#ef4444" : fase === "ok" ? "#10b981" : T.text }}>{messaggio}</div>}
      <button disabled={occupato} onClick={() => lancia(WORKFLOW_ANTIPAUSA, "Anti-pausa GitHub")} style={{ ...b, background: "#f59e0b", color: "#000", opacity: occupato ? 0.6 : 1 }}>
        {occupato ? "⏳ In corso…" : "1️⃣ Anti-pausa GitHub (ping + ripristino)"}
      </button>
      <button disabled={occupato} onClick={() => lancia(WORKFLOW_RIATTIVA, "Riattiva Supabase")} style={{ ...b, background: "#10b981", color: "#000", opacity: occupato ? 0.6 : 1 }}>
        {occupato ? "⏳ In corso…" : "2️⃣ Riattiva Supabase (ripristina progetto)"}
      </button>
      <button disabled={occupato} onClick={riprova} style={contorno}>Riprova adesso</button>
      <a href={urlDashboard()} target="_blank" rel="noreferrer" style={{ ...contorno, display: "block", textAlign: "center", textDecoration: "none", color: "#38bdf8" }}>Apri dashboard Supabase</a>
    </div>
  );
}

// ── Popup «Supabase non risponde» ─────────────────────────────────
// Controlla Supabase poco dopo l'avvio, quando torna la rete, quando l'app torna in primo piano e ogni 30 minuti.
// Se online e non risponde davvero: ALLARME nel Log + popup (una volta per episodio). Mai bloccante: l'app resta in locale.
const INTERVALLO_CONTROLLO_MS = 30 * 60 * 1000;
export function AvvisoSupabase({ T, apriTick }) {
  const [aperto, setAperto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const giaMostrato = useRef(false);
  const inCorso = useRef(false);
  useEffect(() => { if (apriTick) setAperto(true); }, [apriTick]);

  useEffect(() => {
    if (!supabaseAttivoInApp()) return undefined;
    let vivo = true;
    async function controlla() {
      if (!vivo || inCorso.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      inCorso.current = true;
      try {
        // 3 tentativi distanziati: l'avviso compare solo per un errore reale, non per la rete ancora in avvio.
        const s = await sondaSupabaseConRiprove({ siFerma: () => !vivo });
        if (!vivo || s.annullato) return;
        if (s.vivo) { giaMostrato.current = false; return; }
        if (giaMostrato.current) return;
        giaMostrato.current = true;
        const m = motivoSonda(s);
        traccia("ALLARME Supabase", `Supabase non risponde dopo ${s.tentativi} tentativi (${m}); probabile pausa per inattività. L'app continua in locale`);
        setMotivo(`${m}, dopo ${s.tentativi} tentativi`);
        setAperto(true);
      } finally { inCorso.current = false; }
    }
    const primo = setTimeout(controlla, 6000);
    const ciclo = setInterval(controlla, INTERVALLO_CONTROLLO_MS);
    const alVisibile = () => { if (document.visibilityState === "visible") controlla(); };
    document.addEventListener("visibilitychange", alVisibile);
    window.addEventListener("online", controlla);
    return () => { vivo = false; clearTimeout(primo); clearInterval(ciclo); document.removeEventListener("visibilitychange", alVisibile); window.removeEventListener("online", controlla); };
  }, []);

  if (!aperto) return null;
  return (
    <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 18, padding: 18, maxWidth: 380, width: "100%", maxHeight: "92vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, color: T.text }}>
        <div style={{ fontSize: 17, fontWeight: 900 }}>⚠️ Supabase non risponde</div>
        <div style={{ fontSize: 12.5, color: T.sub, lineHeight: 1.45 }}>
          {motivo && <div style={{ marginBottom: 6 }}>Errore rilevato: <b>{motivo}</b>.</div>}
          Probabilmente il progetto è in <b>pausa per inattività</b> (piano gratuito). I tuoi turni sono al sicuro: l'app continua a funzionare in locale e il backup riprende appena Supabase torna online.
        </div>
        <PulsantiAntipausa T={T} onRipreso={() => { giaMostrato.current = false; }} chiudiDopo={() => setAperto(false)} />
        <button onClick={() => setAperto(false)} style={{ padding: 12, borderRadius: 12, border: "none", background: "transparent", color: T.sub, fontWeight: 600, cursor: "pointer" }}>Chiudi</button>
      </div>
    </div>
  );
}

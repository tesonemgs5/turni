// ═══════════════════════════════════════════════════════════════
// 53-riattiva-supabase.js — anti-pausa MANUALE e riattivazione di Supabase.
// REGOLA 1 resta valida: l'app funziona in locale anche con Supabase in pausa. Questo modulo serve solo
// a (1) accorgersi che Supabase non risponde e (2) riattivarlo con un clic.
// Il piano gratuito mette in pausa il progetto dopo ~7 giorni con poca attivita'. Il token personale Supabase
// (sbp_...) NON sta mai nell'app: e' il segreto SUPABASE_ACCESS_TOKEN del repository GitHub.
// L'app fa partire i workflow GitHub con un token (permesso «Actions: Read and write» solo su questo repo)
// salvato SOLO su questo dispositivo.
// ═══════════════════════════════════════════════════════════════
import { traccia } from "./51-scatola-nera.js";
import { SUPABASE_CONFIGURATO, CHIAVE_MODALITA_LOCALE } from "./42-regola-supabase.js";

export const REPO_GITHUB = "tesonemgs5/turni";
export const RAMO = "main";
export const WORKFLOW_ANTIPAUSA = "anti-pausa-supabase.yml";
export const WORKFLOW_RIATTIVA = "riattiva-supabase.yml";
const CHIAVE_TOKEN_GH = "turnipm_gh_actions_token";

const env = (typeof import.meta !== "undefined" && import.meta.env) || {};
const URL_SUPABASE = env.VITE_SUPABASE_URL || "";
const CHIAVE_ANON = env.VITE_SUPABASE_ANON_KEY || "";

export function supabaseAttivoInApp() {
  if (!SUPABASE_CONFIGURATO) return false;
  try { return localStorage.getItem(CHIAVE_MODALITA_LOCALE) !== "1"; } catch { return true; }
}

export function leggiTokenGh() { try { return localStorage.getItem(CHIAVE_TOKEN_GH) || ""; } catch { return ""; } }
export function salvaTokenGh(t) {
  try { if (t) localStorage.setItem(CHIAVE_TOKEN_GH, String(t).trim()); else localStorage.removeItem(CHIAVE_TOKEN_GH); } catch { /* ignora */ }
}

export function urlDashboard() {
  const ref = String(URL_SUPABASE).replace("https://", "").replace(/\.supabase\.co.*$/, "");
  return ref ? `https://supabase.com/dashboard/project/${ref}` : "https://supabase.com/dashboard";
}

// Una richiesta vera al database (la stessa dell'anti-pausa su GitHub).
//  ok   = risposta 2xx.
//  vivo = il server ha risposto con un codice sotto 500 (anche 401/403/404): il progetto NON e' in pausa.
// Errore reale = nessuna risposta (rete, timeout) oppure errore del server (5xx).
export async function sondaSupabase({ timeoutMs = 8000 } = {}) {
  if (!URL_SUPABASE || !CHIAVE_ANON) return { ok: false, vivo: false, stato: 0, errore: "chiavi assenti" };
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const r = await fetch(`${URL_SUPABASE}/rest/v1/colori?select=id&limit=1`, {
      headers: { apikey: CHIAVE_ANON, Authorization: `Bearer ${CHIAVE_ANON}` },
      signal: ctrl ? ctrl.signal : undefined, cache: "no-store",
    });
    return { ok: r.ok, vivo: r.status > 0 && r.status < 500, stato: r.status };
  } catch (e) {
    return { ok: false, vivo: false, stato: 0, errore: e?.name === "AbortError" ? "timeout" : (e?.message || "rete") };
  } finally { if (t) clearTimeout(t); }
}

// Testo del motivo, per popup e Log (es. "timeout", "errore del server 503").
export function motivoSonda(s) {
  if (!s) return "nessuna risposta";
  if (s.stato >= 500) return `errore del server ${s.stato}`;
  if (s.errore === "timeout") return "timeout, nessuna risposta";
  if (s.errore) return `rete: ${s.errore}`;
  return s.stato ? `risposta ${s.stato}` : "nessuna risposta";
}

// Controllo con riprove: l'errore e' "reale" solo se TUTTI i tentativi falliscono
// (al lancio la rete del telefono puo' non essere ancora pronta).
export async function sondaSupabaseConRiprove({
  tentativi = 3, pauseMs = [20000, 40000], timeoutMs = 15000,
  sonda = sondaSupabase, attendi = (ms) => new Promise(r => setTimeout(r, ms)), siFerma = () => false,
} = {}) {
  let ultima = null;
  for (let i = 0; i < tentativi; i++) {
    if (siFerma()) return { ok: false, vivo: false, annullato: true, tentativi: i };
    ultima = await sonda({ timeoutMs });
    if (ultima.vivo) return { ...ultima, tentativi: i + 1 };
    if (i < tentativi - 1) await attendi(pauseMs[i] ?? pauseMs[pauseMs.length - 1] ?? 20000);
  }
  return { ...ultima, tentativi };
}

// Fa partire un workflow GitHub a mano (workflow_dispatch).
//  - WORKFLOW_ANTIPAUSA: ping + scrittura; se Supabase non risponde prova anche il ripristino.
//  - WORKFLOW_RIATTIVA: chiama POST https://api.supabase.com/v1/projects/{ref}/restore.
export async function avviaWorkflow(workflow) {
  const token = leggiTokenGh();
  if (!token) return { ok: false, motivo: "manca-token" };
  try {
    // Il ramo principale puo' chiamarsi main o master: se GitHub dice "ramo inesistente" (422) si riprova con l'altro.
    let r;
    for (const ramo of [RAMO, "master"]) {
      r = await fetch(`https://api.github.com/repos/${REPO_GITHUB}/actions/workflows/${workflow}/dispatches`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
        body: JSON.stringify({ ref: ramo }),
      });
      if (r.status !== 422) break;
    }
    if (r.status === 204) { traccia("Connessione", `Workflow GitHub avviato a mano: ${workflow}`); return { ok: true }; }
    const motivo = r.status === 401 ? "token-non-valido" : (r.status === 403 || r.status === 404) ? "token-senza-permesso" : `http-${r.status}`;
    traccia("ALLARME Supabase", `Workflow ${workflow} NON partito: ${motivo}`);
    return { ok: false, motivo };
  } catch (e) {
    traccia("ALLARME Supabase", `Workflow ${workflow} NON partito: ${e?.message || "rete"}`);
    return { ok: false, motivo: "rete" };
  }
}

// Controlla ogni 15 s finche' Supabase torna a rispondere (il ripristino dura qualche minuto).
export async function attendiRipresa({ ogniMs = 15000, maxMs = 15 * 60 * 1000, siFerma = () => false, alGiro = () => {} } = {}) {
  const inizio = Date.now();
  while (Date.now() - inizio < maxMs) {
    if (siFerma()) return false;
    await new Promise(r => setTimeout(r, ogniMs));
    if (siFerma()) return false;
    const s = await sondaSupabase();
    alGiro(Math.round((Date.now() - inizio) / 1000), s);
    if (s.vivo) { traccia("Connessione", "Supabase torna a rispondere"); return true; }
  }
  traccia("ALLARME Supabase", "Supabase non risponde ancora dopo 15 minuti dalla riattivazione");
  return false;
}

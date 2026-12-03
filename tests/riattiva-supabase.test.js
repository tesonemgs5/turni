import test from "node:test";
import assert from "node:assert/strict";

const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };

const m = await import("../src/53-riattiva-supabase.js");

function fingiFetch(stato) {
  const chiamate = [];
  globalThis.fetch = async (url, opz) => { chiamate.push({ url: String(url), opz }); return { status: stato, ok: stato >= 200 && stato < 300 }; };
  return chiamate;
}

test("senza token il workflow non parte", async () => {
  salva("");
  const chiamate = fingiFetch(204);
  const r = await m.avviaWorkflow(m.WORKFLOW_RIATTIVA);
  assert.deepEqual(r, { ok: false, motivo: "manca-token" });
  assert.equal(chiamate.length, 0);
});
function salva(t) { m.salvaTokenGh(t); }

test("204 = workflow partito, sul ramo master e sul repo turni", async () => {
  salva("github_pat_prova");
  const chiamate = fingiFetch(204);
  const r = await m.avviaWorkflow(m.WORKFLOW_ANTIPAUSA);
  assert.equal(r.ok, true);
  assert.match(chiamate[0].url, /repos\/tesonemgs5\/turni\/actions\/workflows\/anti-pausa-supabase\.yml\/dispatches$/);
  assert.equal(JSON.parse(chiamate[0].opz.body).ref, "master");
  assert.equal(chiamate[0].opz.headers.Authorization, "Bearer github_pat_prova");
});

test("401 e 403 danno motivi distinti, altri codici http-N", async () => {
  salva("x");
  fingiFetch(401); assert.equal((await m.avviaWorkflow("a.yml")).motivo, "token-non-valido");
  fingiFetch(403); assert.equal((await m.avviaWorkflow("a.yml")).motivo, "token-senza-permesso");
  fingiFetch(404); assert.equal((await m.avviaWorkflow("a.yml")).motivo, "token-senza-permesso");
  fingiFetch(500); assert.equal((await m.avviaWorkflow("a.yml")).motivo, "http-500");
});

test("errore di rete: motivo rete, nessuna eccezione", async () => {
  salva("x");
  globalThis.fetch = async () => { throw new Error("offline"); };
  assert.deepEqual(await m.avviaWorkflow("a.yml"), { ok: false, motivo: "rete" });
});

test("sonda senza chiavi nella build: non ok e nessuna richiesta", async () => {
  const chiamate = fingiFetch(200);
  const s = await m.sondaSupabase();
  assert.equal(s.ok, false);
  assert.equal(chiamate.length, 0);
});

test("in modalita' locale / senza chiavi il popup resta spento", () => {
  assert.equal(m.supabaseAttivoInApp(), false);
});

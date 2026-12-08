// Tabella «APK autorizzati»: per ogni APK creato, se il suo token e' ancora disponibile o gia' usato.
// registro-apk.json = [{ n, nonce, creato, giorni }]; l'elenco dei token usati sta nella tabella token_usati del server di verifica.
export function tabellaStato(registro, usati) {
  const mappa = new Map((usati || []).map((u) => [u.nonce, u.usato_il]));
  const righe = ["| APK n. | Token | Creato | Attivazione | Stato |", "|---|---|---|---|---|"];
  for (const r of registro || []) {
    const usato = mappa.get(r.nonce);
    righe.push(`| ${r.n} | \`${String(r.nonce).slice(0, 8)}\` | ${String(r.creato).slice(0, 16).replace("T", " ")} | ${r.giorni ? r.giorni + " giorni" : "senza scadenza"} | ${usato ? "**usato** il " + String(usato).slice(0, 16).replace("T", " ") : "disponibile"} |`);
  }
  if (righe.length === 2) righe.push("| — | — | — | — | nessun APK creato |");
  return righe.join("\n");
}

if (process.argv[1] && process.argv[1].endsWith("stato-apk.mjs")) {
  const { readFileSync } = await import("node:fs");
  const registro = JSON.parse(readFileSync(process.argv[2] || "registro-apk.json", "utf-8"));
  let usati = [];
  if (registro.length) {
    const url = (process.env.REGISTRO_URL || "").replace(/\/+$/, "");
    const chiave = process.env.REGISTRO_CHIAVE || "";
    const elenco = registro.map((r) => r.nonce).join(",");
    const r = await fetch(`${url}/rest/v1/token_usati?select=nonce,usato_il&nonce=in.(${elenco})`, { headers: { apikey: chiave, Authorization: `Bearer ${chiave}` } });
    if (!r.ok) { console.error("Errore server di verifica: HTTP " + r.status); process.exit(1); }
    usati = await r.json();
  }
  console.log(tabellaStato(registro, usati));
}

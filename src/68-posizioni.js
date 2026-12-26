// Postazioni dei modelli (sortOrder): passo 1024, di norma si scrive solo la riga spostata.
// Se manca posto si ritoccano i vicini, al massimo LIMITE_RIGHE: oltre si rinumera tutto (con avviso).
export const PASSO = 1024;
export const LIMITE_RIGHE = 15;

const tutte = (n) => Array.from({ length: n }, (_, i) => PASSO * (i + 1));

// Indici che possono restare fermi: la piu' lunga sequenza strettamente crescente.
function fermi(v) {
  const code = [], prima = new Array(v.length).fill(-1);
  v.forEach((x, i) => {
    if (!(x > 0)) return;
    let lo = 0, hi = code.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (v[code[m]] < x) lo = m + 1; else hi = m; }
    if (lo > 0) prima[i] = code[lo - 1];
    code[lo] = i;
  });
  const out = new Set();
  for (let i = code.length ? code[code.length - 1] : -1; i >= 0; i = prima[i]) out.add(i);
  return out;
}

// valori = postazioni attuali, gia' nel nuovo ordine voluto. convertiVecchi: numerazione vecchia (tutti multipli di 100).
export function posizioniMinime(valori, convertiVecchi) {
  const n = valori.length;
  if (convertiVecchi && n > 1 && valori.every((x) => x > 0 && x % 100 === 0)) return tutte(n);
  const out = valori.slice(), ok = fermi(valori);
  for (let i = 0; i < n; i++) {
    if (ok.has(i)) continue;
    let s = i, e = i;
    while (e + 1 < n && !ok.has(e + 1)) e++;
    let destra = true;
    for (;;) {
      const lo = s > 0 ? out[s - 1] : 0, hi = e + 1 < n ? valori[e + 1] : null, k = e - s + 1;
      if (hi === null || hi - lo - 1 >= k) {
        for (let j = 0; j < k; j++) out[s + j] = hi === null ? lo + PASSO * (j + 1) : lo + Math.floor((hi - lo) * (j + 1) / (k + 1));
        break;
      }
      if ((destra && e + 1 < n) || s === 0) e++; else s--;
      destra = !destra;
      while (e + 1 < n && !ok.has(e + 1)) e++;
    }
    i = e;
  }
  return out.filter((x, i) => x !== valori[i]).length > LIMITE_RIGHE ? tutte(n) : out;
}

// Quanti modelli gia' esistenti cambiano postazione (esclusi quelli che si stanno spostando).
export function righeCambiate(prima, dopo, esclusi) {
  const p = new Map(prima.map((m) => [m.id, m]));
  return dopo.filter((m) => {
    const a = p.get(m.id);
    return a && !(esclusi || []).includes(m.id) && ((a.sortOrder || 0) !== (m.sortOrder || 0) || (a.sortOrderAltro || 0) !== (m.sortOrderAltro || 0));
  }).length;
}

function finestra(testo, pulsanti) {
  if (typeof document === "undefined") return Promise.resolve(true);
  return new Promise((risolvi) => {
    const velo = document.createElement("div");
    velo.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:20px";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#111;border-radius:14px;padding:18px;max-width:340px;width:100%;font:600 15px system-ui,sans-serif";
    const p = document.createElement("p");
    p.textContent = testo; p.style.margin = "0 0 16px";
    const riga = document.createElement("div");
    riga.style.cssText = "display:flex;gap:10px;justify-content:flex-end";
    pulsanti.forEach(([nome, valore]) => {
      const b = document.createElement("button");
      b.textContent = nome;
      b.style.cssText = "border:1px solid #888;border-radius:8px;padding:9px 18px;font:800 14px system-ui,sans-serif;cursor:pointer;background:#eee;color:#111";
      b.onclick = () => { velo.remove(); risolvi(valore); };
      riga.appendChild(b);
    });
    box.append(p, riga); velo.appendChild(box); document.body.appendChild(velo);
  });
}

export const chiediRinumerazione = () => finestra("Operazione non possibile senza rinumerare tutto l'elenco. Avviare la rinumerazione?", [["Annulla", false], ["Avvia", true]]);
export const esitoRinumerazione = (salvato) => finestra(salvato ? "Rinumerazione regolare: salvata in locale." : "Errore: la rinumerazione NON è stata salvata in locale.", [["OK", true]]);

// Import da PDF o foto con piu' pagine e con scansioni storte: funzioni pure, provate nei test.

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]

function soloLettere(testo) {
  return String(testo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ")
}

function distanza(a, b) {
  const prec = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diag = prec[0]
    prec[0] = i
    for (let j = 1; j <= b.length; j++) {
      const salvato = prec[j]
      prec[j] = Math.min(prec[j] + 1, prec[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = salvato
    }
  }
  return prec[b.length]
}

// Il mese (e l'anno) di cui parla il testo letto da una pagina: nei prospetti COT ogni riga porta la
// data intera ("venerdi 1 gennaio 2027"), quindi il mese compare molte volte. L'OCR sbaglia qualche
// lettera ("genaio", "gennsio"): si cerca il nome del mese anche con uno-due errori. Serve che un mese
// vinca nettamente (almeno 3 volte e almeno il doppio del secondo), altrimenti torna null.
// Torna { mese: 0-11, anno: numero | null } oppure null.
export function periodoDaTestoOcr(testo) {
  const t = soloLettere(testo)
  const conteggi = new Array(12).fill(0)
  for (let m = 0; m < 12; m++) {
    const nome = MESI[m]
    const tolleranza = nome.length >= 7 ? 2 : 0
    for (let i = 0; i < t.length; i++) {
      let trovato = 0
      for (const lun of [nome.length, nome.length - 1, nome.length + 1]) {
        if (lun < 4 || i + lun > t.length) continue
        const finestra = t.slice(i, i + lun)
        if (finestra.includes(" ")) continue
        if (distanza(finestra, nome) <= tolleranza) { trovato = lun; break }
      }
      if (trovato) { conteggi[m]++; i += trovato - 1 }
    }
  }
  let migliore = 0
  for (let m = 1; m < 12; m++) if (conteggi[m] > conteggi[migliore]) migliore = m
  const secondo = Math.max(...conteggi.filter((_, m) => m !== migliore))
  if (conteggi[migliore] < 3 || secondo * 2 > conteggi[migliore]) return null
  const anni = new Map()
  for (const a of String(testo || "").match(/20[2-3]\d/g) || []) anni.set(a, (anni.get(a) || 0) + 1)
  let anno = null
  let voti = 1
  for (const [a, n] of anni) if (n > voti) { anno = Number(a); voti = n }
  return { mese: migliore, anno }
}

// L'anno da usare: quello letto nel PDF; se manca, quello dell'app, spostato di uno quando il mese del
// PDF e' dall'altra parte dell'anno (un prospetto di gennaio aperto a dicembre e' gennaio dell'anno dopo).
export function annoPerMese(meseRilevato, annoRilevato, meseApp, annoApp) {
  if (annoRilevato) return annoRilevato
  const diff = meseRilevato - meseApp
  if (diff < -6) return annoApp + 1
  if (diff > 6) return annoApp - 1
  return annoApp
}

// Unisce le righe lette dalle varie pagine, senza doppioni (stessa data e stesso modello).
export function uniscRighePagine(listePerPagina) {
  const viste = new Set()
  const unite = []
  for (const lista of listePerPagina) {
    for (const r of lista || []) {
      const chiave = `${r.dateKey}|${r.modelloId}`
      if (viste.has(chiave)) continue
      viste.add(chiave)
      unite.push(r)
    }
  }
  return unite
}

// In che ordine provare le rotazioni di una pagina che non da' righe: prima quella che ha funzionato
// per le pagine precedenti (le scansioni di uno stesso PDF sono girate tutte allo stesso modo), poi le altre.
export function ordineRotazioni(preferita = 0) {
  const base = [0, 90, 270, 180]
  return [preferita, ...base.filter(g => g !== preferita)]
}

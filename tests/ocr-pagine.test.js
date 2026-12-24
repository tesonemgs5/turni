import { test } from "node:test"
import assert from "node:assert/strict"
import { periodoDaTestoOcr, annoPerMese, uniscRighePagine, ordineRotazioni } from "../src/66-ocr-pagine.js"

// Righe vere lette da Tesseract da un prospetto COT scansionato (gennaio 2027), con i loro errori.
const OCR_GENNAIO = `
[_venerditgennaio2027 | SanGiovanni_ | _Chiaia__| __Vomero | Fuorgrotta |
[stato genaio 2027 | Fuorigrotta | Awocata | Santorenzo | vomero |
[domenica gennaio2027_[__chiaia__—|_—Awwocata_—| —Vomero | —_—stella_—(|
| tuned ennai 2027 |__Awocata__| Secondigiano | Santorenzo | chiaia |
[mares gennsio2007 —[__chiaia | _—Scampia_—| —Fuorigrotta’_ |
| mercoedi6 gennsio 2027 | SanGiovanni_ | vomero | Soccavo |
| soveat7genmaio 2007 | Awocata__| Chala | __Scampia__|
| venerditgemmsio2027__|__chiaia__—|_Santorenzo |
| ssteto9gennsio2027 | Santorenzo | chiia | SanGiovanni_ |
| domenica 0 gemnsio2027 | Fuorigrotta_ | Avvocata | Stella |
`

test("riconosce gennaio 2027 anche con gli errori dell'OCR", () => {
  const p = periodoDaTestoOcr(OCR_GENNAIO)
  assert.equal(p.mese, 0)
  assert.equal(p.anno, 2027)
})

test("un testo con piu' mesi mischiati non da' un periodo", () => {
  assert.equal(periodoDaTestoOcr("1 gennaio 2027 2 febbraio 2027 3 marzo 2027 4 aprile 2027"), null)
})

test("poche occorrenze non bastano", () => {
  assert.equal(periodoDaTestoOcr("venerdi 1 gennaio 2027"), null)
  assert.equal(periodoDaTestoOcr(""), null)
})

test("i nomi di persona non fanno un mese (Marco non e' marzo)", () => {
  assert.equal(periodoDaTestoOcr("Marco Marco Marco Marco Rossi"), null)
})

test("anno: quello del PDF se c'e', altrimenti si sposta di uno per i mesi dall'altra parte dell'anno", () => {
  assert.equal(annoPerMese(0, 2027, 11, 2026), 2027)
  assert.equal(annoPerMese(0, null, 11, 2026), 2027)  // gennaio aperto a dicembre
  assert.equal(annoPerMese(11, null, 0, 2027), 2026)  // dicembre aperto a gennaio
  assert.equal(annoPerMese(5, null, 4, 2026), 2026)
})

test("le righe di piu' pagine si uniscono senza doppioni", () => {
  const a = [{ dateKey: "2027-01-01", modelloId: "m1" }, { dateKey: "2027-01-02", modelloId: "m2" }]
  const b = [{ dateKey: "2027-01-02", modelloId: "m2" }, { dateKey: "2027-01-02", modelloId: "m3" }]
  const u = uniscRighePagine([a, b])
  assert.equal(u.length, 3)
  assert.deepEqual(uniscRighePagine([]), [])
})

test("rotazioni: prima la preferita, poi le altre", () => {
  assert.deepEqual(ordineRotazioni(), [0, 90, 270, 180])
  assert.deepEqual(ordineRotazioni(270), [270, 0, 90, 180])
})

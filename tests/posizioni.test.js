import test from "node:test";
import assert from "node:assert/strict";
import { posizioniMinime, righeCambiate } from "../src/68-posizioni.js";

const crescente = (v) => v.every((x, i) => i === 0 || x > v[i - 1]);

test("spostando un modello cambia solo lui", () => {
  assert.deepEqual(posizioniMinime([2048, 1024]).filter((x, i) => x !== [2048, 1024][i]).length, 1);
  assert.deepEqual(posizioniMinime([1024, 4096, 2048, 3072]), [1024, 1536, 2048, 3072]);
  assert.deepEqual(posizioniMinime([3072, 1024, 2048]), [512, 1024, 2048]);
});
test("senza posto si ritoccano solo i vicini", () => {
  const v = [1024, 2048, 4096, 2049, 5120];
  const r = posizioniMinime(v);
  assert.ok(crescente(r));
  assert.equal(r[0], 1024);
  assert.equal(r[4], 5120);
});
test("oltre 15 righe rinumera tutto", () => {
  const v = [...Array.from({ length: 30 }, (_, i) => i + 1)];
  v.splice(1, 0, 0);
  assert.deepEqual(posizioniMinime(v), v.map((_, i) => 1024 * (i + 1)));
});
test("numerazione vecchia convertita solo quando richiesto", () => {
  assert.deepEqual(posizioniMinime([1000100, 1000200], true), [1024, 2048]);
  assert.deepEqual(posizioniMinime([1000100, 1000200], false), [1000100, 1000200]);
});
test("righeCambiate ignora nuovi ed esclusi", () => {
  assert.equal(righeCambiate([{ id: 1, sortOrder: 1 }, { id: 2, sortOrder: 2 }], [{ id: 1, sortOrder: 9 }, { id: 2, sortOrder: 8 }, { id: 3 }], [1]), 1);
});

// Scrive INFORMATIVA-PRIVACY-LOCALE.md dal testo dell'app (src/63-informativa.js).  Uso: node tool/genera-informativa.mjs
import { writeFileSync } from "node:fs";
import { markdownInformativa } from "../src/63-informativa.js";

if (process.argv[1] && process.argv[1].endsWith("genera-informativa.mjs")) {
  writeFileSync("INFORMATIVA-PRIVACY-LOCALE.md", markdownInformativa());
  console.log("INFORMATIVA-PRIVACY-LOCALE.md aggiornato");
}

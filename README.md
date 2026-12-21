# Calendario Turni

App per gestire turni di lavoro (web, Android, Windows). Demo web: https://turni-alpha.vercel.app

La documentazione, i piani e le regole di lavoro sono nel repo privato `note1977/note`, cartella `turni/` (indice: `turni/README.md`, regole: `turni/REGOLE-INVARIABILI.md`). Regole per l'assistente: repo privato `note1977/note`, file `skill-interiezioni-regole.md` (leggerlo prima di tutto). Qui restano codice, test, workflow, script di build e i file `.sql`.

Database: nell'SQL Editor di Supabase si eseguono `schema.sql` e `colori.sql`; gli altri `.sql` solo se serve la funzione che descrivono.

## Turni Locale (versione senza Supabase)

Stessa app, costruita dallo stesso codice ma **senza Supabase**: nessun account, nessuna sincronizzazione, dati solo sul telefono (`com.turni.locale`). Ogni push produce entrambe le app (workflow `build-apk.yml` e `build-apk-locale.yml`).

- **Privacy:** [`PRIVACY-LOCALE.md`](PRIVACY-LOCALE.md) (regole e come verificarle) e [`INFORMATIVA-PRIVACY-LOCALE.md`](INFORMATIVA-PRIVACY-LOCALE.md) (informativa mostrata all'utente, generata da `src/63-informativa.js` con `node tool/genera-informativa.mjs`). Contatto: infoesuggerimenti@gmail.com.
- **Connessioni:** internet libero ma controllato; ogni indirizzo nuovo o invio di dati chiede il permesso all'utente. Un'impronta di codice nativo, permessi, librerie e controllo (`tool/impronta-paletto.mjs`) fa comparire un avviso rosso se cambia, e le novità dell'aggiornamento lo segnalano prima dell'installazione. Gli APK locali hanno un'attestazione di provenienza (`gh attestation verify turni.apk --repo tesonemgs5/turni`).
- **Attivazione (APK autorizzato monouso):** il workflow `apk-autorizzato-locale.yml` crea una copia dell'APK con un token monouso dentro; chi la installa si attiva da solo. Al primo avvio il token risulta «usato» sul server di verifica (tabella `token_usati`, solo numeri casuali): sul secondo telefono compare «token già usato». Il workflow `stato-apk-locale.yml` mostra quali APK sono disponibili o usati. In alternativa `password-attivazione-locale.yml` genera una password a tempo con lo stesso controllo. Chiave privata nel segreto `ATTIVAZIONE_CHIAVE_PRIVATA`, mai nel codice.
- **Aggiornamenti:** release `locale-…` (pre-release, non sono mai «l'ultima» dell'app principale) e canale patch `canale-aggiornamenti-locale`. Dall'app si possono disattivare: Impostazioni → «Aggiornamenti app» → «Solo manuale».
- **OCR senza internet:** Tesseract viene copiato nell'app solo nella build locale (`tool/copia-tesseract.mjs`); PaddleOCR e la lettura dei PDF erano già interni.

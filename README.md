# Calendario Turni

App per gestire turni di lavoro (web, Android, Windows). Demo web: https://turni-alpha.vercel.app

La documentazione, i piani e le regole di lavoro sono nel repo privato `note1977/note`, cartella `turni/` (indice: `turni/README.md`, regole: `turni/REGOLE-INVARIABILI.md`). Qui restano codice, test, workflow, script di build e i file `.sql`.

Database: nell'SQL Editor di Supabase si eseguono `schema.sql` e `colori.sql`; gli altri `.sql` solo se serve la funzione che descrivono.

## Turni Locale (versione senza Supabase)

Stessa app, costruita dallo stesso codice ma **senza Supabase**: nessun account, nessuna sincronizzazione, dati solo sul telefono (`com.turni.locale`). Ogni push produce entrambe le app (workflow `build-apk.yml` e `build-apk-locale.yml`).

- **Privacy:** [`PRIVACY-LOCALE.md`](PRIVACY-LOCALE.md) (regole e come verificarle) e [`INFORMATIVA-PRIVACY-LOCALE.md`](INFORMATIVA-PRIVACY-LOCALE.md) (informativa mostrata all'utente, generata da `src/63-informativa.js` con `node tool/genera-informativa.mjs`). Contatto: Infoesuggerimenti@gmail.com.
- **Connessioni:** internet libero ma controllato; ogni indirizzo nuovo o invio di dati chiede il permesso all'utente (registro in Impostazioni). Un'impronta di codice nativo, permessi, librerie e controllo (`tool/impronta-paletto.mjs`) fa comparire un avviso rosso se cambia, e le novità dell'aggiornamento lo segnalano prima dell'installazione. Gli APK locali hanno un'attestazione di provenienza (`gh attestation verify turni.apk --repo tesonemgs5/turni`).
- **Attivazione:** l'APK chiede una password monouso a tempo, che si genera dal workflow `password-attivazione-locale.yml` (chiave privata nel segreto `ATTIVAZIONE_CHIAVE_PRIVATA`, mai nel codice). Dopo l'uso l'app si lega a quel telefono.
- **Aggiornamenti:** release `locale-…` (pre-release, non sono mai «l'ultima» dell'app principale) e canale patch `canale-aggiornamenti-locale`. Dall'app si possono disattivare: Impostazioni → «Aggiornamenti app» → «Solo manuale».
- **OCR senza internet:** Tesseract viene copiato nell'app solo nella build locale (`tool/copia-tesseract.mjs`); PaddleOCR e la lettura dei PDF erano già interni.

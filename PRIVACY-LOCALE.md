# Turni Locale — regole di privacy (pubbliche)

Questo documento fa parte del codice e vale per l'app **Turni Locale** (`com.turni.locale`).
Chi sviluppa l'app non ha alcun interesse a vedere i dati di chi la usa. Se questo dovesse cambiare,
**deve diventare pubblico**: per questo le regole sono scritte qui e controllate da test.

## Cosa fa l'app
- Tiene turni e impostazioni **solo sul telefono**. Non ha account, server, sincronizzazione o statistiche d'uso.
- Internet funziona, ma **ogni connessione verso un indirizzo nuovo, o ogni invio di dati, ferma l'app e chiede il permesso**
  all'utente (Nega / Consenti questa volta / Consenti sempre). Passano in silenzio solo i file dell'app e la **lettura**
  delle release di questo progetto su GitHub per gli aggiornamenti. Tutto è scritto nel *Registro rete* (Impostazioni).

## Cosa succede se qualcuno la modifica
- L'app salva sul telefono, alla prima apertura, l'**impronta** di tutto ciò che può toccare i dati: il controllo delle
  connessioni, tutto il codice Android, i permessi, le librerie. Se una versione successiva ha un'impronta diversa, **mostra un
  avviso rosso a tutto schermo** con «Disinstalla» e «Accetta».
- Le novità dell'aggiornamento (visibili **prima** di installare) riportano «ATTENZIONE PRIVACY» quando l'impronta cambia.
- Ogni APK è firmato con un'**attestazione pubblica** (sigstore/GitHub): prova che arriva da questo repository, da un commit
  preciso, costruito dal workflow `build-apk-locale.yml`.

## Come verificare da soli
- Attestazione: `gh attestation verify turni.apk --repo tesonemgs5/turni`
- Permessi dell'APK: `aapt2 dump permissions turni.apk`
- Connessioni: il *Registro rete* dentro l'app elenca ogni connessione con indirizzo ed esito. Il poco traffico che Android può mostrare per l'app (pochi KB) è solo quello del controllo aggiornamenti e della prima attivazione.

## Limiti onesti
Chi sviluppa l'app può sempre pubblicare una versione diversa. Le protezioni qui sopra servono a far sì che **non possa farlo in
silenzio**: ogni modifica lascia una traccia nel repository pubblico, cambia l'impronta, compare nelle novità e fa apparire
l'avviso rosso sul telefono.

## Attivazione su autorizzazione (APK monouso)
- Ogni APK autorizzato porta dentro un **token monouso** (firma digitale generata solo da chi ha la chiave privata, segreto del repository).
- Alla prima apertura l'app lo segna come **usato** sul server di verifica: al server arriva **solo il numero casuale** del token
  (nessun ID del telefono, nome o contatto; l'elenco contiene solo numeri casuali e date). Su un secondo telefono: «token già usato».
- Dopo l'attivazione l'app si lega a quel telefono e **non contatta più il server**.
- Chi non ha un APK autorizzato può usare una **password monouso** equivalente (stesso controllo, valida pochi minuti).
- Limiti: chi smonta e modifica l'APK può aggirare il controllo; se il server di verifica non è raggiungibile l'attivazione non parte (si riprova).

## Contatto
Per domande sulla privacy: infoesuggerimenti@gmail.com. Il testo che vede l'utente è in [`INFORMATIVA-PRIVACY-LOCALE.md`](INFORMATIVA-PRIVACY-LOCALE.md).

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
- Connessioni: Impostazioni di Android → App → Turni Locale → Uso dati, e il *Registro rete* dentro l'app.

## Limiti onesti
Chi sviluppa l'app può sempre pubblicare una versione diversa. Le protezioni qui sopra servono a far sì che **non possa farlo in
silenzio**: ogni modifica lascia una traccia nel repository pubblico, cambia l'impronta, compare nelle novità e fa apparire
l'avviso rosso sul telefono.

## Attivazione su autorizzazione (password monouso)
- L'APK da solo **non funziona**: all'avvio chiede una password.
- La password è una **firma digitale** di «finestra di validità + durata dell'attivazione + numero casuale», generata solo da chi ha
  la chiave privata (segreto del repository, mai nel codice). L'app la controlla offline con la chiave pubblica.
- **Monouso:** vale pochi minuti e una volta usata l'app la ricorda come usata; passata la finestra non funziona più su nessun telefono.
- **Non condivisibile:** alla prima attivazione l'app si lega a quel telefono. Un APK o dei dati copiati su un altro telefono non partono.
- **Nessun dato:** niente ID da scambiare, niente server, niente registro. Dall'app non parte nulla.
- Limiti: è un controllo offline; chi smonta e modifica l'APK può aggirarlo, e chi cambia l'orologio può allungare la finestra.

## Contatto
Per domande sulla privacy: Infoesuggerimenti@gmail.com. Il testo che vede l'utente è in [`INFORMATIVA-PRIVACY-LOCALE.md`](INFORMATIVA-PRIVACY-LOCALE.md).

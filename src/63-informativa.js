// ═══════════════════════════════════════════════════════════════
// 63-informativa.js — Informativa sulla privacy e avvertenze di «Turni Locale».
// E' l'UNICA fonte del testo: la schermata dell'app e il file INFORMATIVA-PRIVACY-LOCALE.md vengono da qui
// (tool/genera-informativa.mjs; un test controlla che siano uguali).
// Per indicare nome e contatto di chi fornisce l'app, compilare le due costanti qui sotto.
// Modello informativo, non consulenza legale: farlo rivedere se serve certezza giuridica.
// ═══════════════════════════════════════════════════════════════

export const VERSIONE_INFORMATIVA = "2026-12-07";
export const CHIAVE_INFORMATIVA_LETTA = "turnipm_informativa_letta";

// Nome e contatto (solo email, senza numero di telefono) di chi fornisce l'app. Se vuoti, il testo dice «chi ti ha fornito l'app».
export const FORNITORE_NOME = "";
export const FORNITORE_CONTATTO = "infoesuggerimenti@gmail.com";

export function sezioniInformativa(nome = FORNITORE_NOME, contatto = FORNITORE_CONTATTO) {
  const fornitore = nome ? `da ${nome} (di seguito «lo sviluppatore»)` : "dalla persona che te l'ha data (di seguito «lo sviluppatore»)";
  const contattaci = contatto
    ? `Per domande scrivi a ${contatto}.`
    : "Per domande rivolgiti a chi ti ha fornito l'app.";
  return [
    {
      titolo: "In breve",
      testo: "Turni Locale tiene i tuoi turni e le tue impostazioni SOLO sul tuo telefono. Non ha account, non ha server, non invia i tuoi dati a nessuno e lo sviluppatore non può vederli. Nessuna pubblicità, nessuna analisi d'uso, nessun tracciamento.",
    },
    {
      titolo: "Chi fornisce l'app",
      testo: `L'app ti è fornita ${fornitore}. ${contattaci}`,
    },
    {
      titolo: "Quali dati usa l'app",
      testo: "I dati che inserisci tu: turni, modelli, note, impostazioni, report, eventuali documenti allegati. Restano nella memoria dell'app sul tuo telefono. L'app non ti chiede nome, email, numero di telefono o posizione e non accede a contatti, account, foto o messaggi.",
    },
    {
      titolo: "Cosa succede sul telefono",
      testo: "Per legare l'attivazione al tuo telefono l'app ricava un'impronta casuale dall'identificativo di Android: resta sul telefono, non viene mostrata né inviata. Restano sul telefono anche il registro delle connessioni, la password già usata e il sigillo di protezione. Disinstallando l'app o cancellandone i dati, tutto sparisce.",
    },
    {
      titolo: "Internet e connessioni",
      testo: "L'app funziona anche senza internet. Per controllare e scaricare i suoi aggiornamenti legge le release del progetto su GitHub: in questo caso GitHub riceve, come per ogni richiesta web, il tuo indirizzo IP e dati tecnici, ed è titolare autonomo di quel trattamento (informativa di GitHub: docs.github.com/privacy). Qualsiasi altra connessione, o invio di dati, viene fermata e ti viene chiesto il permesso; tutto resta scritto nel «Registro rete» in Impostazioni. Solo la prima volta, per attivare l'app, invia al server di verifica un numero casuale (il token monouso della tua copia) per segnarlo come usato: non contiene dati tuoi né l'ID del telefono, e dopo non lo fa più; il server, come ogni server, riceve il tuo indirizzo IP. Se Android mostra un po' di traffico per l'app (pochi KB), sono questi controlli: ognuno è elencato nel «Registro rete». Puoi disattivare gli aggiornamenti automatici: in Impostazioni → «Aggiornamenti app» scegli «Solo manuale». Così l'app non controlla da sola: si collega a GitHub solo quando apri quella sezione o premi «Controlla aggiornamenti ora». Senza aggiornamenti non ricevi correzioni e nuove funzioni.",
    },
    {
      titolo: "Funzioni che attivi tu",
      testo: "Esportare un backup in un file, condividere un file o un testo, collegare un servizio tuo (ad esempio Google Sheets): i dati vanno dove decidi tu, con il tuo consenso al momento. Da quel momento sono sotto la tua responsabilità e quella del servizio scelto. Android può inoltre salvare una copia dei dati dell'app nel backup del tuo account Google, se lo hai attivo: lo gestiscono Google e tu, non lo sviluppatore.",
    },
    {
      titolo: "Conservazione e diritti",
      testo: "Poiché lo sviluppatore non riceve né conserva i tuoi dati, non ha nulla da consegnarti, correggere o cancellare: i dati sono tuoi e li gestisci direttamente nell'app (modifica, esporta, elimina) o disinstallando. Puoi comunque rivolgerti al Garante per la protezione dei dati personali (garanteprivacy.it) per qualsiasi dubbio.",
    },
    {
      titolo: "Se qualcosa cambia",
      testo: "Se una versione futura cambiasse le protezioni della privacy (codice Android, permessi, librerie o controllo delle connessioni), l'app te lo segnala con un avviso rosso a tutto schermo e lo scrive nelle novità dell'aggiornamento prima che tu lo installi. Il codice e le regole sono pubblici (file PRIVACY-LOCALE.md del progetto).",
    },
    {
      titolo: "Uso dell'app e responsabilità",
      testo: "L'app è uno strumento personale per organizzare i turni, fornito senza garanzie, «così com'è». I calcoli (indennità, viabilità, ticket, ore) sono indicativi: verifica sempre i dati con i documenti ufficiali del tuo datore di lavoro. Sei tu a decidere cosa inserire e a custodire il telefono e i tuoi backup. Lo sviluppatore non risponde di errori nei turni o nei calcoli, di dati persi per disinstallazione, guasto o smarrimento del telefono, né di usi dell'app diversi da quello personale.",
    },
  ];
}

export function testoInformativa(nome, contatto) {
  return sezioniInformativa(nome, contatto).map((s) => `${s.titolo}\n${s.testo}`).join("\n\n");
}

export function markdownInformativa(nome, contatto) {
  return `# Turni Locale — Informativa sulla privacy e avvertenze

_Versione ${VERSIONE_INFORMATIVA}. Questo file è generato da \`src/63-informativa.js\` (tool/genera-informativa.mjs): è lo stesso testo mostrato nell'app._

${sezioniInformativa(nome, contatto).map((s) => `## ${s.titolo}\n${s.testo}`).join("\n\n")}
`;
}

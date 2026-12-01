import { chiaveArchivioLocale } from "./48-archivio-locale.js";
const erroriPersistenza = new Map();
const ascoltatori = new Set();
const METODI_SCRITTURA = new Set(["insert", "upsert", "update", "delete", "upload", "remove", "move", "copy"]);
const RPC_SOLTANTO_LETTURA = new Set([
  "admin_elenco_utenti",
  "backup_elenco",
  "backup_modello_dati",
  "backup_modelli_elenco",
  "backup_resto_elenco",
  "backup_stato",
  "get_changes",
  "get_user_data",
]);
const RPC_RIPRISTINO_REMOTO = new Set([
  "ripristina_backup",
  "ripristina_modello",
  "ripristina_modelli",
  "ripristina_resto",
]);

function notifica() {
  const errore = leggiErrorePersistenzaLocale();
  ascoltatori.forEach(ascoltatore => ascoltatore(errore));
}

function messaggioErrore(errore) {
  return errore?.message || String(errore || "Errore di persistenza sconosciuto");
}

function erroreBlocco(errore) {
  return {
    data: null,
    error: {
      code: "LOCAL_PERSISTENCE_REQUIRED",
      message: `Scrittura remota bloccata: salvataggio locale non verificato. ${messaggioErrore(errore)}`,
      localPersistenceBlocked: true,
    },
  };
}

export function registraErrorePersistenzaLocale(chiave, errore) {
  erroriPersistenza.set(String(chiave || "storage"), {
    chiave: String(chiave || "storage"),
    messaggio: messaggioErrore(errore),
  });
  notifica();
}

export function confermaPersistenzaLocale(chiave) {
  if (erroriPersistenza.delete(String(chiave || "storage"))) notifica();
}

export function leggiErrorePersistenzaLocale() {
  return erroriPersistenza.values().next().value || null;
}

export function registraListenerPersistenzaLocale(ascoltatore) {
  if (typeof ascoltatore !== "function") return () => {};
  ascoltatori.add(ascoltatore);
  ascoltatore(leggiErrorePersistenzaLocale());
  return () => ascoltatori.delete(ascoltatore);
}

function verificaSnapshotLocale() {
  if (erroriPersistenza.size > 0) return { ok: false, errore: erroriPersistenza.values().next().value };
  try {
    if (typeof localStorage === "undefined") throw new Error("localStorage non disponibile");
    const raw = localStorage.getItem(chiaveArchivioLocale());
    if (!raw) throw new Error("Snapshot locale dell'app assente");
    const snapshot = JSON.parse(raw);
    if (!snapshot || !Array.isArray(snapshot.calendars) || !snapshot.events || typeof snapshot.events !== "object") {
      throw new Error("Snapshot locale dell'app incompleto o non valido");
    }
    return { ok: true };
  } catch (errore) {
    registraErrorePersistenzaLocale(chiaveArchivioLocale(), errore);
    return { ok: false, errore: leggiErrorePersistenzaLocale() };
  }
}

function proteggiPromise(promise, scrittura, verificaLocale) {
  if (!scrittura) return promise;
  const controllo = verificaLocale();
  return controllo.ok ? promise : Promise.resolve(erroreBlocco(controllo.errore));
}

function proteggiQuery(query, scrittura = false, verificaLocale = verificaSnapshotLocale) {
  return new Proxy(query, {
    get(target, proprieta) {
      const valore = Reflect.get(target, proprieta, target);
      if (proprieta === "then" && typeof valore === "function") {
        return (risolvi, rifiuta) => {
          const controllo = scrittura ? verificaLocale() : { ok: true };
          if (!controllo.ok) return Promise.resolve(erroreBlocco(controllo.errore)).then(risolvi, rifiuta);
          return valore.call(target, risolvi, rifiuta);
        };
      }
      if (typeof valore !== "function") return valore;
      return (...argomenti) => {
        const scritturaDiretta = ["upload", "remove", "move", "copy"].includes(String(proprieta));
        if (scritturaDiretta) {
          const controllo = verificaLocale();
          if (!controllo.ok) return Promise.resolve(erroreBlocco(controllo.errore));
        }
        const risultato = valore.apply(target, argomenti);
        const scritturaSuccessiva = scrittura || METODI_SCRITTURA.has(String(proprieta));
        if (risultato === target) return proteggiQuery(risultato, scritturaSuccessiva, verificaLocale);
        if (risultato && typeof risultato.then === "function") return proteggiPromise(risultato, scritturaSuccessiva, verificaLocale);
        if (risultato && typeof risultato === "object") return proteggiQuery(risultato, scritturaSuccessiva, verificaLocale);
        return risultato;
      };
    },
  });
}

export function creaGatewayPersistenzaLocale(client, verificaLocale = verificaSnapshotLocale) {
  return new Proxy(client, {
    get(target, proprieta) {
      const valore = Reflect.get(target, proprieta, target);
      if (proprieta === "from" && typeof valore === "function") {
        return (...argomenti) => proteggiQuery(valore.apply(target, argomenti), false, verificaLocale);
      }
      if (proprieta === "rpc" && typeof valore === "function") {
        return (nome, ...argomenti) => {
          if (RPC_RIPRISTINO_REMOTO.has(String(nome))) {
            return Promise.resolve({
              data: null,
              error: {
                code: "LOCAL_RESTORE_REQUIRED",
                message: "Ripristino remoto bloccato: il backup deve essere prima scaricato e salvato localmente.",
                localRestoreRequired: true,
              },
            });
          }
          return proteggiQuery(
            valore.call(target, nome, ...argomenti),
            !RPC_SOLTANTO_LETTURA.has(String(nome)),
            verificaLocale,
          );
        };
      }
      if (proprieta === "functions" && valore) {
        return new Proxy(valore, {
          get(funzioni, nomeMetodo) {
            const funzione = Reflect.get(funzioni, nomeMetodo, funzioni);
            if (nomeMetodo !== "invoke" || typeof funzione !== "function") return funzione;
            return (...argomenti) => {
              const controllo = verificaLocale();
              return controllo.ok
                ? funzione.apply(funzioni, argomenti)
                : Promise.resolve(erroreBlocco(controllo.errore));
            };
          },
        });
      }
      if (proprieta === "storage" && valore) {
        return new Proxy(valore, {
          get(storage, nomeMetodo) {
            const metodo = Reflect.get(storage, nomeMetodo, storage);
            if (nomeMetodo !== "from" || typeof metodo !== "function") return metodo;
            return (...argomenti) => proteggiQuery(metodo.apply(storage, argomenti), false, verificaLocale);
          },
        });
      }
      return valore;
    },
  });
}

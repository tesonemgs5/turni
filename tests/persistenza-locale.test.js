import test from "node:test";
import assert from "node:assert/strict";
import {
  confermaPersistenzaLocale,
  creaGatewayPersistenzaLocale,
  registraListenerPersistenzaLocale,
} from "../src/45-persistenza-locale.js";

function creaClientFake(contatori) {
  function query() {
    const builder = {
      select() { return builder; },
      insert() { contatori.scritture++; return builder; },
      update() { contatori.scritture++; return builder; },
      delete() { contatori.scritture++; return builder; },
      then(resolve, reject) {
        contatori.richieste++;
        return Promise.resolve({ data: [], error: null }).then(resolve, reject);
      },
    };
    return builder;
  }
  return {
    from() { return query(); },
    rpc() { contatori.rpcCalls++; return query(); },
    auth: { signOut: async () => ({ error: null }) },
  };
}

test("blocca le scritture dati se lo snapshot locale non e' verificato", async () => {
  const contatori = { scritture: 0, richieste: 0, rpcCalls: 0 };
  const gateway = creaGatewayPersistenzaLocale(creaClientFake(contatori), () => ({
    ok: false,
    errore: { messaggio: "Quota locale esaurita" },
  }));

  const riga = await gateway.from("events").insert({ id: "evento-locale" });
  assert.equal(riga.error.code, "LOCAL_PERSISTENCE_REQUIRED");
  assert.equal(contatori.scritture, 1);
  assert.equal(contatori.richieste, 0);

  const rpc = await gateway.rpc("applica_modifiche", { p_ops: [] });
  assert.equal(rpc.error.code, "LOCAL_PERSISTENCE_REQUIRED");
  assert.equal(contatori.richieste, 0);
});

test("permette le letture di sincronizzazione ma non aggira il blocco per gli RPC di scrittura", async () => {
  const contatori = { scritture: 0, richieste: 0, rpcCalls: 0 };
  const gateway = creaGatewayPersistenzaLocale(creaClientFake(contatori), () => ({
    ok: false,
    errore: { messaggio: "Salvataggio locale fallito" },
  }));

  const lettura = await gateway.rpc("get_changes", { p_since: null });
  assert.equal(lettura.error, null);
  assert.equal(contatori.richieste, 1);

  const scrittura = await gateway.rpc("backup_config_salva", { p_frequenza: "settimanale" });
  assert.equal(scrittura.error.code, "LOCAL_PERSISTENCE_REQUIRED");
  assert.equal(contatori.richieste, 1);
});

test("mantiene auth indipendente dal blocco di persistenza dati", async () => {
  const gateway = creaGatewayPersistenzaLocale(creaClientFake({ scritture: 0, richieste: 0, rpcCalls: 0 }), () => ({
    ok: false,
    errore: { messaggio: "Salvataggio locale fallito" },
  }));
  assert.equal((await gateway.auth.signOut()).error, null);
});

test("blocca tutti gli RPC di ripristino che mutano direttamente i dati remoti", async () => {
  const contatori = { scritture: 0, richieste: 0, rpcCalls: 0 };
  const gateway = creaGatewayPersistenzaLocale(creaClientFake(contatori), () => ({ ok: true }));
  for (const nome of ["ripristina_backup", "ripristina_modello", "ripristina_modelli", "ripristina_resto"]) {
    const esito = await gateway.rpc(nome, { p_backup_id: "backup" });
    assert.equal(esito.error.code, "LOCAL_RESTORE_REQUIRED");
  }
  assert.equal(contatori.rpcCalls, 0);
});

test("blocca le scritture quando manca uno snapshot locale valido e segnala l'errore", async () => {
  const contatori = { scritture: 0, richieste: 0, rpcCalls: 0 };
  const descrittori = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const errori = [];
  const rimuoviListener = registraListenerPersistenzaLocale(errore => {
    if (errore) errori.push(errore);
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });
  try {
    const gateway = creaGatewayPersistenzaLocale(creaClientFake(contatori));
    const esito = await gateway.from("events").insert({ id: "evento-senza-snapshot" });
    assert.equal(esito.error.code, "LOCAL_PERSISTENCE_REQUIRED");
    assert.equal(contatori.richieste, 0);
    assert.equal(errori[errori.length - 1].chiave, "turnipm_locale_v1");
  } finally {
    confermaPersistenzaLocale("turnipm_locale_v1");
    rimuoviListener();
    if (descrittori) Object.defineProperty(globalThis, "localStorage", descrittori);
    else delete globalThis.localStorage;
  }
});

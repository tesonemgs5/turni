function parseOggetto(value, nome) {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Backup ${nome} non valido.`);
  }
  return parsed;
}

function arrayRichiesto(value, nome) {
  if (!Array.isArray(value)) throw new Error(`Il backup non contiene una lista valida di ${nome}.`);
  if (value.some(riga => !riga || typeof riga !== "object" || Array.isArray(riga))) {
    throw new Error(`Il backup contiene una riga non valida in ${nome}.`);
  }
  return value;
}

export function normalizzaBackupCompleto(value) {
  const backup = parseOggetto(value, "completo");
  for (const campo of ["calendars", "events", "modelli", "rotazioni", "colori", "gruppi_modelli", "autocomplete_valori"]) {
    arrayRichiesto(backup[campo], campo);
  }
  if (backup.user_settings != null && (typeof backup.user_settings !== "object" || Array.isArray(backup.user_settings))) {
    throw new Error("Il backup completo non contiene impostazioni valide.");
  }
  return backup;
}

export function estraiBackupModello(value, expectedId) {
  const backup = parseOggetto(value, "modello");
  const modello = backup.modello || backup.model || (Array.isArray(backup.modelli) ? backup.modelli[0] : null);
  const eventi = backup.eventi || backup.events || backup.event_rows;
  if (!modello || typeof modello !== "object" || Array.isArray(modello)) {
    throw new Error("La copia non contiene un modello valido.");
  }
  arrayRichiesto(eventi, "eventi del modello");
  const id = modello.id || modello.modello_id;
  if (!id || String(id) !== String(expectedId)) {
    throw new Error("La copia restituita non corrisponde al modello selezionato.");
  }
  return { modello, eventi };
}

export function estraiBackupResto(value, parti) {
  const riga = parseOggetto(value, "del resto");
  const contenuto = parseOggetto(riga.data || riga.dati || riga.payload || riga, "del resto");
  const impostazioni = contenuto.user_settings || contenuto.impostazioni || contenuto.settings;
  const eventi = contenuto.events || contenuto.eventi || contenuto.eventi_senza_modello;
  const gruppi = contenuto.gruppi_modelli || contenuto.gruppi || contenuto.groups;

  if (parti.includes("impostazioni") && (!impostazioni || typeof impostazioni !== "object" || Array.isArray(impostazioni))) {
    throw new Error("La copia non contiene impostazioni valide.");
  }
  if (parti.includes("eventi")) arrayRichiesto(eventi, "eventi senza modello");
  if (parti.includes("gruppi")) arrayRichiesto(gruppi, "gruppi");

  return { impostazioni, eventi, gruppi };
}

export function intervalloPersonalizzatoReport(intervallo, oggi = new Date()){
  if(!intervallo) return null;
  let from = intervallo.from;
  let to = intervallo.to;
  if(intervallo.tipo==="mese"){
    const anno = intervallo.annoCorrente ? oggi.getFullYear() : Number(intervallo.anno);
    const mese = intervallo.meseCorrente ? oggi.getMonth()+1 : Number(intervallo.mese);
    if(!Number.isInteger(anno) || anno<1 || anno>9999 || !Number.isInteger(mese) || mese<1 || mese>12) return null;
    from = `${String(anno).padStart(4,"0")}-${String(mese).padStart(2,"0")}-01`;
    to = `${String(anno).padStart(4,"0")}-${String(mese).padStart(2,"0")}-${String(new Date(anno,mese,0).getDate()).padStart(2,"0")}`;
  }else if(intervallo.tipo==="anno"){
    const anno = intervallo.annoCorrente ? oggi.getFullYear() : Number(intervallo.anno);
    if(!Number.isInteger(anno) || anno<1 || anno>9999) return null;
    from = `${String(anno).padStart(4,"0")}-01-01`;
    to = `${String(anno).padStart(4,"0")}-12-31`;
  }
  if(!from || (!to && !intervallo.toOggi)) return null;
  to = intervallo.toOggi
    ? `${oggi.getFullYear()}-${String(oggi.getMonth()+1).padStart(2,"0")}-${String(oggi.getDate()).padStart(2,"0")}`
    : to;
  return from<=to ? {from, to} : null;
}

export function dataNelPeriodoReport(data, periodo){
  return !!periodo && data>=periodo.from && data<=periodo.to;
}

export function impostaSelezioneModelliGruppo(assegnazioni, modelIds, gruppoKey, selezionato){
  const next = {...assegnazioni};
  if(selezionato) modelIds.forEach(id=>{ next[id]=gruppoKey; });
  else Object.keys(next).forEach(id=>{ if(next[id]===gruppoKey) delete next[id]; });
  return next;
}

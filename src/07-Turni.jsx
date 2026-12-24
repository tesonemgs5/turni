import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import {
  NOMI_MESI_IT, cancellaRegistroImportProblemi, estraiJsonDaTesto, fmtDataIT,
  getContrastTextColor, leggiRegistroImportProblemi, normalizzaRigheImportGrezzo,
  normalizzaTestoGrezzoTurni, oraInMinuti, registraProblemiImport, registraAttivita, segnalaErroreSoloLog, leggiDettaglioImport, impostaDettaglioImport
} from "./04-Rotazione";
import { ConfermaEliminazione } from "./05-Comuni";
import { leggiPdfCalendarioTurni, renderPdfInImmagini, ruotaImmagine } from "./14-pdf-turni";
import { periodoDaTestoOcr, annoPerMese, uniscRighePagine, ordineRotazioni } from "./66-ocr-pagine.js";
import { leggiPdfCotStella } from "./30-pdf-cot";
import { riconosciInizioRiga, trovaGiorniInTesto } from "./39-formato-giorno";
import { contieneFraseIntera, leggiConMotore, MOTORI_OCR, unisciRigheOcr, confrontaResocontiLettori, filtraRigheOcrConTestoPdf, sogliaAdattiva } from "./35-ocr-motori";

// ═══════════════════════════════════════════════════════════════
// importTurni.jsx — Dialog di importazione turni: da JSON e da
// foto/OCR.
// Provenienza: App.jsx originale, sezioni 28-29.
// ═══════════════════════════════════════════════════════════════

// #region SEZIONE 28: IMPORT TURNI DA JSON
// ═══════════════════════════════════════════════════════════════
// Elenco apribile di giorni: aggiunti / non modificati / non riconosciuti.
function ElencoGiorni({ titolo, lista, aperto=false }) {
  if (!lista || lista.length===0) return null;
  return (
    <details open={aperto} style={{marginBottom:8,background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:"8px 10px"}}>
      <summary style={{cursor:"pointer",fontWeight:800,fontSize:13,color:"#000"}}>{titolo}: {lista.length}</summary>
      <div style={{maxHeight:200,overflowY:"auto",marginTop:6}}>
        {lista.map((x,i)=>(
          <div key={i} style={{fontSize:13,color:"#000",padding:"4px 0",borderBottom:i<lista.length-1?"1px solid #eee":"none"}}>
            {x.data ? fmtDataIT(x.data) : "(senza data)"} — {x.vecchio!==undefined ? `${x.vecchio} → ${x.nuovo}` : (x.titolo||"")}
          </div>
        ))}
      </div>
    </details>
  );
}

function quandoImportato(importId){
  const ms = Number(/^imp_(\d+)/.exec(importId||"")?.[1]);
  if(!ms) return "";
  const d = new Date(ms), p = (n)=>String(n).padStart(2,"0");
  return `Memorizzato il ${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} alle ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Elenco preciso dei turni di un'importazione (si apre toccando la riga).
function DettaglioImport({ imp, T, titolo, onApriConfronto }) {
  return (
    <details style={{flex:1,minWidth:0}}>
      <summary style={{cursor:"pointer",listStyle:"none"}}>
        <div style={{fontSize:13,color:T.text,fontWeight:700}}>{titolo}</div>
        <div style={{fontSize:11,color:T.sub}}>
          {fmtDataIT(imp.minDate)} → {fmtDataIT(imp.maxDate)} · <span style={{color:"#6366f1",fontWeight:700}}>▾ mostra i turni</span>
        </div>
        <div style={{fontSize:11,color:T.sub}}>{quandoImportato(imp.importId)}</div>
      </summary>
      <div style={{maxHeight:200,overflowY:"auto",marginTop:6,paddingLeft:6,borderLeft:`2px solid ${T.border}`}}>
        {(imp.eventi||[]).map((e,i)=>(
          <div key={i} style={{fontSize:11,color:T.text,padding:"2px 0"}}>{fmtDataIT(e.d)} — {e.l||"(senza nome)"}</div>
        ))}
      </div>
      {Array.isArray(imp.confrontoLettori)&&onApriConfronto&&(
        <button type="button" onClick={()=>onApriConfronto(imp.confrontoLettori)}
          style={{marginTop:8,background:"transparent",border:`1px solid ${T.border}`,borderRadius:8,
            color:T.text,padding:"6px 9px",cursor:"pointer",fontSize:11,fontWeight:700}}>
          Apri confronto lettori
        </button>
      )}
    </details>
  );
}

export function ImportaTurniJsonDialog({T, accent, dark, importsRecenti, year, month, onClose, onConfirm, onDeleteImport, initialFile=null}){
  const [step, setStep] = useState("menu"); // menu | incolla | riepilogo | registro
  const [testoJson, setTestoJson] = useState("");
  const [importando, setImportando] = useState(false);
  const [incollando, setIncollando] = useState(false);
  const [errore, setErrore] = useState("");
  const [risultato, setRisultato] = useState(null);
  const [registro, setRegistro] = useState(null);
  const [confermaEliminaImportId, setConfermaEliminaImportId] = useState(null);
  const [confermaCancellaRegistro, setConfermaCancellaRegistro] = useState(false);
  const fileInputRef = useRef(null);
  const testoJsonRef = useRef(null);
  const [promptCopiatoJson, setPromptCopiatoJson] = useState(false);

  // Prompt da incollare in Claude (insieme a foto/PDF della tabella) per
  // ottenere il JSON nel formato canonico accettato da questo dialog.
  function costruisciPromptJson(){
    const meseNome = NOMI_MESI_IT[month];
    const mm = String(month+1).padStart(2,"0");
    return `Dalla tabella allegata (foto o PDF dei turni di ${meseNome} ${year}) estrai tutti i turni. Rispondi solo con un array JSON, senza altro testo, in questo formato:

[{"data":"${year}-${mm}-01","titolo":"NOME TURNO","oraInizio":"07:45","oraFine":"14:00","auto":"","collega":"","note":""}]

Regole: una riga per ogni turno. "data" in formato YYYY-MM-DD. "titolo" esattamente come scritto nella tabella (es. Primo, Secondo, Terzo, Notte, RS). "oraInizio" e "oraFine" in formato HH:MM se presenti, altrimenti stringa vuota. "auto", "collega", "note" se presenti, altrimenti stringa vuota. Leggi riga per riga senza saltare giorni. Ignora giorni senza turno.`;
  }

  async function copiaPromptJson(){
    try{
      await navigator.clipboard.writeText(costruisciPromptJson());
      setPromptCopiatoJson(true);
      setTimeout(()=>setPromptCopiatoJson(false), 2500);
    }catch(e){
      setErrore("Non sono riuscito a copiare il prompt negli appunti.");
    }
  }
  const syncTimeoutRef = useRef(null);

  async function elabora(testo){
    if(importando) return;
    setImportando(true); setErrore("");
    // Il parsing vero (estraiJsonDaTesto + normalizzazione ricorsiva riga per
    // riga) è sincrono e su un JSON grande può durare secoli: se lo lanciamo
    // subito dopo setImportando, il browser non fa in tempo a dipingere lo
    // spinner prima di restare bloccato sul calcolo, e sembra tutto fermo.
    // Un doppio giro di rAF+setTimeout(0) garantisce che il frame con lo
    // spinner venga effettivamente disegnato prima di iniziare il lavoro pesante.
    await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
    let parsed = null, righeDaTesto = null;
    try{
      // estraiJsonDaTesto toglie fence markdown e artefatti OCR appiccicati
      // prima/dopo le parentesi, che altrimenti fanno fallire JSON.parse
      // anche quando il JSON dentro è valido.
      parsed = JSON.parse(estraiJsonDaTesto((testo||"").trim()));
    }catch(err){
      // Non è JSON: prova a riconoscerlo come testo "a blocchi" tipo export
      // turnario (righe "NomeGiorno GG/MM/AAAA" seguite da "Campo: valore").
      // Solo se anche questo fallisce (nessuna riga riconosciuta) si mostra
      // l'errore di JSON non valido.
      righeDaTesto = normalizzaTestoGrezzoTurni(testo);
      if(righeDaTesto.length===0){
        setErrore("Il contenuto non è un JSON valido né un testo turni riconoscibile. Controlla di aver incluso tutte le parentesi [ ] o { } (per JSON) oppure che ogni turno abbia una riga data e un campo Turno (per il testo).");
        setImportando(false);
        return;
      }
    }
    // Il formato "canonico" è un array piatto [{data, titolo, oraInizio,
    // oraFine, auto, collega, note}], ma qui arriva spesso l'output libero
    // di un OCR esterno all'app (foto -> JSON fatto fuori da qui), che
    // cambia struttura a ogni tentativo: annidato sotto chiavi diverse,
    // "giorno" numerico invece di "data", "orario" come intervallo unico,
    // a volte un solo giorno come oggetto invece di un array. Si prova a
    // interpretare tutte queste varianti; il modello associato al titolo
    // resta comunque cercato e validato dopo (in importaTurniPdfJson): un
    // titolo non riconosciuto in questo calendario finisce comunque tra i
    // "mancanti"/"sospetti" nel riepilogo, non viene importato a caso.
    const righeValide = righeDaTesto ? righeDaTesto : normalizzaRigheImportGrezzo(parsed, year, month+1);
    if(righeValide.length===0){
      setErrore("Nessuna riga turno riconosciuta in questo JSON, neanche provando formati alternativi (giorno numerico, orario unico, struttura annidata sotto un'altra chiave...). Controlla che ci sia almeno una data (o un numero di giorno) e un titolo per ogni turno.");
      setImportando(false);
      return;
    }
    let esito;
    try{
      esito = await onConfirm(righeValide);
    }catch(err){
      setErrore(err?.message || "Importazione non riuscita.");
      setImportando(false);
      return;
    }
    setRisultato(esito);
    setImportando(false);
    setStep("riepilogo");
  }

  function handleFileChange(e){
    const file = e.target.files?.[0];
    e.target.value = "";
    if(!file) return;
    elaboraFile(file);
  }

  function elaboraFile(file){
    if(!/\.(json|txt)$/i.test(file.name)){
      setErrore("Seleziona un file .json o .txt.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev)=> elabora(String(ev.target?.result||""));
    reader.onerror = ()=> setErrore("Impossibile leggere il file selezionato.");
    reader.readAsText(file);
  }

  const fileCondivisoGestito = useRef(false);
  useEffect(()=>{
    if(!initialFile || fileCondivisoGestito.current) return;
    fileCondivisoGestito.current = true;
    elaboraFile(initialFile);
  }, [initialFile]);

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:600,
      display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
      onClick={step==="resoconti" ? undefined : onClose}>
      <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:400,
        maxHeight:"85vh",overflowY:"auto",boxShadow:"0 8px 32px rgba(0,0,0,0.3)"}}
        onClick={e=>e.stopPropagation()}>

        {step==="menu" && (
          <div style={{padding:20}}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:14}}>Importa turni da JSON</div>

            <input ref={fileInputRef} type="file" accept=".json,application/json,.txt,text/plain"
              onChange={handleFileChange} style={{display:"none"}}/>
            <button onClick={()=>{setErrore("");fileInputRef.current?.click();}}
              style={{width:"100%",background:accent,border:"none",borderRadius:10,color:"#fff",
                padding:"12px 0",fontWeight:800,fontSize:14,cursor:"pointer",marginBottom:10}}>
              📄 Carica file .json o .txt
            </button>
            <button onClick={()=>{setErrore("");setStep("incolla");}}
              style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,color:T.text,
                padding:"12px 0",fontWeight:800,fontSize:14,cursor:"pointer",marginBottom:16}}>
              📋 Incolla testo (JSON o turni)
            </button>
            <button onClick={copiaPromptJson}
              style={{width:"100%",background:"#ffffff",border:`2px dashed ${accent}`,borderRadius:10,color:"#1a1a1a",
                padding:"12px 0",fontWeight:800,fontSize:13,cursor:"pointer",marginBottom:16,marginTop:-6}}>
              {promptCopiatoJson ? "✅ Prompt copiato!" : "🤖 Copia prompt per Claude"}
            </button>

            {errore && <div style={{color:"#ef4444",fontSize:12,marginBottom:14}}>{errore}</div>}

            <button onClick={()=>{setRegistro(leggiRegistroImportProblemi());setStep("registro");}}
              style={{width:"100%",background:"none",border:`1px solid ${T.border}`,borderRadius:10,color:T.text,
                padding:"10px 0",fontWeight:700,fontSize:13,cursor:"pointer",marginBottom:16}}>
              📋 Registro problemi import
            </button>

            {importsRecenti?.length>0 && (
              <div>
                <div style={{fontSize:11,fontWeight:800,color:T.sub,marginBottom:8,textTransform:"uppercase",letterSpacing:0.5}}>
                  Importazioni recenti
                </div>
                {importsRecenti.map(imp=>(
                  <div key={imp.importId} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                    padding:"10px 0",borderBottom:`1px solid ${T.border}`}}>
                    <DettaglioImport imp={imp} T={T} titolo={`${imp.count} eventi`}/>
                    <button onClick={()=>setConfermaEliminaImportId(imp.importId)}
                      style={{background:"none",border:"none",color:"#ef4444",fontSize:18,cursor:"pointer",padding:4}}>🗑️</button>
                  </div>
                ))}
              </div>
            )}
            {confermaEliminaImportId&&(()=>{
              const imp = importsRecenti.find(i=>i.importId===confermaEliminaImportId);
              if(!imp) return null;
              return (
                <ConfermaEliminazione T={T}
                  testo={`Eliminare tutti i ${imp.count} eventi di questa importazione (dal ${fmtDataIT(imp.minDate)} al ${fmtDataIT(imp.maxDate)})?`}
                  onConferma={()=>{setConfermaEliminaImportId(null);onDeleteImport(imp.importId);}}
                  onAnnulla={()=>setConfermaEliminaImportId(null)}/>
              );
            })()}

            <button onClick={onClose}
              style={{width:"100%",background:"none",border:"none",color:T.sub,
                padding:"14px 0 0",fontWeight:700,fontSize:12,cursor:"pointer"}}>Chiudi</button>
          </div>
        )}

        {step==="incolla" && (
          <div style={{padding:20}}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:14}}>Incolla JSON o testo turni</div>
            <button onClick={copiaPromptJson}
              style={{width:"100%",background:"#ffffff",border:`2px dashed ${accent}`,borderRadius:10,color:"#1a1a1a",
                padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer",marginBottom:12}}>
              {promptCopiatoJson ? "✅ Prompt copiato!" : "🤖 Copia prompt per Claude"}
            </button>
            <div style={{fontSize:11,color:T.sub,marginBottom:8}}>
              Va bene anche l'output "grezzo" di un OCR esterno, o un testo semplice tipo:
              "Giovedi 01/01/2026" seguito da righe "Turno:", "Orario:", "Auto:", "Collega:", "Note:".
              Basta che ogni turno abbia una data e un titolo (campo Turno).
            </div>
            <div style={{position:"relative"}}>
              <textarea ref={testoJsonRef} defaultValue={testoJson}
                onFocus={()=>{
                  // Si accende appena il box riceve il focus (primo tap), non solo quando il
                  // testo cambia: su Android il blocco reale avviene a livello di sistema
                  // mentre il testo enorme viene scritto nel campo nativo, prima che qualunque
                  // evento JS possa scattare — quindi l'unico momento affidabile per accendere
                  // lo spinner è PRIMA, appena l'utente entra nel campo per incollare. Se è solo
                  // un tap per scrivere a mano, lo spegne subito dopo (nessun testo arriva).
                  setIncollando(true);
                  if(syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
                  syncTimeoutRef.current = setTimeout(()=>setIncollando(false), 600);
                }}
                onInput={e=>{
                  const lunghezzaAttuale = e.target.value.length;
                  if(testoJsonRef.current) testoJsonRef.current.__ultimaLunghezza = lunghezzaAttuale;
                  // Spegne lo spinner solo quando il testo si è stabilizzato (nessuna modifica
                  // per 400ms): se il thread era bloccato a scrivere un testo enorme, l'evento
                  // input arriva tutto insieme alla fine, quindi questo timeout scade subito
                  // dopo — lo spinner resta visibile per l'intera durata del blocco reale.
                  setIncollando(true);
                  if(syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
                  syncTimeoutRef.current = setTimeout(()=>{
                    setTestoJson(testoJsonRef.current?.value || "");
                    setIncollando(false);
                  }, 400);
                }}
                placeholder='[{"data":"2024-01-02","titolo":"T S","oraInizio":"07:45","oraFine":"14:00","auto":"","collega":"","note":""}]'
                style={{width:"100%",minHeight:220,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                  color:T.text,padding:10,fontSize:12,fontFamily:"monospace",boxSizing:"border-box",marginBottom:4}}/>
              {incollando && (
                <div style={{position:"absolute",inset:0,background:"rgba(255,255,255,0.85)",
                  borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <span style={{width:48,height:48,border:"5px solid #ddd",borderTopColor:"#000",
                    borderRadius:"50%",display:"inline-block",animation:"spin 0.6s linear infinite"}}/>
                </div>
              )}
            </div>
            <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
            <div style={{fontSize:11,color:T.sub,marginBottom:8,textAlign:"right"}}>
              {testoJson ? `${testoJson.length.toLocaleString("it-IT")} caratteri incollati` : ""}
            </div>
            {errore && <div style={{color:"#ef4444",fontSize:12,marginBottom:12}}>{errore}</div>}
            <button disabled={importando} onClick={()=>elabora(testoJsonRef.current?.value ?? testoJson)}
              style={{width:"100%",background:accent,border:"none",borderRadius:10,color:"#fff",
                padding:"12px 0",fontWeight:800,fontSize:14,cursor:importando?"default":"pointer",
                opacity:importando?0.6:1,marginBottom:10,display:"flex",alignItems:"center",
                justifyContent:"center",gap:8}}>
              {importando && (
                <span style={{width:14,height:14,border:"2px solid rgba(255,255,255,0.4)",
                  borderTopColor:"#fff",borderRadius:"50%",display:"inline-block",
                  animation:"spin 0.7s linear infinite"}}/>
              )}
              {importando?"Importazione in corso...":"Importa"}
            </button>
            <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
            <button onClick={()=>{setStep("menu");setErrore("");}}
              style={{width:"100%",background:"none",border:"none",color:T.sub,
                padding:"10px 0",fontWeight:700,fontSize:12,cursor:"pointer"}}>‹ Indietro</button>
          </div>
        )}

        {step==="riepilogo" && risultato && (
          <div style={{padding:20}}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:14}}>Importazione completata</div>
            <div style={{fontSize:13,color:T.text,marginBottom:4}}>✅ Aggiunti: <strong>{risultato.nAggiunti}</strong></div>
            <div style={{fontSize:13,color:T.text,marginBottom:10}}>⏸️ Non modificati (già presenti): <strong>{risultato.nInvariati}</strong></div>
            <ElencoGiorni titolo="✅ Giorni aggiunti" lista={risultato.elencoAggiunti}/>
            <ElencoGiorni titolo="⏸️ Giorni non modificati" lista={risultato.elencoInvariati}/>

            {risultato.mancanti?.length>0 && (
              <details open>
                <summary style={{cursor:"pointer",fontSize:12,fontWeight:800,color:"#ef4444",marginBottom:8}}>
                  ⚠️ {risultato.mancanti.length} righe senza modello corrispondente:
                </summary>
                <div style={{maxHeight:260,overflowY:"auto",background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:14}}>
                  {risultato.mancanti.map((m,i)=>(
                    <div key={i} style={{fontSize:17,color:"#000",padding:"5px 0",
                      borderBottom: i<risultato.mancanti.length-1?"1px solid #ddd":"none"}}>
                      {fmtDataIT(m.data)} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(H24)"}
                    </div>
                  ))}
                </div>
              </details>
            )}

            {risultato.sospetti?.length>0 && (
              <details open>
                <summary style={{cursor:"pointer",fontSize:12,fontWeight:800,color:"#f59e0b",marginBottom:8}}>
                  🔶 {risultato.sospetti.length} righe con titolo trovato ma orario non corrispondente:
                </summary>
                <div style={{maxHeight:260,overflowY:"auto",background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:14}}>
                  {risultato.sospetti.map((m,i)=>(
                    <div key={i} style={{fontSize:17,color:"#000",padding:"5px 0",
                      borderBottom: i<risultato.sospetti.length-1?"1px solid #ddd":"none"}}>
                      {fmtDataIT(m.data)} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(nessun orario nel file)"}
                      {" — "}{m.motivo==="ambiguo"?"più modelli con questo titolo":"orario diverso dal modello salvato"}
                    </div>
                  ))}
                </div>
              </details>
            )}

            {risultato.sostituzioni?.length>0 && (
              <details>
                <summary style={{cursor:"pointer",fontSize:12,fontWeight:800,color:T.text,marginBottom:8}}>
                  ♻️ Dettaglio {risultato.sostituzioni.length} sostituzioni:
                </summary>
                <div style={{maxHeight:280,overflowY:"auto",background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:14}}>
                  {risultato.sostituzioni.map((s,i)=>(
                    <div key={i} style={{fontSize:13,color:"#000",padding:"8px 0",
                      borderBottom: i<risultato.sostituzioni.length-1?"1px solid #ddd":"none"}}>
                      <div style={{fontWeight:800,marginBottom:3}}>{s.giornoSett} {fmtDataIT(s.data)}</div>
                      <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
                        <span style={{color:"#888"}}>{s.vecchio.titolo||"—"}</span>
                        <span>→</span>
                        <span style={{fontWeight:700}}>{s.nuovo.titolo||"—"}</span>
                      </div>
                      {(s.vecchio.oraInizio||s.nuovo.oraInizio) && (
                        <div style={{fontSize:12,color:"#555",marginTop:2}}>
                          {s.vecchio.oraInizio?`${s.vecchio.oraInizio}-${s.vecchio.oraFine}`:"H24"}
                          {" → "}
                          {s.nuovo.oraInizio?`${s.nuovo.oraInizio}-${s.nuovo.oraFine}`:"H24"}
                        </div>
                      )}
                      {(s.vecchio.auto||s.nuovo.auto) && s.vecchio.auto!==s.nuovo.auto && (
                        <div style={{fontSize:12,color:"#555",marginTop:2}}>Auto: {s.vecchio.auto||"—"} → {s.nuovo.auto||"—"}</div>
                      )}
                      {(s.vecchio.collega||s.nuovo.collega) && s.vecchio.collega!==s.nuovo.collega && (
                        <div style={{fontSize:12,color:"#555",marginTop:2}}>Collega: {s.vecchio.collega||"—"} → {s.nuovo.collega||"—"}</div>
                      )}
                      {(s.vecchio.note||s.nuovo.note) && s.vecchio.note!==s.nuovo.note && (
                        <div style={{fontSize:12,color:"#555",marginTop:2}}>Note: {s.vecchio.note||"—"} → {s.nuovo.note||"—"}</div>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            )}

            <button onClick={onClose}
              style={{width:"100%",background:accent,border:"none",borderRadius:10,color:"#fff",
                padding:"12px 0",fontWeight:800,fontSize:14,cursor:"pointer"}}>Chiudi</button>
          </div>
        )}

        {step==="registro" && (
          <div style={{padding:20}}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:14}}>Registro problemi import</div>
            {(!registro || registro.length===0) ? (
              <div style={{fontSize:13,color:T.sub,marginBottom:16}}>Nessun problema registrato finora.</div>
            ) : (
              <div style={{maxHeight:440,overflowY:"auto",marginBottom:14}}>
                {registro.slice().reverse().map((sess,si)=>(
                  <div key={si} style={{marginBottom:16}}>
                    <div style={{fontSize:11,fontWeight:800,color:T.sub,marginBottom:6}}>
                      {new Date(sess.ts).toLocaleString("it-IT")}
                    </div>
                    {sess.mancanti?.length>0 && (
                      <div style={{background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:8}}>
                        <div style={{fontSize:12,fontWeight:800,color:"#ef4444",marginBottom:6}}>
                          ⚠️ {sess.mancanti.length} senza modello corrispondente
                        </div>
                        {sess.mancanti.map((m,i)=>(
                          <div key={i} style={{fontSize:17,color:"#000",padding:"5px 0",
                            borderBottom: i<sess.mancanti.length-1?"1px solid #ddd":"none"}}>
                            {fmtDataIT(m.data)} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(H24)"}
                          </div>
                        ))}
                      </div>
                    )}
                    {sess.sospetti?.length>0 && (
                      <div style={{background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10}}>
                        <div style={{fontSize:12,fontWeight:800,color:"#f59e0b",marginBottom:6}}>
                          🔶 {sess.sospetti.length} con titolo trovato ma orario non corrispondente
                        </div>
                        {sess.sospetti.map((m,i)=>(
                          <div key={i} style={{fontSize:17,color:"#000",padding:"5px 0",
                            borderBottom: i<sess.sospetti.length-1?"1px solid #ddd":"none"}}>
                            {fmtDataIT(m.data)} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(nessun orario nel file)"}
                            {" — "}{m.motivo==="ambiguo"?"più modelli con questo titolo":"orario diverso dal modello salvato"}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {registro?.length>0 && (
              <button onClick={()=>setConfermaCancellaRegistro(true)}
                style={{width:"100%",background:"none",border:"1px solid #ef4444",borderRadius:10,color:"#ef4444",
                  padding:"10px 0",fontWeight:800,fontSize:13,cursor:"pointer",marginBottom:10}}>
                Cancella registro
              </button>
            )}
            {confermaCancellaRegistro&&(
              <ConfermaEliminazione T={T} testo="Cancellare tutto il registro dei problemi di import?"
                onConferma={()=>{
                  setConfermaCancellaRegistro(false);
                  cancellaRegistroImportProblemi();
                  setRegistro([]);
                }}
                onAnnulla={()=>setConfermaCancellaRegistro(false)}/>
            )}
            <button onClick={()=>setStep("menu")}
              style={{width:"100%",background:"none",border:"none",color:T.sub,
                padding:"6px 0 0",fontWeight:700,fontSize:12,cursor:"pointer"}}>‹ Indietro</button>
          </div>
        )}

      </div>
    </div>
  );
}
// #endregion

export function ImportaRotazioniCondivise({T, accent, file, rotazioni, onImport, onClose}){
  const [errore, setErrore] = useState("");
  const [rotazioniFile, setRotazioniFile] = useState(null);
  const [importando, setImportando] = useState(false);
  const fileGestito = useRef(false);
  const tipi = new Set(["personalizzata", "domeniche", "reperibilita", "nlrs", "nlrs_scalante"]);

  useEffect(()=>{
    if(!file || fileGestito.current) return;
    fileGestito.current = true;
    if(!/\.json$/i.test(file.name)){
      setErrore("L’importazione delle rotazioni richiede il file JSON esportato dalla sezione Rotazioni.");
      return;
    }
    const reader = new FileReader();
    reader.onload = event=>{
      try{
        const dati = JSON.parse(String(event.target?.result || ""));
        if(!Array.isArray(dati) || dati.length===0) throw new Error("Il file deve contenere un elenco di rotazioni.");
        if(dati.some(rot=>!rot || typeof rot!=="object" || !tipi.has(rot.tipo) || typeof rot.titolo!=="string")){
          throw new Error("Il file contiene rotazioni non valide o un formato non supportato.");
        }
        setRotazioniFile(dati);
      }catch(err){
        setErrore(err?.message || "Il file JSON delle rotazioni non è valido.");
      }
    };
    reader.onerror = ()=>setErrore("Impossibile leggere il file JSON delle rotazioni.");
    reader.readAsText(file);
  }, [file]);

  async function confermaImportazione(){
    if(!rotazioniFile || importando) return;
    setImportando(true);
    try{
      const idEsistenti = new Set((rotazioni||[]).map(rot=>rot.id).filter(Boolean));
      const nuove = rotazioniFile
        .filter(rot=>!rot.id || !idEsistenti.has(rot.id))
        .map((rot, indice)=>({
          ...rot,
          id:rot.id || `rot_import_${Date.now().toString(36)}_${indice}`,
        }));
      const n = await onImport(nuove);
      setErrore(`Importate ${n} rotazioni. Quelle con ID già presente sono state ignorate.`);
      setRotazioniFile(null);
    }catch(err){
      setErrore(err?.message || "Non è stato possibile importare le rotazioni.");
    }finally{
      setImportando(false);
    }
  }

  return (
    <div style={{position:"fixed",inset:0,zIndex:100002,background:"rgba(0,0,0,0.8)",
      display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:T.surface,color:T.text,borderRadius:14,width:"100%",maxWidth:400,padding:20}}>
        <div style={{fontSize:16,fontWeight:900,marginBottom:8}}>Importa rotazioni</div>
        <div style={{fontSize:12,color:T.sub,overflowWrap:"anywhere",marginBottom:12}}>{file?.name}</div>
        {rotazioniFile&&(
          <div style={{fontSize:13,marginBottom:12}}>
            Trovate {rotazioniFile.length} rotazioni. L’importazione aggiunge le nuove senza sostituire quelle esistenti.
          </div>
        )}
        {errore&&<div role="status" style={{fontSize:12,color:errore.startsWith("Importate")?"#15803d":"#b91c1c",marginBottom:12}}>{errore}</div>}
        <div style={{display:"flex",gap:8}}>
          <button type="button" disabled={importando} onClick={onClose}
            style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,color:T.text,padding:11,fontWeight:700}}>
            Chiudi
          </button>
          <button type="button" disabled={!rotazioniFile||importando} onClick={confermaImportazione}
            style={{flex:1,background:accent,border:"none",borderRadius:10,color:"#fff",padding:11,fontWeight:800,opacity:rotazioniFile?1:0.5}}>
            {importando?"Importazione…":"Importa"}
          </button>
        </div>
      </div>
    </div>
  );
}

// #region SEZIONE 29: IMPORT TURNI DA OCR FOTO
// ═══════════════════════════════════════════════════════════════
// Preprocessing immagine per migliorare la lettura OCR: upscaling, scala di grigi
// pesata, binarizzazione con soglia adattiva (bianco/nero netto). Restituisce un
// nuovo File (stesso nome, tipo image/png) pronto per Tesseract.
async function preprocessaImmagine(file){
  const bitmap = await createImageBitmap(file);
  try{
    const SCALA = Math.min(3, 3000 / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * SCALA);
    const h = Math.round(bitmap.height * SCALA);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;

    sogliaAdattiva(px, w, h);
    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if(!blob) throw new Error("Impossibile preparare l'immagine per Tesseract.");
    return new File([blob], (file.name||"foto") + "-preproc.png", { type: "image/png" });
  }finally{
    bitmap.close();
  }
}

export function ImportaFotoDialog({T, accent, dark, modelliPersonali, modelliStella, nomeCalPersonale: nomePersonaleApp, nomeCalStella: nomeStellaApp, destinazione, modelliDi, importsRecenti, year: annoApp, month: meseApp, onClose, onConfirm: onConfirmProp, onDeleteImport, onSalvaConfronto, attesaPopup=false, chiuso=false, onAttivita, initialFile=null, initialTipo=null}){
  const [step, setStep] = useState(initialFile ? "upload" : "scegli-tipo"); // scegli-tipo | upload | ocr | lettura-pdf | incolla-json | riepilogo | resoconti | confronto
  const [tipoTabella, setTipoTabella] = useState(initialTipo); // "personale" | "stella"
  // I modelli usati dipendono dal tipo: personali -> calendario FU, Stella -> calendario COT.
  // File condiviso: mese, anno e calendario scelti dall'utente (fissati all'apertura).
  const [dest] = useState(()=>destinazione || null);
  const year = dest ? dest.anno : annoApp, month = dest ? dest.mese : meseApp;
  const nomeCalPersonale = dest ? dest.nomeCal : nomePersonaleApp;
  const nomeCalStella = dest ? dest.nomeCal : nomeStellaApp;
  const modelli = (dest ? modelliDi(dest.calId) : tipoTabella==="stella" ? modelliStella : modelliPersonali) || [];
  // Ogni conferma dice all'app a quale calendario destinare le righe.
  const onConfirm = (righe)=> onConfirmProp(righe, tipoTabella, dest);
  const [confermaEliminaImportId, setConfermaEliminaImportId] = useState(null);
  const [imgPreviewUrl, setImgPreviewUrl] = useState(null);
  const [statoMotori, setStatoMotori] = useState(null);
  const [errore, setErrore] = useState("");
  const [testoJsonIncollato, setTestoJsonIncollato] = useState("");
  const [promptCopiato, setPromptCopiato] = useState(false);
  const [nRigheAggiunte, setNRigheAggiunte] = useState(0);
  const [motoreFase, setMotoreFase] = useState(null); // "parallelo" | null (JSON)
  const [esitoMotore, setEsitoMotore] = useState("");
  // Stringa di avviso mostrata durante la lettura in background (nessuna finestra).
  const [avvisoBackground, setAvvisoBackground] = useState("");
  // Un resoconto per ogni lettore (testo PDF, Tesseract, Paddle), mostrati uno alla volta.
  const [resoconti, setResoconti] = useState([]);
  const [indiceResoconto, setIndiceResoconto] = useState(0);
  const [confrontoSalvato, setConfrontoSalvato] = useState(null);
  const [stepRitornoConfronto, setStepRitornoConfronto] = useState("scegli-tipo");
  // Esito dell'eliminazione di un'importazione (il tasto rosso deve dare un segno visibile).
  const [messaggioElimina, setMessaggioElimina] = useState("");
  // Avvisa l'app finche' c'e' lavoro o resoconti da mostrare: il dialogo non viene smontato.
  const inAttivita = step==="ocr" || step==="lettura-pdf" || step==="resoconti" || step==="confronto";
  useEffect(()=>{ onAttivita?.(inAttivita); }, [inAttivita]);
  useEffect(()=>()=>{ onAttivita?.(false); }, []);
  // Doppio controllo del PDF COT: null | { stato:"ok" } | { stato:"diverso"|"nonverificato", differenze, motivo, turni }
  const [verificaCot, setVerificaCot] = useState(null);
  // Dettaglio dell'ultima importazione; i turni OCR senza modello sono esclusi
  // prima del salvataggio, mentre il JSON mantiene i propri avvisi.
  const [risultatoImportOcr, setRisultatoImportOcr] = useState(null);
  // Il riepilogo mostra il dettaglio dell'ULTIMA importazione: si azzera quando si riparte.
  useEffect(()=>{
    if(step!=="riepilogo" && step!=="ocr" && step!=="lettura-pdf") impostaDettaglioImport(null);
  }, [step]);
  const [registroOcr, setRegistroOcr] = useState(null);
  const [confermaCancellaRegistroOcr, setConfermaCancellaRegistroOcr] = useState(false);
  const [importando, setImportando] = useState(false); // true durante l'elaborazione del JSON incollato, per disabilitare il pulsante e mostrare feedback visivo

  // Radici testo-foto -> titolo modello reale.
  const MAPPING_TURNI = [
    { radice: "prim", titoli: ["PRIMO","MATTINA"] },
    { radice: "second", titoli: ["SECONDO","POMERIGGIO"] },
    { radice: "terz", titoli: ["3°TURNO","3° TURNO"] },
    { radice: "nott", titoli: ["NOTTE"] },
  ];

  // Il riconoscimento del giorno (nome, data, mese in lettere, ISO...) sta in
  // 39-formato-giorno.js: lì si aggiungono le varianti nuove.
  // Righe che non sono un turno di lavoro: si ignorano senza segnalarle come non riconosciute.
  const RIGA_NON_TURNO = /riposo|assenza|non\s*lavoro|art\s*\.?\s*19/i;
  const PAROLA_TURNO_REGEX = /prim|second|terz|nott|riposo|assenza|lavoro|art\s*\.?\s*19/i;

  function trovaModelloPerTesto(testoLetto){
    const normalizza = valore => String(valore||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    const t = normalizza(testoLetto);
    if(!t) return null;

    // I titoli e le label devono coincidere come parole intere: le label brevi
    // (per esempio "P" e "S") non devono corrispondere a pezzi di altre parole.
    const modDiretto = modelli.find(m => {
      const tm = normalizza(m.titolo);
      const lm = normalizza(m.label);
      if(!tm && !lm) return false;
      return tm === t || lm === t || contieneFraseIntera(t, tm) || contieneFraseIntera(t, lm);
    });
    if(modDiretto) return modDiretto;

    // 2) Radici classiche, solo all'inizio di una parola.
    const match = MAPPING_TURNI.find(m=>new RegExp(`(^|[^a-z])${m.radice}[a-z]*($|[^a-z])`, "i").test(t));
    if(match){
      const titoloMod = (m)=>(m.titolo||"").toUpperCase();
      const mod = modelli.find(m=>match.titoli.some(tit=>titoloMod(m).includes(tit)));
      if(mod) return mod;
    }

    // 3) Orario di inizio (es. "06:00-14:00")
    const minutiInizio = estraiMinutiInizioFascia(t);
    if(minutiInizio!=null) return trovaModelloPerOrarioInizio(minutiInizio);
    return null;
  }

  // Passaggio 1: parsing riga-per-riga (split su \n).
  // Molto più robusto del regex globale quando ci sono turni uguali consecutivi,
  // perché ogni riga viene analizzata da sola e non può "fondersi" con la successiva.
  function parseRigaPerRiga(testo){
    const risultato = new Map(); // numGiorno -> testoTurno
    const linee = testo.split(/\r?\n/);
    for(let i=0;i<linee.length;i++){
      const linea = linee[i];
      const rc = riconosciInizioRiga(linea);
      if(!rc) continue;
      const numGiorno = rc.giorno;
      // il testo del turno è quello che resta sulla stessa riga dopo giorno/data
      let restoRiga = rc.resto.trim();
      // se sulla riga non resta nulla di utile (es. il turno è andato a capo, come
      // quando il motore legge ogni colonna della tabella come riga a sé), guarda
      // anche le righe successive, fino alla prossima riga-giorno
      if(rc.mese!=null && !PAROLA_TURNO_REGEX.test(restoRiga)){
        for(let k=i+1; k<=i+3 && k<linee.length && !riconosciInizioRiga(linee[k]) && !PAROLA_TURNO_REGEX.test(restoRiga); k++){
          restoRiga = (restoRiga + " " + linee[k]).trim();
        }
      } else if(restoRiga.length < 2 && linee[i+1]){
        restoRiga = (restoRiga + " " + linee[i+1]).trim();
      }
      if(restoRiga){
        risultato.set(numGiorno, restoRiga);
      }
    }
    return risultato;
  }

  // Passaggio 2: regex globale su tutto il testo, usato solo per riempire i buchi
  // lasciati dal passaggio 1 (es. quando l'OCR non mette a capo correttamente).
  function parseGlobale(testo){
    const risultato = new Map();
    for(const g of trovaGiorniInTesto(testo)){
      if(risultato.has(g.giorno)) continue;
      const mt = /^[^a-zA-Zàèéìòù]*([a-zA-Zàèéìòù°'\s]+)/.exec(g.resto);
      if(mt && mt[1].trim()) risultato.set(g.giorno, mt[1].trim());
    }
    return risultato;
  }

  // Esegue un singolo tentativo di lettura OCR su un file già pronto.
  // tipoTabella: "personale" (Primo/Secondo/Terzo/Notte, un modello per giorno)
  //           o "stella" (ricerca "stella" per fascia oraria, più modelli per giorno).
  async function tentativoOCR(file, onProgress, tipoTabella, motore){
    // I due motori vengono elaborati separatamente; il loro risultato è consolidato dopo.
    let data;
    try{
      data = await leggiConMotore(motore, file, onProgress);
    }catch(errMotore){
      segnalaErroreSoloLog(errMotore, motore==="paddle" ? "OCR PaddleOCR" : "OCR Tesseract (download modello linguistico)");
      const erroreRete = new Error(motore==="paddle"
        ? "Paddle non è riuscito a leggere la foto (modello non caricato o errore di lettura)."
        : "Impossibile caricare il modulo di lettura Tesseract (problema di connessione).");
      erroreRete.isErroreRete = true;
      throw erroreRete;
    }
    const testo = data.text || "";
    const parole = data.words || [];

    const daRigaPerRiga = parseRigaPerRiga(testo);
    const daGlobale = parseGlobale(testo);
    const numeriGiorno = new Set([...daRigaPerRiga.keys(), ...daGlobale.keys()]);

    // Il prospetto COT porta la data intera in ogni riga ("venerdi 1 gennaio 2027"): il mese e l'anno si
    // leggono dal PDF, non dal mese aperto nell'app (un prospetto di gennaio aperto a dicembre e' gennaio).
    let annoUso = year, meseUso = month, periodoRilevato = null;
    if(tipoTabella==="stella" && !dest){
      const p = periodoDaTestoOcr(testo);
      if(p){
        meseUso = p.mese;
        annoUso = annoPerMese(p.mese, p.anno, month, year);
        periodoRilevato = { mese:meseUso, anno:annoUso };
      }
    }
    const mm = String(meseUso+1).padStart(2,"0");
    const righeElaborate = [];

    if(tipoTabella==="stella"){
      // Percorso per posizione: serve la Y di ogni riga-data nota, dedotta
      // dalle parole che compongono il numero di giorno riconosciuto da
      // riconosciInizioRiga (stesso riconoscimento del parsing testuale, ma qui si cerca
      // la parola-numero corrispondente dentro `parole` per prenderne la Y).
      const numeroGiorniRigheData = [];
      for(const numGiorno of numeriGiorno){
        const paroleNumero = parole.find(w=>{
          const t=(w.text||"").replace(/\D/g,"");
          return t && parseInt(t,10)===numGiorno;
        });
        if(paroleNumero){
          const yCentro = (paroleNumero.bbox.y0+paroleNumero.bbox.y1)/2;
          numeroGiorniRigheData.push([numGiorno, yCentro]);
        }
      }
      const { righeStella: trovati } = trovaRigheStellaPerPosizione(parole, numeroGiorniRigheData);
      for(const r of trovati){
        const dd = String(r.numGiorno).padStart(2,"0");
        righeElaborate.push({ dateKey: `${annoUso}-${mm}-${dd}`, modelloId: r.modelloId });
      }
    }else{
      for(const numGiorno of numeriGiorno){
        const testoTurno = daRigaPerRiga.get(numGiorno) || daGlobale.get(numGiorno);
        if(RIGA_NON_TURNO.test(testoTurno||"")) continue;
        const dd = String(numGiorno).padStart(2,"0");
        const dateKey = `${year}-${mm}-${dd}`;
        const mod = trovaModelloPerTesto(testoTurno);
        if(!mod) continue;
        righeElaborate.push({ dateKey, modelloId: mod.id });
      }
    }

    return { righeElaborate, periodo:periodoRilevato };
  }

  // Legge tutte le pagine con un motore. Se una pagina del prospetto COT non da' righe, la riprova girata
  // di 90/270/180 gradi (le scansioni arrivano spesso di traverso); la rotazione che funziona si prova
  // per prima sulle pagine dopo. Le righe delle pagine si uniscono.
  async function leggiPagineConMotore(pagine, motore, tipoTabella, onProgress){
    const liste = [];
    const note = [];
    let periodo = null;
    let preferita = 0;
    for(let numero=0; numero<pagine.length; numero++){
      const pagina = pagine[numero];
      let scelta = null;
      let trovataConGradi = null;
      for(const gradi of ordineRotazioni(preferita)){
        let img = pagina;
        if(gradi){
          try{ img = await ruotaImmagine(pagina, gradi); }catch{ continue; }
        }
        const input = motore==="tesseract" ? await preprocessaImmagine(img) : img;
        const r = await tentativoOCR(input, onProgress, tipoTabella, motore);
        if(!scelta) scelta = r;
        if(r.righeElaborate.length){ scelta = r; preferita = gradi; trovataConGradi = gradi; break; }
        if(tipoTabella!=="stella") break;
      }
      // Cosa e' successo alla pagina, per il registro: girata per poterla leggere, o illeggibile in ogni verso.
      if(trovataConGradi){
        if(trovataConGradi!==0) note.push(`Pagina ${numero+1}: girata di ${trovataConGradi}° (la scansione era di traverso) e letta: ${scelta.righeElaborate.length} righe`);
      }else if(tipoTabella==="stella"){
        note.push(`Pagina ${numero+1}: nessuna riga letta, nemmeno girandola di 90°, 270° e 180°`);
      }
      liste.push(scelta.righeElaborate);
      periodo = periodo || scelta.periodo;
    }
    return { righeElaborate: uniscRighePagine(liste), periodo, note };
  }

  const NOME_MOTORE = { pdf:"Testo PDF", tesseract:"Tesseract", paddle:"PaddleOCR" };

  async function handleFile(file){
    setImgPreviewUrl(URL.createObjectURL(file));
    await eseguiMotori(file);
  }

  // Lettura in background, un passaggio dietro l'altro (mai in parallelo, per non
  // saturare memoria e thread dell'app): 1 testo PDF (gia' fatto dal chiamante),
  // 2 Tesseract, 3 PaddleOCR. Nessuna finestra, solo una stringa di avviso.
  const respira = ()=>new Promise(r=>setTimeout(r, 60));

  async function eseguiMotori(file, righePdf = [], haTesto = false, motivoTesto = ""){
    if(!file) return;
    const pagine = Array.isArray(file) ? file : [file];
    setMotoreFase("parallelo"); // etichetta storica: abilita il pannello dei motori nel riepilogo
    setErrore("");
    setEsitoMotore("");
    setStep("ocr");
    setStatoMotori(Object.fromEntries(MOTORI_OCR.map(motore=>[
      motore, { stato:"In attesa", progresso:0, righe:0, errore:"" }
    ])));
    setRisultatoImportOcr(null);
    setNRigheAggiunte(0);
    impostaDettaglioImport(null);
    const aggiornaStatoMotore = (motore, aggiornamento) => {
      setStatoMotori(prev=>({...prev, [motore]:{...(prev?.[motore]||{}), ...aggiornamento}}));
    };
    const totale = MOTORI_OCR.length + (haTesto ? 1 : 0);
    const risultati = [];
    const elencoResoconti = [];
    let totaleAggiunti = 0;
    let esitoFinale = "riepilogo";
    // Importa subito le righe di UN lettore (niente fusione tra lettori) e ne conserva il resoconto.
    const importaPerLettore = async (chiave, righe, errore = "", righeImportabili = righe, esclusePdf = [])=>{
      let aggiunti = [], invariati = [], nonRiconosciuti = [], erroreImport = "";
      let importId = null;
      if(righeImportabili.length){
        try{
          const nAgg = (await onConfirm(righeImportabili)) || 0;
          totaleAggiunti += nAgg;
          const d = leggiDettaglioImport();
          aggiunti = d?.aggiunti || []; invariati = d?.invariati || []; nonRiconosciuti = d?.errori || [];
          if(aggiunti.length) importId = d?.importId || null;
        }catch(errImport){
          segnalaErroreSoloLog(errImport, `Importazione turni letti da ${NOME_MOTORE[chiave]}`);
          erroreImport = errImport?.message || "Non è stato possibile salvare i turni letti.";
        }
      }
      elencoResoconti.push({
        nome:NOME_MOTORE[chiave], trovati:righe.length, errore:errore || erroreImport,
        aggiunti, invariati, nonRiconosciuti,
        esclusePdf, importId,
        trovatiElenco:righe.map(r=>({ data:r.dateKey, titolo:modelli.find(m=>m.id===r.modelloId)?.titolo || "(modello?)" })),
      });
      try{
        registraAttivita(`Import foto (${NOME_MOTORE[chiave]})`, `${aggiunti.length} aggiunti, ${invariati.length} già presenti, ${righe.length} letti`, {
          dettagli:[`Letti: ${righe.length}`, `Aggiunti: ${aggiunti.length}`, `Già presenti (non riscritti): ${invariati.length}`,
            ...aggiunti.map(a=>`Aggiunto: ${a.data ? fmtDataIT(a.data) : "?"} — ${a.titolo||""}`),
            ...esclusePdf.map(a=>`Escluso perché discordante dal testo PDF: ${a.data ? fmtDataIT(a.data) : "?"} — ${a.titolo||""}`),
            ...(errore||erroreImport ? [`Errore: ${errore||erroreImport}`] : [])],
          origine:`Import foto (${NOME_MOTORE[chiave]})`, esito:(errore||erroreImport) ? "Errore" : "Completato"
        });
      }catch{}
    };
    // Il terzo lettore (testo del PDF) non c'e' sempre: se non ha potuto leggere, lo dice col motivo,
    // cosi' si vede che fine ha fatto e perche'.
    if(!haTesto && motivoTesto){
      elencoResoconti.push({
        nome:NOME_MOTORE.pdf, trovati:0, errore:`Non ha potuto leggere il testo del PDF: ${motivoTesto}.`,
        aggiunti:[], invariati:[], nonRiconosciuti:[], esclusePdf:[], importId:null, trovatiElenco:[],
      });
      try{
        registraAttivita("Import PDF (testo PDF)", `Non ha potuto leggere il testo del PDF: ${motivoTesto}`, {
          dettagli:[`Motivo: ${motivoTesto}`], origine:"Import PDF", esito:"Errore",
        });
      }catch{}
    }
    try{
      if(haTesto) await importaPerLettore("pdf", righePdf);
      for(let i=0;i<MOTORI_OCR.length;i++){
        const motore = MOTORI_OCR[i];
        setAvvisoBackground(`Lettura PDF in corso… passo ${i+1+(haTesto?1:0)} di ${totale} · ${NOME_MOTORE[motore]}`);
        aggiornaStatoMotore(motore, { stato:"In elaborazione", progresso:0 });
        await respira();
        try{
          const risultato = await leggiPagineConMotore(pagine, motore, tipoTabella, progresso=>aggiornaStatoMotore(motore, { progresso }));
          if(risultato.note.length){
            try{
              registraAttivita(`Import PDF (${NOME_MOTORE[motore]}): orientamento`, risultato.note.join("; "), {
                dettagli:risultato.note, origine:"Import PDF", esito:"Completato",
              });
            }catch{}
          }
          if(risultato.periodo && (risultato.periodo.mese!==month || risultato.periodo.anno!==year)){
            try{
              registraAttivita(`Import PDF (${NOME_MOTORE[motore]}): periodo`, `Periodo letto dal PDF: mese ${risultato.periodo.mese+1}/${risultato.periodo.anno} (nell'app era aperto ${month+1}/${year})`, {
                dettagli:[`Periodo letto dal PDF: ${risultato.periodo.mese+1}/${risultato.periodo.anno}`, `Mese aperto nell'app: ${month+1}/${year}`],
                origine:"Import PDF", esito:"Completato",
              });
            }catch{}
          }
          aggiornaStatoMotore(motore, {
            stato:risultato.righeElaborate.length ? "Completato" : "Nessun turno riconosciuto",
            progresso:100,
            righe:risultato.righeElaborate.length,
          });
          risultati.push({ motore, righe:risultato.righeElaborate });
          const usaTestoPdfComeRiferimento = haTesto && righePdf.length>0 && tipoTabella==="personale";
          const righeImportabili = usaTestoPdfComeRiferimento
            ? filtraRigheOcrConTestoPdf(risultato.righeElaborate, righePdf)
            : risultato.righeElaborate;
          const esclusePdf = usaTestoPdfComeRiferimento
            ? risultato.righeElaborate.filter(r=>!righeImportabili.includes(r)).map(r=>({
              data:r.dateKey,
              titolo:modelli.find(m=>m.id===r.modelloId)?.titolo || "(modello?)",
            }))
            : [];
          await importaPerLettore(motore, risultato.righeElaborate, "", righeImportabili, esclusePdf);
        }catch(err){
          segnalaErroreSoloLog(err, `OCR lettura foto (${NOME_MOTORE[motore]})`);
          const msg = err && (err.isErroreRete || err.isErroreImport)
            ? err.message
            : `Errore durante la lettura della foto con ${NOME_MOTORE[motore]}.`;
          aggiornaStatoMotore(motore, { stato:"Errore", progresso:100, errore:msg });
          risultati.push({ motore, righe:[], errore:msg });
          await importaPerLettore(motore, [], msg);
        }
        await respira();
      }

      const motoriFalliti = risultati.filter(r=>r.errore);
      const confronto = confrontaResocontiLettori(elencoResoconti);
      const normalizzaTitolo = valore => String(valore||"").normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      const importazionePdfEsistente = haTesto && righePdf.length>0 && tipoTabella==="personale"
        ? (importsRecenti||[]).find(imp=>{
          if(imp.count!==righePdf.length || (imp.calName&&imp.calName!==nomeCalPersonale)) return false;
          const presenti = new Set((imp.eventi||[]).map(ev=>
            `${ev.d}|${normalizzaTitolo(ev.l)}`));
          return righePdf.every(r=>{
            const modello = modelli.find(m=>m.id===r.modelloId);
            return presenti.has(`${r.dateKey}|${normalizzaTitolo(modello?.titolo)}`)
              || presenti.has(`${r.dateKey}|${normalizzaTitolo(modello?.label)}`);
          });
        })
        : null;
      const importIdPdfNuovo = elencoResoconti.find(r=>r.nome===NOME_MOTORE.pdf&&r.importId)?.importId;
      const importIdConfronto = importazionePdfEsistente?.importId
        || importIdPdfNuovo
        || (!haTesto ? elencoResoconti.find(r=>r.importId)?.importId : null);
      if(importIdConfronto&&onSalvaConfronto) await onSalvaConfronto(importIdConfronto, confronto);
      setNRigheAggiunte(totaleAggiunti);
      setRisultatoImportOcr({ mancanti:[], sospetti:[], conflitti:0, righeUniche:0, motori:[] });
      setResoconti(elencoResoconti);
      setIndiceResoconto(0);
      esitoFinale = "resoconti";
      if(motoriFalliti.length===MOTORI_OCR.length) setEsitoMotore("Nessuno dei due motori OCR è riuscito a completare la lettura.");
    }catch(errGenerale){
      // Rete di sicurezza: un errore imprevisto non deve mai lasciare l'app in attesa.
      segnalaErroreSoloLog(errGenerale, "Lettura PDF/foto in background");
      setEsitoMotore(errGenerale?.message || "Lettura non completata.");
    }finally{
      setAvvisoBackground("");
      setStep(esitoFinale);
    }
  }

  // Disegna il PDF in un'immagine e avvia entrambi i motori OCR in parallelo.
  async function avviaOcrDaPdf(file, righePdf = [], haTesto = false, motivoTesto = ""){
    setErrore("");
    setEsitoMotore("");
    setStep("lettura-pdf");
    let immagine;
    try{
      immagine = await renderPdfInImmagini(file);
    }catch(errRender){
      segnalaErroreSoloLog(errRender, "Disegno del PDF in immagine");
      if(righePdf.length){
        try{
          const n = (await onConfirm(righePdf)) || 0;
          setNRigheAggiunte(n);
          setRisultatoImportOcr({
            mancanti:[], sospetti:[], conflitti:0, righeUniche:righePdf.length,
            motori:[{ nome:NOME_MOTORE.pdf, righe:righePdf.length, errore:"" }],
          });
          setMotoreFase("parallelo");
          setEsitoMotore("Impossibile preparare la pagina per Tesseract e Paddle; sono stati salvati i turni letti dal testo PDF.");
          setStep("riepilogo");
        }catch(errImport){
          segnalaErroreSoloLog(errImport, "Importazione dei turni letti dal testo PDF");
          setErrore(errImport?.message || "Non è stato possibile salvare i turni letti dal testo PDF.");
          setStep("upload");
        }
      }else{
        setErrore("Non sono riuscito a preparare il PDF per Tesseract e Paddle.");
        setStep("upload");
      }
      return;
    }
    await eseguiMotori(immagine, righePdf, haTesto, motivoTesto);
  }

  async function handleFilePdf(file){
    setMotoreFase(null);
    setEsitoMotore("");
    setErrore("");
    setAvvisoBackground("Lettura PDF in corso… passo 1 di 3 · testo PDF");
    setStep("lettura-pdf");

    // I turni letti dal testo PDF vengono consolidati con i risultati OCR
    // prima dell'unica importazione.
    if(file.type==="application/pdf" && tipoTabella==="personale"){
      try{
        const r = await leggiPdfCalendarioTurni(file);
        if(r.ok){
          const righeLocali = [];
          for(const t of r.turni){
            const mod = trovaModelloPerTesto(t.turno);
            if(!mod) continue;
            righeLocali.push({ dateKey: t.data, modelloId: mod.id });
          }
          await avviaOcrDaPdf(file, righeLocali, true);
          return;
        }
      }catch(errPdf){
        segnalaErroreSoloLog(errPdf, "Lettura PDF locale (pdf.js)");
        if(errPdf?.isErroreImport){ setErrore(errPdf.message); setStep("upload"); return; }
      }
    }

    // PDF del prospetto COT (Stella): lettura diretta del testo con le
    // coordinate (incrocio riga=giorno / colonna=fascia), senza API.
    if(file.type==="application/pdf" && tipoTabella==="stella"){
      let motivoTesto = "";
      try{
        setVerificaCot(null);
        const r = await leggiPdfCotStella(file);
        if(r.ok){
          if(r.verificato){
            setVerificaCot({ stato:"ok" });
            const fatto = await elaboraJsonParsed({ turni_stella: r.turni_stella });
            if(!fatto) setStep("upload");
            return;
          }
          // I due metodi non coincidono (o il secondo non ha potuto leggere):
          // non importo, chiedo conferma mostrando le differenze.
          setVerificaCot({
            stato: r.differenze ? "diverso" : "nonverificato",
            differenze: r.differenze || [],
            motivo: r.motivoNonVerificato || "",
            turni: r.turni_stella,
          });
          setImportando(false);
          setStep("conferma-cot");
          return;
        }
        motivoTesto = r.motivo || "il testo del PDF non è nel formato del prospetto COT";
      }catch(errCot){
        segnalaErroreSoloLog(errCot, "Lettura PDF COT locale (pdf.js)");
        motivoTesto = errCot?.message || "errore nella lettura del testo del PDF";
      }
      setImportando(false);
      await avviaOcrDaPdf(file, [], false, motivoTesto);
      return;
    }

    await avviaOcrDaPdf(file);
  }

  const fileCondivisoGestito = useRef(false);
  useEffect(()=>{
    if(!initialFile || fileCondivisoGestito.current) return;
    fileCondivisoGestito.current = true;
    const nomeFile = String(initialFile.name || "").toLowerCase();
    const mime = initialFile.type || "";
    const isPdf = mime === "application/pdf" || nomeFile.endsWith(".pdf");
    const isImage = mime.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|tif{1,2})$/i.test(nomeFile);
    setImgPreviewUrl(isImage ? URL.createObjectURL(initialFile) : null);
    if(isPdf) handleFilePdf(initialFile);
    else if(isImage) handleFile(initialFile);
    else setErrore("Per leggere turni personali o Stella, condividi un PDF o un’immagine.");
  }, [initialFile]);

  // Converte "1 agosto 2026" -> "2026-08-01". Tollerante a maiuscole/minuscole
  // e a piccole variazioni di spaziatura. Restituisce null se non riconosciuta.
  function dataItalianaToISO(testo){
    const MESI_IT = ["gennaio","febbraio","marzo","aprile","maggio","giugno",
      "luglio","agosto","settembre","ottobre","novembre","dicembre"];
    const m = /^(\d{1,2})\s+([a-zàèéìòù]+)\s+(\d{4})$/i.exec((testo||"").trim());
    if(!m) return null;
    const giorno = parseInt(m[1], 10);
    const indiceMese = MESI_IT.indexOf(m[2].toLowerCase());
    if(indiceMese<0) return null;
    const anno = m[3];
    return `${anno}-${String(indiceMese+1).padStart(2,"0")}-${String(giorno).padStart(2,"0")}`;
  }

  // Estrae l'orario di inizio (in minuti) dalla chiave di una fascia oraria,
  // es. "00.00_06.30" o "6.00-12.15" o "06:00_12:30" -> minuti dall'inizio inizio fascia.
  // Tollerante a "." ":" o "-" come separatore ore/minuti, e a "_" "-" tra inizio e fine.
  function estraiMinutiInizioFascia(chiave){
    const primaParte = (chiave||"").split(/[_]/)[0].trim();
    const m = /^(\d{1,2})[.:h]?(\d{2})?/.exec(primaParte);
    if(!m) return null;
    const ore = parseInt(m[1], 10);
    const minuti = m[2] ? parseInt(m[2], 10) : 0;
    return ore*60 + minuti;
  }

  // Trova, tra i modelli del calendario corrente, quello il cui orario di
  // inizio (m.inizio, già in formato HH:MM) è più vicino ai minuti richiesti,
  // entro la tolleranza data (default 30 minuti, come da fasce indicative).
  // Trova, tra i modelli del calendario corrente, quello il cui orario di
  // inizio (m.inizio, già in formato HH:MM) è più vicino ai minuti richiesti,
  // entro la tolleranza data (default 30 minuti, come da fasce indicative).
  function trovaModelloPerOrarioInizio(minutiRichiesti, tolleranzaMinuti=30){
    if(minutiRichiesti==null) return null;
    let migliore = null, distanzaMigliore = Infinity;
    for(const mod of modelli){
      if(!mod.inizio) continue;
      const minMod = oraInMinuti(mod.inizio);
      if(minMod==null) continue;
      const distanza = Math.min(Math.abs(minMod-minutiRichiesti), 1440-Math.abs(minMod-minutiRichiesti));
      if(distanza < distanzaMigliore){
        distanzaMigliore = distanza;
        migliore = mod;
      }
    }
    return distanzaMigliore<=tolleranzaMinuti ? migliore : null;
  }

  // Analizza le parole OCR (con coordinate) per trovare, per ogni occorrenza di
  // "stella", a quale COLONNA della tabella appartiene in base alla posizione X,
  // e a quale GIORNO appartiene in base alla posizione Y (riga più vicina che
  // contiene una data riconosciuta). Le colonne vengono dedotte clusterizzando
  // le X di TUTTE le parole della pagina (non solo "stella"): si assume che le
  // colonne siano bande verticali con poco spazio vuoto tra il testo di una
  // banda e l'altra, separate da vuoti più ampi (i bordi della tabella).
  // Le colonne trovate vengono poi assegnate ai modelli del calendario in
  // ordine di posizione sinistra->destra = ordine di orario di inizio crescente
  // (assunzione: nelle tabelle Stella le fasce orarie procedono così, come
  // osservato negli screenshot forniti).
  // LIMITE NOTO: dipende dalla qualità delle coordinate restituite da Tesseract,
  // che su foto storte/sfocate/a bassa risoluzione possono essere imprecise.
  // Verificare sempre il risultato dopo l'import su foto nuove.
  function trovaRigheStellaPerPosizione(words, numeroGiorniRigheData){
    if(!words || words.length===0) return [];

    // 1) Clusterizza le X di tutte le parole per dedurre i confini delle colonne.
    //    Ordina i centri X, poi taglia dove c'è un salto ampio rispetto alla
    //    larghezza media delle parole (gap = probabile bordo di colonna).
    const centriX = words.map(w=>(w.bbox.x0+w.bbox.x1)/2).sort((a,b)=>a-b);
    const larghezzaMediaParola = words.reduce((acc,w)=>acc+(w.bbox.x1-w.bbox.x0),0)/words.length;
    const sogliaSalto = larghezzaMediaParola*3; // gap oltre 3x la larghezza media parola = nuova colonna
    const confiniColonne = [];
    for(let i=1;i<centriX.length;i++){
      if(centriX[i]-centriX[i-1] > sogliaSalto){
        confiniColonne.push((centriX[i]+centriX[i-1])/2);
      }
    }
    // Le colonne sono gli intervalli tra i confini trovati (+ i due estremi).
    const bordi = [-Infinity, ...confiniColonne, Infinity];
    const numColonne = bordi.length-1;
    const colonnaDiX = (x)=>{
      for(let c=0;c<numColonne;c++){ if(x>=bordi[c] && x<bordi[c+1]) return c; }
      return numColonne-1;
    };

    // 2) Modelli ordinati per orario di inizio crescente, assunti corrispondere
    //    da sinistra a destra alle colonne trovate.
    const modelliOrdinati = [...modelli]
      .filter(m=>m.inizio)
      .sort((a,b)=>(oraInMinuti(a.inizio)??0) - (oraInMinuti(b.inizio)??0));

    // 3) Per ogni parola "stella" trovata, determina colonna (-> modello) e riga
    //    (-> giorno, tramite la Y della parola più vicina a una riga-data nota).
    const risultati = [];
    const mancantiGeometria = []; // "stella" trovata ma colonna/riga non determinabile
    const paroleStella = words.filter(w=>/stella/i.test(w.text));
    for(const w of paroleStella){
      const centroX = (w.bbox.x0+w.bbox.x1)/2;
      const centroY = (w.bbox.y0+w.bbox.y1)/2;
      const colonna = colonnaDiX(centroX);
      const mod = modelliOrdinati[colonna];
      if(!mod){
        mancantiGeometria.push({ data:"", titolo:`"stella" in colonna ${colonna} (nessun modello con orario in quella posizione)`, oraInizio:"", oraFine:"" });
        continue;
      }
      // trova la riga-data (numeroGiorno) la cui Y è più vicina al centroY di "stella"
      let giornoVicino = null, distanzaY = Infinity;
      for(const [numGiorno, yRiga] of numeroGiorniRigheData){
        const d = Math.abs(yRiga-centroY);
        if(d<distanzaY){ distanzaY = d; giornoVicino = numGiorno; }
      }
      if(giornoVicino==null){
        mancantiGeometria.push({ data:"", titolo:`"stella" per ${mod.titolo} (nessuna riga-data vicina riconosciuta)`, oraInizio:"", oraFine:"" });
        continue;
      }
      risultati.push({ numGiorno: giornoVicino, modelloId: mod.id });
    }
    return { righeStella: risultati, mancantiStella: mancantiGeometria };
  }


  // Testo del prompt da incollare in Claude (insieme al PDF/foto del mese),
  // diverso a seconda del tipo di tabella scelto all'inizio.
  function costruisciPromptClaude(){
    const meseNome = NOMI_MESI_IT[month];
    if(tipoTabella==="stella"){
      return `Dal PDF allegato (prospetto pattuglie autoradio COT) estrai SOLO le occorrenze di "Stella" in ognuna delle 5 fasce orarie (00.00, 06.00, 12.00, 14.30, 17.45). Rispondi solo con questo JSON, senza altro testo:

{"turni_stella":{"00.00_06.30":[...],"06.00_12.30":[...],"12.00_18.30":[...],"14.30_21.00":[...],"17.30_24.00":[...]}}

Le date nel formato "3 ${meseNome.toLowerCase()} ${year}". Leggi riga per riga e colonna per colonna, senza saltare celle. Se una cella e' illeggibile o vuota (trattino), ignorala.`;
    }
    return `Dalla tabella allegata (foto o PDF dei miei turni personali di ${meseNome} ${year}) estrai per ogni giorno il turno (Primo, Secondo, Terzo o Notte). Rispondi solo con questo JSON, senza altro testo:

[{"data":"${year}-${String(month+1).padStart(2,"0")}-01","turno":"Primo"},{"data":"${year}-${String(month+1).padStart(2,"0")}-02","turno":"Notte"}]

Una riga per ogni giorno con un turno. La data in formato YYYY-MM-DD. Nel campo "turno" usa solo una di queste parole: Primo, Secondo, Terzo, Notte. Leggi riga per riga senza saltare giorni. Ignora riposi, ferie e giorni senza turno.`;
  }

  async function copiaPromptClaude(){
    try{
      await navigator.clipboard.writeText(costruisciPromptClaude());
      setPromptCopiato(true);
      setTimeout(()=>setPromptCopiato(false), 2500);
    }catch(e){
      setErrore("Non sono riuscito a copiare il prompt negli appunti.");
    }
  }

  async function handleImportaJsonIncollato(){
    if(importando) return; // guardia esplicita: ignora click ripetuti mentre un'importazione è già in corso
    setImportando(true);
    setErrore("");
    setRisultatoImportOcr(null);
    let parsed;
    try{
      parsed = JSON.parse(estraiJsonDaTesto((testoJsonIncollato||"").trim()));
    }catch(err){
      setErrore("Il testo incollato non è un JSON valido. Controlla di aver copiato tutto, comprese le parentesi { } o [ ].");
      setImportando(false);
      return;
    }

    await elaboraJsonParsed(parsed);
  }

  // Elabora un JSON già interpretato (incollato a mano oppure ricavato
  // dalla lettura locale del PDF COT). Restituisce true se ha importato.
  async function elaboraJsonParsed(parsed){
    setMotoreFase(null);
    setEsitoMotore("");
    setImportando(true);
    const righeElaborate = [];
    // Stesso schema di ImportaTurniJsonDialog (righe scartate tracciate con
    // motivo, non solo ignorate con continue), così anche questo flusso
    // alimenta il registro persistente condiviso invece di perdere
    // silenziosamente l'informazione su cosa non è stato importato.
    const mancanti = [];
    const sospetti = [];

    if(Array.isArray(parsed)){
      // Formato "piatto": [{"data":"2026-07-01","turno":"Primo"}, ...] o con "titolo", "nome", "modello", ecc.
      for(const t of parsed){
        if(!t) continue;
        const titoloStr = typeof t.titolo==="string" ? t.titolo : (typeof t.turno==="string" ? t.turno : (typeof t.nome==="string" ? t.nome : (typeof t.modello==="string" ? t.modello : (typeof t.title==="string" ? t.title : ""))));
        const dataStrRaw = typeof t.data==="string" ? t.data : (typeof t.date==="string" ? t.date : "");
        let dataIso = dataItalianaToISO(dataStrRaw) || dataStrRaw;
        const mSlash = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/.exec(dataStrRaw);
        if(mSlash){
          dataIso = `${mSlash[3]}-${mSlash[2].padStart(2,"0")}-${mSlash[1].padStart(2,"0")}`;
        }
        if(!dataIso || !titoloStr){
          sospetti.push({ data:dataStrRaw||"", titolo:titoloStr||"(riga malformata)", oraInizio:"", oraFine:"", motivo:"formato_riga_non_valido" });
          continue;
        }
        if(!/^\d{4}-\d{2}-\d{2}$/.test(dataIso)){
          sospetti.push({ data:dataIso, titolo:titoloStr, oraInizio:"", oraFine:"", motivo:"data_non_valida" });
          continue;
        }
        const mod = trovaModelloPerTesto(titoloStr);
        if(!mod){
          mancanti.push({ data:dataIso, titolo:titoloStr, oraInizio:"", oraFine:"" });
          continue;
        }
        righeElaborate.push({ dateKey: dataIso, modelloId: mod.id });
      }
    }else if(parsed && typeof parsed==="object"){
      // Formato "raggruppato per fascia oraria": un oggetto con un livello di
      // annidamento arbitrario (es. {"turni_stella": {"00.00_06.30": [date...]}})
      // dove le foglie sono array di date testuali italiane. Si scende
      // ricorsivamente finché non si trova un array: la CHIAVE che contiene
      // quell'array è trattata come fascia oraria da matchare per orario.
      const visita = (nodo)=>{
        if(Array.isArray(nodo)) return; // gestito dal chiamante tramite Object.entries
        if(nodo && typeof nodo==="object"){
          for(const [chiave, valore] of Object.entries(nodo)){
            if(Array.isArray(valore)){
              const minutiInizio = estraiMinutiInizioFascia(chiave);
              const mod = trovaModelloPerOrarioInizio(minutiInizio);
              if(!mod){
                for(const dataTesto of valore){
                  const iso = dataItalianaToISO(dataTesto) || dataTesto;
                  mancanti.push({ data:iso, titolo:`(fascia "${chiave}")`, oraInizio:"", oraFine:"" });
                }
                continue;
              }
              for(const dataTesto of valore){
                const iso = dataItalianaToISO(dataTesto);
                if(!iso){
                  sospetti.push({ data:dataTesto, titolo:mod.titolo, oraInizio:"", oraFine:"", motivo:"data_non_valida" });
                  continue;
                }
                righeElaborate.push({ dateKey: iso, modelloId: mod.id });
              }
            }else{
              visita(valore);
            }
          }
        }
      };
      visita(parsed);
    }else{
      setErrore("Formato JSON non riconosciuto.");
      setImportando(false);
      return false;
    }

    if(righeElaborate.length===0 && mancanti.length===0 && sospetti.length===0){
      setErrore("Nessun turno riconosciuto in questo JSON (controlla formato date, nomi turno, o orari delle fasce).");
      setImportando(false);
      return false;
    }
    let n = 0;
    try{
      n = righeElaborate.length>0 ? await onConfirm(righeElaborate) : 0;
    }catch(err){
      setErrore(err?.message || "Importazione non riuscita.");
      setImportando(false);
      return false;
    }
    registraProblemiImport(mancanti, sospetti);
    setNRigheAggiunte(n||0);
    setRisultatoImportOcr({ mancanti, sospetti });
    setImportando(false);
    setStep("riepilogo");
    return true;
  }

  // Durante la lettura: nessuna finestra, solo una stringa che non blocca l'app.
  if(step==="ocr"||step==="lettura-pdf"){
    return (
      <div style={{position:"fixed",top:"env(safe-area-inset-top, 0px)",left:0,right:0,zIndex:690,
        display:"flex",justifyContent:"center",pointerEvents:"none",padding:"6px 12px"}}>
        <div style={{background:"rgba(0,0,0,0.78)",color:"#fff",fontSize:12,fontWeight:700,
          borderRadius:12,padding:"6px 12px",maxWidth:"100%"}}>
          {avvisoBackground||"Lettura PDF in corso…"}
        </div>
      </div>
    );
  }
  // L'esito aspetta che l'utente chiuda i popup precedenti (errori in coda).
  if((step==="riepilogo"||step==="resoconti"||step==="confronto") && attesaPopup) return null;
  if(chiuso && step!=="resoconti" && step!=="confronto") return null;

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:700,
      display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
      onClick={step==="resoconti"||step==="confronto" ? undefined : onClose}>
      <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:420,maxHeight:"85vh",
        display:"flex",flexDirection:"column",boxShadow:"0 8px 32px rgba(0,0,0,0.3)"}}
        onClick={e=>e.stopPropagation()}>

        <div style={{padding:"18px 20px 12px",borderBottom:`1px solid ${T.border}`}}>
          <div style={{fontSize:16,fontWeight:900,color:T.text}}>📷 Importa da PDF o foto</div>
          <div style={{fontSize:12,color:"#444444",marginTop:2}}>
            {dest ? "Mese scelto" : "Mese in corso"}: {NOMI_MESI_IT[month]} {year}.{" "}
            {tipoTabella==="stella"
              ? `Turni Stella: vengono importati per fasce orarie (00.00, 06.00, 12.00, 14.30, 17.30) nel calendario ${nomeCalStella}.`
              : tipoTabella==="personale"
                ? `Turni personali: vengono importati solo Primo, Secondo, Terzo e Notturno nel calendario ${nomeCalPersonale}.`
                : ""}
          </div>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:16}}>

          {messaggioElimina&&(
            <div style={{background:"#f1f5f9",border:"1px solid #cbd5e1",borderRadius:10,padding:"8px 12px",marginBottom:10,fontSize:13,fontWeight:800,color:"#000"}}>{messaggioElimina}</div>
          )}
          {step==="scegli-tipo"&&(
            <div>
              <div style={{fontSize:13,color:"#1a1a1a",fontWeight:700,marginBottom:14}}>
                Che tipo di tabella stai importando?
              </div>
              <button onClick={()=>{ setTipoTabella("personale"); setStep("upload"); }}
                style={{display:"block",width:"100%",border:`2px dashed ${accent}`,borderRadius:12,
                  padding:"16px",textAlign:"center",cursor:"pointer",color:"#1a1a1a",fontSize:13,fontWeight:700,
                  background:"#ffffff",marginBottom:10}}>
                👤 Turni personali (Primo, Secondo, Terzo, Notte)
              </button>
              <button onClick={()=>{ setTipoTabella("stella"); setStep("upload"); }}
                style={{display:"block",width:"100%",border:`2px dashed ${accent}`,borderRadius:12,
                  padding:"16px",textAlign:"center",cursor:"pointer",color:"#1a1a1a",fontSize:13,fontWeight:700,
                  background:"#ffffff"}}>
                ⭐ Turni Stella (per fasce orarie)
              </button>
              <button onClick={()=>{ setRegistroOcr(leggiRegistroImportProblemi()); setStep("registro-ocr"); }}
                style={{display:"block",width:"100%",marginTop:10,border:"none",borderRadius:10,
                  padding:"10px 0",textAlign:"center",cursor:"pointer",color:T.sub,fontSize:12,fontWeight:700,
                  background:"transparent"}}>
                📋 Registro problemi import
              </button>

              {importsRecenti?.length>0 && (
                <div style={{marginTop:16}}>
                  <div style={{fontSize:11,fontWeight:800,color:T.sub,marginBottom:8,textTransform:"uppercase",letterSpacing:0.5}}>
                    Importazioni recenti
                  </div>
                  {importsRecenti.map(imp=>(
                    <div key={imp.calendarId+"|"+imp.importId} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                      padding:"10px 0",borderBottom:`1px solid ${T.border}`}}>
                      <DettaglioImport imp={imp} T={T} titolo={`${imp.count} eventi${imp.calName?` — ${imp.calName}`:""}`}
                        onApriConfronto={report=>{
                          setStepRitornoConfronto(step);
                          setConfrontoSalvato(report);
                          setStep("confronto");
                        }}/>
                      <button onClick={()=>setConfermaEliminaImportId(imp.calendarId+"|"+imp.importId)}
                        style={{background:"none",border:"none",color:"#ef4444",fontSize:18,cursor:"pointer",padding:4}}>🗑️</button>
                    </div>
                  ))}
                </div>
              )}
              {confermaEliminaImportId&&(()=>{
                const imp = (importsRecenti||[]).find(i=>(i.calendarId+"|"+i.importId)===confermaEliminaImportId);
                if(!imp) return null;
                return (
                  <ConfermaEliminazione T={T}
                    testo={`Eliminare tutti i ${imp.count} eventi di questa importazione (dal ${fmtDataIT(imp.minDate)} al ${fmtDataIT(imp.maxDate)})?`}
                    onConferma={async()=>{
                      setConfermaEliminaImportId(null);
                      setMessaggioElimina("⏳ Eliminazione in corso…");
                      try{
                        const n = await onDeleteImport(imp.importId, imp.calendarId);
                        setMessaggioElimina(`✅ Eliminati ${typeof n==="number" ? n : imp.count} eventi dal calendario`);
                      }catch(errElimina){
                        segnalaErroreSoloLog(errElimina, "Eliminazione importazione");
                        setMessaggioElimina("⚠️ Eliminazione non riuscita: vedi il Log");
                      }
                      setTimeout(()=>setMessaggioElimina(""), 6000);
                    }}
                    onAnnulla={()=>setConfermaEliminaImportId(null)}/>
                );
              })()}
            </div>
          )}

          {step==="registro-ocr"&&(
            <div>
              <div style={{fontSize:16,fontWeight:900,color:"#1a1a1a",marginBottom:14}}>Registro problemi import</div>
              {(!registroOcr || registroOcr.length===0) ? (
                <div style={{fontSize:13,color:T.sub,marginBottom:16}}>Nessun problema registrato finora.</div>
              ) : (
                <div style={{maxHeight:440,overflowY:"auto",marginBottom:14}}>
                  {registroOcr.slice().reverse().map((sess,si)=>(
                    <div key={si} style={{marginBottom:16}}>
                      <div style={{fontSize:11,fontWeight:800,color:T.sub,marginBottom:6}}>
                        {new Date(sess.ts).toLocaleString("it-IT")}
                      </div>
                      {sess.mancanti?.length>0 && (
                        <div style={{background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:8}}>
                          <div style={{fontSize:12,fontWeight:800,color:"#ef4444",marginBottom:6}}>
                            ⚠️ {sess.mancanti.length} senza modello corrispondente
                          </div>
                          {sess.mancanti.map((m,i)=>(
                            <div key={i} style={{fontSize:13,color:"#000",padding:"5px 0",
                              borderBottom: i<sess.mancanti.length-1?"1px solid #ddd":"none"}}>
                              {m.data?fmtDataIT(m.data):"(riga senza data)"} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(H24)"}
                            </div>
                          ))}
                        </div>
                      )}
                      {sess.sospetti?.length>0 && (
                        <div style={{background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10}}>
                          <div style={{fontSize:12,fontWeight:800,color:"#f59e0b",marginBottom:6}}>
                            🔶 {sess.sospetti.length} con titolo trovato ma orario non corrispondente
                          </div>
                          {sess.sospetti.map((m,i)=>(
                            <div key={i} style={{fontSize:13,color:"#000",padding:"5px 0",
                              borderBottom: i<sess.sospetti.length-1?"1px solid #ddd":"none"}}>
                              {m.data?fmtDataIT(m.data):"(riga senza data)"} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(nessun orario nel file)"}
                              {" — "}{m.motivo==="ambiguo"?"più modelli con questo titolo":m.motivo==="data_non_valida"?"data non riconosciuta":m.motivo==="formato_riga_non_valido"?"riga malformata":"orario diverso dal modello salvato"}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {registroOcr?.length>0 && (
                <button onClick={()=>setConfermaCancellaRegistroOcr(true)}
                  style={{width:"100%",background:"none",border:"1px solid #ef4444",borderRadius:10,color:"#ef4444",
                    padding:"10px 0",fontWeight:800,fontSize:13,cursor:"pointer",marginBottom:10}}>
                  Cancella registro
                </button>
              )}
              {confermaCancellaRegistroOcr&&(
                <ConfermaEliminazione T={T} testo="Cancellare tutto il registro dei problemi di import?"
                  onConferma={()=>{
                    setConfermaCancellaRegistroOcr(false);
                    cancellaRegistroImportProblemi();
                    setRegistroOcr([]);
                  }}
                  onAnnulla={()=>setConfermaCancellaRegistroOcr(false)}/>
              )}
              <button onClick={()=>setStep("scegli-tipo")}
                style={{width:"100%",background:"none",border:"none",color:T.sub,
                  padding:"6px 0 0",fontWeight:700,fontSize:12,cursor:"pointer"}}>‹ Indietro</button>
            </div>
          )}

          {step==="upload"&&(
            <>
              {errore&&(
                <div style={{background:"#ef444422",border:"1px solid #ef4444",borderRadius:8,
                  padding:"8px 10px",fontSize:12,color:"#ef4444",marginBottom:12}}>
                  {errore}
                </div>
              )}
              <label style={{display:"block",border:`2px dashed ${T.border}`,borderRadius:12,
                padding:"32px 16px",textAlign:"center",cursor:"pointer",color:"#1a1a1a",fontSize:13,fontWeight:700}}>
                Tocca per scegliere la foto della tabella
                <input type="file" accept="image/*" style={{display:"none"}}
                  onChange={e=>{ const f=e.target.files?.[0]; if(f) handleFile(f); }}/>
              </label>
              <label style={{display:"block",marginTop:10,border:`2px dashed ${accent}`,borderRadius:12,
                padding:"14px 16px",textAlign:"center",cursor:"pointer",color:"#1a1a1a",fontSize:13,fontWeight:700,
                background:"#ffffff"}}>
                📄 Importa da PDF
                <input type="file" accept="application/pdf" style={{display:"none"}}
                  onChange={e=>{ const f=e.target.files?.[0]; if(f){ setImgPreviewUrl(f.type.startsWith("image")?URL.createObjectURL(f):null); handleFilePdf(f); } }}/>
              </label>
              <button onClick={()=>{ setErrore(""); setStep("incolla-json"); }}
                style={{display:"block",width:"100%",marginTop:10,border:`2px dashed #666`,borderRadius:12,
                  padding:"14px 16px",textAlign:"center",cursor:"pointer",color:"#1a1a1a",fontSize:13,fontWeight:700,
                  background:"transparent"}}>
                📋 Incolla un JSON già pronto
              </button>
            </>
          )}

          {step==="incolla-json"&&(
            <div>
              {errore&&(
                <div style={{background:"#ef444422",border:"1px solid #ef4444",borderRadius:8,
                  padding:"8px 10px",fontSize:12,color:"#ef4444",marginBottom:12}}>
                  {errore}
                </div>
              )}
              <button onClick={copiaPromptClaude}
                style={{display:"block",width:"100%",marginBottom:12,border:`2px dashed ${accent}`,borderRadius:10,
                  padding:"10px 0",textAlign:"center",cursor:"pointer",color:"#1a1a1a",fontSize:12,fontWeight:700,
                  background:"#ffffff"}}>
                {promptCopiato ? "✅ Prompt copiato!" : (tipoTabella==="stella" ? "⭐ Copia prompt per Claude (Turni Stella)" : "👤 Copia prompt per Claude (Turni personali)")}
              </button>
              <div style={{fontSize:12,color:"#444444",marginBottom:8}}>
                Incolla qui l'array JSON con i turni, es: <code>[{"{"}"data":"2026-07-01","turno":"Primo"{"}"}]</code>
              </div>
              <textarea
                value={testoJsonIncollato}
                onChange={e=>setTestoJsonIncollato(e.target.value)}
                placeholder='[{"data":"2026-07-01","turno":"Primo"}]'
                style={{width:"100%",minHeight:160,borderRadius:10,border:`1px solid ${T.border}`,
                  background:T.s2,color:T.text,fontSize:12,fontFamily:"monospace",padding:10,
                  boxSizing:"border-box",resize:"vertical"}}
              />
              <div style={{display:"flex",gap:8,marginTop:12}}>
                <button onClick={()=>{ setStep("upload"); setErrore(""); }}
                  disabled={importando}
                  style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                    color:importando?T.border:T.sub,padding:"10px 0",
                    cursor:importando?"not-allowed":"pointer",fontWeight:700,fontSize:12}}>
                  Annulla
                </button>
                <button onClick={handleImportaJsonIncollato}
                  disabled={!testoJsonIncollato.trim()||importando}
                  style={{flex:1,background:importando?T.border:(testoJsonIncollato.trim()?accent:T.s2),border:"none",borderRadius:10,
                    color:importando?T.sub:(testoJsonIncollato.trim()?"#fff":T.sub),padding:"10px 0",
                    cursor:(testoJsonIncollato.trim()&&!importando)?"pointer":"not-allowed",fontWeight:700,fontSize:12}}>
                  {importando?"⏳ Importazione in corso…":"Importa"}
                </button>
              </div>

            </div>
          )}

          {step==="resoconti"&&resoconti[indiceResoconto]&&(()=>{
            const r = resoconti[indiceResoconto];
            return (
              <div style={{textAlign:"left"}}>
                <div style={{fontSize:12,color:"#555",fontWeight:800,marginBottom:6}}>
                  Lettore {indiceResoconto+1} di {resoconti.length}
                </div>
                <div style={{fontSize:16,fontWeight:900,color:"#000",marginBottom:10}}>{r.nome}</div>
                {r.errore&&<div style={{fontSize:13,color:"#b91c1c",fontWeight:700,marginBottom:8}}>⚠️ {r.errore}</div>}
                {!r.errore&&r.trovati===0&&<div style={{fontSize:13,color:"#92400e",fontWeight:700,marginBottom:8}}>Non ha letto nessun turno.</div>}
                <div style={{fontSize:14,color:"#000",lineHeight:1.7,marginBottom:10}}>
                  Turni trovati: <strong>{r.trovati}</strong><br/>
                  ✅ Aggiunti al calendario: <strong>{r.aggiunti.length}</strong><br/>
                  ⏸️ Non aggiunti perché già presenti: <strong>{r.invariati.length}</strong><br/>
                  ⚠️ Non aggiunti perché non riconosciuti: <strong>{r.nonRiconosciuti.length}</strong><br/>
                  ⛔ Scartati perché discordanti dal testo PDF: <strong>{r.esclusePdf.length}</strong>
                </div>
                <ElencoGiorni titolo="✅ Aggiunti" lista={r.aggiunti} aperto/>
                <ElencoGiorni titolo="⏸️ Non aggiunti: già presenti nel calendario" lista={r.invariati} aperto/>
                <ElencoGiorni titolo="⚠️ Non aggiunti: non riconosciuti" lista={r.nonRiconosciuti} aperto/>
                <ElencoGiorni titolo="⛔ Non importati: discordanti dal testo PDF" lista={r.esclusePdf}/>
                <ElencoGiorni titolo="📋 Tutti i turni trovati da questo lettore" lista={r.trovatiElenco}/>
              </div>
            );
          })()}

          {step==="confronto"&&(()=>{
            const differenze = confrontoSalvato ?? confrontaResocontiLettori(resoconti);
            return (
              <div style={{textAlign:"left",padding:"18px 16px"}}>
                <div style={{fontSize:16,fontWeight:900,color:"#000",marginBottom:6}}>
                  Differenze tra i lettori
                </div>
                <div style={{fontSize:12,color:"#555",marginBottom:12}}>
                  Mostro solo le date in cui almeno un lettore ha trovato risultati diversi.
                </div>
                {differenze.length===0 ? (
                  <div style={{fontSize:13,color:"#166534",fontWeight:700}}>
                    Nessuna differenza tra i risultati disponibili.
                  </div>
                ) : differenze.map(d=>(
                  <div key={d.data} style={{padding:"10px 0",borderTop:"1px solid #ddd"}}>
                    <div style={{fontSize:14,fontWeight:900,color:"#000",marginBottom:5}}>{fmtDataIT(d.data)}</div>
                    {d.lettori.map(lettore=>(
                      <div key={lettore.nome} style={{fontSize:12,color:"#222",lineHeight:1.55}}>
                        <strong>{lettore.nome}:</strong>{" "}
                        {lettore.turni.length
                          ? lettore.turni.join(", ")
                          : lettore.errore ? `lettura non completata (${lettore.errore})` : "nessun turno letto"}
                        {lettore.turni.length>0&&lettore.errore ? ` — ${lettore.errore}` : ""}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            );
          })()}

          {step==="riepilogo"&&(
            <div style={{textAlign:"left",padding:"24px 20px"}}>
              <div style={{textAlign:"center"}}>
                {motoreFase==="parallelo"&&(
                  <div style={{fontSize:12,color:"#555",fontWeight:800,marginBottom:8}}>
                    Resoconto dei motori OCR eseguiti in parallelo
                  </div>
                )}
                {esitoMotore&&(
                  <>
                    <div style={{fontSize:36,marginBottom:12}}>⚠️</div>
                    <div style={{fontSize:14,color:"#b91c1c",fontWeight:800,marginBottom:12}}>{esitoMotore}</div>
                  </>
                )}
                {!esitoMotore&&<div style={{fontSize:36,marginBottom:12}}>✅</div>}
                <div style={{fontSize:15,color:"#1a1a1a",fontWeight:800,marginBottom:8}}>
                  {nRigheAggiunte>0
                    ? `${nRigheAggiunte} turno${nRigheAggiunte===1?"":"i"} aggiunto${nRigheAggiunte===1?"":"i"} al calendario`
                    : "Nessun turno nuovo aggiunto"}
                </div>
                {verificaCot && verificaCot.stato==="ok"&&(
                  <div style={{fontSize:12,color:"#1a1a1a",fontWeight:700,marginBottom:8}}>
                    ✓ Verificato con 3 metodi
                  </div>
                )}
                {nRigheAggiunte===0&&risultatoImportOcr?.righeUniche>0&&(
                  <div style={{fontSize:12,color:"#1a1a1a",marginBottom:8}}>
                    I turni riconosciuti erano probabilmente già presenti nel calendario.
                  </div>
                )}
              </div>

                {risultatoImportOcr?.motori?.length>0&&(
                  <div style={{marginTop:12}}>
                    {risultatoImportOcr.motori.map(m=>(
                      <details key={m.nome} open style={{marginBottom:8,background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:"8px 10px"}}>
                        <summary style={{cursor:"pointer",fontWeight:800,fontSize:13,color:m.errore?"#b91c1c":"#000"}}>
                          {m.nome}: {m.errore ? "errore" : `${m.righe} turni letti`}
                        </summary>
                        <div style={{maxHeight:200,overflowY:"auto",marginTop:6}}>
                          {m.errore && <div style={{fontSize:12,color:"#b91c1c",padding:"4px 0"}}>{m.errore}</div>}
                          {!m.errore && m.righe===0 && <div style={{fontSize:12,color:"#92400e",padding:"4px 0"}}>Non ha letto nessun turno.</div>}
                          {(m.turni||[]).map((x,i)=>(
                            <div key={i} style={{fontSize:13,color:"#000",padding:"4px 0",borderBottom:i<m.turni.length-1?"1px solid #eee":"none"}}>
                              {fmtDataIT(x.data)} — {x.titolo}
                              {x.solo && <span style={{color:"#b45309",fontWeight:700}}> ⚠️ letto solo da questo motore</span>}
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                    {risultatoImportOcr.conflitti>0&&(
                      <div style={{fontSize:12,color:"#92400e",marginTop:6}}>
                        {risultatoImportOcr.conflitti} letture discordanti ignorate per evitare assegnazioni errate.
                      </div>
                    )}
                  </div>
                )}

              {step==="riepilogo" && (()=>{
                const d = leggiDettaglioImport();
                if(!d) return null;
                return (
                  <div style={{marginTop:12}}>
                    <ElencoGiorni titolo="⚠️ Giorni non riconosciuti" lista={d.errori} aperto/>
                    <ElencoGiorni titolo="✅ Giorni aggiunti" lista={d.aggiunti}/>
                    <ElencoGiorni titolo="⏸️ Giorni non modificati (già presenti)" lista={d.invariati}/>
                  </div>
                );
              })()}

              {risultatoImportOcr?.mancanti?.length>0 && (
                <details open style={{marginTop:14}}>
                  <summary style={{cursor:"pointer",fontSize:12,fontWeight:800,color:"#ef4444",marginBottom:8}}>
                    ⚠️ {risultatoImportOcr.mancanti.length} righe senza modello corrispondente:
                  </summary>
                  <div style={{maxHeight:220,overflowY:"auto",background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:14}}>
                    {risultatoImportOcr.mancanti.map((m,i)=>(
                      <div key={i} style={{fontSize:13,color:"#000",padding:"5px 0",
                        borderBottom: i<risultatoImportOcr.mancanti.length-1?"1px solid #ddd":"none"}}>
                        {m.data?fmtDataIT(m.data):"(riga senza data)"} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(H24)"}
                      </div>
                    ))}
                  </div>
                </details>
              )}

              {risultatoImportOcr?.sospetti?.length>0 && (
                <details open>
                  <summary style={{cursor:"pointer",fontSize:12,fontWeight:800,color:"#f59e0b",marginBottom:8}}>
                    🔶 {risultatoImportOcr.sospetti.length} righe con titolo trovato ma orario non corrispondente:
                  </summary>
                  <div style={{maxHeight:220,overflowY:"auto",background:"#fff",border:"1px solid #ddd",borderRadius:10,padding:10,marginBottom:14}}>
                    {risultatoImportOcr.sospetti.map((m,i)=>(
                      <div key={i} style={{fontSize:13,color:"#000",padding:"5px 0",
                        borderBottom: i<risultatoImportOcr.sospetti.length-1?"1px solid #ddd":"none"}}>
                        {m.data?fmtDataIT(m.data):"(riga senza data)"} — {m.titolo} {m.oraInizio?`(${m.oraInizio}-${m.oraFine})`:"(nessun orario nel file)"}
                        {" — "}{m.motivo==="ambiguo"?"più modelli con questo titolo":m.motivo==="data_non_valida"?"data non riconosciuta":m.motivo==="formato_riga_non_valido"?"riga malformata":"orario diverso dal modello salvato"}
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <button onClick={onClose}
                style={{width:"100%",marginTop:2,background:accent,border:"none",borderRadius:10,
                  color:getContrastTextColor(accent),padding:"11px 0",cursor:"pointer",fontWeight:700,fontSize:13}}>
                Chiudi resoconto
              </button>
            </div>
          )}

          {step==="ocr"&&(
            <div style={{textAlign:"center",padding:"40px 16px"}}>
              {imgPreviewUrl&&<img src={imgPreviewUrl} alt="" style={{maxWidth:"100%",maxHeight:140,borderRadius:8,marginBottom:16}}/>}
              <div style={{fontSize:13,color:"#444444",fontWeight:700,marginBottom:16}}>
                I motori lavorano in background e in parallelo.
              </div>
              {MOTORI_OCR.map(motore=>{
                const stato = statoMotori?.[motore] || { stato:"In attesa", progresso:0 };
                return (
                  <div key={motore} style={{textAlign:"left",marginBottom:14}}>
                    <div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:"#444",marginBottom:5}}>
                      <strong>{NOME_MOTORE[motore]}</strong><span>{stato.stato} · {stato.progresso}%</span>
                    </div>
                    <div style={{height:6,background:T.s2,borderRadius:3,overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${stato.progresso}%`,background:stato.errore?"#ef4444":accent,transition:"width 0.2s"}}/>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {step==="lettura-pdf"&&(
            <div style={{textAlign:"center",padding:"40px 16px",fontSize:13,color:"#444"}}>
              Preparazione della pagina PDF per la lettura OCR…
            </div>
          )}

          {step==="conferma-cot"&&verificaCot&&(
            <div style={{textAlign:"left",padding:"20px 8px"}}>
              <div style={{fontSize:14,color:"#1a1a1a",fontWeight:800,marginBottom:8}}>
                {verificaCot.stato==="diverso"
                  ? "⚠️ I 3 metodi di lettura non coincidono"
                  : "⚠️ Non sono riuscito a verificare con tutti e 3 i metodi"}
              </div>
              {verificaCot.stato==="nonverificato"&&verificaCot.motivo&&(
                <div style={{fontSize:12,color:"#1a1a1a",marginBottom:8}}>{verificaCot.motivo}</div>
              )}
              {verificaCot.stato==="diverso"&&(
                <div style={{fontSize:12,color:"#1a1a1a",marginBottom:12,maxHeight:180,overflowY:"auto"}}>
                  {verificaCot.differenze.map((d,i)=>(
                    <div key={i}>{d.data} · {d.fascia.replace("_","–")} · trovato da {d.trovatoDa.join(",")}, non da {d.mancaIn.join(",")}</div>
                  ))}
                </div>
              )}
              <div style={{display:"flex",gap:8}}>
                <button onClick={()=>{ setVerificaCot(null); setStep("upload"); }}
                  style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                    color:"#444444",padding:"10px 0",cursor:"pointer",fontWeight:700,fontSize:12}}>
                  Annulla
                </button>
                <button onClick={async()=>{
                    const fatto = await elaboraJsonParsed({ turni_stella: verificaCot.turni });
                    if(!fatto) setStep("upload");
                  }}
                  style={{flex:1,background:accent,border:"none",borderRadius:10,
                    color:getContrastTextColor(accent),padding:"10px 0",cursor:"pointer",fontWeight:700,fontSize:12}}>
                  Importa comunque
                </button>
              </div>
            </div>
          )}

          {step==="lettura-pdf"&&(
            <div style={{textAlign:"center",padding:"40px 16px"}}>
              {imgPreviewUrl&&<img src={imgPreviewUrl} alt="" style={{maxWidth:"100%",maxHeight:140,borderRadius:8,marginBottom:16}}/>}
              <div style={{fontSize:13,color:"#444444"}}>Lettura del PDF in corso…</div>
            </div>
          )}
        </div>

        <div style={{display:"flex",gap:8,padding:16,borderTop:`1px solid ${T.border}`}}>
          <button onClick={step==="resoconti"
            ? ()=>{ if(indiceResoconto<resoconti.length-1) setIndiceResoconto(indiceResoconto+1); else setStep("confronto"); }
            : step==="confronto"
              ? ()=>{
                  if(confrontoSalvato!==null){
                    setConfrontoSalvato(null);
                    setStep(stepRitornoConfronto);
                  }else{
                    setStep("scegli-tipo"); setResoconti([]); setIndiceResoconto(0); onClose();
                  }
                }
              : onClose} disabled={step==="ocr"||step==="lettura-pdf"}
            style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
              color:"#444444",padding:"10px 0",cursor:step==="ocr"||step==="lettura-pdf"?"not-allowed":"pointer",
              opacity:step==="ocr"||step==="lettura-pdf"?0.55:1,fontWeight:700,fontSize:12}}>
            {step==="ocr"||step==="lettura-pdf"?"Elaborazione in corso…":(step==="resoconti"||step==="confronto"?"OK":"Annulla")}
          </button>
        </div>
      </div>
    </div>
  );
}
// #endregion

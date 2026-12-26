    import { formatoOraModifica } from "./40-cronologia-report";
import { vociViabilita } from "./57-viabilita-ticket";
import { FILTRI_LOG, categoriaLog, voceInFiltro, iconaLog, eVoceDiario } from "./52-categorie-log.js";
import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import {
  MONTHS, DAYS, PALETTE, FONT_SIZE, NB, COLORE_H24, NOMI_MESI_IT,
  FASCE_AUTOMATICHE_DEFAULT, FESTIVITA_DEFAULT_ATTIVE, FESTIVITA_CATEGORIE,
  getContrastTextColor, daysInMonth, firstDay, fmtDataIT, dkey, uid,
  oraInMinuti, calcFine6h15, calcFine6h30, calcFineModello, calcDurata, formattaDurataHM,
  isModelloTurnazioneDefault, withEventoAggiunto, saveToLocalStorage,
  loadFromLocalStorage, clearLocalStorageCache, resolveFestivitaCatalogo,
  leggiLogErrori, leggiErroriSilenziati, impostaSilenziamentoErrore, statoSupabaseVoce, statoSheetsVoce,
  cancellaLogErrori, segnalaErrore, CATEGORIE_BACKUP_LOCALE, generaIdLocale,
} from "./04-Rotazione";
import { CalBadge, SmartTimeInput, AutocompleteInput, ColorPickerModal,
  ModaleErroriMultipli, SpiegazioneErrore, FasceExpand, ConteggioConfigCard, TurnazioneConfigCard,
  IndennitaConfig, OrePerTurnoView, StraordinariView, GuadagniView, Sec, SecCollapsible,
  NAV_HEIGHT_CSS, nomeDelColore, ConfermaEliminazione, preparaFixCursore,
  modelloVisibileInCalendario, CercaModelli, NessunModello } from "./05-Comuni";
import { ElencoModelliTendine, PulsanteOrdineAB } from "./23-tendine-modelli";
import { ModelloCard, ModelForm, RotazioneCard, RotazioneForm, ModelloSelector,
  GrigliaRotazione, NLRSScalanteView, DomenicheView, NLRSView, ReperibilitaView } from "./04-Rotazione";
import { ImportaTurniJsonDialog, ImportaFotoDialog } from "./07-Turni";
import { ImpostazioniAggiornamenti, inApk } from "./12-avviso-aggiornamento";
import SezioneStatistiche from "./statistiche";
import { StatoPrivacy } from "./60-privacy-ui";
import { InformativaPrivacy } from "./64-informativa-ui";
import { APP_LOCALE } from "./59-privacy-locale";
import AGGIORNAMENTI_APP from "./aggiornamenti.json";
import { QuartineSection } from "./16-QuartineSection";
import { SezioneDocumenti, DocumentiScheda, useDocumentiVersione } from "./33-documenti-ui";
import { haDocumenti, eliminaDocumentiEvento, documentiEvento, idGiorno } from "./32-documenti";
import { GIORNI_PREAVVISO_SCADENZA_PI } from "./43-collegamenti-pi";
import { scaricaFileTesto } from "./18-scarica-file";
import { classeModelloA, ordinaClassiA, ordinaPerInizio } from "./21-ordine";
import { ordinaModelliInGruppo } from "./26-ordine-modelli";
import { BackupPerModelloPulsante, StatoSync } from "./20-backup-modelli";
import { BackupModelliConfigEStato } from "./22-backup-stato";
import { SUPABASE_CONFIGURATO } from "./42-regola-supabase";
import { PulsantiAntipausa } from "./54-avviso-supabase";
import { tempoModelloDaOrari } from "./31-identita-modello";
import { idDispositivo } from "./44-id-dispositivo";

// Riga della lista Colori: mostra il pallino colore, etichetta, sottotitolo,
// contatore di modelli che lo usano e (se applicabile) pulsanti per
// spostare, modificare o rimuovere il colore.
function ColorRow({ T, accent, hex, label, sub, count, onClick, onRemove, onMoveUp, onMoveDown }) {
  const [confermaVisibile, setConfermaVisibile] = useState(false);
  return (
    <div onClick={onClick}
      style={{display:"flex",alignItems:"center",gap:12,padding:"12px 14px",cursor:"pointer"}}>
      <div style={{width:20,height:20,borderRadius:5,background:hex,
        border:`2px solid ${T.border}`,flexShrink:0}}/>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:18,fontWeight:700,color:T.text,
          overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{label}</div>
        {sub&&<div style={{fontSize:18,color:T.sub,marginTop:1}}>{sub}</div>}
      </div>
      {typeof count==="number"&&count>0&&(
        <span style={{fontSize:11,fontWeight:700,color:T.sub,background:T.s2,
          borderRadius:10,padding:"2px 8px",flexShrink:0}}>{count}</span>
      )}
      {(onMoveUp||onMoveDown)&&(
        <div style={{display:"flex",flexDirection:"row",gap:4,flexShrink:0}}>
          <button type="button" onClick={e=>{e.stopPropagation();onMoveUp&&onMoveUp();}}
            disabled={!onMoveUp}
            style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
              color:onMoveUp?T.text:T.border,padding:"4px 8px",fontSize:14,lineHeight:1,
              cursor:onMoveUp?"pointer":"default"}}>▲</button>
          <button type="button" onClick={e=>{e.stopPropagation();onMoveDown&&onMoveDown();}}
            disabled={!onMoveDown}
            style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
              color:onMoveDown?T.text:T.border,padding:"4px 8px",fontSize:14,lineHeight:1,
              cursor:onMoveDown?"pointer":"default"}}>▼</button>
        </div>
      )}
      <button onClick={e=>{e.stopPropagation();onClick&&onClick();}}
        style={{background:"none",border:"none",color:accent,cursor:"pointer",
          padding:8,fontSize:20,lineHeight:1,flexShrink:0}}>✎</button>
      {onRemove&&(
        <button onClick={(e)=>{e.stopPropagation();setConfermaVisibile(true);}}
          style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",
            fontSize:20,padding:8,flexShrink:0}}>🗑</button>
      )}
      {confermaVisibile&&(
        <ConfermaEliminazione T={T} testo="Vuoi eliminare questo colore?"
          onConferma={()=>{setConfermaVisibile(false);onRemove();}}
          onAnnulla={()=>setConfermaVisibile(false)}/>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// core2.jsx — Modelli, Rotazioni e Impostazioni: qui dentro trovi
// tutto quello che riguarda la VISTA MODELLI (turni, rotazioni),
// la VISTA IMPOSTAZIONI, il popup del singolo giorno (Day Modal)
// e il popup dei dati salvati su Supabase (DB Modal).
//
// Riceve tutto lo stato/logica dell'app tramite la prop C
// (l'oggetto restituito da useAppCore, in useAppCore.js).
//
// Per modificare: modelli di turno, rotazioni, impostazioni, il
// popup del giorno o il popup dati Supabase → qui.
// Per aggiungere nuovo stato condiviso → useAppCore.js.
// ═══════════════════════════════════════════════════════════════

export default function VistaModelli({ C }){
  useDocumentiVersione();
  const [ricercaModelli, setRicercaModelli] = useState("");
  const [mostraRegoleOrdine, setMostraRegoleOrdine] = useState(false); // pannello ℹ️ con le regole di ordine e gruppi
  // Gruppi a scomparsa dell'elenco modelli (solo visualizzazione, per dispositivo)
  const [gruppiChiusi, setGruppiChiusi] = useState(()=>{ try{ return new Set(JSON.parse(localStorage.getItem("turnipm_gruppi_chiusi")||"[]")); }catch(e){ return new Set(); } });
  const [gruppoOrdineAperto, setGruppoOrdineAperto] = useState(null);
  function toggleGruppoModelli(k){
    setGruppiChiusi(prev=>{ const n=new Set(prev); if(n.has(k)) n.delete(k); else n.add(k);
      try{ localStorage.setItem("turnipm_gruppi_chiusi", JSON.stringify([...n])); }catch(e){} return n; });
  }
  // Apre (chiudi=false) o chiude (chiudi=true) in un colpo solo tutte le tendine indicate (per dispositivo).
  function impostaGruppiChiusi(chiavi, chiudi){
    setGruppiChiusi(prev=>{ const n=new Set(prev); chiavi.forEach(k=>{ if(chiudi) n.add(k); else n.delete(k); });
      try{ localStorage.setItem("turnipm_gruppi_chiusi", JSON.stringify([...n])); }catch(e){} return n; });
  }
  // Gruppi a tendina: arrivano dal database (tabella gruppi_modelli, vedi 06-Logica.jsx).
  const [gruppoInRinomina, setGruppoInRinomina] = useState(null); // {id, testo}
  const [nuovoGruppoTesto, setNuovoGruppoTesto] = useState(null); // null = chiuso, stringa = in scrittura
  const [gruppoDaEliminare, setGruppoDaEliminare] = useState(null); // id
  const [confermaEliminaMultipla, setConfermaEliminaMultipla] = useState(false);
  const [confermaEliminaCalId, setConfermaEliminaCalId] = useState(null);
  const [confermaEliminaEvento, setConfermaEliminaEvento] = useState(null); // {dKey, cId, id}
  const [confermaCancellaLogErrori, setConfermaCancellaLogErrori] = useState(false);
  const [filtroLog, setFiltroLog] = useState("tutto"); // tutto | operazioni | salvataggi | errori | supabase | widget | report
  // Categorie incluse nel backup locale (export): di default TUTTE attive,
  // così senza toccare nulla il comportamento resta "esporta tutto" come
  // prima dei checkbox — l'utente deve deselezionare esplicitamente per
  // restringere, non il contrario.
  const [categorieBackupSelezionate, setCategorieBackupSelezionate] = useState(
    ()=>new Set(CATEGORIE_BACKUP_LOCALE.map(c=>c.id))
  );
  // Feedback visivo immediato sul pulsante "Salva disposizione" in alto:
  // il banner in basso passa facilmente inosservato mentre si lavora sui
  // pulsanti in alto, quindi qui l'icona stessa cambia temporaneamente
  // (💾 -> ✅ o ❌) per un riscontro impossibile da non notare.
  const [statoSalvaDisposizione, setStatoSalvaDisposizione] = useState("idle"); // idle | salvando | ok | errore
  // Quale report è espanso nella tendina "CATEGORIA REPORT (per questo
  // evento)" del form Modifica Evento (null = tutte chiuse).
  const [reportEspansoEvento, setReportEspansoEvento] = useState(null);
  const applicaScelteSalvataggioRef = useRef(null); // applica a "tutti gli eventi" le scelte fatte in CATEGORIA REPORT, al Salva
  // Se l'intera lista "CATEGORIA REPORT" è mostrata o nascosta (freccia
  // accanto al titolo della sezione, livello 1 della tendina annidata).
  const [categoriaReportListaAperta, setCategoriaReportListaAperta] = useState(false);
  // Quale sottomenu (dentro un report già espanso) è a sua volta espanso
  // per mostrare i suoi gruppi (es. Piano Incentivante -> "1 turno"/"2
  // turni"): { [reportId]: sottomenuId }, livello 3 della tendina annidata.
  const [sottomenuEspansoEvento, setSottomenuEspansoEvento] = useState({});
  // Menu a scomparsa "👁️ Visualizza" del form evento: elenco calendari su
  // cui rendere visibile anche questo evento (sola visualizzazione, stessa
  // fonte di verità — vedi modelloVisibileInCalendario in 05-Comuni.jsx).
  const [mostraVisualizzaEvento, setMostraVisualizzaEvento] = useState(false);
  // Domanda mostrata al salvataggio quando "Visualizza" è cambiato: applicare
  // a solo questo evento, a tutto il modello o da questo evento in poi.
  const [chiediAmbitoVisualizza, setChiediAmbitoVisualizza] = useState(false);
  const [chiediAmbitoModifica, setChiediAmbitoModifica] = useState(false);
  const [espandiAmbitoTutti, setEspandiAmbitoTutti] = useState(false);
  const [espandiAmbitoInPoi, setEspandiAmbitoInPoi] = useState(false);
  useEffect(()=>{ if(!chiediAmbitoModifica){ setEspandiAmbitoTutti(false); setEspandiAmbitoInPoi(false); } },[chiediAmbitoModifica]);
  const {
    today, tipoModelloProtrazione, eRecuperoGiornata, computeStornoRecupero, computeStornoPI, tipoModelloPI, store, setStore, loading, setLoading, year,
    ripristinaModelliMancanti, ripristinoInCorso, setRipristinoInCorso, ripristinoEsito, setRipristinoEsito,
    setYear, month, setMonth, calId, setCalId, editMode,
    setEditMode, selectedCalIds, setSelectedCalIds, reportCalIds, setReportCalIds, selectedModelloIds,
    setSelectedModelloIds, screen, setScreen, dayKey, setDayKey, form,
    setForm, pal, setPal, ncName, setNcName, ncColor,
    setNcColor, nsName, setNsName, nsColor, setNsColor, exCal,
    setExCal, nhName, setNhName, patronoCittaSel, setPatronoCittaSel, syncMsg, setSyncMsg, backupsList,
    setBackupsList, showBackupsModal, setShowBackupsModal, showLocalDataModal, setShowLocalDataModal, syncing,
    esitoBackupLocale, setEsitoBackupLocale, confermaImportLocale, setConfermaImportLocale,
    backupPeriodoDa, setBackupPeriodoDa, backupPeriodoA, setBackupPeriodoA,
    handleEsportaBackupLocale, handleFileSelezionatoImportLocale, handleImportaUltimoBackupCartella, confermaEsegueImportBackupLocale,
    setSyncing, nhD, setNhD, nhM, setNhM, nhY, setNhY, bgSyncing,
    setBgSyncing, dbError, setDbError, isWideScreen, setIsWideScreen, evtFontSize,
    dbErrorTimer, codaErrori, setCodaErrori, logErroriVisibile, setLogErroriVisibile, erroriSilenziatiVisibile,
    setErroriSilenziatiVisibile, segnalaErroreDb, scriviConBackup,
    up, sheetsUrl, setSheetsUrl, sheetsSecret, setSheetsSecret,
    stats, setStats, showDbModal, setShowDbModal, showModelloEditor, setShowModelloEditor,
    isOnline, setIsOnline, banner, setBanner, syncMode, setSyncMode,
    dbRawData, setDbRawData, dbCalsCount, setDbCalsCount, dbEvtsCount, setDbEvtsCount,
    modelliTab, setModelliTab, modelli, setModelli, modelliSort, setModelliSort, ordineModelli, cambiaOrdineModelli,
    showSortMenu, setShowSortMenu, showModelForm, setShowModelForm, origineModelForm, setOrigineModelForm,
    editModello, setEditModello, modelForm, setModelForm, showColorAssignPicker, setShowColorAssignPicker,
    colorAssignCalFiltro, setColorAssignCalFiltro, showAddColorPicker, setShowAddColorPicker, coloriExtra, setColoriExtra,
    autocompleteValori, setAutocompleteValori, showEditFasciaColor, setShowEditFasciaColor, rotazioni, setRotazioni,
    showRotForm, setShowRotForm, editRotazione, setEditRotazione, rotForm, setRotForm,
    showRotDetail, setShowRotDetail, showApplyRotDialog, setShowApplyRotDialog, showDeleteRotEvtDialog, setShowDeleteRotEvtDialog,
    showImportaFotoDialog, setShowImportaFotoDialog, showImportaTurniJsonDialog, setShowImportaTurniJsonDialog, showModelloPicker, setShowModelloPicker,
    quickModeModello, setQuickModeModello, showRotazionePicker, setShowRotazionePicker, dragSrcId, dragTargetId,
    touchSrcId, touchTargetId, touchStartX, touchStartY, prevGrid, modelliScrollRef,
    autoScrollRAF, autoScrollSpeed, dragOverId, setDragOverId, draggingId, setDraggingId,
    modalitaSpostamento, setModalitaSpostamento, updateAutoScroll, stopAutoScroll, reportInterval, setReportInterval,
    reportMeseSel, setReportMeseSel, selezionaReportMese, showMeseReportPicker, setShowMeseReportPicker, reportDateFrom,
    setReportDateFrom, reportDateTo, setReportDateTo, openReportConfig, setOpenReportConfig, showIntervalPicker,
    setShowIntervalPicker, indennita, setIndennita, conteggioConfigs, setConteggioConfigs, showReportModelliPicker,
    setShowReportModelliPicker, editFascia, setEditFascia, showFasciaColorPicker, setShowFasciaColorPicker, userId,
    isInitialized, processaCodaSync, sysDark, dark, T, activeCal,
    mainCal, mainCalId, accent, accentText, hols, fasceAutomatiche,
    colByTime, colLabel, isRed, sundayColor, holidayColor, redBg,
    getEvts, allEvts, dots, saveSettings, addCalendar, updateCalendar,
    deleteCalendar, computeEventFields, saveEvt, updateEvt, delEvt, delEvtiRotazioneDaData,
    delTutteEvtiRotazione, cancellaTuttiEventiMese, calcMinuti, saveToSheets, syncSeAttivo, loadFromSheets,
    syncFromSheets, handleSave, handleLoad, handleSaveSheetsConfig, handleViewDbData, buildBackupPayload,
    handleExportSupabase, handleOpenImportSupabase, handleVerificaSupabase,
    esitoVerificaSupabase, setEsitoVerificaSupabase, esitoExportSupabase, setEsitoExportSupabase,
    sincronizzaOra, syncAuto, impostaSyncAuto, dispositivoInModifica, autorizzaRicezioneManuale,
    backupConfig, salvaBackupConfig, eliminaBackup, tieniUltimiBackup, backupTieniN, setBackupTieniN,
    handleRestoreBackup, ripristinaBackupModelliLocale, ripristinaBackupRestoLocale, handleLogout, modelliOrdinati, importsRecenti, modelliDelCalendario, rinumeraSottoinsieme, spostaModelloPuro,
    trascinaModelloPuro, salvaModifichePosizioni, moveH24, reorderModelli, moveRotazione, moveColoreExtra, ricoloraModelliPerFasciaOraria, ensureColoreRegistrato, registraValoreAutocomplete,
    registraValoriAutocomplete, rimuoviValoreAutocomplete, saveModello, deleteModello, addColoreExtra,
    ripulisciTutteLePosizioniModelli,
    analizzaColoriDaNormalizzare, applicaNormalizzazioneColori,
    versioniAutomatiche, sorgenteDisposizione, setSorgenteDisposizione, aggiornaVersioniAutomatiche, caricaVersioneAutomatica,
    salvaDisposizioneModelli, ripristinaDisposizioneModelli,
    showSalvaDisposizionePopup, setShowSalvaDisposizionePopup, annullaTimerSalvaDisposizione,
    removeColoreExtra, updateColoreExtraLabel, replaceColoreEverywhere, assegnaColoreAModelli, saveRotazione, deleteRotazione, updateGrigliaRotazione,
    inserisciEventoGenerico, normOrarioImport, trovaModelloPerTitoloOrario, isRigaProtrazione, tipoProtrazione, importaTurniPdfJson,
    delTuttiEventiImport, importaEventiSingoli, applyRotazione, getReportRange, splitColleghi, computeConteggioForReport,
    computeTurnazioneForReport, computeConteggio, computeIndennita, activeReports, inactiveTypes, addReport,
    removeReport, renameReport, moveReport, getConteggioConfig, updateConteggioConfig,
    applicaReportOverrideATuttiGliEventi, copiaAppartenenzaReportModello, storeRef, totaleTurni,
    setPrevGrid, REPORT_TEMPLATES, calcolaOrdineModelli, updateFascia, session, salvaQuartine, coloriUsatiTutti, riordinaColoriUsati,
  } = C;
  const { gruppi, gruppiDelCalendario, materializzaGruppiA, aggiungiGruppo, rinominaGruppo, aggiornaOrdineGruppo, eliminaGruppo, spostaModelloInGruppo, spostaModelliInGruppo, spostaGruppo } = C;
  // Selezione multipla in modalità spostamento (tappa 3): modelli selezionati con il tocco lungo (500 ms).
  // Si azzera uscendo dalla modalità spostamento, cambiando calendario/ordine o scrivendo nella ricerca.
  const [selSpost, setSelSpost] = useState([]);
  useEffect(()=>{ setSelSpost([]); }, [modalitaSpostamento, calId, ordineModelli, ricercaModelli]);
  // Ordine A: entrando in modalità spostamento le tendine automatiche diventano gruppi veri (una sola volta per calendario),
  // così si possono spostare i modelli fra le tendine e spostare le tendine stesse.
  useEffect(()=>{
    if(modalitaSpostamento && ordineModelli==="A" && calId!==null && !String(ricercaModelli||"").trim() && gruppiDelCalendario(calId,"A").length===0){
      materializzaGruppiA(calId);
    }
  }, [modalitaSpostamento, ordineModelli, calId, gruppi]);

  // Qualsiasi menu a tendina espandibile aperto nel form Modifica Evento
  // (es. le righe di CATEGORIA REPORT) deve chiudersi non appena si cambia
  // schermata: i 4 tasti della navigazione in basso (Calendario/Report/
  // Modelli/Impostazioni) hanno sempre la precedenza su un menu rimasto
  // aperto, quindi basta reagire a ogni cambio di "screen".
  useEffect(()=>{
    setReportEspansoEvento(null);
    setCategoriaReportListaAperta(false);
    setSottomenuEspansoEvento({});
  }, [screen]);
  // Stessa chiusura anche quando si passa da un evento all'altro o si chiude
  // il form (form diventa null / cambia editId): evita che la tendina
  // resti aperta "appesa" a un evento che non è più quello in modifica.
  useEffect(()=>{
    setReportEspansoEvento(null);
    setCategoriaReportListaAperta(false);
    setSottomenuEspansoEvento({});
  }, [form?.editId, !form]);

  // Schermata "assegna colore" (lista modelli con le spunte): i modelli
  // già selezionati per quel colore vanno IN CIMA, ma l'ordine viene
  // fissato UNA VOLTA quando la schermata si apre e non cambia mentre
  // si spunta/deseleziona (altrimenti le righe "scapperebbero" sotto il
  // dito). Il nuovo ordine si vede alla riapertura, cioè dopo aver premuto
  // "Fatto". Se il colore viene cambiato a schermata aperta (Cambia
  // colore) lo snapshot resta valido: i modelli passano tutti al nuovo colore.
  // Dati per il selettore colori: elenco modelli con colore e calendario.
  // soloCalendarioAperto=true → solo i modelli del calendario aperto (per le spunte di assegnazione).
  function datiModelliPicker(soloCalendarioAperto){
    // Stesso ordine della lista Modelli > Turni: calendario per calendario (quello aperto
    // per primo), ciascuno ordinato con calcolaOrdineModelli come nella lista.
    let base;
    if(soloCalendarioAperto && calId!==null){
      base = modelliOrdinati.filter(m=>modelloVisibileInCalendario(m, calId, mainCalId));
    } else {
      const cals = (store.calendars||[]).slice().sort((a,b)=>(a.id===calId?-1:0)-(b.id===calId?-1:0));
      const perCal = cals.flatMap(c=>modelliOrdinati.filter(m=>m && (m.calendarId||mainCalId)===c.id));
      const visti = new Set(perCal.map(m=>m.id));
      base = perCal.concat((modelli||[]).filter(m=>m && !visti.has(m.id)));
    }
    return base.map(m=>{
      const cid = m.calendarId || mainCalId;
      const cal = (store.calendars||[]).find(c=>c.id===cid);
      const orario = m.tempo==="h24" ? "H24" : m.inizio ? `${m.inizio} - ${calcFineModello(m)||m.fine||""}`.trimEnd() : "";
      return {
        id:m.id, label:m.label||m.titolo||"Senza nome",
        sub:(orario?`${orario}${cal?` · ${cal.name}`:""}`:(cal?cal.name:"")),
        orario,
        hex:m.coloreCustom||m.colore||null,
        cal:cal?cal.name:"", calId:cal?cal.id:null, m,
      };
    });
  }
  const snapSelColoreRef = useRef({aperto:false, ids:null});
  {
    const apertoOra = !!showColorAssignPicker;
    if(apertoOra && !snapSelColoreRef.current.aperto){
      const hexA = showColorAssignPicker;
      const ids = new Set();
      (modelli||[]).forEach(m=>{
        const matchAuto = !m.coloreCustom && (
          (m.tempo==="h24" && hexA===COLORE_H24) ||
          (m.tempo!=="h24" && m.inizio && colByTime(m.inizio)===hexA)
        );
        if(m.coloreCustom===hexA || matchAuto) ids.add(m.id);
      });
      snapSelColoreRef.current = {aperto:true, ids};
    } else if(!apertoOra && snapSelColoreRef.current.aperto){
      snapSelColoreRef.current = {aperto:false, ids:null};
    }
  }

  const modelliView = (
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      {(()=>{
        const calAttivo = store.calendars.find(c=>c.id===calId);
        const nomeCal = calId===null ? "TUTTI" : (calAttivo?.name||"Calendario");
        const coloreCal = calAttivo?.color||accent;
        function hexToRgb(hex){
          const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
          return {r,g,b};
        }
        function luminance({r,g,b}){
          const a=[r,g,b].map(v=>{ v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); });
          return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2];
        }
        function contrastColor(hex){
          try {
            const rgb=hexToRgb(hex);
            const lum=luminance(rgb);
            return lum < 0.35 ? "#ffffff" : "#0f172a";
          } catch(e){ return "#ffffff"; }
        }
        const testoContrasto = calId===null ? T.text : contrastColor(coloreCal);
        return (
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 16px 8px"}}>
            <div style={{display:"flex",alignItems:"center",gap:10}}>
              <div style={{fontSize:24,fontWeight:900,fontFamily:"Georgia,serif",color:T.text}}>Modelli</div>
            </div>
            <div style={{display:"flex",gap:8,alignItems:"center",position:"relative"}}>
              {modelliTab==="turni"&&(
              <button onClick={()=>setMostraRegoleOrdine(v=>!v)} title="Come funzionano ordine e gruppi (nuovi inserimenti compresi)"
                style={{background:mostraRegoleOrdine?accent+"22":T.s2,border:`1.5px solid ${mostraRegoleOrdine?accent:T.border}`,borderRadius:8,
                  padding:"6px 9px",fontSize:15,fontWeight:700,cursor:"pointer",color:T.sub}}>ℹ️</button>
              )}
              {modelliTab==="turni"&&(
              <button onClick={()=>cambiaOrdineModelli(ordineModelli==="A"?"B":"A")}
                title={ordineModelli==="A"?"Ordine alfabetico (A) — tocca per passare all'ordine per orario (B)":"Ordine per orario (B) — tocca per passare all'ordine alfabetico (A)"}
                style={{background:T.s2,border:`1.5px solid ${T.border}`,borderRadius:8,
                  padding:"6px 9px",fontSize:15,fontWeight:700,cursor:"pointer",color:T.sub}}>
                <span style={{color:ordineModelli==="A"?accent:T.sub,fontWeight:ordineModelli==="A"?900:600}}>A</span>
                <span style={{color:T.sub}}>/</span>
                <span style={{color:ordineModelli==="B"?accent:T.sub,fontWeight:ordineModelli==="B"?900:600}}>B</span>
              </button>
              )}
              {modelliTab==="turni"&&(
              <button onClick={()=>{ setModalitaSpostamento(s=>!s); setSelectedModelloIds([]); }}
                title={modalitaSpostamento?"Spostamento attivo — tocca per tornare a scorrere normalmente":"Attiva per trascinare e riordinare i modelli col dito"}
                style={{background:modalitaSpostamento?accent:T.s2,
                  border:`1.5px solid ${modalitaSpostamento?accent:T.border}`,borderRadius:8,
                  padding:"6px 10px",fontSize:18,fontWeight:700,cursor:"pointer",
                  color:modalitaSpostamento?"#fff":T.sub,
                  transition:"background 0.12s ease, border-color 0.12s ease"}}>↑↓</button>
              )}
              {(modelliTab==="turni"||modelliTab==="colori")&&(
              <button onClick={async()=>{
                  setStatoSalvaDisposizione("salvando");
                  try {
                    const esito = await salvaDisposizioneModelli();
                    setStatoSalvaDisposizione(esito.ok ? "ok" : "errore");
                    setBanner(esito.ok ? (esito.nessunaModifica ? "ℹ️ Nessuna modifica rispetto all'ultimo salvataggio." : `✅ Salvato: ${esito.riepilogo}.`) : `❌ ${esito.errore||"Errore durante il salvataggio."}`);
                  } catch(e){
                    segnalaErrore(e, "Salvataggio disposizione modelli");
                    setStatoSalvaDisposizione("errore");
                    setBanner("❌ Errore durante il salvataggio. Controlla il Log.");
                  }
                  setTimeout(()=>setStatoSalvaDisposizione("idle"), 2000);
                  setTimeout(()=>setBanner(null), 5000);
                }}
                title="Salva modelli, colori e fasce come backup (Normalizza riporta a questi colori)"
                style={{background:statoSalvaDisposizione==="ok"?"#10b981":statoSalvaDisposizione==="errore"?"#ef4444":T.s2,
                  border:`1.5px solid ${statoSalvaDisposizione==="ok"?"#10b981":statoSalvaDisposizione==="errore"?"#ef4444":T.border}`,
                  borderRadius:8, padding:"6px 10px",fontSize:16,fontWeight:700,cursor:"pointer",
                  color:statoSalvaDisposizione==="ok"||statoSalvaDisposizione==="errore"?"#fff":T.sub,
                  transition:"background 0.15s ease, border-color 0.15s ease"}}>
                {statoSalvaDisposizione==="salvando"?"⏳":statoSalvaDisposizione==="ok"?"✅":statoSalvaDisposizione==="errore"?"❌":"💾"}
              </button>
              )}
              <button onClick={async()=>{
                let dati, nomeFile;
                if(modelliTab==="turni"){
                  dati = modelli;
                  nomeFile = "modelli_turni.json";
                } else if(modelliTab==="rotazioni"){
                  dati = rotazioni;
                  nomeFile = "modelli_rotazioni.json";
                } else {
                  dati = coloriExtra;
                  nomeFile = "modelli_colori.json";
                }
                const r = await scaricaFileTesto(nomeFile, JSON.stringify(dati,null,2));
                if(!r.ok){
                  segnalaErrore(r.errore, "Scarica dati pagina");
                  setBanner("❌ Impossibile salvare il file: "+r.errore);
                  setTimeout(()=>setBanner(null), 5000);
                }
              }}
                title="Scarica i dati di questa pagina"
                style={{background:T.s2,border:`1.5px solid ${T.border}`,borderRadius:8,
                  padding:"6px 10px",fontSize:16,fontWeight:700,cursor:"pointer",
                  color:T.sub}}>⬇</button>
              {modelliTab!=="colori"&&(
              <button onClick={()=>{
                if(modelliTab==="turni"){
                  setEditModello(null);
                  setModelForm({titolo:"",tempo:"6h15",inizio:"",fine:"",coloreCustom:null,posizione:"",calendarId:calId});
                  setOrigineModelForm("lista");
                  setShowModelForm(true);
                } else {
                  setEditRotazione(null);
                  setRotForm({tipo:"personalizzata",titolo:"",dataInizio:"",nSettimane:52,modellaLavoroId:null,modelloNLId:null,modelloRSId:null,modelloG3Id:null,modelloG4Id:null});
                  setShowRotForm(true);
                }
              }} style={{background:accent,border:"none",borderRadius:8,padding:"6px 16px",
                fontSize:20,fontWeight:800,cursor:"pointer",color:"#1a1a1a"}}>+</button>
              )}
              {showSortMenu&&(
                <div style={{position:"absolute",top:40,right:0,background:T.surface,
                  border:`1px solid ${T.border}`,borderRadius:12,padding:8,zIndex:200,
                  minWidth:190,boxShadow:"0 8px 24px rgba(0,0,0,0.15)"}}
                  onClick={e=>e.stopPropagation()}>
                  {[["B","Ordine per orario (B)"],["A","Ordine alfabetico (A)"]].map(([v,l])=>(
                    <div key={v} onClick={()=>{cambiaOrdineModelli(v);setShowSortMenu(false);}}
                      style={{padding:"10px 12px",borderRadius:8,cursor:"pointer",fontSize:13,fontWeight:600,
                        background:ordineModelli===v?accent+"22":"transparent",
                        color:ordineModelli===v?accent:T.text}}>
                      {ordineModelli===v?"✓  ":"    "}{l}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      <div style={{display:"flex",margin:"0 12px 12px",background:T.s2,borderRadius:14,padding:4,gap:4}}>
        {[["turni","Turni"],["rotazioni","Rotazioni"],["colori","Colori"]].map(([v,l])=>(
          <button key={v} onClick={()=>setModelliTab(v)}
            style={{flex:1,padding:"9px 0",borderRadius:10,border:"none",cursor:"pointer",
              fontWeight:700,fontSize:14,
              background:modelliTab===v?(dark?"#0f172a":"#fff"):"transparent",
              color:modelliTab===v?T.text:T.sub,
              boxShadow:modelliTab===v?"0 2px 8px rgba(0,0,0,0.12)":"none"}}>{l}</button>
        ))}
      </div>
      {calId&&(()=>{
        const calAttivo2 = store.calendars.find(c=>c.id===calId);
        const coloreCal2 = calAttivo2?.color||accent;
        function hexToRgb2(hex){
          const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
          return {r,g,b};
        }
        function luminance2({r,g,b}){
          const a=[r,g,b].map(v=>{ v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); });
          return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2];
        }
        function contrastColor2(hex){
          try { return luminance2(hexToRgb2(hex)) < 0.35 ? "#ffffff" : "#0f172a"; }
          catch(e){ return "#ffffff"; }
        }
        const testoContrasto2 = contrastColor2(coloreCal2);
        return (
          <div style={{margin:"0 12px 10px",display:"flex"}}>
            <CalBadge calId={calId} calAttivo={calAttivo2} coloreCal={coloreCal2}
              testoContrasto={testoContrasto2} T={T} store={store} setStore={setStore}
              updateCalendar={updateCalendar} accent={accent} setCalId={setCalId}
              fasceAutomatiche={fasceAutomatiche} coloriExtra={coloriExtra} coloriUsatiTutti={coloriUsatiTutti()}/>
          </div>
        );
      })()}

      {modelliTab==="turni"&&(
        <div style={{margin:"0 12px 10px"}}>
          <input value={ricercaModelli} onChange={e=>{const fix=preparaFixCursore(e);setRicercaModelli(e.target.value.toUpperCase());fix();}}
            placeholder="🔎 Cerca modello per nome o orario..."
            style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
              borderRadius:10,padding:"10px 12px",color:T.text,fontSize:13,
              boxSizing:"border-box",outline:"none"}}/>
        </div>
      )}
      {modelliTab==="turni"&&mostraRegoleOrdine&&(
        <div style={{margin:"0 12px 10px",background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"12px 14px",fontSize:12.5,lineHeight:1.5,color:T.text}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
            <b style={{fontSize:13}}>Come funzionano ordine e gruppi</b>
            <button onClick={()=>setMostraRegoleOrdine(false)} style={{background:"transparent",border:"none",cursor:"pointer",fontSize:16,color:T.sub}}>✕</button>
          </div>
          <div style={{fontWeight:800,marginTop:4}}>Ordine A (alfabetico) — tendine automatiche e gestibili</div>
          <div>All'inizio le tendine si decidono da sole, dal nome e dal tipo del modello (la prima regola che corrisponde): <b>APP</b> (nome che inizia per APP) · <b>AUTO</b> (AUTO) · <b>DISTACCATI</b> (D) · <b>FESTIVI</b> (F) · <b>PI</b> (PI o P.I.) · <b>H24</b> · <b>PERSONALIZZATO</b> · poi la <b>lettera iniziale</b>. APP o AUTO alla fine del nome non contano.</div>
          <div>Appena premi «↕» (spostamento) o «+ Aggiungi gruppo» le tendine diventano gruppi veri, una sola volta: da lì puoi spostare le tendine (▲▼ a tendina chiusa), rinominarle, eliminarle, crearne di nuove e spostare i modelli fra le tendine (frecce, trascinamento, selezione con 500 ms).</div>
          <div style={{fontWeight:800,marginTop:8}}>Nuovo modello o nome cambiato</div>
          <div><b>Ordine A:</b> il modello nuovo va in coda alla tendina che ha <b>più modelli con lo stesso orario d'inizio</b>; se due tendine pareggiano (o nessuna ha quell'orario) va in fondo all'elenco, in coda all'ultima tendina. Dentro le tendine i modelli stanno dove li metti tu (frecce o trascinamento) e la posizione resta salvata su tutti i dispositivi. Con le tendine automatiche (prima di «↕») vale la regola per nome. <b>Ordine B:</b> il modello va da solo nella tendina della sua fascia, dopo quelli con lo stesso orario.</div>
          <div style={{fontWeight:800,marginTop:8}}>Ordine B (per orario)</div>
          <div>Gruppi veri (MATTINA, POMERIGGIO, TERZO TURNO, NOTTE, H24…): un modello nuovo entra nel gruppo della sua fascia oraria, in fondo ai modelli simili. Puoi creare, rinominare, eliminare e spostare i gruppi; per spostare i modelli: modalità ↑↓, tieni premuto 500 ms per selezionarli, poi «Sposta nel gruppo».</div>
          <div>Con ↕ accanto alla matita scegli, per ogni gruppo, l'ordine manuale, per orario o alfabetico. La scelta si sincronizza con gli altri dispositivi.</div>
          <div style={{fontWeight:800,marginTop:8}}>Supabase</div>
          <div>Il database salva titolo, tipo, orari, posizione nei due ordini e il gruppo di ogni ordine (A e B), uguali su tutti i dispositivi.</div>
        </div>
      )}
      <div ref={modelliScrollRef} style={{flex:1,overflowY:"auto",padding:"0 12px 80px"}}>
        {modelliTab==="turni"&&(()=>{
          const modelliDelCal = calId===null
            ? modelliOrdinati
            : calcolaOrdineModelli(modelli.filter(m=>{
                const mcid = m.calendarId||mainCalId;
                return mcid===calId;
              })).concat(
                // Modelli "specchiati" da altri calendari tramite il
                // pulsante "Visualizza": mostrati in coda, in sola
                // visualizzazione (niente riordino/drag, appartengono
                // all'ordine del loro calendario proprietario).
                modelli.filter(m=>{
                  const mcid = m.calendarId||mainCalId;
                  return mcid!==calId && Array.isArray(m.visibileAncheIn) && m.visibileAncheIn.includes(calId);
                })
              );
          const q = ricercaModelli.trim().toLowerCase();
          const modelliVisibili = q
            ? modelliDelCal.filter(m=>
                (m.titolo||"").toLowerCase().includes(q) ||
                (m.label||"").toLowerCase().includes(q) ||
                (m.inizio||"").toLowerCase().includes(q))
            : modelliDelCal;
          return modelliVisibili.length===0?(
            <div style={{textAlign:"center",padding:"40px 24px",color:T.sub}}>
              <div style={{fontSize:36,marginBottom:10}}>📋</div>
              <div style={{fontSize:15,fontWeight:700,color:T.text,marginBottom:6}}>
                {q?"Nessun modello trovato":"Nessun modello"}
              </div>
              <div style={{fontSize:13}}>{q?"Prova con un altro termine di ricerca":"Premi + per creare il tuo primo modello turno"}</div>
            </div>
          ):(
            <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
              {(()=>{
                // Tendine = gruppi veri del database. Ogni ordine (A / B) ha i propri gruppi, per calendario.
                // Dentro ogni gruppo i modelli seguono la loro posizione; i modelli senza gruppo stanno sotto tutti i gruppi.
                const sezioni = []; const senzaGruppo = [];
                const gruppoDi = m => ordineModelli==="A" ? m.gruppoA : m.gruppoB;
                if(q){
                  senzaGruppo.push(...modelliVisibili);
                } else if(calId!==null){
                  const gl = gruppiDelCalendario(calId, ordineModelli);
                  const perId = new Map(gl.map(g=>[g.id,{key:"G:"+g.id, label:g.nome, gruppo:g, modelli:[]}]));
                  modelliVisibili.forEach(m=>{
                    const gid = gruppoDi(m);
                    const sez = ((m.calendarId||mainCalId)===calId && gid) ? perId.get(gid) : null;
                    if(sez) sez.modelli.push(m); else senzaGruppo.push(m);
                  });
                  gl.forEach(g=>sezioni.push(perId.get(g.id)));
                } else {
                  // Tutti i calendari: i gruppi con lo stesso nome si uniscono (sola visualizzazione, nessuna modifica dei gruppi).
                  const perNome = new Map();
                  modelliVisibili.forEach(m=>{
                    const gid = gruppoDi(m);
                    const g = gid ? (gruppi||[]).find(x=>x.id===gid && x.ordine===ordineModelli) : null;
                    if(!g){ senzaGruppo.push(m); return; }
                    const nk = String(g.nome||"").toUpperCase();
                    let sez = perNome.get(nk);
                    if(!sez){ sez = {key:"N:"+nk, label:g.nome, gruppo:null, ord:g.sortOrder||0, modelli:[]}; perNome.set(nk, sez); }
                    sez.modelli.push(m);
                  });
                  sezioni.push(...[...perNome.values()].sort((a,b)=>(a.ord-b.ord) || String(a.label).localeCompare(String(b.label))));
                }
                // ORDINE A (alfabetico): tendine AUTOMATICHE, calcolate dal nome e dal tipo del modello (nessun dato nel database;
                // i gruppi veri di ordine A non si usano). Vale la prima regola che corrisponde:
                //   APP = nome che inizia per APP · AUTO = inizia per AUTO · DISTACCATI = inizia per D · FESTIVI = inizia per F ·
                //   PI = inizia per PI / P.I. · H24 = tipo H24 · PERSONALIZZATO = orario personalizzato ·
                //   tutti gli altri = LETTERA INIZIALE (A, B, C...; accenti ignorati; cifre/simboli = "#").
                // Un nome che FINISCE per APP/AUTO (es. "F APP", "PI AUTO") NON va in APP/AUTO: segue la sua regola per prima parola.
                // Dentro ogni tendina i modelli restano in ordine alfabetico. ORDINE B: gruppi veri, poi modelli senza gruppo.
                const autoA = ordineModelli==="A" && !q && !(calId!==null && gruppiDelCalendario(calId,"A").length>0);
                const sequenza = [];
                let blocchi;
                if(autoA){
                  sezioni.length = 0; senzaGruppo.length = 0;
                  const perClasse = new Map();
                  modelliVisibili.forEach(m=>{ const k = classeModelloA(m); if(!perClasse.has(k)) perClasse.set(k, []); perClasse.get(k).push(m); });
                  const chiavi = ordinaClassiA([...perClasse.keys()]);
                  blocchi = chiavi.map(k=>({key:"C:"+k, label:k, gruppo:null, modelli:perClasse.get(k)})); // dentro la tendina vale la posizione salvata (si sposta a mano)
                  blocchi.forEach(bl=>{ sezioni.push(bl); sequenza.push({tipo:"gruppo", sz:bl}); });
                } else {
                  // ORDINE A con gruppi veri: dentro ogni tendina vale la posizione salvata (si sposta a mano).
                  sezioni.forEach(sz=>sequenza.push({tipo:"gruppo", sz}));
                  senzaGruppo.forEach(m=>sequenza.push({tipo:"modello", m}));
                  // "Blocchi" = i gruppi veri nell'ordine + in fondo il blocco dei modelli senza gruppo.
                  blocchi = [...sezioni, {key:"__SENZA__", gruppo:null, senza:true, modelli:senzaGruppo}];
                }
                const modelliPerBlocco = new Map(blocchi.map(b=>[
                  b.key,
                  ordinaModelliInGruppo(b.modelli, b.gruppo ? b.gruppo.ordineModelli||"manuale" : "manuale"),
                ]));
                const ordinati = blocchi.flatMap(b=>modelliPerBlocco.get(b.key)||[]);
                const infoMod = new Map();
                blocchi.forEach((b,sIdx)=>(modelliPerBlocco.get(b.key)||[]).forEach((m,k)=>infoMod.set(m.id,{lst:modelliPerBlocco.get(b.key),k,s:sIdx})));
                const gestibile = calId!==null && !q && !autoA;
                // Trascinamento: sullo stesso gruppo = riordino; su un altro gruppo (o sulla sua intestazione) = cambia gruppo;
                // nella zona "in fondo" = senza gruppo, in fondo. Con la ricerca attiva resta il vecchio riordino semplice.
                const riordina = async (src, dst)=>{
                  if(!src || !dst) return;
                  // Selezione multipla: si trascina uno dei selezionati -> si spostano TUTTI insieme nel gruppo in cui vengono lasciati.
                  if(gestibile && modalitaSpostamento && selSpost.includes(src)){
                    const ids = selSpost.filter(id=>infoMod.has(id));
                    if(ids.length===0 || selSpost.includes(dst)) return; // rilasciati su se stessi: nessuno spostamento
                    if(dst==="__FONDO__"){ await spostaModelliInGruppo(ids, null, null, calId); return; }
                    if(String(dst).startsWith("__G:")){
                      const blg = blocchi.find(b=>"__G:"+b.key===dst);
                      if(blg) await spostaModelliInGruppo(ids, blg.gruppo ? blg.gruppo.id : null, null, calId);
                      return;
                    }
                    const bd = infoMod.get(dst); if(!bd) return;
                    const blm = blocchi[bd.s];
                    await spostaModelliInGruppo(ids, blm.gruppo ? blm.gruppo.id : null, dst, calId);
                    return;
                  }
                  if(!gestibile){ await reorderModelli(src, dst, calId); return; }
                  const a = infoMod.get(src); if(!a) return;
                  if(dst==="__FONDO__"){ await spostaModelloInGruppo(src, null, null, calId); return; }
                  if(String(dst).startsWith("__G:")){
                    const bl = blocchi.find(b=>"__G:"+b.key===dst);
                    if(bl) await spostaModelloInGruppo(src, bl.gruppo ? bl.gruppo.id : null, null, calId);
                    return;
                  }
                  const b = infoMod.get(dst); if(!b) return;
                  if(a.lst===b.lst){
                    const criterio = blocchi[a.s]?.gruppo?.ordineModelli||"manuale";
                    if(criterio==="manuale") await reorderModelli(src, dst, calId);
                    return;
                  }
                  const bl = blocchi[b.s];
                  await spostaModelloInGruppo(src, bl.gruppo ? bl.gruppo.id : null, dst, calId);
                };
                const chiudiRinomina = ()=>setGruppoInRinomina(null);
                const confermaRinomina = async ()=>{
                  const x = gruppoInRinomina; if(!x) return;
                  const r = await rinominaGruppo(x.id, x.testo);
                  if(r && r.motivo==="esiste"){ window.alert("Esiste già un gruppo con questo nome."); return; }
                  chiudiRinomina();
                };
                const confermaNuovo = async ()=>{
                  const nome = String(nuovoGruppoTesto||"").trim(); if(!nome){ setNuovoGruppoTesto(null); return; }
                  const r = await aggiungiGruppo(nome, calId);
                  if(r && r.motivo==="esiste"){ window.alert("Esiste già un gruppo con questo nome."); return; }
                  setNuovoGruppoTesto(null);
                };
                const btnPiccolo = {background:"transparent",border:"none",cursor:"pointer",fontSize:14,padding:"0 2px",lineHeight:1,color:T.text};
                const intestazione = (sz)=>{
                  const chiuso = gruppiChiusi.has(sz.key);
                  const gg = gestibile ? sz.gruppo : null;
                  const inRin = !!gg && !!gruppoInRinomina && gruppoInRinomina.id===gg.id;
                  const idxS = sezioni.indexOf(sz);
                  const bersaglio = !!draggingId && dragOverId==="__G:"+sz.key;
                  return (
                    <>
                    <div data-gruppo-key={gestibile && sz.gruppo ? sz.key : undefined}
                      // PC (mouse): l'intestazione del gruppo accetta il rilascio (evidenziata come sul telefono):
                      // il modello trascinato, o tutti i selezionati, entrano in fondo a quel gruppo (anche se chiuso).
                      onDragOver={gestibile&&sz.gruppo&&modalitaSpostamento&&draggingId?(e)=>{
                        e.preventDefault();
                        updateAutoScroll(e.clientY);
                        const id="__G:"+sz.key;
                        dragTargetId.current=id;
                        if(dragOverId!==id) setDragOverId(id);
                      }:undefined}
                      onDrop={gestibile&&sz.gruppo&&modalitaSpostamento&&draggingId?async(e)=>{
                        e.preventDefault();
                        stopAutoScroll();
                        await riordina(dragSrcId.current, "__G:"+sz.key);
                        dragSrcId.current=null; dragTargetId.current=null;
                        setDraggingId(null); setDragOverId(null);
                      }:undefined}
                      onClick={()=>{ if(!inRin) toggleGruppoModelli(sz.key); }}
                      style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",
                        padding:"9px 12px",background:bersaglio?`${accent}22`:T.s2,fontSize:12,fontWeight:900,letterSpacing:0.5,color:T.text,
                        borderBottom:`1px solid ${T.border}`,borderTop:bersaglio?`3px solid ${accent}`:"none",gap:8}}>
                      {inRin ? (
                        <input autoFocus value={gruppoInRinomina.testo}
                          onClick={e=>e.stopPropagation()}
                          onChange={e=>setGruppoInRinomina({id:gg.id, testo:e.target.value.toUpperCase()})}
                          onKeyDown={e=>{ if(e.key==="Enter") confermaRinomina(); else if(e.key==="Escape") chiudiRinomina(); }}
                          style={{flex:1,minWidth:0,background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,padding:"5px 8px",color:T.text,fontSize:12,fontWeight:800,outline:"none"}}/>
                      ) : (
                        <span>{chiuso?"▶":"▼"}&nbsp; {sz.label}</span>
                      )}
                      <span style={{display:"flex",alignItems:"center",gap:8,color:T.sub,fontWeight:700}}>
                        {inRin ? (<>
                          <button title="Conferma" onClick={e=>{ e.stopPropagation(); confermaRinomina(); }} style={btnPiccolo}>✓</button>
                          <button title="Annulla" onClick={e=>{ e.stopPropagation(); chiudiRinomina(); }} style={btnPiccolo}>✕</button>
                        </>) : gg ? (<>
                          {modalitaSpostamento && chiuso && (<>
                            {idxS>0 && <button title="Sposta il gruppo su" onClick={e=>{ e.stopPropagation(); spostaGruppo(gg.id,"up"); }} style={btnPiccolo}>▲</button>}
                            {idxS<sezioni.length-1 && <button title="Sposta il gruppo giù" onClick={e=>{ e.stopPropagation(); spostaGruppo(gg.id,"down"); }} style={btnPiccolo}>▼</button>}
                          </>)}
                          <button title="Gestisci l'ordine dei modelli in questo gruppo" aria-label={`Gestisci l'ordine di ${sz.label}`}
                            onClick={e=>{ e.stopPropagation(); setGruppoOrdineAperto(prev=>prev===gg.id?null:gg.id); }} style={btnPiccolo}>↕️</button>
                          <button title="Rinomina gruppo" onClick={e=>{ e.stopPropagation(); setGruppoInRinomina({id:gg.id, testo:gg.nome}); }} style={btnPiccolo}>✏️</button>
                          <button title="Elimina gruppo" onClick={e=>{ e.stopPropagation(); setGruppoDaEliminare(gg.id); }} style={btnPiccolo}>🗑️</button>
                        </>) : null}
                        <span>{sz.modelli.length}</span>
                      </span>
                    </div>
                    {gg && gruppoOrdineAperto===gg.id && (
                      <div onClick={e=>e.stopPropagation()}
                        style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
                        <label htmlFor={`ordine-gruppo-${gg.id}`} style={{fontSize:12,fontWeight:700,color:T.sub,whiteSpace:"nowrap"}}>Ordine del gruppo</label>
                        <select id={`ordine-gruppo-${gg.id}`} value={gg.ordineModelli||"manuale"}
                          onChange={e=>aggiornaOrdineGruppo(gg.id,e.target.value)}
                          style={{flex:1,minWidth:0,background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,padding:"6px 8px",color:T.text,fontSize:12}}>
                          <option value="manuale">Manuale (ordine salvato)</option>
                          <option value="orario">Per orario</option>
                          <option value="alfabetico">Alfabetico</option>
                        </select>
                        <button title="Chiudi" aria-label="Chiudi gestione ordine"
                          onClick={()=>setGruppoOrdineAperto(null)}
                          style={{background:"transparent",border:"none",color:T.sub,cursor:"pointer",fontSize:16,padding:"2px 4px"}}>✕</button>
                      </div>
                    )}
                    </>
                  );
                };
                const renderModello = (m,i,arr)=>{
                const inf = infoMod.get(m.id) || {lst:[m],k:0,s:-1};
                return (
                <div key={m.id}>
                <div style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                  <ModelloCard modello={m} T={T} accent={accent} fasceAutomatiche={fasceAutomatiche}
                    nomeCalendario={store.calendars.find(c=>c.id===(m.calendarId||mainCalId))?.name||""}
                    // La modalità selezione multipla (checkbox) resta legata a editMode
                    // (serve per azioni di gruppo, es. eliminazione multipla). Le frecce
                    // ▲▼ e il drag & drop per il riordino sono invece condizionate a
                    // modalitaSpostamento (toggle dedicato ↕ in alto): fuori da editMode
                    // ma anche fuori da modalitaSpostamento, riordino disattivato — non
                    // devono più dipendere da editMode come accadeva in precedenza.
                    selectMode={!editMode&&!modalitaSpostamento}
                    selected={selectedModelloIds.includes(m.id)}
                    onToggleSelect={()=>setSelectedModelloIds(prev=>prev.includes(m.id)?prev.filter(id=>id!==m.id):[...prev,m.id])}
                    onEdit={modalitaSpostamento?(()=>{}):(()=>{ setEditModello(m); setModelForm({
                      ...m,
                      // FIX: prima qui si leggevano m.categoria_app_auto /
                      // m.categoria_turno_vuoto / m.categoria_app_auto_vuoto,
                      // campi snake_case che esistono solo nella riga grezza
                      // di Supabase — sull'oggetto "m" (già mappato in JS,
                      // vedi il mapping più in alto nel file) queste chiavi
                      // sono sempre undefined. Il risultato era che ad ogni
                      // apertura di "Modifica" i tre valori venivano azzerati
                      // subito dopo che "...m" li aveva già portati corretti,
                      // facendo sembrare impossibile selezionare o mantenere
                      // una categoria APP/AUTO o TURNO. "...m" da solo porta
                      // già m.categoria, m.categoriaAppAuto, m.turnoVuoto e
                      // m.appAutoVuoto nel formato giusto: non serve altro.
                    }); setOrigineModelForm("lista"); setShowModelForm(true); })}
                    onDelete={()=>deleteModello(m.id)}
                    // Frecce ▲▼: sempre disponibili, spostano di UNA posizione
                    // nell'elenco realmente visibile (modelliVisibili, filtrato
                    // per calendario se un calendario specifico è selezionato).
                    // Disattivate quando la ricerca è attiva: modelliVisibili in
                    // quel caso è un sottoinsieme filtrato per testo, e l'indice i
                    // non corrisponde più alla posizione reale tra i modelli del
                    // calendario, quindi uno spostamento sposterebbe il modello
                    // nel posto sbagliato.
                    onMoveUp={modalitaSpostamento&&!q&&(m.calendarId||mainCalId)===calId&&(inf.k>0?(blocchi[inf.s]?.gruppo?.ordineModelli||"manuale")==="manuale":gestibile&&inf.s>0)?(inf.k>0?()=>moveH24(m.id,"up",calId,inf.lst[inf.k-1].id):()=>spostaModelloInGruppo(m.id, blocchi[inf.s-1].gruppo?blocchi[inf.s-1].gruppo.id:null, null, calId)):null}
                    onMoveDown={modalitaSpostamento&&!q&&(m.calendarId||mainCalId)===calId&&(inf.k<inf.lst.length-1?(blocchi[inf.s]?.gruppo?.ordineModelli||"manuale")==="manuale":gestibile&&inf.s<blocchi.length-1)?(inf.k<inf.lst.length-1?()=>moveH24(m.id,"down",calId,inf.lst[inf.k+1].id):()=>spostaModelloInGruppo(m.id, blocchi[inf.s+1].gruppo?blocchi[inf.s+1].gruppo.id:null, blocchi[inf.s+1].modelli[0]?blocchi[inf.s+1].modelli[0].id:null, calId)):null}
                    // Drag & drop: disponibile solo in modalitaSpostamento, per
                    // spostamenti più ampi rispetto alle frecce ▲▼.
                    isDragging={draggingId===m.id || (!!draggingId && selSpost.includes(draggingId) && selSpost.includes(m.id))}
                    selMulti={modalitaSpostamento&&gestibile&&selSpost.includes(m.id)}
                    selMultiAttiva={modalitaSpostamento&&gestibile&&selSpost.length>0}
                    numSelMulti={selSpost.length}
                    onToggleSelMulti={modalitaSpostamento&&gestibile&&(m.calendarId||mainCalId)===calId?()=>setSelSpost(p=>p.includes(m.id)?p.filter(x=>x!==m.id):[...p,m.id]):null}
                    onSelezioneLunga={modalitaSpostamento&&gestibile&&(m.calendarId||mainCalId)===calId&&!selSpost.includes(m.id)?()=>{ touchSrcId.current=null; touchTargetId.current=null; stopAutoScroll(); setDraggingId(null); setDragOverId(null); setSelSpost(p=>p.includes(m.id)?p:[...p,m.id]); }:null}
                    isDropTarget={dragOverId===m.id && draggingId!==m.id}
                    // Su touch questi tre handler NON scattano più al primo tocco:
                    // ModelloCard (04-Rotazione.jsx) li chiama solo dopo un
                    // long-press di 500ms. Prima dei 500ms il dito scorre la lista
                    // normalmente. Lo scroll durante il drag è bloccato da
                    // ModelloCard con un listener nativo non-passive, quindi qui
                    // non serve più e.preventDefault().
                    onTouchStart={modalitaSpostamento&&(m.calendarId||mainCalId)===calId?()=>{ touchSrcId.current=m.id; touchTargetId.current=m.id; setDraggingId(m.id); }:null}
                    onTouchMove={modalitaSpostamento?(e)=>{
                      const t=e.touches[0];
                      updateAutoScroll(t.clientY);
                      const el=document.elementFromPoint(t.clientX,t.clientY);
                      // La zona "in fondo" ha id speciale "__FONDO__" (data-fondo).
                      const card=el?.closest("[data-modello-id]") || el?.closest("[data-gruppo-key]") || el?.closest("[data-fondo]");
                      if(card){
                        const id=card.getAttribute("data-modello-id") || (card.getAttribute("data-gruppo-key") ? "__G:"+card.getAttribute("data-gruppo-key") : "__FONDO__");
                        touchTargetId.current=id;
                        if(dragOverId!==id) setDragOverId(id);
                      }
                    }:null}
                    onTouchEnd={modalitaSpostamento?async()=>{
                      stopAutoScroll();
                      if(!touchSrcId.current){ setDraggingId(null); setDragOverId(null); return; }
                      await riordina(touchSrcId.current, touchTargetId.current);
                      touchSrcId.current=null; touchTargetId.current=null;
                      setDraggingId(null); setDragOverId(null);
                    }:null}
                    // Il drag col mouse (HTML5 drag&drop nativo) è notoriamente
                    // inaffidabile nel calcolare "su quale card sto passando" quando
                    // si aggiorna lo state ad ogni dragover su liste con molte righe:
                    // gli eventi possono arrivare fuori ordine o essere persi durante
                    // i re-render, causando drop sulla card sbagliata ("a casaccio").
                    // Soluzione: uso la stessa tecnica del touch — leggo le coordinate
                    // del cursore e trovo la card realmente sotto il puntatore con
                    // elementFromPoint, invece di fidarmi di quale card ha generato
                    // l'evento onDragOver/onDrop. Così mouse e touch condividono
                    // esattamente la stessa logica di targeting, niente più divergenze.
                    //
                    // Condizionati a modalitaSpostamento (come i touch handler sopra):
                    // ModelloCard imposta draggable={!!(onDragStart)}, quindi passare
                    // null qui disattiva anche l'attributo HTML draggable, non solo la
                    // logica — fuori da modalitaSpostamento la card non è più afferrabile.
                    onDragStart={modalitaSpostamento&&(m.calendarId||mainCalId)===calId?(e)=>{
                      dragSrcId.current=m.id;
                      dragTargetId.current=m.id;
                      setDraggingId(m.id);
                      if(e?.dataTransfer){ e.dataTransfer.effectAllowed="move"; try{e.dataTransfer.setData("text/plain",m.id);}catch(_){} }
                    }:null}
                    onDragOver={modalitaSpostamento?(e)=>{
                      e.preventDefault();
                      updateAutoScroll(e.clientY);
                      const el=document.elementFromPoint(e.clientX,e.clientY);
                      const card=el?.closest("[data-modello-id]") || el?.closest("[data-gruppo-key]") || el?.closest("[data-fondo]");
                      const id=card?(card.getAttribute("data-modello-id") || (card.getAttribute("data-gruppo-key") ? "__G:"+card.getAttribute("data-gruppo-key") : "__FONDO__")):m.id;
                      dragTargetId.current=id;
                      if(dragOverId!==id) setDragOverId(id);
                    }:null}
                    onDrop={modalitaSpostamento?async(e)=>{
                      stopAutoScroll();
                      // Uso sempre dragTargetId (calcolato via elementFromPoint),
                      // MAI l'id della card che ha ricevuto l'evento onDrop: quella
                      // può non coincidere con la posizione reale del cursore quando
                      // il drag nativo perde precisione su liste lunghe.
                      await riordina(dragSrcId.current, dragTargetId.current);
                      dragSrcId.current=null; dragTargetId.current=null;
                      setDraggingId(null); setDragOverId(null);
                    }:null}
                    onDragEnd={modalitaSpostamento?()=>{
                      // Copre il caso di drag rilasciato fuori da una card valida
                      // (es. fuori dalla lista): ripulisce comunque lo stato visivo.
                      stopAutoScroll();
                      dragSrcId.current=null; dragTargetId.current=null;
                      setDraggingId(null); setDragOverId(null);
                    }:null}/>
                </div>
                </div>
                );
                };
                const chiaviGruppi = sezioni.map(s=>s.key);
                const tuttiAperti = chiaviGruppi.length>0 && chiaviGruppi.every(k=>!gruppiChiusi.has(k));
                return (<>
                  {chiaviGruppi.length>0 && (
                    <div style={{display:"flex",justifyContent:"flex-end",padding:"6px 12px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
                      <button onClick={()=>impostaGruppiChiusi(chiaviGruppi, tuttiAperti)}
                        title={tuttiAperti?"Chiudi tutte le tendine":"Apri tutte le tendine"}
                        style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,padding:"5px 10px",cursor:"pointer",fontWeight:800,fontSize:12}}>
                        {tuttiAperti?"▶ Chiudi tutti":"▼ Apri tutti"}
                      </button>
                    </div>
                  )}
                  {sequenza.map(it=> it.tipo==="gruppo" ? (
                    <Fragment key={it.sz.key}>
                      {intestazione(it.sz)}
                      {!gruppiChiusi.has(it.sz.key) && (modelliPerBlocco.get(it.sz.key)||[]).map(m=>renderModello(m, ordinati.indexOf(m), ordinati))}
                    </Fragment>
                  ) : renderModello(it.m, ordinati.indexOf(it.m), ordinati))}
                  {calId!==null&&!q&&(
                    <div style={{padding:"10px 12px",borderTop:`1px solid ${T.border}`}}>
                      {nuovoGruppoTesto===null ? (
                        <button onClick={()=>setNuovoGruppoTesto("")}
                          style={{width:"100%",background:T.s2,border:`1px dashed ${T.border}`,borderRadius:10,color:T.text,padding:"10px 12px",cursor:"pointer",fontWeight:800,fontSize:13}}>
                          + Aggiungi gruppo
                        </button>
                      ) : (
                        <div style={{display:"flex",gap:8,alignItems:"center"}}>
                          <input autoFocus value={nuovoGruppoTesto} placeholder="Nome del nuovo gruppo"
                            onChange={e=>setNuovoGruppoTesto(e.target.value.toUpperCase())}
                            onKeyDown={e=>{ if(e.key==="Enter") confermaNuovo(); else if(e.key==="Escape") setNuovoGruppoTesto(null); }}
                            style={{flex:1,minWidth:0,background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px 10px",color:T.text,fontSize:13,outline:"none"}}/>
                          <button onClick={confermaNuovo}
                            style={{background:accent,border:"none",borderRadius:8,color:getContrastTextColor(accent),padding:"8px 12px",cursor:"pointer",fontWeight:800,fontSize:12}}>Crea</button>
                          <button onClick={()=>setNuovoGruppoTesto(null)}
                            style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,color:T.sub,padding:"8px 10px",cursor:"pointer",fontWeight:700,fontSize:12}}>Annulla</button>
                        </div>
                      )}
                    </div>
                  )}
                </>);
              })()}
              {/* Zona "in fondo": visibile solo mentre si trascina. Senza di essa
                  l'ultimo posto era irraggiungibile (il modello viene sempre
                  inserito PRIMA della card su cui si rilascia). */}
              {draggingId&&calId!==null&&(
                <div data-fondo="1"
                  onDragOver={(e)=>{ e.preventDefault(); dragTargetId.current="__FONDO__"; if(dragOverId!=="__FONDO__") setDragOverId("__FONDO__"); }}
                  onDrop={async()=>{
                    stopAutoScroll();
                    await ((ricercaModelli.trim() || ordineModelli==="A") ? reorderModelli(dragSrcId.current, "__FONDO__", calId) : (selSpost.includes(dragSrcId.current) ? spostaModelliInGruppo(selSpost, null, null, calId) : spostaModelloInGruppo(dragSrcId.current, null, null, calId)));
                    dragSrcId.current=null; dragTargetId.current=null;
                    setDraggingId(null); setDragOverId(null);
                  }}
                  style={{
                    padding:"18px 14px", textAlign:"center", fontSize:13, fontWeight:800,
                    color:dragOverId==="__FONDO__"?accent:T.sub,
                    borderTop:dragOverId==="__FONDO__"?`3px solid ${accent}`:`1px dashed ${T.border}`,
                    background:dragOverId==="__FONDO__"?`${accent}14`:"transparent"}}>
                  {"⬇ Rilascia qui per mettere in fondo (senza gruppo)"}
                </div>
              )}
            </div>
          );
        })()}
        {modelliTab==="turni"&&modalitaSpostamento&&calId!==null&&selSpost.length>0&&(
          <div style={{position:"sticky",bottom:0,background:T.surface,border:`1px solid ${T.border}`,
            borderRadius:14,padding:"10px 14px",marginTop:10,display:"flex",alignItems:"center",
            justifyContent:"space-between",gap:10,boxShadow:"0 -4px 16px rgba(0,0,0,0.08)"}}>
            <span style={{fontSize:13,fontWeight:700,color:T.text}}>{selSpost.length} selezionati</span>
            <select value="" title="Sposta i modelli selezionati in un gruppo"
              onChange={async e=>{ const v=e.target.value; if(!v) return; await spostaModelliInGruppo(selSpost, v==="__NESSUNO__"?null:v, null, calId); setSelSpost([]); }}
              style={{flex:1,minWidth:0,background:accent,border:"none",borderRadius:8,color:getContrastTextColor(accent),padding:"8px 10px",fontWeight:800,fontSize:12,cursor:"pointer"}}>
              <option value="">Sposta nel gruppo…</option>
              {gruppiDelCalendario(calId, ordineModelli).map(g=><option key={g.id} value={g.id} style={{color:"#000"}}>{g.nome}</option>)}
              <option value="__NESSUNO__" style={{color:"#000"}}>Senza gruppo</option>
            </select>
            <button onClick={()=>setSelSpost([])}
              style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,flexShrink:0,
                color:T.sub,padding:"7px 12px",cursor:"pointer",fontWeight:700,fontSize:12}}>
              Annulla selezione
            </button>
          </div>
        )}
        {modelliTab==="turni"&&!editMode&&!modalitaSpostamento&&selectedModelloIds.length>0&&(
          <div style={{position:"sticky",bottom:0,background:T.surface,border:`1px solid ${T.border}`,
            borderRadius:14,padding:"10px 14px",marginTop:10,display:"flex",alignItems:"center",
            justifyContent:"space-between",boxShadow:"0 -4px 16px rgba(0,0,0,0.08)"}}>
            <span style={{fontSize:13,fontWeight:700,color:T.text}}>{selectedModelloIds.length} selezionati</span>
            <div style={{display:"flex",gap:8}}>
              <button onClick={()=>setSelectedModelloIds([])}
                style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                  color:T.sub,padding:"7px 12px",cursor:"pointer",fontWeight:700,fontSize:12}}>
                Annulla
              </button>
              {selectedModelloIds.length===1&&(
                <button onClick={()=>{
                    const m=modelli.find(x=>x.id===selectedModelloIds[0]);
                    if(m){ setEditModello(m); setModelForm({
                      ...m,
                      // Stesso fix del punto gemello sopra: "...m" porta già
                      // i campi corretti in camelCase, non serve rileggerli
                      // da chiavi snake_case che qui non esistono.
                    }); setOrigineModelForm("lista"); setShowModelForm(true); setSelectedModelloIds([]); }
                  }}
                  style={{background:accent,border:"none",borderRadius:8,
                    color:getContrastTextColor(accent),padding:"7px 14px",cursor:"pointer",fontWeight:800,fontSize:12}}>
                  ✏️ Modifica
                </button>
              )}
              <button onClick={()=>setConfermaEliminaMultipla(true)}
                style={{background:"#ef4444",border:"none",borderRadius:8,
                  color:"#fff",padding:"7px 14px",cursor:"pointer",fontWeight:800,fontSize:12}}>
                🗑️ Elimina
              </button>
            </div>
          </div>
        )}
        {gruppoDaEliminare&&(()=>{
          const g = (gruppi||[]).find(x=>x.id===gruppoDaEliminare); if(!g) return null;
          const n = (modelli||[]).filter(m=>m && (g.ordine==="A" ? m.gruppoA : m.gruppoB)===g.id).length;
          return (
            <ConfermaEliminazione T={T} testo={`Eliminare il gruppo ${g.nome}? I ${n} modelli al suo interno NON vengono eliminati: tornano senza gruppo.`}
              onConferma={async()=>{ setGruppoDaEliminare(null); await eliminaGruppo(g.id); }}
              onAnnulla={()=>setGruppoDaEliminare(null)}/>
          );
        })()}
        {confermaEliminaMultipla&&(
          <ConfermaEliminazione T={T} testo={`Eliminare ${selectedModelloIds.length} modelli selezionati?`}
            onConferma={async()=>{
              setConfermaEliminaMultipla(false);
              for(const id of selectedModelloIds) await deleteModello(id);
              setSelectedModelloIds([]);
            }}
            onAnnulla={()=>setConfermaEliminaMultipla(false)}/>
        )}
        {modelliTab==="rotazioni"&&(
          <div style={{paddingBottom:80}}>
            {rotazioni.length===0?(
              <div style={{textAlign:"center",padding:"32px 24px",color:T.sub}}>
                <div style={{fontSize:36,marginBottom:10}}>🔄</div>
                <div style={{fontSize:15,fontWeight:700,color:T.text,marginBottom:6}}>Nessuna rotazione</div>
                <div style={{fontSize:12,marginBottom:12}}>Premi + per creare una rotazione</div>
                <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:12,textAlign:"left"}}>
                  <div style={{fontSize:11,fontWeight:700,color:T.sub,marginBottom:8}}>TIPI DISPONIBILI</div>
                  {[
                    ["🗓 Domeniche 1/4","1 domenica lavoro (festivo) + 3 riposo ogni 4 settimane"],
                    ["📅 RS/NL Scalante","RS venerdì→NL+7gg, poi giovedì, poi mercoledì... (salta domenica)"],
                    ["🔄 NL/RS classico","NL e RS a rotazione settimanale scalante"],
                    ["📋 Personalizzata","Griglia libera giorno per giorno"],
                  ].map(([t,d])=>(
                    <div key={t} style={{marginBottom:8}}>
                      <div style={{fontSize:12,fontWeight:700,color:T.text}}>{t}</div>
                      <div style={{fontSize:11,color:T.sub}}>{d}</div>
                    </div>
                  ))}
                </div>
              </div>
            ):(
              <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
                {[...rotazioni].sort((a,b)=>{
                  const sa=a.sortOrder||0, sb=b.sortOrder||0;
                  if(sa!==sb) return sa-sb;
                  return String(a.id).localeCompare(String(b.id));
                }).map((r,i,arr)=>(
                  <div key={r.id} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                    <RotazioneCard rot={r} T={T} accent={accent} modelli={
                        modelliOrdinati.filter(m=>modelloVisibileInCalendario(m, calId, mainCalId))
                      }
                      onOpen={()=>setShowRotDetail(r.id)}
                      onEdit={()=>{ setEditRotazione(r); setRotForm({
                        tipo:r.tipo, titolo:r.titolo||"", dataInizio:r.dataInizio||"",
                        nSettimane:r.nSettimane||52, modellaLavoroId:r.modellaLavoroId||null,
                        modelloNLId:r.modelloNLId||null, modelloRSId:r.modelloRSId||null,
                        modelloG3Id:r.modelloG3Id||null, modelloG4Id:r.modelloG4Id||null,
                        griglia:r.griglia||{}, reperibilitaTurnoPartenza:r.reperibilitaTurnoPartenza||"14-24",
                      }); setShowRotForm(true); }}
                      onDelete={()=>deleteRotazione(r.id)}
                      onMoveUp={i>0?()=>moveRotazione(r.id,"up"):null}
                      onMoveDown={i<arr.length-1?()=>moveRotazione(r.id,"down"):null}/>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {modelliTab==="colori"&&(()=>{
          const eqHex = (a,b)=> String(a||"").toLowerCase()===String(b||"").toLowerCase();
          const hexModello = (m)=> m?.coloreCustom||m?.colore||null;
          // Solo i modelli del calendario selezionato (calId null = tutti i calendari).
          const modelliColori = calId===null ? modelli : modelli.filter(m=>modelloVisibileInCalendario(m, calId, mainCalId));
          function contaModelli(hex){ return modelliColori.filter(m=>eqHex(hexModello(m),hex)).length; }
          // Un gruppo per ogni colore realmente usato dai modelli, nell'ordine
          // dei blocchi della lista modelli; in coda i colori registrati ma
          // vuoti (aggiunti con "+"), eliminabili con la X.
          const righeTutte = [];
          const visti = new Set();
          const aggiungiRiga = (hex)=>{
            const k = String(hex).toLowerCase();
            if(visti.has(k)) return;
            visti.add(k);
            const reg = coloriExtra.find(c=>eqHex(c.hex,hex));
            const fasciaLegata = fasceAutomatiche.find(f=>eqHex(f.color,hex));
            const nome = (reg&&reg.label) || (fasciaLegata&&fasciaLegata.label) || (eqHex(hex,COLORE_H24)?"H24":null) || String(hex).toUpperCase();
            righeTutte.push({
              key:k, hex, label:nome,
              sub: "",
              count:contaModelli(hex),
            });
          };
          modelliOrdinati.filter(m=>calId===null || modelloVisibileInCalendario(m, calId, mainCalId)).forEach(m=>{ const h = hexModello(m); if(h) aggiungiRiga(h); });
          coloriExtra.slice().sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0)).forEach(c=>aggiungiRiga(c.hex));
          // Posizione dei gruppi: i colori registrati seguono il loro sortOrder
          // (modificabile con le frecce); quelli non ancora registrati restano in coda.
          righeTutte.forEach(r=>{ r.reg = coloriExtra.find(c=>eqHex(c.hex,r.hex))||null; });
          righeTutte.sort((a,b)=>{
            if(a.reg&&b.reg) return (a.reg.sortOrder||0)-(b.reg.sortOrder||0);
            if(a.reg) return -1;
            if(b.reg) return 1;
            return 0;
          });
          // In un calendario si vedono SOLO i colori usati dai suoi modelli. I gruppi vuoti (registrati ma senza modelli) si vedono e si eliminano dalla vista TUTTI.
          if(calId!==null){ for(let k=righeTutte.length-1;k>=0;k--){ if(righeTutte[k].count===0) righeTutte.splice(k,1); } }
          const ordineVisibile = righeTutte.filter(r=>r.reg).map(r=>r.reg.hex);
          return (
            <div style={{paddingBottom:80}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8,paddingLeft:4}}>
                <div style={{fontSize:11,color:T.sub,fontWeight:700}}>COLORI</div>
                <button onClick={()=>setShowAddColorPicker(true)}
                  style={{background:accent,border:"none",borderRadius:8,padding:"4px 12px",
                    fontSize:16,fontWeight:800,cursor:"pointer",color:getContrastTextColor(accent)}}>+</button>
              </div>
              <div style={{fontSize:11,color:T.sub,marginBottom:8,paddingLeft:4}}>
                Un gruppo per ogni colore usato dai modelli. Tocca un colore per rinominarlo o per riassegnarlo ai modelli.
              </div>
              <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
                {righeTutte.map((r,i,arr)=>{
                  // Frecce per spostare la posizione del gruppo. La X compare solo sui gruppi vuoti.
                  const regRiga = r.reg;
                  return (
                    <div key={r.key} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                      <ColorRow T={T} accent={accent} hex={r.hex} label={r.label} sub={r.sub}
                        count={r.count} onClick={()=>setShowColorAssignPicker(r.hex)}
                        onRemove={(r.count===0 && regRiga)?()=>removeColoreExtra(regRiga.hex):null}
                        onMoveUp={(regRiga && i>0 && arr[i-1].reg)?()=>moveColoreExtra(regRiga.hex,"up",ordineVisibile):null}
                        onMoveDown={(regRiga && i<arr.length-1 && arr[i+1].reg)?()=>moveColoreExtra(regRiga.hex,"down",ordineVisibile):null}/>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {showAddColorPicker&&(
        <ColorPickerModal T={T} cur="#3b82f6" title="Aggiungi colore"
          coloriUsati={coloriUsatiTutti()}
          onRiordinaUsati={riordinaColoriUsati}
          getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
          modelliColore={datiModelliPicker(false)}
          modelliAssegnabili={datiModelliPicker(false)}
          calendariPicker={store.calendars}
          onPick={async(p,nome,ids)=>{
            addColoreExtra(p,nome);
            setShowAddColorPicker(false);
            const agg = (ids&&ids.aggiungi)||[];
            const rim = (ids&&ids.rimuovi)||[];
            let n = 0;
            if(agg.length>0 || rim.length>0){
              setBanner("⏳ Applico il colore ai modelli…");
              try{
                const r = await assegnaColoreAModelli(agg, rim, p);
                n = (r&&r.n)||0;
              }catch(e){
                segnalaErrore(e, "Aggiungi colore");
                setBanner("❌ Errore nell'assegnazione del colore. Controlla il Log.");
                return;
              }
            }
            setBanner(`✅ Colore ${nome||String(p).toUpperCase()} aggiunto${n>0?` · ${n} ${n===1?"modello aggiornato":"modelli aggiornati"}`:""}.`);
            setTimeout(()=>setBanner(null), 500); // breve: il dettaglio resta nel Log
          }}
          onClose={()=>setShowAddColorPicker(false)}/>
      )}

      {showColorAssignPicker&&(()=>{
        const hex = showColorAssignPicker;
        const eqHexP = (a,b)=> String(a||"").toLowerCase()===String(b||"").toLowerCase();
        const fasciaCorrente = fasceAutomatiche.find(f=>eqHexP(f.color,hex));
        const coloreExtraCorrente = coloriExtra.find(c=>eqHexP(c.hex,hex));
        // Nome del gruppo: salvato in Colori, indipendente dalla fascia.
        const nomeAttuale = coloreExtraCorrente?.label ?? (fasciaCorrente ? fasciaCorrente.label : (eqHexP(hex,COLORE_H24) ? "H24" : ""));
        return (
          <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.85)",zIndex:600,
            display:"flex",flexDirection:"column"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
              padding:"16px 16px 8px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
              <button onClick={()=>{setShowColorAssignPicker(null);setColorAssignCalFiltro(null);}}
                style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>‹</button>
              <button onClick={()=>{setShowEditFasciaColor(hex);}}
                style={{display:"flex",alignItems:"center",gap:8,background:"none",border:"none",cursor:"pointer",padding:4}}>
                <div style={{width:18,height:18,borderRadius:"50%",background:hex,border:`1px solid ${T.border}`,flexShrink:0}}/>
                <div style={{fontSize:11,color:T.sub}}>{hex.toUpperCase()}</div>
              </button>
              <div style={{width:32}}/>
            </div>
            <div style={{padding:"10px 16px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
              <input value={nomeAttuale}
                onChange={e=>updateColoreExtraLabel(coloreExtraCorrente ? coloreExtraCorrente.hex : hex, e.target.value.toUpperCase())}
                placeholder="Nome di questo colore"
                style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                  padding:"9px 12px",color:T.text,fontSize:16,fontWeight:900,outline:"none",boxSizing:"border-box"}}/>
            </div>
            <div style={{padding:"10px 16px",fontSize:12,color:T.sub,background:T.s2}}>
              Assegnando qui un modello, quel modello userà questo colore.
              {fasciaCorrente&&` Questo colore è anche quello della fascia ${fasciaCorrente.label}: cambiandolo qui cambia anche in Impostazioni (e viceversa).`}
            </div>
            {store.calendars.length>1&&(()=>{
              const calSelezionati = colorAssignCalFiltro===null ? store.calendars.map(c=>c.id) : colorAssignCalFiltro;
              function toggleCal(cid){
                setColorAssignCalFiltro(prev=>{
                  const base = prev===null ? store.calendars.map(c=>c.id) : prev;
                  const next = base.includes(cid) ? base.filter(id=>id!==cid) : [...base, cid];
                  return next;
                });
              }
              return (
                <div style={{padding:"10px 16px",background:T.bg,borderBottom:`1px solid ${T.border}`}}>
                  <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:6}}>
                    CALENDARI DA MOSTRARE
                  </div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                    {store.calendars.map(c=>{
                      const attivo = calSelezionati.includes(c.id);
                      return (
                        <button key={c.id} onClick={()=>toggleCal(c.id)}
                          style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",
                            background:attivo?"#eab308":T.s2,
                            border:`1.5px solid ${attivo?"#eab308":T.border}`,
                            borderRadius:20,padding:"4px 10px 4px 6px"}}>
                          <div style={{width:8,height:8,borderRadius:"50%",background:c.color}}/>
                          <span style={{color:attivo?"#0f172a":T.text,fontSize:12,fontWeight:700}}>{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            <div style={{flex:1,overflowY:"auto",padding:12,background:T.bg}}>
              {modelli.length===0?(
                <div style={{textAlign:"center",padding:"40px 24px",color:T.sub}}>
                  Nessun modello creato ancora.
                </div>
              ):(
              <CercaModelli T={T}>{(filtra,cercando)=>{
              return (()=>{
                const calSelezionati = colorAssignCalFiltro===null ? store.calendars.map(c=>c.id) : colorAssignCalFiltro;
                const gruppiColorePerCalendario = store.calendars
                  .filter(c=>calSelezionati.includes(c.id))
                  .map(c=>({
                    cal: c,
                    // Gli assegnati a questo colore in cima (voluto), poi gli altri; in ogni parte l'ordine della lista Modelli.
                    modelli: filtra(modelliOrdinati.filter(m=>modelloVisibileInCalendario(m, c.id, mainCalId))),
                  }))
                  .filter(g=>g.modelli.length>0);
                // Modelli che non risultano in nessun calendario esistente: prima sparivano dalla lista.
                if(colorAssignCalFiltro===null){
                  const orfani = filtra(modelliOrdinati.filter(m=>!store.calendars.some(c=>modelloVisibileInCalendario(m, c.id, mainCalId))));
                  if(orfani.length>0) gruppiColorePerCalendario.push({cal:{id:"__senza_cal",name:"Senza calendario",color:"#94a3b8"}, modelli:orfani});
                }
                if(gruppiColorePerCalendario.length===0) return <NessunModello T={T}/>;
                return (
                  <div style={{display:"flex",flexDirection:"column",gap:14}}>
                    {gruppiColorePerCalendario.map(({cal, modelli:modelliCal})=>{
                      const idsSel = snapSelColoreRef.current.ids;
                      const assegnati = (idsSel && idsSel.size>0) ? modelliCal.filter(x=>idsSel.has(x.id)) : [];
                      const altri = (idsSel && idsSel.size>0) ? modelliCal.filter(x=>!idsSel.has(x.id)) : modelliCal;
                      const rigaColore = (m,i,arr)=>{
                            const selezionato = eqHexP(m.coloreCustom||m.colore, hex);
                            const coloreAttuale = m.coloreCustom||m.colore||(m.tempo==="h24"?COLORE_H24:colByTime(m.inizio));
                            return (
                              <div key={m.id} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                                <div onClick={()=>{
                                  // Colore sempre esplicito: deselezionando, il modello
                                  // riprende il colore della fascia per il suo orario
                                  // (calcolato al salvataggio) e resta fisso.
                                  if(selezionato){ saveModello({...m, coloreCustom: null}); return; }
                                  saveModello({...m, coloreCustom: hex});
                                }} style={{display:"flex",alignItems:"center",padding:"12px 14px",cursor:"pointer"}}>
                                  <div style={{width:20,height:20,borderRadius:6,marginRight:12,flexShrink:0,
                                    border:`2px solid ${selezionato?hex:T.border}`,
                                    background:selezionato?hex:"transparent",
                                    display:"flex",alignItems:"center",justifyContent:"center"}}>
                                    {selezionato&&<span style={{color:"#fff",fontSize:13,fontWeight:900}}>✓</span>}
                                  </div>
                                  <div style={{width:10,height:10,borderRadius:"50%",background:coloreAttuale,marginRight:10,flexShrink:0}}/>
                                  <div style={{flex:1,minWidth:0}}>
                                    <div style={{fontSize:15,fontWeight:700,color:T.text}}>{m.label||m.titolo||"Senza nome"}</div>
                                    <div style={{fontSize:11,color:T.sub}}>
                                      {m.tempo==="h24"?"H24":m.inizio?`${m.inizio}${m.fine?` - ${m.fine}`:""}`:""}
                                      {!selezionato?" · colore diverso":""}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                      };
                      return (
                      <div key={cal.id}>
                        <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6,paddingLeft:2}}>
                          <div style={{width:8,height:8,borderRadius:"50%",background:cal.color}}/>
                          <span style={{fontSize:12,fontWeight:800,color:T.sub,textTransform:"uppercase"}}>{cal.name}</span>
                        </div>
                        {assegnati.length>0 && (
                          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden",marginBottom:10}}>
                            <div style={{padding:"9px 12px",background:T.s2,fontSize:12,fontWeight:900,letterSpacing:0.5,color:T.text,borderBottom:`1px solid ${T.border}`}}>✓ ASSEGNATI A QUESTO COLORE · {assegnati.length}</div>
                            {assegnati.map((m,i,arr)=>rigaColore(m,i,arr))}
                          </div>
                        )}
                        {altri.length>0 && (
                          <ElencoModelliTendine chiave={"colore_"+cal.id} modelli={altri} ordine={ordineModelli}
                            calId={cal.id==="__senza_cal"?null:cal.id} mainCalId={mainCalId}
                            gruppiDelCalendario={gruppiDelCalendario} gruppi={gruppi} cercando={cercando} T={T}
                            renderRiga={rigaColore}/>
                        )}
                      </div>
                      );
                    })}
                  </div>
                );
              })();
              }}</CercaModelli>
              )}
            </div>
            <div style={{padding:12,borderTop:`1px solid ${T.border}`,background:T.surface}}>
              <button onClick={()=>{setShowColorAssignPicker(null);setColorAssignCalFiltro(null);}}
                style={{width:"100%",background:accent,border:"none",borderRadius:10,
                  color:getContrastTextColor(accent),padding:"12px 0",cursor:"pointer",fontWeight:800,fontSize:14}}>
                Fatto
              </button>
            </div>
          </div>
        );
      })()}

      {showEditFasciaColor&&(
        <ColorPickerModal T={T} cur={showEditFasciaColor} title="Cambia colore"
          coloriUsati={coloriUsatiTutti().filter(h=>String(h).toLowerCase()!==String(showEditFasciaColor).toLowerCase())}
          onRiordinaUsati={riordinaColoriUsati}
          getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
          modelliColore={datiModelliPicker(false)}
          onPick={async(p, nome)=>{
            const old = showEditFasciaColor;
            if(String(old).toLowerCase()===String(p).toLowerCase()){
              if(nome) updateColoreExtraLabel(p, nome);
              return;
            }
            setShowColorAssignPicker(p);
            // Cambia solo i modelli del calendario aperto (calId null = tutti i calendari).
            const soloIds = calId===null ? null : modelli.filter(m=>m && modelloVisibileInCalendario(m, calId, mainCalId)).map(m=>m.id);
            await replaceColoreEverywhere(old, p, nome, soloIds);
          }}
          onClose={()=>setShowEditFasciaColor(null)}/>
      )}

      {showRotForm&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.75)",zIndex:300,
          display:"flex",alignItems:"flex-end"}}
          onClick={e=>{if(e.target===e.currentTarget)setShowRotForm(false);}}>
          <div style={{background:T.surface,borderRadius:"18px 18px 0 0",width:"100%",
            maxWidth:480,margin:"0 auto",maxHeight:"92vh",overflowY:"auto"}}
            onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"16px 16px 0"}}>
              <button onClick={()=>setShowRotForm(false)}
                style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer",padding:4}}>‹</button>
              <div style={{fontSize:16,fontWeight:900,color:T.text}}>
                {editRotazione?"Modifica rotazione":"Nuova rotazione"}
              </div>
              <div style={{width:32}}/>
            </div>
            <RotazioneForm T={T} form={rotForm} setForm={setRotForm} accent={accent} fasceAutomatiche={fasceAutomatiche} modelli={
                modelli.filter(m=>modelloVisibileInCalendario(m, calId, mainCalId))
              }
              sortedModelli={
                modelliOrdinati.filter(m=>modelloVisibileInCalendario(m, calId, mainCalId))
              }
              onSave={()=>{ saveRotazione({...rotForm,id:editRotazione?.id}); setShowRotForm(false); }}/>
          </div>
        </div>
      )}

      {showRotDetail&&(()=>{
        const rot=rotazioni.find(r=>r.id===showRotDetail);
        if(!rot) return null;
        return (
          <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:T.bg,zIndex:400,display:"flex",flexDirection:"column"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
              padding:"16px 16px 8px",borderBottom:`1px solid ${T.border}`,background:T.surface}}>
              <button onClick={()=>setShowRotDetail(null)}
                style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>‹</button>
              <div style={{textAlign:"center"}}>
                <div style={{fontSize:16,fontWeight:900,color:T.text}}>{rot.titolo||"Rotazione"}</div>
                <div style={{fontSize:12,color:T.sub}}>
                  {rot.tipo==="domeniche" && rot.dataInizio
                    ? `${rot.nSettimane || 52} settimane (${Math.ceil((rot.nSettimane || 52)/4)} domeniche di lavoro)`
                    : rot.tipo==="reperibilita"
                    ? "Ciclo a 4 giorni"
                    : `${Object.values(rot.griglia||{}).filter(Boolean).length} giorni configurati`}
                </div>
              </div>
              <button onClick={()=>{
                if(rot.tipo==="reperibilita"){ setShowRotDetail(null); return; }
                let grigliaFinale = {...(rot.griglia||{})};
                if(rot.tipo==="domeniche" && rot.dataInizio && rot.modellaLavoroId){
                  const inizio = new Date(rot.dataInizio);
                  let d = new Date(inizio);
                  while(d.getDay()!==0) d.setDate(d.getDate()+1);
                  for(let i=0;i<(rot.nSettimane||52);i++){
                    const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
                    if(i%4===0) grigliaFinale[k]=rot.modellaLavoroId;
                    d.setDate(d.getDate()+7);
                  }
                }
                updateGrigliaRotazione(rot.id, grigliaFinale);
                setShowRotDetail(null);
              }}
                style={{background:accent,border:"none",borderRadius:8,color:accentText,
                  padding:"6px 14px",fontSize:13,fontWeight:800,cursor:"pointer"}}>Fatto</button>
            </div>
            <div style={{flex:1,minHeight:0,display:"flex",flexDirection:"column",paddingBottom:64}}>
              {(()=>{
                const modelliDelCalRot = modelliOrdinati.filter(m=>modelloVisibileInCalendario(m, calId, mainCalId));
                return (<>
              {rot.tipo==="personalizzata"&&(
                <GrigliaRotazione rot={rot} T={T} accent={accent} modelli={modelliDelCalRot} fasceAutomatiche={fasceAutomatiche} sundayColor={sundayColor}
                  onUpdate={griglia=>setRotazioni(prev=>prev.map(r=>r.id===rot.id?{...r,griglia}:r))}/>
              )}
              {rot.tipo==="domeniche"&&(
                <DomenicheView rot={rot} T={T} accent={accent} modelli={modelliDelCalRot} fasceAutomatiche={fasceAutomatiche}
                  onUpdate={griglia=>setRotazioni(prev=>prev.map(r=>r.id===rot.id?{...r,griglia}:r))}/>
              )}
              {rot.tipo==="nlrs"&&(
                <NLRSView rot={rot} T={T} accent={accent} modelli={modelliDelCalRot}/>
              )}
              {rot.tipo==="nlrs_scalante"&&(
                <NLRSScalanteView rot={rot} T={T} accent={accent} modelli={modelliDelCalRot}/>
              )}
              {rot.tipo==="reperibilita"&&(
                <ReperibilitaView rot={rot} T={T} accent={accent} modelli={modelliDelCalRot}/>
              )}
                </>);
              })()}
            </div>
          </div>
        );
      })()}
    </div>
  );

  function timeToMins(t){ const mins=oraInMinuti(t); return mins===null?0:mins; }
  function minsToTime(m){ m=((m%1440)+1440)%1440; return `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`; }

  const settingsView = (
    <div style={{flex:1,overflowY:"auto",padding:"12px 12px 80px",color:T.text}}>
      <div style={{fontSize:18,fontWeight:900,fontFamily:"Georgia,serif",marginBottom:2}}>Impostazioni</div>
      <div style={{fontSize:11,color:T.sub,marginBottom:14}}>
        Versione {typeof __APP_VERSION__!=="undefined" ? __APP_VERSION__ : "dev"}{typeof __BUILD_NUM__!=="undefined" && __BUILD_NUM__ ? `#${__BUILD_NUM__}` : ""}
      </div>
      {SUPABASE_CONFIGURATO&&(
        <Sec label="BACKUP SUPABASE · ACCOUNT" T={T}>
          {session?.locale?(<>
            <div style={{fontSize:12,color:T.sub,marginBottom:10,lineHeight:1.45}}>
              Modalità locale: i dati restano solo su questo dispositivo e non c'è nessun backup. Per attivarlo accedi con il tuo account.
            </div>
            <button onClick={handleLogout}
              style={{width:"100%",background:"#2563eb",border:"none",borderRadius:10,
                color:"#fff",padding:"10px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
              ☁️ Collega il backup (accedi)
            </button>
          </>):(<>
            <div style={{fontSize:12,color:T.sub,marginBottom:10}}>{session?.user?.email}</div>
            <button onClick={handleLogout}
              style={{width:"100%",background:"#ef4444",border:"none",borderRadius:10,
                color:"#fff",padding:"10px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
              🚪 Logout
            </button>
          </>)}
        </Sec>
      )}

      <SecCollapsible label="MANUTENZIONE" T={T} onToggle={(aperta)=>{ if(aperta) aggiornaVersioniAutomatiche(); }}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Usa questa funzione se il calendario mostra dati non aggiornati o
          sbagliati. Svuota la cache dell'app (memoria temporanea e service
          worker) e ricarica tutto dai dati salvati sul dispositivo: non cancella
          nulla e funziona anche senza connessione internet.
        </div>
        <button onClick={async()=>{
            if(!confirm("Svuotare la cache e ricaricare dai dati locali?")) return;
            setBanner("⏳ Svuotamento cache...");
            // I dati dell'app (turnipm_cache_v1 in localStorage) NON vengono
            // toccati: si svuota solo la cache volatile (Cache Storage e
            // service worker), poi la pagina si ricarica e rilegge tutto
            // dal localStorage, anche offline.
            try {
              if("caches" in window){
                const cacheNames = await caches.keys();
                await Promise.all(cacheNames.map(name=>caches.delete(name)));
              }
            } catch(e){ segnalaErrore(e, "Svuotamento cache (Service Worker)"); }
            try {
              if("serviceWorker" in navigator){
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map(r=>r.unregister()));
              }
            } catch(e){ segnalaErrore(e, "Disattivazione Service Worker"); }
            window.location.href = window.location.href.split('?')[0] + '?v=' + Date.now();
          }}
          style={{width:"100%",background:"none",border:"1px solid #ef4444",borderRadius:10,color:"#ef4444",
            padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
          🔄 Svuota cache e ricarica tutto
        </button>

        <div style={{fontSize:11,color:T.sub,margin:"14px 0 10px"}}>
          Se i modelli in un calendario appaiono in un ordine strano, o
          l'app segnala di non riuscire a posizionare automaticamente un
          nuovo modello, usa questo pulsante: riordina i modelli di
          tutti i calendari per fascia oraria d'inizio — prima NOTTE
          (18:00–05:59), poi PRIMO (06:00–11:45), poi SECONDO
          (11:46–16:00), poi 3° TURNO (16:01–18:00), infine gli altri
          modelli (H24 compresi) in coda. Ogni fascia parte con il
          proprio modello etichetta; dentro la fascia l'ordine esistente
          resta invariato, e anche l'ordine degli H24 — senza toccare
          titoli, orari o colori. Non serve rifarlo dopo: da
          qui in poi ogni modifica ai modelli mantiene l'ordine da sola.
        </div>
        <button onClick={async()=>{
            if(!confirm("Riordinare tutti i modelli in tutti i calendari per fascia oraria (NOTTE, PRIMO, SECONDO, 3° TURNO, altri/H24 in coda)? L'ordine esistente dentro ogni fascia e degli H24 resta invariato. L'operazione non tocca titoli, orari o colori, solo l'ordine di visualizzazione.")) return;
            setBanner("⏳ Riordino modelli in corso...");
            try {
              const esito = await ripulisciTutteLePosizioniModelli();
              setBanner(`✅ Ordine ricalcolato: ${esito.totaleModelli} modelli su ${esito.totaleCalendari} calendari.`);
            } catch(e){
              segnalaErrore(e, "Riordino posizioni modelli");
              setBanner("❌ Errore durante il riordino. Controlla il Log.");
            }
            setTimeout(()=>setBanner(null), 5000);
          }}
          style={{width:"100%",background:"none",border:"1px solid #3b82f6",borderRadius:10,color:"#3b82f6",
            padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
          📐 Riordina posizione modelli
        </button>

        <div style={{fontSize:11,color:T.sub,margin:"14px 0 6px",fontWeight:700}}>
          SORGENTE PER NORMALIZZA E RIPRISTINA
        </div>
        <select value={sorgenteDisposizione} onChange={e=>setSorgenteDisposizione(e.target.value)}
          style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,
            padding:"9px 10px",fontSize:12,fontWeight:700,marginBottom:6}}>
          <option value="manuale">Ultima disposizione salvata a mano</option>
          {(versioniAutomatiche||[]).map(v=>(
            <option key={v.id} value={v.id}>
              Automatica {new Date(v.salvato_il).toLocaleString("it-IT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})} — {v.n_modelli} modelli
            </option>
          ))}
        </select>
        <div style={{fontSize:11,color:T.sub,marginBottom:6}}>
          Le versioni automatiche si salvano da sole ~10 secondi dopo ogni cambio
          di colori, gruppi, fasce o ordine (ultime 20).
        </div>
        <div style={{fontSize:11,color:T.sub,margin:"14px 0 10px"}}>
          Se colori e gruppi si sono mescolati, questo pulsante riporta ai
          colori della sorgente scelta qui sopra (di default l'ultimo "Salva disposizione"): ogni modello riprende il
          colore salvato (e rientra nel suo gruppo), le fasce orarie
          riadottano il colore salvato e i gruppi ritrovano il loro nome.
          Non tocca ordine, orari e titoli.
        </div>
        <button onClick={async()=>{
            let sorg = null;
            if(sorgenteDisposizione!=="manuale"){
              sorg = await caricaVersioneAutomatica(sorgenteDisposizione);
              if(!sorg){
                setBanner("⚠️ Versione automatica non trovata. Riapri la sezione per aggiornare l'elenco.");
                setTimeout(()=>setBanner(null), 6000);
                return;
              }
            }
            const analisi = analizzaColoriDaNormalizzare(sorg);
            if(analisi.nessunaDisposizione){
              setBanner("⚠️ Nessuna disposizione salvata: premi prima \"Salva disposizione\" quando i colori sono a posto.");
              setTimeout(()=>setBanner(null), 6000);
              return;
            }
            if(analisi.totale===0){
              setBanner("✅ Nessun colore da normalizzare: tutto già uguale all'ultima disposizione salvata.");
              setTimeout(()=>setBanner(null), 5000);
              return;
            }
            const elenco = [
              ...analisi.fasce.map(f=>`• Fascia ${f.label}: colore salvato`),
              ...analisi.modelli.map(m=>`• ${m.label||m.titolo||"Senza nome"}`),
              ...(analisi.perModelloEventi||[]).slice(0,8).map(r=>`• Eventi ${r.titolo}: ${r.n} da ricolorare`),
            ].join("\n");
            if(!confirm(`Trovati ${analisi.modelli.length} modelli, ${analisi.fasce.length} fasce e ${(analisi.eventi||[]).length} eventi da riportare ai colori giusti:\n\n${elenco}\n\nProcedere?`)) return;
            setBanner("⏳ Normalizzazione colori in corso...");
            try {
              const esito = await applicaNormalizzazioneColori(sorg);
              setBanner(`✅ ${esito.totale} modelli, ${esito.totaleFasce} fasce e ${esito.totaleEventi||0} eventi riportati ai colori giusti.`);
            } catch(e){
              segnalaErrore(e, "Normalizzazione colori modelli");
              setBanner("❌ Errore durante la normalizzazione. Controlla il Log.");
            }
            setTimeout(()=>setBanner(null), 5000);
          }}
          style={{width:"100%",background:"none",border:"1px solid #3b82f6",borderRadius:10,color:"#3b82f6",
            padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
          🎨 Normalizza colori
        </button>

        <div style={{fontSize:11,color:T.sub,margin:"14px 0 10px"}}>
          Salva congela a 360° ordine, nomi, titoli, colori dei modelli, fasce orarie e colori extra come backup manuale (mai
          sovrascritto in automatico, solo quando premi questo pulsante).
          In parallelo l'app tiene da sola lo storico delle ultime 20 versioni automatiche.
          Se in futuro l'ordine o i dati dovessero variare, tocca
          "Ripristina" per tornare esattamente a come l'avevi
          salvato a 360°.
        </div>
        <button onClick={async()=>{
            setBanner("⏳ Salvataggio in corso...");
            try {
              const esito = await salvaDisposizioneModelli();
              if(esito.ok) setBanner(esito.nessunaModifica ? "ℹ️ Nessuna modifica rispetto all'ultimo salvataggio." : `✅ Salvato: ${esito.riepilogo}.`);
              else setBanner(`❌ ${esito.errore||"Errore durante il salvataggio."}`);
            } catch(e){
              segnalaErrore(e, "Salvataggio modelli");
              setBanner("❌ Errore durante il salvataggio. Controlla il Log.");
            }
            setTimeout(()=>setBanner(null), 5000);
          }}
          style={{width:"100%",background:"#3b82f6",border:"none",borderRadius:10,color:"#fff",
            padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer",marginBottom:8}}>
          💾 Salva
        </button>
        <button onClick={async()=>{
            if(!confirm("Ripristinare l'ultimo salvataggio a 360°? Ordine, nomi, titoli, orari, colori dei modelli, fasce orarie e colori extra verranno sostituiti con quelli del backup.")) return;
            setBanner("⏳ Ripristino in corso...");
            try {
              let sorg = null;
              if(sorgenteDisposizione!=="manuale"){
                sorg = await caricaVersioneAutomatica(sorgenteDisposizione);
                if(!sorg){ setBanner("⚠️ Versione automatica non trovata. Riapri la sezione per aggiornare l'elenco."); setTimeout(()=>setBanner(null), 6000); return; }
              }
              const esito = await ripristinaDisposizioneModelli(sorg);
              if(esito.ok) setBanner(`✅ Ripristinato a 360°: ${esito.totale} modelli.`);
              else setBanner(`❌ ${esito.errore||"Nessun salvataggio trovato."}`);
            } catch(e){
              segnalaErrore(e, "Ripristino modelli");
              setBanner("❌ Errore durante il ripristino. Controlla il Log.");
            }
            setTimeout(()=>setBanner(null), 5000);
          }}
          style={{width:"100%",background:"none",border:"1px solid #3b82f6",borderRadius:10,color:"#3b82f6",
            padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
          ♻️ Ripristina
        </button>
      </SecCollapsible>

      <SecCollapsible label="LOG ATTIVITÀ ED ERRORI" T={T}
        onToggle={(aperta)=>{
          if(aperta){
            setLogErroriVisibile(leggiLogErrori());
            setErroriSilenziatiVisibile(leggiErroriSilenziati());
          }
        }}>
        <div style={{fontSize:11,color:T.sub,marginBottom:6}}>
          📱 ID di questo dispositivo: <b>{idDispositivo()}</b> — compare in ogni voce del Log e dice da dove è partita l'azione.
        </div>
        <div style={{fontSize:11,color:T.sub,marginBottom:12}}>
          Qui finisce tutto: ogni modifica salvata in locale (💾) con l'elenco preciso di cosa è
          cambiato, lo stato del backup su Supabase (☁️ ✓ copiato, 🕓 in coda, ⚠️ non riuscito: i dati restano comunque al sicuro in locale) e ogni
          errore. Le voci con più dettagli si aprono con "Mostra dettagli". Categorie: 🧩 Widget = il riquadro dei turni sulla schermata Home del telefono (non riguarda i salvataggi); 📊 Report = ogni modifica ai report, con lo stato del backup.
        </div>

        {erroriSilenziatiVisibile && erroriSilenziatiVisibile.length>0 && (
          <div style={{marginBottom:16}}>
            <div style={{fontSize:11,fontWeight:800,color:T.sub,marginBottom:8}}>ERRORI SILENZIATI</div>
            <div style={{background:T.s2,borderRadius:10,padding:10}}>
              {erroriSilenziatiVisibile.map((contesto,i,arr)=>(
                <div key={contesto} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                  padding:"7px 0",borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                  <div style={{fontSize:12,color:T.text,flex:1,paddingRight:8}}>{contesto}</div>
                  <button onClick={()=>{
                      impostaSilenziamentoErrore(contesto, false);
                      setErroriSilenziatiVisibile(leggiErroriSilenziati());
                    }}
                    style={{background:"none",border:`1px solid ${T.border}`,borderRadius:8,
                      color:T.sub,padding:"5px 10px",cursor:"pointer",fontWeight:700,fontSize:11,flexShrink:0}}>
                    Riattiva
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:8}}>
          {FILTRI_LOG.map(([v,l])=>(
            <button key={v} onClick={()=>setFiltroLog(v)}
              style={{flex:"1 1 auto",padding:"7px 8px",borderRadius:8,cursor:"pointer",fontWeight:700,fontSize:11,
                background:filtroLog===v?"#6366f1":T.s2,color:filtroLog===v?"#fff":T.sub,
                border:`1px solid ${filtroLog===v?"#6366f1":T.border}`}}>{l}</button>
          ))}
          <button onClick={()=>setLogErroriVisibile(leggiLogErrori())}
            style={{padding:"7px 10px",borderRadius:8,cursor:"pointer",fontWeight:700,fontSize:11,
              background:T.s2,color:T.sub,border:`1px solid ${T.border}`}}>↻</button>
        </div>
        <details style={{marginBottom:16}}>
          <summary style={{fontSize:11,fontWeight:800,color:T.sub,cursor:"pointer",padding:"4px 0",marginBottom:8}}>
            AGGIORNAMENTI ({AGGIORNAMENTI_APP.length})
          </summary>
          <div style={{maxHeight:260,overflowY:"auto",background:T.s2,borderRadius:10,padding:10}}>
            {AGGIORNAMENTI_APP.map(a=>(
              <div key={a.n} style={{padding:"8px 0",borderBottom:`1px solid ${T.border}`}}>
                <div style={{fontSize:10,color:T.sub,marginBottom:2}}>
                  🔔 {new Date(a.data).toLocaleDateString("it-IT")}
                </div>
                <div style={{fontSize:12,fontWeight:800,color:T.text,marginBottom:3}}>{a.titolo}</div>
                {(a.righe||[]).map((r,i)=>(
                  <div key={i} style={{fontSize:11,color:T.text,lineHeight:1.4,paddingLeft:8}}>– {r}</div>
                ))}
              </div>
            ))}
          </div>
        </details>

        <div style={{fontSize:11,fontWeight:800,color:T.sub,marginBottom:8}}>
          CRONOLOGIA {logErroriVisibile?.length>0 ? `(${logErroriVisibile.length})` : ""}
        </div>
        {(!logErroriVisibile || logErroriVisibile.length===0) ? (
          <div style={{fontSize:12,color:T.sub}}>Nessuna voce nel log finora.</div>
        ) : (
          <div style={{maxHeight:340,overflowY:"auto",background:T.s2,borderRadius:10,padding:10,marginBottom:12}}>
            {logErroriVisibile
              .filter(v=>voceInFiltro(v, filtroLog))
              .slice().reverse().map((voce,i)=>{
                const st = statoSupabaseVoce(voce);
                const colSt = st ? (st.colore==="ok" ? "#10b981" : st.colore==="errore" ? "#ef4444" : "#f59e0b") : T.sub;
                const dett = Array.isArray(voce.dettagli) ? voce.dettagli : [];
                const op = voce.tipo==="operazione";
                const cat = categoriaLog(voce);
                const diario = eVoceDiario(cat); // tocchi, pagine, avvio/chiusura, percorso, stato dati, allarmi: niente spunte di salvataggio
                return (
                  <div key={voce.id||i} style={{padding:"8px 0",borderBottom:`1px solid ${T.border}`}}>
                    <div style={{fontSize:10,color:T.sub,marginBottom:2}}>
                      {iconaLog(cat, op)}{new Date(voce.ts).toLocaleString("it-IT")} — <strong>{voce.contesto}</strong>{voce.dispositivo ? ` · 📱 ${voce.dispositivo}` : ""}
                    </div>
                    <div style={{fontSize:12,color:T.text,wordBreak:"break-word"}}>
                      {voce.message || voce.messaggio}{voce.conteggio>1 && !voce.conteggi ? ` (×${voce.conteggio})` : ""}
                    </div>
                    {!op && (
                      <details style={{marginTop:4}}>
                        <summary style={{fontSize:11,color:"#6366f1",cursor:"pointer",fontWeight:700}}>Cosa significa</summary>
                        <div style={{marginTop:6}}>
                          <SpiegazioneErrore messaggio={voce.message || voce.messaggio} contesto={voce.contesto}
                            colTesto={T.text} colSub={T.sub} sfondo={T.surface}/>
                        </div>
                      </details>
                    )}
                    {op && !diario && st && (
                      <div style={{fontSize:11,fontWeight:700,color:colSt,marginTop:2}}>
                        {voce.origine!=="remoto" ? "💾 locale ✓   " : ""}{st.icona} {st.testo}
                      </div>
                    )}
                    {op && !diario && (()=>{ const sh = statoSheetsVoce(voce, syncMode==='on' && !!sheetsUrl); if(!sh) return null;
                      return <div style={{fontSize:11,fontWeight:700,marginTop:2,color:sh.colore==="ok"?"#10b981":sh.colore==="errore"?"#ef4444":"#f59e0b"}}>{sh.icona} {sh.testo}</div>; })()}
                    {op && !diario && !st && voce.origine!=="remoto" && (
                      <div style={{fontSize:11,fontWeight:700,color:"#10b981",marginTop:2}}>💾 locale ✓</div>
                    )}
                    {dett.length===1 && (
                      <div style={{fontSize:11,color:T.text,marginTop:3,wordBreak:"break-word"}}>{dett[0]}</div>
                    )}
                    {dett.length>1 && (
                      <details style={{marginTop:4}}>
                        <summary style={{fontSize:11,color:"#6366f1",cursor:"pointer",fontWeight:700}}>
                          Mostra {voce.dettagliTotali||dett.length} dettagli
                        </summary>
                        <div style={{maxHeight:220,overflowY:"auto",marginTop:4,paddingLeft:6,borderLeft:`2px solid ${T.border}`}}>
                          {dett.map((d,k)=>(
                            <div key={k} style={{fontSize:11,color:T.text,padding:"2px 0",wordBreak:"break-word"}}>{d}</div>
                          ))}
                          {(voce.dettagliTotali||0)>dett.length && (
                            <div style={{fontSize:11,color:T.sub,padding:"2px 0"}}>… e altri {voce.dettagliTotali-dett.length} non mostrati</div>
                          )}
                        </div>
                      </details>
                    )}
                  </div>
                );
              })}
          </div>
        )}
        {logErroriVisibile?.length>0 && (
          <button onClick={()=>setConfermaCancellaLogErrori(true)}
            style={{width:"100%",background:"none",border:"1px solid #ef4444",borderRadius:10,color:"#ef4444",
              padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
            Cancella log
          </button>
        )}
        {confermaCancellaLogErrori&&(
          <ConfermaEliminazione T={T} testo="Cancellare tutto il log (operazioni ed errori)? Le copie già inviate a Supabase restano lì."
            onConferma={()=>{
              setConfermaCancellaLogErrori(false);
              cancellaLogErrori();
              setLogErroriVisibile([]);
            }}
            onAnnulla={()=>setConfermaCancellaLogErrori(false)}/>
        )}
      </SecCollapsible>
      <Sec label="TEMA" T={T}>
        <div style={{display:"flex",gap:6}}>
          {[["auto","Auto"],["light","Chiaro"],["dark","Scuro"]].map(([v,l])=>(
            <button key={v} onClick={()=>{
              setStore(s=>({...s,theme:v}));
              saveSettings({theme:v, extra_hols:store.extraHols});
            }}
              style={{flex:1,padding:"9px 4px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:11,
                background:store.theme===v?(v==="light"?"#f8fafc":v==="dark"?"#0f172a":"#6366f1"):T.s2,
                color:store.theme===v?(v==="light"?"#0f172a":"#fff"):T.sub,
                border:`2px solid ${store.theme===v?"#6366f1":T.border}`}}>{l}</button>
          ))}
        </div>
      </Sec>

      <SecCollapsible label="FASCE ORARIE AUTOMATICHE" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Nome, orario e colore delle 4 fasce usate per assegnare il colore ai NUOVI modelli in base all'orario. I modelli già creati non cambiano.
        </div>
        {fasceAutomatiche.map((f,fi)=>(
          <div key={f.key} style={{background:T.s2,borderRadius:10,padding:"10px 12px",marginBottom:8}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
              <div style={{position:"relative",flexShrink:0}}>
                <div style={{width:26,height:26,borderRadius:"50%",background:f.color,
                  border:`2px solid ${T.border}`,cursor:"pointer"}}
                  onClick={e=>{e.stopPropagation();setPal(pal===("fascia-"+f.key)?null:("fascia-"+f.key));}}/>
                {pal===("fascia-"+f.key)&&<ColorPickerModal T={T} cur={f.color} title={`Colore ${f.label||"fascia"}`}
                  coloriUsati={coloriUsatiTutti()}
                  onRiordinaUsati={riordinaColoriUsati}
                  getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
                  onPick={p=>{
                    // Stesso colore in Impostazioni e in Modelli > Colori: il cambio
                    // porta con se' il gruppo (modelli, eventi, nome) con quel colore.
                    replaceColoreEverywhere(f.color, p);
                  }}
                  onClose={()=>setPal(null)}/>}
              </div>
              <input value={f.label}
                onChange={e=>{const fix=preparaFixCursore(e);updateFascia(f.key,{label:e.target.value.toUpperCase()});fix();}}
                onBlur={e=>saveSettings({fasce_automatiche:fasceAutomatiche.map(ff=>ff.key===f.key?{...ff,label:e.target.value.toUpperCase()}:ff)})}
                style={{flex:1,background:"transparent",border:"none",outline:"none",color:T.text,fontSize:13,fontWeight:700}}/>
            </div>
            <div style={{display:"flex",gap:8,alignItems:"center"}}>
              <div style={{flex:1}}>
                <div style={{fontSize:9,color:T.sub,marginBottom:3}}>DALLE</div>
                <input type="time" value={minsToTime(f.from)}
                  onChange={e=>updateFascia(f.key,{from:timeToMins(e.target.value)})}
                  style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,
                    padding:"6px 8px",color:T.text,fontSize:12,outline:"none",boxSizing:"border-box"}}/>
              </div>
              <div style={{flex:1}}>
                <div style={{fontSize:9,color:T.sub,marginBottom:3}}>ALLE</div>
                <input type="time" value={minsToTime(f.to)}
                  onChange={e=>updateFascia(f.key,{to:timeToMins(e.target.value)})}
                  style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,
                    padding:"6px 8px",color:T.text,fontSize:12,outline:"none",boxSizing:"border-box"}}/>
              </div>
            </div>
          </div>
        ))}
        <button onClick={()=>{
          setStore(s=>({...s, fasceAutomatiche:FASCE_AUTOMATICHE_DEFAULT}));
          saveSettings({fasce_automatiche:FASCE_AUTOMATICHE_DEFAULT});
        }} style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,
          color:T.sub,padding:"9px 0",cursor:"pointer",fontWeight:700,fontSize:12,marginBottom:8}}>
          ↩ Ripristina fasce predefinite
        </button>
</SecCollapsible>

      <SecCollapsible label="DOMENICHE E FESTIVI" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Colore di sfondo usato nel calendario per le domeniche e i giorni festivi.
        </div>
        <div style={{display:"flex",gap:8}}>
          <div style={{flex:1,background:T.s2,borderRadius:10,padding:"10px 12px"}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{position:"relative",flexShrink:0}}>
                <div style={{width:26,height:26,borderRadius:"50%",background:sundayColor,
                  border:`2px solid ${T.border}`,cursor:"pointer"}}
                  onClick={e=>{e.stopPropagation();setPal(pal==="sunday-color"?null:"sunday-color");}}/>
                {pal==="sunday-color"&&<ColorPickerModal T={T} cur={sundayColor} title="Colore domeniche"
                  coloriUsati={coloriUsatiTutti()}
                  onRiordinaUsati={riordinaColoriUsati}
                  getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
                  onPick={p=>{
                    const vecchio = sundayColor;
                    setStore(s=>({...s,sundayColor:p}));
                    saveSettings({sunday_color:p});
                    if(vecchio && vecchio!==p) replaceColoreEverywhere(vecchio, p);
                    else ensureColoreRegistrato(p, "DOMENICHE");
                  }}
                  onClose={()=>setPal(null)}/>}
              </div>
              <div style={{fontSize:13,fontWeight:700,color:T.text}}>Domeniche</div>
            </div>
          </div>
          <div style={{flex:1,background:T.s2,borderRadius:10,padding:"10px 12px"}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{position:"relative",flexShrink:0}}>
                <div style={{width:26,height:26,borderRadius:"50%",background:holidayColor,
                  border:`2px solid ${T.border}`,cursor:"pointer"}}
                  onClick={e=>{e.stopPropagation();setPal(pal==="holiday-color"?null:"holiday-color");}}/>
                {pal==="holiday-color"&&<ColorPickerModal T={T} cur={holidayColor} title="Colore festivi"
                  coloriUsati={coloriUsatiTutti()}
                  onRiordinaUsati={riordinaColoriUsati}
                  getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
                  onPick={p=>{
                    const vecchio = holidayColor;
                    setStore(s=>({...s,holidayColor:p}));
                    saveSettings({holiday_color:p});
                    if(vecchio && vecchio!==p) replaceColoreEverywhere(vecchio, p);
                    else ensureColoreRegistrato(p, "FESTIVI");
                  }}
                  onClose={()=>setPal(null)}/>}
              </div>
              <div style={{fontSize:13,fontWeight:700,color:T.text}}>Festivi</div>
            </div>
          </div>
        </div>
        <button onClick={()=>{
          const def = dark?"#2d0a0a":"#fff5f5";
          setStore(s=>({...s, sundayColor:def, holidayColor:def}));
          saveSettings({sunday_color:def, holiday_color:def});
        }} style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,
          color:T.sub,padding:"9px 0",cursor:"pointer",fontWeight:700,fontSize:12,marginTop:8}}>
          ↩ Ripristina colore predefinito
        </button>
      </SecCollapsible>

      <SecCollapsible label="OPZIONI DI VISUALIZZAZIONE" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Quante righe di dettaglio mostrare per ogni evento nella griglia mensile del Calendario.
        </div>
        <div style={{display:"flex",gap:8,marginBottom:14}}>
          {[[1,"1 riga"],[2,"2 righe"]].map(([v,l])=>(
            <button key={v} onClick={()=>{
              setStore(s=>({...s,calEventRows:v}));
              saveSettings({cal_event_rows:v});
            }}
              style={{flex:1,padding:"9px 4px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:12,
                background:store.calEventRows===v?"#6366f1":T.s2,
                color:store.calEventRows===v?"#fff":T.sub,
                border:`2px solid ${store.calEventRows===v?"#6366f1":T.border}`}}>{l}</button>
          ))}
        </div>

        {store.calEventRows===2 && (
          <>
            <div style={{fontSize:10,fontWeight:800,color:T.sub,letterSpacing:"0.5px",marginBottom:8}}>RIGA 1</div>
            <div style={{background:T.s2,borderRadius:10,marginBottom:14,overflow:"hidden"}}>
              {[["titolo","Titolo"],["inizio","Inizio"],["fine","Fine"],["durata","Durata"],["icona","Icona"]].map(([v,l],i,arr)=>(
                <div key={v} onClick={()=>{
                    setStore(s=>({...s,calRow1Field:v}));
                    saveSettings({cal_row1_field:v});
                  }}
                  style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                    padding:"11px 12px",cursor:"pointer",
                    borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                  <span style={{fontSize:13,color:T.text}}>{l}</span>
                  <div style={{width:18,height:18,borderRadius:"50%",flexShrink:0,
                    border:`2px solid ${store.calRow1Field===v?"#6366f1":T.border}`,
                    display:"flex",alignItems:"center",justifyContent:"center"}}>
                    {store.calRow1Field===v && <div style={{width:9,height:9,borderRadius:"50%",background:"#6366f1"}}/>}
                  </div>
                </div>
              ))}
            </div>

            <div style={{fontSize:10,fontWeight:800,color:T.sub,letterSpacing:"0.5px",marginBottom:8}}>RIGA 2</div>
            <div style={{background:T.s2,borderRadius:10,overflow:"hidden"}}>
              {[["---","---"],["inizio","Inizio"],["fine","Fine"],["durata","Durata"],["note","Note"]].map(([v,l],i,arr)=>(
                <div key={v} onClick={()=>{
                    setStore(s=>({...s,calRow2Field:v}));
                    saveSettings({cal_row2_field:v});
                  }}
                  style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                    padding:"11px 12px",cursor:"pointer",
                    borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                  <span style={{fontSize:13,color:T.text}}>{l}</span>
                  <div style={{width:18,height:18,borderRadius:"50%",flexShrink:0,
                    border:`2px solid ${store.calRow2Field===v?"#6366f1":T.border}`,
                    display:"flex",alignItems:"center",justifyContent:"center"}}>
                    {store.calRow2Field===v && <div style={{width:9,height:9,borderRadius:"50%",background:"#6366f1"}}/>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </SecCollapsible>

      <SecCollapsible label="CALENDARI" T={T}>
        {store.calendars.map((c,ci)=>(
          <div key={c.id} style={{marginBottom:10}}>
            <div style={{display:"flex",alignItems:"center",gap:8,background:T.s2,borderRadius:10,padding:"8px 10px"}}>
              <div style={{position:"relative",flexShrink:0}}>
                <div style={{width:24,height:24,borderRadius:"50%",background:c.color,
                  border:`2px solid ${T.border}`,cursor:"pointer"}}
                  onClick={e=>{e.stopPropagation();setPal(pal===c.id?null:c.id);}}/>
                {pal===c.id&&<ColorPickerModal T={T} cur={c.color} title={`Colore ${c.name||"calendario"}`}
                  coloriUsati={coloriUsatiTutti()}
                  onRiordinaUsati={riordinaColoriUsati}
                  getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
                  onPick={p=>{
                  const newCals=JSON.parse(JSON.stringify(store.calendars));
                  newCals[ci].color=p;
                  setStore(s=>({...s,calendars:newCals}));
                  updateCalendar(c.id,{color:p});
                }}
                  onClose={()=>setPal(null)}/>}
              </div>
              <input value={c.name}
                onChange={e=>{const fix=preparaFixCursore(e);const v=e.target.value.toUpperCase();const newCals=JSON.parse(JSON.stringify(store.calendars));newCals[ci].name=v;setStore(s=>({...s,calendars:newCals}));fix();}}
                onBlur={e=>updateCalendar(c.id,{name:e.target.value.toUpperCase()})}
                style={{flex:1,background:"transparent",border:"none",outline:"none",color:T.text,fontSize:13,fontWeight:700}}/>
              <button onClick={async()=>{
                const newCals=store.calendars.map((x,j)=>({...x,isMain:j===ci}));
                setStore(s=>({...s,calendars:newCals}));
                for(const cal of store.calendars) await updateCalendar(cal.id,{is_main:cal.id===c.id});
              }} style={{background:"none",border:"none",cursor:"pointer",fontSize:16,color:c.isMain?"#f59e0b":T.sub}}>★</button>
              <button onClick={async()=>{
                if(ci===0) return;
                const newCals=[...store.calendars];
                [newCals[ci-1],newCals[ci]]=[newCals[ci],newCals[ci-1]];
                setStore(s=>({...s,calendars:newCals}));
                for(let i=0;i<newCals.length;i++) await updateCalendar(newCals[i].id,{sort_order:i});
              }} style={{background:"none",border:"none",color:ci===0?T.border:T.sub,cursor:ci===0?"default":"pointer",fontSize:20,padding:"0 4px"}}>↑</button>
              <button onClick={async()=>{
                if(ci===store.calendars.length-1) return;
                const newCals=[...store.calendars];
                [newCals[ci],newCals[ci+1]]=[newCals[ci+1],newCals[ci]];
                setStore(s=>({...s,calendars:newCals}));
                for(let i=0;i<newCals.length;i++) await updateCalendar(newCals[i].id,{sort_order:i});
              }} style={{background:"none",border:"none",color:ci===store.calendars.length-1?T.border:T.sub,cursor:ci===store.calendars.length-1?"default":"pointer",fontSize:20,padding:"0 4px"}}>↓</button>
              <button onClick={()=>setExCal(exCal===c.id?null:c.id)}
                style={{background:"none",border:"none",color:T.sub,cursor:"pointer",fontSize:12}}>
                {exCal===c.id?"▲":"▼"}</button>
              <button onClick={()=>setConfermaEliminaCalId(c.id)}
                style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",fontSize:18}}>×</button>
            </div>
            {confermaEliminaCalId===c.id&&(
              <ConfermaEliminazione T={T} testo={`Eliminare il calendario "${c.name}"? Tutti gli eventi associati verranno persi.`}
                onConferma={async()=>{
                  setConfermaEliminaCalId(null);
                  await deleteCalendar(c.id);
                  const newCals=store.calendars.filter(x=>x.id!==c.id);
                  setStore(s=>({...s,calendars:newCals}));
                  syncSeAttivo(store.events,newCals);
                }}
                onAnnulla={()=>setConfermaEliminaCalId(null)}/>
            )}
            {exCal===c.id&&(
              <div style={{background:T.s2,borderRadius:"0 0 10px 10px",padding:"10px",borderTop:`1px solid ${T.border}`}}>
                <div style={{fontSize:9,color:T.sub,fontWeight:700,marginBottom:8}}>TURNI PREDEFINITI</div>
                {(c.shifts||[]).map((sh,si)=>(
                  <div key={sh.id} style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}>
                    <div style={{position:"relative",flexShrink:0}}>
                      <div style={{width:20,height:20,borderRadius:"50%",background:sh.color,cursor:"pointer"}}
                        onClick={e=>{e.stopPropagation();setPal(pal===sh.id?null:sh.id);}}/>
                      {pal===sh.id&&<ColorPickerModal T={T} cur={sh.color} title={`Colore ${sh.label||"turno"}`}
                        coloriUsati={coloriUsatiTutti()}
                        onRiordinaUsati={riordinaColoriUsati}
                        getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
                        onPick={p=>{
                        const newCals=JSON.parse(JSON.stringify(store.calendars));
                        newCals[ci].shifts[si].color=p;
                        setStore(s=>({...s,calendars:newCals}));
                        updateCalendar(c.id,{shifts:newCals[ci].shifts});
                      }}
                        onClose={()=>setPal(null)}/>}
                    </div>
                    <input value={sh.label}
                      onChange={e=>{const fix=preparaFixCursore(e);const v=e.target.value.toUpperCase();const newCals=JSON.parse(JSON.stringify(store.calendars));newCals[ci].shifts[si].label=v;setStore(s=>({...s,calendars:newCals}));fix();}}
                      onBlur={()=>updateCalendar(c.id,{shifts:store.calendars[ci].shifts})}
                      style={{flex:1,background:"transparent",border:"none",outline:"none",color:T.text,fontSize:12}}/>
                    <button onClick={()=>{
                      const newCals=JSON.parse(JSON.stringify(store.calendars));
                      newCals[ci].shifts=newCals[ci].shifts.filter((_,k)=>k!==si);
                      setStore(s=>({...s,calendars:newCals}));
                      updateCalendar(c.id,{shifts:newCals[ci].shifts});
                    }} style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",fontSize:16}}>×</button>
                  </div>
                ))}
                <div style={{display:"flex",gap:6,alignItems:"center",marginTop:6}}>
                  <div style={{position:"relative",flexShrink:0}}>
                    <div style={{width:22,height:22,borderRadius:"50%",background:nsColor,
                      border:`2px solid ${T.border}`,cursor:"pointer"}}
                      onClick={e=>{e.stopPropagation();setPal(pal==="ns"?null:"ns");}}/>
                    {pal==="ns"&&<ColorPickerModal T={T} cur={nsColor} title="Colore nuovo turno"
                      coloriUsati={coloriUsatiTutti()}
                      onRiordinaUsati={riordinaColoriUsati}
                      getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
                      onPick={p=>setNsColor(p)}
                      onClose={()=>setPal(null)}/>}
                  </div>
                  <input value={nsName} onChange={e=>{const fix=preparaFixCursore(e);setNsName(e.target.value.toUpperCase());fix();}} placeholder="Nome turno..."
                    style={{flex:1,background:T.surface,border:`1px solid ${T.border}`,
                      borderRadius:8,padding:"7px 10px",color:T.text,fontSize:12,outline:"none"}}/>
                  <button onClick={()=>{
                    if(!nsName.trim()) return;
                    const newCals=JSON.parse(JSON.stringify(store.calendars));
                    if(!newCals[ci].shifts) newCals[ci].shifts=[];
                    newCals[ci].shifts.push({id:uid(),label:nsName.trim(),color:nsColor});
                    setStore(s=>({...s,calendars:newCals}));
                    updateCalendar(c.id,{shifts:newCals[ci].shifts});
                    setNsName("");
                  }} style={{background:"#3b82f6",border:"none",borderRadius:8,color:"#fff",padding:"7px 12px",cursor:"pointer",fontWeight:800,fontSize:14}}>+</button>
                </div>
              </div>
            )}
          </div>
        ))}
        <div style={{display:"flex",gap:8,alignItems:"center",marginTop:4}}>
          <div style={{position:"relative",flexShrink:0}}>
            <div style={{width:24,height:24,borderRadius:"50%",background:ncColor,
              border:`2px solid ${T.border}`,cursor:"pointer"}}
              onClick={e=>{e.stopPropagation();setPal(pal==="nc"?null:"nc");}}/>
            {pal==="nc"&&<ColorPickerModal T={T} cur={ncColor} title="Colore nuovo calendario"
              coloriUsati={coloriUsatiTutti()}
              onRiordinaUsati={riordinaColoriUsati}
              getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}
              onPick={p=>setNcColor(p)}
              onClose={()=>setPal(null)}/>}
          </div>
          <input value={ncName} onChange={e=>{const fix=preparaFixCursore(e);setNcName(e.target.value.toUpperCase());fix();}} placeholder="Nome calendario..."
            style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,outline:"none"}}/>
          <button onClick={async()=>{
            if(!ncName.trim()) return;
            const isFirst=store.calendars.length===0;
            const dbCal=await addCalendar(ncName.trim(),ncColor,isFirst);
            if(dbCal){
              const newCals=[...store.calendars,{id:dbCal.id,name:dbCal.name,color:dbCal.color,isMain:dbCal.is_main,shifts:[]}];
              setStore(s=>({...s,calendars:newCals}));
              if(!calId) setCalId(dbCal.id);
              syncSeAttivo(store.events,newCals);
            }
            setNcName("");
          }} style={{background:"#3b82f6",border:"none",borderRadius:8,color:"#fff",padding:"8px 14px",cursor:"pointer",fontWeight:800,fontSize:14}}>+</button>
        </div>
      </SecCollapsible>

      <SecCollapsible label="ARCHIVIO GOOGLE SHEETS" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Configura il tuo script Google Sheets per importare ed esportare i dati.
        </div>
        <input value={sheetsUrl} onChange={e=>setSheetsUrl(e.target.value)}
          placeholder="URL Script Google Sheets..."
          style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,
            borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,outline:"none",marginBottom:6,boxSizing:"border-box"}}/>
        <input value={sheetsSecret} onChange={e=>setSheetsSecret(e.target.value)}
          placeholder="Secret Google Sheets..." type="password"
          style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,
            borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,outline:"none",marginBottom:8,boxSizing:"border-box"}}/>
        <button onClick={handleSaveSheetsConfig} disabled={syncing}
          style={{width:"100%",background:accent,border:"none",borderRadius:10,
            color:getContrastTextColor(accent),padding:"9px 0",cursor:"pointer",fontWeight:800,fontSize:12,marginBottom:8}}>
          {syncing?"⏳ Salvataggio...":"💾 Salva Configurazione Sheets"}
        </button>
        <div style={{display:"flex",gap:8,marginBottom:8}}>
          <button onClick={handleSave} disabled={syncing||!sheetsUrl}
            style={{flex:1,background:sheetsUrl?"#16a34a":"#94a3b8",border:"none",borderRadius:10,
              color:"#fff",padding:"11px 0",cursor:sheetsUrl?"pointer":"not-allowed",fontWeight:800,fontSize:12}}>
            {syncing?"⏳ ...":"📤 Esporta su Sheets"}
          </button>
          <button onClick={handleLoad} disabled={syncing||!sheetsUrl}
            style={{flex:1,background:sheetsUrl?"#2563eb":"#94a3b8",border:"none",borderRadius:10,
              color:"#fff",padding:"11px 0",cursor:sheetsUrl?"pointer":"not-allowed",fontWeight:800,fontSize:12}}>
            {syncing?"⏳ ...":"📥 Importa da Sheets"}
          </button>
        </div>
        {sheetsUrl&&(
          <a href="https://docs.google.com/spreadsheets/d/106C8GAh0Ka2WS8O8Ezx0nUnDgX0hyS7Crvixy84uDSA/edit"
            target="_blank" rel="noreferrer"
            style={{display:"block",textAlign:"center",fontSize:11,color:"#16a34a",fontWeight:700,
              textDecoration:"none",background:"#dcfce7",borderRadius:8,padding:"8px 0"}}>
            📊 Apri Google Sheets
          </a>
        )}
        {syncMsg&&<div style={{fontSize:11,color:T.text,padding:"8px 10px",
          background:T.s2,borderRadius:8,textAlign:"center",marginTop:8}}>{syncMsg}</div>}
      </SecCollapsible>

      {SUPABASE_CONFIGURATO&&(
      <SecCollapsible label="BACKUP SU SUPABASE" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Controlla lo stato dei dati memorizzati nel cloud Supabase.
        </div>
        <button onClick={handleViewDbData}
          style={{width:"100%",background:"#475569",border:"none",borderRadius:10,
            color:"#fff",padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12,marginBottom:8}}>
          🔍 Visualizza Dati in Supabase
        </button>
        <div style={{display:"flex",gap:8}}>
          <button onClick={handleExportSupabase}
            style={{flex:1,background:"#16a34a",border:"none",borderRadius:10,
              color:"#fff",padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
            📤 Esporta su Supabase
          </button>
          <button onClick={handleOpenImportSupabase}
            style={{flex:1,background:"#2563eb",border:"none",borderRadius:10,
              color:"#fff",padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
            📥 Importa da Supabase
          </button>
        </div>
        <button onClick={sincronizzaOra}
          style={{width:"100%",marginTop:8,background:"#0d9488",border:"none",borderRadius:10,
            color:"#fff",padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
          🔄 Sincronizza ora (solo novità)
        </button>
        <StatoSync T={T} userId={userId} refreshKey={esitoExportSupabase?.stato||""}/>
        {dispositivoInModifica&&(
          <div style={{marginTop:8,padding:"9px 10px",background:"#7c2d12",borderRadius:9,color:"#fff",fontSize:11,lineHeight:1.45}}>
            🔒 Questo è il dispositivo in modifica. Le modifiche vengono salvate in locale e inviate come backup; gli aggiornamenti di Supabase non vengono applicati.
            <button onClick={autorizzaRicezioneManuale} style={{display:"block",width:"100%",marginTop:8,background:"#fff",border:"none",borderRadius:7,color:"#7c2d12",padding:"8px",fontWeight:800,cursor:"pointer"}}>
              Autorizza manualmente la ricezione
            </button>
          </div>
        )}
        <button onClick={()=>impostaSyncAuto(!syncAuto)}
          style={{width:"100%",marginTop:8,background:syncAuto?"#10b981":T.s2,border:syncAuto?"none":`1px solid ${T.border}`,borderRadius:10,
            color:syncAuto?"#fff":T.text,padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
          {syncAuto?"✅ Sincronizzazione automatica: SÌ":"⏸️ Sincronizzazione automatica: NO"}
        </button>
        <div style={{fontSize:10.5,color:T.sub,marginTop:4,lineHeight:1.4}}>
          {dispositivoInModifica?"La ricezione automatica è sospesa su questo dispositivo. Un dispositivo che modifica prende il ruolo attivo; gli altri ricevono gli aggiornamenti.":syncAuto?"Le novità fatte su altri dispositivi arrivano da sole (solo lettura da Supabase).":"Le novità arrivano solo quando premi «Sincronizza ora»."}
        </div>
        {SUPABASE_CONFIGURATO && (
          <div style={{marginTop:12,padding:"10px 12px",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10}}>
            <div style={{fontSize:12,fontWeight:800,color:T.text,marginBottom:4}}>🛟 Anti-pausa Supabase (manuale)</div>
            <div style={{fontSize:10.5,color:T.sub,marginBottom:8,lineHeight:1.4}}>Se Supabase va in pausa o non risponde: l'app resta in locale, qui puoi riattivarlo con un clic.</div>
            <PulsantiAntipausa T={T}/>
          </div>
        )}
        <div style={{marginTop:12,padding:"10px 12px",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10}}>
          <div style={{fontSize:12,fontWeight:800,color:T.text,marginBottom:8}}>🗄️ Backup automatici (dentro Supabase)</div>
          <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:6}}>
            <span style={{fontSize:11.5,color:T.sub,flex:1}}>Ogni quanto</span>
            <select value={backupConfig.frequenza} onChange={e=>salvaBackupConfig(e.target.value, backupConfig.max_automatici)}
              style={{background:T.surface,color:T.text,border:`1px solid ${T.border}`,borderRadius:8,padding:"6px 8px",fontSize:12,fontWeight:700}}>
              <option value="disattivato">Disattivato</option>
              <option value="giornaliero">Ogni giorno</option>
              <option value="settimanale">Ogni settimana</option>
              <option value="mensile">Ogni mese</option>
            </select>
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <span style={{fontSize:11.5,color:T.sub,flex:1}}>Quanti tenerne</span>
            <select value={backupConfig.max_automatici} onChange={e=>salvaBackupConfig(backupConfig.frequenza, parseInt(e.target.value,10))}
              style={{background:T.surface,color:T.text,border:`1px solid ${T.border}`,borderRadius:8,padding:"6px 8px",fontSize:12,fontWeight:700}}>
              {[1,2,3,5,8,10,14,20,30,45,60].map(n=><option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div style={{fontSize:10.5,color:T.sub,marginTop:6,lineHeight:1.4}}>Dei backup automatici restano solo gli ultimi che scegli; i più vecchi vengono eliminati da soli. I backup manuali e quelli fatti prima di un ripristino restano finché non li elimini tu (tocca «Importa da Supabase» per vederli, con il cestino).</div>
          <BackupModelliConfigEStato T={T} userId={userId}/>
          <BackupPerModelloPulsante T={T} userId={userId} ripristinaModelliLocale={ripristinaBackupModelliLocale} ripristinaRestoLocale={ripristinaBackupRestoLocale}/>
        </div>
        <button onClick={handleVerificaSupabase}
          style={{width:"100%",marginTop:8,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
            color:T.text,padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
          🔎 Verifica struttura Supabase
        </button>
        {esitoExportSupabase && (
          <div onClick={()=>esitoExportSupabase.stato!=="corso" && setEsitoExportSupabase(null)}
            style={{position:"fixed",inset:0,zIndex:9999,background:"rgba(0,0,0,0.65)",display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
            <div onClick={e=>e.stopPropagation()}
              style={{background:T.surface,border:`1px solid ${esitoExportSupabase.stato==="corso"?T.border:(esitoExportSupabase.ok?"#10b981":"#ef4444")}`,borderRadius:16,color:T.text,
                width:"100%",maxWidth:380,maxHeight:"80vh",overflowY:"auto",padding:"22px 20px",textAlign:"center"}}>
              <div style={{fontSize:34,marginBottom:6}}>{esitoExportSupabase.stato==="corso"?"📤":(esitoExportSupabase.ok?"✅":"⚠️")}</div>
              <div style={{fontSize:16,fontWeight:800,marginBottom:8}}>{(()=>{ const t=esitoExportSupabase.titolo||"Esportazione su Supabase"; return esitoExportSupabase.stato==="corso"?`${t} in corso…`:(esitoExportSupabase.ok?`${t}: completato`:`${t}: NON riuscito`); })()}</div>
              <div style={{fontSize:13,color:T.sub,lineHeight:1.5,wordBreak:"break-word"}}>{esitoExportSupabase.messaggio}</div>
              {esitoExportSupabase.stato!=="corso" && (
                <button onClick={()=>setEsitoExportSupabase(null)}
                  style={{marginTop:16,width:"100%",background:"#2563eb",border:"none",borderRadius:10,color:"#fff",padding:"12px 0",fontWeight:800,fontSize:14,cursor:"pointer"}}>Chiudi</button>
              )}
            </div>
          </div>
        )}
        {esitoVerificaSupabase && (
          <div onClick={()=>esitoVerificaSupabase.stato!=="corso" && setEsitoVerificaSupabase(null)}
            style={{position:"fixed",inset:0,zIndex:9999,background:"rgba(0,0,0,0.65)",display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
            <div onClick={e=>e.stopPropagation()}
              style={{background:T.surface,border:`1px solid ${esitoVerificaSupabase.stato==="corso"?T.border:(esitoVerificaSupabase.ok?"#10b981":"#ef4444")}`,borderRadius:16,color:T.text,
                width:"100%",maxWidth:380,maxHeight:"80vh",overflowY:"auto",padding:"22px 20px",textAlign:"center"}}>
              {esitoVerificaSupabase.stato==="corso" ? (
                <>
                  <div style={{fontSize:34,marginBottom:6}}>🔎</div>
                  <div style={{fontSize:16,fontWeight:800}}>Verifica in corso...</div>
                </>
              ) : esitoVerificaSupabase.ok ? (
                <>
                  <div style={{fontSize:34,marginBottom:6}}>✅</div>
                  <div style={{fontSize:16,fontWeight:800,marginBottom:6}}>Supabase OK</div>
                  <div style={{fontSize:13,color:T.sub,lineHeight:1.5}}>Tutte le tabelle, le colonne verificate e la funzione get_user_data sono presenti.</div>
                </>
              ) : (
                <>
                  <div style={{fontSize:34,marginBottom:6}}>⚠️</div>
                  <div style={{fontSize:16,fontWeight:800,marginBottom:10}}>Problemi trovati: {esitoVerificaSupabase.problemi.length}</div>
                  <div style={{textAlign:"left",fontSize:12,lineHeight:1.5}}>
                    {esitoVerificaSupabase.problemi.map((x,i)=>(
                      <div key={i} style={{padding:"6px 0",borderTop:i?`1px solid ${T.border}`:"none",wordBreak:"break-word"}}>
                        <strong>{x.tipo==="mancante"?"❌ Mancante":x.tipo==="permessi"?"⚠️ Senza permessi":"⚠️ Errore"}: {x.nome}</strong>
                        {x.dettaglio ? <div style={{color:T.sub}}>{x.dettaglio}</div> : null}
                        {x.sql&&<div style={{marginTop:6,padding:8,background:T.s2,borderRadius:6}}>
                          <div style={{fontSize:10,fontWeight:800,marginBottom:4}}>Correzione da eseguire una volta in Supabase → SQL Editor:</div>
                          <code style={{display:"block",whiteSpace:"normal",overflowWrap:"anywhere",fontSize:10}}>{x.sql}</code>
                        </div>}
                      </div>
                    ))}
                  </div>
                  <div style={{fontSize:11,color:T.sub,marginTop:10}}>Dettagli anche nel Log (filtro Supabase).</div>
                </>
              )}
              {esitoVerificaSupabase.stato!=="corso" && (
                <button onClick={()=>setEsitoVerificaSupabase(null)}
                  style={{marginTop:16,width:"100%",background:"#2563eb",border:"none",borderRadius:10,color:"#fff",padding:"12px 0",fontWeight:800,fontSize:14,cursor:"pointer"}}>Chiudi</button>
              )}
            </div>
          </div>
        )}
      </SecCollapsible>
      )}

      <SecCollapsible label="BACKUP LOCALE (TELEFONO)" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:10}}>
          Dati salvati su questo dispositivo, indipendenti da Supabase: statistiche, esportazione e ripristino da file.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          <button onClick={()=>handleEsportaBackupLocale(null, true)}
            style={{width:"100%",background:"#2563eb",border:"none",borderRadius:10,
              color:"#fff",padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
            ⬇️ Esegui backup locale (tutto)
          </button>
          {inApk() ? (
            <button onClick={()=>handleImportaUltimoBackupCartella()}
              style={{width:"100%",boxSizing:"border-box",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                color:T.text,padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
              ⬆️ Importa ultimo backup (dalla cartella)
            </button>
          ) : (
            <label style={{width:"100%",boxSizing:"border-box",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
              color:T.text,padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12,textAlign:"center",display:"block"}}>
              ⬆️ Importa backup da file
              <input type="file" accept="application/json,.json" style={{display:"none"}}
                onChange={e=>{ const file = e.target.files?.[0]; handleFileSelezionatoImportLocale(file); e.target.value = ""; }} />
            </label>
          )}
          <button onClick={()=>setShowLocalDataModal(true)}
            style={{width:"100%",background:"#7c3aed",border:"none",borderRadius:10,
              color:"#fff",padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
            📱 Visualizza Dati Locali (Telefono)
          </button>
          {esitoBackupLocale&&!showLocalDataModal&&(
            <div style={{padding:"10px 12px",borderRadius:8,fontSize:12,fontWeight:700,
              background: esitoBackupLocale.tipo==="ok" ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)",
              color: esitoBackupLocale.tipo==="ok" ? "#10b981" : "#ef4444"}}>
              {esitoBackupLocale.tipo==="ok" ? "✅ " : "❌ "}{esitoBackupLocale.messaggio}
            </div>
          )}
        </div>
      </SecCollapsible>

      {showLocalDataModal&&(()=>{
        const cached = loadFromLocalStorage();
        const nEvents = cached ? Object.values(cached.events||{}).reduce((sum,calMap)=>
          sum + Object.values(calMap||{}).reduce((s2,arr)=>s2+(arr?.length||0), 0), 0) : 0;
        const nCalendars = cached?.calendars?.length || 0;
        const nModelli = cached?.modelli?.length || 0;
        const nRotazioni = cached?.rotazioni?.length || 0;
        const ts = cached?._savedAt ? new Date(cached._savedAt).toLocaleString("it-IT") : "Mai";
        return (
          <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.75)",zIndex:500,
            display:"flex",alignItems:"flex-end"}}
            onClick={e=>{if(e.target===e.currentTarget){setShowLocalDataModal(false); setEsitoBackupLocale(null);}}}>
            <div style={{background:T.surface,borderRadius:"18px 18px 0 0",width:"100%",
              maxWidth:480,margin:"0 auto",padding:"16px",maxHeight:"85vh",overflowY:"auto"}}
              onClick={e=>e.stopPropagation()}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
                <div style={{fontSize:16,fontWeight:900,color:T.text}}>Dati salvati su questo dispositivo</div>
                <button onClick={()=>{setShowLocalDataModal(false); setEsitoBackupLocale(null);}}
                  style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>×</button>
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:8,background:T.s2,borderRadius:10,padding:12}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13}}>
                  <span style={{color:T.sub}}>Eventi/turni salvati:</span>
                  <span style={{fontWeight:800,color:T.text}}>{nEvents}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13}}>
                  <span style={{color:T.sub}}>Calendari salvati:</span>
                  <span style={{fontWeight:800,color:T.text}}>{nCalendars}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13}}>
                  <span style={{color:T.sub}}>Modelli salvati:</span>
                  <span style={{fontWeight:800,color:T.text}}>{nModelli}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13}}>
                  <span style={{color:T.sub}}>Rotazioni salvate:</span>
                  <span style={{fontWeight:800,color:T.text}}>{nRotazioni}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13}}>
                  <span style={{color:T.sub}}>Ultimo salvataggio:</span>
                  <span style={{fontWeight:800,color:T.text}}>{ts}</span>
                </div>
              </div>
              <div style={{fontSize:11,color:T.sub,marginTop:10,textAlign:"center"}}>
                Questa cache locale ora contiene tutti i dati dell'app (inclusi rotazioni, colori, indennità), non solo calendario ed eventi: l'app funziona al 100% anche senza connessione. I dati definitivi restano comunque su Supabase.
              </div>

              <div style={{marginTop:16,paddingTop:16,borderTop:`1px solid ${T.border}`}}>
                <div style={{fontSize:13,fontWeight:900,color:T.text,marginBottom:8}}>Backup locale (file, senza Supabase)</div>
                <div style={{fontSize:12,color:T.sub,marginBottom:6}}>Periodo da salvare (lascia vuoto per salvare tutto):</div>
                <div style={{display:"flex",gap:8,marginBottom:10}}>
                  <input type="date" value={backupPeriodoDa} onChange={e=>setBackupPeriodoDa(e.target.value)}
                    style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                      padding:"10px",color:T.text,fontSize:12,boxSizing:"border-box"}} />
                  <input type="date" value={backupPeriodoA} onChange={e=>setBackupPeriodoA(e.target.value)}
                    style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                      padding:"10px",color:T.text,fontSize:12,boxSizing:"border-box"}} />
                </div>
                {(backupPeriodoDa||backupPeriodoA)&&(
                  <div style={{fontSize:11,color:"#f59e0b",marginBottom:8,lineHeight:1.4}}>
                    ⚠️ Il file conterrà solo gli eventi del periodo scelto. Reimportandolo, gli eventi fuori
                    da questo periodo verranno persi: usalo per archiviare o condividere, non come backup di sicurezza.
                  </div>
                )}

                <div style={{fontSize:12,color:T.sub,marginTop:12,marginBottom:6}}>Cosa includere nel file:</div>
                <div style={{display:"flex",flexDirection:"column",gap:4,marginBottom:6}}>
                  {CATEGORIE_BACKUP_LOCALE.map(cat=>{
                    const selezionata = categorieBackupSelezionate.has(cat.id);
                    return (
                      <label key={cat.id} style={{display:"flex",alignItems:"center",gap:8,
                        fontSize:12,color:T.text,cursor:"pointer",padding:"4px 2px"}}>
                        <input type="checkbox" checked={selezionata}
                          onChange={e=>{
                            setCategorieBackupSelezionate(prev=>{
                              const next = new Set(prev);
                              if(e.target.checked) next.add(cat.id); else next.delete(cat.id);
                              return next;
                            });
                          }}
                          style={{width:16,height:16,cursor:"pointer"}} />
                        <span>{cat.label}{cat.obbligatorio&&!selezionata ? " ⚠️" : ""}</span>
                      </label>
                    );
                  })}
                </div>
                {CATEGORIE_BACKUP_LOCALE.some(c=>c.obbligatorio && !categorieBackupSelezionate.has(c.id))&&(
                  <div style={{fontSize:11,color:"#f59e0b",marginBottom:8,lineHeight:1.4}}>
                    ⚠️ Hai escluso una categoria base (calendari/eventi/modelli): un successivo import di
                    questo file potrebbe risultare incompleto o incoerente con i riferimenti tra i dati.
                  </div>
                )}
                {categorieBackupSelezionate.size < CATEGORIE_BACKUP_LOCALE.length && (
                  <button onClick={()=>setCategorieBackupSelezionate(new Set(CATEGORIE_BACKUP_LOCALE.map(c=>c.id)))}
                    style={{background:"none",border:"none",color:T.sub,fontSize:11,textDecoration:"underline",
                      cursor:"pointer",padding:0,marginBottom:10,textAlign:"left"}}>
                    Riseleziona tutto
                  </button>
                )}

                <div style={{display:"flex",flexDirection:"column",gap:8}}>
                  <button onClick={()=>handleEsportaBackupLocale(Array.from(categorieBackupSelezionate))}
                    style={{background:"#2563eb",color:"#fff",border:"none",borderRadius:10,
                      padding:"12px",fontSize:13,fontWeight:800,cursor:"pointer"}}>
                    {(backupPeriodoDa||backupPeriodoA||categorieBackupSelezionate.size<CATEGORIE_BACKUP_LOCALE.length)
                      ? "⬇️ Esporta la selezione (.json)" : "⬇️ Esporta tutto in un file (.json)"}
                  </button>
                  <label style={{background:T.s2,color:T.text,border:`1px solid ${T.border}`,borderRadius:10,
                    padding:"12px",fontSize:13,fontWeight:800,cursor:"pointer",textAlign:"center",display:"block"}}>
                    ⬆️ Importa da file
                    <input type="file" accept="application/json,.json" style={{display:"none"}}
                      onChange={e=>{
                        const file = e.target.files?.[0];
                        handleFileSelezionatoImportLocale(file);
                        e.target.value = ""; // permette di riselezionare lo stesso file una seconda volta
                      }} />
                  </label>
                </div>
                <div style={{fontSize:11,color:T.sub,marginTop:8,textAlign:"center"}}>
                  Esporta un unico file .json con tutto ciò che è salvato su questo dispositivo: calendari, eventi, modelli, rotazioni, colori, indennità, log, impostazioni — davvero tutto. L'importazione sovrascrive i dati locali attuali e disattiva la sincronizzazione automatica con Supabase, così quanto importato resta al sicuro finché non la riattivi tu.
                </div>
                {esitoBackupLocale&&(
                  <div style={{marginTop:10,padding:"10px 12px",borderRadius:8,fontSize:12,fontWeight:700,
                    background: esitoBackupLocale.tipo==="ok" ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)",
                    color: esitoBackupLocale.tipo==="ok" ? "#10b981" : "#ef4444"}}>
                    {esitoBackupLocale.tipo==="ok" ? "✅ " : "❌ "}{esitoBackupLocale.messaggio}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {confermaImportLocale&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,0.8)",zIndex:600,
          display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
          onClick={e=>{if(e.target===e.currentTarget)setConfermaImportLocale(null);}}>
          <div style={{background:T.surface,borderRadius:14,width:"100%",maxWidth:420,padding:20}}
            onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:10}}>⚠️ Confermi l'importazione?</div>
            <div style={{fontSize:13,color:T.sub,lineHeight:1.5,marginBottom:8}}>
              Questo <b style={{color:T.text}}>SOVRASCRIVERÀ</b> tutti i dati attualmente salvati su questo dispositivo
              ({Object.keys(confermaImportLocale.localStorage||{}).length} elementi nel file, esportato il{" "}
              {confermaImportLocale._esportatoIl ? new Date(confermaImportLocale._esportatoIl).toLocaleString("it-IT") : "—"}).
            </div>
            {confermaImportLocale._filtroPeriodo&&(
              <div style={{fontSize:12,color:"#f59e0b",lineHeight:1.5,marginBottom:8,fontWeight:700}}>
                ⚠️ Questo è un backup PARZIALE: contiene solo gli eventi dal{" "}
                {confermaImportLocale._filtroPeriodo.dataInizio || "inizio"} al {confermaImportLocale._filtroPeriodo.dataFine || "oggi"}.
                Tutti gli eventi fuori da questo periodo verranno cancellati da questo dispositivo.
              </div>
            )}
            <div style={{fontSize:13,color:T.sub,lineHeight:1.5,marginBottom:16}}>
              Dopo l'importazione, la sincronizzazione automatica con Supabase verrà <b style={{color:T.text}}>disattivata</b>,
              per evitare che il cloud sovrascriva quanto appena ripristinato. Potrai riattivarla in qualsiasi momento dalle Impostazioni.
            </div>
            <div style={{display:"flex",gap:8}}>
              <button onClick={()=>setConfermaImportLocale(null)}
                style={{flex:1,background:T.s2,color:T.text,border:`1px solid ${T.border}`,borderRadius:10,
                  padding:"12px",fontSize:13,fontWeight:800,cursor:"pointer"}}>
                Annulla
              </button>
              <button onClick={confermaEsegueImportBackupLocale}
                style={{flex:1,background:"#ef4444",color:"#fff",border:"none",borderRadius:10,
                  padding:"12px",fontSize:13,fontWeight:800,cursor:"pointer"}}>
                Sovrascrivi e importa
              </button>
            </div>
          </div>
        </div>
      )}

      {showBackupsModal&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.75)",zIndex:500,
          display:"flex",alignItems:"flex-end"}}
          onClick={e=>{if(e.target===e.currentTarget)setShowBackupsModal(false);}}>
          <div style={{background:T.surface,borderRadius:"18px 18px 0 0",width:"100%",
            maxWidth:480,margin:"0 auto",maxHeight:"80vh",overflowY:"auto",padding:"16px"}}
            onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
              <div style={{fontSize:16,fontWeight:900,color:T.text}}>Backup disponibili</div>
              <button onClick={()=>setShowBackupsModal(false)}
                style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>×</button>
            </div>
            {backupsList.length>0&&(
              <div style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 12px",marginBottom:10}}>
                <div style={{fontSize:12,color:T.text,fontWeight:800}}>
                  {backupsList.length} backup · {backupsList[0]&&backupsList[0].kb!=null?`${(Math.round(backupsList.reduce((a,x)=>a+(x.kb||0),0)/1024*10)/10)} MB di spazio`:""}
                </div>
                <div style={{display:"flex",gap:8,alignItems:"center",marginTop:8}}>
                  <span style={{fontSize:11.5,color:T.sub,flex:1}}>Libera spazio: tieni solo gli ultimi</span>
                  <select value={backupTieniN} onChange={e=>setBackupTieniN(parseInt(e.target.value,10))}
                    style={{background:T.surface,color:T.text,border:`1px solid ${T.border}`,borderRadius:8,padding:"6px 8px",fontSize:12,fontWeight:700}}>
                    {[1,3,5,10,20,30].map(n=><option key={n} value={n}>{n}</option>)}
                  </select>
                  <button onClick={()=>tieniUltimiBackup(backupTieniN)}
                    style={{background:"#dc2626",border:"none",borderRadius:8,color:"#fff",padding:"7px 10px",fontSize:12,fontWeight:800,cursor:"pointer"}}>🗑️ Pulisci</button>
                </div>
              </div>
            )}
            {backupsList.length===0?(
              <div style={{textAlign:"center",padding:"24px",color:T.sub,fontSize:13}}>
                Nessun backup trovato. Usa "Esporta su Supabase" per crearne uno.
              </div>
            ):(
              backupsList.map(b=>(
                <div key={b.id} style={{display:"flex",gap:6,alignItems:"stretch",marginBottom:8}}>
                  <button onClick={()=>handleRestoreBackup(b.id)}
                    style={{flex:1,textAlign:"left",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 12px",cursor:"pointer",color:T.text}}>
                    <div style={{fontSize:13,fontWeight:700}}>📦 {new Date(b.created_at).toLocaleString("it-IT")}</div>
                    <div style={{fontSize:11,color:T.sub,marginTop:2}}>
                      {({manuale:"Manuale",auto_settimanale:"Automatico",pre_ripristino:"Prima di un ripristino"})[b.tipo]||b.tipo||""}
                      {b.eventi!=null?` · ${b.eventi} eventi, ${b.modelli} modelli`:""}{b.kb!=null?` · ${b.kb} kB`:""}
                    </div>
                  </button>
                  {b.kb!=null&&(
                    <button onClick={()=>eliminaBackup(b.id)} aria-label="Elimina backup"
                      style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,padding:"0 12px",cursor:"pointer",fontSize:16}}>🗑️</button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}


      <SecCollapsible label="FESTIVI" T={T}>

      {/* ── MENU UNICO: nazionali + mobili + regionali + patroni ────── */}
      <SecCollapsible label="CALENDARIO FESTIVITÀ" T={T}>
        {(()=>{
          const catalogo = resolveFestivitaCatalogo(year);
          const attive = store.nationalHolsEnabled||FESTIVITA_DEFAULT_ATTIVE;
          // Normalizzazione per la ricerca: minuscole e senza accenti, così
          // "citta", "città", "CITTÀ" e "Citta" trovano tutti la stessa voce.
          const norm = t => (t||"").toString().toLowerCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g,"");
          const q = norm(patronoCittaSel).trim();
          const match = f => !q ||
            norm(f.name).includes(q) || norm(f.luogo).includes(q);
          const toggle = key => {
            const cur = store.nationalHolsEnabled||FESTIVITA_DEFAULT_ATTIVE;
            const next = cur.includes(key) ? cur.filter(k=>k!==key) : [...cur, key];
            setStore(s=>({...s, nationalHolsEnabled:next}));
            saveSettings({national_hols_enabled:next});
          };
          const setMolte = (keys, on) => {
            const cur = store.nationalHolsEnabled||FESTIVITA_DEFAULT_ATTIVE;
            const next = on
              ? Array.from(new Set([...cur, ...keys]))
              : cur.filter(k=>!keys.includes(k));
            setStore(s=>({...s, nationalHolsEnabled:next}));
            saveSettings({national_hols_enabled:next});
          };
          return (
            <>
              <div style={{fontSize:11,color:T.sub,marginBottom:8,lineHeight:1.45}}>
                Un solo elenco con festività nazionali, mobili, ricorrenze regionali e
                santi patroni delle città. Le voci attivate vengono colorate come
                festivo nel calendario e contano come festivo nei report.
                Pasqua, Pasquetta e le altre mobili sono <b>ricalcolate
                automaticamente ogni anno</b> (riferimento: {year}).
              </div>
              <div style={{display:"flex",gap:6,marginBottom:10}}>
                <input value={patronoCittaSel} onChange={e=>{const fix=preparaFixCursore(e);setPatronoCittaSel(e.target.value.toUpperCase());fix();}}
                  placeholder="🔍 Cerca festività, santo o città…"
                  style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                    padding:"8px 10px",color:T.text,fontSize:12,outline:"none"}}/>
                {patronoCittaSel&&(
                  <button onClick={()=>setPatronoCittaSel("")}
                    style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                      color:T.sub,padding:"0 12px",cursor:"pointer",fontSize:16}}>×</button>
                )}
              </div>
              <div style={{fontSize:10,color:T.sub,marginBottom:10}}>
                {attive.length} festività attive su {catalogo.length}
              </div>

              {FESTIVITA_CATEGORIE.map(cg=>{
                const voci = catalogo.filter(f=>f.cat===cg.cat).filter(match);
                if(voci.length===0) return null;
                const keys = voci.map(f=>f.key);
                const tutteOn = keys.every(k=>attive.includes(k));
                return (
                  <div key={cg.cat} style={{marginBottom:14}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                      marginBottom:4,paddingBottom:4,borderBottom:`2px solid ${T.border}`}}>
                      <div style={{fontSize:10,fontWeight:800,color:T.sub,letterSpacing:0.4}}>
                        {cg.label} ({voci.length})
                      </div>
                      <button onClick={()=>setMolte(keys,!tutteOn)}
                        style={{background:"none",border:"none",color:accent,fontSize:10,
                          fontWeight:800,cursor:"pointer",padding:"2px 4px"}}>
                        {tutteOn?"Deseleziona tutti":"Seleziona tutti"}
                      </button>
                    </div>
                    {voci.map(f=>{
                      const enabled = attive.includes(f.key);
                      return (
                        <div key={f.key} onClick={()=>toggle(f.key)}
                          style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                            gap:10,padding:"9px 4px",borderBottom:`1px solid ${T.border}`,cursor:"pointer"}}>
                          <div style={{minWidth:0}}>
                            <div style={{fontSize:13,fontWeight:600,color:T.text}}>
                              {f.luogo&&f.cat!=="nazionale"&&(
                                <span style={{color:accent,fontWeight:800}}>{f.luogo} · </span>
                              )}
                              {f.name}
                            </div>
                            <div style={{fontSize:10,color:T.sub,marginTop:1}}>
                              {String(f.d).padStart(2,"0")}/{String(f.m).padStart(2,"0")}/{f.y}
                              {f.mobile&&<span style={{color:accent,fontWeight:700}}> · data mobile</span>}
                            </div>
                          </div>
                          <div style={{width:24,height:24,borderRadius:6,flexShrink:0,
                            border:`2px solid ${enabled?accent:T.border}`,background:enabled?accent:T.s2,
                            display:"flex",alignItems:"center",justifyContent:"center",
                            color:"#fff",fontSize:15,fontWeight:900}}>
                            {enabled?"✓":""}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {catalogo.filter(match).length===0&&(
                <div style={{textAlign:"center",color:T.sub,fontSize:12,padding:"18px 0"}}>
                  Nessuna festività trovata per “{patronoCittaSel}”.
                </div>
              )}

              <button onClick={()=>{
                setStore(s=>({...s, nationalHolsEnabled:FESTIVITA_DEFAULT_ATTIVE}));
                saveSettings({national_hols_enabled:FESTIVITA_DEFAULT_ATTIVE});
                setPatronoCittaSel("");
              }} style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,
                color:T.sub,padding:"9px 0",cursor:"pointer",fontWeight:700,fontSize:12,marginTop:6}}>
                ↩ Ripristina selezione predefinita
              </button>
            </>
          );
        })()}
      </SecCollapsible>

      {/* ── DATE PERSONALI: solo ciò che non sta nel catalogo ────────── */}
      <SecCollapsible label="FESTIVI PERSONALIZZATI" T={T}>
        <div style={{fontSize:11,color:T.sub,marginBottom:8,lineHeight:1.45}}>
          Qui solo le <b>tue date personali</b> (permessi, ricorrenze, chiusure aziendali).
          Le festività nazionali e i patroni delle città stanno nel menu qui sopra.
          Lasciando vuoto l'anno la data si ripete ogni anno.
        </div>
        {(store.extraHols||[]).filter(h=>!h.importante).length===0&&(
          <div style={{textAlign:"center",color:T.sub,fontSize:12,padding:"10px 0"}}>
            Nessuna data personale inserita.
          </div>
        )}
        {(store.extraHols||[]).map((h,i)=>h.importante?null:(
          <div key={i} style={{display:"flex",alignItems:"center",gap:8,
            background:T.s2,borderRadius:8,padding:"6px 10px",marginBottom:6}}>
            <span style={{flex:1,fontSize:12,color:T.text}}>
              🎉 {h.name} — {String(h.d).padStart(2,"0")}/{String(h.m).padStart(2,"0")}
              {h.y?`/${h.y}`:" (ogni anno)"}
            </span>
            <button onClick={()=>{
              const newH=(store.extraHols||[]).filter((_,j)=>j!==i);
              setStore(s=>({...s,extraHols:newH}));
              saveSettings({theme:store.theme,extra_hols:newH});
            }} style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",fontSize:16}}>×</button>
          </div>
        ))}
        <div style={{fontSize:10,color:T.sub,fontWeight:700,marginTop:10,marginBottom:6}}>
          AGGIUNGI UNA DATA
        </div>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          <input value={nhName} onChange={e=>{const fix=preparaFixCursore(e);setNhName(e.target.value.toUpperCase());fix();}} placeholder="Nome..."
            style={{flex:2,minWidth:100,background:T.s2,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 10px",color:T.text,fontSize:12,outline:"none"}}/>
          <input value={nhD} onChange={e=>setNhD(e.target.value)} placeholder="GG" type="number"
            style={{width:50,background:T.s2,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 6px",color:T.text,fontSize:12,outline:"none",textAlign:"center"}}/>
          <input value={nhM} onChange={e=>setNhM(e.target.value)} placeholder="MM" type="number"
            style={{width:50,background:T.s2,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 6px",color:T.text,fontSize:12,outline:"none",textAlign:"center"}}/>
          <input value={nhY} onChange={e=>setNhY(e.target.value)} placeholder="AAAA" type="number"
            style={{width:66,background:T.s2,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 6px",color:T.text,fontSize:12,outline:"none",textAlign:"center"}}/>
          <button onClick={()=>{
            if(!nhName.trim()||!nhD||!nhM) return;
            const voce={name:nhName.trim(),d:+nhD,m:+nhM};
            if(nhY&&String(nhY).length===4) voce.y=+nhY;
            const newH=[...(store.extraHols||[]),voce];
            setStore(s=>({...s,extraHols:newH}));
            saveSettings({theme:store.theme,extra_hols:newH});
            setNhName(""); setNhD(""); setNhM(""); setNhY("");
          }} style={{background:"#ef4444",border:"none",borderRadius:8,
            color:"#fff",padding:"7px 12px",cursor:"pointer",fontWeight:800}}>+</button>
        </div>
      </SecCollapsible>
      </SecCollapsible>
      <QuartineSection T={T} accent={accent} dark={dark} store={store} salvaQuartine={salvaQuartine}
        fasceAutomatiche={fasceAutomatiche} coloriExtra={coloriExtra} coloriUsati={coloriUsatiTutti()}/>
      {session?.user?.email==='elettricotesone@gmail.com'&&(
        <SecCollapsible label="STATISTICHE UTENTI (ADMIN)" T={T}>
          {stats?.errore?(
            <div style={{fontSize:12,color:"#ef4444",textAlign:"center",padding:8}}>❌ Errore caricamento: {stats.errore}</div>
          ):stats?.utenti?(()=>{
            const ora=Date.now();
            const righe=stats.utenti.map(u=>{
              const ts=[u.ultimo_accesso,u.ultima_attivita].filter(Boolean).map(d=>new Date(d).getTime());
              const ultimo=ts.length?Math.max(...ts):null;
              return {email:u.email, ultimo, giorni:ultimo==null?null:Math.floor((ora-ultimo)/86400000)};
            });
            const attivi=righe.filter(r=>r.giorni!=null&&r.giorni<7).length;
            const testo=g=>g==null?"mai acceduto":g<1?"attivo oggi":g===1?"inattivo da 1 giorno":"inattivo da "+g+" giorni";
            return (
              <div style={{display:"flex",flexDirection:"column",gap:6,background:T.s2,borderRadius:10,padding:12}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:12}}>
                  <span style={{color:T.sub}}>Utenti registrati totali:</span>
                  <span style={{fontWeight:800,color:T.text}}>{righe.length}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}>
                  <span style={{color:T.sub}}>Attivi (ultimi 7 giorni):</span>
                  <span style={{fontWeight:800,color:"#22c55e"}}>{attivi}</span>
                </div>
                {righe.map(r=>(
                  <div key={r.email} style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:12,borderTop:`1px solid ${T.border}`,paddingTop:6}}>
                    <span style={{color:T.text,wordBreak:"break-all"}}>{r.email}</span>
                    <span style={{fontWeight:700,whiteSpace:"nowrap",color:r.giorni!=null&&r.giorni<7?"#22c55e":r.giorni!=null&&r.giorni<30?"#f59e0b":"#ef4444"}}>{testo(r.giorni)}</span>
                  </div>
                ))}
              </div>
            );
          })():(
            <div style={{fontSize:11,color:T.sub,textAlign:"center",padding:6}}>⏳ Caricamento statistiche...</div>
          )}
        </SecCollapsible>
      )}

      <StatoPrivacy T={T}/>
      <InformativaPrivacy T={T}/>

      {inApk()&&(
        <SecCollapsible label="AGGIORNAMENTI APP" T={T}>
          <ImpostazioniAggiornamenti T={T}/>
        </SecCollapsible>
      )}

      {!APP_LOCALE&&<div style={{marginBottom:14}}>
        <SezioneStatistiche progetto="turni" theme={{bg:T.bg,bg2:T.surface,border:T.border,text:T.text,text2:T.sub,accent:"#38bdf8",green:"#22c55e"}}/>
      </div>}
    </div>
  );

  // Nella finestra del giorno i controlli di modifica (+Modello, Rotazioni,
  // matite, ×) restano SEMPRE attivi, indipendentemente da "M" e da quanti
  // calendari sono selezionati insieme: la scelta del calendario a cui
  // applicare la modifica avviene già tramite il selettore dentro la
  // finestra stessa (il pallino con bordo giallo), quindi non serve più
  // bloccare l'editing qui. "M" mantiene invece invariata la sua funzione
  // sul calendario mensile esterno (filtro multi-visualizzazione vs scelta
  // del calendario attivo per la modifica).
  const soloConsultazione = false;
  const curEvts = dayKey ? (selectedCalIds.length>1 ? allEvts(dayKey).filter(e=>selectedCalIds.includes(e._cid)) : getEvts(dayKey,calId)) : [];
  // ── GIORNO IMPORTANTE (⭐) ─────────────────────────────────────────
  // Salvato in store.extraHols come voce {importante:true, y, m, d, nota}
  // (stesso salvataggio dei festivi locali, quindi si sincronizza da solo).
  // Le voci con importante:true sono escluse dalla logica dei festivi
  // (isFestivo / isRed) e dall'elenco "Festivi personalizzati".
  const [yImp,mImp,dImp] = dayKey ? dayKey.split("-").map(Number) : [0,0,0];
  const voceImportante = dayKey
    ? (store.extraHols||[]).find(h=>h.importante&&+h.y===yImp&&+h.m===mImp&&+h.d===dImp)
    : null;
  function salvaExtraHolsImportanti(newH){
    setStore(s=>({...s,extraHols:newH}));
    saveSettings({theme:store.theme,extra_hols:newH});
  }
  // Il giorno si riconosce dalla data (non dall'oggetto): resta valido anche se l'elenco viene riallineato col server.
  const stessoGiorno = (h)=>h&&h.importante&&+h.y===yImp&&+h.m===mImp&&+h.d===dImp;
  function toggleGiornoImportante(){
    const attuali = store.extraHols||[];
    if(voceImportante){
      salvaExtraHolsImportanti(attuali.filter(h=>!stessoGiorno(h)));
    }else{
      salvaExtraHolsImportanti([...attuali,{importante:true,name:"Giorno importante",y:yImp,m:mImp,d:dImp,nota:""}]);
    }
  }
  function aggiornaNotaGiornoImportante(nota){
    if(!voceImportante) return;
    const testo=(nota||"").trim();
    if(testo===(voceImportante.nota||"")) return;
    salvaExtraHolsImportanti((store.extraHols||[]).map(h=>stessoGiorno(h)?{...h,nota:testo}:h));
  }
  // Popup "Modifica Evento": quali eventi verrebbero modificati con "Per tutti" e "Da questo evento in poi".
  // Stessi criteri usati dai pulsanti: "Per tutti" = tutti gli eventi con questo modello (in ogni calendario);
  // "In poi" = quelli di questo calendario dal giorno aperto in avanti.
  function ambitiModificaEventi(){
    const modId = form?.modelloId || form?.evtModelloId;
    const calModifica = form?.editCid || calId;
    const tutti = [], inPoi = [];
    for(const [dk, calMap] of Object.entries(store.events||{})){
      for(const [cid, lista] of Object.entries(calMap||{})){
        for(const e of (lista||[])){
          if(modId && e.modelloId===modId) tutti.push({ dk, cid, e });
          if(dk>=dayKey && cid===calModifica && (e.modelloId===modId || e.id===form?.editId)) inPoi.push({ dk, cid, e });
        }
      }
    }
    const ord = (a,b)=>a.dk.localeCompare(b.dk);
    tutti.sort(ord); inPoi.sort(ord);
    const nomiCal = {}; (store.calendars||[]).forEach(c=>{ nomiCal[c.id] = c.name; });
    const piuCalendari = new Set(tutti.map(x=>x.cid)).size > 1;
    const fmt = (dk)=>{
      const [y,m,d] = String(dk).split("-").map(Number);
      return new Date(y, m-1, d).toLocaleDateString("it-IT", { weekday:"short", day:"2-digit", month:"2-digit", year:"numeric" });
    };
    return { tutti, inPoi, nomiCal, piuCalendari, fmt };
  }
  function ElencoGiorniAmbito({ lista, a }){
    return (
      <div onClick={e=>e.stopPropagation()}
        style={{marginTop:8,background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,padding:"4px 10px",cursor:"default"}}>
        <div style={{maxHeight:150,overflowY:"auto"}}>
          {lista.map((x,i)=>(
            <div key={x.e.id||i} style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:11,color:T.text,
              padding:"4px 0",borderBottom:i<lista.length-1?`1px solid ${T.border}`:"none"}}>
              <span>{a.fmt(x.dk)}{a.piuCalendari && a.nomiCal[x.cid] ? ` \u00b7 ${a.nomiCal[x.cid]}` : ""}</span>
              <span style={{color:T.sub}}>{x.e.tIn ? `${x.e.tIn}${x.e.tOut?"\u2192"+x.e.tOut:""}` : (x.e.label||"")}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const dayModal = dayKey&&(
    <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.75)",zIndex:200,
      display:"flex",alignItems:"center"}}
      onClick={e=>{if(e.target===e.currentTarget){setDayKey(null);setForm(null);setPal(null);}}}>
      <div style={{background:T.surface,borderRadius:18,width:"100%",
        maxWidth:480,margin:"auto",padding:"19.2px 16.8px 38.4px",maxHeight:"88vh",overflowY:"auto",fontSize:"1.2em"}}
        onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <button onClick={()=>{
                  const [y,m,d]=dayKey.split("-").map(Number);
                  const prev=new Date(y,m-1,d-1);
                  setDayKey(dkey(prev.getFullYear(),prev.getMonth(),prev.getDate()));
                  setForm(null); setPal(null);
                }}
                style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                  color:T.text,width:28,height:28,cursor:"pointer",fontSize:15,
                  display:"flex",alignItems:"center",justifyContent:"center",padding:0}}>‹</button>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                {voceImportante&&(
                  <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
                    width:26,height:26,borderRadius:"50%",background:"#ef4444",color:"#ffffff",
                    fontSize:13,fontWeight:900,flexShrink:0}}>{dImp}</span>
                )}
                <div style={{fontSize:19,fontWeight:900,color:T.text}}>{fmtDataIT(dayKey)}</div>
              </div>
              <button onClick={()=>{
                  const [y,m,d]=dayKey.split("-").map(Number);
                  const next=new Date(y,m-1,d+1);
                  setDayKey(dkey(next.getFullYear(),next.getMonth(),next.getDate()));
                  setForm(null); setPal(null);
                }}
                style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                  color:T.text,width:28,height:28,cursor:"pointer",fontSize:15,
                  display:"flex",alignItems:"center",justifyContent:"center",padding:0}}>›</button>
            </div>
            <div style={{fontSize:13,color:accent,fontWeight:700}}>{activeCal?.name||"Seleziona un calendario"}</div>
          </div>
          <div style={{display:"flex",gap:8}}>
            {!form&&activeCal&&!soloConsultazione&&(
              <div style={{display:"flex",gap:6}}>
                <button onClick={()=>setShowModelloPicker(true)}
                  style={{background:accent,border:"none",borderRadius:8,
                    color:getContrastTextColor(accent),fontSize:16,fontWeight:800,padding:"8px 17px",cursor:"pointer"}}>
                  + Modello
                </button>
                <button onClick={()=>setShowRotazionePicker(true)}
                  style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                    color:T.text,fontSize:16,fontWeight:800,padding:"8px 17px",cursor:"pointer"}}>
                  🔄 Rotazioni
                </button>
              </div>
            )}
            <button onClick={()=>{setDayKey(null);setForm(null);}}
              style={{background:T.s2,border:"none",borderRadius:8,
                color:T.sub,width:38,height:38,cursor:"pointer",fontSize:22}}>×</button>
          </div>
        </div>
        <div style={{marginBottom:12}}>
          <button onClick={toggleGiornoImportante}
            style={{width:"100%",cursor:"pointer",fontSize:14,fontWeight:800,borderRadius:10,padding:"9px 12px",
              background:voceImportante?"#fef3c7":T.s2,
              color:voceImportante?"#92400e":T.text,
              border:`1.5px solid ${voceImportante?"#f59e0b":T.border}`}}>
            {voceImportante?"● Giorno importante — tocca per togliere":"○ Segna come importante"}
          </button>
          {voceImportante&&(
            <input key={dayKey} defaultValue={voceImportante.nota||""}
              onInput={e=>{const p=e.target.selectionStart;e.target.value=e.target.value.toUpperCase();e.target.setSelectionRange(p,p);
                // il motivo si salva mentre scrivi (dopo mezzo secondo di pausa), non solo quando esci dal campo
                const v=e.target.value; clearTimeout(window.__tNotaStella);
                window.__tNotaStella=setTimeout(()=>aggiornaNotaGiornoImportante(v),500);}}
              onBlur={e=>aggiornaNotaGiornoImportante(e.target.value)}
              placeholder="Nota (es. visita medica, scadenza...)" maxLength={80}
              style={{width:"100%",boxSizing:"border-box",marginTop:8,background:T.s2,border:`1px solid ${T.border}`,
                borderRadius:8,padding:"9px 10px",color:T.text,fontSize:14,outline:"none"}}/>
          )}
        </div>
        <div style={{display:"flex",gap:6,marginBottom:12,flexWrap:"wrap"}}>
          {store.calendars.map(c=>{
            const n=getEvts(dayKey,c.id).length;
            return (
              <button key={c.id} onClick={()=>setCalId(c.id)}
                style={{display:"flex",alignItems:"center",gap:4,cursor:"pointer",
                  background:calId===c.id?c.color+"33":T.s2,
                  border:`1.5px solid ${calId===c.id?c.color:T.border}`,
                  borderRadius:8,padding:"4px 12px"}}>
                <div style={{width:10,height:10,borderRadius:"50%",background:c.color}}/>
                <span style={{fontSize:13,color:T.text,fontWeight:600}}>
                  {c.name}{n>0?` (${n})`:""}</span>
              </button>
            );
          })}
        </div>
        {curEvts.length===0&&!form&&(
          <div style={{textAlign:"center",color:T.sub,padding:"29px 0",fontSize:16}}>
            Nessun evento — premi + Aggiungi
          </div>
        )}
        {curEvts.filter(e=>!form||form.editId!==e.id).map(e=>(
          <div key={e.id} onClick={()=>{
              if(soloConsultazione) return;
              if(form?.editId===e.id){ setForm(null); return; }
              const modCollegatoQuestoEvt = e.modelloId ? modelli.find(m=>m.id===e.modelloId) : null;
              const tInFallback = (e.tInNote??e.tIn) || modCollegatoQuestoEvt?.inizio || "";
              const tOutFallback = (e.tOutNote??e.tOut) || modCollegatoQuestoEvt?.fine || "";
              setForm({ editId:e.id, editCid:e._cid||calId, modelloId:null, evtModelloId:e.modelloId||null, shiftId:null, label:e.label,
                colorOvr:e.color, dur:e.allDay?"allday":(e.tIn&&e.tOut&&e.tOut===calcFine6h15(e.tIn))?"fixed":(e.tIn&&e.tOut&&e.tOut===calcFine6h30(e.tIn))?"fixed30":"custom",
                tIn:tInFallback, tOut:tOutFallback,
                place:e.place||"", map:e.map||"", note:e.note||"", collega:e.collega||"", auto:e.auto||"",
                protPagFine:e.protPagFine||"", protRecFine:e.protRecFine||"",
                protMenoRecIn:e.protMenoRecIn||"", protMenoRecOut:e.protMenoRecOut||"",
                categoriaTurno:e.categoriaTurno||"", categoriaAppAuto:e.categoriaAppAuto||"",
                turnoVuoto:!!e.turnoVuoto, appAutoVuoto:!!e.appAutoVuoto,
                visibileAncheIn:e.visibileAncheIn||[], visibileAncheInOrig:e.visibileAncheIn||[] });
            }}
            style={{background:e.color,borderRadius:10,padding:"10px 12px",marginBottom:8,cursor:"pointer",
              display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"flex-start"}}>
            {(()=>{
              const cardTextColor=getContrastTextColor(e.color);
              const cardSubColor=cardTextColor==="#ffffff"?"rgba(255,255,255,0.85)":"rgba(15,23,42,0.75)";
              const cardShadow=cardTextColor==="#ffffff"?"0 1px 3px rgba(0,0,0,0.3)":"none";
              const tInMostrato = e.tInNote||e.tIn;
              const tOutMostrato = e.tOutNote||e.tOut;
              // Le protrazioni sono eventi generati automaticamente dal
              // sistema: il loro titolo visualizzato deve sempre riflettere
              // il nome ATTUALE del modello collegato, non quello salvato
              // sull'evento al momento della creazione (che altrimenti
              // resta "congelato" alla vecchia label se l'utente rinomina
              // il modello PROTRAZIONE in un secondo momento).
              const tipoProtQuestoEvento = tipoModelloProtrazione(e.modelloId);
              // "-PR RECUPERO" (meno_recupero) è un CONSUMO di credito, non
              // un accumulo: la durata mostrata sulla card deve avere il
              // segno meno davanti (es. "-0h 15m"), coerente con quanto già
              // mostrato nel form di modifica (calcDurMenoRec) e con il
              // significato reale dell'evento. calcDurata resta invariata
              // (usata anche altrove per durate sempre positive) — il segno
              // si aggiunge solo qui, al momento della visualizzazione.
              const durataBase=(!e.allDay&&tInMostrato&&tOutMostrato)?calcDurata(tInMostrato,tOutMostrato):"";
              // durataEvt resta il valore NUMERICO in minuti (usato altrove
              // per calcoli): il segno "-" per i "meno_recupero" viene
              // applicato qui come prima. La formattazione "Nh Mm" per la
              // visualizzazione è calcolata a parte in durataEvtFmt, così
              // non si rompe nessun calcolo che dipende da durataEvt.
              const durataEvt=(durataBase&&tipoProtQuestoEvento==="meno_recupero")?("-"+durataBase):durataBase;
              const durataEvtFmt = durataEvt ? formattaDurataHM(durataEvt) : "";
              // Indicatori +PP/+PR/-PR: NON descrivono l'evento-protrazione
              // in sé (quello ha già il suo titolo "PROTRAZIONE A ..."), ma
              // vanno mostrati sulla card del TURNO PADRE (es. "COT 17.45-00"),
              // per segnalare a colpo d'occhio quali protrazioni gli sono
              // collegate. Il turno padre porta già questi campi su di sé
              // (protPagFine/protRecFine/protMenoRecIn/protMenoRecOut,
              // valorizzati da sincronizzaEventiProtrazione in 06-Logica.jsx),
              // quindi basta leggerli direttamente dall'evento — non serve
              // cercare l'evento figlio. Un turno può avere più protrazioni
              // insieme (es. sia pagamento che recupero), quindi si accodano.
              const indicatoriProtrazione = [];
              if(e.protPagFine){
                const minPag = calcDurata(tOutMostrato||e.tOut||"", e.protPagFine);
                indicatoriProtrazione.push(`+PP${minPag?" "+formattaDurataHM(minPag):""}`);
              }
              if(e.protRecFine){
                const minRec = calcDurata(tOutMostrato||e.tOut||"", e.protRecFine);
                indicatoriProtrazione.push(`+PR${minRec?" "+formattaDurataHM(minRec):""}`);
              }
              if(e.protMenoRecIn||e.protMenoRecOut){
                // -PROTRAZIONE A RECUPERO: consumo di credito, calcolato come
                // ritardo in entrata (entrata effettiva dopo l'ingresso
                // previsto) + anticipo in uscita (uscita effettiva prima
                // dell'uscita prevista), stessa logica di calcDurMenoRec nel
                // form di modifica.
                const mIn1=oraInMinuti(e.tIn||""), mIn2=oraInMinuti(e.protMenoRecIn||"");
                const mOut1=oraInMinuti(e.tOut||""), mOut2=oraInMinuti(e.protMenoRecOut||"");
                let ritardoEntrata=0, anticipoUscita=0;
                if(mIn1!=null&&mIn2!=null){ let d=mIn2-mIn1; if(d<0) d+=24*60; ritardoEntrata=Math.max(0,d); }
                if(mOut1!=null&&mOut2!=null){ let d=mOut1-mOut2; if(d<0) d+=24*60; anticipoUscita=Math.max(0,d); }
                const totMenoRec = ritardoEntrata+anticipoUscita;
                indicatoriProtrazione.push(`-PR${totMenoRec?" "+formattaDurataHM(totMenoRec):""}`);
              }
              const modelloCollegato = tipoProtQuestoEvento ? modelli.find(m=>m.id===e.modelloId) : null;
              const labelDaMostrare = (modelloCollegato ? (modelloCollegato.label||modelloCollegato.titolo||e.label) : e.label);
              const modelloDiQuestoEvento = e.modelloId ? modelli.find(m=>m.id===e.modelloId) : null;
              const orarioModello = (modelloDiQuestoEvento && modelloDiQuestoEvento.tempo!=="h24" && modelloDiQuestoEvento.inizio)
                ? `${modelloDiQuestoEvento.inizio}→${calcFineModello(modelloDiQuestoEvento)||modelloDiQuestoEvento.fine||""}`
                : ((modelloDiQuestoEvento && e.tIn) ? `${e.tIn}→${e.tOut||""}` : ((modelloDiQuestoEvento && modelloDiQuestoEvento.tempo==="h24") ? "00:00→24:00" : null));
              return (
              <>
            <div style={{flex:1,minWidth:0}}>
              <div style={{color:cardTextColor,fontSize:20,fontWeight:800,textShadow:cardShadow,display:"flex",alignItems:"baseline",gap:6,flexWrap:"wrap"}}>
                {labelDaMostrare}
                {orarioModello&&<span style={{fontSize:13,fontWeight:700,opacity:0.85}}>{orarioModello}</span>}
                {haDocumenti(e.id)&&<span title="Documenti allegati" style={{fontSize:15}}>📎</span>}
              </div>
              {!e.allDay&&tInMostrato&&(
                <div style={{color:cardSubColor,fontSize:17,marginTop:2,display:"flex",flexWrap:"wrap",columnGap:8,rowGap:2}}>
                  <span>{tInMostrato}{tOutMostrato?` → ${tOutMostrato}`:""}{durataEvtFmt?` · ${durataEvtFmt}`:""}</span>
                  {indicatoriProtrazione.map((ind,i)=>(
                    <span key={i} style={{fontWeight:800}}>{ind}</span>
                  ))}
                </div>
              )}
              {(e.auto||e.collega)&&<div style={{color:cardSubColor,fontSize:17,marginTop:3,
                whiteSpace:"pre-wrap",wordBreak:"break-word"}}>
                {e.auto&&<>{e.auto}</>}{e.collega&&e.auto?<br/>:""}{e.collega&&<>{e.collega}</>}
              </div>}
              {e.note&&<div style={{color:cardSubColor,fontSize:13,marginTop:3,fontStyle:"italic"}}>
                {e.note}
              </div>}
              {(()=>{
                // Collegamento Piano Incentivante ↔ RC PI: calcolo dinamico
                // (mai salvato, sempre coerente con lo stato attuale del
                // calendario), stesso principio della Protrazione a
                // Recupero. Mostra la data dell'evento collegato su
                // ENTRAMBI i lati della coppia.
                const tipoPIEvt = tipoModelloPI(e.modelloId);
                if(!tipoPIEvt) return null;
                const { perEvento, perOccorrenza, duplicati } = computeStornoPI();
                const info = (perOccorrenza && perOccorrenza[dayKey+"|"+e.id]) || perEvento[e.id];
                // Stesso id in piu' date = evento duplicato nei dati: lo si dice, e' la causa dei collegamenti sbagliati.
                const altre = ((duplicati && duplicati[e.id]) || []).filter(dk=>dk!==dayKey).map(dk=>{ const [,mo,dd]=dk.split("-"); return `${dd}/${mo}`; });
                const avviso = altre.length>0 ? (
                  <div style={{color:cardTextColor,background:"rgba(0,0,0,0.25)",borderRadius:6,padding:"3px 6px",fontSize:12,marginTop:4,fontWeight:700}}>
                    ⚠️ Stesso evento (stesso id) anche il {altre.join(", ")}: duplicato
                  </div>
                ) : null;
                if(info && info.escluso) return (
                  <>
                    <div style={{color:cardSubColor,fontSize:13,marginTop:3,fontWeight:700}}>
                      {`⊘ Non conta: ${info.motivoEscluso}`}
                    </div>
                    {avviso}
                  </>
                );
                if(info && tipoPIEvt==="piano_incentivante" && !info.collegatoDateKey && info.scade){
                  const [sy,sm,sd] = info.scade.split("-");
                  const scadeFmt = `${sd}/${sm}/${sy}`;
                  const gr = info.giorniRimasti;
                  let testoScad, urgente = false;
                  if(info.stato==="perso") testoScad = `❌ Riposo perso il ${scadeFmt}`;
                  else if(gr===0){ testoScad = `⚠️ Riposo da usare entro oggi (${scadeFmt})`; urgente = true; }
                  else if(gr!==null && gr<=GIORNI_PREAVVISO_SCADENZA_PI){ testoScad = `⚠️ Riposo da usare entro il ${scadeFmt} · scade tra ${gr} ${gr===1?"giorno":"giorni"}`; urgente = true; }
                  else testoScad = `⏳ Riposo da usare entro il ${scadeFmt}${gr!==null?` · mancano ${gr} giorni`:""}`;
                  return (
                    <>
                      <div style={urgente
                        ? {color:cardTextColor,background:"rgba(0,0,0,0.25)",borderRadius:6,padding:"3px 6px",fontSize:13,marginTop:4,fontWeight:700}
                        : {color:cardSubColor,fontSize:13,marginTop:3,fontWeight:700}}>
                        {testoScad}
                      </div>
                      {avviso}
                    </>
                  );
                }
                if(!info || !info.collegatoDateKey) return avviso;
                const [y,mm,d] = info.collegatoDateKey.split("-");
                const dataFmt = `${d}/${mm}/${y}`;
                const etichetta = tipoPIEvt==="piano_incentivante"
                  ? `↔ Recuperato con riposo del ${dataFmt}`
                  : `↔ Riposo per Piano Incentivante del ${dataFmt}${info.programmato?" · programmato":""}`;
                return (
                  <>
                    <div style={{color:cardSubColor,fontSize:13,marginTop:3,fontWeight:700}}>
                      {etichetta}
                    </div>
                    {avviso}
                  </>
                );
              })()}

            </div>
            <button onClick={e2=>{e2.stopPropagation();
              const modCollegatoQuestoEvt2 = e.modelloId ? modelli.find(m=>m.id===e.modelloId) : null;
              const tInFallback2 = (e.tInNote??e.tIn) || modCollegatoQuestoEvt2?.inizio || "";
              const tOutFallback2 = (e.tOutNote??e.tOut) || modCollegatoQuestoEvt2?.fine || "";
              setForm({
                editId:e.id,editCid:e._cid||calId,modelloId:null,evtModelloId:e.modelloId||null,shiftId:null,label:e.label,colorOvr:e.color,
                dur:e.allDay?"allday":(e.tIn&&e.tOut&&e.tOut===calcFine6h15(e.tIn))?"fixed":(e.tIn&&e.tOut&&e.tOut===calcFine6h30(e.tIn))?"fixed30":"custom",
                tIn:tInFallback2,tOut:tOutFallback2,place:e.place||"",
                map:e.map||"",note:e.note||"",collega:e.collega||"",auto:e.auto||"",
                protPagFine:e.protPagFine||"",protRecFine:e.protRecFine||"",
                protMenoRecIn:e.protMenoRecIn||"",protMenoRecOut:e.protMenoRecOut||"",
                categoriaTurno:e.categoriaTurno||"",categoriaAppAuto:e.categoriaAppAuto||"",
                turnoVuoto:!!e.turnoVuoto, appAutoVuoto:!!e.appAutoVuoto,
                visibileAncheIn:e.visibileAncheIn||[], visibileAncheInOrig:e.visibileAncheIn||[],
              });}}
              style={{background:cardTextColor==="#ffffff"?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.35)",border:"none",borderRadius:6,
                color:cardTextColor,width:26,height:26,cursor:"pointer",fontSize:14,marginLeft:4,flexShrink:0,
                display:soloConsultazione?"none":undefined}}>✏️</button>
            <button onClick={e2=>{e2.stopPropagation();
                if(e.rotazioneId){ setShowDeleteRotEvtDialog({evt:e, dKey:dayKey, cId:e._cid||calId}); }
                else setConfermaEliminaEvento({dKey:dayKey, cId:e._cid||calId, id:e.id});
              }}
              style={{background:cardTextColor==="#ffffff"?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.35)",border:"none",borderRadius:6,
                color:cardTextColor,width:26,height:26,cursor:"pointer",fontSize:14,marginLeft:4,flexShrink:0,
                display:soloConsultazione?"none":undefined}}>×</button>
              {haDocumenti(e.id)&&<div style={{flexBasis:"100%",minWidth:0}}><DocumentiScheda T={T} eventId={e.id} colore={cardTextColor} coloreSub={cardSubColor}/></div>}
              </>
              );
            })()}
          </div>
        ))}
        {confermaEliminaEvento&&(
          <ConfermaEliminazione T={T} testo="Vuoi eliminare questo evento?"
            onConferma={()=>{
              delEvt(confermaEliminaEvento.dKey,confermaEliminaEvento.cId,confermaEliminaEvento.id); eliminaDocumentiEvento(confermaEliminaEvento.id);
              setConfermaEliminaEvento(null);
            }}
            onAnnulla={()=>setConfermaEliminaEvento(null)}/>
        )}
        {!form&&dayKey&&documentiEvento(idGiorno(dayKey)).length>0&&(
          <div style={{marginTop:8,background:T.s2,borderRadius:12,padding:6}}>
            <SezioneDocumenti T={T} accent={accent} eventId={idGiorno(dayKey)} dateKey={dayKey} prenotaId={()=>idGiorno(dayKey)} senzaAzioni/>
          </div>
        )}
        {form&&(
          <div style={{background:T.s2,borderRadius:12,padding:14,marginTop:8}}>
            {form.editId&&(
              <div onClick={()=>setForm(f=>({...f,_showModPicker:!f._showModPicker}))}
                style={{fontSize:24,color:T.text,fontWeight:900,marginBottom:12,letterSpacing:1,cursor:"pointer",
                  display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                {(form.label||"EVENTO").toUpperCase()}
                <span onClick={e=>{e.stopPropagation();setForm(f=>({...f,_apriTitoli:!f._apriTitoli}));}}
                  style={{fontSize:16,color:T.sub,cursor:"pointer",padding:"2px 6px"}}>{form._apriTitoli?"\u25B2":"\u25BC"}</span>
                {(()=>{
                  const idModelloAttuale = form.modelloId || form.evtModelloId;
                  const modSel = idModelloAttuale && modelli.find(m=>m.id===idModelloAttuale);
                  if(!modSel) return null;
                  const evH = (curEvts||[]).find(x=>x.id===form.editId);
                  return (
                    <>
                      <span style={{fontSize:14,color:T.sub,fontWeight:700}}>{(()=>{ const i=form.offIn!==undefined?form.offIn:((evH&&evH.tIn)||modSel.inizio||""); const o=form.offOut!==undefined?form.offOut:((evH&&evH.tOut)||calcFineModello(modSel)||modSel.fine||""); return (i||o) ? `${i}\u2192${o}` : (modSel.tempo==="h24" ? "00:00\u219224:00" : "orario"); })()}</span>
                      <span onClick={e=>{e.stopPropagation();setForm(f=>({...f,_apriOrario:!f._apriOrario}));}}
                        style={{fontSize:16,color:T.sub,cursor:"pointer",padding:"2px 6px"}}>{form._apriOrario?"\u25B2":"\u25BC"}</span>
                    </>
                  );
                })()}
                <span style={{fontSize:12,color:T.sub,fontWeight:700}}>{"\u270E"} cambia modello</span>
              </div>
            )}
            {form.editId&&form._apriOrario&&(()=>{
              const idm = form.modelloId || form.evtModelloId;
              const ms = idm && modelli.find(m=>m.id===idm);
              if(!ms) return null;
              const evC = (curEvts||[]).find(x=>x.id===form.editId);
              const inV = form.offIn!==undefined ? form.offIn : ((evC&&evC.tIn)||ms.inizio||(ms.tempo==="h24"?"00:00":""));
              const outV = form.offOut!==undefined ? form.offOut : ((evC&&evC.tOut)||calcFineModello(ms)||ms.fine||(ms.tempo==="h24"?"24:00":""));
              const stile = {width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                borderRadius:8,padding:"7px 8px",color:T.text,fontSize:13,outline:"none"};
              return (
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:3}}>ORARIO DEL TURNO (cambia il turno, non l'ingresso effettivo)</div>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <div style={{flex:1,minWidth:0}}>
                      <SmartTimeInput value={inV} style={stile}
                        onChange={v=>setForm(f=>({...f,offIn:v,
                          offOut: ms.tempo==="6h15"&&v ? calcFine6h15(v) : ms.tempo==="6h30"&&v ? calcFine6h30(v) : (f.offOut!==undefined ? f.offOut : outV)}))}/>
                    </div>
                    <span style={{color:T.sub,fontWeight:700}}>{"\u2192"}</span>
                    <div style={{flex:1,minWidth:0}}>
                      <SmartTimeInput consenti24 value={outV} style={stile}
                        onChange={v=>setForm(f=>({...f,offOut:v,offIn:f.offIn!==undefined?f.offIn:inV}))}/>
                    </div>
                  </div>
                </div>
              );
            })()}
            {modelli.length>0&&form.editId&&form._showModPicker&&(()=>{
              const modelliDelCal = modelliOrdinati.filter(m=>{
                if(!calId) return true;
                return modelloVisibileInCalendario(m, calId, mainCalId);
              });
              if(modelliDelCal.length===0) return null;
              return (
              <>
                <div style={{fontSize:10,color:T.sub,marginBottom:6,fontWeight:600}}>CAMBIA MODELLO TURNO</div>
                <CercaModelli T={T}>{(filtra,cercando)=>{
                const modelliFiltrati = filtra(modelliDelCal);
                if(modelliFiltrati.length===0) return <NessunModello T={T}/>;
                return (
                <>
                <ElencoModelliTendine chiave="evento_cambia" modelli={modelliFiltrati} cercando={cercando}
                  stileContenitore={{display:"flex",gap:6,flexWrap:"wrap",padding:6}} renderRiga={(m)=>{
                    const c=m.coloreCustom||colByTime(m.inizio);
                    return (
                      <button key={m.id}
                        onClick={()=>setForm(f=>({...f,modelloId:m.id,shiftId:null,label:m.label||m.titolo,colorOvr:null,
                          dur:m.tempo==="h24"?"allday":m.tempo==="6h15"?"fixed":m.tempo==="6h30"?"fixed30":"custom",
                          tIn:m.inizio||"",
                          tOut:calcFineModello(m)||m.fine||"",
                          protPagFine:"",protRecFine:"",protMenoRecIn:"",protMenoRecOut:"",
                          _showModPicker:false}))}
                        style={{background:form.modelloId===m.id?c:T.surface,
                          border:`2px solid ${form.modelloId===m.id?c:T.border}`,
                          borderRadius:10,padding:"6px 10px",cursor:"pointer",
                          color:form.modelloId===m.id?"#fff":T.sub,fontSize:11,fontWeight:700,
                          display:"flex",alignItems:"center",gap:5}}>
                        <div style={{width:8,height:8,borderRadius:"50%",background:c}}/>
                        {m.label||m.titolo}
                        {m.tempo!=="h24"&&m.inizio&&(
                          <span style={{opacity:0.75,fontWeight:600}}>{m.inizio}→{calcFineModello(m)||m.fine||""}</span>
                        )}
                      </button>
                    );
                  }}/>
                </>
                );
                }}</CercaModelli>
              </>
              );
            })()}
            {!form.modelloId&&!form.editId&&(
              <div style={{fontSize:10,color:T.sub,fontWeight:900,marginBottom:12,letterSpacing:1}}>NUOVO EVENTO</div>
            )}
            {modelli.length>0&&!form.editId&&(()=>{
              const modelliDelCal = modelliOrdinati.filter(m=>{
                if(!calId) return true;
                return modelloVisibileInCalendario(m, calId, mainCalId);
              });
              if(modelliDelCal.length===0) return null;
              return (
              <>
                {!form.modelloId&&<div style={{fontSize:10,color:T.sub,marginBottom:6,fontWeight:600}}>MODELLO TURNO</div>}
                <CercaModelli T={T} stile={form.modelloId?{display:"none"}:null}>{(filtra,cercando)=>{
                const modelliFiltrati = form.modelloId ? modelliDelCal.filter(m=>m.id===form.modelloId) : filtra(modelliDelCal);
                return (
                <>
                {(()=>{
                const pillolaModello=(m)=>{
                    const c=m.coloreCustom||colByTime(m.inizio);
                    return (
                      <button key={m.id}
                        onClick={()=>setForm(f=>({...f,modelloId:m.id,shiftId:null,label:m.label||m.titolo,colorOvr:null,
                          dur:m.tempo==="h24"?"allday":m.tempo==="6h15"?"fixed":m.tempo==="6h30"?"fixed30":"custom",
                          tIn:m.inizio||"",
                          tOut:calcFineModello(m)||m.fine||""}))}
                        style={{background:form.modelloId===m.id?c:T.surface,
                          border:`2px solid ${form.modelloId===m.id?c:T.border}`,
                          borderRadius:10,padding:"6px 10px",cursor:"pointer",
                          color:form.modelloId===m.id?"#fff":T.sub,fontSize:11,fontWeight:700,
                          display:"flex",alignItems:"center",gap:5}}>
                        <div style={{width:8,height:8,borderRadius:"50%",background:c}}/>
                        {m.label||m.titolo}
                        {m.tempo!=="h24"&&m.inizio&&(
                          <span style={{opacity:0.75,fontWeight:600}}>{m.inizio}→{calcFineModello(m)||m.fine||""}</span>
                        )}
                      </button>
                    );
                };
                if(form.modelloId) return <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>{modelliFiltrati.map(pillolaModello)}</div>;
                return (<>
                  {modelliFiltrati.length===0&&<div style={{width:"100%",fontSize:12,fontWeight:700,color:T.sub,padding:"6px 2px"}}>Nessun modello</div>}
                  <ElencoModelliTendine chiave="evento_libero" modelli={modelliFiltrati} cercando={cercando}
                    stileContenitore={{display:"flex",gap:6,flexWrap:"wrap",padding:6}} renderRiga={pillolaModello}/>
                  <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
                  {!form.modelloId&&(
                    <button onClick={()=>setForm(f=>({...f,modelloId:null}))}
                      style={{background:!form.modelloId?accent:T.surface,
                        border:`2px solid ${!form.modelloId?accent:T.border}`,
                        borderRadius:10,padding:"6px 10px",cursor:"pointer",
                        color:!form.modelloId?"#fff":T.sub,fontSize:11,fontWeight:700}}>
                      Libero
                    </button>
                  )}
                  </div>
                </>);
                })()}
                </>
                );
                }}</CercaModelli>
              </>
              );
            })()}
            {(activeCal?.shifts||[]).length>0&&!form.modelloId&&!form.editId&&(
              <>
                <div style={{fontSize:10,color:T.sub,marginBottom:6,fontWeight:600}}>TURNO CALENDARIO</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,marginBottom:12}}>
                  {activeCal.shifts.map(s=>(
                    <button key={s.id}
                      onClick={()=>setForm(f=>({...f,shiftId:s.id,label:s.label,colorOvr:null}))}
                      style={{background:form.shiftId===s.id?s.color:T.surface,
                        border:`2px solid ${form.shiftId===s.id?s.color:T.border}`,
                        borderRadius:10,padding:"8px 4px",cursor:"pointer",
                        color:form.shiftId===s.id?"#fff":T.sub,fontSize:11,fontWeight:700}}>
                      <div style={{width:10,height:10,borderRadius:"50%",background:s.color,margin:"0 auto 4px"}}/>
                      {s.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!form.shiftId && (!form.editId || form._apriTitoli) && (
              <div style={{marginBottom:10}}>
                <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:3}}>TITOLO VISUALIZZATO (LABEL)</div>
                <AutocompleteInput value={form.label||""} onChange={e=>{
                    const fix=preparaFixCursore(e);
                    setForm(f=>({...f,label:e.target.value.toUpperCase()}));
                    fix();
                  }}
                  suggestions={autocompleteValori.titolo}
                  onRemoveSuggestion={s=>rimuoviValoreAutocomplete("titolo", s)}
                  placeholder="NOME / TITOLO VISUALIZZATO..."
                  style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                    borderRadius:8,padding:"9px 10px",color:T.text,fontSize:13,
                    boxSizing:"border-box",outline:"none",textTransform:"uppercase"}}/>
              </div>
            )}
            {(form.modelloId || form.evtModelloId) && (!form.editId || form._apriTitoli) && (
              <div style={{marginBottom:10}}>
                <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:3}}>NOME DEL MODELLO (TITOLO)</div>
                <AutocompleteInput value={form.modelloTitolo !== undefined ? form.modelloTitolo : ((modelli.find(m=>m.id===(form.modelloId||form.evtModelloId))?.titolo)||"")} onChange={e=>{
                    const fix=preparaFixCursore(e);
                    setForm(f=>({...f,modelloTitolo:e.target.value.toUpperCase()}));
                    fix();
                  }}
                  suggestions={autocompleteValori.titolo}
                  onRemoveSuggestion={s=>rimuoviValoreAutocomplete("titolo", s)}
                  placeholder="NOME DEL MODELLO..."
                  style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                    borderRadius:8,padding:"9px 10px",color:T.text,fontSize:13,
                    boxSizing:"border-box",outline:"none",textTransform:"uppercase"}}/>
              </div>
            )}
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
              <span style={{fontSize:14,color:T.sub,fontWeight:700}}>COLORE</span>
              <div style={{position:"relative"}}>
                {(()=>{
                  const modCollegatoSelf = (form.modelloId || form.evtModelloId) ? modelli.find(m=>m.id===(form.modelloId||form.evtModelloId)) : null;
                  const coloreCorrenteForm = form.colorOvr || modCollegatoSelf?.coloreCustom || modCollegatoSelf?.colore || (form.shiftId?activeCal?.shifts?.find(s=>s.id===form.shiftId)?.color:activeCal?.color) || "#94a3b8";
                  return (
                    <>
                      <div style={{width:22,height:22,borderRadius:"50%",cursor:"pointer",
                        background:coloreCorrenteForm,
                        border:`2px solid ${T.border}`}}
                        onClick={e=>{e.stopPropagation();setPal(pal==="ec"?null:"ec");}}/>
                      {pal==="ec"&&<ColorPickerModal T={T}
                        cur={coloreCorrenteForm}
                        title="Colore evento"
                        onPick={(p, nome)=>{
                          setForm(f=>({...f,colorOvr:p}));
                          if(nome) ensureColoreRegistrato(p, nome);
                        }}
                        onClose={()=>setPal(null)}
                        coloriUsati={coloriUsatiTutti()}
                        onRiordinaUsati={riordinaColoriUsati}
                        getNomeColore={p=>nomeDelColore(p,{fasceAutomatiche,coloriExtra})}/>}
                    </>
                  );
                })()}
              </div>
              {form.colorOvr&&(
                <button onClick={()=>setForm(f=>({...f,colorOvr:null}))}
                  style={{background:"none",border:"none",color:T.sub,fontSize:13,fontWeight:700,cursor:"pointer"}}>
                  ↩ {nomeDelColore(form.colorOvr,{fasceAutomatiche,coloriExtra})}
                </button>
              )}
            </div>
            <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:6}}>DURATA</div>
            <div style={{display:"flex",gap:4,marginBottom:10}}>
              {[["allday","H24"],["fixed","6h 15m"],["fixed30","6h 30m"],["custom","PERSONALIZZATO"]].map(([v,l])=>(
                <button key={v} onClick={()=>setForm(f=>({...f,dur:v,offOut:(v==="fixed"&&(f.offIn!==undefined?f.offIn:f.tIn))?calcFine6h15(f.offIn!==undefined?f.offIn:f.tIn):(v==="fixed30"&&(f.offIn!==undefined?f.offIn:f.tIn))?calcFine6h30(f.offIn!==undefined?f.offIn:f.tIn):f.offOut,tOut:(v==="fixed"&&f.tIn)?calcFine6h15(f.tIn):(v==="fixed30"&&f.tIn)?calcFine6h30(f.tIn):f.tOut}))}
                  style={{flex:1,padding:"7px 1px",borderRadius:8,cursor:"pointer",fontSize:11,fontWeight:700,
                    background:form.dur===v?accent:T.surface,
                    color:form.dur===v?"#fff":T.sub,
                    border:`1.5px solid ${form.dur===v?accent:T.border}`}}>{l}</button>
              ))}
            </div>
            {form.dur!=="allday"&&(
  <div style={{marginBottom:10}}>
    <div style={{display:"flex",gap:8,marginBottom:8,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 0",minWidth:0}}>
        <div style={{fontSize:9,color:T.sub,marginBottom:3,minHeight:22,lineHeight:1.3}}>
          {form.modelloId ? "INGRESSO (promemoria, non modifica il modello)" : "INGRESSO"}
        </div>
        <SmartTimeInput value={form.tIn||""} onChange={v=>setForm(f=>({...f,tIn:v,
          tOut: f.dur==="fixed"&&v ? calcFine6h15(v) : f.dur==="fixed30"&&v ? calcFine6h30(v) : ""}))}
          style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
            borderRadius:8,padding:"7px 8px",color:T.text,fontSize:13,outline:"none"}}/>
      </div>
      {form.dur==="custom"&&(
        <div style={{flex:"1 1 0",minWidth:0}}>
          <div style={{fontSize:9,color:T.sub,marginBottom:3,minHeight:22,lineHeight:1.3}}>USCITA</div>
          <SmartTimeInput consenti24 value={form.tOut||""} onChange={v=>setForm(f=>({...f,tOut:v}))}
            style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 8px",color:T.text,fontSize:13,outline:"none"}}/>
        </div>
      )}
      {form.dur==="fixed"&&form.tIn&&(
        <div style={{flex:"1 1 0",minWidth:0}}>
          <div style={{fontSize:9,color:T.sub,marginBottom:3,minHeight:22,lineHeight:1.3}}>{form.modelloId ? "USCITA (promemoria)" : "USCITA (modif.)"}</div>
          <SmartTimeInput value={form.tOut||calcFine6h15(form.tIn)} onChange={v=>setForm(f=>({...f,tOut:v}))}
            style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 8px",color:T.text,fontSize:13,outline:"none"}}/>
        </div>
      )}
      {form.dur==="fixed30"&&form.tIn&&(
        <div style={{flex:"1 1 0",minWidth:0}}>
          <div style={{fontSize:9,color:T.sub,marginBottom:3,minHeight:22,lineHeight:1.3}}>USCITA (modif.)</div>
          <SmartTimeInput value={form.tOut||calcFine6h30(form.tIn)} onChange={v=>setForm(f=>({...f,tOut:v}))}
            style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
              borderRadius:8,padding:"7px 8px",color:T.text,fontSize:13,outline:"none"}}/>
        </div>
      )}
    </div>
    {(()=>{
      const tBase = form.tOut||calcFine6h15(form.tIn)||"";
      function calcDur(oraFine){
        const m1=oraInMinuti(tBase), m2=oraInMinuti(oraFine);
        if(m1===null||m2===null) return "";
        let d=m2-m1;
        if(d<0) d+=24*60;
        return d>0?Math.floor(d/60)+"h"+(d%60>0?" "+d%60+"m":""):"";
      }
      // Se l'evento in modifica Ã¨ esso stesso un evento di protrazione
      // (creato a partire dai campi PROTRAZIONE A PAGAMENTO/RECUPERO di un
      // turno base), non ha senso mostrargli di nuovo quegli stessi campi:
      // qui mostriamo solo la durata effettiva (ingresso/uscita di questo
      // evento), che Ã¨ l'unica informazione rilevante per lui.
      // Recupero compensativo intera giornata: nessun orario, scala 6h15 dal credito delle protrazioni a recupero.
      if(form.editId && eRecuperoGiornata && eRecuperoGiornata(form.evtModelloId)){
        const { perEvento } = computeStornoRecupero();
        const info = perEvento[form.editId];
        const fmtMin = m=> m<=0 ? "0m" : Math.floor(m/60)+"h"+(m%60>0?" "+(m%60)+"m":"");
        const fmtData = k=>{ const [y,mm,d]=k.split("-"); return `${d}/${mm}/${y}`; };
        return (
          <div style={{marginBottom:4}}>
            <div style={{width:"100%",padding:"5px 8px",borderRadius:8,fontSize:9,fontWeight:800,textAlign:"center",background:"#dc2626",color:"#fff",marginBottom:4}}>
              RECUPERO INTERA GIORNATA · SCALA 6h 15m DALLA PROTRAZIONE A RECUPERO
            </div>
            <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px 10px"}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:(info&&info.storni.length>0)?6:0}}>
                <span style={{fontSize:11,color:T.sub,fontWeight:700}}>Non coperto</span>
                <span style={{fontSize:12,fontWeight:900,color:(info&&info.minutiResidui>0)?"#dc2626":T.sub}}>{fmtMin(info?info.minutiResidui:375)}</span>
              </div>
              {info && info.storni.length>0 && (
                <div>
                  <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:4}}>Scalato da</div>
                  <div style={{display:"flex",flexDirection:"column",gap:3}}>
                    {info.storni.map((s,i)=>(
                      <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:11}}>
                        <span style={{color:T.text,fontWeight:600}}>{fmtData(s.dateKey)}</span>
                        <span style={{color:"#dc2626",fontWeight:800}}>{fmtMin(s.minuti)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      }
      const tipoQuestoEvento = form.editId ? tipoModelloProtrazione(form.evtModelloId) : null;
      if(tipoQuestoEvento){
        const m1=oraInMinuti(form.tIn), m2=oraInMinuti(form.tOut);
        let durataEvento = "";
        if(m1!==null&&m2!==null){
          let d=m2-m1; if(d<0) d+=24*60;
          durataEvento = d>0?Math.floor(d/60)+"h"+(d%60>0?" "+d%60+"m":""):"";
        }
        const colore = tipoQuestoEvento==="recupero" ? "#64748b" : tipoQuestoEvento==="meno_recupero" ? "#dc2626" : "#8b5cf6";
        const etichetta = tipoQuestoEvento==="recupero" ? "PROTRAZIONE A RECUPERO" : tipoQuestoEvento==="meno_recupero" ? "-PROTRAZIONE A RECUPERO" : "PROTRAZIONE A PAGAMENTO";

        // Sezione storni: solo per RECUPERO e MENO_RECUPERO (il PAGAMENTO
        // non entra nel meccanismo di credito/consumo). Ricalcolo dinamico
        // ogni volta che il form Ã¨ aperto, cosÃ¬ riflette sempre lo stato
        // corrente del calendario.
        let sezioneStorni = null;
        if((tipoQuestoEvento==="recupero" || tipoQuestoEvento==="meno_recupero") && form.editId){
          const { perEvento } = computeStornoRecupero();
          const info = perEvento[form.editId];
          function fmtData(dateKey){
            const [y,mm,d] = dateKey.split("-");
            return `${d}/${mm}/${y}`;
          }
          function fmtMin(m){
            if(m<=0) return "0m";
            return Math.floor(m/60)+"h"+(m%60>0?" "+(m%60)+"m":"");
          }
          if(info){
            const etichettaResiduo = tipoQuestoEvento==="recupero" ? "Credito residuo" : "Non coperto";
            const etichettaLista = tipoQuestoEvento==="recupero" ? "Usato da" : "Coperto da";
            sezioneStorni = (
              <div style={{marginTop:6,background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px 10px"}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:info.storni.length>0?6:0}}>
                  <span style={{fontSize:11,color:T.sub,fontWeight:700}}>{etichettaResiduo}</span>
                  <span style={{fontSize:12,fontWeight:900,
                    color:info.minutiResidui>0?(tipoQuestoEvento==="recupero"?"#16a34a":"#dc2626"):T.sub}}>
                    {fmtMin(info.minutiResidui)}
                  </span>
                </div>
                {info.storni.length>0 && (
                  <div>
                    <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:4}}>{etichettaLista}</div>
                    <div style={{display:"flex",flexDirection:"column",gap:3}}>
                      {info.storni.map((s,i)=>(
                        <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:11}}>
                          <span style={{color:T.text,fontWeight:600}}>{fmtData(s.dateKey)}</span>
                          <span style={{color:colore,fontWeight:800}}>{fmtMin(s.minuti)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          }
        }

        return (
          <div style={{marginBottom:4}}>
            <div style={{width:"100%",padding:"5px 8px",borderRadius:8,
              fontSize:9,fontWeight:800,textAlign:"center",
              background:colore,color:"#fff",marginBottom:4}}>
              {etichetta}
            </div>
            <div style={{background:T.surface,border:`1.5px solid ${colore}`,borderRadius:8,
              padding:"8px 8px",textAlign:"center"}}>
              <div style={{fontSize:16,fontWeight:900,color:colore}}>{durataEvento||"—"}</div>
            </div>
            {sezioneStorni}
          </div>
        );
      }
      const durPag = calcDur(form.protPagFine||"");
      const durRec = calcDur(form.protRecFine||"");
      // -PROTRAZIONE A RECUPERO: consumo del credito, calcolato come
      // ritardo in entrata (Entrata effettiva dopo l'ingresso previsto)
      // + anticipo in uscita (Uscita effettiva prima dell'uscita prevista),
      // esattamente come in sincronizzaEventiProtrazione. Mostro la durata
      // totale risultante come riscontro visivo.
      function calcMinMenoRec(){
        const tInBase = form.tIn||"", tOutBase = form.tOut||calcFine6h15(form.tIn)||calcFine6h30(form.tIn)||"";
        const mIn1=oraInMinuti(tInBase), mIn2=oraInMinuti(form.protMenoRecIn||"");
        const mOut1=oraInMinuti(tOutBase), mOut2=oraInMinuti(form.protMenoRecOut||"");
        let ritardoEntrata=0, anticipoUscita=0;
        if(mIn1!==null&&mIn2!==null){ let d=mIn2-mIn1; if(d<0) d+=24*60; ritardoEntrata=Math.max(0,d); }
        if(mOut1!==null&&mOut2!==null){ let d=mOut1-mOut2; if(d<0) d+=24*60; anticipoUscita=Math.max(0,d); }
        return ritardoEntrata+anticipoUscita;
      }
      const minMenoRec = calcMinMenoRec();
      const minInHHMM = (m)=>{ m=((m%1440)+1440)%1440; return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"); };
      // Due coppie di campi: Entrata effettiva (orario + ore:minuti in meno) e Uscita effettiva
      // (orario + ore:minuti in meno). Si compila l'uno o l'altro e l'altro si ricalcola:
      // minuti in meno in entrata = ritardo rispetto all'ingresso previsto,
      // minuti in meno in uscita = anticipo rispetto all'uscita prevista.
      const mInBase = oraInMinuti(form.tIn||"");
      const mOutBase = oraInMinuti(form.tOut||calcFine6h15(form.tIn)||calcFine6h30(form.tIn)||"");
      const _mIn2 = oraInMinuti(form.protMenoRecIn||""), _mOut2 = oraInMinuti(form.protMenoRecOut||"");
      let ritMenoRec = 0, antMenoRec = 0;
      if(mInBase!==null && _mIn2!==null){ let d=_mIn2-mInBase; if(d<0) d+=24*60; ritMenoRec=d; }
      if(mOutBase!==null && _mOut2!==null){ let d=mOutBase-_mOut2; if(d<0) d+=24*60; antMenoRec=d; }
      const fmtMenoRec = (m)=> m>0 ? minInHHMM(m) : "";
      function impostaMinutiEntrata(v){
        if(!/^\d{2}:\d{2}$/.test(v||"") || mInBase===null) return;
        const m = oraInMinuti(v); if(m===null) return;
        setForm(f=>({...f,protMenoRecIn: m>0 ? minInHHMM(mInBase+m) : ""}));
      }
      function impostaMinutiUscita(v){
        if(!/^\d{2}:\d{2}$/.test(v||"") || mOutBase===null) return;
        const m = oraInMinuti(v); if(m===null) return;
        setForm(f=>({...f,protMenoRecOut: m>0 ? minInHHMM(mOutBase-m) : ""}));
      }
      const stMenoRec = {width:"100%",background:T.surface,border:"1.5px solid #dc2626",borderRadius:8,
        padding:"5px 4px",color:T.text,fontSize:12,outline:"none",boxSizing:"border-box",textAlign:"center"};
      // Da quali giorni viene scalato il consumo: credito delle PROTRAZIONI A RECUPERO,
      // dal giorno piu' vecchio (FIFO). Se non basta, resta "non scalato" (in rosso).
      const sezioneScalo = (()=>{
        if(!(minMenoRec>0)) return null;
        const fmtMin = (m)=> m<=0 ? "0m" : Math.floor(m/60)+"h"+(m%60>0?" "+(m%60)+"m":"");
        const fmtData = (k)=>{ const [y,mm,d]=k.split("-"); return `${d}/${mm}/${y}`; };
        const { perEvento } = computeStornoRecupero();
        const idFigli = form.editId ? ["entrata","uscita"].map(s=>`protrazione_di_${form.editId}_meno_recupero_${s}`) : [];
        const figli = (curEvts||[]).filter(e=>idFigli.includes(e.importId)).map(e=>e.id);
        const perData = {};
        for(const [dk,calMap] of Object.entries(store.events||{})){
          for(const evs of Object.values(calMap||{})){
            for(const e of (evs||[])){
              const info = perEvento[e.id];
              if(!info || info.tipo!=="recupero") continue;
              // il consumo gia' fatto da QUESTO evento torna disponibile (si ricalcola)
              const mio = info.storni.filter(s=>figli.includes(s.altroEventId)).reduce((a,s)=>a+s.minuti,0);
              const disp = info.minutiResidui + mio;
              if(disp>0) perData[dk] = (perData[dk]||0) + disp;
            }
          }
        }
        let resto = minMenoRec; const righe = [];
        for(const dk of Object.keys(perData).sort()){
          if(resto<=0) break;
          const preso = Math.min(resto, perData[dk]);
          righe.push({dk, preso}); resto -= preso;
        }
        return (
          <div style={{marginTop:6,background:T.surface,border:"1px solid "+(resto>0?"#dc2626":T.border),borderRadius:8,padding:"8px 10px"}}>
            {righe.length>0&&(
              <>
                <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:4}}>SCALATO DA</div>
                {righe.map(r=>(
                  <div key={r.dk} style={{display:"flex",justifyContent:"space-between",fontSize:12}}>
                    <span style={{color:T.text,fontWeight:600}}>{fmtData(r.dk)}</span>
                    <span style={{color:"#dc2626",fontWeight:800}}>-{fmtMin(r.preso)}</span>
                  </div>
                ))}
              </>
            )}
            {resto>0&&(
              <div style={{fontSize:12,fontWeight:800,color:"#dc2626",marginTop:righe.length>0?6:0}}>
                {righe.length>0 ? `Non scalato: ${fmtMin(resto)}` : "Non scalato"}
                {" \u2014 credito insufficiente (ore non caricate o a debito)"}
              </div>
            )}
          </div>
        );
      })();
      return (
        <>
        <div style={{display:"flex",gap:8}}>
          <div style={{flex:1}}>
            <div style={{width:"100%",padding:"5px 8px",borderRadius:8,
              fontSize:9,fontWeight:800,textAlign:"center",
              background:"#8b5cf6",color:"#fff",marginBottom:4}}>
              PROTRAZIONE A PAGAMENTO
            </div>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <SmartTimeInput value={form.protPagFine||""} onChange={v=>setForm(f=>({...f,protPagFine:v}))}
                style={{width:64,background:T.surface,border:`1.5px solid #8b5cf6`,
                  borderRadius:8,padding:"5px 6px",color:T.text,fontSize:12,outline:"none"}}/>
              <div style={{background:T.surface,border:"1.5px solid #8b5cf6",borderRadius:8,
                padding:"5px 8px",flex:1,textAlign:"center"}}>
                <div style={{fontSize:12,fontWeight:900,color:"#8b5cf6"}}>{durPag||"—"}</div>
              </div>
            </div>
          </div>
          <div style={{flex:1}}>
            <div style={{width:"100%",padding:"5px 8px",borderRadius:8,
              fontSize:9,fontWeight:800,textAlign:"center",
              background:"#64748b",color:"#fff",marginBottom:4}}>
              PROTRAZIONE A RECUPERO
            </div>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <SmartTimeInput value={form.protRecFine||""} onChange={v=>setForm(f=>({...f,protRecFine:v}))}
                style={{width:64,background:T.surface,border:`1.5px solid #64748b`,
                  borderRadius:8,padding:"5px 6px",color:T.text,fontSize:12,outline:"none"}}/>
                <div style={{background:T.surface,border:"1.5px solid #64748b",borderRadius:8,
                  padding:"5px 8px",flex:1,textAlign:"center"}}>
                  <div style={{fontSize:12,fontWeight:900,color:"#64748b"}}>{durRec||"—"}</div>
                </div>
            </div>
          </div>
        </div>
        <div style={{marginTop:8}}>
          <div style={{width:"100%",padding:"5px 8px",borderRadius:8,
            fontSize:9,fontWeight:800,textAlign:"center",
            background:"#dc2626",color:"#fff",marginBottom:4}}>
            -PROTRAZIONE A RECUPERO
          </div>
          <div style={{display:"flex",gap:8,alignItems:"flex-start"}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:9,color:T.sub,marginBottom:3}}>Entrata effettiva</div>
              <div style={{display:"flex",gap:4}}>
                <div style={{flex:1,minWidth:0}}>
                  <SmartTimeInput value={form.protMenoRecIn||""} onChange={v=>setForm(f=>({...f,protMenoRecIn:v}))} style={stMenoRec}/>
                  <div style={{fontSize:8,color:T.sub,marginTop:2,textAlign:"center"}}>orario</div>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <SmartTimeInput value={fmtMenoRec(ritMenoRec)} onChange={impostaMinutiEntrata} style={{...stMenoRec,fontWeight:900,color:"#dc2626"}}/>
                  <div style={{fontSize:8,color:T.sub,marginTop:2,textAlign:"center"}}>in meno (HH:MM)</div>
                </div>
              </div>
            </div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:9,color:T.sub,marginBottom:3}}>Uscita effettiva</div>
              <div style={{display:"flex",gap:4}}>
                <div style={{flex:1,minWidth:0}}>
                  <SmartTimeInput value={form.protMenoRecOut||""} onChange={v=>setForm(f=>({...f,protMenoRecOut:v}))} style={stMenoRec}/>
                  <div style={{fontSize:8,color:T.sub,marginTop:2,textAlign:"center"}}>orario</div>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <SmartTimeInput value={fmtMenoRec(antMenoRec)} onChange={impostaMinutiUscita} style={{...stMenoRec,fontWeight:900,color:"#dc2626"}}/>
                  <div style={{fontSize:8,color:T.sub,marginTop:2,textAlign:"center"}}>in meno (HH:MM)</div>
                </div>
              </div>
            </div>
          </div>
          {sezioneScalo}
        </div>
        </>
      );
    })()}
  </div>
)}

{(()=>{
  // CATEGORIA REPORT per il SINGOLO EVENTO: tendina ANNIDATA a 3 livelli.
  //  Livello 1: freccia accanto al titolo "CATEGORIA REPORT (per questo
  //             evento)" mostra/nasconde l'intera lista dei report.
  //  Livello 2: ogni riga-report (come già prima) si apre per mostrare
  //             Incluso/Escluso + eventuale "Applica a".
  //  Livello 3: se il report ha sottomenu liberi con gruppi (es. Piano
  //             Incentivante -> "1 turno"/"2 turni"), un'ulteriore freccia
  //             dentro la riga espande la scelta del gruppo specifico.
  // L'override "solo questo evento" è salvato su form.reportOverrides =
  // { [reportId]: { stato:"incluso"|"escluso", sottomenu:{[smId]:gruppoKey} } };
  // "tutti gli eventi" applica la stessa scelta al modello (per i futuri
  // eventi) E, retroattivamente, a tutti gli eventi esistenti con stesso
  // nome+orario di questo (match richiesto esplicitamente).
  const modelloIdCorrente = form.modelloId || form.evtModelloId || null;
  if(modelloIdCorrente && tipoModelloProtrazione(modelloIdCorrente)) return null;
  const modelloCorrente = modelloIdCorrente ? (modelli.find(m=>m.id===modelloIdCorrente)||null) : null;
  if(!activeReports || activeReports.length===0) return null;

  const reportOverrides = form.reportOverrides || {};

  function statoInclusioneModello(r){
    const cfg = getConteggioConfig(r.id, r.type);
    if(!modelloCorrente) return r.type!=="turnazione" && (cfg.modelliInclusi||[]).length===0;
    if(r.type==="turnazione"){
      const esclusi = cfg.modelliEsclusi||[];
      const aggiunti = cfg.modelliAggiunti||[];
      const isDefault = isModelloTurnazioneDefault(modelloCorrente);
      return (isDefault && !esclusi.includes(modelloCorrente.id)) || aggiunti.includes(modelloCorrente.id);
    }
    const whitelist = cfg.modelliInclusi||[];
    return whitelist.length===0 || whitelist.includes(modelloCorrente.id);
  }

  function setOverrideStato(reportId, valore){
    // valore: "incluso" | "escluso" | null (torna al comportamento del modello)
    setForm(f=>{
      const attuale = (f.reportOverrides||{})[reportId] || {};
      const next = {...(f.reportOverrides||{})};
      if(valore) next[reportId] = {...attuale, stato:valore};
      else {
        const senzaStato = {...attuale}; delete senzaStato.stato;
        if(Object.keys(senzaStato).length===0 || (senzaStato.sottomenu && Object.keys(senzaStato.sottomenu).length===0)) delete next[reportId];
        else next[reportId] = senzaStato;
      }
      return {...f, reportOverrides:next};
    });
  }

  function setOverrideSottomenu(reportId, smId, gruppoKey){
    // gruppoKey: chiave del gruppo scelto, o null per tornare all'automatico
    setForm(f=>{
      const attuale = (f.reportOverrides||{})[reportId] || {};
      const sottomenuAttuale = {...(attuale.sottomenu||{})};
      if(gruppoKey) sottomenuAttuale[smId]=gruppoKey; else delete sottomenuAttuale[smId];
      const next = {...(f.reportOverrides||{})};
      const nuovoOverride = {...attuale, sottomenu:sottomenuAttuale};
      if(!nuovoOverride.stato && Object.keys(sottomenuAttuale).length===0) delete next[reportId];
      else next[reportId] = nuovoOverride;
      return {...f, reportOverrides:next};
    });
  }

  function applicaConfigModello(reportId, override){
    // Aggiorna la configurazione del MODELLO (vale per i futuri eventi). Senza modello non c'è nulla da aggiornare.
    if(!modelloCorrente) return;
    const r = activeReports.find(rr=>rr.id===reportId);
    if(!r) return;
    const cfg = getConteggioConfig(r.id, r.type);
    const valore = override?.stato||"";
    const incluso = valore==="incluso";
    if(valore){
      if(r.type==="turnazione"){
        const esclusi = cfg.modelliEsclusi||[];
        const aggiunti = cfg.modelliAggiunti||[];
        const isDefault = isModelloTurnazioneDefault(modelloCorrente);
        if(incluso){
          if(isDefault) updateConteggioConfig(r.id, {...cfg, modelliEsclusi: esclusi.filter(id=>id!==modelloCorrente.id)});
          else updateConteggioConfig(r.id, {...cfg, modelliAggiunti:[...new Set([...aggiunti, modelloCorrente.id])]});
        } else {
          if(isDefault) updateConteggioConfig(r.id, {...cfg, modelliEsclusi:[...new Set([...esclusi, modelloCorrente.id])]});
          else updateConteggioConfig(r.id, {...cfg, modelliAggiunti: aggiunti.filter(id=>id!==modelloCorrente.id)});
        }
      } else {
        const whitelist = (cfg.modelliInclusi||[]).filter(id=>id!=="__nessuno__");
        const eraNessuno = (cfg.modelliInclusi||[]).includes("__nessuno__");
        if(incluso){
          const nuova = (whitelist.length===0 && !eraNessuno)
            ? modelli.filter(mm=>mm.id!==modelloCorrente.id).map(mm=>mm.id)
            : whitelist.filter(id=>id!==modelloCorrente.id);
          updateConteggioConfig(r.id, {...cfg, modelliInclusi: nuova.length===0 ? ["__nessuno__"] : nuova});
        } else {
          updateConteggioConfig(r.id, {...cfg, modelliInclusi:[...new Set([...whitelist, modelloCorrente.id])]});
        }
      }
    }
    // Sottomenu: ogni assegnazione scelta va scritta su cfg.sottomenu[i].assegnazioni[modelloId]
    if(override?.sottomenu && Object.keys(override.sottomenu).length>0){
      const nuoviSottomenu = (cfg.sottomenu||[]).map(sm=>{
        const gruppoScelto = override.sottomenu[sm.id];
        if(!gruppoScelto) return sm;
        if(gruppoScelto==="__nessuno__"){ const as={...(sm.assegnazioni||{})}; delete as[modelloCorrente.id]; return {...sm, assegnazioni:as}; }
        return {...sm, assegnazioni:{...(sm.assegnazioni||{}), [modelloCorrente.id]:gruppoScelto}};
      });
      updateConteggioConfig(r.id, {...cfg, sottomenu:nuoviSottomenu});
    }
  }

  applicaScelteSalvataggioRef.current = ()=>{
    // Al Salva: per i report con "Tutti gli eventi" scelto, applica in UN solo passaggio (modello + eventi con stesso nome+orario).
    const sc = form.applicaReport || {};
    const ovAll = form.reportOverrides || {};
    const turnoAttivo = !!(form.categoriaTurno||form.categoriaAppAuto||form.turnoVuoto||form.appAutoVuoto);
    const tutti = activeReports.filter(rr=>sc[rr.id]==="tutti" && (ovAll[rr.id] || (rr.type==="turnazione" && turnoAttivo)));
    // Gruppi dei sottomenu: sono SEMPRE del modello (nome+orario), mai del singolo evento.
    // La scelta fatta qui va sul modello e si toglie dagli eventi: vale l'ultima modifica, ovunque sia fatta.
    const soloGruppi = modelloCorrente ? activeReports.filter(rr=>!tutti.includes(rr) && Object.keys(ovAll[rr.id]?.sottomenu||{}).length>0) : [];
    if(soloGruppi.length>0){
      soloGruppi.forEach(rr=>applicaConfigModello(rr.id, {sottomenu: ovAll[rr.id].sottomenu}));
      const togliGruppi = (ev)=>{
        const next = {...(ev.reportOverrides||{})};
        soloGruppi.forEach(rr=>{ const o = next[rr.id]; if(!o) return; const {sottomenu:_s, ...resto} = o; if(Object.keys(resto).length>0) next[rr.id]=resto; else delete next[rr.id]; });
        return { reportOverrides: next };
      };
      applicaReportOverrideATuttiGliEventi(form.label||"", form.tIn||"", form.tOut||"", togliGruppi,
        (nuovo)=>({ report_overrides: Object.keys(nuovo.reportOverrides||{}).length>0 ? nuovo.reportOverrides : null }));
      setForm(f=>{
        const ro = {...(f.reportOverrides||{})};
        soloGruppi.forEach(rr=>{ const o = ro[rr.id]; if(!o) return; const {sottomenu:_s, ...resto} = o; if(Object.keys(resto).length>0) ro[rr.id]=resto; else delete ro[rr.id]; });
        return {...f, reportOverrides:ro};
      });
    }
    if(tutti.length===0){ setForm(f=>({...f, applicaReport:{}})); return; }
    tutti.forEach(rr=>{ if(ovAll[rr.id]) applicaConfigModello(rr.id, ovAll[rr.id]); });
    const turnoTutti = tutti.some(rr=>rr.type==="turnazione") && turnoAttivo;
    const patchTurnoLocale = {
      categoriaTurno: form.categoriaTurno||"", categoriaAppAuto: form.categoriaAppAuto||"",
      turnoVuoto: !!form.turnoVuoto, appAutoVuoto: !!form.appAutoVuoto,
    };
    const patchTurnoDb = {
      categoria_turno: form.categoriaTurno||null, categoria_app_auto: form.categoriaAppAuto||null,
      categoria_turno_vuoto: !!form.turnoVuoto, categoria_app_auto_vuoto: !!form.appAutoVuoto,
    };
    applicaReportOverrideATuttiGliEventi(form.label||"", form.tIn||"", form.tOut||"",
      (ev)=>{
        const next = {...(ev.reportOverrides||{})};
        tutti.forEach(rr=>{ const ov = ovAll[rr.id]; if(!ov) return; if(modelloCorrente) delete next[rr.id]; else next[rr.id] = ov; });
        return { reportOverrides: next, ...(turnoTutti ? patchTurnoLocale : {}) };
      },
      (nuovo)=>({ report_overrides: Object.keys(nuovo.reportOverrides||{}).length>0 ? nuovo.reportOverrides : null, ...(turnoTutti ? patchTurnoDb : {}) }));
    if(turnoTutti && modelloCorrente){
      saveModello({...modelloCorrente,
        categoria: form.categoriaTurno||"", categoriaAppAuto: form.categoriaAppAuto||"",
        turnoVuoto: !!form.turnoVuoto, appAutoVuoto: !!form.appAutoVuoto});
    }
    setForm(f=>{
      const ro = {...(f.reportOverrides||{})};
      if(modelloCorrente) tutti.forEach(rr=>{ delete ro[rr.id]; });
      return {...f, reportOverrides:ro, applicaReport:{}};
    });
  };

  return (
    <div style={{marginBottom:16}}>
      <button onClick={()=>setCategoriaReportListaAperta(v=>!v)}
        style={{display:"flex",alignItems:"center",gap:6,width:"100%",background:"none",
          border:"none",padding:0,marginBottom:8,cursor:"pointer",textAlign:"left"}}>
        <span style={{fontSize:11,color:T.sub,fontWeight:700}}>CATEGORIA REPORT (per questo evento)</span>
        <span style={{fontSize:11,color:T.sub}}>{categoriaReportListaAperta?"▲":"▼"}</span>
      </button>
      {categoriaReportListaAperta && (
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          {activeReports.map(r=>{
            const overrideR = reportOverrides[r.id] || {};
            const overrideAttuale = overrideR.stato||"";
            const inclusoDalModello = statoInclusioneModello(r);
            const inclusoEffettivo = overrideAttuale ? overrideAttuale==="incluso" : inclusoDalModello;
            const espanso = reportEspansoEvento===r.id;
            const cfgReport = getConteggioConfig(r.id, r.type);
            const sottomenuTutti = cfgReport.sottomenu||[];
            const smEspanso = sottomenuEspansoEvento[r.id]||null;
            const voci = vociViabilita(r, sottomenuTutti);
            const voce = voci && inclusoEffettivo ? voci.find(v=>((overrideR.sottomenu||{})[v.sm.id]||(v.sm.assegnazioni||{})[modelloCorrente?.id])===v.key) : null;
            const scegliVoce = (scelta)=>{
              setOverrideStato(r.id, scelta ? "incluso" : "escluso");
              voci.forEach(v=>setOverrideSottomenu(r.id, v.sm.id, scelta && v.sm.id===scelta.sm.id ? v.key : "__nessuno__"));
            };
            const haOverride = !!overrideAttuale || (r.type==="turnazione" && !!(form.categoriaTurno||form.categoriaAppAuto||form.turnoVuoto||form.appAutoVuoto));
            return (
              <div key={r.id} style={{background:inclusoEffettivo?accent+"1f":T.s2,borderRadius:10,overflow:"hidden"}}>
                <button onClick={()=>setReportEspansoEvento(espanso?null:r.id)}
                  style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                    width:"100%",padding:"9px 12px",borderRadius:0,border:"none",cursor:"pointer",
                    background:"transparent",textAlign:"left"}}>
                  <span style={{fontSize:13,fontWeight:700,color:T.text}}>{r.label}</span>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:11,fontWeight:800,color:inclusoEffettivo?accent:T.sub}}>
                      {inclusoEffettivo?`✓ ${voce?voce.nome:"Incluso"}`:"Escluso"}
                    </span>
                    <span style={{fontSize:11,color:T.sub,padding:"2px 4px"}}>{espanso?"▲":"▼"}</span>
                  </div>
                </button>
                {espanso && (
                  <div style={{padding:"0 12px 12px",display:"flex",flexDirection:"column",gap:8}}>
                    {voci && (
                      <div style={{display:"flex",gap:6}}>
                        {[["esc","Escluso",!inclusoEffettivo,()=>scegliVoce(null)],
                          ...voci.map(v=>[v.sm.id,v.nome,voce===v,()=>scegliVoce(v)])].map(([k,l,sel,fn])=>(
                              <button key={k} type="button" onClick={fn}
                                style={{ flex: 1, padding: "10px 4px", borderRadius: 8, cursor: "pointer", fontWeight: 800, fontSize: 12, border: "none",
                                  background: sel ? accent : T.surface, color: sel ? "#fff" : T.sub }}>{l}</button>
                        ))}
                      </div>
                    )}
                    {!voci && <div style={{display:"flex",gap:6}}>
                      {[["incluso","Incluso"],["escluso","Escluso"]].map(([v,l])=>(
                        <button key={v} onClick={()=>setOverrideStato(r.id, overrideAttuale===v ? null : v)}
                          style={{flex:1,padding:"7px 4px",borderRadius:8,cursor:"pointer",
                            fontWeight:700,fontSize:11,border:"none",
                            background:overrideAttuale===v?accent:T.surface,
                            color:overrideAttuale===v?"#fff":T.sub}}>{l}</button>
                      ))}
                    </div>}
                    {!overrideAttuale && (
                      <div style={{fontSize:10,color:T.sub}}>
                        Segue il modello: attualmente {inclusoDalModello?"incluso":"escluso"} in questo report.
                      </div>
                    )}
                    {r.type==="turnazione" && (()=>{
                      const tuttoGiorno = form.dur==="allday";
                      const minsIn = tuttoGiorno||!form.tIn ? null : oraInMinuti(form.tIn);
                      const autoTurno = minsIn==null ? null : ((minsIn>=360 && minsIn<705) ? "primo" : "secondo");
                      const autoAA = tuttoGiorno ? null : ((form.label||"").toUpperCase().includes("APP") ? "app" : "auto");
                      const effTurno = form.turnoVuoto ? null : (form.categoriaTurno || autoTurno);
                      const effAA = form.appAutoVuoto ? null : (form.categoriaAppAuto || autoAA);
                      const riga = (key,label,eff,campo,flag)=>(
                        <div key={key} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:6,padding:"3px 0"}}>
                          <span style={{fontSize:12,fontWeight:700,color:T.text}}>{label}</span>
                          <div style={{display:"flex",gap:4}}>
                            {[["inc","Incluso"],["esc","Escluso"]].map(([k,l])=>{
                              const attivo = k==="inc" ? eff===key : eff!==key;
                              return (
                                <button key={k} onClick={()=>{
                                  if(k==="inc") setForm(f=>({...f,[campo]:key,[flag]:false}));
                                  else if(eff===key) setForm(f=>({...f,[campo]:"",[flag]:true}));
                                }} style={{padding:"6px 10px",borderRadius:8,cursor:"pointer",fontWeight:700,fontSize:11,border:"none",
                                  background:attivo?accent:T.s2,color:attivo?"#fff":T.sub}}>{l}</button>
                              );
                            })}
                          </div>
                        </div>
                      );
                      return (
                        <div style={{background:T.surface,borderRadius:8,padding:"7px 10px"}}>
                          <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:2}}>TURNO</div>
                          {riga("primo","1° TURNO",effTurno,"categoriaTurno","turnoVuoto")}
                          {riga("secondo","2° TURNO",effTurno,"categoriaTurno","turnoVuoto")}
                          {!tuttoGiorno && (
                            <>
                              <div style={{fontSize:10,color:T.sub,fontWeight:700,margin:"6px 0 2px"}}>APP / AUTO</div>
                              {riga("app","APP",effAA,"categoriaAppAuto","appAutoVuoto")}
                              {riga("auto","AUTO",effAA,"categoriaAppAuto","appAutoVuoto")}
                            </>
                          )}
                        </div>
                      );
                    })()}
                    {!voci && sottomenuTutti.map((sm,idxSm)=>{
                      const smAperto = smEspanso===sm.id;
                      const gestisceGruppi = sm.tipo==="libero" && (sm.gruppi||[]).length>0;
                      const gruppoScelto = (overrideR.sottomenu||{})[sm.id]||"";
                      const gruppoDalModello = (sm.assegnazioni||{})[modelloCorrente?.id]||"";
                      const gruppoEff = gruppoScelto==="__nessuno__" ? "" : (gruppoScelto||gruppoDalModello);
                      const nomeSm = sm.nome || ((sm.gruppi||[]).map(g=>g.label).filter(Boolean).join(" · ")) || "Sottomenu";
                      const tipoTxt = sm.tipo==="modello" ? "Per modello" : sm.tipo==="collega" ? "Per collega" : sm.tipo==="viabilita" ? "Viabilità" : sm.tipo==="ticket" ? "Ticket" : "";
                      return (
                        <div key={sm.id} style={{background:T.surface,borderRadius:8,overflow:"hidden"}}>
                          <button onClick={()=>setSottomenuEspansoEvento(prev=>({...prev,[r.id]: smAperto?null:sm.id}))}
                            style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                              width:"100%",padding:"7px 10px",border:"none",cursor:"pointer",
                              background:"transparent",textAlign:"left"}}>
                            <span style={{fontSize:12,fontWeight:700,color:T.text}}>
                              {nomeSm}
                              {tipoTxt && <span style={{fontWeight:500,color:T.sub}}> · {tipoTxt}</span>}
                            </span>
                            <div style={{display:"flex",alignItems:"center",gap:6}}>
                              <span style={{fontSize:10,fontWeight:800,color:gruppoEff?accent:T.sub}}>
                                {gestisceGruppi ? ((sm.gruppi||[]).length===1 ? (gruppoEff ? "✓ Incluso" : "Escluso") : ((sm.gruppi||[]).find(g=>g.key===gruppoEff)?.label || "Escluso")) : "Automatico"}
                              </span>
                              <span style={{fontSize:10,color:T.sub}}>{smAperto?"▲":"▼"}</span>
                            </div>
                          </button>
                          {smAperto && gestisceGruppi && (
                            <div style={{padding:"0 10px 8px"}}>
                              <div style={{fontSize:10,color:T.sub,marginBottom:4}}>Vale per il modello e per tutti i suoi eventi (nome+orario). Conta l'ultima modifica.{(sm.assegnazioniTs||{})[modelloCorrente?.id] ? ` Ultima modifica: ${formatoOraModifica(sm.assegnazioniTs[modelloCorrente.id])}.` : ""}</div>
                              {(sm.gruppi||[]).map(g=>(
                                <div key={g.key} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:6,padding:"3px 0"}}>
                                  {(sm.gruppi||[]).length>1 && <span style={{fontSize:12,fontWeight:700,color:T.text}}>{g.label||"(senza nome)"}</span>}
                                  <div style={{display:"flex",gap:4}}>
                                    {[["inc","Incluso"],["esc","Escluso"]].map(([k,l])=>{
                                      const attivo = k==="inc" ? gruppoEff===g.key : gruppoEff!==g.key;
                                      return (
                                        <button key={k} onClick={()=>{
                                          if(k==="inc") setOverrideSottomenu(r.id, sm.id, g.key);
                                          else if(gruppoEff===g.key) setOverrideSottomenu(r.id, sm.id, "__nessuno__");
                                        }} style={{padding:"6px 10px",borderRadius:8,cursor:"pointer",fontWeight:700,fontSize:11,border:"none",
                                          background:attivo?accent:T.s2,color:attivo?"#fff":T.sub}}>{l}</button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          {smAperto && !gestisceGruppi && (
                            <div style={{padding:"0 10px 10px",fontSize:10,color:T.sub}}>
                              Segue l’inclusione del report e si aggiorna automaticamente.
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {haOverride && (
                      <div style={{display:"flex",flexDirection:"column",gap:6}}>
                        <span style={{fontSize:11,fontWeight:800,color:T.sub}}>APPLICA A:</span>
                        {[["evento","Solo questo evento"],["tutti","Tutti gli eventi con questo nome+orario"]].map(([v,l])=>{
                          const sel = ((form.applicaReport||{})[r.id]||"evento")===v;
                          return (
                            <button key={v} onClick={()=>setForm(f=>({...f,applicaReport:{...(f.applicaReport||{}),[r.id]:v}}))}
                              style={{textAlign:"left",padding:"10px 12px",borderRadius:10,cursor:"pointer",fontWeight:800,fontSize:12,
                                border:`2px solid ${sel?accent:T.border}`,background:sel?accent:T.surface,color:sel?"#fff":T.text}}>
                              {sel?"● ":"○ "}{l}
                            </button>
                          );
                        })}
                        <span style={{fontSize:10,color:T.sub}}>La scelta si applica quando premi 💾 Salva.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
})()}

            <AutocompleteInput value={form.auto||""} gestisceCursorePropria onChange={e=>{
                const input = e.target;
                const raw=e.target.value.toUpperCase();
                const stripped=raw.replace(/^(CH\s*)+/i,"").trim();
                const nuovoValore = stripped?"CH "+stripped:"";
                setForm(f=>({...f,auto:nuovoValore}));
                // Questo campo riscrive il testo con un prefisso fisso
                // ("CH "), quindi la posizione del cursore nel valore
                // digitato non corrisponde a quella nel valore ricostruito:
                // va sempre rimessa in fondo al testo finale, così scrivere
                // un numero dopo "CH " si comporta come un normale campo di
                // inserimento (cursore subito dopo l'ultimo carattere).
                if(input){
                  const pos = nuovoValore.length;
                  requestAnimationFrame(()=>{
                    try { input.setSelectionRange(pos, pos); } catch(_){}
                  });
                }
              }}
              suggestions={autocompleteValori.auto}
              onRemoveSuggestion={s=>rimuoviValoreAutocomplete("auto", s)}
              placeholder="Numero auto/pattuglia (opzionale)..."
              style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,
                marginBottom:6,boxSizing:"border-box",outline:"none"}}/>
            <AutocompleteInput as="textarea" value={form.collega||""} onChange={e=>{const fix=preparaFixCursore(e);setForm(f=>({...f,collega:e.target.value.toUpperCase()}));fix();
              // Quando si sceglie un suggerimento dal menu (un "nome in
              // memoria"), AutocompleteInput.scegli() richiama onChange con
              // un evento SINTETICO ({target:{value:...}}), non con il vero
              // evento DOM del textarea: quell'oggetto target non ha .style,
              // quindi il resize automatico va saltato in quel caso (ci
              // pensa comunque l'useEffect su [as, value] dentro
              // AutocompleteInput, che ricalcola l'altezza a ogni cambio di
              // value, incluso questo).
              if(e.target && e.target.style){ e.target.style.height="auto"; e.target.style.height=e.target.scrollHeight+"px"; }}}
              suggestions={autocompleteValori.collega}
              onRemoveSuggestion={s=>rimuoviValoreAutocomplete("collega", s)}
              textareaProps={{rows:1}}
              placeholder="Collega" rows={1}
              style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,
                marginBottom:6,boxSizing:"border-box",outline:"none",resize:"none",fontFamily:"inherit",
                overflow:"hidden",minHeight:36}}/>
            <AutocompleteInput value={form.place||""} onChange={e=>{const fix=preparaFixCursore(e);setForm(f=>({...f,place:e.target.value.toUpperCase()}));fix();}}
              suggestions={autocompleteValori.luogo}
              onRemoveSuggestion={s=>rimuoviValoreAutocomplete("luogo", s)}
              placeholder="LUOGO (OPZIONALE)..."
              style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,
                marginBottom:6,boxSizing:"border-box",outline:"none"}}/>
            {form.place&&(
              <input value={form.map||""} onChange={e=>setForm(f=>({...f,map:e.target.value}))}
                placeholder="Link Google Maps..."
                style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                  borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,
                  marginBottom:6,boxSizing:"border-box",outline:"none"}}/>
            )}
            <input value={form.note||""} onChange={e=>{
                const fix = preparaFixCursore(e);
                setForm(f=>({...f,note:e.target.value.toUpperCase()}));
                fix();
              }}
              placeholder="Note..."
              style={{width:"100%",background:T.surface,border:`1px solid ${T.border}`,
                borderRadius:8,padding:"8px 10px",color:T.text,fontSize:12,
                marginBottom:12,boxSizing:"border-box",outline:"none",textTransform:"uppercase"}}/>
            <SezioneDocumenti T={T} accent={accent} eventId={form.editId||form.idPrenotato||null} dateKey={dayKey}
              prenotaId={()=>{ const nuovo=generaIdLocale(); setForm(f=>({...f,idPrenotato:f.idPrenotato||nuovo})); return nuovo; }}/>
            {form.editId&&(()=>{
              const calCorrenteEvt = store.calendars.find(c=>c.id===(form.editCid||calId));
              const visibileAncheInEvt = form.visibileAncheIn || [];
              const calendariVisibiliExtraEvt = store.calendars.filter(c=>visibileAncheInEvt.includes(c.id));
              const altriCalendariEvt = store.calendars.filter(c=>c.id!==(form.editCid||calId));
              return (
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:11,color:T.sub,marginBottom:6}}>
                    📅 Presente in: <b style={{color:T.text}}>
                      {[calCorrenteEvt?.name, ...calendariVisibiliExtraEvt.map(c=>c.name)].filter(Boolean).join(", ") || "—"}
                    </b>
                  </div>
                  <button type="button" onClick={()=>setMostraVisualizzaEvento(v=>!v)}
                    style={{width:"100%",background:T.s2,color:T.text,border:`1px solid ${T.border}`,borderRadius:8,
                      padding:"8px 0",fontWeight:800,fontSize:12,cursor:"pointer",marginBottom:mostraVisualizzaEvento?8:0}}>
                    👁️ Visualizza
                  </button>
                  {mostraVisualizzaEvento&&(
                    <div style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,padding:10}}>
                      <div style={{fontSize:12,fontWeight:800,color:T.text,marginBottom:8}}>
                        Rendi visibile anche in (sola visualizzazione):
                      </div>
                      {altriCalendariEvt.length===0?(
                        <div style={{fontSize:12,color:T.sub}}>Non ci sono altri calendari.</div>
                      ):altriCalendariEvt.map(c=>{
                        const scelto = visibileAncheInEvt.includes(c.id);
                        return (
                          <button key={c.id} type="button"
                            onClick={()=>setForm(f=>{
                              const attuale = f.visibileAncheIn || [];
                              const nuovo = attuale.includes(c.id) ? attuale.filter(x=>x!==c.id) : [...attuale, c.id];
                              return {...f, visibileAncheIn: nuovo};
                            })}
                            style={{display:"flex",alignItems:"center",gap:8,width:"100%",textAlign:"left",
                              background:scelto?`${accent}22`:"transparent",
                              border:`1px solid ${scelto?accent:T.border}`,borderRadius:8,
                              padding:"8px 10px",marginBottom:6,cursor:"pointer",color:T.text,fontSize:13,fontWeight:700}}>
                            <span>{scelto?"☑":"☐"}</span>
                            <span style={{flex:1}}>{c.name}</span>
                          </button>
                        );
                      })}
                      <div style={{fontSize:11,color:T.sub,marginTop:4}}>
                        La selezione si applica al salvataggio (💾 Salva).
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
            <div style={{display:"flex",gap:4}}>
              <button onClick={()=>{setForm(null);setPal(null);}}
                style={{flex:1,background:T.surface,border:`1px solid ${T.border}`,
                  borderRadius:10,color:T.sub,padding:"13px 0",cursor:"pointer",fontSize:16,fontWeight:700}}>
                Annulla
              </button>
              <button onClick={()=>{
                  if(applicaScelteSalvataggioRef.current) applicaScelteSalvataggioRef.current();
                  if(!form.editId){ saveEvt(); return; }
                  const modId = form.modelloId || form.evtModelloId;
                  const modCollegato = modId ? modelli.find(m=>m.id===modId) : null;
                  // La richiesta "solo questo / da qui in poi / tutti" compare SOLO se cambia: titolo visualizzato,
                  // nome del modello, colore oppure orario del turno. Tutto il resto si salva sul singolo evento.
                  if(modCollegato){
                    const uguali = (a,b)=>String(a||"").trim().toUpperCase()===String(b||"").trim().toUpperCase();
                    const evOrig = (curEvts||[]).find(x=>x.id===form.editId);
                    const labelPrima = evOrig ? evOrig.label : (modCollegato.label || modCollegato.titolo);
                    const colorePrima = evOrig ? evOrig.color : (modCollegato.coloreCustom || modCollegato.colore);
                    const inPrima = (evOrig&&evOrig.tIn) || modCollegato.inizio || "";
                    const finePrima = (evOrig&&evOrig.tOut) || calcFineModello(modCollegato) || modCollegato.fine || "";
                    const cambiaTitolo = !uguali(form.label, labelPrima);
                    const cambiaNomeModello = form.modelloTitolo!==undefined && !uguali(form.modelloTitolo, modCollegato.titolo);
                    const cambiaColore = !!form.colorOvr && String(form.colorOvr).toLowerCase()!==String(colorePrima||"").toLowerCase();
                    const cambiaOrario = modCollegato.tempo!=="h24" &&
                      ((form.offIn!==undefined && form.offIn!==inPrima) || (form.offOut!==undefined && form.offOut!==finePrima));
                    // Se hai scelto un altro modello con "cambia modello" vale solo per questo evento: niente richiesta.
                    const cambioModello = !!form.modelloId && form.modelloId!==form.evtModelloId;
                    if(!cambioModello && (cambiaTitolo || cambiaNomeModello || cambiaColore || cambiaOrario)){
                      setChiediAmbitoModifica(true);
                      return;
                    }
                  }

                  const nuovaVis = [...(form.visibileAncheIn||[])].sort().join("|");
                  const vecchiaVis = [...(form.visibileAncheInOrig||[])].sort().join("|");
                  if(nuovaVis!==vecchiaVis && modCollegato){ setChiediAmbitoVisualizza(true); return; }
                  updateEvt("questo");
                }}
                style={{flex:2,background:accent,border:"none",borderRadius:10,
                  color:getContrastTextColor(accent),padding:"13px 0",cursor:"pointer",fontSize:16,fontWeight:800}}>
                💾 Salva
              </button>
            </div>
            {chiediAmbitoModifica && (
              <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:100001,
                display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
                onClick={()=>setChiediAmbitoModifica(false)}>
                <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:360,padding:18}}
                  onClick={e=>e.stopPropagation()}>
                  <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:6,textAlign:"center"}}>
                    Modifica Evento
                  </div>
                  <div style={{fontSize:12,color:T.sub,marginBottom:14,textAlign:"center",lineHeight:1.4}}>
                    Hai modificato nome, titolo, orario o colore dell'evento. Come vuoi applicare la modifica?
                  </div>
                  
                  <button onClick={()=>{
                    setChiediAmbitoModifica(false);
                    updateEvt("questo");
                  }} style={{display:"block",width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                    borderRadius:10,color:T.text,padding:"10px 12px",marginBottom:8,cursor:"pointer",
                    fontWeight:800,fontSize:13,textAlign:"left",boxSizing:"border-box"}}>
                    1. Solo per questo evento
                    <div style={{fontSize:10,fontWeight:600,color:T.sub,marginTop:2}}>Il modello non cambia</div>
                    <div style={{fontSize:11,fontWeight:800,color:accent,marginTop:3}}>Modifica 1 evento {"\u00b7"} {ambitiModificaEventi().fmt(dayKey)}</div>
                  </button>

                  <div role="button" onClick={async()=>{
                    setChiediAmbitoModifica(false);
                    const editCalId = form?.editCid || calId;
                    const modId = form.modelloId || form.evtModelloId;
                    const mod = modelli.find(m=>m.id===modId);
                    if(mod){
                      const nLabel = (form.label || mod.label || mod.titolo || "").toUpperCase();
                      const nTitoloMod = (form.modelloTitolo || mod.titolo || nLabel).toUpperCase();
                      const nIn = (mod?.tempo==="h24") ? "" : (form.offIn!==undefined ? form.offIn : (mod?.inizio || ""));
                      const nOut = (mod?.tempo==="h24") ? "" : (form.offOut!==undefined ? form.offOut : ((mod ? calcFineModello(mod) : "") || mod?.fine || ""));
                      const nCol = form.colorOvr || mod.coloreCustom || mod.colore || (form.dur === "allday" ? COLORE_H24 : colByTime(nIn));
                      const nTempo = tempoModelloDaOrari({ tempoAttuale: mod?.tempo, inizio: nIn, fine: nOut, calcFine6h15, calcFine6h30 });
                      await saveModello({
                        ...mod,
                        titolo: nTitoloMod,
                        label: nLabel,
                        inizio: nIn,
                        fine: nOut,
                        tempo: nTempo,
                        coloreCustom: nCol,
                        colore: nCol,
                      });
                    } else {
                      await updateEvt("questo");
                    }
                    setForm(null); setDayKey(null);
                  }} style={{display:"block",width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                    borderRadius:10,color:T.text,padding:"10px 12px",marginBottom:8,cursor:"pointer",
                    fontWeight:800,fontSize:13,textAlign:"left",boxSizing:"border-box"}}>
                    2. Per tutti gli eventi
                    <div style={{fontSize:10,fontWeight:600,color:T.sub,marginTop:2}}>Il modello cambia e diventa come viene salvato l'evento</div>
                    <div style={{fontSize:11,fontWeight:800,color:accent,marginTop:3,display:"flex",alignItems:"center"}}>Modifica {ambitiModificaEventi().tutti.length} {ambitiModificaEventi().tutti.length===1?"evento":"eventi"}<span onClick={e=>{e.stopPropagation();setEspandiAmbitoTutti(v=>!v);}} title="Vedi i giorni" style={{color:accent,fontSize:15,fontWeight:900,padding:"2px 10px",marginLeft:2,cursor:"pointer",userSelect:"none"}}>{espandiAmbitoTutti?"\u25BE":"\u25B8"}</span></div>
                    {espandiAmbitoTutti && ElencoGiorniAmbito({ lista:ambitiModificaEventi().tutti, a:ambitiModificaEventi() })}
                  </div>

                  <div role="button" onClick={async()=>{
                    setChiediAmbitoModifica(false);
                    const editCalId = form?.editCid || calId;
                    const modId = form.modelloId || form.evtModelloId;
                    const mod = modelli.find(m=>m.id===modId);
                    const nLabel = (form.label || mod?.label || mod?.titolo || "").toUpperCase();
                    const nTitoloMod = (form.modelloTitolo || mod?.titolo || nLabel).toUpperCase();
                    const nIn = (mod?.tempo==="h24") ? "" : (form.offIn!==undefined ? form.offIn : (mod?.inizio || ""));
                    const nOut = (mod?.tempo==="h24") ? "" : (form.offOut!==undefined ? form.offOut : ((mod ? calcFineModello(mod) : "") || mod?.fine || ""));
                    const nCol = form.colorOvr || mod?.coloreCustom || mod?.colore || (form.dur === "allday" ? COLORE_H24 : colByTime(nIn));
                    const nTempo = tempoModelloDaOrari({ tempoAttuale: mod?.tempo, inizio: nIn, fine: nOut, calcFine6h15, calcFine6h30 });

                    const esitoNuovo = await saveModello({
                      ...(mod || {}),
                      id: null,
                      titolo: nTitoloMod,
                      label: nLabel,
                      inizio: nIn,
                      fine: nOut,
                      tempo: nTempo,
                      coloreCustom: nCol,
                      colore: nCol,
                      calendarId: editCalId || calId || mainCalId,
                    });
                    const nuovoId = esitoNuovo?.modello?.id;
                    if(nuovoId && mod) copiaAppartenenzaReportModello(mod, esitoNuovo.modello);

                    const ns = JSON.parse(JSON.stringify(store));
                    const idsDaAgg = [];
                    Object.keys(ns.events||{}).forEach(dk=>{
                      if(dk >= dayKey){
                        const lista = ns.events[dk]?.[editCalId];
                        if(Array.isArray(lista)){
                          ns.events[dk][editCalId] = lista.map(e=>{
                            if(e.modelloId === modId || e.id === form.editId){
                              idsDaAgg.push(e.id);
                              return {
                                ...e,
                                modelloId: nuovoId || e.modelloId,
                                label: nLabel,
                                color: nCol,
                                tIn: nIn,
                                tOut: nOut,
                              };
                            }
                            return e;
                          });
                        }
                      }
                    });
                    saveToLocalStorage(ns.events, ns.calendars, modelli);
                    setStore(ns);
                    storeRef.current = ns;
                    setForm(null); setDayKey(null);

                    if(nuovoId){
                      const ts = new Date().toISOString();
                      for(const idEv of idsDaAgg){
                        await scriviConBackup({
                          tipo:"update", table:"events",
                          payload:{ modello_id: nuovoId, label: nLabel, color: nCol, time_in: nIn, time_out: nOut },
                          matchObj:{ id: idEv, user_id: userId },
                          contesto:"Da questo evento in poi: nuovo modello", ts,
                          opzioni:{ soloLog: true }
                        });
                      }
                    }
                  }} style={{display:"block",width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                    borderRadius:10,color:T.text,padding:"10px 12px",marginBottom:8,cursor:"pointer",
                    fontWeight:800,fontSize:13,textAlign:"left",boxSizing:"border-box"}}>
                    3. Da questo evento in poi
                    <div style={{fontSize:10,fontWeight:600,color:T.sub,marginTop:2}}>Si crea un nuovo modello così come è salvato l'evento</div>
                    <div style={{fontSize:11,fontWeight:800,color:accent,marginTop:3,display:"flex",alignItems:"center"}}>Modifica {ambitiModificaEventi().inPoi.length} {ambitiModificaEventi().inPoi.length===1?"evento":"eventi"} dal {ambitiModificaEventi().fmt(dayKey)}<span onClick={e=>{e.stopPropagation();setEspandiAmbitoInPoi(v=>!v);}} title="Vedi i giorni" style={{color:accent,fontSize:15,fontWeight:900,padding:"2px 10px",marginLeft:2,cursor:"pointer",userSelect:"none"}}>{espandiAmbitoInPoi?"\u25BE":"\u25B8"}</span></div>
                    {espandiAmbitoInPoi && ElencoGiorniAmbito({ lista:ambitiModificaEventi().inPoi, a:ambitiModificaEventi() })}
                  </div>

                  <div role="button" onClick={async()=>{
                    setChiediAmbitoModifica(false);
                    const editCalId = form?.editCid || calId;
                    const modId = form.modelloId || form.evtModelloId;
                    const mod = modelli.find(m=>m.id===modId);
                    const nLabel = (form.label || mod?.label || mod?.titolo || "").toUpperCase();
                    const nTitoloMod = (form.modelloTitolo || mod?.titolo || nLabel).toUpperCase();
                    const nIn = (mod?.tempo==="h24") ? "" : (form.offIn!==undefined ? form.offIn : (mod?.inizio || ""));
                    const nOut = (mod?.tempo==="h24") ? "" : (form.offOut!==undefined ? form.offOut : ((mod ? calcFineModello(mod) : "") || mod?.fine || ""));
                    const nCol = form.colorOvr || mod?.coloreCustom || mod?.colore || (form.dur === "allday" ? COLORE_H24 : colByTime(nIn));
                    const nTempo = tempoModelloDaOrari({ tempoAttuale: mod?.tempo, inizio: nIn, fine: nOut, calcFine6h15, calcFine6h30 });
                    const esitoNuovo4 = await saveModello({
                      ...(mod || {}),
                      id: null,
                      titolo: nTitoloMod,
                      label: nLabel,
                      inizio: nIn,
                      fine: nOut,
                      tempo: nTempo,
                      coloreCustom: nCol,
                      colore: nCol,
                      calendarId: editCalId || calId || mainCalId,
                    });
                    const nuovoId4 = esitoNuovo4?.modello?.id;
                    if(nuovoId4){
                      // Il nuovo modello e' una copia: stessi report, stesse categorie.
                      if(mod) copiaAppartenenzaReportModello(mod, esitoNuovo4.modello);
                      // L'evento di QUESTO giorno passa al nuovo modello (override report e
                      // categorie dell'evento restano); gli altri giorni restano sul vecchio.
                      const ns4 = JSON.parse(JSON.stringify(store));
                      let idEv4 = null;
                      const lista4 = ns4.events?.[dayKey]?.[editCalId];
                      if(Array.isArray(lista4)){
                        ns4.events[dayKey][editCalId] = lista4.map(e=>{
                          if(e.id !== form.editId) return e;
                          idEv4 = e.id;
                          return { ...e, modelloId: nuovoId4, label: nLabel, color: nCol, tIn: nIn, tOut: nOut };
                        });
                      }
                      if(idEv4){
                        saveToLocalStorage(ns4.events, ns4.calendars, modelli);
                        setStore(ns4);
                        storeRef.current = ns4;
                        await scriviConBackup({
                          tipo:"update", table:"events",
                          payload:{ modello_id: nuovoId4, label: nLabel, color: nCol, time_in: nIn, time_out: nOut },
                          matchObj:{ id: idEv4, user_id: userId },
                          contesto:"Crea nuovo modello da evento", ts: new Date().toISOString(),
                          opzioni:{ soloLog: true }
                        });
                      }
                    }
                    setForm(null); setDayKey(null);
                  }} style={{display:"block",width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                    borderRadius:10,color:T.text,padding:"10px 12px",marginBottom:10,cursor:"pointer",
                    fontWeight:800,fontSize:13,textAlign:"left",boxSizing:"border-box"}}>
                    4. Crea nuovo evento
                    <div style={{fontSize:10,fontWeight:600,color:T.sub,marginTop:2}}>Si crea un nuovo modello identico, con le stesse regole dei report, e questo evento passa al nuovo modello. Gli altri eventi non cambiano</div>
                    <div style={{fontSize:11,fontWeight:800,color:accent,marginTop:3}}>Crea 1 nuovo modello</div>
                  </div>

                  <button onClick={()=>setChiediAmbitoModifica(false)}
                    style={{display:"block",width:"100%",background:"transparent",border:"none",
                      color:T.sub,padding:"8px 0",cursor:"pointer",fontWeight:700,fontSize:13}}>Annulla</button>
                </div>
              </div>
            )}
            {chiediAmbitoVisualizza&&(
              <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:100001,
                display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
                onClick={()=>setChiediAmbitoVisualizza(false)}>
                <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:340,padding:18}}
                  onClick={e=>e.stopPropagation()}>
                  <div style={{fontSize:15,fontWeight:800,color:T.text,marginBottom:14,textAlign:"center"}}>
                    Applicare "Visualizza" a:
                  </div>
                  {[["questo","Solo questo evento"],["modello","Tutto il modello"],["seguenti","Da questo evento in poi"]].map(([k,t])=>(
                    <button key={k} onClick={()=>{setChiediAmbitoVisualizza(false);updateEvt(k);}}
                      style={{display:"block",width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                        borderRadius:10,color:T.text,padding:"12px 0",marginBottom:8,cursor:"pointer",
                        fontWeight:800,fontSize:14}}>{t}</button>
                  ))}
                  <button onClick={()=>setChiediAmbitoVisualizza(false)}
                    style={{display:"block",width:"100%",background:"transparent",border:"none",
                      color:T.sub,padding:"8px 0",cursor:"pointer",fontWeight:700,fontSize:13}}>Annulla</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const dbModal = showDbModal && (
    <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.8)",zIndex:300,
      display:"flex",alignItems:"center",justifyContent:"center",padding:12}}
      onClick={()=>setShowDbModal(false)}>
      <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:440,
        maxHeight:"85vh",display:"flex",flexDirection:"column",overflow:"hidden"}}
        onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 16px",borderBottom:`1px solid ${T.border}`}}>
          <span style={{fontSize:14,fontWeight:900,color:T.text}}>☁️ Dati Salvati in Supabase</span>
          <button onClick={()=>setShowDbModal(false)}
            style={{background:"none",border:"none",color:T.sub,cursor:"pointer",fontSize:18}}>×</button>
        </div>
        <div style={{flex:1,overflowY:"auto",padding:16}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16}}>
            <div style={{background:T.s2,borderRadius:10,padding:12,textAlign:"center"}}>
              <div style={{fontSize:10,color:T.sub,fontWeight:800}}>CALENDARI</div>
              <div style={{fontSize:22,fontWeight:900,color:accent}}>{dbCalsCount}</div>
            </div>
            <div style={{background:T.s2,borderRadius:10,padding:12,textAlign:"center"}}>
              <div style={{fontSize:10,color:T.sub,fontWeight:800}}>EVENTI TOTALI</div>
              <div style={{fontSize:22,fontWeight:900,color:"#10b981"}}>{dbEvtsCount}</div>
            </div>
          </div>
          {dbRawData?(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div>
                <div style={{fontSize:10,fontWeight:800,color:T.sub,marginBottom:6}}>I TUOI CALENDARI ({dbRawData.calendars.length})</div>
                {dbRawData.calendars.map(c=>(
                  <div key={c.id} style={{display:"flex",alignItems:"center",gap:8,background:T.s2,borderRadius:8,padding:"8px 10px",marginBottom:4}}>
                    <div style={{width:12,height:12,borderRadius:"50%",background:c.color}}/>
                    <span style={{fontSize:12,fontWeight:700,color:T.text,flex:1}}>{c.name}</span>
                    {c.is_main&&<span style={{fontSize:9,background:accent+"33",color:accent,padding:"2px 6px",borderRadius:10,fontWeight:800}}>Principale</span>}
                  </div>
                ))}
              </div>
              <div>
                <div style={{fontSize:10,fontWeight:800,color:T.sub,marginBottom:6}}>RECENTI EVENTI ({dbRawData.events.length})</div>
                {dbRawData.events.slice(0,50).map(e=>{
                  const cal=dbRawData.calendars.find(c=>c.id===e.calendar_id);
                  return (
                    <div key={e.id} style={{background:T.s2,borderRadius:8,padding:"8px 10px",marginBottom:4}}>
                      <div style={{display:"flex",justifyContent:"space-between"}}>
                        <span style={{fontSize:11,fontWeight:800,color:e.color}}>{e.label}</span>
                        <span style={{fontSize:9,color:T.sub}}>{fmtDataIT(e.date_key)}</span>
                      </div>
                      <div style={{fontSize:9,color:T.sub}}>Cal: {cal?.name||"?"}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ):(
            <div style={{textAlign:"center",padding:24,color:T.sub,fontSize:12}}>⏳ Caricamento...</div>
          )}
        </div>
        <div style={{padding:12,borderTop:`1px solid ${T.border}`,display:"flex",flexDirection:"column",gap:8}}>
          <button onClick={async()=>{
              setRipristinoInCorso(true);
              const ris = await ripristinaModelliMancanti();
              setRipristinoInCorso(false);
              setRipristinoEsito(ris);
            }}
            disabled={ripristinoInCorso}
            style={{width:"100%",background:accent,border:"none",borderRadius:10,color:"#fff",padding:"10px 0",cursor:ripristinoInCorso?"default":"pointer",fontWeight:800,fontSize:12,opacity:ripristinoInCorso?0.6:1}}>
            {ripristinoInCorso?"⏳ Controllo in corso...":"🔗 Controlla eventi senza modello"}
          </button>
          {ripristinoEsito&&(
            <div style={{background:T.s2,borderRadius:8,padding:"8px 10px",fontSize:11,color:T.text}}>
              {ripristinoEsito.totale===0
                ? "Nessun evento senza modello trovato ✅"
                : `${ripristinoEsito.risolti.length} di ${ripristinoEsito.totale} eventi ricollegati automaticamente.${ripristinoEsito.nonRisolti.length?` ${ripristinoEsito.nonRisolti.length} da controllare a mano (nessun modello corrispondente trovato).`:""}`}
            </div>
          )}
          <button onClick={()=>setShowDbModal(false)}
            style={{width:"100%",background:"#64748b",border:"none",borderRadius:10,color:"#fff",padding:"10px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );

  // ── Popup "Vuoi salvare questa disposizione?": appare 30s dopo l'ultima
  // modifica all'ordine dei modelli (sposta/aggiungi/elimina) se nel
  // frattempo non è stato premuto "Salva disposizione" a mano. Sì salva lo
  // snapshot; No annulla solo il timer corrente, in attesa della prossima
  // modifica — in nessun caso il salvataggio avviene da solo.
  // Il popup NON deve comparire mentre si sta trascinando un modello
  // (draggingId attivo): l'overlay a schermo intero interromperebbe il gesto.
  // Se il timer da 30s scade durante il drag, lo stato showSalvaDisposizionePopup
  // resta true e il popup compare appena il modello viene rilasciato
  // (draggingId torna null), senza perdere l'avviso.
  const salvaDisposizionePopup = showSalvaDisposizionePopup && !draggingId && (
    <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.75)",zIndex:700,
      display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:380,padding:20}}>
        <div style={{fontSize:15,fontWeight:900,color:T.text,marginBottom:8}}>💾 Salvare questa disposizione?</div>
        <div style={{fontSize:12,color:T.sub,marginBottom:18,lineHeight:1.5}}>
          Hai spostato, aggiunto o eliminato dei modelli negli ultimi 30
          secondi. Vuoi salvare l'ordine attuale come backup, così potrai
          ripristinarlo in caso di problemi?
        </div>
        <div style={{display:"flex",gap:8}}>
          <button onClick={()=>{ annullaTimerSalvaDisposizione(); }}
            style={{flex:1,background:"none",border:`1px solid ${T.border}`,borderRadius:10,color:T.sub,
              padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
            No, non ora
          </button>
          <button onClick={async()=>{
              setBanner("⏳ Salvataggio disposizione in corso...");
              try {
                const esito = await salvaDisposizioneModelli();
                setBanner(esito.ok ? (esito.nessunaModifica ? "ℹ️ Nessuna modifica rispetto all'ultimo salvataggio." : `✅ Salvato: ${esito.riepilogo}.`) : `❌ ${esito.errore||"Errore durante il salvataggio."}`);
              } catch(e){
                segnalaErrore(e, "Salvataggio disposizione modelli");
                setBanner("❌ Errore durante il salvataggio. Controlla il Log.");
              }
              setTimeout(()=>setBanner(null), 5000);
            }}
            style={{flex:1,background:"#3b82f6",border:"none",borderRadius:10,color:"#fff",
              padding:"10px 0",fontWeight:800,fontSize:12,cursor:"pointer"}}>
            Sì, salva
          </button>
        </div>
      </div>
    </div>
  );

  return { modelliView, settingsView, dayModal, dbModal, salvaDisposizionePopup };
}

    

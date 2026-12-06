    import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import {
  MONTHS, DAYS, PALETTE, FONT_SIZE, NB, COLORE_H24, NOMI_MESI_IT,
  FASCE_AUTOMATICHE_DEFAULT, FESTIVITA_DEFAULT_ATTIVE,
  getContrastTextColor, daysInMonth, firstDay, fmtDataIT, dkey, uid,
  oraInMinuti, calcFine6h15, calcFine6h30, calcFineModello, calcDurata, formattaDurataHM,
  isModelloTurnazioneDefault, withEventoAggiunto, saveToLocalStorage, generaIdLocale,
  loadFromLocalStorage, clearLocalStorageCache, resolveFestivitaCatalogo,
  leggiLogErrori, leggiErroriSilenziati, impostaSilenziamentoErrore,
  cancellaLogErrori, segnalaErrore,
} from "./04-Rotazione";
import { CalBadge, SmartTimeInput, AutocompleteInput, ColorPickerModal,
  ModaleErroriMultipli, FasceExpand, ConteggioConfigCard, TurnazioneConfigCard, OreTurnoConfigCard, fmtOreMin,
  IndennitaConfig, PeriodoReportButton, OrePerTurnoView, StraordinariView, GuadagniView,
  ViabilitaView, TicketConfig, NAV_HEIGHT_CSS, ConfermaEliminazione, CercaModelli, NessunModello, NUM_REPORT } from "./05-Comuni";
import { haDocumenti } from "./32-documenti";
import { PulsanteRiposiPI } from "./55-riepilogo-riposi-pi";
import { ViabilitaReportCard, TicketReportCard } from "./58-report-viabilita-ticket";
import { useDocumentiVersione } from "./33-documenti-ui";
import { CronologiaReport } from "./41-cronologia-report-ui";
import { ElencoModelliTendine, PulsanteOrdineAB } from "./23-tendine-modelli";
import { modelliInclusiValidi, pulisciModelliInclusi } from "./27-report-modelli";
import { ordineAttivo } from "./21-ordine";
import { ModelloCard, ModelForm, RotazioneCard, RotazioneForm, ModelloSelector,
  GrigliaRotazione, NLRSScalanteView, DomenicheView, NLRSView } from "./04-Rotazione";
import { ImportaTurniJsonDialog, ImportaFotoDialog } from "./07-Turni";

// ── Quartine: colori derivati dallo sfondo della quartina ──
// Luminosità percepita (0 scuro … 1 chiaro) di un colore #rrggbb / #rgb.
function lumQ(hex){
  let h=String(hex||"").replace("#","");
  if(h.length===3) h=h.split("").map(c=>c+c).join("");
  if(!/^[0-9a-fA-F]{6}$/.test(h)) return 1;
  const r=parseInt(h.slice(0,2),16), g=parseInt(h.slice(2,4),16), b=parseInt(h.slice(4,6),16);
  return (0.299*r+0.587*g+0.114*b)/255;
}
// Mescola il colore con bianco o nero (t = 0…1).
function mixQ(hex,to,t){
  let h=String(hex||"").replace("#","");
  if(h.length===3) h=h.split("").map(c=>c+c).join("");
  if(!/^[0-9a-fA-F]{6}$/.test(h)) return hex;
  const c=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
  const m=c.map(v=>Math.round(v+(to-v)*t));
  return "#"+m.map(v=>v.toString(16).padStart(2,"0")).join("");
}
// Numero del giorno a contrasto con lo sfondo della quartina.
const giornoSuQuartina = (q)=> lumQ(q)<0.6 ? "#ffffff" : "#111827";
// Numero romano "colore su colore": stessa tinta dello sfondo, più chiara se lo sfondo è scuro e viceversa.
const romanoSuQuartina = (q)=> lumQ(q)<0.6 ? mixQ(q,255,0.38) : mixQ(q,0,0.30);

// ═══════════════════════════════════════════════════════════════
// core1.jsx — Calendario ed Eventi: qui dentro trovi tutto quello
// che riguarda la VISTA CALENDARIO e la VISTA REPORT (mesi, giorni,
// eventi sul calendario, calcolo e visualizzazione dei report).
//
// Riceve tutto lo stato/logica dell'app tramite la prop C
// (l'oggetto restituito da useAppCore, in useAppCore.js).
//
// Per modificare: l'aspetto o il comportamento del calendario o del
// report → qui. Per aggiungere nuovo stato condiviso → useAppCore.js.
// ═══════════════════════════════════════════════════════════════

export default function VistaCalendario({ C }){
  useDocumentiVersione();
  const [confermaEliminaReportId, setConfermaEliminaReportId] = useState(null);
  const {
    today, computeStornoPI, store, setStore, loading, setLoading, year,
    setYear, month, setMonth, calId, setCalId, editMode,
    setEditMode, selectedCalIds, setSelectedCalIds, reportCalIds, setReportCalIds, setReportCalIdsPersistito, selectedModelloIds,
    setSelectedModelloIds, screen, setScreen, dayKey, setDayKey, form,
    setForm, pal, setPal, ncName, setNcName, ncColor,
    setNcColor, nsName, setNsName, nsColor, setNsColor, exCal,
    setExCal, nhName, setNhName, syncMsg, setSyncMsg, backupsList,
    setBackupsList, showBackupsModal, setShowBackupsModal, showLocalDataModal, setShowLocalDataModal, syncing,
    setSyncing, nhD, setNhD, nhM, setNhM, bgSyncing,
    setBgSyncing, dbError, setDbError, isWideScreen, setIsWideScreen, evtFontSize,
    dbErrorTimer, codaErrori, setCodaErrori, logErroriVisibile, setLogErroriVisibile, erroriSilenziatiVisibile,
    setErroriSilenziatiVisibile, segnalaErroreDb, scriviConBackup,
    up, sheetsUrl, setSheetsUrl, sheetsSecret, setSheetsSecret,
    stats, setStats, showDbModal, setShowDbModal, showModelloEditor, setShowModelloEditor,
    isOnline, setIsOnline, banner, setBanner, syncMode, setSyncMode,
    dbRawData, setDbRawData, dbCalsCount, setDbCalsCount, dbEvtsCount, setDbEvtsCount,
    modelliTab, setModelliTab, modelli, setModelli, modelliSort, setModelliSort,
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
    modalitaSpostamento, setModalitaSpostamento, updateAutoScroll, stopAutoScroll, reportInterval, setReportInterval, setReportIntervalPersistito,
    reportMeseSel, setReportMeseSel, reportMeseSegueCorrente, impostaReportMeseCorrente, selezionaReportMese,
    showMeseReportPicker, setShowMeseReportPicker, reportDateFrom,
    setReportDateFrom, setReportDateFromPersistito, reportDateTo, setReportDateTo, setReportDateToPersistito, intervalliSalvati, salvaIntervalloCorrente,
    applicaIntervalloSalvato, rimuoviIntervalloSalvato, openReportConfig, setOpenReportConfig, showIntervalPicker,
    setShowIntervalPicker, indennita, setIndennita, valoreTicket, setValoreTicket, conteggioConfigs, setConteggioConfigs, showReportModelliPicker,
    setShowReportModelliPicker, editFascia, setEditFascia, showFasciaColorPicker, setShowFasciaColorPicker, userId,
    isInitialized, processaCodaSync, sysDark, dark, T, activeCal,
    mainCal, mainCalId, calFuId, accent, accentText, hols, fasceAutomatiche,
    colByTime, colLabel, isRed, sundayColor, holidayColor, redBg, coloreQuartina,
    getEvts, allEvts, dots, saveSettings, addCalendar, updateCalendar,
    deleteCalendar, computeEventFields, saveEvt, updateEvt, delEvt, delEvtiRotazioneDaData,
    delTutteEvtiRotazione, cancellaTuttiEventiMese, calcMinuti, saveToSheets, syncSeAttivo, loadFromSheets,
    syncFromSheets, handleSave, handleLoad, handleSaveSheetsConfig, handleViewDbData, buildBackupPayload,
    handleExportSupabase, handleOpenImportSupabase, handleRestoreBackup, handleLogout, modelliOrdinati, importsRecenti, modelliDelCalendario, rinumeraSottoinsieme, spostaModelloPuro,
    trascinaModelloPuro, salvaModifichePosizioni, moveH24, reorderModelli, ensureColoreRegistrato, registraValoreAutocomplete,
    registraValoriAutocomplete, rimuoviValoreAutocomplete, saveModello, deleteModello, addColoreExtra,
    removeColoreExtra, updateColoreExtraLabel, replaceColoreEverywhere, saveRotazione, deleteRotazione, updateGrigliaRotazione,
    inserisciEventoGenerico, normOrarioImport, trovaModelloPerTitoloOrario, isRigaProtrazione, tipoProtrazione, importaTurniPdfJson,
    delTuttiEventiImport, importaEventiSingoli, applyRotazione, getReportRange, splitColleghi, computeConteggioForReport,
    computeMinutiForReport, computeTurnazioneForReport, computeConteggio, computeIndennita, computeViabilita, computeTicket, computeViabilitaReport, computeTicketReport, activeReports, inactiveTypes, addReport,
    removeReport, renameReport, moveReport, getConteggioConfig, updateConteggioConfig, totaleTurni, totaleMinTurni,
    setPrevGrid, REPORT_TEMPLATES, calcolaOrdineModelli, updateFascia, session,
  } = C;

  const calBarRef = useRef(null);
  const calTapRef = useRef({id:null,timer:null});
  // Altezza realmente disponibile per la griglia: dalla sua posizione in alto
  // fino alla barra di navigazione fissa in basso. Senza questo limite l'ultima
  // settimana finiva sotto la barra e gli ultimi eventi risultavano tagliati.
  const gridWrapRef = useRef(null);
  const [gridMaxH, setGridMaxH] = useState(null);
  useEffect(()=>{
    const el = gridWrapRef.current;
    if(!el) return;
    const v = Math.round(window.innerHeight - el.getBoundingClientRect().top);
    setGridMaxH(prev=> prev===v ? prev : v);
  });
  useEffect(()=>{
    const onResize = ()=>{
      const el = gridWrapRef.current;
      if(!el) return;
      const v = Math.round(window.innerHeight - el.getBoundingClientRect().top);
      setGridMaxH(prev=> prev===v ? prev : v);
    };
    window.addEventListener("resize", onResize);
    return ()=>window.removeEventListener("resize", onResize);
  },[]);

  async function applyQuickModello(key){
    if(!quickModeModello||!calId||!userId) return;
    const mod = modelli.find(m=>m.id===quickModeModello);
    if(!mod) return;
    const color = mod?.coloreCustom||(mod.tempo==="h24"?"#64748b":colByTime(mod.inizio));
    const label = (mod.label||mod.titolo||"").toUpperCase();
    const allDay = mod.tempo==="h24";
    const tIn = allDay?"":(mod.inizio||"");
    const tOut = allDay?"":calcFineModello(mod);

    // Stesso pattern di saveEvt: l'id viene generato QUI, in locale, non
    // dal database. Così l'evento locale e quello su Supabase condividono
    // lo stesso id fin dal primo istante, e la scrittura locale (fonte di
    // verità immediata) non dipende dalla riuscita della chiamata remota.
    const idLocale = generaIdLocale();
    const payload = {
      id: idLocale,
      user_id: userId, calendar_id: calId, date_key: key,
      label, color, all_day: allDay,
      time_in: tIn, time_out: tOut,
      place:"", map_url:"", note:"",
      modello_id: mod.id||null, rotazione_id:null,
      collega:"", auto:"",
      prot_pag_fine:null, prot_rec_fine:null, import_id:null,
    };

    // 1) SUBITO in locale: l'utente vede il turno all'istante, online o offline.
    const evt = { id:idLocale, color, label, allDay, tIn, tOut, place:"", map:"", note:"",
      modelloId:mod.id, collega:"", auto:"" };
    // Calcolato QUI, in modo sincrono, invece che dentro il callback di
    // setStore: setStore è asincrono (React esegue l'updater durante il
    // proprio ciclo, non subito), quindi leggere la variabile assegnata
    // al suo interno subito dopo la chiamata poteva restare undefined
    // e far fallire "nuovoStore.events" più sotto.
    const nuovoStore = withEventoAggiunto(store, key, calId, evt);
    saveToLocalStorage(nuovoStore.events, nuovoStore.calendars, modelli);
    setStore(nuovoStore);

    // 2) Backup su Supabase (con retry colonna) + Sheets in parallelo.
    // Se offline, o se la scrittura fallisce per un motivo di rete, va in
    // coda e riparte da sola al ritorno online — l'evento locale, già
    // scritto sopra, non viene perso né rimosso in caso di errore remoto.
    await scriviConBackup({
      tipo:"insert", table:"events", payload, matchObj:null,
      contesto:"Inserimento rapido turno", ts:new Date().toISOString(),
      eventsPerSheets: nuovoStore.events, calendarsPerSheets: nuovoStore.calendars,
    });
  }

  const totalDays = daysInMonth(year,month);
  const fd = firstDay(year,month);
  const cells = [...Array(fd).fill(null), ...Array.from({length:totalDays},(_,i)=>i+1)];

  if(loading) return (
    <div style={{background:dark?"#090e1a":"#f1f5f9",height:"100vh",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{color:"#64748b",fontSize:13}}>⏳ Caricamento...</div>
    </div>
  );

  const selectStyle = {
    background:"rgba(255,255,255,0.15)",
    border:`1px solid ${accentText==="#ffffff"?"rgba(255,255,255,0.4)":"rgba(15,23,42,0.35)"}`,
    borderRadius:8, color:accentText, fontSize:12, fontWeight:900,
    fontFamily:"Georgia,serif", padding:"2px 0px", cursor:"pointer",
    outline:"none", flexShrink:0,
    appearance:"none", WebkitAppearance:"none",
  };

  // Opzioni di visualizzazione evento (Impostazioni → Opzioni di visualizzazione):
  // 1 riga = solo label come sempre; 2 righe = due campi scelti dall'utente.
  const calEventRows = store.calEventRows || 1;
  const calRow1Field = store.calRow1Field || "titolo";
  const calRow2Field = store.calRow2Field || "---";
  // Griglia SEMPRE a 5 slot fissi per ogni giorno. Con 1 riga per evento,
  // ogni evento occupa 1 slot (quindi fino a 5 eventi interi). Con 2 righe,
  // ogni evento occupa 2 slot (quindi fino a 2 eventi interi, con l'ultimo
  // slot eventualmente libero se avanza). Il resto va nel contatore "+N".
  const TOTAL_SLOTS = 5;
  const slotsPerEvt = calEventRows===2 ? 2 : 1;
  const maxEvtSlots = Math.floor(TOTAL_SLOTS/slotsPerEvt); // eventi interi mostrabili
  // Con 2 righe per evento ogni slot deve essere alto abbastanza da
  // contenere davvero due righe di testo: senza aumentare l'altezza della
  // cella-giorno, la riga 2 non avrebbe mai spazio reale e sparirebbe
  // sempre, anche quando ci sarebbe posto.
  const weekRowMinH = calEventRows===2 ? 92 : 54;
  // Righe settimana e slot evento: tutto 1fr, quindi lo spazio recuperato
  // si divide in parti uguali tra le righe e tra i 5 slot di ogni riga (25 slot).
  function righeSettimane(nSett){
    return `repeat(${nSett},minmax(${weekRowMinH}px,1fr))`;
  }
  function righeSlot(){
    return `repeat(${TOTAL_SLOTS},1fr)`;
  }
  function eventRowText(e, field){
    switch(field){
      case "titolo": return e.label||"";
      case "inizio": return e.tIn||"";
      case "fine":   return e.tOut||"";
      case "durata": return (e.tIn&&e.tOut) ? formattaDurataHM(calcDurata(e.tIn,e.tOut)) : "";
      case "note":   return e.note||"";
      case "icona":  return e.allDay ? "☀️" : (e.tIn||e.tOut ? "🕒" : "");
      case "---":    return "";
      default: return "";
    }
  }
  function EventCard({ e }){
    const textColor = getContrastTextColor(e.color);
    const shadow = textColor==="#ffffff" ? "0 1px 2px rgba(0,0,0,0.35)" : "none";
    if(calEventRows!==2){
      return (
        <div style={{background:e.color,borderRadius:3,padding:"0 4px",
          fontSize:evtFontSize,fontWeight:800,color:textColor,overflow:"hidden",
          whiteSpace:"nowrap",display:"flex",alignItems:"center",lineHeight:1,
          textShadow:shadow,gridRow:"span 1"}}>
          {e.label}{haDocumenti(e.id)?" 📎":""}
        </div>
      );
    }
    const row1 = eventRowText(e, calRow1Field);
    const row2 = eventRowText(e, calRow2Field);
    const row2FontSize = Math.max(8,evtFontSize-2);
    return (
      <div style={{background:e.color,borderRadius:3,padding:"1px 4px",
        display:"flex",flexDirection:"column",overflow:"hidden",gridRow:"span 2"}}>
        <div style={{fontSize:evtFontSize,fontWeight:800,color:textColor,overflow:"hidden",
          whiteSpace:"nowrap",lineHeight:1.15,textShadow:shadow,
          flexShrink:0}}>
          {row1}{haDocumenti(e.id)?" 📎":""}
        </div>
        {calRow2Field!=="---" && (
          <div style={{fontSize:row2FontSize,fontWeight:600,color:textColor,opacity:0.9,
            overflow:"hidden",whiteSpace:"nowrap",lineHeight:1.15,textShadow:shadow,
            flexShrink:0}}>
            {row2}
          </div>
        )}
      </div>
    );
  }

  const goPrevMonth = ()=>{
    setPrevGrid({year, month, dir:"prev"});
    setTimeout(()=>setPrevGrid(null), 350);
    month===0?(setYear(y=>y-1),setMonth(11)):setMonth(m=>m-1);
  };
  const goNextMonth = ()=>{
    setPrevGrid({year, month, dir:"next"});
    setTimeout(()=>setPrevGrid(null), 350);
    month===11?(setYear(y=>y+1),setMonth(0)):setMonth(m=>m+1);
  };

  const calView = (
    <div
      onTouchStart={(e)=>{ touchStartX.current=e.touches[0].clientX; touchStartY.current=e.touches[0].clientY; }}
      onTouchEnd={(e)=>{
        if(touchStartX.current===null) return;
        const dx = e.changedTouches[0].clientX - touchStartX.current;
        const dy = e.changedTouches[0].clientY - touchStartY.current;
        // Su mobile lo swipe è verticale (su=mese succ., giù=mese prec.);
        // da desktop restano le frecce ‹ › (stesso metodo, solo asse cambiato).
        if(Math.abs(dy)>50 && Math.abs(dy)>Math.abs(dx)){
          if(dy<0) goNextMonth(); else goPrevMonth();
        }
        touchStartX.current=null; touchStartY.current=null;
      }}
      style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden",position:"relative"}}>
      <div style={{background:dark?T.surface:"#ffffff",display:"flex",alignItems:"center",
        gap:5,padding:"1px 8px",overflowX:"auto",scrollbarWidth:"none",flexShrink:0,
        borderBottom:dark?`1px solid ${T.border}`:"1px solid #e2e8f0"}}>
        <button onClick={()=>month===0?(setYear(y=>y-1),setMonth(11)):setMonth(m=>m-1)}
          style={{...NB, color:dark?"rgba(241,245,249,0.85)":"rgba(15,23,42,0.8)", lineHeight:1, padding:"0 6px"}}>‹</button>
        <select value={month} onChange={e=>setMonth(Number(e.target.value))}
          style={{...selectStyle, maxWidth:80, background:dark?T.s2:"#f1f5f9", color:dark?"#f1f5f9":"#0f172a", border:dark?`1px solid ${T.border}`:"1px solid #e2e8f0"}}>
          {MONTHS.map((mn,i)=>(
            <option key={i} value={i} style={{background:"#1e293b",color:"#fff"}}>
              {mn.toUpperCase()}
            </option>
          ))}
        </select>
        <select value={year} onChange={e=>setYear(Number(e.target.value))}
          style={{...selectStyle, maxWidth:50, background:dark?T.s2:"#f1f5f9", color:dark?"#f1f5f9":"#0f172a", border:dark?`1px solid ${T.border}`:"1px solid #e2e8f0"}}>
          {Array.from({length:21},(_,i)=>2023+i).map(y=>(
            <option key={y} value={y} style={{background:"#1e293b",color:"#fff"}}>{y}</option>
          ))}
        </select>
        {bgSyncing&&<span style={{color:dark?"rgba(241,245,249,0.8)":"rgba(15,23,42,0.7)",fontSize:11}}>🔄</span>}
        <button onClick={()=>month===11?(setYear(y=>y+1),setMonth(0)):setMonth(m=>m+1)}
          style={{...NB, color:dark?"rgba(241,245,249,0.85)":"rgba(15,23,42,0.8)", lineHeight:1, padding:"0 6px"}}>›</button>
        <div style={{flex:1}}/>
        {(()=>{
          const modAttivo = quickModeModello ? modelli.find(m=>m.id===quickModeModello) : null;
          const quickAttivo = !!modAttivo;
          const cModAttivo = modAttivo ? (modAttivo.coloreCustom||(modAttivo.tempo==="h24"?"#64748b":colByTime(modAttivo.inizio))) : null;
          return (<>
            <button onClick={()=>{
                // Matita attiva -> seconda pressione la spegne davvero.
                if(quickAttivo){ setQuickModeModello(null); setShowModelloPicker(false); return; }
                setShowModelloPicker("quick");
              }}
              title={quickAttivo?"Riempimento rapido attivo: tocca per disattivare":"Applica un modello a più giorni"}
              style={{background:quickAttivo?(dark?"#e2e8f0":"#0f172a"):(dark?T.s2:"#f1f5f9"),
                border:`1.5px solid ${quickAttivo?(dark?"#e2e8f0":"#0f172a"):(dark?T.border:"#e2e8f0")}`,
                borderRadius:20,padding:"2px 8px",cursor:"pointer",fontSize:14,
                color:quickAttivo?(dark?"#0f172a":"#ffffff"):(dark?"#f1f5f9":"#0f172a"),flexShrink:0,
                filter:quickAttivo?"grayscale(1) brightness(2.2)":"none"}}>
              ✏️
            </button>
            {quickAttivo&&(
              <div title={`Modello attivo: ${modAttivo.label||modAttivo.titolo||""}`}
                style={{display:"flex",alignItems:"center",gap:5,flexShrink:0,
                  background:dark?T.s2:"#f1f5f9",border:dark?`1px solid ${T.border}`:"1px solid #e2e8f0",borderRadius:20,padding:"2px 10px"}}>
                <div style={{width:10,height:10,borderRadius:"50%",background:cModAttivo,flexShrink:0}}/>
                <span style={{fontSize:11,fontWeight:800,color:dark?"#f1f5f9":"#0f172a",whiteSpace:"nowrap"}}>{modAttivo.label||modAttivo.titolo||"Senza nome"}</span>
              </div>
            )}
          </>);
        })()}

        <PulsanteRiposiPI calcola={computeStornoPI} store={store} dark={dark}/>

        <button onClick={()=>{
            setEditMode(em=>{
              const next=!em;
              if(next){ // entro in modalità modifica: la selezione resta (lettura multipla); il calendario attivo e' l'unico di scrittura, sempre visibile
                const attivoValido = calId && store.calendars.some(c=>c.id===calId);
                const scelto = attivoValido ? calId : (selectedCalIds[0]||store.calendars[0]?.id||null);
                if(scelto){
                  setCalId(scelto);
                  setSelectedCalIds(prev=> prev.includes(scelto) ? prev : [...prev, scelto]);
                }
              }
              return next;
            });
          }}
          title={editMode?"Modifica attiva — tocca per tornare alla consultazione multipla":"Modifica — un calendario in scrittura, più calendari in lettura (doppio tocco)"}
          style={{background:editMode?(dark?"#e2e8f0":"#0f172a"):(dark?T.s2:"#f1f5f9"),
            border:`1.5px solid ${editMode?(dark?"#e2e8f0":"#0f172a"):(dark?T.border:"#e2e8f0")}`,
            borderRadius:20,padding:"2px 10px",cursor:"pointer",flexShrink:0}}>
          <span style={{color:editMode?(dark?"#0f172a":"#ffffff"):(dark?"#f1f5f9":"#0f172a"),fontSize:11,fontWeight:800}}>M</span>
        </button>
        <button onClick={()=>{
          // Refresh "leggero": NON tocca la cache locale (a differenza di
          // "Svuota cache", ora spostato in Impostazioni). Ricarica solo la
          // pagina: online, l'avvio dell'app riprende subito i dati freschi
          // da Supabase; offline, l'avvio ripristina semplicemente quanto
          // già presente in cache — nessuna perdita di dati in nessuno dei
          // due casi, perché non viene mai cancellato nulla prima.
          window.location.reload();
        }}
          title="Aggiorna (ricarica i dati)"
          style={{background:dark?T.s2:"#f1f5f9",border:dark?`1px solid ${T.border}`:"1px solid #e2e8f0",
            borderRadius:20,padding:"2px 8px",cursor:"pointer",fontSize:14,color:dark?"#f1f5f9":"#0f172a",flexShrink:0}}>
          🔄
        </button>

        <button onClick={()=>{
          const next = syncMode==='on'?'off':'on';
          setSyncMode(next);
          localStorage.setItem('syncMode', next);
        }} style={{background:dark?T.s2:"#f1f5f9",border:dark?`1px solid ${T.border}`:"1px solid #e2e8f0",
          borderRadius:20,padding:"2px 8px",cursor:"pointer",fontSize:10,fontWeight:800,color:dark?"#f1f5f9":"#0f172a",flexShrink:0}}>
          {syncMode==='on'?(isOnline?'🟢 SYNC':'🔴 OFFLINE'):'⏸️ SYNC OFF'}
        </button>
      </div>
      <div style={{background:dark?T.surface:"#ffffff",display:"flex",alignItems:"center",padding:"1px 4px",borderBottom:dark?`1px solid ${T.border}`:"1px solid #e2e8f0",flexShrink:0}}>
        <button onClick={()=>calBarRef.current?.scrollBy({left:-160, behavior:"smooth"})}
          title="Scorri calendari a sinistra"
          style={{background:dark?T.s2:"#f1f5f9",border:dark?`1px solid ${T.border}`:"1px solid #cbd5e1",borderRadius:20,
            width:20,height:20,display:"flex",alignItems:"center",justifyContent:"center",
            cursor:"pointer",fontSize:14,fontWeight:900,color:dark?"#f1f5f9":"#0f172a",flexShrink:0,marginRight:3}}>
          ‹
        </button>

        <div ref={calBarRef}
          onWheel={e=>{
            if(calBarRef.current && e.deltaY !== 0){
              calBarRef.current.scrollLeft += e.deltaY;
            }
          }}
          style={{flex:1,display:"flex",alignItems:"center",gap:5,overflowX:"auto",
            scrollbarWidth:"none",msOverflowStyle:"none",WebkitOverflowScrolling:"touch"}}>
          {store.calendars.length===0
            ? <span style={{color:dark?"rgba(241,245,249,0.7)":"rgba(15,23,42,0.6)",fontSize:10,fontStyle:"italic"}}>→ Impostazioni</span>
            : store.calendars.map(c=>{
              const visibile = selectedCalIds.includes(c.id);
              const attivoEdit = editMode && calId===c.id;
              return (
              <button key={c.id} onClick={()=>{
                  if(editMode){
                    // M: tocco singolo = calendario di scrittura (ritardato per distinguere il doppio tocco); doppio tocco = mostra/nascondi in lettura
                    if(calTapRef.current.id===c.id && calTapRef.current.timer){
                      clearTimeout(calTapRef.current.timer);
                      calTapRef.current={id:null,timer:null};
                      if(c.id!==calId) setSelectedCalIds(prev=> prev.includes(c.id) ? prev.filter(id=>id!==c.id) : [...prev, c.id]);
                      return;
                    }
                    if(calTapRef.current.timer) clearTimeout(calTapRef.current.timer);
                    const cid=c.id;
                    calTapRef.current={id:cid,timer:setTimeout(()=>{
                      calTapRef.current={id:null,timer:null};
                      setCalId(cid);
                      setSelectedCalIds(prev=> prev.includes(cid) ? prev : [...prev, cid]);
                    },260)};
                    return;
                  }
                  setSelectedCalIds(prev=> prev.includes(c.id) ? prev.filter(id=>id!==c.id) : [...prev, c.id]);
                }}
                title={editMode?`Tocco: "${c.name}" in scrittura — doppio tocco: mostra/nascondi in lettura`:undefined}
                style={{display:"flex",alignItems:"center",gap:4,flexShrink:0,cursor:"pointer",
                  background:visibile ? (dark?"#e2e8f0":"#0f172a") : (dark?T.surface:"#ffffff"),
                  color:visibile ? (dark?"#0f172a":"#ffffff") : (dark?"#94a3b8":"#64748b"),
                  border:`2px solid ${attivoEdit ? "#38bdf8" : (visibile ? (dark?"#e2e8f0":"#0f172a") : (dark?T.border:"#cbd5e1"))}`,
                  boxShadow:visibile ? "0 2px 6px rgba(15,23,42,0.25)" : "none",
                  opacity:visibile ? 1 : 0.6,
                  borderRadius:20,padding:"1px 9px 1px 6px",
                  transition:"all 0.15s ease"}}>
                <div style={{width:8,height:8,borderRadius:"50%",background:c.color,border:visibile?"1.5px solid #ffffff":"1px solid rgba(0,0,0,0.2)",boxShadow:"0 1px 2px rgba(0,0,0,0.2)"}}/>
                <span style={{fontSize:11,fontWeight:visibile?800:600,letterSpacing:visibile?0.2:0}}>{c.name}</span>
                {attivoEdit&&<span style={{color:"#38bdf8",fontSize:10,marginLeft:1}}>✏️</span>}
                {c.isMain&&<span style={{color:visibile?"#facc15":"rgba(15,23,42,0.4)",fontSize:9}}>★</span>}
              </button>
              );})
          }
        </div>

        <button onClick={()=>calBarRef.current?.scrollBy({left:160, behavior:"smooth"})}
          title="Scorri calendari a destra"
          style={{background:"#f1f5f9",border:"1px solid #cbd5e1",borderRadius:20,
            width:20,height:20,display:"flex",alignItems:"center",justifyContent:"center",
            cursor:"pointer",fontSize:14,fontWeight:900,color:"#0f172a",flexShrink:0,marginLeft:3}}>
          ›
        </button>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",
        background: !isOnline ? "#ef4444" : (editMode?T.s2:(dark?T.surface:"#ffffff")),
        borderBottom:`1px solid ${!isOnline ? "#b91c1c" : (editMode?T.border:(dark?T.border:"#000000"))}`,flexShrink:0}}>
        {DAYS.map((d,i)=>(
          <div key={i} style={{textAlign:"center",fontSize:11,fontWeight:800,lineHeight:1,
            padding:"2px 0",color: !isOnline ? "#ffffff" : (i===6?"#ef4444":(editMode?T.sub:(dark?"#f1f5f9":"#0f172a")))}}>{d}</div>
        ))}
      </div>
      {!isOnline && (
        <div style={{textAlign:"center",fontSize:9,fontWeight:800,color:"#ffffff",background:"#b91c1c",padding:"2px 0",flexShrink:0}}>
          📴 OFFLINE — le modifiche verranno sincronizzate al ritorno della connessione
        </div>
      )}
      <div ref={gridWrapRef}
        style={{position:"relative",flex:1,overflow:calEventRows===2?"auto":"hidden",minHeight:0,
          maxHeight: gridMaxH ? `calc(${gridMaxH}px - ${typeof NAV_HEIGHT_CSS==="number" ? NAV_HEIGHT_CSS+"px" : NAV_HEIGHT_CSS})` : undefined}}>
      {prevGrid&&(()=>{
        const pTotalDays=daysInMonth(prevGrid.year,prevGrid.month);
        const pFd=firstDay(prevGrid.year,prevGrid.month);
        const pCells=[...Array(pFd).fill(null), ...Array.from({length:pTotalDays},(_,i)=>i+1)];
        return (
          <div key={"prev-"+prevGrid.month+"-"+prevGrid.year}
            className={`calSlideOut${prevGrid.dir==="next"?"Left":"Right"}`}
            style={{position:"absolute",inset:0,display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",
              gridTemplateRows:righeSettimane(Math.ceil(pCells.length/7)),gridAutoRows:`minmax(${weekRowMinH}px,1fr)`,gap:"1px 0px",background:T.gap,
              animation:`calSlideOut${prevGrid.dir==="next"?"Left":"Right"} 0.35s ease forwards`}}>
            {pCells.map((d,i)=>{
              if(!d) return <div key={i} style={{background:T.bg}}/>;
              const key=dkey(prevGrid.year,prevGrid.month,d);
              const evts=allEvts(key);
              const ds=dots(key);
              const isSun=(i%7)===6;
              const isH=isRed(d,prevGrid.month);
              const red=isSun||isH;
              return (
                <div key={i} style={{background:redBg(isSun,isH)||T.surface,
                  display:"flex",flexDirection:"column",overflow:"hidden"}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:2,padding:"2px 3px 0",flexShrink:0}}>
                    <span style={{fontSize:20,fontWeight:500,lineHeight:1,color:red?"#ef4444":T.sub}}>{d}</span>
                    <div style={{display:"flex",alignItems:"center",gap:3,flexShrink:0}}>
                      {evts.length>maxEvtSlots&&<span style={{fontSize:11,fontWeight:800,color:T.sub}}>+{evts.length-maxEvtSlots}</span>}
                    </div>
                  </div>
                  <div style={{flex:1,overflow:"hidden",display:"grid",
                    gridTemplateRows:righeSlot(Math.floor(i/7)===Math.ceil(pCells.length/7)-1),
                    gap:"1px",padding:"0 1px 0"}}>
                    {evts.slice(0,maxEvtSlots).map((e,ei)=>(
                      <EventCard key={e.id+ei} e={e}/>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}
      <div key={month+"-"+year}
        className={prevGrid?`calSlideIn${prevGrid.dir==="next"?"Left":"Right"}`:""}
        style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",
        gridTemplateRows:righeSettimane(Math.ceil(cells.length/7)),gridAutoRows:`minmax(${weekRowMinH}px,1fr)`,gap:"1px 0px",background:T.gap,
        position:prevGrid?"absolute":"relative",inset:0,
        [calEventRows===2?"minHeight":"height"]:"100%",
        animation:prevGrid?`calSlideIn${prevGrid.dir==="next"?"Left":"Right"} 0.35s ease forwards`:"none"}}>
        {cells.map((d,i)=>{
          if(!d) return <div key={i} style={{background:T.bg}}/>;
          const key=dkey(year,month,d);
          const bgGiorno=(k,sun,fest)=>{
            const q=coloreQuartina(k);
            if(!q) return redBg(sun,fest);
            // domenica e giorni normali: tutta la casella del colore della quartina
            if(!fest) return q;
            // festivo (anche se cade di domenica): metà quartina, metà colore festivo
            return `linear-gradient(to bottom, ${q} 50%, ${holidayColor} 50%)`;
          };
          const qCol=coloreQuartina(key);
          const qNum=qCol ? (store.reportSettings?.quartine?.date?.[key]||"") : "";
          const evts=allEvts(key).filter(e=>!(qCol && String(e.label||"").trim().toUpperCase()==="QUART"));
          const ds=dots(key);
          const isT=d===today.getDate()&&month===today.getMonth()&&year===today.getFullYear();
          const isSun=(i%7)===6;
          const isH=isRed(d,month);
          const red=isSun||isH;
          const giornoImportante=(store.extraHols||[]).find(h=>h.importante&&+h.y===year&&+h.m===month+1&&+h.d===d);
          return (
            <div key={i} onClick={()=>{
                if(!editMode && selectedCalIds.length>1){ setDayKey(key); setForm(null); setPal(null); return; } // sola consultazione, niente form
                if(quickModeModello){ applyQuickModello(key); return; }
                setDayKey(key); setForm(null); setPal(null);
              }}
              style={{background:isT?(dark?"#1a2f50":"#dbeafe"):(bgGiorno(key,isSun,isH)||T.surface),
                cursor:"pointer",display:"flex",flexDirection:"column",overflow:"hidden",position:"relative",isolation:"isolate",
                borderTop:"none"}}>
              {qNum&&!isT&&(
                // Numero romano "camaleonte" tono su tono: inversione (mix-blend-mode: difference) con trasparenza (opacity) = vira lo sfondo verso il suo opposto, visibile ma non troppo. Al CENTRO e SOPRA gli eventi
                // (zIndex 2), così resta sempre visibile anche nei giorni con eventi.
                <div style={{position:"absolute",left:0,right:0,top:0,bottom:0,
                  display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none",zIndex:2,
                  fontSize:30,fontWeight:900,letterSpacing:1,lineHeight:1,color:"#ffffff",mixBlendMode:"difference",opacity:0.3}}>{qNum}</div>
              )}
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:2,padding:"2px 3px 0",flexShrink:0,position:"relative",zIndex:1}}>
                {giornoImportante?(
                  <span title={giornoImportante.nota||"Giorno importante"}
                    style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
                      width:22,height:22,borderRadius:"50%",background:"#ef4444",
                      fontSize:13,fontWeight:900,lineHeight:1,color:"#ffffff",flexShrink:0}}>{d}</span>
                ):(
                  <span style={{fontSize:20,fontWeight:isT?900:500,lineHeight:1,
                    color:isT?accent:(qCol?giornoSuQuartina(qCol):(red?"#ef4444":T.sub))}}>{d}</span>
                )}
                <div style={{display:"flex",alignItems:"center",gap:3,flexShrink:0}}>
                  {evts.length>maxEvtSlots&&<span style={{fontSize:11,fontWeight:800,color:T.sub}}>+{evts.length-maxEvtSlots}</span>}
                </div>
              </div>
              <div style={{flex:1,overflow:"hidden",display:"grid",position:"relative",zIndex:1,
                gridTemplateRows:righeSlot(Math.floor(i/7)===Math.ceil(cells.length/7)-1),
                gap:"1px",padding:"0 1px 0"}}>
                {evts.slice(0,maxEvtSlots).map((e,ei)=>(
                  <EventCard key={e.id+ei} e={e}/>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );

  const range = getReportRange();
  const indennitaCalc = computeIndennita();

  function renderReportCard(r){
    const isOpen = openReportConfig===r.id;
    const cfg = getConteggioConfig(r.id, r.type);
    // Ogni report usa il proprio calcolo per rispettare filtri e intervallo.
    const data = r.type==="ore_turno"
      ? computeMinutiForReport(cfg, r.id)
      : r.type==="turnazione"
        ? computeTurnazioneForReport(cfg, r.id)
        : r.type==="viabilita"
          ? computeViabilitaReport(cfg, r.id)
          : r.type==="ticket"
            ? computeTicketReport(cfg, r.id)
            : computeConteggioForReport(cfg, r.id);
    const euroRiga = (n)=>`€ ${(Number(n)||0).toFixed(2).replace(".",",")}`;
    const pct = totaleTurni>0 ? Math.round((data.totale/totaleTurni)*100) : 0;

    return (
      <div key={r.id}>
        <div style={{display:"flex",alignItems:"center",padding:"12px 14px",
          borderBottom:`1px solid ${T.border}`,cursor:"pointer"}}
          onClick={()=>{
            if(!isOpen && r.type!=="turnazione"){
              const pulita = pulisciModelliInclusi(cfg, modelli.map(m=>m.id));
              if(pulita!==cfg) updateConteggioConfig(r.id, pulita, "tolti dal filtro i modelli che non esistono più");
            }
            setOpenReportConfig(isOpen?null:r.id);
          }}>
          <button onClick={e=>{e.stopPropagation();setConfermaEliminaReportId(r.id);}}
            style={{width:26,height:26,borderRadius:"50%",border:"none",cursor:"pointer",
              background:"#ef4444",color:"#fff",fontSize:16,fontWeight:700,
              display:"flex",alignItems:"center",justifyContent:"center",marginRight:12,flexShrink:0}}>
            –
          </button>
          {confermaEliminaReportId===r.id&&(
            <ConfermaEliminazione T={T} testo="Vuoi eliminare questo report?"
              onConferma={()=>{setConfermaEliminaReportId(null);removeReport(r.id);}}
              onAnnulla={()=>setConfermaEliminaReportId(null)}/>
          )}
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:15.4,fontWeight:700,color:T.text,lineHeight:1.25,
              whiteSpace:"nowrap",overflow:"hidden",textOverflow:"clip"}}>{r.label}</div>
            <div style={{display:"flex",alignItems:"center",minHeight:21}}>
              <div style={{flex:1,minWidth:0}}>
                {r.type==="conteggio_turni"&&(
                  <div style={{fontSize:17,color:T.sub}}>turni</div>
                )}
                {r.type==="turnazione"&&(
                  <div style={{fontSize:14,color:T.sub}}>
                    turni · {data.totale>0?Math.round(((data.primo||0)/data.totale)*100):0}% 1° - {data.totale>0?Math.round(((data.secondo||0)/data.totale)*100):0}% 2°
                  </div>
                )}
                {r.type==="ore_turno"&&(
                  <div style={{fontSize:17,color:T.sub}}>ore</div>
                )}
                {r.type==="viabilita"&&(
                  <div style={{fontSize:14,color:T.sub}}>{data.giorni} turni{data.scalato>0?` · scalati ${euroRiga(data.scalato)}`:""}</div>
                )}
                {r.type==="ticket"&&(
                  <div style={{fontSize:14,color:T.sub}}>{data.giorni} ticket</div>
                )}
              </div>
              {(r.type==="viabilita"||r.type==="ticket")&&(
                <span style={{...NUM_REPORT,fontSize:12.8,minWidth:0,color:T.text,marginRight:10}}>{euroRiga(data.totale)}</span>
              )}
            {(r.type==="conteggio_turni"||r.type==="turnazione"||r.type==="ore_turno")&&(r.type==="ore_turno"?data.totaleMin>0:data.totale>0)&&(
              <span style={{...NUM_REPORT,fontSize:12.8,minWidth:0,color:T.text,marginRight:10}}>{r.type==="ore_turno"?fmtOreMin(data.totaleMin):data.totale}</span>
            )}
            <div style={{display:"flex",flexDirection:"row",gap:10,marginRight:10,alignItems:"center"}} onClick={e=>e.stopPropagation()}>
              <button onClick={e=>{e.stopPropagation();moveReport(r.id,"up");}}
                style={{background:"none",border:"none",color:T.sub,cursor:"pointer",fontSize:14.4,padding:"0 4px",lineHeight:1}}>▲</button>
              <button onClick={e=>{e.stopPropagation();moveReport(r.id,"down");}}
                style={{background:"none",border:"none",color:T.sub,cursor:"pointer",fontSize:14.4,padding:"0 4px",lineHeight:1}}>▼</button>
            </div>
            <span style={{color:T.sub,fontSize:9.6}}>›</span>
            </div>
          </div>
        </div>
        {isOpen && (
          <div style={{background:T.s2,padding:14,borderBottom:`1px solid ${T.border}`}}>
            <div style={{display:"flex",justifyContent:"flex-end",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:10}}>
              <PeriodoReportButton T={T} accent={accent} intervallo={cfg.intervallo} labelGlobale={range.label}
                onChange={iv=>{ const {intervallo:_vecchio, ...resto} = cfg; updateConteggioConfig(r.id, iv ? {...resto, intervallo:iv} : resto); }}/>
              <CronologiaReport T={T} accent={accent} reportId={r.id}
                onRipristina={(cfgVecchia, motivo)=>updateConteggioConfig(r.id, cfgVecchia, `ripristinato lo stato precedente a «${motivo||"modifica"}»`)}/>
              {r.type!=="viabilita"&&<button onClick={()=>setShowReportModelliPicker(r.id)}
                style={{display:"flex",alignItems:"center",gap:6,background:"#ffffff",
                  border:`1px solid ${T.border}`,borderRadius:20,padding:"6px 12px",
                  fontSize:14,fontWeight:700,color:"#0f172a",cursor:"pointer"}}>
                📋 Filtra modelli
                {(()=>{
                  const count = r.type==="turnazione"
                    ? [...modelli.filter(m=>isModelloTurnazioneDefault(m)&&!(cfg.modelliEsclusi||[]).includes(m.id)).map(m=>m.id), ...(cfg.modelliAggiunti||[])].length
                    : (()=>{
                        const inc = cfg.modelliInclusi||[];
                        if(inc.includes("__nessuno__")) return 0; // scelto «nessun modello»
                        if(inc.length>0) return modelliInclusiValidi(inc, modelli.map(m=>m.id)).length; // solo i modelli che esistono ancora
                        // nessun filtro = TUTTI i modelli dei calendari del report: mostro quanti sono
                        const calOk = reportCalIds.length>0 ? [...new Set([...reportCalIds, ...(cfg.calendariExtra||[])])] : store.calendars.map(c=>c.id);
                        return modelli.filter(m=>calOk.includes(m.calendarId||mainCalId)).length;
                      })();
                  return (
                    <span style={{background:"#ffffff",color:"#0f172a",border:"1px solid #cbd5e1",borderRadius:10,
                      padding:"1px 7px",fontSize:13,fontWeight:800}}>{count}</span>
                  );
                })()}
              </button>}
            </div>
            {r.type==="conteggio_turni" && (
              <ConteggioConfigCard T={T} r={r} cfg={cfg} data={data} totaleTurni={totaleTurni} labelGlobale={range.label}
                modelli={modelli} modelliOrdinati={modelliOrdinati} accent={accent} fasceAutomatiche={fasceAutomatiche}
                onRename={label=>renameReport(r.id, label)}
                onUpdateCfg={newCfg=>updateConteggioConfig(r.id, newCfg)}
                onGoToModelli={()=>setScreen("modelli")}/>
            )}
            {r.type==="viabilita" && (
              <ViabilitaReportCard T={T} r={r} cfg={cfg} data={data} modelli={modelli} modelliOrdinati={modelliOrdinati} accent={accent}
                onRename={label=>renameReport(r.id, label)}
                onUpdateCfg={newCfg=>updateConteggioConfig(r.id, newCfg)}/>
            )}
            {r.type==="ticket" && (
              <TicketReportCard T={T} r={r} cfg={cfg} data={data} accent={accent}
                onRename={label=>renameReport(r.id, label)}
                onUpdateCfg={newCfg=>updateConteggioConfig(r.id, newCfg)}/>
            )}
            {r.type==="turnazione" && (()=>{
              const modelliFiltratiPerCal = reportCalIds.length>0
                ? modelli.filter(m=>reportCalIds.includes(m.calendarId||mainCalId))
                : modelli;
              const modelliOrdinatiFiltratiPerCal = reportCalIds.length>0
                ? modelliOrdinati.filter(m=>reportCalIds.includes(m.calendarId||mainCalId))
                : modelliOrdinati;
              return (
                 <TurnazioneConfigCard T={T} r={r} cfg={cfg} data={computeTurnazioneForReport(cfg, r.id)} ordineModelli={C.ordineModelli}
                  modelli={modelliFiltratiPerCal} modelliOrdinati={modelliOrdinatiFiltratiPerCal} accent={accent} fasceAutomatiche={fasceAutomatiche}
                  onRename={label=>renameReport(r.id, label)}
                  onUpdateCfg={newCfg=>updateConteggioConfig(r.id, newCfg)}/>
              );
            })()}
            {r.type==="indennita" && (
              <IndennitaConfig T={T} r={r} values={indennita} setValues={setIndennita}
                calc={computeIndennita(cfg.modelliInclusi||[], r.id)} onSave={()=>saveSettings({indennita})}
                onRename={label=>renameReport(r.id, label)}
                cfg={cfg} onUpdateCfg={newCfg=>updateConteggioConfig(r.id, newCfg)} accent={accent}
                viabilitaCalc={computeViabilita(cfg.modelliInclusi||[], cfg)}
                ticketCalc={computeTicket(cfg.modelliInclusi||[], valoreTicket, cfg)}
                valoreTicket={valoreTicket} setValoreTicket={setValoreTicket}
                onSaveValoreTicket={()=>saveSettings({valore_ticket:valoreTicket})}/>
            )}
            {r.type==="ore_turno" && (
              <OreTurnoConfigCard T={T} r={r} cfg={cfg} data={data} totaleMinPeriodo={totaleMinTurni} labelGlobale={range.label}
                modelli={modelli} modelliOrdinati={modelliOrdinati} accent={accent} fasceAutomatiche={fasceAutomatiche}
                onRename={label=>renameReport(r.id, label)}
                onUpdateCfg={newCfg=>updateConteggioConfig(r.id, newCfg)}/>
            )}
            {r.type==="straordinari" && <StraordinariView T={T} data={data} store={store} reportRange={(()=>{const rr=getReportRange(cfg);return {from:rr.from,to:rr.to};})()} modelliInclusi={cfg.modelliInclusi||[]} reportCalIds={reportCalIds} calTurniId={mainCalId} calFuId={calFuId}/>}
            {r.type==="guadagni" && (
              <GuadagniView T={T} indennita={indennita} calc={computeIndennita(cfg.modelliInclusi||[], r.id)}/>
            )}
          </div>
        )}
      </div>
    );
  }

  const reportView = (
    <div style={{flex:1,overflowY:"auto",padding:"0 0 80px",color:T.text}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
        padding:"16px 16px 8px"}}>
        <div style={{fontSize:22,fontWeight:900,fontFamily:"Georgia,serif"}}>Report</div>
        <button onClick={()=>setShowIntervalPicker(true)}
          style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:20,
            padding:"5px 14px",fontSize:14,fontWeight:700,color:"#0f172a",cursor:"pointer"}}>
          {range.label} ▾
        </button>
      </div>

      {store.calendars.length>0 && (
        <div style={{display:"flex",alignItems:"center",gap:5,padding:"0 12px 10px",
          overflowX:"auto",scrollbarWidth:"none"}}>
          {store.calendars.map(c=>{
            const attivo = reportCalIds.length===0 || reportCalIds.includes(c.id);
            return (
              <button key={c.id} onClick={()=>{
                  setReportCalIdsPersistito(prev=>{
                    const base = prev.length===0 ? [mainCalId].filter(Boolean) : prev;
                    const eraAttivo = base.includes(c.id);
                    const next = eraAttivo ? base.filter(id=>id!==c.id) : [...base, c.id];
                    if(next.length===store.calendars.length){
                      // Hai appena selezionato l'ultimo calendario mancante:
                      // salvo l'elenco completo esplicito, non [] (che qui
                      // significherebbe "nessuna scelta ancora fatta" e
                      // farebbe scattare di nuovo il default "solo TURNI").
                      return store.calendars.map(cc=>cc.id);
                    }
                    return next;
                  });
                }}
                style={{display:"flex",alignItems:"center",gap:3,flexShrink:0,cursor:"pointer",
                  background:attivo?(T.dark?"rgba(255,255,255,0.15)":T.s2):"transparent",
                  border:`1.5px solid ${attivo?accent:T.border}`,
                  borderRadius:20,padding:"3px 9px 3px 6px"}}>
                <div style={{width:8,height:8,borderRadius:"50%",background:c.color}}/>
                <span style={{color:attivo?T.text:T.sub,fontSize:12,fontWeight:700}}>{c.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {activeReports.length>0 && (
        <div style={{margin:"8px 12px"}}>
          <div style={{fontSize:13,color:"#0f172a",fontWeight:700,marginBottom:6,paddingLeft:4}}>Report attivi</div>
          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
            {activeReports.map(r=>renderReportCard(r))}
          </div>
        </div>
      )}

      {(()=>{
        const isAddOpen = openReportConfig==='__add__';
        return (
          <div style={{margin:"16px 12px 0"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
              marginBottom:6,paddingLeft:4,cursor:"pointer"}}
              onClick={()=>setOpenReportConfig(isAddOpen?null:'__add__')}>
              <div style={{fontSize:13,color:"#0f172a",fontWeight:700}}>Aggiungi report</div>
              <span style={{color:T.sub,fontSize:12}}>{isAddOpen?"▲":"▼"}</span>
            </div>
            {isAddOpen&&(
              <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
                {REPORT_TEMPLATES.map((tmpl,i,arr)=>(
                  <div key={tmpl.type} style={{display:"flex",alignItems:"center",padding:"12px 14px",
                    borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                    <button onClick={()=>{addReport(tmpl.type);setOpenReportConfig(null);}}
                      style={{width:26,height:26,borderRadius:"50%",border:"none",cursor:"pointer",
                        background:"#22c55e",color:"#fff",fontSize:18,fontWeight:700,
                        display:"flex",alignItems:"center",justifyContent:"center",marginRight:12,flexShrink:0}}>
                      +
                    </button>
                    <div style={{flex:1}}>
                      <div style={{fontSize:14,fontWeight:700,color:T.text}}>{tmpl.label}</div>
                      <div style={{fontSize:11,color:T.sub}}>{tmpl.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {showMeseReportPicker && (()=>{
        // Picker rapido mese/anno: un tap sceglie il mese direttamente,
        // invece di scorrere un mese alla volta con le frecce. L'anno si
        // cambia con ‹ › sopra la griglia dei 12 mesi.
        const annoTmp = reportMeseSel.anno;
        return (
          <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.6)",zIndex:410,
            display:"flex",alignItems:"flex-end"}} onClick={()=>setShowMeseReportPicker(false)}>
            <div style={{background:T.surface,borderRadius:"18px 18px 0 0",width:"100%",
              maxWidth:480,margin:"0 auto",padding:"16px 14px 30px"}}
              onClick={e=>e.stopPropagation()}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                <button onClick={()=>selezionaReportMese(annoTmp-1, reportMeseSel.mese)}
                  style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.border}`,
                    background:T.s2,color:T.text,fontSize:15,fontWeight:800,cursor:"pointer"}}>‹</button>
                <div style={{fontSize:16,fontWeight:900,color:T.text}}>{annoTmp}</div>
                <button onClick={()=>selezionaReportMese(annoTmp+1, reportMeseSel.mese)}
                  style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.border}`,
                    background:T.s2,color:T.text,fontSize:15,fontWeight:800,cursor:"pointer"}}>›</button>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                {MONTHS.map((nomeMese,idx)=>{
                  const meseNum = idx+1;
                  const selezionato = reportMeseSel.mese===meseNum && reportMeseSel.anno===annoTmp;
                  return (
                    <button key={nomeMese}
                      onClick={()=>{ selezionaReportMese(annoTmp, meseNum); setShowMeseReportPicker(false); }}
                      style={{padding:"12px 0",borderRadius:10,cursor:"pointer",fontSize:13,fontWeight:800,
                        border:`1px solid ${selezionato?accent:T.border}`,
                        background:selezionato?accent:T.s2,
                        color:selezionato?getContrastTextColor(accent):T.text}}>
                      {nomeMese.slice(0,3)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {showIntervalPicker && (
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.6)",zIndex:400,
          display:"flex",alignItems:"flex-end"}} onClick={()=>setShowIntervalPicker(false)}>
          <div style={{background:T.surface,borderRadius:"18px 18px 0 0",width:"100%",
            maxWidth:480,margin:"0 auto",padding:"16px 14px 40px"}}
            onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:16,fontWeight:900,marginBottom:14,color:T.text}}>Intervallo</div>
            <div style={{background:T.s2,borderRadius:14,overflow:"hidden",border:`1px solid ${T.border}`}}>
              {[["mese","1 mese"],["anno","1 anno"],["custom","Intervallo personalizzato"]].map(([v,l])=>(
                <div key={v} onClick={()=>{setReportIntervalPersistito(v);if(v!=="custom")setShowIntervalPicker(false);}}
                  style={{display:"flex",alignItems:"center",padding:"14px 16px",
                    borderBottom:`1px solid ${T.border}`,cursor:"pointer",
                    background:reportInterval===v?accent+"15":"transparent"}}>
                  {reportInterval===v&&<span style={{color:accent,marginRight:10,fontSize:14}}>✓</span>}
                  <span style={{flex:1,fontSize:14,fontWeight:reportInterval===v?700:400,
                    color:reportInterval===v?accent:T.text}}>{l}</span>
                </div>
              ))}
            </div>
            {reportInterval==="mese" && (
              <div style={{marginTop:12}}>
                <div style={{fontSize:12,color:"#0f172a",marginBottom:6}}>MESE SELEZIONATO</div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <button onClick={()=>{
                      let {anno,mese}=reportMeseSel; mese--; if(mese<1){mese=12;anno--;}
                      selezionaReportMese(anno,mese);
                    }}
                    style={{width:38,height:38,borderRadius:8,border:`1px solid ${T.border}`,
                      background:T.s2,color:T.text,fontSize:16,fontWeight:800,cursor:"pointer",flexShrink:0}}>‹</button>
                  <button onClick={()=>setShowMeseReportPicker(true)}
                    style={{flex:1,background:accent+"18",border:`1px solid ${accent}55`,borderRadius:8,
                      padding:"9px 0",color:accent,fontSize:14,fontWeight:800,cursor:"pointer"}}>
                    {MONTHS[reportMeseSel.mese-1]} {reportMeseSel.anno}
                  </button>
                  <button onClick={()=>{
                      let {anno,mese}=reportMeseSel; mese++; if(mese>12){mese=1;anno++;}
                      selezionaReportMese(anno,mese);
                    }}
                    style={{width:38,height:38,borderRadius:8,border:`1px solid ${T.border}`,
                      background:T.s2,color:T.text,fontSize:16,fontWeight:800,cursor:"pointer",flexShrink:0}}>›</button>
                </div>
                <label style={{display:"flex",alignItems:"center",gap:8,marginTop:10,fontSize:12,fontWeight:700,color:T.text,cursor:"pointer"}}>
                  <input type="checkbox" checked={reportMeseSegueCorrente}
                    onChange={e=>impostaReportMeseCorrente(e.target.checked)} style={{width:18,height:18}}/>
                  Segui il mese corrente (se disattivo, resta fisso)
                </label>
              </div>
            )}
            {reportInterval==="anno" && (
              <div style={{marginTop:12}}>
                <div style={{fontSize:12,color:"#0f172a",marginBottom:6}}>ANNO SELEZIONATO</div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <button onClick={()=>selezionaReportMese(reportMeseSel.anno-1, reportMeseSel.mese)}
                    style={{width:38,height:38,borderRadius:8,border:`1px solid ${T.border}`,
                      background:T.s2,color:T.text,fontSize:16,fontWeight:800,cursor:"pointer",flexShrink:0}}>‹</button>
                  <div style={{flex:1,background:accent+"18",border:`1px solid ${accent}55`,borderRadius:8,
                    padding:"9px 0",color:accent,fontSize:14,fontWeight:800,textAlign:"center"}}>
                    {reportMeseSel.anno}
                  </div>
                  <button onClick={()=>selezionaReportMese(reportMeseSel.anno+1, reportMeseSel.mese)}
                    style={{width:38,height:38,borderRadius:8,border:`1px solid ${T.border}`,
                      background:T.s2,color:T.text,fontSize:16,fontWeight:800,cursor:"pointer",flexShrink:0}}>›</button>
                </div>
                <label style={{display:"flex",alignItems:"center",gap:8,marginTop:10,fontSize:12,fontWeight:700,color:T.text,cursor:"pointer"}}>
                  <input type="checkbox" checked={reportMeseSegueCorrente}
                    onChange={e=>impostaReportMeseCorrente(e.target.checked)} style={{width:18,height:18}}/>
                  Segui l’anno corrente (se disattivo, resta fisso)
                </label>
              </div>
            )}
            {reportInterval==="custom" && (
              <div style={{marginTop:12}}>
                <div style={{display:"flex",gap:10}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:12,color:"#0f172a",marginBottom:4}}>DA</div>
                    <input type="date" value={reportDateFrom} onChange={e=>setReportDateFromPersistito(e.target.value)}
                      style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                        borderRadius:8,padding:"8px 10px",color:T.text,fontSize:13,outline:"none",boxSizing:"border-box"}}/>
                  </div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:12,color:"#0f172a",marginBottom:4}}>A</div>
                    <input type="date" value={reportDateTo} onChange={e=>setReportDateToPersistito(e.target.value)}
                      style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,
                        borderRadius:8,padding:"8px 10px",color:T.text,fontSize:13,outline:"none",boxSizing:"border-box"}}/>
                  </div>
                </div>
                {reportDateFrom&&reportDateTo&&!intervalliSalvati.some(iv=>iv.from===reportDateFrom&&iv.to===reportDateTo)&&(
                  <button onClick={salvaIntervalloCorrente}
                    style={{marginTop:8,background:"none",border:`1px dashed ${T.border}`,borderRadius:8,
                      padding:"6px 10px",color:T.sub,fontSize:12,fontWeight:700,cursor:"pointer"}}>
                    ★ Memorizza questo intervallo
                  </button>
                )}
                {intervalliSalvati.length>0 && (()=>{
                  function fmtBreve(d){ if(!d) return ""; const [,m,g]=d.split("-"); return `${g}/${m}`; }
                  return (
                    <div style={{marginTop:10}}>
                      <div style={{fontSize:11,color:"#0f172a",marginBottom:6}}>INTERVALLI SALVATI</div>
                      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                        {intervalliSalvati.map(iv=>(
                          <button key={iv.id}
                            onClick={()=>{applicaIntervalloSalvato(iv);setShowIntervalPicker(false);}}
                            style={{display:"flex",alignItems:"center",gap:6,background:T.s2,
                              border:`1px solid ${T.border}`,borderRadius:20,padding:"6px 6px 6px 12px",
                              color:T.text,fontSize:12,fontWeight:700,cursor:"pointer"}}>
                            {fmtBreve(iv.from)} → {fmtBreve(iv.to)}
                            <span onClick={e=>{e.stopPropagation();rimuoviIntervalloSalvato(iv.id);}}
                              style={{color:T.sub,fontSize:13,fontWeight:900,padding:"0 3px"}}>×</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
            {reportInterval==="custom"&&reportDateFrom&&reportDateTo&&(
              <button onClick={()=>setShowIntervalPicker(false)}
                style={{width:"100%",marginTop:12,background:accent,border:"none",borderRadius:10,
                  color:getContrastTextColor(accent),padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:13}}>
                Conferma
              </button>
            )}
          </div>
        </div>
      )}
      {showReportModelliPicker&&(()=>{
        const reportId = showReportModelliPicker;
        const reportType = (store.reports||[]).find(rr=>rr.id===reportId)?.type;
        const cfg = getConteggioConfig(reportId, reportType);
        const isTurnazione = reportType==="turnazione";
        const esclusi = cfg.modelliEsclusi||[];
        const aggiunti = cfg.modelliAggiunti||[];
        const inclusi = isTurnazione
          ? [...modelli.filter(m=>isModelloTurnazioneDefault(m)&&!esclusi.includes(m.id)).map(m=>m.id), ...aggiunti]
          : (()=>{
              const inc = cfg.modelliInclusi||[];
              const validi = modelliInclusiValidi(inc, modelli.map(m=>m.id));
              return (inc.length>0 && validi.length===0) ? ["__nessuno__"] : validi;
            })();
        // Calendari da mostrare nel picker: quelli già selezionati per il report,
        // più eventuali calendari extra scelti manualmente qui (cfg.calendariExtra)
        const calendariExtra = cfg.calendariExtra||[];
        const calendariBase = reportCalIds.length>0 ? reportCalIds : store.calendars.map(c=>c.id);
        const calendariAttivi = [...new Set([...calendariBase, ...calendariExtra])];
        function toggleCalendarioExtra(cid){
          const inBase = calendariBase.includes(cid);
          if(inBase){
            // è già incluso dal filtro report principale: non si può togliere da qui
            return;
          }
          const next = calendariExtra.includes(cid)
            ? calendariExtra.filter(id=>id!==cid)
            : [...calendariExtra, cid];
          updateConteggioConfig(reportId, {...cfg, calendariExtra: next});
        }
        const gruppiPerCalendario = store.calendars
          .filter(c=>calendariAttivi.includes(c.id))
          .map(c=>({
            cal: c,
            modelli: modelliOrdinati.filter(m=>(m.calendarId||mainCalId)===c.id),
          }))
          .filter(g=>g.modelli.length>0);
        function toggleModello(m){
          if(!isTurnazione){
            const baseInc = modelliInclusiValidi(cfg.modelliInclusi, modelli.map(m=>m.id));
            const selezionato = baseInc.includes(m.id);
            const next = selezionato ? baseInc.filter(id=>id!==m.id) : [...baseInc, m.id];
            // tolti tutti = ZERO modelli (non «tutti»)
            updateConteggioConfig(reportId, {...cfg, modelliInclusi: next.length===0 ? ["__nessuno__"] : next});
            return;
          }
          if(isModelloTurnazioneDefault(m)){
            const attualmenteIncluso = !esclusi.includes(m.id);
            const nextEsclusi = attualmenteIncluso ? [...esclusi, m.id] : esclusi.filter(id=>id!==m.id);
            updateConteggioConfig(reportId, {...cfg, modelliEsclusi: nextEsclusi});
          } else {
            const attualmenteIncluso = aggiunti.includes(m.id);
            const nextAggiunti = attualmenteIncluso ? aggiunti.filter(id=>id!==m.id) : [...aggiunti, m.id];
            updateConteggioConfig(reportId, {...cfg, modelliAggiunti: nextAggiunti});
          }
        }
        // Seleziona / deseleziona TUTTI i modelli di un gruppo (una sola scrittura della configurazione).
        function toggleGruppo(lista, seleziona){
          const ids = lista.map(m=>m.id);
          if(!isTurnazione){
            const base = modelliInclusiValidi(cfg.modelliInclusi, modelli.map(m=>m.id));
            const next = seleziona ? [...new Set([...base, ...ids])] : base.filter(id=>!ids.includes(id));
            updateConteggioConfig(reportId, {...cfg, modelliInclusi: next.length===0 ? ["__nessuno__"] : next});
            return;
          }
          let nextEsclusi = [...esclusi], nextAggiunti = [...aggiunti];
          lista.forEach(m=>{
            if(isModelloTurnazioneDefault(m)){
              if(seleziona) nextEsclusi = nextEsclusi.filter(id=>id!==m.id);
              else if(!nextEsclusi.includes(m.id)) nextEsclusi.push(m.id);
            } else {
              if(seleziona){ if(!nextAggiunti.includes(m.id)) nextAggiunti.push(m.id); }
              else nextAggiunti = nextAggiunti.filter(id=>id!==m.id);
            }
          });
          updateConteggioConfig(reportId, {...cfg, modelliEsclusi: nextEsclusi, modelliAggiunti: nextAggiunti});
        }
        return (
          <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.85)",zIndex:600,
            display:"flex",flexDirection:"column"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
              padding:"16px 16px 8px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
              <button onClick={()=>setShowReportModelliPicker(null)}
                style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>‹</button>
              <div style={{fontSize:16,fontWeight:900,color:T.text}}>Filtra modelli</div>
              <div style={{width:32}}/>
            </div>
            <div style={{padding:"10px 16px",fontSize:12,color:T.sub,background:T.s2}}>
              Nessuna selezione = tutti i modelli inclusi nel calcolo di questo report.
            </div>
            {store.calendars.length>1&&(
              <div style={{padding:"10px 16px",background:T.bg,borderBottom:`1px solid ${T.border}`}}>
                <div style={{fontSize:10,color:T.sub,fontWeight:700,marginBottom:6}}>
                  CALENDARI INCLUSI (aggiungine altri oltre a quelli già selezionati nel Report)
                </div>
                <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                  {store.calendars.map(c=>{
                    const inBase = calendariBase.includes(c.id);
                    const attivo = calendariAttivi.includes(c.id);
                    return (
                      <button key={c.id} onClick={()=>toggleCalendarioExtra(c.id)}
                        title={inBase?"Già incluso dal filtro calendari del Report":"Tocca per includere/escludere solo in questo filtro"}
                        style={{display:"flex",alignItems:"center",gap:5,cursor:inBase?"default":"pointer",
                          background:attivo?"#eab308":T.s2,
                          border:`1.5px solid ${attivo?"#eab308":T.border}`,
                          borderRadius:20,padding:"4px 10px 4px 6px",opacity:inBase?0.85:1}}>
                        <div style={{width:8,height:8,borderRadius:"50%",background:c.color}}/>
                        <span style={{color:attivo?"#0f172a":T.text,fontSize:12,fontWeight:700}}>{c.name}</span>
                        {inBase&&<span style={{color:"#0f172a",fontSize:9}}>★</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div style={{flex:1,overflowY:"auto",padding:12,background:T.bg}}>
              {modelli.length===0?(
                <div style={{textAlign:"center",padding:"40px 24px",color:T.sub}}>Nessun modello creato ancora.</div>
              ):(
                <CercaModelli T={T}>{(filtra,cercando)=>{
                const gruppiFiltrati = gruppiPerCalendario
                  .map(g=>({...g, modelli: filtra(g.modelli)}))
                  .filter(g=>g.modelli.length>0);
                return (
                <div style={{display:"flex",flexDirection:"column",gap:14}}>
                  <div style={{display:"flex",justifyContent:"flex-end"}}><PulsanteOrdineAB/></div>
                  {!isTurnazione&&(
                    <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
                      <div data-premi="1" onClick={()=>updateConteggioConfig(reportId, {...cfg, modelliInclusi: inclusi.length===0 ? ["__nessuno__"] : []})}
                        style={{display:"flex",alignItems:"center",padding:"12px 14px",cursor:"pointer"}}>
                        <div style={{width:20,height:20,borderRadius:6,marginRight:12,flexShrink:0,
                          border:`2px solid ${inclusi.length===0?accent:T.border}`,
                          background:inclusi.length===0?accent:"transparent",
                          display:"flex",alignItems:"center",justifyContent:"center"}}>
                          {inclusi.length===0&&<span style={{color:"#fff",fontSize:13,fontWeight:900}}>✓</span>}
                        </div>
                        <span style={{fontSize:15,fontWeight:700,color:T.text}}>Tutti i modelli</span>
                      </div>
                    </div>
                  )}
                  {cercando&&gruppiFiltrati.length===0&&<NessunModello T={T}/>}
                  {gruppiFiltrati.map(({cal, modelli:modelliCal})=>(
                    <div key={cal.id}>
                      <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6,paddingLeft:2}}>
                        <div style={{width:8,height:8,borderRadius:"50%",background:cal.color}}/>
                        <span style={{fontSize:12,fontWeight:800,color:T.sub,textTransform:"uppercase"}}>{cal.name}</span>
                      </div>
                      <ElencoModelliTendine chiave={"reportpicker_"+cal.id} modelli={modelliCal} calId={cal.id} cercando={cercando} selezionati={inclusi} onSelezionaGruppo={toggleGruppo} ordineElenco={cfg.ordineTot||cfg.ordine||ordineAttivo()}
                        stileContenitore={{marginBottom:0}} renderRiga={(m,i,arr)=>{
                          const selezionato = inclusi.includes(m.id);
                          const colore = m?.coloreCustom||colByTime(m.inizio);
                          return (
                            <div key={m.id} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                              <div data-premi="1" onClick={()=>toggleModello(m)}
                                style={{display:"flex",alignItems:"center",padding:"12px 14px",cursor:"pointer"}}>
                                <div style={{width:20,height:20,borderRadius:6,marginRight:12,flexShrink:0,
                                  border:`2px solid ${selezionato?colore:T.border}`,
                                  background:selezionato?colore:"transparent",
                                  display:"flex",alignItems:"center",justifyContent:"center"}}>
                                  {selezionato&&<span style={{color:"#fff",fontSize:13,fontWeight:900}}>✓</span>}
                                </div>
                                <div style={{width:10,height:10,borderRadius:"50%",background:colore,marginRight:10,flexShrink:0}}/>
                                <div style={{flex:1,minWidth:0}}>
                                  <div style={{fontSize:15,fontWeight:700,color:T.text}}>{m.label||m.titolo||"Senza nome"}</div>
                                  <div style={{fontSize:11,color:T.sub}}>
                                    {m.tempo==="h24"?"H24":m.inizio?`${m.inizio}${(calcFineModello(m)||m.fine)?` - ${calcFineModello(m)||m.fine}`:""}`:""}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        }}/>
                    </div>
                  ))}
                </div>
                );
                }}</CercaModelli>
              )}
            </div>
            <div style={{padding:12,borderTop:`1px solid ${T.border}`,background:T.surface}}>
              <button onClick={()=>setShowReportModelliPicker(null)}
                style={{width:"100%",background:accent,border:"none",borderRadius:10,
                  color:getContrastTextColor(accent),padding:"12px 0",cursor:"pointer",fontWeight:800,fontSize:14}}>
                Fatto
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );

  return { calView, reportView, goPrevMonth, goNextMonth };
}

    

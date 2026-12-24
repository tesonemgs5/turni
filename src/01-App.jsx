import { EsitoImportSupabase } from "./22-backup-stato";
import { AvvisoSupabase } from "./54-avviso-supabase";
import { useState, useRef, useMemo, useEffect, Fragment, Component } from "react";
import { useAppCore } from "./06-Logica";
import VistaCalendario from "./03-Calendario";
import VistaModelli from "./02-Modelli";
import { DialogoScarica } from "./19-dialogo-scarica";
import { RiceviDocumento } from "./34-ricevi-documento";
import { ElencoModelliTendine, PulsanteOrdineAB, ContestoTendine } from "./23-tendine-modelli";
import { ModaleErroriMultipli, SpiegazioneErrore, NAV_HEIGHT, NAV_HEIGHT_CSS, ConfermaEliminazione, CercaModelli, NessunModello } from "./05-Comuni";
import {
  getContrastTextColor, NOMI_MESI_IT, calcFine6h15, calcFine6h30, calcDurata, formattaDurataHM, calcFineModello,
  fmtDataIT, impostaSilenziamentoErrore, segnalaErrore,
  ModelForm, GrigliaRotazione, NLRSScalanteView, DomenicheView, ReperibilitaView,
} from "./04-Rotazione";
import { infoGriglia } from "./25-calcoli-rotazione";
import { ImportaTurniJsonDialog, ImportaFotoDialog, ImportaRotazioniCondivise } from "./07-Turni";
import { registraListenerPersistenzaLocale } from "./45-persistenza-locale.js";
import { registraListenerAllarmiDati, confermaAllarmeDati } from "./47-allarme-dati.js";

// ═══════════════════════════════════════════════════════════════
// ErrorBoundary — rete di sicurezza per QUALSIASI crash React che
// prima spariva solo in console (F12) senza che l'utente vedesse
// nulla in app. Cattura l'eccezione, la manda comunque nel Log
// persistente tramite segnalaErrore (stesso meccanismo usato per
// gli errori Supabase), e mostra una schermata con un bottone per
// tornare a usare l'app invece di restare bloccati su una pagina
// bianca o rotta.
// NB: un Error Boundary React cattura errori di RENDER, non quelli
// dentro onClick/async — quelli sono gestiti a parte (vedi i
// try/catch aggiunti attorno a onSave). I due meccanismi insieme
// coprono l'intera superficie: sia i crash di rendering sia le
// eccezioni impreviste dentro le azioni utente.
// ═══════════════════════════════════════════════════════════════
class ErrorBoundary extends Component {
  constructor(props){
    super(props);
    this.state = { errore: null };
  }
  static getDerivedStateFromError(errore){
    return { errore };
  }
  componentDidCatch(errore, info){
    segnalaErrore(
      { message: `${errore?.message||errore} — ${info?.componentStack?.split("\n").slice(0,15).join(" › ")||""}` },
      "Errore imprevisto dell'app (crash di rendering)"
    );
  }
  render(){
    if(this.state.errore){
      return (
        <div style={{position:"fixed", inset:0, display:"flex", flexDirection:"column",
          alignItems:"center", justifyContent:"center", padding:24, background:"#0f172a",
          color:"#fff", fontFamily:"system-ui,sans-serif", textAlign:"center", zIndex:999999}}>
          <div style={{fontSize:40, marginBottom:12}}>⚠️</div>
          <div style={{fontSize:16, fontWeight:900, marginBottom:8}}>Si è verificato un errore imprevisto</div>
          <div style={{fontSize:13, color:"#cbd5e1", marginBottom:20, maxWidth:340, lineHeight:1.4}}>
            L'errore è stato registrato nel Log (Impostazioni → Log). I dati già salvati in locale non sono stati toccati.
          </div>
          <button onClick={()=>{ this.setState({errore:null}); window.location.reload(); }}
            style={{background:"#3b82f6", border:"none", borderRadius:10, color:"#fff",
              padding:"12px 24px", fontWeight:800, fontSize:14, cursor:"pointer"}}>
            Ricarica l'app
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ═══════════════════════════════════════════════════════════════
// BottomNav — barra di navigazione in basso, come componente React
// vero e proprio (non più un div statico in index.html). Riceve
// screen/setScreen/T/accent da App e si ridisegna da sola quando
// cambiano — niente più window.__navGo né getElementById.
// ═══════════════════════════════════════════════════════════════
function BottomNav({ screen, setScreen, T, accent, onBeforeNavigate, onVaiOggi }) {
  const [oggi, setOggi] = useState(()=>new Date());
  useEffect(()=>{
    const aggiornaOggi = ()=>setOggi(new Date());
    const timer = window.setInterval(aggiornaOggi, 60_000);
    window.addEventListener("focus", aggiornaOggi);
    return ()=>{
      window.clearInterval(timer);
      window.removeEventListener("focus", aggiornaOggi);
    };
  }, []);
  const NAV_ITEMS = [
    { id: "cal", label: "Calendario" },
    { id: "report", icon: "📊", label: "Report" },
    { id: "modelli", icon: "📋", label: "Modelli" },
    { id: "settings", icon: "⚙", label: "Impostazioni" },
  ];
  return (
    <nav aria-label="Navigazione principale" style={{
      position: "fixed", left: 0, right: 0, bottom: 0, maxWidth: 480,
      margin: "0 auto", display: "flex", borderTop: `1px solid ${T.border}`,
      background: T.surface, zIndex: 100000, height: NAV_HEIGHT_CSS, boxSizing: "border-box",
    }}>
      {NAV_ITEMS.map(item => {
        const isActive = screen === item.id;
        return (
          <button key={item.id} onClick={() => {
            onBeforeNavigate?.();
            if(item.id==="cal") onVaiOggi?.();
            setScreen(item.id);
          }}
            aria-label={item.id==="cal" ? `Calendario — vai a oggi, ${oggi.toLocaleDateString("it-IT")}` : item.label}
            aria-current={isActive ? "page" : undefined}
            style={{
              flex: 1, background: "none", border: "none", padding: "2px 0",
              cursor: "pointer", display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 1, fontFamily: "system-ui,sans-serif",
            }}>
            <span aria-hidden="true" style={{
              fontSize: item.id==="cal" ? 24 : 16, lineHeight: 1, color: isActive ? accent : T.sub,
              fontWeight: item.id==="cal" ? 800 : undefined,
            }}>{item.id==="cal" ? oggi.getDate() : item.icon}</span>
            {item.id!=="cal"&&(
              <span style={{ fontSize: 9, lineHeight: 1, fontWeight: 700, color: isActive ? accent : T.sub }}>{item.label}</span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

// ═══════════════════════════════════════════════════════════════
// App.jsx — INDICE dell'app.
//
// Chiama useAppCore() per avere tutto lo stato e la logica, poi
// monta Core1 (Calendario + Report) e Core2 (Modelli + Impostazioni
// + Day Modal + DB Modal), e assembla la shell (barra di
// navigazione in basso, banner di errore).
//
// Per modificare una vista specifica, apri core1.jsx o core2.jsx.
// Per aggiungere nuovo stato condiviso, apri useAppCore.js.
// ═══════════════════════════════════════════════════════════════

function AppInterno({ session }){
  const C = useAppCore(session);
  const [errorePersistenzaLocale, setErrorePersistenzaLocale] = useState(null);
  const [importazioneCondivisa, setImportazioneCondivisa] = useState(null);
  useEffect(() => registraListenerPersistenzaLocale(setErrorePersistenzaLocale), []);
  const [allarmiDati, setAllarmiDati] = useState([]);
  const [dettagliAllarmeDati, setDettagliAllarmeDati] = useState(false);
  useEffect(() => registraListenerAllarmiDati(setAllarmiDati), []);
  const { calView, reportView, goPrevMonth, goNextMonth } = VistaCalendario({ C });
  const { modelliView, settingsView, dayModal, dbModal, salvaDisposizionePopup } = VistaModelli({ C });
  const [confermaCancellaEventiMese, setConfermaCancellaEventiMese] = useState(false);
  const [selCalCancella, setSelCalCancella] = useState(null);   // null = solo il calendario aperto
  const [selTurniCancella, setSelTurniCancella] = useState([]); // modelli scelti da eliminare nel mese
  const [confermaEliminaEventiRotazione, setConfermaEliminaEventiRotazione] = useState(false);
  const [confermaCancellaLogErrori, setConfermaCancellaLogErrori] = useState(false);

  // Indice (0..3) del giorno del ciclo di Reperibilità da cui far partire
  // la sequenza sulla data scelta a calendario: 0=Giorno 1, 1=Giorno 2,
  // 2=Giorno 3, 3=Giorno 4. Serve perché l'utente non parte per forza dal
  // Giorno 1 del ciclo, ma dal punto in cui si trova la sua turnazione.
  const [rotGiornoPartenza, setRotGiornoPartenza] = useState(0);

  const {
    today, store, setStore, loading, setLoading, year,
    setYear, month, setMonth, calId, setCalId, editMode,
    setEditMode, selectedCalIds, setSelectedCalIds, reportCalIds, setReportCalIds, selectedModelloIds,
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
    showImportaFotoDialog, setShowImportaFotoDialog, importFotoAttivo, setImportFotoAttivo, showImportaTurniJsonDialog, setShowImportaTurniJsonDialog, showModelloPicker, setShowModelloPicker,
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
    colByTime, colLabel, isRed, sundayColor, holidayColor, redBg, coloriUsatiTutti,
    getEvts, allEvts, dots, saveSettings, addCalendar, updateCalendar,
    deleteCalendar, computeEventFields, saveEvt, updateEvt, delEvt, delEvtiRotazioneDaData,
    delTutteEvtiRotazione, cancellaTuttiEventiMese, cancellaEventiMeseSelezione, calcMinuti, saveToSheets, syncSeAttivo, loadFromSheets,
    syncFromSheets, handleSave, handleLoad, handleSaveSheetsConfig, handleViewDbData, buildBackupPayload,
    handleExportSupabase, handleOpenImportSupabase, handleRestoreBackup, handleLogout, modelliOrdinati, gruppi, gruppiDelCalendario, ordineModelli, cambiaOrdineModelli, importsRecenti, calPersonaleId, calStellaId, modelliDelCalendario, rinumeraSottoinsieme, spostaModelloPuro,
    trascinaModelloPuro, salvaModifichePosizioni, moveH24, reorderModelli, ensureColoreRegistrato, registraValoreAutocomplete,
    registraValoriAutocomplete, rimuoviValoreAutocomplete, saveModello, deleteModello, addColoreExtra,
    removeColoreExtra, updateColoreExtraLabel, replaceColoreEverywhere, saveRotazione, deleteRotazione, updateGrigliaRotazione,
    inserisciEventoGenerico, normOrarioImport, trovaModelloPerTitoloOrario, isRigaProtrazione, tipoProtrazione, importaTurniPdfJson,
    delTuttiEventiImport, importaEventiSingoli, applyRotazione, getReportRange, splitColleghi, computeConteggioForReport,
    computeTurnazioneForReport, computeConteggio, computeIndennita, activeReports, inactiveTypes, addReport,
    removeReport, renameReport, moveReport, getConteggioConfig, updateConteggioConfig, applicaScelteReportModello, totaleTurni,
    setPrevGrid, REPORT_TEMPLATES, calcolaOrdineModelli, updateFascia,
  } = C;

  // Centralizza "scegli questo modello per il giorno aperto nel calendario":
  // usata sia cliccando un modello esistente nel picker "Scegli modello",
  // sia (subito dopo il salvataggio) per un modello appena creato al volo
  // dallo stesso picker — stessa identica logica in entrambi i casi, così
  // l'orario di fine è SEMPRE calcolato con calcFineModello (corretto anche
  // per 6h15/6h30, dove la fine dipende dall'inizio e non è un valore fisso
  // salvato sul modello) invece di rischiare di leggere un m.fine vuoto.
  function selezionaModelloPerGiorno(m){
    setForm({modelloId:m.id,shiftId:null,label:m.titolo,note:"",
      dur:m.tempo==="h24"?"allday":m.tempo==="6h15"?"fixed":m.tempo==="6h30"?"fixed30":"custom",
      tIn:m.inizio||"",tOut:calcFineModello(m)||m.fine||"",place:"",map:"",colorOvr:null,collega:"",auto:""});
    setShowModelloPicker(false);
  }

  return (
    <ContestoTendine.Provider value={{ordine:ordineModelli, cambiaOrdine:cambiaOrdineModelli, gruppi, gruppiDelCalendario, mainCalId, T, accent}}>
    <div style={{display:"flex",flexDirection:"column",height:"100dvh",background:T.bg,
      fontFamily:"system-ui,sans-serif",maxWidth:480,margin:"0 auto",overflow:"hidden"}}
      onClick={()=>pal&&setPal(null)}>
      {codaErrori.length>0 && (()=>{
        if(codaErrori.length===1){
          // Un solo errore: schermata semplice, con la checkbox di
          // silenziamento diretta (comportamento invariato).
          const err = codaErrori[0];
          let nonMostrarePiu = false;
          return (
            <div style={{position:"fixed",inset:0,zIndex:99999,background:"rgba(0,0,0,0.5)",
              display:"flex",alignItems:"center",justifyContent:"center",padding:20}}
              onClick={e=>e.stopPropagation()}>
              <div style={{background:"#fff",borderRadius:14,padding:20,maxWidth:380,width:"100%",
                boxShadow:"0 10px 40px rgba(0,0,0,0.3)"}}>
                <div style={{fontSize:15,fontWeight:900,color:"#000",marginBottom:8}}>⚠️ {err.contesto}</div>
                <div style={{maxHeight:"55vh",overflowY:"auto",marginBottom:14}}>
                  <SpiegazioneErrore messaggio={err.messaggio} contesto={err.contesto}/>
                </div>
                <div style={{fontSize:11,color:"#666",marginBottom:14}}>
                  Questo errore resta comunque salvato nel Log (Impostazioni → Log), riattivabile da lì in qualsiasi momento.
                </div>
                <label style={{display:"flex",alignItems:"center",gap:8,marginBottom:16,cursor:"pointer",fontSize:12,color:"#000"}}>
                  <input type="checkbox" defaultChecked={false}
                    onChange={e=>{ nonMostrarePiu = e.target.checked; }}
                    style={{width:16,height:16}}/>
                  Non mostrare più questo errore
                </label>
                <button onClick={()=>{
                    if(nonMostrarePiu) impostaSilenziamentoErrore(err.contesto, true);
                    setCodaErrori(prev=>prev.slice(1));
                  }}
                  style={{width:"100%",background:accent,border:"none",borderRadius:10,color:"#fff",
                    padding:"11px 0",fontWeight:800,fontSize:14,cursor:"pointer"}}>
                  OK
                </button>
              </div>
            </div>
          );
        }
        // Più errori accodati insieme (es. un ciclo con più righe fallite):
        // un'unica schermata con l'elenco, ciascuno espandibile per vedere
        // il dettaglio, un solo bottone OK per chiuderli tutti insieme —
        // invece di N popup identici da chiudere in sequenza.
        return <ModaleErroriMultipli errori={codaErrori} accent={accent}
          onChiudi={(contestiSilenziati)=>{
            contestiSilenziati.forEach(c=>impostaSilenziamentoErrore(c, true));
            setCodaErrori([]);
          }}/>;
      })()}
      {errorePersistenzaLocale && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="titolo-errore-persistenza"
          style={{position:"fixed",inset:0,zIndex:100001,background:"rgba(80,0,0,0.82)",
            display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
          <div style={{background:"#fff1f2",border:"3px solid #b91c1c",borderRadius:14,padding:20,
            maxWidth:390,width:"100%",boxShadow:"0 12px 50px rgba(0,0,0,0.5)",color:"#450a0a"}}>
            <div id="titolo-errore-persistenza" style={{fontSize:17,fontWeight:950,color:"#b91c1c",marginBottom:10}}>
              🛑 ERRORE CRITICO: SALVATAGGIO LOCALE
            </div>
            <div style={{fontSize:14,fontWeight:800,lineHeight:1.45,marginBottom:10}}>
              La modifica locale non è verificata. Tutte le scritture verso Supabase sono bloccate.
            </div>
            <div style={{fontSize:12,lineHeight:1.5,overflowWrap:"anywhere"}}>
              {errorePersistenzaLocale.chiave}: {errorePersistenzaLocale.messaggio}
            </div>
            <div style={{fontSize:12,fontWeight:700,marginTop:12}}>
              Non chiudere l’app finché il salvataggio locale non riesce di nuovo.
            </div>
          </div>
        </div>
      )}
      <style>{`
        /* feedback alla pressione: la riga si scurisce e rimpicciolisce appena la tocchi */
        [data-premi]{transition:transform .08s ease,opacity .08s ease;-webkit-tap-highlight-color:transparent}
        [data-premi]:active{transform:scale(.97);opacity:.6}
        @keyframes calSlideOutLeft { from { transform:translateX(0); opacity:1; } to { transform:translateX(-100%); opacity:0; } }
        @keyframes calSlideOutRight { from { transform:translateX(0); opacity:1; } to { transform:translateX(100%); opacity:0; } }
        @keyframes calSlideInLeft { from { transform:translateX(100%); opacity:0; } to { transform:translateX(0); opacity:1; } }
        @keyframes calSlideInRight { from { transform:translateX(-100%); opacity:0; } to { transform:translateX(0); opacity:1; } }
        @keyframes calSlideOutUp { from { transform:translateY(0); opacity:1; } to { transform:translateY(-100%); opacity:0; } }
        @keyframes calSlideOutDown { from { transform:translateY(0); opacity:1; } to { transform:translateY(100%); opacity:0; } }
        @keyframes calSlideInUp { from { transform:translateY(100%); opacity:0; } to { transform:translateY(0); opacity:1; } }
        @keyframes calSlideInDown { from { transform:translateY(-100%); opacity:0; } to { transform:translateY(0); opacity:1; } }
        .calOuterArrow{display:flex}
        @media (hover:none), (max-width:640px) {
          .calOuterArrow{display:none}
          .calSlideOutLeft { animation-name:calSlideOutUp !important; }
          .calSlideOutRight { animation-name:calSlideOutDown !important; }
          .calSlideInLeft { animation-name:calSlideInUp !important; }
          .calSlideInRight { animation-name:calSlideInDown !important; }
        }
      `}</style>
      {screen==="cal" && (
        <>
          <button className="calOuterArrow" onClick={goPrevMonth}
            style={{position:"fixed",left:"calc(50% - 320px)",top:"50%",transform:"translateY(-50%)",
              zIndex:50,width:44,height:44,borderRadius:"50%",border:"1px solid #e2e8f0",
              background:"#fff",color:"#334155",fontSize:22,fontWeight:900,
              alignItems:"center",justifyContent:"center",cursor:"pointer",
              boxShadow:"0 2px 8px rgba(0,0,0,0.15)"}}>‹</button>
          <button className="calOuterArrow" onClick={goNextMonth}
            style={{position:"fixed",right:"calc(50% - 320px)",top:"50%",transform:"translateY(-50%)",
              zIndex:50,width:44,height:44,borderRadius:"50%",border:"1px solid #e2e8f0",
              background:"#fff",color:"#334155",fontSize:22,fontWeight:900,
              alignItems:"center",justifyContent:"center",cursor:"pointer",
              boxShadow:"0 2px 8px rgba(0,0,0,0.15)"}}>›</button>
        </>
      )}
      {dbError && (
        <div style={{position:"fixed",top:8,left:"50%",transform:"translateX(-50%)",zIndex:9999,
          maxWidth:440,width:"calc(100% - 24px)",background:"#ef4444",color:"#fff",
          padding:"10px 14px",borderRadius:10,fontSize:12,fontWeight:700,
          boxShadow:"0 4px 16px rgba(0,0,0,0.25)",display:"flex",alignItems:"center",gap:8}}
          onClick={()=>setDbError("")}>
          <span style={{flex:1}}>{dbError}</span>
          <span style={{cursor:"pointer",opacity:0.8}}>✕</span>
        </div>
      )}
      {allarmiDati.length>0 && (()=>{
        const a = allarmiDati[0];
        return (
          <div role="status" style={{flexShrink:0,background:"#991b1b",color:"#fff",padding:"8px 12px",
            borderBottom:"2px solid #dc2626",fontSize:12,zIndex:100}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{flex:1,fontWeight:800,lineHeight:1.3}}>
                🚨 Turni mancanti in locale ({a.totale}){a.motivo ? ` · ${a.motivo}` : ""}
              </span>
              <button type="button" onClick={()=>setDettagliAllarmeDati(v=>!v)}
                style={{background:"rgba(255,255,255,0.18)",color:"#fff",border:"none",borderRadius:6,
                  padding:"4px 8px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                {dettagliAllarmeDati ? "Nascondi" : "Dettagli"}
              </button>
              <button type="button" onClick={()=>{ setDettagliAllarmeDati(false); confermaAllarmeDati(a.id); }}
                style={{background:"#fff",color:"#991b1b",border:"none",borderRadius:6,
                  padding:"4px 10px",fontSize:11,fontWeight:900,cursor:"pointer"}}>
                Chiudi
              </button>
            </div>
            {dettagliAllarmeDati && (
              <div style={{marginTop:6,background:"#fff",color:"#000",borderRadius:8,padding:"8px 10px",maxHeight:180,overflowY:"auto"}}>
                <div style={{fontWeight:700,marginBottom:4}}>{a.descrizione}</div>
                <div style={{fontSize:11,color:"#444",marginBottom:6}}>
                  {new Date(a.ts).toLocaleString("it-IT")}{a.contesto ? ` · ${a.contesto}` : ""}
                  {allarmiDati.length>1 ? ` · (+${allarmiDati.length-1} altri)` : ""}
                </div>
                {a.righe.map((r,i)=><div key={i} style={{padding:"1px 0",fontSize:12}}>{r}</div>)}
                {a.totale>a.righe.length && <div style={{padding:"2px 0",fontWeight:700}}>…e altri {a.totale-a.righe.length}</div>}
              </div>
            )}
          </div>
        );
      })()}
      <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",paddingBottom:NAV_HEIGHT_CSS}}>
        {screen==="cal"      && calView}
        {screen==="report"   && reportView}
        {screen==="modelli"  && modelliView}
        {screen==="settings" && settingsView}
      </div>
      <BottomNav screen={screen} setScreen={setScreen} T={T} accent={accent}
        onVaiOggi={()=>{
          const oggi = new Date();
          C.setYear(oggi.getFullYear());
          C.setMonth(oggi.getMonth());
        }}
        onBeforeNavigate={()=>{
          // I 4 tasti della barra di navigazione hanno sempre la precedenza:
          // qualsiasi popup/finestra/modale aperto nell'app va chiuso prima
          // di cambiare schermata (elenco esaustivo di tutti gli "show..."
          // usati come stato di visibilità di un modale in App).
          // "Chiudere" qui significa solo nascondere la UI: lo stato dei
          // form (comprese le scelte già fatte su categorie/report) resta
          // quello attuale in memoria, non viene azzerato né scartato — se
          // l'utente non ha ancora premuto "Salva" le modifiche restano solo
          // locali fino al salvataggio, esattamente come premendo la ✕.
          if(dayKey){ setDayKey(null); setForm(null); setPal(null); }
          if(showDbModal) setShowDbModal(false);
          if(showBackupsModal) setShowBackupsModal(false);
          if(showLocalDataModal) setShowLocalDataModal(false);
          if(showModelloEditor) setShowModelloEditor(false);
          if(showSortMenu) setShowSortMenu(false);
          if(showModelForm) setShowModelForm(false);
          if(showColorAssignPicker) setShowColorAssignPicker(false);
          if(showAddColorPicker) setShowAddColorPicker(false);
          if(showEditFasciaColor) setShowEditFasciaColor(false);
          if(showRotForm) setShowRotForm(false);
          if(showRotDetail) setShowRotDetail(false);
          if(showApplyRotDialog) setShowApplyRotDialog(false);
          if(showDeleteRotEvtDialog) setShowDeleteRotEvtDialog(false);
          if(showImportaFotoDialog) setShowImportaFotoDialog(false);
          if(showImportaTurniJsonDialog) setShowImportaTurniJsonDialog(false);
          if(showModelloPicker) setShowModelloPicker(false);
          if(showRotazionePicker) setShowRotazionePicker(false);
          if(showMeseReportPicker) setShowMeseReportPicker(false);
          if(showReportModelliPicker) setShowReportModelliPicker(false);
          if(showFasciaColorPicker) setShowFasciaColorPicker(false);
        }} />
      <EsitoImportSupabase T={T}/>
      <AvvisoSupabase T={T}/>
      {banner&&<div style={{position:"fixed",bottom:`calc(${NAV_HEIGHT_CSS} + 84px)`,left:"50%",transform:"translateX(-50%)",
        background:"rgba(0,0,0,0.75)",color:"#fff",padding:"6px 16px",
        borderRadius:20,fontSize:12,zIndex:9999,pointerEvents:"none"}}>{banner}</div>}
      <DialogoScarica T={T}/>
      {importazioneCondivisa?.tipo==="rotazioni"&&(
        <ImportaRotazioniCondivise T={T} accent={accent} file={importazioneCondivisa.file}
          rotazioni={C.rotazioni}
          onClose={()=>setImportazioneCondivisa(null)}
          onImport={async(nuove)=>{
            C.setRotazioni(prev=>[...prev,...nuove]);
            return nuove.length;
          }}/>
      )}
      <RiceviDocumento T={T} accent={accent} store={store}
        sospeso={!!importazioneCondivisa}
        onImportFile={setImportazioneCondivisa}/>
      {confermaCancellaEventiMese&&(()=>{
        // Scelta multipla di CALENDARI e TURNI (modelli) da eliminare nel mese
        // aperto. I turni elencati sono quelli realmente presenti nei calendari
        // selezionati, col numero di eventi. Nulla e' selezionato di default
        // tra i turni: bisogna sceglierli esplicitamente.
        const VUOTO = "__nessuno__";
        const prefissoMese = `${year}-${String(month+1).padStart(2,"0")}-`;
        const calSel = selCalCancella ?? [calId];
        const conteggi = {};
        Object.entries(store.events||{}).forEach(([dk,calMap])=>{
          if(!dk.startsWith(prefissoMese)) return;
          calSel.forEach(cid=>{
            (calMap?.[cid]||[]).forEach(e=>{ const k=e.modelloId||VUOTO; conteggi[k]=(conteggi[k]||0)+1; });
          });
        });
        const opzioni = Object.keys(conteggi)
          .map(id=>({id, titolo: id===VUOTO ? "(senza modello)" : (modelli.find(m=>m.id===id)?.titolo || "(modello eliminato)"), n: conteggi[id]}))
          .sort((x,y2)=>{ const p=id=>id===VUOTO ? -1 : (modelliOrdinati.findIndex(m=>m.id===id)+1 || 1e9); return p(x.id)-p(y2.id); });
        const turniSel = selTurniCancella.filter(id=>conteggi[id]);
        const totale = turniSel.reduce((t,id)=>t+conteggi[id],0);
        const tuttiSel = opzioni.length>0 && turniSel.length===opzioni.length;
        const chiudi = ()=>{ setConfermaCancellaEventiMese(false); setSelCalCancella(null); setSelTurniCancella([]); };
        const toggleCal = cid=>setSelCalCancella(calSel.includes(cid) ? calSel.filter(x=>x!==cid) : [...calSel,cid]);
        const toggleTurno = id=>setSelTurniCancella(turniSel.includes(id) ? turniSel.filter(x=>x!==id) : [...turniSel,id]);
        const riga = (key, attivo, onClick, contenuto)=>(
          <div key={key} onClick={onClick}
            style={{display:"flex",alignItems:"center",gap:10,padding:"8px 10px",borderRadius:10,cursor:"pointer",
              marginBottom:6,background:attivo?T.s2:"transparent",border:`1px solid ${attivo?"#ef4444":T.border}`}}>
            <div style={{width:20,height:20,borderRadius:6,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
              border:`2px solid ${attivo?"#ef4444":T.border}`,background:attivo?"#ef4444":"transparent"}}>
              {attivo&&<span style={{color:"#fff",fontSize:13,fontWeight:900}}>✓</span>}
            </div>
            {contenuto}
          </div>
        );
        const etichetta = {fontSize:11,fontWeight:800,color:T.sub,margin:"4px 0 6px"};
        const puoEliminare = calSel.length>0 && totale>0;
        return (
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:100001,
            display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
            onClick={e=>{e.stopPropagation();chiudi();}}>
            <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:340,padding:20,
              maxHeight:"85vh",overflowY:"auto"}}
              onClick={e=>e.stopPropagation()}>
              <div style={{fontSize:15,fontWeight:800,color:T.text,marginBottom:14,textAlign:"center"}}>
                Elimina eventi di {NOMI_MESI_IT[month]} {year}
              </div>

              <div style={etichetta}>CALENDARI</div>
              {store.calendars.map(c=>riga(c.id, calSel.includes(c.id), ()=>toggleCal(c.id),
                <>
                  <div style={{width:10,height:10,borderRadius:"50%",background:c.color,flexShrink:0}}/>
                  <span style={{fontSize:13,fontWeight:700,color:T.text}}>{c.name}</span>
                </>
              ))}

              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:10}}>
                <div style={etichetta}>TURNI</div>
                {opzioni.length>0&&(
                  <button onClick={()=>setSelTurniCancella(tuttiSel?[]:opzioni.map(o=>o.id))}
                    style={{background:"none",border:"none",color:accent,fontSize:12,fontWeight:800,cursor:"pointer"}}>
                    {tuttiSel?"Deseleziona tutti":"Seleziona tutti"}
                  </button>
                )}
              </div>
              {opzioni.length===0&&(
                <div style={{fontSize:12,color:T.sub,textAlign:"center",padding:"10px 0"}}>Nessun evento nel mese sui calendari scelti</div>
              )}
              {opzioni.map(o=>riga(o.id, turniSel.includes(o.id), ()=>toggleTurno(o.id),
                <>
                  <span style={{flex:1,fontSize:13,fontWeight:700,color:T.text}}>{o.titolo}</span>
                  <span style={{fontSize:12,fontWeight:800,color:T.sub}}>{o.n}</span>
                </>
              ))}

              <div style={{display:"flex",gap:8,marginTop:14}}>
                <button onClick={chiudi}
                  style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                    color:T.text,padding:"11px 0",cursor:"pointer",fontWeight:800,fontSize:13}}>
                  Annulla
                </button>
                <button disabled={!puoEliminare}
                  onClick={()=>{
                    if(!puoEliminare) return;
                    const cals = calSel, turni = turniSel;
                    chiudi();
                    cancellaEventiMeseSelezione(year, month, cals, turni);
                  }}
                  style={{flex:1,background:"#ef4444",border:"none",borderRadius:10,color:"#fff",
                    padding:"11px 0",fontWeight:800,fontSize:13,
                    cursor:puoEliminare?"pointer":"default",opacity:puoEliminare?1:0.4}}>
                  Elimina{puoEliminare?` (${totale})`:""}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {dayModal}
      {dbModal}
      {salvaDisposizionePopup}
      {showModelForm&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.75)",zIndex:600,
          display:"flex",alignItems:"flex-end"}}
          onClick={e=>{if(e.target===e.currentTarget)setShowModelForm(false);}}>
          <div style={{background:T.surface,borderRadius:"18px 18px 0 0",width:"100%",
            maxWidth:480,margin:"0 auto",maxHeight:"92vh",overflowY:"auto"}}
            onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"16px 16px 0"}}>
              <button onClick={()=>setShowModelForm(false)}
                style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer",padding:4}}>‹</button>
              <div style={{fontSize:16,fontWeight:900,color:T.text}}>
                {editModello?"Modifica modello":"Nuovo modello"}
              </div>
              <div style={{width:32}}/>
            </div>
            <ModelForm T={T} form={modelForm} setForm={setModelForm} accent={accent} dark={dark}
              fasceAutomatiche={fasceAutomatiche} modelli={modelli} coloriExtra={coloriExtra} coloriUsatiTutti={coloriUsatiTutti()}
              onColoreNome={ensureColoreRegistrato}
              reports={store.reports||[]} getConteggioConfig={getConteggioConfig} updateConteggioConfig={updateConteggioConfig}
              onApplicaScelteReport={(scelte)=>applicaScelteReportModello(modelForm, scelte)}
              suggerimentiTitolo={autocompleteValori.titolo} suggerimentiNomeVis={autocompleteValori.nome_visualizzato}
              onRimuoviSuggerimento={rimuoviValoreAutocomplete}
              calendari={store.calendars} eventi={store.events}
              onCopia={async(calIdsDestinazione)=>{
                // Crea una copia indipendente del modello in ciascun calendario scelto,
                // riusando saveModello (che gestisce ordinamento, colori e sync).
                // Il modello originale non viene toccato. visibileAncheIn ESCLUSO
                // apposta: una copia è un modello nuovo e indipendente, non deve
                // ereditare i calendari di sola-visualizzazione dell'originale.
                const { id:_idOriginale, visibileAncheIn:_visAnchInOriginale, ...datiSenzaId } = modelForm;
                const ok = [], errori = [];
                for(const cid of calIdsDestinazione){
                  const nomeCal = store.calendars.find(c=>c.id===cid)?.name || cid;
                  try{
                    const esito = await saveModello({...datiSenzaId, calendarId:cid, silenzioso:true});
                    if(esito?.ok) ok.push(nomeCal); else errori.push(nomeCal);
                  }catch(e){ errori.push(nomeCal); }
                }
                return (ok.length?`✅ Copiato in: ${ok.join(", ")}. `:"")+(errori.length?`❌ Errore in: ${errori.join(", ")}.`:"");
              }}
              onSposta={editModello?async(cid)=>{
                // Sposta (non copia): cambia il calendario proprietario del modello
                // esistente. Gli eventi già inseriti restano nei loro calendari.
                const nomeCal = store.calendars.find(c=>c.id===cid)?.name || cid;
                try{
                  const vis = (modelForm.visibileAncheIn||[]).filter(x=>x!==cid);
                  const esito = await saveModello({...modelForm,id:editModello.id,calendarId:cid,visibileAncheIn:vis,silenzioso:true});
                  if(esito?.ok){
                    setModelForm(f=>({...f,calendarId:cid,visibileAncheIn:vis,visibileAncheInOrig:vis}));
                    return `✅ Spostato in: ${nomeCal}.`;
                  }
                  return `❌ Errore nello spostamento in ${nomeCal}.`;
                }catch(e){ return `❌ Errore: ${e?.message||e}`; }
              }:null}
              onSave={async()=>{
                // try/catch qui: un ErrorBoundary React NON intercetta le
                // eccezioni dentro handler async come questo (sono fuori dal
                // ciclo di rendering) — senza questo blocco, un errore come
                // "Cannot read properties of undefined" dentro saveModello
                // sparisce silenziosamente in console (Uncaught in promise)
                // senza che l'utente veda nulla, e il form resta aperto senza
                // spiegazioni. Ora qualsiasi eccezione, attesa o no, arriva
                // comunque al modale di errore standard dell'app.
                try{
                  const { scelteReport, ...datiModello } = modelForm; // le scelte dei report non fanno parte del modello
                  const esito = await saveModello({...datiModello,id:editModello?.id});
                  if(esito?.ok){
                    // Scelte fatte nei report DURANTE la creazione (il modello non aveva ancora un id): si applicano ora, in una sola scrittura.
                    if(scelteReport && esito.modello) applicaScelteReportModello(esito.modello, scelteReport);
                    setShowModelForm(false);
                    // Se il form era stato aperto dal picker "Scegli modello"
                    // (creazione/modifica al volo mentre si sceglieva un
                    // modello per un evento), il modello appena salvato -
                    // già con sortOrder assegnato da saveModello - viene
                    // collegato SUBITO come evento del giorno corrente,
                    // esattamente come se l'utente lo avesse cliccato dalla
                    // lista: niente più "chiudo il form, riapro il picker,
                    // ricerco il modello appena creato e lo clicco di nuovo"
                    // (un passaggio in più che, oltre a essere ridondante,
                    // lasciava l'evento senza l'orario di fine calcolato).
                    // Se il form era stato aperto dalla lista Modelli, si
                    // resta semplicemente sulla lista (nessun picker né
                    // evento da creare).
                    if(origineModelForm==="picker" && esito.modello){
                      selezionaModelloPerGiorno(esito.modello);
                    }
                  } else {
                    segnalaErrore(esito?.errore||"Errore sconosciuto", "Salvataggio modello");
                    alert("Errore nel salvataggio del modello: "+(esito?.errore?.message||esito?.errore||"errore sconosciuto")+"\n\nIl modello NON è stato salvato, controlla i dati e riprova.");
                  }
                }catch(e){
                  segnalaErrore(e, "Salvataggio modello (errore imprevisto)");
                  alert("Si è verificato un errore imprevisto salvando il modello. L'errore è stato registrato nel Log (Impostazioni → Log). Il modello potrebbe NON essere stato salvato: controlla in \"Modelli\" e riprova.");
                }
              }}/>
          </div>
        </div>
      )}
      {showRotazionePicker&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.85)",zIndex:500,
          display:"flex",flexDirection:"column"}}>
          {!showRotDetail?(
            <>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                padding:"16px 16px 8px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
                <button onClick={()=>setShowRotazionePicker(false)}
                  style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>‹</button>
                <div style={{fontSize:16,fontWeight:900,color:T.text}}>Scegli rotazione</div>
                <div style={{width:32}}/>
              </div>
              <div style={{flex:1,overflowY:"auto",padding:12,background:T.bg}}>
                {rotazioni.length===0&&(
                  <div style={{textAlign:"center",padding:"40px 24px",color:T.sub}}>
                    <div style={{fontSize:36,marginBottom:10}}>🔄</div>
                    <div style={{fontSize:15,fontWeight:700,color:T.text,marginBottom:6}}>Nessuna rotazione</div>
                  </div>
                )}
                <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden"}}>
                  {rotazioni.map((r,i,arr)=>{
                    const tipoLabel=r.tipo==="domeniche"?"🗓 Domeniche 1/4":r.tipo==="reperibilita"?"📞 Reperibilità":r.tipo==="nlrs_scalante"?"📅 RS/NL Scalante":"🗓️ Personalizzata";
                    return (
                      <div key={r.id} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                        <div onClick={()=>{
                          if(r.tipo==="domeniche"||r.tipo==="nlrs_scalante"||r.tipo==="reperibilita"||r.tipo==="personalizzata"){
                            setRotGiornoPartenza(0);
                            setShowApplyRotDialog(r);
                          } else {
                            setShowRotDetail(r);
                          }
                        }}
                          style={{display:"flex",alignItems:"center",padding:"14px 16px",cursor:"pointer"}}>
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontSize:16,fontWeight:800,color:T.text}}>{r.titolo||"Senza nome"}</div>
                            <div style={{fontSize:13,color:T.sub,marginTop:2}}>{tipoLabel}{r.dataInizio?` · dal ${r.dataInizio}`:""}</div>
                          </div>
                          <span style={{color:T.sub,fontSize:14}}>›</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ):(
            <>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                padding:"16px 16px 8px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
                <button onClick={()=>setShowRotDetail(null)}
                  style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>‹</button>
                <div style={{fontSize:16,fontWeight:900,color:T.text}}>{showRotDetail.titolo||"Rotazione"}</div>
                <button onClick={()=>{
                  const r=showRotDetail;
                  let modelloScelto=null;
                  if(r.tipo==="personalizzata"){
                    modelloScelto=modelli.find(m=>m.id===r.griglia?.[dayKey])||null;
                  } else if(r.tipo==="domeniche"){
                    const [di,dm,dd]=r.dataInizio.split("-").map(Number);
                    const inizio=new Date(di,dm-1,dd);
                    let prima=new Date(inizio);
                    while(prima.getDay()!==0) prima.setDate(prima.getDate()+1);
                    const [ty,tm,td]=dayKey.split("-").map(Number);
                    const target=new Date(ty,tm-1,td);
                    const diffMs=target-prima;
                    const diffSett=Math.floor(diffMs/(7*24*60*60*1000));
                    if(diffSett>=0&&target.getDay()===0){
                      const isLav=(diffSett%4)===0;
                      modelloScelto=modelli.find(m=>m.id===(isLav?r.modellaLavoroId:r.modelloNLId))||null;
                    }
                  } else if(r.tipo==="nlrs_scalante"||r.tipo==="reperibilita"){
                    modelloScelto=modelli.find(m=>m.id===(r.modelloNLId||r.modelloRSId))||null;
                  }
                  if(!modelloScelto){
                    alert("Nessun modello previsto per questo giorno dalla rotazione");
                    return;
                  }
                  setForm({
                    modelloId:modelloScelto.id,
                    rotazioneId:r.id,
                    shiftId:null,
                    label:modelloScelto.titolo,
                    note:"",
                    dur:modelloScelto.tempo==="h24"?"allday":modelloScelto.tempo==="6h15"?"fixed":modelloScelto.tempo==="6h30"?"fixed30":"custom",
                    tIn:modelloScelto.inizio||"",
                    tOut:calcFineModello(modelloScelto)||modelloScelto.fine||"",
                    place:"",map:"",colorOvr:null,collega:"",auto:"",
                    protPagFine:"",protRecFine:"",
                    protMenoRecIn:"",protMenoRecOut:"",
                  });
                  setShowRotDetail(null);
                  setShowRotazionePicker(false);
                }} style={{background:accent,border:"none",borderRadius:8,
                  color:getContrastTextColor(accent),fontSize:13,fontWeight:800,padding:"6px 14px",cursor:"pointer"}}>
                  Fatto
                </button>
              </div>
              <div style={{flex:1,minHeight:0,overflow:"hidden",background:T.bg,display:"flex",flexDirection:"column"}}>
                {(()=>{
                  const modelliDelCalRot2 = modelliOrdinati.filter(m=>(m.calendarId||mainCalId)===calId);
                  return (<>
                {showRotDetail.tipo==="domeniche"&&(
                  <DomenicheView rot={showRotDetail} T={T} accent={accent} modelli={modelliDelCalRot2} fasceAutomatiche={fasceAutomatiche} onUpdate={()=>{}}/>
                )}
                {showRotDetail.tipo==="reperibilita"&&(
                  <ReperibilitaView rot={showRotDetail} T={T} accent={accent} modelli={modelliDelCalRot2}/>
                )}
                {showRotDetail.tipo==="nlrs_scalante"&&(
                  <NLRSScalanteView rot={showRotDetail} T={T} accent={accent} modelli={modelliDelCalRot2}/>
                )}
                {showRotDetail.tipo==="personalizzata"&&(
                  <div style={{flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
                    <GrigliaRotazione rot={showRotDetail} T={T} accent={accent} modelli={modelliDelCalRot2} fasceAutomatiche={fasceAutomatiche} sundayColor={sundayColor} onUpdate={()=>{}}/>
                  </div>
                )}
                  </>);
                })()}
              </div>
            </>
          )}
        </div>
      )}
      {showModelloPicker&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.85)",zIndex:500,
          display:"flex",flexDirection:"column"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
            padding:"16px 16px 8px",background:T.surface,borderBottom:`1px solid ${T.border}`}}>
            <button onClick={()=>{setShowModelloPicker(false);setQuickModeModello(null);}}
              style={{background:"none",border:"none",color:T.sub,fontSize:22,cursor:"pointer"}}>‹</button>
            <div style={{fontSize:16,fontWeight:900,color:T.text}}>
              {showModelloPicker==="quick"?(quickModeModello?"Tocca i giorni da riempire":"Scegli modello da applicare"):"Scegli modello"}
            </div>
            {showModelloPicker==="quick"&&!quickModeModello?(
              <div style={{display:"flex",gap:6,alignItems:"center"}}>
                <PulsanteOrdineAB ordine={ordineModelli} onCambia={cambiaOrdineModelli} T={T} accent={accent}/>
                <button onClick={()=>setShowImportaFotoDialog(true)} title="Importa da PDF o foto"
                  style={{background:"none",border:"none",color:accent,fontSize:20,cursor:"pointer",width:32}}>📷</button>
                <button onClick={()=>setShowImportaTurniJsonDialog(true)}
                  style={{background:"none",border:"none",color:accent,fontSize:20,cursor:"pointer",width:32}}>📋</button>
                <button onClick={()=>setConfermaCancellaEventiMese(true)}
                  style={{background:"none",border:"none",color:"#ef4444",fontSize:20,cursor:"pointer",width:32}}>🗑️</button>
              </div>
            ):showModelloPicker!=="quick"?(
              <div style={{display:"flex",gap:6,alignItems:"center"}}>
              <PulsanteOrdineAB ordine={ordineModelli} onCambia={cambiaOrdineModelli} T={T} accent={accent}/>
              <button onClick={()=>{
                  setEditModello(null);
                  setModelForm({titolo:"",tempo:"personalizzato",inizio:"",fine:"",coloreCustom:null,posizione:"",
                    calendarId: calId||mainCalId||null});
                  setOrigineModelForm("picker");
                  setShowModelForm(true);
                  setShowModelloPicker(false);
                }}
                title="Nuovo modello"
                style={{background:"none",border:"none",color:accent,fontSize:24,cursor:"pointer",width:32,fontWeight:900}}>+</button>
              </div>
            ):(
              <div style={{width:32}}/>
            )}
          </div>
          {showModelloPicker==="quick"&&quickModeModello&&(
            <div style={{padding:"10px 16px",background:"#0f172a",color:"#fff",fontSize:13,
              display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <span>Modello attivo: <strong>{modelli.find(m=>m.id===quickModeModello)?.titolo}</strong></span>
              <button onClick={()=>{setShowModelloPicker(false);}}
                style={{background:"#fff",border:"none",borderRadius:8,padding:"6px 12px",
                  fontWeight:800,fontSize:12,cursor:"pointer"}}>Fine</button>
            </div>
          )}
          <div style={{flex:1,overflowY:"auto",padding:"12px 12px calc(12px + env(safe-area-inset-bottom, 0px) + 70px)",background:T.bg}}>
            {modelli.length===0&&(
              <div style={{textAlign:"center",padding:"40px 24px",color:T.sub}}>
                <div style={{fontSize:36,marginBottom:10}}>📋</div>
                <div style={{fontSize:15,fontWeight:700,color:T.text,marginBottom:6}}>Nessun modello</div>
                <div style={{fontSize:13}}>Crea il tuo primo modello turno</div>
              </div>
            )}
            {(()=>{
              const modelliPicker = modelliOrdinati.filter(m=>{
                const mcid = m.calendarId||mainCalId;
                return !calId || mcid===calId;
              });
              if(modelliPicker.length===0) return null;
              return (
              <CercaModelli T={T}>{(filtra,cercando)=>{
              const modelliFiltrati = filtra(modelliPicker);
              if(modelliFiltrati.length===0) return <NessunModello T={T}/>;
              return (
              <ElencoModelliTendine perTitolo chiave="scegli" modelli={modelliFiltrati} ordine={ordineModelli} calId={calId} mainCalId={mainCalId}
                gruppiDelCalendario={gruppiDelCalendario} gruppi={gruppi} cercando={cercando} T={T}
                renderRiga={(m,i,arr)=>{
                  const c=m.coloreCustom||colByTime(m.inizio);
                  const durata=m.tempo==="h24"?"H24"
                    :m.tempo==="6h15"&&m.inizio?`${m.inizio} - ${calcFine6h15(m.inizio)} • 6h 15m`:m.tempo==="6h30"&&m.inizio?`${m.inizio} - ${calcFine6h30(m.inizio)} • 6h 30m`
                    :m.inizio&&m.fine?`${m.inizio} - ${m.fine} • ${formattaDurataHM(calcDurata(m.inizio,m.fine))}`
                    :m.inizio?m.inizio:"";
                  return (
                    <div key={m.id} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                      <div onClick={()=>{
                        if(showModelloPicker==="quick"){
                          setQuickModeModello(m.id);
                          return;
                        }
                        selezionaModelloPerGiorno(m);
                      }} style={{display:"flex",alignItems:"center",padding:"12px 14px",cursor:"pointer"}}>
                        <div style={{width:36,height:36,borderRadius:10,background:c+"33",
                          border:`2px solid ${c}`,display:"flex",alignItems:"center",justifyContent:"center",
                          flexShrink:0,marginRight:12}}>
                          <div style={{width:14,height:14,borderRadius:"50%",background:c}}/>
                        </div>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontSize:17,fontWeight:800,color:T.text,overflow:"hidden",
                            textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.titolo||"Senza nome"}</div>
                          <div style={{fontSize:16,color:T.sub,marginTop:1}}>{durata}</div>
                        </div>
                        <span style={{color:T.sub,fontSize:14}}>›</span>
                      </div>
                    </div>
                  );
                }}/>
              );
              }}</CercaModelli>
              );
            })()}
            {(activeCal?.shifts||[]).length>0&&(
              <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,overflow:"hidden",marginBottom:12}}>
                {activeCal.shifts.map((s,i,arr)=>(
                  <div key={s.id} style={{borderBottom:i<arr.length-1?`1px solid ${T.border}`:"none"}}>
                    <div onClick={()=>{
                      setForm({modelloId:null,shiftId:s.id,label:s.label,note:"",dur:"allday",
                        tIn:"",tOut:"",place:"",map:"",colorOvr:null,collega:"",auto:""});
                      setShowModelloPicker(false);
                    }} style={{display:"flex",alignItems:"center",padding:"12px 14px",cursor:"pointer"}}>
                      <div style={{width:36,height:36,borderRadius:10,background:s.color+"33",
                        border:`2px solid ${s.color}`,display:"flex",alignItems:"center",justifyContent:"center",
                        flexShrink:0,marginRight:12}}>
                        <div style={{width:14,height:14,borderRadius:"50%",background:s.color}}/>
                      </div>
                      <div style={{flex:1,fontSize:14,fontWeight:800,color:T.text}}>{s.label}</div>
                      <span style={{color:T.sub,fontSize:14}}>›</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {showModelloPicker!=="quick"&&(
              <>
                <div onClick={()=>{
                  setForm({modelloId:null,shiftId:null,label:"",note:"",dur:"allday",
                    tIn:"",tOut:"",place:"",map:"",colorOvr:null,collega:"",auto:""});
                  setShowModelloPicker(false);
                }} style={{display:"flex",alignItems:"center",justifyContent:"center",padding:"12px 14px",
                  background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,cursor:"pointer",
                  color:T.sub,fontSize:13,fontWeight:700,marginBottom:12}}>
                  Evento libero (senza modello)
                </div>
                <button onClick={()=>{
                  setEditModello(null);
                  // FIX: qui mancava calendarId — a differenza degli altri due
                  // punti dell'app dove si crea un modello (lista Modelli),
                  // questo passava sempre calendarId esplicito. Senza,
                  // saveModello ripiegava su calId/mainCalId che, in certi
                  // percorsi (es. entrando in modalità Modifica "M" senza
                  // calendari selezionati), possono essere entrambi vuoti,
                  // causando un modello salvato senza calendario valido.
                  setModelForm({titolo:"",tempo:"personalizzato",inizio:"",fine:"",coloreCustom:null,posizione:"",
                    calendarId: calId||mainCalId||null});
                  setOrigineModelForm("picker");
                  setShowModelForm(true);
                  setShowModelloPicker(false);
                }} style={{width:"100%",background:accent,border:"none",borderRadius:14,
                  color:getContrastTextColor(accent),padding:"14px 0",cursor:"pointer",fontWeight:800,fontSize:15}}>
                  + Nuovo modello
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {showDeleteRotEvtDialog && (
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.8)",zIndex:600,
          display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
          onClick={()=>setShowDeleteRotEvtDialog(null)}>
          <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:360,
            padding:20,boxShadow:"0 8px 32px rgba(0,0,0,0.3)"}}
            onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:8}}>Eliminare evento</div>
            <div style={{fontSize:13,color:T.sub,marginBottom:16}}>
              Questo evento fa parte di una rotazione. Cosa vuoi eliminare?
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:12}}>
              <button onClick={async()=>{
                  const {evt,dKey,cId}=showDeleteRotEvtDialog;
                  setShowDeleteRotEvtDialog(null);
                  await delEvt(dKey,cId,evt.id);
                }}
                style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                  color:T.text,padding:"10px 12px",cursor:"pointer",fontWeight:700,fontSize:13,textAlign:"left"}}>
                Solo questa giornata
              </button>
              <button onClick={async()=>{
                  const {evt,dKey,cId}=showDeleteRotEvtDialog;
                  const n = parseInt(window.prompt("Quante ripetizioni vuoi eliminare (da questa data in poi)?","1"))||0;
                  setShowDeleteRotEvtDialog(null);
                  if(n>0) await delEvtiRotazioneDaData(evt.rotazioneId, dKey, cId, n);
                }}
                style={{background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                  color:T.text,padding:"10px 12px",cursor:"pointer",fontWeight:700,fontSize:13,textAlign:"left"}}>
                Solo N ripetizioni da questa data
              </button>
              <button onClick={()=>setConfermaEliminaEventiRotazione(true)}
                style={{background:"#ef444422",border:"1px solid #ef4444",borderRadius:10,
                  color:"#ef4444",padding:"10px 12px",cursor:"pointer",fontWeight:700,fontSize:13,textAlign:"left"}}>
                Tutti gli eventi della rotazione
              </button>
            </div>
            {confermaEliminaEventiRotazione&&(
              <ConfermaEliminazione T={T} testo="Eliminare TUTTI gli eventi di questa rotazione?"
                onConferma={async()=>{
                  const {evt,cId}=showDeleteRotEvtDialog;
                  setConfermaEliminaEventiRotazione(false);
                  setShowDeleteRotEvtDialog(null);
                  await delTutteEvtiRotazione(evt.rotazioneId, cId);
                }}
                onAnnulla={()=>setConfermaEliminaEventiRotazione(false)}/>
            )}
            <button onClick={()=>setShowDeleteRotEvtDialog(null)}
              style={{width:"100%",background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                color:T.sub,padding:"10px 0",cursor:"pointer",fontWeight:700,fontSize:12}}>
              Annulla
            </button>
          </div>
        </div>
      )}
      {(showImportaFotoDialog || importFotoAttivo || ["personale","stella"].includes(importazioneCondivisa?.tipo)) && (
        <ImportaFotoDialog T={T}
          chiuso={!showImportaFotoDialog}
          onAttivita={setImportFotoAttivo} accent={accent} dark={dark}
          destinazione={importazioneCondivisa?.destinazione}
          modelliDi={(id)=>modelliOrdinati.filter(m=>(m.calendarId||mainCalId)===id)}
          modelliPersonali={modelliOrdinati.filter(m=>(m.calendarId||mainCalId)===calPersonaleId)}
          modelliStella={modelliOrdinati.filter(m=>(m.calendarId||mainCalId)===calStellaId)}
          nomeCalPersonale={store.calendars.find(c=>c.id===calPersonaleId)?.name||"(non trovato)"}
          nomeCalStella={store.calendars.find(c=>c.id===calStellaId)?.name||"(non trovato)"}
          importsRecenti={importsRecenti
            .filter(i=>i.calendarId===calPersonaleId||i.calendarId===calStellaId||i.calendarId===importazioneCondivisa?.destinazione?.calId)
            .map(i=>({...i, calName: store.calendars.find(c=>c.id===i.calendarId)?.name||""}))}
          year={year} month={month}
          initialFile={importazioneCondivisa?.file}
          initialTipo={importazioneCondivisa?.tipo}
          onClose={()=>{setShowImportaFotoDialog(false);setImportazioneCondivisa(null);}}
          attesaPopup={codaErrori.length>0}
          onConfirm={async(righeValide, tipoTabella, destinazione)=>{
            const n = await importaEventiSingoli(righeValide, tipoTabella, destinazione);
            return n;
          }}
          onDeleteImport={async(importId, calendarId)=>{
            return await delTuttiEventiImport(importId, calendarId);
          }}
          onSalvaConfronto={(importId, confronto)=>C.salvaConfrontoImportazione(importId, confronto)}/>
      )}
      {(showImportaTurniJsonDialog || importazioneCondivisa?.tipo==="json") && (
        <ImportaTurniJsonDialog T={T} accent={accent} dark={dark}
          importsRecenti={importsRecenti.filter(i=>i.calendarId===calId)}
          year={year} month={month}
          initialFile={importazioneCondivisa?.tipo==="json" ? importazioneCondivisa.file : null}
          onClose={()=>{setShowImportaTurniJsonDialog(false);setImportazioneCondivisa(null);}}
          onConfirm={async(righeJson)=>{
            const esito = await importaTurniPdfJson(righeJson);
            return esito;
          }}
          onDeleteImport={async(importId)=>{
            await delTuttiEventiImport(importId, calId);
          }}/>
      )}
      {showApplyRotDialog && (
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:NAV_HEIGHT_CSS,background:"rgba(0,0,0,0.8)",zIndex:600,
          display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
          onClick={()=>setShowApplyRotDialog(null)}>
          <div style={{background:T.surface,borderRadius:16,width:"100%",maxWidth:360,
            padding:20,boxShadow:"0 8px 32px rgba(0,0,0,0.3)"}}
            onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:16,fontWeight:900,color:T.text,marginBottom:8}}>Applica Rotazione</div>
            <div style={{fontSize:13,color:T.sub,marginBottom:16}}>
              Stai applicando la rotazione <strong>{showApplyRotDialog.titolo||"Senza nome"}</strong> a partire dal {fmtDataIT(dayKey)}
              {showApplyRotDialog.tipo==="nlrs_scalante"?" (primo RS)"
                :showApplyRotDialog.tipo==="reperibilita"||showApplyRotDialog.tipo==="personalizzata"?""
                :" (domenica)"}.
              <br/><br/>
              {showApplyRotDialog.tipo==="nlrs_scalante"
                ?"Il ciclo scalante è di 6 coppie RS/NL. Quante volte vuoi ripeterlo?"
                :showApplyRotDialog.tipo==="reperibilita"
                ?"Il ciclo è di 4 giorni con passo +1 / +7 / +1, e la ripetizione successiva riparte 7 giorni dopo l'ultimo giorno (blocco di 16 giorni). Quanti cicli vuoi generare?"
                :showApplyRotDialog.tipo==="personalizzata"
                ?(()=>{ const g=infoGriglia(showApplyRotDialog.griglia);
                    return g ? `La griglia ha ${g.nGiorni} giorni configurati su ${g.nSettimane} settimane. Il primo giorno configurato va sul giorno scelto; ogni ripetizione parte dopo ${g.nSettimane} settimane dalla precedente. Quante volte vuoi inserirla?`
                      : "La griglia è vuota: configurala prima di applicarla."; })()
                :"Il ciclo è di 4 domeniche. Quante volte vuoi ripeterlo?"}
            </div>

            {showApplyRotDialog.tipo==="nlrs_scalante"&&(
              <div style={{marginBottom:16}}>
                <span style={{fontSize:13,color:T.text,fontWeight:700,display:"block",marginBottom:8}}>
                  Con quale modello inizi?
                </span>
                <div style={{display:"flex",gap:8}}>
                  <button type="button" onClick={()=>document.getElementById("modello_partenza_rot").value="RS"}
                    id="btn_rs_partenza"
                    style={{flex:1,background:"#8b5cf622",border:"2px solid #8b5cf6",borderRadius:8,
                      color:"#8b5cf6",padding:"8px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
                    RS
                  </button>
                  <button type="button" onClick={()=>document.getElementById("modello_partenza_rot").value="NL"}
                    id="btn_nl_partenza"
                    style={{flex:1,background:T.s2,border:`2px solid ${T.border}`,borderRadius:8,
                      color:T.sub,padding:"8px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
                    NL
                  </button>
                </div>
                <input type="hidden" id="modello_partenza_rot" defaultValue="RS"/>
              </div>
            )}

            {showApplyRotDialog.tipo==="reperibilita"&&(()=>{
              // I 4 giorni del ciclo, con il titolo del modello associato:
              // l'utente sceglie a quale di questi corrisponde la data che
              // ha toccato a calendario, così la sequenza può partire da un
              // punto qualsiasi del ciclo invece che solo dal Giorno 1.
              const idsCiclo = [showApplyRotDialog.modelloRSId, showApplyRotDialog.modelloNLId,
                                showApplyRotDialog.modelloG3Id, showApplyRotDialog.modelloG4Id];
              return (
                <div style={{marginBottom:16}}>
                  <span style={{fontSize:13,color:T.text,fontWeight:700,display:"block",marginBottom:8}}>
                    Da quale giorno del ciclo parti?
                  </span>
                  <div style={{display:"flex",flexDirection:"column",gap:6}}>
                    {idsCiclo.map((mid,idx)=>{
                      const mod = modelli.find(m=>m.id===mid);
                      const sel = rotGiornoPartenza===idx;
                      return (
                        <button key={idx} type="button" onClick={()=>setRotGiornoPartenza(idx)}
                          style={{display:"flex",alignItems:"center",gap:8,textAlign:"left",
                            background:sel?accent+"22":T.s2,border:`2px solid ${sel?accent:T.border}`,
                            borderRadius:8,padding:"8px 10px",cursor:"pointer"}}>
                          <div style={{width:9,height:9,borderRadius:"50%",flexShrink:0,
                            background:mod?.colore||T.sub}}/>
                          <span style={{fontSize:11,fontWeight:800,color:sel?accent:T.sub,flexShrink:0}}>
                            GIORNO {idx+1}
                          </span>
                          <span style={{fontSize:12,fontWeight:700,color:T.text,overflow:"hidden",
                            textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                            {mod?.titolo||"— nessun modello —"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:20}}>
              <span style={{fontSize:13,color:T.text,fontWeight:700}}>Ripetizioni:</span>
              <input type="number" defaultValue={showApplyRotDialog.tipo==="personalizzata"?1:4} min={1} max={52} id="num_ripetizioni_rot"
                style={{width:70,background:T.s2,border:`1px solid ${T.border}`,borderRadius:8,
                  padding:"6px 8px",color:T.text,fontSize:14,fontWeight:700,outline:"none",textAlign:"center"}}/>
            </div>

            <div style={{display:"flex",gap:8}}>
              <button onClick={()=>setShowApplyRotDialog(null)}
                style={{flex:1,background:T.s2,border:`1px solid ${T.border}`,borderRadius:10,
                  color:T.sub,padding:"10px 0",cursor:"pointer",fontWeight:700,fontSize:12}}>
                Annulla
              </button>
              <button onClick={async()=>{
                const inputVal = parseInt(document.getElementById("num_ripetizioni_rot")?.value) || (showApplyRotDialog.tipo==="personalizzata"?1:4);
                const modPartenza = document.getElementById("modello_partenza_rot")?.value || "RS";
                setShowApplyRotDialog(null);
                setShowRotazionePicker(false);
                setDayKey(null);
                await applyRotazione(showApplyRotDialog.id, dayKey, inputVal, modPartenza, rotGiornoPartenza);
              }}
                style={{flex:2,background:accent,border:"none",borderRadius:10,
                  color:getContrastTextColor(accent),padding:"10px 0",cursor:"pointer",fontWeight:800,fontSize:12}}>
                Conferma
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </ContestoTendine.Provider>
  );
}

// Export reale: avvolge tutto in ErrorBoundary. Qualsiasi crash di
// rendering, in qualunque schermata dell'app, ora finisce qui invece
// che in una pagina bianca silenziosa vista solo in F12.
export default function App({ session }){
  return (
    <ErrorBoundary>
      <AppInterno session={session}/>
    </ErrorBoundary>
  );
}

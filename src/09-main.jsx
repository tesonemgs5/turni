import './59-privacy-locale.js' // PRIMO import: nell'app locale attiva il firewall prima di ogni altro codice
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './01-App.jsx'
import Auth from './10-auth.jsx'
import { supabase } from './11-supabase.js'
import { useState, useEffect, useMemo } from 'react'
import { registerSW } from 'virtual:pwa-register'
import AvvisoAggiornamento from './12-avviso-aggiornamento.jsx'
import { GuardiaPrivacy } from './60-privacy-ui.jsx'
import { GateAttivazione } from './62-attivazione-ui.jsx'
import { GateInformativa } from './64-informativa-ui.jsx'
import { attivaMaiuscoloGlobale } from './24-maiuscolo.js'
import { SUPABASE_CONFIGURATO, CHIAVE_MODALITA_LOCALE, CHIAVE_ULTIMO_UTENTE } from './42-regola-supabase.js'
import { chiaveArchivioLocale, chiediArchivioPermanente } from './48-archivio-locale.js'

// Tutto cio' che si digita nei campi di testo diventa MAIUSCOLO (esclusi password, email, indirizzi, numeri, date, orari).
attivaMaiuscoloGlobale()
// REGOLA 1: i dati sono in locale. Si sposta la vecchia cache nell'archivio locale (una volta, in modo sicuro)
// e si chiede di non cancellarli mai per liberare spazio.
chiaveArchivioLocale()
chiediArchivioPermanente()

// Registra il service worker SOLO quando l'app gira in un vero browser
// (versione PWA su web/telefono). Dentro Electron l'app è già interamente
// sul disco (vedi electron/main.cjs, che carica i file con loadFile),
// quindi il service worker è superfluo lì — e se si prova comunque a
// registrarlo, genera solo errori "Failed to fetch" in console (visti nel
// primo test con npm run electron:start), perché tenta di usare
// meccanismi pensati per un vero server web che qui non esiste.
// `window.electronAPI` non esiste in Electron per questa app (non è
// stato esposto via preload, di proposito: non serve integrazione
// Node.js nella pagina), quindi il modo affidabile per distinguere i due
// contesti è lo user agent, che Electron include sempre nella propria
// stringa.
const staGirandoInElectron = typeof navigator!=="undefined" && /electron/i.test(navigator.userAgent||"");
// Dentro l'APK (Capacitor) i file dell'app sono GIA' sul telefono: il service
// worker e' superfluo e, peggio, dopo un aggiornamento dell'APK continua a
// servire il codice VECCHIO messo in cache (versione vecchia in Impostazioni
// finche' non si preme "Svuota cache"). Qui non lo si registra e si
// eliminano quelli e le cache gia' presenti da installazioni precedenti.
const staGirandoInCapacitor = typeof window!=="undefined" && (
  !!(window.Capacitor && typeof window.Capacitor.isNativePlatform==="function" && window.Capacitor.isNativePlatform()) ||
  window.location.hostname === 'localhost' ||
  window.location.protocol === 'capacitor:' ||
  /capacitor/i.test(navigator.userAgent||"")
);
if(staGirandoInCapacitor){
  try {
    if("serviceWorker" in navigator){
      navigator.serviceWorker.getRegistrations().then(regs=>regs.forEach(r=>r.unregister())).catch(()=>{});
    }
    if("caches" in window){
      caches.keys().then(nomi=>nomi.forEach(n=>caches.delete(n))).catch(()=>{});
    }
  } catch { /* non bloccante */ }
} else if(!staGirandoInElectron){
  registerSW({ immediate: true });
}

function leggiSessioneLocale() {
  try {
    const storageKey = Object.keys(localStorage).find(
      k => k.startsWith('sb-') && k.endsWith('-auth-token')
    );
    if (!storageKey) return null;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const sess = parsed?.currentSession || parsed;
    if (sess?.access_token && sess?.user) return sess;
    return null;
  } catch {
    return null;
  }
}

// REGOLA 1: l'app funziona anche senza Supabase e senza account. In modalita' locale la sessione e'
// finta: usa l'ultimo id utente conosciuto, cosi' i dati gia' salvati su questo dispositivo restano visibili.
function sessioneSoloLocale() {
  let id = 'locale';
  try { id = localStorage.getItem(CHIAVE_ULTIMO_UTENTE) || 'locale'; } catch { /* resta locale */ }
  return { locale: true, user: { id, email: '' } };
}

function modalitaLocaleAttiva() {
  if (!SUPABASE_CONFIGURATO) return true; // build senza Supabase: sempre locale
  try { return localStorage.getItem(CHIAVE_MODALITA_LOCALE) === '1'; } catch { return false; }
}

function Root() {
  const [locale, setLocale] = useState(modalitaLocaleAttiva);
  const sessioneFinta = useMemo(() => sessioneSoloLocale(), []);
  if (locale) return <GuardiaPrivacy><AvvisoAggiornamento /><GateInformativa><GateAttivazione><App session={sessioneFinta} /></GateAttivazione></GateInformativa></GuardiaPrivacy>;
  return <RootCollegato onContinuaLocale={() => {
    try { localStorage.setItem(CHIAVE_MODALITA_LOCALE, '1'); } catch { /* ignora */ }
    setLocale(true);
  }} />;
}

function RootCollegato({ onContinuaLocale }) {
  const sessioneLocale = leggiSessioneLocale();
  const [session, setSession] = useState(sessioneLocale)
  const [loading, setLoading] = useState(!sessioneLocale)

  // Si ricorda l'ultimo utente: serve se un giorno si continua senza account o Supabase non c'e' piu'.
  useEffect(() => {
    const id = session?.user?.id;
    if (id) { try { localStorage.setItem(CHIAVE_ULTIMO_UTENTE, id); } catch { /* ignora */ } }
  }, [session]);

  useEffect(() => {
    let risolto = false;

    if (sessioneLocale || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      risolto = true;
      setLoading(false);
    }

    const timeoutId = setTimeout(() => {
      if (risolto) return;
      risolto = true;
      setLoading(false);
    }, 4000);

    supabase.auth.getSession().then(({ data: { session: sessioneOnline } }) => {
      // Non sovrascrivere MAI una sessione locale valida con null: se
      // avevamo già una sessioneLocale (da leggiSessioneLocale) e questa
      // chiamata torna senza sessione (latenza, token in fase di refresh,
      // blip di rete), non è un logout — è solo che il server non ha
      // ancora risposto. Buttare via la sessione qui smonterebbe <App/>
      // e rimonterebbe <Auth/>, azzerando userId e facendo ripartire da
      // capo il caricamento dati in useAppCore (con effetti a cascata:
      // eventi appena salvati in locale che sembrano "sparire").
      if (sessioneOnline || !sessioneLocale) {
        if (risolto) {
          if (sessioneOnline) setSession(sessioneOnline);
        } else {
          setSession(sessioneOnline);
        }
      }
      if (!risolto) {
        risolto = true;
        clearTimeout(timeoutId);
        setLoading(false);
      }
    }).catch(() => {
      if (risolto) return;
      risolto = true;
      clearTimeout(timeoutId);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, sessioneOnline) => {
      // Stesso principio qui: onAuthStateChange può emettere eventi con
      // sessioneOnline null anche per motivi non di logout vero (es. un
      // TOKEN_REFRESHED fallito temporaneamente). Un vero logout arriva
      // sempre con _event === "SIGNED_OUT": solo in quel caso azzeriamo
      // davvero la sessione. Negli altri casi con sessione null, ignoriamo
      // l'aggiornamento e teniamo quella che avevamo.
      if (sessioneOnline || _event === "SIGNED_OUT") {
        setSession(sessioneOnline);
      }
      setLoading(false);
    });

    return () => {
      clearTimeout(timeoutId);
      listener?.subscription?.unsubscribe();
    };
  }, [])

  if (loading) {
    return (
      <div style={{background:"#0f172a",height:"100vh",display:"flex",
        alignItems:"center",justifyContent:"center",color:"#64748b",fontSize:13}}>
        Caricamento...
      </div>
    );
  }
  return session ? <GuardiaPrivacy><AvvisoAggiornamento /><App session={session} /></GuardiaPrivacy> : <Auth onContinuaLocale={onContinuaLocale} />
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
)
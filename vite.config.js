import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { existsSync, watch } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

// Calcola la "versione" dell'app come ggmmaa.hhmm riferita al momento in cui
// Vercel esegue questa build (npm run build), non al momento in cui il
// browser carica la pagina. Questo timestamp è la miglior approssimazione
// disponibile del "Ready" mostrato nella dashboard di Vercel: coincidono a
// meno dei pochi secondi/minuti che il deploy impiega dopo la build stessa,
// perché non esiste modo, dentro il codice React in esecuzione nel browser,
// di leggere l'orario reale di "Ready" di Vercel (quel dato vive solo nella
// dashboard/API di Vercel, non nel bundle).
// Uso il fuso orario Europe/Rome esplicitamente: i server di build (es.
// Vercel) girano tipicamente in UTC, quindi senza questo new Intl la
// versione mostrerebbe l'ora UTC invece dell'ora italiana.
// PERCORSI_CODICE: solo i commit che cambiano l'app contano per versione e numero di build (i commit del piano e dei
// documenti no), cosi' APK e sito web, compilati dallo stesso codice, mostrano la STESSA stringa.
// Elenco identico in aggiorna_versione_e_build.py e nel workflow Build APK.
const PERCORSI_CODICE = 'src public index.html package.json package-lock.json vite.config.js capacitor.config.ts android api electron vercel.json';
function storiaCompletaGit() {
  try {
    const sh = (cmd) => execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 }).toString().trim();
    if (sh('git rev-parse --is-shallow-repository') === 'true') sh('git fetch --unshallow --quiet');
  } catch {}
}
function calcolaVersioneBuild() {
  // Usa la data dell'ULTIMO COMMIT git, non l'istante in cui gira questa
  // build: cosi' la versione resta IDENTICA sia che la build parta su
  // Vercel (subito dopo il push) sia che parta in locale ore o giorni
  // dopo (es. lanciando il file .bat per generare l'APK) -- finche' non
  // c'e' un nuovo commit, ricompilare produce sempre lo stesso numero.
  // Se il comando git fallisce per qualsiasi motivo (repo non trovato,
  // git non installato...) si ripiega sull'istante attuale, cosi' la
  // build non si blocca mai per questo.
  let ora;
  try {
    storiaCompletaGit();
    let isoCommit = '';
    try { isoCommit = execSync('git log -1 --format=%cI -- ' + PERCORSI_CODICE).toString().trim(); } catch {}
    if (!isoCommit) isoCommit = execSync('git log -1 --format=%cI').toString().trim();
    ora = new Date(isoCommit);
    if (isNaN(ora.getTime())) throw new Error('data commit non valida');
  } catch {
    ora = new Date();
  }
  const parti = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(ora).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  const inizioAnno = new Date(Date.UTC(parseInt(parti.year, 10), 0, 1));
  const oraRoma = new Date(Date.UTC(
    parseInt(parti.year, 10), parseInt(parti.month, 10) - 1, parseInt(parti.day, 10)
  ));
  const giornoAnno = Math.floor((oraRoma - inizioAnno) / 86400000) + 1;
  const cifraAnno = parti.year.slice(-1);
  return `${cifraAnno}.${giornoAnno}.${parti.hour}${parti.minute}`;
}

// Numero di build = quanti commit ci sono fino a quello compilato. E' IDENTICO
// su Vercel (web), GitHub Actions (APK) e in locale, perche' dipende solo dal
// commit. Vercel clona in modo "shallow": si recupera lo storico completo e,
// se non riesce, si chiede il conteggio all'API pubblica di GitHub.
// Se nessun metodo funziona resta vuoto (la versione si mostra senza #numero).
// Numero della build APK che ha compilato lo STESSO codice di questa build: si chiede a GitHub l'esecuzione del
// workflow "Build APK" dell'ultimo commit che ha toccato il codice. Cosi' il sito mostra lo stesso "#" dell'APK.
// Vuoto se la richiesta non riesce (si ripiega sul conteggio dei commit di codice).
function numeroBuildApkDaGitHub() {
  const sh = (cmd) => execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 }).toString().trim();
  try {
    const sha = sh('git log -1 --format=%H -- ' + PERCORSI_CODICE);
    if (!sha) return '';
    for (let i = 0; i < 4; i++) {
      try {
        const out = sh(`curl -s -m 20 "https://api.github.com/repos/tesonemgs5/turni/actions/workflows/build-apk.yml/runs?head_sha=${sha}&per_page=20"`);
        const runs = (JSON.parse(out).workflow_runs || []);
        const buone = runs.filter(r => r.conclusion !== 'failure' && r.conclusion !== 'cancelled').map(r => r.run_number).filter(Number.isFinite);
        const tutte = runs.map(r => r.run_number).filter(Number.isFinite);
        const scelte = buone.length ? buone : tutte;
        if (scelte.length) return String(Math.max(...scelte));
      } catch {}
      try { sh('sleep 6'); } catch {}
    }
  } catch {}
  return '';
}

function calcolaNumeroBuild() {
  // Build dell'APK (GitHub Actions): usa il contatore delle build APK, non il conteggio commit.
  if (/^\d+$/.test(process.env.APK_BUILD_NUM || '')) return process.env.APK_BUILD_NUM;
  const daApk = numeroBuildApkDaGitHub();
  if (daApk) return daApk;
  const sh = (cmd) => execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 }).toString().trim();
  try {
    let shallow = sh('git rev-parse --is-shallow-repository') === 'true';
    if (shallow) {
      try { sh('git fetch --unshallow --quiet'); } catch {}
      shallow = sh('git rev-parse --is-shallow-repository') === 'true';
    }
    if (!shallow) {
      const n = parseInt(sh('git rev-list --count HEAD -- ' + PERCORSI_CODICE), 10);
      if (Number.isFinite(n) && n > 0) return String(n);
    }
  } catch {}
  try {
    const sha = sh('git rev-parse HEAD');
    const head = sh(`curl -sI -m 20 "https://api.github.com/repos/tesonemgs5/turni/commits?per_page=1&sha=${sha}"`);
    const m = head.match(/[?&]page=(\d+)>; rel="last"/);
    if (m) return m[1];
  } catch {}
  return '';
}

function riavviaSuNuovoCommit() {
  const sh = (cmd) => execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  let riferimenti;
  try {
    riferimenti = [sh('git rev-parse --git-path HEAD'), sh('git rev-parse --git-path packed-refs')];
    const ramo = sh('git symbolic-ref -q HEAD');
    if (ramo) riferimenti.push(sh(`git rev-parse --git-path ${ramo}`));
  } catch {
    return { name: 'riavvia-su-nuovo-commit', apply: 'serve' };
  }

  const fileRiferimenti = [...new Set(riferimenti.map(file => resolve(file)))];
  return {
    name: 'riavvia-su-nuovo-commit',
    apply: 'serve',
    configureServer(server) {
      let ultimoCommit;
      try {
        ultimoCommit = sh('git rev-parse HEAD');
      } catch (error) {
        server.config.logger.warn(`Non riesco a controllare il commit Git per il riavvio automatico: ${error.message}`);
        return;
      }

      let timer;
      const watcherGit = [];
      const controllaCommit = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          let commitCorrente;
          try {
            commitCorrente = sh('git rev-parse HEAD');
          } catch (error) {
            server.config.logger.warn(`Non riesco a rileggere il commit Git: ${error.message}`);
            return;
          }
          if (commitCorrente !== ultimoCommit) {
            ultimoCommit = commitCorrente;
            server.restart().catch(error => {
              server.config.logger.error(`Riavvio di Vite dopo un nuovo commit non riuscito: ${error.message}`);
            });
          }
        }, 250);
      };

      for (const file of fileRiferimenti) {
        const cartella = dirname(file);
        if (!existsSync(cartella)) continue;
        try {
          const watcher = watch(cartella, { persistent: false }, (_evento, nome) => {
            if (!nome || String(nome).toLowerCase() === basename(file).toLowerCase()) controllaCommit();
          });
          watcherGit.push(watcher);
        } catch (error) {
          server.config.logger.warn(`Sorveglianza del riferimento Git non disponibile (${cartella}): ${error.message}`);
        }
      }

      server.httpServer?.once('close', () => {
        clearTimeout(timer);
        watcherGit.forEach(watcher => watcher.close());
      });
    },
  };
}

// Impronta del PALETTO PRIVACY dell'app «Turni Locale»: tutto cio' che puo' toccare i dati dell'utente.
// L'app la memorizza alla prima apertura e, se cambia (nuovo codice nativo, nuovo permesso, nuova libreria,
// controllo delle connessioni modificato), avvisa l'utente con un popup rosso. Le versioni (versionCode/Name)
// cambiano a ogni build e non contano.
function improntaPaletto() {
  const norm = (t) => t.replace(/\r\n/g, '\n');
  const leggi = (f) => (existsSync(f) ? norm(readFileSync(f, 'utf8')) : '');
  const java = (dir) => readdirSync(dir).sort().flatMap((n) => {
    const p = dir + '/' + n;
    return statSync(p).isDirectory() ? java(p) : (n.endsWith('.java') ? [p] : []);
  });
  const parti = [
    leggi('src/59-privacy-locale.js'),
    leggi('src/60-privacy-ui.jsx'),
    ...java('android/app/src/main/java').map((f) => f + '\n' + leggi(f)),
    leggi('android/app/src/main/AndroidManifest.xml'),
    leggi('android/app/build.gradle').split('\n').filter((r) => !/versionCode|versionName/.test(r)).join('\n'),
    leggi('android/app/capacitor.build.gradle'),
    Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies || {}).sort().join(','),
  ];
  return createHash('sha256').update(parti.join('\n---\n')).digest('hex').slice(0, 16);
}

export default defineConfig({
  // Path relativi negli asset generati (dist/index.html usa "./assets/..."
  // invece di "/assets/..."), indispensabile perché l'app Electron carica
  // index.html da file:// e non da un server web: con path assoluti il
  // browser li interpreta come percorso radice del disco e fallisce con
  // ERR_FILE_NOT_FOUND.
  base: './',
  define: {
    // Impronta del paletto privacy (vedi improntaPaletto): l'app locale la memorizza alla prima apertura e avvisa se cambia.
    __IMPRONTA_PALETTO__: JSON.stringify(improntaPaletto()),
    __APP_VERSION__: JSON.stringify(calcolaVersioneBuild()),
    // Numero di build: conteggio dei commit, uguale su web, APK e popup di aggiornamento.
    __BUILD_NUM__: JSON.stringify(calcolaNumeroBuild()),
  },
  build: {
    minify: 'terser',
    terserOptions: {
      compress: { drop_console: true, drop_debugger: true, passes: 2 },
      mangle: { toplevel: true },
      format: { comments: false }
    }
  },
  plugins: [
    react(),
    VitePWA({
      // 'prompt' invece di 'autoUpdate': con autoUpdate, ad ogni apertura o
      // reload il service worker tenta subito di controllare se c'è una
      // versione più recente. Se quel controllo fallisce per assenza di
      // rete (esattamente il caso "utente offline che ricarica la pagina"),
      // il worker già attivo può finire in stato 'redundant' e smettere di
      // servire la cache — mandando in errore proprio lo scenario offline
      // che deve invece continuare a funzionare. Con 'prompt' il worker
      // attivo resta sempre in servizio; il controllo di una versione più
      // recente avviene solo quando la registerSW() lo richiede
      // esplicitamente (vedi 9.main.jsx), non ad ogni reload automatico.
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'favicon.svg'],
      manifest: {
        name: 'Calendario Turni',
        short_name: 'Turni',
        description: 'Calendario turni multi-calendario',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        // Relativi come 'base', non assoluti: con scope/start_url '/' il
        // browser risolve le icone dalla root del dominio, il che rompe la
        // risoluzione quando l'app non è servita esattamente dalla root
        // (o gira via file:// in Electron). './' allinea manifest e app.
        scope: './',
        start_url: './',
        icons: [
          { src: './icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' },
          { src: './icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' },
          { src: './icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // Tesseract locale (solo build «Turni Locale»): file grandi caricati dall'app stessa, non vanno nella cache del service worker.
        globIgnores: ['ocr/tesseract/**'],
        // Garantisce che qualsiasi navigazione (apertura o ricarica della
        // pagina) offline venga servita dalla index.html già in cache,
        // invece di lasciare che il browser tenti la rete e fallisca con
        // la sua pagina di errore nativa (il "dinosauro" di Chrome).
        navigateFallback: '/index.html',
        // CAUSA CONFERMATA del bug "offline non funziona anche col service
        // worker attivo": l'app viene aperta con un querystring del tipo
        // ?v=1788382990342 (cache-buster). Senza denylist esplicita,
        // Workbox in alcune versioni non applica navigateFallback a URL
        // con querystring, quindi quella richiesta andava dritta in rete
        // e falliva invece di essere servita dalla cache. Con denylist
        // vuota, ogni richiesta di navigazione (con o senza querystring)
        // passa dal fallback.
        navigateFallbackDenylist: [],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-cache' }
          }
        ]
      }
    }),
    riavviaSuNuovoCommit(),
  ]
})

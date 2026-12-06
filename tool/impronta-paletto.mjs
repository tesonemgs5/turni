import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';

// Impronta del PALETTO PRIVACY dell'app «Turni Locale»: tutto cio' che puo' toccare i dati dell'utente.
// L'app la memorizza alla prima apertura e, se cambia (nuovo codice nativo, nuovo permesso, nuova libreria,
// controllo delle connessioni modificato), avvisa l'utente con un popup rosso. Le versioni (versionCode/Name)
// cambiano a ogni build e non contano.
export function improntaPaletto() {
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

// Da riga di comando (workflow): stampa l'impronta.
if (process.argv[1] && process.argv[1].endsWith('impronta-paletto.mjs')) console.log(improntaPaletto());

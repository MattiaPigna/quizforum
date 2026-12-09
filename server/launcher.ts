// ForumQuiz.exe: avvia il server locale e apre Regia e Studio in finestre di Edge (il Maxischermo si apre dalla Regia).
// Non usa Electron: funziona con il solo Edge già presente in Windows.
// Struttura della cartella:  ForumQuiz.exe · client\ (pagine) · data\ (quiz, profili, risultati)
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { spawn, exec } from 'node:child_process';
import { startServer } from './index';

const PORT = 8080;
const base = path.dirname(process.execPath);
const staticDir = fs.existsSync(path.join(base, 'client')) ? path.join(base, 'client') : path.join(process.cwd(), 'dist', 'client');
const dataDir = path.join(base, 'data');

function findEdge(): string | null {
  const candidates = [
    path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
  ];
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

function openWindow(url: string, size: string) {
  const edge = findEdge();
  if (edge) spawn(edge, ['--new-window', `--app=${url}`, `--window-size=${size}`], { detached: true, stdio: 'ignore' }).unref();
  else exec(`start "" "${url}"`);
}

/** c'è già ForumQuiz acceso su questa porta? */
function alreadyRunning(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/public', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve(res.statusCode === 200 && body.includes('eventName')));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

const headless = process.argv.includes('--headless');

async function main() {
  process.title = 'ForumQuiz';
  fs.mkdirSync(dataDir, { recursive: true });

  // avviato dall'app Windows: solo il server, niente finestre del browser
  if (headless) {
    const srv = await startServer({ port: PORT, dataDir, staticDir });
    // quando l'app chiude il server, chiude anche il tunnel
    const bye = () => { srv.close().finally(() => process.exit(0)); };
    process.on('SIGTERM', bye);
    process.on('SIGINT', bye);
    return;
  }

  if (await alreadyRunning()) {
    const key = fs.readFileSync(path.join(dataDir, 'host.key'), 'utf8').trim();
    console.log('ForumQuiz è già acceso: apro le finestre.');
    openWindow(`http://localhost:${PORT}/regia?key=${key}`, '1500,900');
    setTimeout(() => process.exit(0), 1500);
    return;
  }

  const s = await startServer({ port: PORT, dataDir, staticDir });
  const local = `http://localhost:${s.port}`;
  console.log('');
  console.log('  ===============================================');
  console.log('   ForumQuiz è acceso');
  console.log('  ===============================================');
  console.log('');
  for (const ip of s.lanIps) console.log(`   Telefoni:  http://${ip}:${s.port}/play`);
  console.log('');
  console.log('   Regia e Studio si aprono da soli; il Maxischermo dalla Regia.');
  console.log('   NON chiudere questa finestra durante la serata:');
  console.log('   chiudendola si spegne il quiz.');
  console.log('');

  // all'avvio solo Regia e Studio: il Maxischermo si apre dalla Regia quando serve
  openWindow(`${local}/editor?key=${s.hostKey}`, '1500,900');
  setTimeout(() => openWindow(`${local}/regia?key=${s.hostKey}`, '1500,900'), 700);
}

main().catch((e) => {
  console.error('Errore di avvio:', e?.message ?? e);
  console.error('Premi Invio per chiudere.');
  process.stdin.resume();
  process.stdin.on('data', () => process.exit(1));
});

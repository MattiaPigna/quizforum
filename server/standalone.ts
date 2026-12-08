// Avvio senza Electron: `npm start` (build) oppure `npm run dev:server` (sviluppo)
import path from 'node:path';
import fs from 'node:fs';
import { startServer } from './index';

const root = process.cwd();
const staticDir = path.join(root, 'dist', 'client');

startServer({
  port: Number(process.env.PORT) || 8080,
  dataDir: process.env.FQ_DATA_DIR || path.join(root, 'data'),
  staticDir: fs.existsSync(staticDir) ? staticDir : undefined,
}).then((s) => {
  const base = `http://localhost:${s.port}`;
  console.log('\n  ForumQuiz in esecuzione\n');
  console.log(`  Regia:        ${base}/regia?key=${s.hostKey}`);
  console.log(`  Maxischermo:  ${base}/show?key=${s.hostKey}`);
  console.log(`  Editor:       ${base}/editor?key=${s.hostKey}`);
  for (const ip of s.lanIps) console.log(`  Telefoni:     http://${ip}:${s.port}/play`);
  console.log('');
});

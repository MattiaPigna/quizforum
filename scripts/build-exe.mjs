// Crea la cartella ForumQuiz con:
//   ForumQuiz.exe        app Windows (WinForms + WebView2): finestre Regia, Maxischermo, Studio
//   ForumQuizServer.exe  server (Node SEA), avviato nascosto dall'app
//   client              pagine        data  quiz, profili, risultati (non viene toccata)
import { execSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('ForumQuiz');
const run = (c) => execSync(c, { stdio: 'inherit' });
run('npm run build:client');
run('npx esbuild server/launcher.ts --bundle --platform=node --format=cjs --outfile=dist/launcher.cjs');
run('node --experimental-sea-config sea-config.json');
fs.mkdirSync(out, { recursive: true });

// server
const server = path.join(out, 'ForumQuizServer.exe');
fs.copyFileSync(process.execPath, server);
run(`npx --yes postject "${server}" NODE_SEA_BLOB dist/sea-prep.blob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2`);

// app Windows
for (const f of ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll']) {
  fs.copyFileSync(path.join('native/lib', f), path.join(out, f));
}
const csc = String.raw`C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`;
const nat = path.resolve('native');
execFileSync(csc, [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize', `/out:${path.join(out, 'ForumQuiz.exe')}`, `/win32icon:${path.join(nat, 'forumquiz.ico')}`,
  `/r:${path.join(nat, 'lib', 'Microsoft.Web.WebView2.Core.dll')}`, `/r:${path.join(nat, 'lib', 'Microsoft.Web.WebView2.WinForms.dll')}`,
  '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Net.dll', '/r:System.Core.dll', path.join(nat, 'ForumQuizApp.cs'),
], { stdio: 'inherit' });

// tunnel internet (Cloudflare)
if (fs.existsSync('native/bin/cloudflared.exe')) fs.copyFileSync('native/bin/cloudflared.exe', path.join(out, 'cloudflared.exe'));

fs.rmSync(path.join(out, 'client'), { recursive: true, force: true });
fs.cpSync('dist/client', path.join(out, 'client'), { recursive: true });
console.log('\nPronto: ' + path.join(out, 'ForumQuiz.exe'));

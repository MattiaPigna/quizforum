// Crea la cartella ForumQuiz\ con ForumQuiz.exe (Node SEA, senza Electron) + pagine.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('ForumQuiz');
const run = (c) => execSync(c, { stdio: 'inherit' });
run('npm run build:client');
run('npx esbuild server/launcher.ts --bundle --platform=node --format=cjs --outfile=dist/launcher.cjs');
run('node --experimental-sea-config sea-config.json');
fs.mkdirSync(out, { recursive: true });
const exe = path.join(out, 'ForumQuiz.exe');
fs.copyFileSync(process.execPath, exe);
run(`npx --yes postject "${exe}" NODE_SEA_BLOB dist/sea-prep.blob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2`);
fs.rmSync(path.join(out, 'client'), { recursive: true, force: true });
fs.cpSync('dist/client', path.join(out, 'client'), { recursive: true });
console.log('\nPronto: ' + exe);

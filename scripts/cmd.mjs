// Invia un comando di regia. uso: node scripts/cmd.mjs <porta> <chiave> '<json comando>'
import WebSocket from 'ws';
const [port, key, json] = process.argv.slice(2);
const ws = new WebSocket(`ws://localhost:${port}/ws?role=regia&key=${key}`);
ws.on('open', () => ws.send(JSON.stringify({ t: 'cmd', reqId: 1, ...JSON.parse(json) })));
ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'ack') { console.log(m.ok ? 'ok' : 'errore: ' + m.error); process.exit(0); } });

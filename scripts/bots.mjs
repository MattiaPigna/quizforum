// Giocatori finti che restano collegati e rispondono a caso (per provare l'interfaccia).
// uso: node scripts/bots.mjs [numero] [porta]
import WebSocket from 'ws';
const N = Number(process.argv[2] || 12), PORT = Number(process.argv[3] || 8080);
const names = ['Giulia', 'Marco', 'Sara', 'Luca', 'Chiara', 'Andrea', 'Elena', 'Matteo', 'Francesca', 'Davide', 'Alessia', 'Simone', 'Martina', 'Paolo', 'Laura', 'Fabio'];
for (let i = 0; i < N; i++) {
  const nickname = (names[i % names.length] + (i >= names.length ? i : '')).slice(0, 20);
  const body = JSON.stringify({ nickname, pin: '482915' });
  let r = await fetch(`http://localhost:${PORT}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  if (!r.ok) r = await fetch(`http://localhost:${PORT}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const ws = new WebSocket(`ws://localhost:${PORT}/ws?role=player`, { headers: { cookie } });
  let last = -1, id = 0;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t !== 'player_state') return;
    const q = m.state.question;
    if (m.state.phase === 'question' && q && q.index !== last) {
      last = q.index;
      setTimeout(() => {
        if (q.type === 'buzzer') { if (i < 3) ws.send(JSON.stringify({ t: 'buzz', reqId: ++id, qIndex: q.index, clientTs: Date.now() })); }
        else if (q.type === 'closest') ws.send(JSON.stringify({ t: 'answer', reqId: ++id, qIndex: q.index, value: String(2000 + i), clientTs: Date.now() }));
        else ws.send(JSON.stringify({ t: 'answer', reqId: ++id, qIndex: q.index, value: String((i * 7) % q.options.length), clientTs: Date.now() }));
      }, 500 + i * 250);
    }
  });
}
console.log(`${N} bot collegati`);

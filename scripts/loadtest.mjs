// Test di carico: simula N telefoni che si registrano, entrano e giocano l'intero quiz di prova.
// Uso: avvia il server con FQ_HOST_KEY=test, poi:  node scripts/loadtest.mjs [giocatori] [porta]
import WebSocket from 'ws';

const N = Number(process.argv[2] || 300);
const PORT = Number(process.argv[3] || 8080);
const KEY = process.env.FQ_HOST_KEY || 'test';
const BASE = `http://localhost:${PORT}`;
const WSBASE = `ws://localhost:${PORT}/ws`;
const run = Date.now().toString(36).slice(-4);

async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const cookie = r.headers.get('set-cookie')?.split(';')[0];
  const json = await r.json();
  if (!r.ok) throw new Error(json.error);
  return { json, cookie };
}

const pin = (i) => String(100000 + ((i * 7919 + 13) % 899999)).padStart(6, '0');
const stats = { connected: 0, answers: 0, acksOk: 0, acksErr: 0, errors: new Map(), latency: [] };

function bot(i, cookie) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${WSBASE}?role=player`, { headers: { cookie } });
    let lastQ = -1;
    let reqId = 0;
    const sent = new Map();
    ws.on('open', () => { stats.connected++; resolve(ws); });
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'ack') {
        const t0 = sent.get(m.reqId);
        if (t0) stats.latency.push(Date.now() - t0);
        if (m.ok) stats.acksOk++;
        else { stats.acksErr++; stats.errors.set(m.error, (stats.errors.get(m.error) || 0) + 1); }
      }
      if (m.t !== 'player_state') return;
      const s = m.state;
      const q0 = s.question;
      // Moduli Gioco
      const pl = s.mini?.plugin;
      const send = (action, value) => ws.send(JSON.stringify({ t: 'mini', reqId: ++reqId, qIndex: q0.index, action, value }));
      if (pl && q0) {
        const key = q0.index + '_' + s.phase + '_' + (pl.stage ?? '') + '_' + (pl.round ?? '');
        if (lastQ === key) return;
        lastQ = key;
        stats.answers++;
        if (q0.type === 'horse' && pl.stage === 'choose') setTimeout(() => send('pick', Math.floor(Math.random() * pl.horses.length)), 300 + Math.random() * 3000);
        if (q0.type === 'horse' && pl.stage === 'race') { let c = 0; const iv = setInterval(() => { c += 2; send('cheer', c); }, 250); setTimeout(() => clearInterval(iv), 8000); }
        if (q0.type === 'penalty' && s.phase === 'question') setTimeout(() => send('pick', Math.floor(Math.random() * 6)), 300 + Math.random() * 3000);
        if (q0.type === 'cups' && pl.stage === 'vote' && s.phase === 'question' && pl.eligible) setTimeout(() => send('pick', Math.floor(Math.random() * pl.cups)), 300 + Math.random() * 3000);
        if (q0.type === 'rope' && s.phase === 'question' && pl.team) { let c = 0; const iv = setInterval(() => { c += 1 + Math.floor(Math.random() * 3); send('pull', c); }, 200); setTimeout(() => clearInterval(iv), 6000); }
        if (q0.type === 'chrono' && s.phase === 'question') setTimeout(() => send('stop', Date.now()), pl.startAt - Date.now() + pl.target + (Math.random() - 0.5) * 3000);
        if (q0.type === 'wheel' && pl.stage === 'spinning' && pl.canStop) setTimeout(() => send('stop'), 1500);
        if (q0.type === 'simon' && s.phase === 'question' && pl.stage === 'input' && pl.alive && !pl.sent) setTimeout(() => send('seq', Array.from({ length: pl.len }, () => Math.floor(Math.random() * pl.lights))), 500 + Math.random() * 3000);
        if (q0.type === 'marbles' && s.phase === 'question') setTimeout(() => send('pick', Math.floor(Math.random() * pl.points.length)), 300 + Math.random() * 3000);
        if (q0.type === 'cards' && s.phase === 'question' && pl.alive) setTimeout(() => send('guess', Math.floor(Math.random() * 2)), 300 + Math.random() * 3000);
        if (q0.type === 'duel' && s.phase === 'question' && pl.stage === 'go' && pl.alive && pl.inPair) { const ms = 200 + Math.floor(Math.random() * 600); setTimeout(() => send('shoot', ms), ms); }
        if (q0.type === 'auction' && pl.stage === 'register') setTimeout(() => send('join'), 200 + Math.random() * 1500);
        if (q0.type === 'auction' && pl.stage === 'running') setTimeout(() => send('leave'), 500 + Math.random() * 12000);
        if (q0.type === 'rating' && pl.stage === 'vote' && s.phase === 'question' && !pl.isPerformer) setTimeout(() => send('vote', Math.floor(Math.random() * pl.labels.length)), 300 + Math.random() * 3000);
        return;
      }
      // minigiochi
      if (s.phase === 'question' && q0?.type === 'tap' && lastQ !== q0.index) {
        lastQ = q0.index;
        let taps = 0;
        const iv = setInterval(() => { taps += 1 + Math.floor(Math.random() * 3); ws.send(JSON.stringify({ t: 'tap', reqId: ++reqId, qIndex: q0.index, count: taps })); }, 250);
        setTimeout(() => clearInterval(iv), q0.timeLimit * 1000);
        return;
      }
      if (s.phase === 'question' && q0?.type === 'reaction' && s.mini?.reactionGo && lastQ !== q0.index) {
        lastQ = q0.index;
        const ms = 180 + Math.floor(Math.random() * 400);
        setTimeout(() => { sent.set(++reqId, Date.now()); stats.answers++; ws.send(JSON.stringify({ t: 'react', reqId, qIndex: q0.index, reactionMs: ms })); }, ms);
        return;
      }
      if (s.phase === 'question' && q0?.type === 'rps' && s.mini?.rpsAlive && !s.answered && lastQ !== q0.index + '_' + s.mini.rpsRound) {
        lastQ = q0.index + '_' + s.mini.rpsRound;
        setTimeout(() => { const id = ++reqId; sent.set(id, Date.now()); stats.answers++; ws.send(JSON.stringify({ t: 'answer', reqId: id, qIndex: q0.index, value: 'RPS'[Math.floor(Math.random() * 3)], clientTs: Date.now() })); }, 300 + Math.random() * 3000);
        return;
      }
      if (q0 && ['tap', 'reaction', 'rps', 'draw', 'info', 'scores'].includes(q0.type)) return;
      if (s.phase === 'question' && s.question && s.question.index !== lastQ && !s.answered) {
        lastQ = s.question.index;
        const q = s.question;
        // risponde dopo un tempo casuale (0,3 - 4 s), come una persona vera
        setTimeout(() => {
          const id = ++reqId;
          sent.set(id, Date.now());
          stats.answers++;
          if (q.type === 'buzzer') {
            if (Math.random() < 0.2) ws.send(JSON.stringify({ t: 'buzz', reqId: id, qIndex: q.index, clientTs: Date.now() }));
            else stats.answers--;
          } else if (q.type === 'closest') {
            ws.send(JSON.stringify({ t: 'answer', reqId: id, qIndex: q.index, value: String(1995 + Math.floor(Math.random() * 20)), clientTs: Date.now() }));
          } else {
            ws.send(JSON.stringify({ t: 'answer', reqId: id, qIndex: q.index, value: String(Math.floor(Math.random() * q.options.length)), clientTs: Date.now() }));
          }
        }, 300 + Math.random() * 3700);
      }
    });
    ws.on('error', (e) => { stats.errors.set(e.message, (stats.errors.get(e.message) || 0) + 1); resolve(null); });
  });
}

const t0 = Date.now();
console.log(`Registrazione di ${N} giocatori...`);
const cookies = [];
for (let i = 0; i < N; i += 25) {
  const batch = [];
  for (let j = i; j < Math.min(N, i + 25); j++) {
    let p = pin(j);
    if (/^(\d)\1{5}$/.test(p)) p = '482915';
    batch.push(post('/api/register', { nickname: `bot${run}_${j}`, pin: p }).then((r) => r.cookie));
  }
  cookies.push(...(await Promise.all(batch)));
}
console.log(`  fatto in ${Date.now() - t0} ms`);

const sockets = await Promise.all(cookies.map((c, i) => bot(i, c)));
console.log(`Connessi: ${stats.connected}/${N}`);

// regia
const regia = new WebSocket(`${WSBASE}?role=regia&key=${KEY}`);
let state = null;
let rid = 0;
regia.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.t === 'host_state') state = m.state;
  if (m.t === 'ack' && !m.ok) console.log('  regia errore:', m.error);
});
await new Promise((r) => regia.on('open', r));
const cmd = (c) => regia.send(JSON.stringify({ t: 'cmd', reqId: ++rid, ...c }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

cmd({ cmd: 'load_quiz', quizId: 'demo-v4' });
await wait(500);
console.log(`Lobby: ${state.playerCount} giocatori, ${state.onlineCount} online`);
cmd({ cmd: 'next' });

while (state.phase !== 'final') {
  await wait(250);
  if (state.phase === 'question' && state.question?.type === 'buzzer') {
    const cur = state.buzzQueue.find((b) => b.status === 'current');
    if (cur) {
      const correct = state.buzzQueue.filter((b) => b.status === 'wrong').length >= 1;
      console.log(`  buzz: di turno ${cur.nickname} (${cur.ms} ms) -> ${correct ? 'giusto' : 'sbagliato'}`);
      cmd({ cmd: 'judge_buzz', correct });
      await wait(400);
    }
  }
  const pst = state.mini?.plugin?.stage;
  const qt = state.question?.type;
  if (state.phase === 'question' && ((qt === 'auction' && pst === 'register') || (qt === 'rating' && pst === 'announce') || qt === 'clock' || qt === 'website')) {
    if (qt === 'auction') await wait(2500);
    if (qt === 'rating') cmd({ cmd: 'mini', action: 'performer', value: state.leaderboard[0]?.id });
    if (qt === 'clock') await wait(1000);
    console.log(`  ${qt}: avanti`);
    cmd({ cmd: 'next' });
    await wait(600);
  } else if (state.phase === 'question' && state.question?.type === 'wheel' && state.mini?.plugin?.stage === 'ready') {
    console.log('  ruota: giro');
    cmd({ cmd: 'next' });
    await wait(500);
  } else if (state.phase === 'closed') {
    console.log(`  ${state.question.index + 1} (${state.question.type}) chiusa con ${state.answeredCount} risposte -> rivelo`);
    cmd({ cmd: 'next' });
    await wait(300);
  } else if (state.phase === 'intro' && state.question?.type === 'info') {
    console.log(`Slide: ${state.question.text}`);
    cmd({ cmd: 'next' });
    await wait(300);
  } else if (state.phase === 'reveal') {
    const q = state.question;
    if (state.mini?.plugin?.stage === 'race' || state.mini?.plugin?.stage === 'stopping') { await wait(500); continue; }
    const pl = state.mini?.plugin;
    const extraP = pl ? (q.type === 'penalty' ? ` tiro ${pl.round}: esito ${'ABCDEF'[pl.outcome]} ${pl.goal ? 'GOL' : 'no'}` : q.type === 'horse' ? ` vince ${pl.horses[pl.winner]?.name}` : q.type === 'cups' ? ` pallina sotto ${pl.final + 1}` : q.type === 'rope' ? ` vince ${pl.winner}` : q.type === 'wheel' ? ` esce ${pl.sections[pl.result]}` : q.type === 'simon' ? ` round ${pl.round}: eliminati ${pl.eliminated}, in gioco ${pl.alive}` : q.type === 'cards' ? ` carta ${pl.turn}: eliminati ${pl.eliminated}, in gioco ${pl.alive}` : q.type === 'duel' ? ` round ${pl.round}: eliminati ${pl.eliminated?.length}, in vita ${pl.alive}` : q.type === 'marbles' ? ` cestello ${'ABCDEFG'[pl.basket]}` : q.type === 'auction' ? ` aggiudicato a ${pl.winner} per ${pl.price}` : q.type === 'rating' ? ` media ${pl.avg?.toFixed(2)} per ${pl.performer}` : '') : '';
    const extra = extraP + (q.type === 'rps' ? ` round ${state.mini.rps.round}: banco ${state.mini.rps.house}, eliminati ${state.mini.rps.eliminated}, rimasti ${state.mini.rps.alive}` : '');
    console.log(`${q.index + 1} (${q.type}): distribuzione ${JSON.stringify(state.reveal.distribution)}${extra}, vincitori ${state.reveal.winners.slice(0, 3).map((w) => w.nickname + ' ' + (w.value ?? '') + ' +' + w.points).join(', ') || '-'}${state.reveal.winners.length > 3 ? ' (+' + (state.reveal.winners.length - 3) + ')' : ''}`);
    cmd({ cmd: 'next' });
    await wait(300);
  } else if (state.phase === 'leaderboard') {
    cmd({ cmd: 'next' });
    await wait(300);
  }
}

const top = state.leaderboard.slice(0, 3).map((p) => `${p.rank}. ${p.nickname} ${p.score}`).join(' | ');
const lat = stats.latency.sort((a, b) => a - b);
const pct = (p) => lat[Math.min(lat.length - 1, Math.floor(lat.length * p))] ?? 0;
console.log(`\nFinale. Podio: ${top}`);
console.log(`Risposte inviate: ${stats.answers}, accettate: ${stats.acksOk}, rifiutate: ${stats.acksErr}`);
console.log(`Latenza conferma risposta: mediana ${pct(0.5)} ms, 95% ${pct(0.95)} ms, max ${lat.at(-1)} ms`);
if (stats.errors.size) console.log('Errori:', Object.fromEntries(stats.errors));
console.log(`Durata totale: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const s of sockets) s?.close();
regia.close();
process.exit(0);

// Server locale di ForumQuiz: serve le pagine web, le API e il WebSocket della partita.
// Gira dentro l'.exe (Electron) oppure da solo con `npm start`.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { Store } from './store';
import { Auth, AuthError } from './auth';
import { Game } from './game';
import { demoQuiz } from './demo';
import { Tunnel } from './tunnel';
import { randomPlace } from './luogo';
import { randomAiReal } from './aireal';
import { randomYearPhoto } from './annofoto';
import type { ClientMessage, Quiz, ServerMessage, Settings } from '../src/shared/types';
import { DEFAULT_SETTINGS, validNickname } from '../src/shared/types';

export interface ServerOptions {
  port: number;
  dataDir: string;
  staticDir?: string; // build del client; in sviluppo lo serve Vite
}

export interface RunningServer {
  port: number;
  hostKey: string;
  lanIps: string[];
  close(): Promise<void>;
}

type Conn =
  | { ws: WebSocket; role: 'player'; profileId: string; last?: string }
  | { ws: WebSocket; role: 'show' | 'regia' };

const BROADCAST_MS = 150; // invii raggruppati: al massimo ~7 aggiornamenti al secondo

/** tiene solo i campi noti, con tipi e limiti corretti */
function sanitizeSettings(raw: Settings): Settings {
  const out = { ...DEFAULT_SETTINGS };
  const clamp = (v: unknown, min: number, max: number, def: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : def;
  };
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const def = DEFAULT_SETTINGS[k];
    const v = raw[k];
    if (typeof def === 'boolean') (out as any)[k] = typeof v === 'boolean' ? v : def;
    else if (typeof def === 'string') (out as any)[k] = typeof v === 'string' ? v.trim().slice(0, k === 'tunnelToken' ? 2000 : 120) : def;
  }
  out.teamNames = Array.isArray(raw.teamNames)
    ? raw.teamNames.map((n) => String(n).trim().slice(0, 30)).filter(Boolean).slice(0, 30)
    : DEFAULT_SETTINGS.teamNames;
  if (out.teamNames.length < 2) out.teamNames = DEFAULT_SETTINGS.teamNames;
  out.teamScoring = raw.teamScoring === 'sum' ? 'sum' : 'avg';
  out.introSeconds = clamp(raw.introSeconds, 0, 30, DEFAULT_SETTINGS.introSeconds);
  out.leaderboardSize = clamp(raw.leaderboardSize, 3, 30, DEFAULT_SETTINGS.leaderboardSize);
  out.speedBonusMinPct = clamp(raw.speedBonusMinPct, 0, 100, DEFAULT_SETTINGS.speedBonusMinPct);
  out.streakBonusPct = clamp(raw.streakBonusPct, 0, 100, DEFAULT_SETTINGS.streakBonusPct);
  out.streakBonusMaxPct = clamp(raw.streakBonusMaxPct, 0, 500, DEFAULT_SETTINGS.streakBonusMaxPct);
  out.defaultTime = clamp(raw.defaultTime, 5, 300, DEFAULT_SETTINGS.defaultTime);
  out.volume = clamp(raw.volume, 0, 100, DEFAULT_SETTINGS.volume);
  out.defaultPoints = clamp(raw.defaultPoints, 0, 100000, DEFAULT_SETTINGS.defaultPoints);
  return out;
}

export function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  // preferisce le reti private tipiche dei router
  return out.sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')));
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const store = new Store(opts.dataDir);
  const auth = new Auth(store);
  // quiz di esempio sempre disponibile (non tocca i quiz dell'utente)
  if (!store.quizzes.some((q) => q.id === 'demo-v4')) {
    store.quizzes = store.quizzes.filter((q) => !['demo', 'demo-v2', 'demo-v3'].includes(q.id));
    store.quizzes.push(demoQuiz());
    store.save('quizzes');
  }
  // chiave segreta per maxischermo e regia
  // salvata su disco: dopo un riavvio regia e maxischermo già aperti si ricollegano da soli
  const keyFile = path.join(opts.dataDir, 'host.key');
  let hostKey = process.env.FQ_HOST_KEY || '';
  if (!hostKey) {
    try { hostKey = fs.readFileSync(keyFile, 'utf8').trim(); } catch { /* primo avvio */ }
    if (!hostKey) {
      hostKey = crypto.randomBytes(12).toString('base64url');
      fs.writeFileSync(keyFile, hostKey);
    }
  }
  let lanIps = lanAddresses();
  setInterval(() => (lanIps = lanAddresses()), 10_000).unref();
  let port = opts.port;
  const lanUrl = () => `http://${store.settings.joinHost || lanIps[0] || 'localhost'}${port === 80 ? '' : ':' + port}/play`;
  // tunnel internet: creato dopo l'avvio (serve la porta definitiva)
  let tunnel: Tunnel | null = null;
  const joinUrl = () => (tunnel?.status === 'on' && tunnel.url ? `${tunnel.url}/play` : lanUrl());
  const netInfo = () => ({
    lanUrl: lanUrl(),
    tunnel: tunnel ? { status: tunnel.status, url: tunnel.url, error: tunnel.error } : { status: 'off' as const, url: '', error: '' },
  });

  const game = new Game(store, joinUrl, netInfo);

  // backup: all'avvio, ogni 15 minuti e a fine partita
  store.backup('avvio');
  setInterval(() => store.backup(), 15 * 60_000).unref();
  const conns = new Set<Conn>();

  // ---------- broadcast raggruppato ----------
  let dirty = false;
  game.onChange = (urgent) => {
    dirty = true;
    if (urgent) setImmediate(broadcast); // es. il "verde" del gioco dei riflessi
  };
  const send = (ws: WebSocket, msg: ServerMessage) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  function broadcast() {
    if (!dirty) return;
    dirty = false;
    const showMsg = JSON.stringify({ t: 'host_state', state: game.hostState(false) } satisfies ServerMessage);
    let regiaMsg: string | null = null;
    for (const c of conns) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      if (c.role === 'show') c.ws.send(showMsg);
      else if (c.role === 'regia') c.ws.send((regiaMsg ??= JSON.stringify({ t: 'host_state', state: game.hostState(true) })));
      else if (c.role === 'player') {
        const st = game.playerState(c.profileId);
        if (!st) continue;
        // invia al telefono solo se il suo stato è cambiato (meno traffico con centinaia di giocatori)
        const msg = JSON.stringify({ t: 'player_state', state: st } satisfies ServerMessage);
        if (msg !== c.last) {
          c.last = msg;
          c.ws.send(msg);
        }
      }
    }
  }
  setInterval(broadcast, BROADCAST_MS).unref();

  game.onKick = (id) => {
    for (const c of conns) {
      if (c.role === 'player' && c.profileId === id) {
        send(c.ws, { t: 'kicked', reason: 'removed' });
        c.ws.close();
      }
    }
  };

  // ---------- HTTP ----------
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  const isHost = (req: express.Request) => req.get('x-host-key') === hostKey;
  const requireHost: express.RequestHandler = (req, res, next) => {
    if (!isHost(req)) {
      res.status(403).json({ error: 'Accesso riservato alla regia.' });
      return;
    }
    next();
  };
  const wrap = (fn: (req: express.Request, res: express.Response) => unknown): express.RequestHandler => async (req, res) => {
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(e instanceof AuthError ? 400 : 500).json({ error: msg });
    }
  };

  // --- giocatori ---
  // limite registrazioni per indirizzo (utile quando il quiz è raggiungibile da internet)
  const regHits = new Map<string, number[]>();
  const clientIp = (req: express.Request) => String(req.get('cf-connecting-ip') || req.get('x-forwarded-for')?.split(',')[0] || req.socket.remoteAddress || '');
  app.post('/api/register', (req, res, next) => {
    // solo per chi arriva da internet (tunnel): in rete locale nessun limite.
    // Limite alto perché con i giga molti telefoni condividono lo stesso indirizzo dell'operatore.
    if (!req.get('cf-connecting-ip')) return next();
    const ip = clientIp(req);
    const now = Date.now();
    const hits = (regHits.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (hits.length >= 120) return void res.status(429).json({ error: 'Troppe registrazioni, riprova tra un minuto.' });
    hits.push(now);
    regHits.set(ip, hits);
    next();
  });
  app.post('/api/register', wrap(async (req, res) => {
    const { nickname, pin } = req.body ?? {};
    const p = await auth.register(String(nickname ?? ''), String(pin ?? ''));
    res.setHeader('Set-Cookie', Auth.cookieHeader(auth.createSession(p.id)));
    return { id: p.id, nickname: p.nickname };
  }));

  app.post('/api/login', wrap(async (req, res) => {
    const { nickname, pin } = req.body ?? {};
    const p = await auth.login(String(nickname ?? ''), String(pin ?? ''));
    // nuova sessione: quelle vecchie (es. telefono perso) vengono invalidate
    res.setHeader('Set-Cookie', Auth.cookieHeader(auth.createSession(p.id)));
    for (const c of conns) {
      if (c.role === 'player' && c.profileId === p.id) {
        send(c.ws, { t: 'kicked', reason: 'other_device' });
        c.ws.close();
      }
    }
    return { id: p.id, nickname: p.nickname };
  }));

  app.get('/api/me', (req, res) => {
    const p = auth.profileFromToken(Auth.tokenFromCookie(req.headers.cookie));
    if (!p) return void res.status(401).json({ error: 'Non autenticato' });
    res.json({ id: p.id, nickname: p.nickname, color: p.color });
  });

  app.post('/api/logout', (req, res) => {
    const token = Auth.tokenFromCookie(req.headers.cookie);
    if (token) auth.logout(token);
    res.setHeader('Set-Cookie', Auth.cookieHeader('', 0));
    res.json({ ok: true });
  });

  app.get('/api/public', (_req, res) => {
    res.json({ eventName: store.settings.eventName });
  });

  // --- regia / editor ---
  app.get('/api/host/check', requireHost, (_req, res) => res.json({ ok: true }));

  app.get('/api/host/info', requireHost, (_req, res) => {
    res.json({ lanIps, port, joinUrl: joinUrl(), hostKey });
  });

  app.get('/api/quizzes', requireHost, (_req, res) => res.json(store.quizzes));

  app.put('/api/quizzes/:id', requireHost, wrap((req) => {
    const body = req.body as Quiz;
    if (!body?.title || !Array.isArray(body.questions)) throw new AuthError('Quiz non valido.');
    const now = Date.now();
    const existing = store.quizzes.find((q) => q.id === req.params.id);
    const quiz: Quiz = {
      id: String(req.params.id),
      title: String(body.title).slice(0, 120),
      questions: body.questions,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    store.quizzes = [...store.quizzes.filter((q) => q.id !== quiz.id), quiz];
    store.save('quizzes');
    return quiz;
  }));

  app.delete('/api/quizzes/:id', requireHost, wrap((req) => {
    store.quizzes = store.quizzes.filter((q) => q.id !== req.params.id);
    store.save('quizzes');
  }));

  app.get('/api/settings', requireHost, (_req, res) => res.json(store.settings));
  app.put('/api/settings', requireHost, wrap((req) => {
    const s = sanitizeSettings({ ...DEFAULT_SETTINGS, ...store.settings, ...(req.body as Partial<Settings>) });
    store.settings = s;
    store.save('settings');
    if (tunnel) {
      // riavvia se cambiano i dati del tunnel personale
      if (!s.internetAccess) tunnel.stop();
      else {
        tunnel.stop();
        tunnel.start();
      }
    }
    game.onChange();
    return s;
  }));

  // ---- gestione utenti (regia) ----
  app.get('/api/host/profiles', requireHost, (_req, res) => {
    const online = new Set([...conns].filter((c) => c.role === 'player').map((c) => (c as { profileId: string }).profileId));
    res.json(store.profiles.map((p) => {
      const games = store.results.flatMap((r) => r.players.filter((x) => x.profileId === p.id).map((x) => ({ rank: x.rank, score: x.score })));
      return {
        id: p.id, nickname: p.nickname, color: p.color, createdAt: p.createdAt, lastSeen: p.lastSeen, blocked: !!p.blocked,
        online: online.has(p.id), games: games.length, wins: games.filter((g) => g.rank === 1).length,
        best: games.reduce((m, g) => Math.max(m, g.score), 0),
      };
    }));
  });

  const kickProfile = (id: string, reason: 'logged_out' | 'removed') => {
    for (const c of conns) {
      if (c.role === 'player' && c.profileId === id) {
        send(c.ws, { t: 'kicked', reason });
        c.ws.close();
      }
    }
  };

  app.patch('/api/host/profiles/:id', requireHost, wrap((req) => {
    const p = store.profiles.find((x) => x.id === req.params.id);
    if (!p) throw new AuthError('Profilo non trovato.');
    const { nickname, blocked } = req.body ?? {};
    if (typeof nickname === 'string' && nickname.trim() !== p.nickname) {
      const n = nickname.trim().replace(/s+/g, ' ');
      if (!validNickname(n)) throw new AuthError('Nickname non valido (2-20 caratteri).');
      if (store.profiles.some((x) => x.id !== p.id && x.nicknameKey === n.toLowerCase())) throw new AuthError('Nickname già in uso.');
      p.nickname = n;
      p.nicknameKey = n.toLowerCase();
      game.renamePlayer(p.id, n);
    }
    if (typeof blocked === 'boolean') {
      p.blocked = blocked;
      if (blocked) {
        store.sessions = store.sessions.filter((s) => s.profileId !== p.id);
        store.save('sessions');
        kickProfile(p.id, 'removed');
        if (game.players.has(p.id)) game.kick(p.id);
      }
    }
    store.save('profiles');
    return { ok: true };
  }));

  app.delete('/api/host/profiles/:id', requireHost, wrap((req) => {
    const id = String(req.params.id);
    if (!store.profiles.some((x) => x.id === id)) throw new AuthError('Profilo non trovato.');
    kickProfile(id, 'removed');
    if (game.players.has(id)) game.kick(id);
    store.profiles.splice(store.profiles.findIndex((x) => x.id === id), 1);
    store.sessions = store.sessions.filter((s) => s.profileId !== id);
    store.save('profiles');
    store.save('sessions');
  }));

  app.post('/api/host/reset-pin', requireHost, wrap(async (req) => {
    const { profileId, pin } = req.body ?? {};
    await auth.resetPin(String(profileId), String(pin));
    for (const c of conns) {
      if (c.role === 'player' && c.profileId === profileId) {
        send(c.ws, { t: 'kicked', reason: 'logged_out' });
        c.ws.close();
      }
    }
  }));

  app.get('/api/results', requireHost, (_req, res) => res.json(store.results));

  // upload immagini (corpo binario grezzo)
  app.post('/api/media', requireHost, express.raw({ type: 'image/*', limit: '15mb' }), wrap((req) => {
    const ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' } as Record<string, string>)[
      req.get('content-type') ?? ''
    ];
    if (!ext || !Buffer.isBuffer(req.body)) throw new AuthError('Formato immagine non supportato.');
    const name = crypto.createHash('sha1').update(req.body).digest('hex').slice(0, 20) + '.' + ext;
    fs.writeFileSync(path.join(store.mediaDir, name), req.body);
    return { url: '/media/' + name };
  }));
  app.use('/media', express.static(store.mediaDir, { maxAge: '7d', immutable: true }));
  // Indovina il luogo: foto a caso in Italia da Wikimedia Commons (serve internet solo nello Studio)
  // AI o realtà?: immagine a caso (AI o vera) da Wikimedia Commons
  app.post('/api/random-aireal', requireHost, wrap(() => randomAiReal(store.mediaDir).catch((e) => { throw new AuthError(e instanceof Error ? e.message : String(e)); })));
  app.post('/api/random-yearphoto', requireHost, wrap(() => randomYearPhoto(store.mediaDir).catch((e) => { throw new AuthError(e instanceof Error ? e.message : String(e)); })));
  app.post('/api/random-place', requireHost, wrap(() => randomPlace(store.mediaDir).catch((e) => { throw new AuthError(e instanceof Error ? e.message : String(e)); })));

  if (opts.staticDir && fs.existsSync(opts.staticDir)) {
    app.use(express.static(opts.staticDir, { index: false }));
    const indexHtml = path.join(opts.staticDir, 'index.html');
    app.get(/^\/(?!api|media|ws).*/, (_req, res) => res.sendFile(indexHtml));
  }

  const server = http.createServer(app);

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
  // gli errori di ascolto (porta occupata) sono gestiti sotto: qui evita il crash
  wss.on('error', () => {});

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const role = url.searchParams.get('role');
    let conn: Conn;

    if (role === 'show' || role === 'regia') {
      if (url.searchParams.get('key') !== hostKey) return ws.close(4003, 'chiave non valida');
      conn = { ws, role };
      send(ws, { t: 'host_state', state: game.hostState(role === 'regia') });
    } else {
      const profile = auth.profileFromToken(Auth.tokenFromCookie(req.headers.cookie));
      if (!profile) return ws.close(4001, 'login richiesto');
      // una sola connessione attiva per profilo
      for (const c of conns) {
        if (c.role === 'player' && c.profileId === profile.id) {
          send(c.ws, { t: 'kicked', reason: 'other_device' });
          c.ws.close();
          conns.delete(c);
        }
      }
      if (!game.canJoin(profile.id)) return ws.close(4004, 'partita già iniziata');
      conn = { ws, role: 'player', profileId: profile.id };
      if (profile.blocked) return ws.close(4001, 'profilo bloccato');
      profile.lastSeen = Date.now();
      store.save('profiles');
      game.join(profile);
      const st = game.playerState(profile.id);
      if (st) send(ws, { t: 'player_state', state: st });
    }
    conns.add(conn);

    // rilevamento connessioni morte (telefono spento senza chiudere)
    let alive = true;
    ws.on('pong', () => (alive = true));
    const hb = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, 10_000);

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg.t === 'ping') return send(ws, { t: 'pong', c: msg.c, s: Date.now() });
      const reqId = 'reqId' in msg ? msg.reqId : 0;
      try {
        if (conn.role === 'player') {
          if (msg.t === 'answer') game.answer(conn.profileId, msg.qIndex, msg.value, msg.clientTs);
          else if (msg.t === 'buzz') game.buzz(conn.profileId, msg.qIndex, msg.clientTs);
          else if (msg.t === 'tap') game.tap(conn.profileId, msg.qIndex, msg.count);
          else if (msg.t === 'react') game.react(conn.profileId, msg.qIndex, msg.reactionMs);
          else if (msg.t === 'mini') game.miniInput(conn.profileId, msg.qIndex, msg.action, msg.value);
          else if (msg.t === 'team') game.setTeam(conn.profileId, msg.team);
          else throw new Error('Comando non permesso.');
        } else if (conn.role === 'regia' && msg.t === 'cmd') {
          handleCommand(msg);
        } else throw new Error('Comando non permesso.');
        send(ws, { t: 'ack', reqId, ok: true });
      } catch (e) {
        send(ws, { t: 'ack', reqId, ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    });

    ws.on('close', () => {
      clearInterval(hb);
      conns.delete(conn);
      if (conn.role === 'player') {
        const still = [...conns].some((c) => c.role === 'player' && c.profileId === conn.profileId);
        if (!still) game.setOnline(conn.profileId, false);
      }
    });
  });

  function handleCommand(m: Extract<ClientMessage, { t: 'cmd' }>) {
    switch (m.cmd) {
      case 'load_quiz': {
        const quiz = store.quizzes.find((q) => q.id === m.quizId);
        if (!quiz) throw new Error('Quiz non trovato.');
        if (!quiz.questions.length) throw new Error('Il quiz non ha domande.');
        return game.loadQuiz(quiz);
      }
      case 'next': return game.next();
      case 'pause': return game.pause();
      case 'resume': return game.resume();
      case 'add_time': return game.addTime(Math.max(-120, Math.min(300, Number(m.seconds) || 0)));
      case 'close_question': return game.lock();
      case 'reveal': return game.doReveal();
      case 'goto': return game.goto(Number(m.index));
      case 'mini': return game.miniHostAction(String(m.action), m.value);
      case 'overlay': return game.setOverlay(m.kind ?? null);
      case 'undo': return game.undoLast();
      case 'judge_buzz': return game.judgeBuzz(m.correct);
      case 'adjust_score': return game.adjustScore(m.playerId, m.delta);
      case 'kick': return game.kick(m.playerId);
      case 'end_game': return game.finish();
      case 'reset_game': return game.reset();
    }
  }

  // porta occupata? prova le successive
  await new Promise<void>((resolve, reject) => {
    const tryListen = (p: number, attempts: number) => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && attempts > 0) tryListen(p + 1, attempts - 1);
        else reject(err);
      });
      server.listen(p, '0.0.0.0', () => {
        port = p;
        resolve();
      });
    };
    tryListen(opts.port, 10);
  });

  tunnel = new Tunnel(port, () => game.onChange(), () => ({ hostname: store.settings.tunnelHostname, token: store.settings.tunnelToken }));
  if (store.settings.internetAccess) tunnel.start();

  return {
    port,
    hostKey,
    get lanIps() { return lanIps; },
    close: () =>
      new Promise<void>((resolve) => {
        store.flush();
        tunnel?.stop();
        for (const c of conns) c.ws.terminate();
        wss.close();
        server.close(() => resolve());
      }),
  };
}

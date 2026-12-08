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
import type { ClientMessage, Quiz, ServerMessage, Settings } from '../src/shared/types';
import { DEFAULT_SETTINGS } from '../src/shared/types';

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
  | { ws: WebSocket; role: 'player'; profileId: string }
  | { ws: WebSocket; role: 'show' | 'regia' };

const BROADCAST_MS = 150; // invii raggruppati: al massimo ~7 aggiornamenti al secondo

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
  if (store.quizzes.length === 0) {
    store.quizzes.push(demoQuiz());
    store.save('quizzes');
  }
  // chiave segreta per maxischermo e regia, rigenerata a ogni avvio
  const hostKey = process.env.FQ_HOST_KEY || crypto.randomBytes(12).toString('base64url');
  let lanIps = lanAddresses();
  setInterval(() => (lanIps = lanAddresses()), 10_000).unref();
  let port = opts.port;
  const joinUrl = () => `http://${store.settings.joinHost || lanIps[0] || 'localhost'}${port === 80 ? '' : ':' + port}/play`;

  const game = new Game(store, joinUrl);
  const conns = new Set<Conn>();

  // ---------- broadcast raggruppato ----------
  let dirty = false;
  game.onChange = () => (dirty = true);
  const send = (ws: WebSocket, msg: ServerMessage) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  const broadcast = () => {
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
        if (st) c.ws.send(JSON.stringify({ t: 'player_state', state: st } satisfies ServerMessage));
      }
    }
  };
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
    const s = { ...DEFAULT_SETTINGS, ...store.settings, ...(req.body as Partial<Settings>) };
    store.settings = s;
    store.save('settings');
    game.onChange();
    return s;
  }));

  app.get('/api/host/profiles', requireHost, (_req, res) => {
    res.json(store.profiles.map((p) => ({ id: p.id, nickname: p.nickname, createdAt: p.createdAt })));
  });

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
      conn = { ws, role: 'player', profileId: profile.id };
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
      case 'add_time': return game.addTime(Math.max(1, Math.min(120, m.seconds)));
      case 'close_question': return game.closeQuestion();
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

  return {
    port,
    hostKey,
    get lanIps() { return lanIps; },
    close: () =>
      new Promise<void>((resolve) => {
        store.flush();
        for (const c of conns) c.ws.terminate();
        wss.close();
        server.close(() => resolve());
      }),
  };
}

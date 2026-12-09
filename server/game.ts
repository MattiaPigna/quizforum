// Motore di gioco: tutto lo stato della partita vive in memoria.
// Il disco viene usato solo per un'istantanea a fine domanda (ripresa dopo crash) e per i risultati finali.
//
// Flusso di ogni elemento della scaletta:
//   intro → question (risposte aperte) → closed (risposte chiuse) → reveal (il presentatore rivela) → [leaderboard]
// La risposta giusta NON arriva ai telefoni finché la regia non preme "Rivela".
import crypto from 'node:crypto';
import type {
  BuzzEntry, GridStatus, HostState, TeamPublic, MiniHost, MiniPlayer, Phase, PlayerPublic, PlayerState, Question, QuestionPublic, Quiz,
  RevealInfo, RpsMove,
} from '../src/shared/types';
import { SCORED_TYPES, PLUGIN_TYPES, MINI_CONFIG, tfLabels, type PluginType } from '../src/shared/types';
import { createMiniGame, type MiniCtx, type MiniGame } from './minigames';
import type { Store, Profile } from './store';

interface PlayerRt {
  team?: number;
  id: string;
  nickname: string;
  color: string;
  score: number;
  streak: number;
  correctCount: number;
  rank: number;
  prevRank: number;
  online: boolean;
}

interface AnswerRec {
  value: string;
  ms: number; // tempo di risposta dall'apertura
  correct: boolean | null;
  points: number;
}

interface BuzzRec {
  id: string;
  ms: number;
  status: BuzzEntry['status'];
}

interface Snapshot {
  gameId: string;
  quiz: Quiz;
  qIndex: number;
  startedAt: number;
  players: PlayerRt[];
}

const MAX_CLIENT_ADVANCE_MS = 1500; // quanto un telefono può "anticipare" il proprio timestamp
const BUZZ_GRACE_MS = 300; // attesa per ordinare buzz quasi simultanei
const FASTEST_GRACE_MS = 600;
const MAX_TAPS_PER_SEC = 20; // oltre è un trucco, non un dito
const DRAW_ANIM_MS = 6000;
const SHARES = [1, 0.6, 0.3];

const beats: Record<RpsMove, RpsMove> = { R: 'S', P: 'R', S: 'P' };

export class Game {
  phase: Phase = 'idle';
  quiz?: Quiz;
  qIndex = -1;
  gameId = '';
  startedAt = 0;
  players = new Map<string, PlayerRt>();
  answers = new Map<string, AnswerRec>();
  buzzQueue: BuzzRec[] = [];
  lockedOut = new Set<string>();
  reveal?: RevealInfo;

  // minigiochi
  taps = new Map<string, number>();
  reaction = { goAt: 0, go: false, results: new Map<string, { ms: number | null; early: boolean }>() };
  rps = { round: 0, alive: new Set<string>(), moves: new Map<string, RpsMove>(), house: undefined as RpsMove | undefined, eliminated: 0, done: false };
  draw = { winnerId: undefined as string | undefined, names: [] as string[], winnerIds: [] as string[], labels: [] as string[] };
  /** elementi già estratti in questa partita (Randomizer: "escludi estratti in precedenza") */
  private drawn = new Set<string>();
  renamePlayer(id: string, nickname: string) {
    const p = this.players.get(id);
    if (p) { p.nickname = nickname; this.changed(); }
  }

  /** squadra scelta dal giocatore */
  setTeam(playerId: string, team: number) {
    const s = this.settings;
    if (!s.teamsEnabled) throw new Error('Le squadre non sono attive.');
    const p = this.players.get(playerId);
    if (!p) throw new Error('Non sei in partita.');
    if (!Number.isInteger(team) || team < 0 || team >= s.teamNames.length) throw new Error('Squadra non valida.');
    if (p.team != null && !['idle', 'lobby'].includes(this.phase)) throw new Error('Le squadre sono bloccate durante il quiz.');
    p.team = team;
    this.changed();
  }

  private teamsBoard(): TeamPublic[] | undefined {
    const s = this.settings;
    if (!s.teamsEnabled) return undefined;
    const rows = s.teamNames.map((name, index) => {
      const members = [...this.players.values()].filter((p) => p.team === index);
      const sum = members.reduce((a, p) => a + p.score, 0);
      const score = s.teamScoring === 'sum' ? sum : members.length ? Math.round(sum / members.length) : 0;
      return { index, name, score, members: members.length, rank: 0 };
    });
    [...rows].sort((a, b) => b.score - a.score).forEach((r, i, arr) => { r.rank = i > 0 && arr[i - 1].score === r.score ? arr[i - 1].rank : i + 1; });
    return rows;
  }

  /** schermata sovrapposta comandata dalla regia */
  private overlay: 'scores' | 'grid' | 'lucky' | null = null;
  private lucky?: { nickname: string; color: string };
  /** punteggi prima dell'ultima rivelazione (per "Annulla ultima domanda") */
  private undoSnap?: { qIndex: number; players: Map<string, { score: number; streak: number; correctCount: number }> };
  /** Modulo Gioco attivo (corsa, rigori, ruota...) */
  plugin?: MiniGame;
  private pluginTimers: NodeJS.Timeout[] = [];
  private lastScorerIds: string[] = [];

  openedAt = 0;
  endsAt = 0;
  private introEndsAt = 0;
  paused = false;
  remainingMs = 0;
  private pausedAt = 0;
  private judging = false;
  private timer?: NodeJS.Timeout;
  private auxTimer?: NodeJS.Timeout;

  /** chiamata a ogni cambiamento: il server raggruppa gli invii (urgent = invia subito) */
  onChange: (urgent?: boolean) => void = () => {};
  /** chiamata quando un giocatore viene rimosso */
  onKick: (playerId: string) => void = () => {};

  constructor(private store: Store, private joinUrl: () => string, private netInfo: () => { lanUrl: string; tunnel: HostState['tunnel'] } = () => ({ lanUrl: '', tunnel: { status: 'off', url: '', error: '' } })) {
    const snap = store.loadSnapshot<Snapshot>();
    if (snap?.quiz) this.restore(snap);
  }

  private get settings() {
    return this.store.settings;
  }

  /** impostazioni senza segreti: il token del tunnel resta solo in regia; la password Wi-Fi solo sul maxischermo */
  private publicSettings(forShow: boolean) {
    return { ...this.settings, tunnelToken: '', wifiPassword: forShow ? this.settings.wifiPassword : '' };
  }

  // ---------- gestione partita ----------

  loadQuiz(quiz: Quiz) {
    this.clearTimers();
    this.quiz = structuredClone(quiz);
    // "Modalità mescola": ordine delle risposte casuale a ogni partita
    for (const q of this.quiz.questions) {
      if (q.shuffle && (q.type === 'choice' || q.type === 'fastest') && q.options.length > 1) {
        const order = q.options.map((_, i) => i).sort(() => Math.random() - 0.5);
        q.options = order.map((i) => q.options[i]);
        q.correct = order.indexOf(q.correct);
      }
    }
    this.drawn.clear();
    this.gameId = 'g_' + crypto.randomBytes(6).toString('hex');
    this.startedAt = Date.now();
    this.qIndex = -1;
    this.phase = 'lobby';
    this.resetQuestionState();
    for (const p of this.players.values()) {
      Object.assign(p, { score: 0, streak: 0, correctCount: 0, rank: 0, prevRank: 0 });
    }
    this.computeRanks();
    this.snapshot();
    this.changed();
  }

  canJoin(profileId: string) {
    if (this.players.has(profileId)) return true;
    if (this.settings.allowLateJoin) return true;
    return this.phase === 'idle' || this.phase === 'lobby';
  }

  join(profile: Profile) {
    let p = this.players.get(profile.id);
    if (!p) {
      p = {
        id: profile.id, nickname: profile.nickname, color: profile.color,
        score: 0, streak: 0, correctCount: 0, rank: 0, prevRank: 0, online: true,
      };
      this.players.set(p.id, p);
      this.computeRanks();
    }
    p.online = true;
    this.changed();
  }

  setOnline(id: string, online: boolean) {
    const p = this.players.get(id);
    if (!p || p.online === online) return;
    p.online = online;
    this.changed();
    // se esce l'ultimo che doveva ancora rispondere, le risposte si chiudono
    if (!online) this.checkAllAnswered();
  }

  next() {
    const q = this.q;
    switch (this.phase) {
      case 'lobby': {
        const first = this.nextVisible(0);
        if (first < 0) throw new Error('Tutte le diapositive sono nascoste.');
        return this.startItem(first);
      }
      case 'intro':
        if (q?.type === 'info') return this.advance();
        return this.openQuestion();
      case 'question':
        if (this.plugin?.onNext?.('question')) return;
        if (q?.type === 'draw') return this.doReveal();
        return this.lock();
      case 'closed':
        return this.doReveal();
      case 'reveal':
        if (this.plugin?.busy?.()) throw new Error('Attendi la fine dell\'animazione.');
        if (this.plugin?.hasMoreRounds?.()) {
          this.reveal = undefined;
          return this.plugin.nextRound!();
        }
        if (q?.type === 'rps' && !this.rps.done) return this.nextRpsRound();
        if (this.settings.showLeaderboardEveryQuestion && q && SCORED_TYPES.includes(q.type) && this.hasNext()) {
          this.phase = 'leaderboard';
          return this.changed();
        }
        return this.advance();
      case 'leaderboard':
        return this.advance();
      default:
        throw new Error('Nessuna azione disponibile in questa fase.');
    }
  }

  /** salta a un elemento della scaletta */
  goto(index: number) {
    if (!this.quiz || index < 0 || index >= this.quiz.questions.length) throw new Error('Elemento non valido.');
    if (this.phase === 'idle' || this.phase === 'final') throw new Error('Nessuna partita in corso.');
    this.startItem(index);
  }

  private advance() {
    const n = this.nextVisible(this.qIndex + 1);
    if (n >= 0) this.startItem(n);
    else this.finish();
  }

  /** prossima diapositiva non nascosta a partire da i (-1 se finite) */
  private nextVisible(i: number) {
    const list = this.quiz?.questions ?? [];
    for (; i < list.length; i++) if (!list[i].hidden) return i;
    return -1;
  }

  hasNext() {
    return !!this.quiz && this.nextVisible(this.qIndex + 1) >= 0;
  }

  private get q(): Question | undefined {
    return this.quiz?.questions[this.qIndex];
  }

  private startItem(i: number) {
    this.clearTimers();
    if (this.overlay !== 'scores') this.overlay = null;
    // chi ha fatto punti nell'ultima diapositiva (per la Ruota della Fortuna)
    const scorers = [...this.answers.entries()].filter(([, a]) => a.points > 0).sort((x, y) => x[1].ms - y[1].ms).map(([id]) => id);
    const winners = this.reveal?.winners.filter((w) => w.points > 0).map((w) => w.id) ?? [];
    if (scorers.length || winners.length) this.lastScorerIds = [...new Set([...winners, ...scorers])];
    this.qIndex = i;
    this.resetQuestionState();
    const q = this.q!;
    if (q.type === 'scores') {
      this.computeRanks();
      this.phase = 'leaderboard';
      return this.changed();
    }
    this.phase = 'intro';
    this.introEndsAt = 0;
    if (q.type !== 'info') {
      // i giochi hanno una copertina con le regole: almeno 6 secondi per leggerle
      const isGame = !['choice', 'truefalse', 'fastest', 'closest', 'buzzer'].includes(q.type);
      const delay = q.delay ?? (isGame ? Math.max(6, this.settings.introSeconds) : this.settings.introSeconds);
      this.introEndsAt = Date.now() + Math.max(0, delay) * 1000;
      this.timer = setTimeout(() => this.openQuestion(), Math.max(0, delay) * 1000);
    } else if (q.autoAdvance && q.autoAdvance > 0) {
      this.timer = setTimeout(() => this.phase === 'intro' && this.qIndex === i && this.advance(), q.autoAdvance * 1000);
    }
    this.changed();
  }

  private openQuestion() {
    const q = this.q;
    if (!q || this.phase !== 'intro') return;
    this.clearTimers();
    this.phase = 'question';
    this.openedAt = Date.now();
    this.paused = false;

    if (PLUGIN_TYPES.includes(q.type as PluginType)) {
      this.endsAt = 0;
      this.plugin = createMiniGame(q.type as PluginType, this.makeCtx(q));
      this.plugin.onOpen();
      return this.changed(true);
    }

    if (q.type === 'draw') {
      const pool = [...this.players.values()].filter((p) => p.online);
      const winner = pool[crypto.randomInt(Math.max(1, pool.length))];
      const cfg = (q.mini ?? {}) as Record<string, any>;
      const count = Math.max(1, Math.min(20, Number(cfg.count) || 1));
      const exclude = cfg.exclude !== false;
      const pick = <T,>(list: T[], key: (x: T) => string) => {
        const avail = list.filter((x) => !exclude || !this.drawn.has(key(x)));
        const src = avail.length ? avail : list;
        const out = [...src].sort(() => Math.random() - 0.5).slice(0, count);
        for (const x of out) this.drawn.add(key(x));
        return out;
      };
      if (cfg.source === 'list' || cfg.source === 'range') {
        let items: string[] = [];
        if (cfg.source === 'list') items = (Array.isArray(cfg.items) ? cfg.items : []).map(String).filter((x: string) => x.trim());
        else {
          const a = Math.round(Number(cfg.from) || 1), b = Math.round(Number(cfg.to) || 100);
          for (let n = Math.min(a, b); n <= Math.max(a, b) && items.length < 2000; n++) items.push(String(n));
        }
        if (!items.length) items = ['—'];
        const labels = pick(items, (x) => 'item:' + x);
        this.draw = { winnerId: undefined, winnerIds: [], labels, names: [...items].sort(() => Math.random() - 0.5).slice(0, 40) };
      } else {
        const chosen = pick(pool, (p) => p.id);
        this.draw = { winnerId: chosen[0]?.id ?? winner?.id, winnerIds: chosen.map((p) => p.id), labels: chosen.map((p) => p.nickname), names: pool.map((p) => p.nickname).sort(() => Math.random() - 0.5).slice(0, 40) };
      }
      this.endsAt = this.openedAt + DRAW_ANIM_MS;
      this.timer = setTimeout(() => this.doReveal(), DRAW_ANIM_MS);
      return this.changed();
    }

    if (q.type === 'reaction') {
      // il verde arriva in un momento casuale tra 2 e 6 secondi
      this.reaction.goAt = this.openedAt + 2000 + crypto.randomInt(4000);
      this.auxTimer = setTimeout(() => {
        this.reaction.go = true;
        this.reaction.goAt = Date.now();
        this.changed(true);
      }, this.reaction.goAt - this.openedAt);
      this.endsAt = this.reaction.goAt + q.timeLimit * 1000;
    } else {
      this.endsAt = this.openedAt + q.timeLimit * 1000;
    }
    if (q.type === 'rps' && this.rps.round === 0) {
      this.rps.round = 1;
      this.rps.alive = new Set([...this.players.keys()]);
    }
    this.armTimer();
    this.changed();
  }

  private armTimer() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.lock(), Math.max(0, this.endsAt - Date.now()));
  }

  pause() {
    if (this.phase !== 'question' || this.paused) return;
    clearTimeout(this.timer);
    this.paused = true;
    this.pausedAt = Date.now();
    this.remainingMs = Math.max(0, this.endsAt - this.pausedAt);
    this.changed();
  }

  resume() {
    if (this.phase !== 'question' || !this.paused) return;
    const pausedFor = Date.now() - this.pausedAt;
    this.openedAt += pausedFor; // il tempo in pausa non conta per il bonus velocità
    this.endsAt = Date.now() + this.remainingMs;
    this.paused = false;
    this.armTimer();
    this.changed();
  }

  /** aggiunge (o toglie, se negativo) secondi alla domanda in corso */
  addTime(seconds: number) {
    if (this.phase !== 'question') throw new Error('Nessuna domanda aperta.');
    const delta = seconds * 1000;
    if (this.paused) this.remainingMs = Math.max(1000, this.remainingMs + delta);
    else {
      this.endsAt = Math.max(Date.now() + 1000, this.endsAt + delta);
      this.armTimer();
    }
    this.changed();
  }

  /** tempo di risposta "equo": usa l'orologio sincronizzato del telefono, entro limiti */
  private responseMs(clientTs: number): number {
    const now = Date.now();
    const est = Number.isFinite(clientTs) ? clientTs : now;
    const eff = Math.min(now, Math.max(est, now - MAX_CLIENT_ADVANCE_MS, this.openedAt));
    return Math.max(0, eff - this.openedAt);
  }

  private requireOpen(playerId: string, qIndex: number) {
    const q = this.q;
    if (this.phase !== 'question' || !q || qIndex !== this.qIndex) throw new Error('Risposte chiuse.');
    if (this.paused) throw new Error('Gioco in pausa.');
    if (!this.players.has(playerId)) throw new Error('Non sei in partita.');
    return q;
  }

  answer(playerId: string, qIndex: number, value: string, clientTs: number) {
    const q = this.requireOpen(playerId, qIndex);
    // risposta rivedibile: si può cambiare finché le risposte sono aperte
    if (this.answers.has(playerId) && !(q.revisable && q.type !== 'fastest' && q.type !== 'rps')) return;
    value = String(value).slice(0, 40);

    if (q.type === 'rps') {
      if (!this.rps.alive.has(playerId)) throw new Error('Sei stato eliminato.');
      if (!['R', 'P', 'S'].includes(value)) throw new Error('Mossa non valida.');
      this.rps.moves.set(playerId, value as RpsMove);
      this.answers.set(playerId, { value, ms: this.responseMs(clientTs), correct: null, points: 0 });
      this.changed();
      return this.checkAllAnswered();
    }
    if (!['choice', 'truefalse', 'fastest', 'closest'].includes(q.type)) throw new Error('Risposta non prevista.');
    if (q.type === 'closest') {
      if (!Number.isFinite(Number(value.replace(',', '.')))) throw new Error('Inserisci un numero.');
    } else {
      const idx = Number(value);
      if (!Number.isInteger(idx) || idx < 0 || idx >= this.optionsOf(q).length) throw new Error('Risposta non valida.');
    }
    this.answers.set(playerId, { value, ms: this.responseMs(clientTs), correct: null, points: 0 });

    if (q.type === 'fastest' && Number(value) === q.correct && !this.auxTimer) {
      this.auxTimer = setTimeout(() => this.lock(), FASTEST_GRACE_MS);
    }
    this.changed();
    this.checkAllAnswered();
  }

  /** gara di tap: il telefono manda il totale dei tocchi ogni ~250 ms */
  tap(playerId: string, qIndex: number, count: number) {
    const q = this.requireOpen(playerId, qIndex);
    if (q.type !== 'tap') throw new Error('Non è una gara di tap.');
    const maxPlausible = Math.ceil(((Date.now() - this.openedAt) / 1000 + 1) * MAX_TAPS_PER_SEC);
    const c = Math.max(0, Math.min(Math.floor(Number(count) || 0), maxPlausible));
    if (c > (this.taps.get(playerId) ?? 0)) {
      this.taps.set(playerId, c);
      this.changed();
    }
  }

  /** riflessi: reactionMs = tempo misurato dal telefono tra il verde e il tocco (null = troppo presto) */
  react(playerId: string, qIndex: number, reactionMs: number | null) {
    const q = this.requireOpen(playerId, qIndex);
    if (q.type !== 'reaction') throw new Error('Non è il gioco dei riflessi.');
    if (this.reaction.results.has(playerId)) return;
    if (!this.reaction.go || reactionMs == null) {
      this.reaction.results.set(playerId, { ms: null, early: true });
    } else {
      // non può dichiarare più di quanto è passato davvero dal verde
      const real = Date.now() - this.reaction.goAt;
      const ms = Math.max(0, Math.min(Math.round(Number(reactionMs) || real), real));
      this.reaction.results.set(playerId, { ms, early: false });
    }
    this.changed();
    this.checkAllAnswered();
  }

  buzz(playerId: string, qIndex: number, clientTs: number) {
    const q = this.q;
    if (this.phase !== 'question' || !q || q.type !== 'buzzer' || qIndex !== this.qIndex) throw new Error('Pulsante non attivo.');
    if (!this.players.has(playerId)) throw new Error('Non sei in partita.');
    if (this.lockedOut.has(playerId)) throw new Error('Hai già sbagliato questa domanda.');
    if (this.buzzQueue.some((b) => b.id === playerId)) return;
    this.buzzQueue.push({ id: playerId, ms: this.responseMs(clientTs), status: 'waiting' });
    // ordina solo chi è ancora in attesa (chi è già di turno non viene scavalcato)
    const fixed = this.buzzQueue.filter((b) => b.status !== 'waiting');
    const waiting = this.buzzQueue.filter((b) => b.status === 'waiting').sort((a, b) => a.ms - b.ms);
    this.buzzQueue = [...fixed, ...waiting];
    this.schedulePromote();
    this.changed();
  }

  private schedulePromote() {
    if (this.judging || this.auxTimer) return;
    if (!this.buzzQueue.some((b) => b.status === 'waiting')) return;
    this.auxTimer = setTimeout(() => {
      this.auxTimer = undefined;
      const nextUp = this.buzzQueue.find((b) => b.status === 'waiting');
      if (!nextUp || this.phase !== 'question') return;
      nextUp.status = 'current';
      this.judging = true;
      this.pause(); // il timer si ferma mentre il presentatore giudica
    }, BUZZ_GRACE_MS);
  }

  judgeBuzz(correct: boolean) {
    const q = this.q;
    const cur = this.buzzQueue.find((b) => b.status === 'current');
    if (!q || !cur) throw new Error('Nessun giocatore di turno.');
    const p = this.players.get(cur.id);
    this.judging = false;
    if (!this.undoSnap || this.undoSnap.qIndex !== this.qIndex) this.saveUndo();
    if (correct) {
      cur.status = 'correct';
      if (p) {
        p.score += q.points;
        p.correctCount++;
      }
      this.answers.set(cur.id, { value: 'buzz', ms: cur.ms, correct: true, points: q.points });
      // il presentatore ha già giudicato: si rivela subito
      this.phase = 'closed';
      this.doReveal();
      return;
    }
    cur.status = 'wrong';
    this.lockedOut.add(cur.id);
    const pen = q.penalty ?? 0;
    if (p) p.score -= pen;
    this.answers.set(cur.id, { value: 'buzz', ms: cur.ms, correct: false, points: -pen });
    const waiting = this.buzzQueue.find((b) => b.status === 'waiting');
    if (waiting) {
      waiting.status = 'current';
      this.judging = true;
      this.changed();
    } else {
      this.resume();
    }
  }

  private checkAllAnswered() {
    const q = this.q;
    if (this.phase !== 'question' || !q || this.paused || !this.settings.closeWhenAllAnswered || this.plugin) return;
    if (q.type === 'buzzer' || q.type === 'tap' || q.type === 'draw') return;
    let eligible = [...this.players.values()].filter((p) => p.online);
    if (q.type === 'rps') eligible = eligible.filter((p) => this.rps.alive.has(p.id));
    if (!eligible.length) return;
    const done = q.type === 'reaction' ? this.reaction.results : this.answers;
    if (eligible.every((p) => done.has(p.id))) {
      clearTimeout(this.auxTimer);
      this.auxTimer = setTimeout(() => this.lock(), 300);
    }
  }

  /** chiude le risposte senza rivelare la soluzione */
  lock() {
    if (this.phase !== 'question') return;
    this.clearTimers();
    this.paused = false;
    this.judging = false;
    this.plugin?.onLock?.();
    this.phase = 'closed';
    this.changed();
    if (this.settings.autoReveal) this.timer = setTimeout(() => this.doReveal(), 1200);
  }

  /** rivela la risposta e assegna i punti */
  doReveal() {
    const q = this.q;
    if (!q || (this.phase !== 'closed' && this.phase !== 'question')) return;
    this.clearTimers();
    this.paused = false;
    this.judging = false;
    this.saveUndo();
    const opts = this.optionsOf(q);
    const distribution: number[] = new Array(opts.length).fill(0);
    const winners: RevealInfo['winners'] = [];
    const limitMs = q.timeLimit * 1000;
    const s = this.settings;
    const award = (id: string, points: number, value?: string) => {
      const p = this.players.get(id);
      if (!p) return;
      p.score += points;
      winners.push({ id, nickname: p.nickname, value, points });
    };

    if (this.plugin) {
      this.reveal = { distribution, winners };
      this.phase = 'reveal';
      const r = this.plugin.onReveal();
      if (r && r.distribution) distribution.splice(0, distribution.length, ...r.distribution);
    }

    switch (this.plugin ? 'plugin' : q.type) {
      case 'choice':
      case 'truefalse': {
        const fastestCorrect: string[] = [];
        for (const [id, a] of [...this.answers.entries()].sort((x, y) => x[1].ms - y[1].ms)) {
          const p = this.players.get(id);
          if (!p) continue;
          const idx = Number(a.value);
          if (a.value !== '') distribution[idx]++;
          a.correct = idx === q.correct;
          if (!a.correct) {
            // penalità per risposta sbagliata
            if (q.wrongPenalty) {
              a.points = -q.wrongPenalty;
              p.score -= q.wrongPenalty;
            }
            continue;
          }
          const frac = Math.min(1, a.ms / limitMs);
          let base: number;
          if (q.pointsLow != null) base = q.points - (q.points - q.pointsLow) * frac; // punti a inizio → fine tempo
          else {
            const minPct = Math.max(0, Math.min(100, s.speedBonusMinPct)) / 100;
            base = q.points * (s.speedBonus ? 1 - (1 - minPct) * frac : 1);
          }
          const streakMult = s.streakBonus ? 1 + Math.min((p.streak * s.streakBonusPct) / 100, s.streakBonusMaxPct / 100) : 1;
          a.points = Math.round(base * streakMult);
          // bonus ai primi 3 che rispondono giusto
          const bonus = q.bonus?.[fastestCorrect.length] ?? 0;
          if (bonus) a.points += bonus;
          fastestCorrect.push(id);
          p.score += a.points;
          p.correctCount++;
          p.streak++;
          if (fastestCorrect.length <= 3 && q.bonus?.some((b) => b > 0)) winners.push({ id, nickname: p.nickname, value: (a.ms / 1000).toFixed(2) + ' s', points: a.points });
        }
        for (const p of this.players.values()) {
          if (!this.answers.get(p.id)?.correct) p.streak = 0;
          // penalità per chi non risponde
          if (q.noAnswerPenalty && !this.answers.has(p.id)) {
            p.score -= q.noAnswerPenalty;
            this.answers.set(p.id, { value: '', ms: 0, correct: false, points: -q.noAnswerPenalty });
          }
        }
        break;
      }
      case 'fastest': {
        const sorted = [...this.answers.entries()].sort((a, b) => a[1].ms - b[1].ms);
        for (const [id, a] of sorted) {
          distribution[Number(a.value)]++;
          a.correct = Number(a.value) === q.correct;
          if (!a.correct && q.wrongPenalty) {
            a.points = -q.wrongPenalty;
            const p = this.players.get(id);
            if (p) p.score -= q.wrongPenalty;
          }
        }
        const first = sorted.find(([, a]) => a.correct);
        if (first) {
          first[1].points = q.points;
          this.players.get(first[0])!.correctCount++;
          award(first[0], q.points, (first[1].ms / 1000).toFixed(2) + ' s');
        }
        break;
      }
      case 'closest': {
        const target = q.numericAnswer ?? 0;
        const all = [...this.answers.entries()].map(([id, a]) => ({ id, a, val: Number(a.value.replace(',', '.')) }));
        // "senza superarlo": chi va oltre il valore giusto non vince
        if (q.noOver) for (const r of all) if (r.val > target) { r.a.correct = false; r.a.points = 0; }
        const ranked = all
          .filter((r) => !(q.noOver && r.val > target))
          .map((r) => ({ ...r, dist: Math.abs(r.val - target) }))
          .sort((x, y) => x.dist - y.dist || x.a.ms - y.a.ms);
        ranked.forEach((r, i) => {
          r.a.correct = i < SHARES.length;
          if (i < SHARES.length) {
            r.a.points = Math.round(q.points * SHARES[i]);
            if (i === 0) this.players.get(r.id)!.correctCount++;
            award(r.id, r.a.points, r.a.value);
          }
        });
        break;
      }
      case 'buzzer': {
        const w = this.buzzQueue.find((b) => b.status === 'correct');
        const p = w && this.players.get(w.id);
        if (p) winners.push({ id: p.id, nickname: p.nickname, points: q.points }); // punti già assegnati dal giudizio
        break;
      }
      case 'tap': {
        const ranked = [...this.taps.entries()].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
        ranked.slice(0, SHARES.length).forEach(([id, c], i) => {
          const pts = Math.round(q.points * SHARES[i]);
          this.answers.set(id, { value: String(c), ms: 0, correct: true, points: pts });
          award(id, pts, `${c} tap`);
        });
        for (const [id, c] of ranked.slice(SHARES.length)) this.answers.set(id, { value: String(c), ms: 0, correct: false, points: 0 });
        break;
      }
      case 'reaction': {
        const ranked = [...this.reaction.results.entries()]
          .filter(([, r]) => !r.early && r.ms != null)
          .sort((a, b) => a[1].ms! - b[1].ms!);
        ranked.slice(0, SHARES.length).forEach(([id, r], i) => {
          const pts = Math.round(q.points * SHARES[i]);
          this.answers.set(id, { value: `${r.ms} ms`, ms: r.ms!, correct: true, points: pts });
          award(id, pts, `${r.ms} ms`);
        });
        for (const [id, r] of this.reaction.results) {
          if (!this.answers.has(id)) this.answers.set(id, { value: r.early ? 'troppo presto' : `${r.ms} ms`, ms: r.ms ?? 0, correct: false, points: 0 });
        }
        break;
      }
      case 'rps': {
        const house = (['R', 'P', 'S'] as RpsMove[])[crypto.randomInt(3)];
        this.rps.house = house;
        const counts: [number, number, number] = [0, 0, 0];
        const losers: string[] = [];
        for (const id of this.rps.alive) {
          const m = this.rps.moves.get(id);
          if (m) counts[['R', 'P', 'S'].indexOf(m)]++;
          if (!m || beats[house] === m) losers.push(id); // nessuna mossa o battuto dal banco
        }
        // se perderebbero tutti, nessuno viene eliminato
        const eliminated = losers.length < this.rps.alive.size ? losers : [];
        for (const id of eliminated) this.rps.alive.delete(id);
        for (const [id, a] of this.answers) a.correct = this.rps.alive.has(id);
        // punti per ogni round superato
        const perWin = Number((q.mini as any)?.perWin) || 0;
        if (perWin) for (const id of this.rps.alive) if (this.rps.moves.has(id)) award(id, perWin, `round ${this.rps.round}`);
        this.rps.eliminated = eliminated.length;
        distribution.splice(0, distribution.length, ...counts);
        const lastman = (q.mini as any)?.mode === 'lastman';
        const rounds = lastman ? 30 : q.rounds ?? 3;
        this.rps.done = this.rps.round >= rounds || this.rps.alive.size <= 1;
        if (this.rps.done) {
          for (const id of this.rps.alive) {
            const a = this.answers.get(id) ?? { value: '', ms: 0, correct: true, points: 0 };
            a.points = q.points;
            a.correct = true;
            this.answers.set(id, a);
            const p = this.players.get(id);
            if (p) p.correctCount++;
            award(id, q.points, 'sopravvissuto');
          }
        }
        break;
      }
      case 'draw': {
        for (const id of this.draw.winnerIds) {
          if (!this.players.has(id)) continue;
          this.answers.set(id, { value: 'estratto', ms: 0, correct: true, points: q.points });
          award(id, q.points, 'estratto');
        }
        break;
      }
    }

    this.reveal = {
      correct: ['choice', 'truefalse', 'fastest'].includes(q.type) && !q.hideCorrect ? q.correct : undefined,
      numericAnswer: q.numericAnswer,
      answerText: q.answerText,
      credit: q.credit || undefined,
      distribution,
      winners,
    };
    this.phase = 'reveal';
    this.computeRanks();
    this.snapshot();
    this.changed();
  }

  private saveUndo() {
    // per il buzzer i punti si assegnano durante il giudizio: si salva una volta per domanda
    if (this.undoSnap?.qIndex === this.qIndex && this.q?.type === 'buzzer') return;
    this.undoSnap = {
      qIndex: this.qIndex,
      players: new Map([...this.players.values()].map((p) => [p.id, { score: p.score, streak: p.streak, correctCount: p.correctCount }])),
    };
  }

  /** Annulla ultima domanda: riporta i punteggi a prima della rivelazione */
  undoLast() {
    const snap = this.undoSnap;
    if (!snap) throw new Error('Niente da annullare.');
    if (this.plugin?.busy?.()) throw new Error("Attendi la fine dell'animazione.");
    this.clearTimers();
    for (const p of this.players.values()) {
      const s = snap.players.get(p.id);
      if (s) Object.assign(p, s);
    }
    this.undoSnap = undefined;
    this.computeRanks();
    this.snapshot();
    this.phase = 'leaderboard';
    this.reveal = undefined;
    this.changed();
  }

  setOverlay(kind: 'scores' | 'grid' | 'lucky' | null) {
    this.overlay = this.overlay === kind ? null : kind;
    if (this.overlay === 'lucky') {
      const pool = [...this.players.values()].filter((p) => p.online);
      if (!pool.length) { this.overlay = null; throw new Error('Nessun giocatore collegato.'); }
      const w = pool[crypto.randomInt(pool.length)];
      this.lucky = { nickname: w.nickname, color: w.color };
    }
    this.changed(true);
  }

  private overlayState(): HostState['overlay'] {
    if (this.overlay === 'scores') return { kind: 'scores' };
    if (this.overlay === 'lucky') {
      return { kind: 'lucky', winner: this.lucky, names: [...this.players.values()].filter((p) => p.online).map((p) => p.nickname).slice(0, 40) };
    }
    if (this.overlay === 'grid') {
      const revealed = this.phase === 'reveal' || this.phase === 'leaderboard';
      const all = [...this.players.values()].sort((a, b) => a.nickname.localeCompare(b.nickname));
      const cells = all.slice(0, 240).map((p) => {
        let answered = this.answers.has(p.id) || this.buzzQueue.some((b) => b.id === p.id);
        if (this.plugin) answered = this.plugin.answered(p.id);
        let status: GridStatus = answered ? 'answered' : 'waiting';
        if (revealed) {
          const r = this.plugin ? this.plugin.result(p.id) : this.answers.get(p.id) ? { correct: this.answers.get(p.id)!.correct } : null;
          status = !r || r.correct === null ? 'none' : r.correct ? 'correct' : 'wrong';
        }
        return { nickname: p.nickname, color: p.color, status };
      });
      return { kind: 'grid', cells, total: all.length };
    }
    return undefined;
  }

  /** contesto passato ai Moduli Gioco */
  private makeCtx(q: Question): MiniCtx {
    const info = (p: PlayerRt) => ({ id: p.id, nickname: p.nickname, color: p.color, score: p.score, rank: p.rank, online: p.online });
    return {
      q,
      cfg: (q.mini ?? {}) as Record<string, any>,
      players: () => [...this.players.values()].map(info),
      ranked: () => [...this.players.values()].sort((a, b) => a.rank - b.rank).map(info),
      lastScorers: () => this.lastScorerIds,
      now: () => Date.now(),
      changed: (urgent) => this.changed(urgent),
      setTimer: (fn, ms) => { this.pluginTimers.push(setTimeout(fn, ms)); },
      setInterval: (fn, ms) => { this.pluginTimers.push(setInterval(fn, ms)); },
      clearTimers: () => this.clearPluginTimers(),
      armLock: (ms) => {
        this.endsAt = Date.now() + ms;
        this.armTimer();
        this.changed();
      },
      lock: () => this.lock(),
      reveal: () => this.doReveal(),
      reopen: () => {
        this.clearTimers();
        this.reveal = undefined;
        this.phase = 'question';
        this.openedAt = Date.now();
        this.endsAt = 0;
        this.changed(true);
      },
      award: (id, points, value) => {
        const p = this.players.get(id);
        if (!p || !points) return;
        p.score += points;
        if (points > 0) {
          p.correctCount++;
          this.reveal?.winners.push({ id, nickname: p.nickname, value, points });
        }
      },
      finishScoring: () => {
        this.computeRanks();
        this.snapshot();
        this.changed();
      },
    };
  }

  miniInput(playerId: string, qIndex: number, action: string, value: unknown) {
    if (!this.plugin || qIndex !== this.qIndex) throw new Error('Gioco non attivo.');
    if (!this.players.has(playerId)) throw new Error('Non sei in partita.');
    if (this.paused) throw new Error('Gioco in pausa.');
    this.plugin.onInput(playerId, String(action), value);
  }

  miniHostAction(action: string, value: unknown) {
    if (!this.plugin?.onHostAction) throw new Error('Comando non disponibile.');
    this.plugin.onHostAction(action, value);
  }

  private nextRpsRound() {
    this.clearTimers();
    this.rps.round++;
    this.rps.moves.clear();
    this.rps.house = undefined;
    this.rps.eliminated = 0;
    this.answers.clear();
    this.reveal = undefined;
    this.phase = 'intro';
    this.openQuestion();
  }

  adjustScore(playerId: string, delta: number) {
    const p = this.players.get(playerId);
    if (!p) throw new Error('Giocatore non trovato.');
    p.score += Math.round(delta);
    this.computeRanks();
    this.changed();
  }

  kick(playerId: string) {
    this.players.delete(playerId);
    this.answers.delete(playerId);
    this.taps.delete(playerId);
    this.rps.alive.delete(playerId);
    this.buzzQueue = this.buzzQueue.filter((b) => b.id !== playerId);
    this.computeRanks();
    this.onKick(playerId);
    this.changed();
  }

  finish() {
    if (!this.quiz) return;
    this.clearTimers();
    this.phase = 'final';
    this.computeRanks();
    const ranked = [...this.players.values()].sort((a, b) => a.rank - b.rank);
    this.store.results.push({
      id: this.gameId,
      quizId: this.quiz.id,
      quizTitle: this.quiz.title,
      startedAt: this.startedAt,
      endedAt: Date.now(),
      players: ranked.map((p) => ({ profileId: p.id, nickname: p.nickname, score: p.score, rank: p.rank, correctCount: p.correctCount, team: p.team != null ? this.settings.teamNames[p.team] : undefined })),
      synced: false,
    });
    this.store.save('results', true);
    this.store.saveSnapshot(null);
    this.store.backup('fine-partita');
    this.changed();
  }

  reset() {
    this.clearTimers();
    this.quiz = undefined;
    this.qIndex = -1;
    this.phase = 'idle';
    this.resetQuestionState();
    this.store.saveSnapshot(null);
    this.changed();
  }

  // ---------- supporto ----------

  private optionsOf(q: Question) {
    if (q.type === 'truefalse') return tfLabels(q);
    if (q.type === 'choice' || q.type === 'fastest') return q.options;
    return [];
  }

  private resetQuestionState() {
    this.plugin = undefined;
    this.answers.clear();
    this.buzzQueue = [];
    this.lockedOut.clear();
    this.reveal = undefined;
    this.paused = false;
    this.judging = false;
    this.taps.clear();
    this.reaction = { goAt: 0, go: false, results: new Map() };
    this.rps = { round: 0, alive: new Set(), moves: new Map(), house: undefined, eliminated: 0, done: false };
    this.draw = { winnerId: undefined, names: [], winnerIds: [], labels: [] };
  }

  private clearTimers() {
    clearTimeout(this.timer);
    clearTimeout(this.auxTimer);
    this.timer = undefined;
    this.auxTimer = undefined;
    this.clearPluginTimers();
  }

  private clearPluginTimers() {
    for (const t of this.pluginTimers) { clearTimeout(t); clearInterval(t); }
    this.pluginTimers = [];
  }

  private computeRanks() {
    const sorted = [...this.players.values()].sort(
      (a, b) => b.score - a.score || b.correctCount - a.correctCount || a.nickname.localeCompare(b.nickname),
    );
    let rank = 0;
    let last: number | null = null;
    sorted.forEach((p, i) => {
      if (p.score !== last) rank = i + 1;
      last = p.score;
      p.prevRank = p.rank || rank;
      p.rank = rank;
    });
  }

  private changed(urgent = false) {
    this.onChange(urgent);
  }

  private snapshot() {
    if (!this.quiz) return;
    const snap: Snapshot = {
      gameId: this.gameId, quiz: this.quiz, qIndex: this.qIndex, startedAt: this.startedAt,
      players: [...this.players.values()],
    };
    this.store.saveSnapshot(snap);
  }

  private restore(s: Snapshot) {
    this.quiz = s.quiz;
    this.gameId = s.gameId;
    this.qIndex = s.qIndex;
    this.startedAt = s.startedAt;
    for (const p of s.players) this.players.set(p.id, { ...p, online: false });
    // si riparte dalla classifica dell'ultimo elemento completato
    this.phase = s.qIndex >= 0 ? 'leaderboard' : 'lobby';
  }

  // ---------- proiezioni dello stato ----------

  private pub(p: PlayerRt): PlayerPublic {
    return { id: p.id, nickname: p.nickname, color: p.color, score: p.score, online: p.online, rank: p.rank, prevRank: p.prevRank, streak: p.streak, team: p.team };
  }

  private questionPublic(): QuestionPublic | undefined {
    const q = this.q;
    if (!q || !this.quiz || this.phase === 'lobby' || this.phase === 'final') return undefined;
    return {
      index: this.qIndex, total: this.quiz.questions.length, type: q.type, text: q.text, subtitle: q.subtitle, image: q.image,
      options: this.optionsOf(q), timeLimit: q.timeLimit, points: q.points, rounds: q.rounds,
      variant: q.variant, unit: q.unit, noOver: q.noOver,
      hideCountdown: q.hideCountdown, hideCorrect: q.hideCorrect, noIndividualFeedback: q.noIndividualFeedback, revisable: q.revisable,
      bgColor1: q.bgColor1, bgColor2: q.bgColor2, bgImage: q.bgImage, layout: q.layout, mini: this.publicMini(q),
    };
  }

  /** configurazione del gioco senza le soluzioni (differenze, luogo giusto…) */
  private publicMini(q: Question) {
    if (!q.mini) return undefined;
    const secret = (MINI_CONFIG[q.type] ?? []).filter((f) => f.secret).map((f) => f.key);
    if (!secret.length) return q.mini;
    return Object.fromEntries(Object.entries(q.mini).filter(([k]) => !secret.includes(k)));
  }

  private miniHost(): MiniHost | undefined {
    const q = this.q;
    if (!q) return undefined;
    if (this.plugin) return { plugin: this.plugin.host() };
    switch (q.type) {
      case 'tap': {
        const lanes = [...this.taps.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([id, count]) => {
            const p = this.players.get(id);
            return { id, nickname: p?.nickname ?? '?', color: p?.color ?? '#888', count };
          });
        return { tap: { lanes } };
      }
      case 'reaction':
        return { reaction: { go: this.reaction.go, responded: this.reaction.results.size } };
      case 'rps': {
        const counts: [number, number, number] = [0, 0, 0];
        if (this.phase === 'reveal') for (const m of this.rps.moves.values()) counts[['R', 'P', 'S'].indexOf(m)]++;
        return {
          rps: {
            round: this.rps.round, rounds: q.rounds ?? 3, alive: this.rps.alive.size, house: this.rps.house,
            counts, eliminated: this.rps.eliminated, done: this.rps.done,
          },
        };
      }
      case 'draw': {
        const w = this.phase === 'reveal' && this.draw.winnerId ? this.players.get(this.draw.winnerId) : undefined;
        return {
          draw: {
            names: this.draw.names,
            winner: w ? { id: w.id, nickname: w.nickname, color: w.color } : undefined,
            labels: this.phase === 'reveal' ? this.draw.labels : undefined,
          },
        };
      }
      default:
        return undefined;
    }
  }

  hostState(full: boolean): HostState {
    const all = [...this.players.values()];
    const board = all.sort((a, b) => a.rank - b.rank).map((p) => this.pub(p));
    const q = this.q;
    let answeredCount = this.answers.size;
    if (q?.type === 'reaction') answeredCount = this.reaction.results.size;
    if (q?.type === 'tap') answeredCount = this.taps.size;
    if (this.plugin) answeredCount = this.plugin.count();
    if (q?.type === 'buzzer') answeredCount = this.buzzQueue.length;
    const showSize = this.phase === 'lobby' ? 80 : Math.max(3, Math.min(30, this.settings.leaderboardSize));
    return {
      phase: this.phase,
      quizId: this.quiz?.id,
      quizTitle: this.quiz?.title,
      settings: full ? this.settings : this.publicSettings(true),
      joinUrl: this.joinUrl(),
      ...this.netInfo(),
      question: this.questionPublic(),
      endsAt: this.phase === 'question' ? this.endsAt : undefined,
      introEndsAt: this.phase === 'intro' && this.introEndsAt ? this.introEndsAt : undefined,
      paused: this.paused,
      remainingMs: this.paused ? this.remainingMs : undefined,
      answeredCount,
      playerCount: all.length,
      onlineCount: all.filter((p) => p.online).length,
      reveal: this.reveal,
      buzzQueue: this.buzzQueue.map((b) => {
        const p = this.players.get(b.id);
        return { id: b.id, nickname: p?.nickname ?? '?', color: p?.color ?? '#888', ms: b.ms, status: b.status };
      }),
      mini: this.phase === 'lobby' ? undefined : this.miniHost(),
      leaderboard: full ? board : board.slice(0, showSize),
      hasNext: this.hasNext(),
      overlay: this.overlayState(),
      teams: this.teamsBoard(),
      canUndo: !!this.undoSnap && this.undoSnap.qIndex === this.qIndex && (this.phase === 'reveal' || this.phase === 'leaderboard'),
    };
  }

  private miniPlayer(id: string): MiniPlayer | undefined {
    const q = this.q;
    if (!q) return undefined;
    if (this.plugin) return { plugin: this.plugin.player(id) };
    switch (q.type) {
      case 'tap':
        return { tapCount: this.taps.get(id) ?? 0 };
      case 'reaction':
        return { reactionGo: this.reaction.go, reaction: this.reaction.results.get(id) };
      case 'rps':
        return {
          rpsAlive: this.rps.alive.size === 0 || this.rps.alive.has(id),
          rpsRound: this.rps.round,
          myMove: this.rps.moves.get(id),
          house: this.phase === 'reveal' ? this.rps.house : undefined,
        };
      case 'draw':
        return { drawWinner: this.phase === 'reveal' ? this.draw.winnerIds.includes(id) : undefined };
      default:
        return undefined;
    }
  }

  playerState(id: string): PlayerState | null {
    const p = this.players.get(id);
    if (!p) return null;
    const a = this.answers.get(id);
    const q = this.q;
    // il risultato arriva al telefono SOLO dopo la rivelazione
    const showResult = this.phase === 'reveal' || this.phase === 'leaderboard';
    const buzzIdx = this.buzzQueue.findIndex((b) => b.id === id);
    let answerLabel: string | undefined;
    if (a && q && this.settings.showMyAnswerOnPhone) {
      if (q.type === 'closest') answerLabel = a.value;
      else if (['choice', 'truefalse', 'fastest'].includes(q.type)) answerLabel = this.optionsOf(q)[Number(a.value)];
    }
    let answered = !!a || buzzIdx >= 0;
    if (this.plugin) answered = this.plugin.answered(id);
    if (q?.type === 'reaction') answered = this.reaction.results.has(id);
    return {
      phase: this.phase,
      settings: this.publicSettings(false),
      me: this.pub(p),
      playerCount: this.players.size,
      question: this.questionPublic(),
      endsAt: this.phase === 'question' ? this.endsAt : undefined,
      paused: this.paused,
      remainingMs: this.paused ? this.remainingMs : undefined,
      answered,
      myAnswer: answerLabel,
      lockedOut: this.lockedOut.has(id),
      buzzPosition: buzzIdx >= 0 ? buzzIdx + 1 : undefined,
      result: showResult && this.plugin
        ? this.plugin.result(id) ?? undefined
        : showResult && q && SCORED_TYPES.includes(q.type)
        ? q.noIndividualFeedback
          ? { correct: null, points: 0, answer: answerLabel }
          : { correct: a ? a.correct : null, points: a?.points ?? 0, answer: answerLabel }
        : undefined,
      reveal: showResult ? this.reveal : undefined,
      mini: this.miniPlayer(id),
      teams: this.teamsBoard(),
    };
  }
}

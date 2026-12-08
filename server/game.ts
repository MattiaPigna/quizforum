// Motore di gioco: tutto lo stato della partita vive in memoria.
// Il disco viene usato solo per un'istantanea a fine domanda (ripresa dopo crash) e per i risultati finali.
import crypto from 'node:crypto';
import type {
  BuzzEntry, HostState, Phase, PlayerPublic, PlayerState, Question, QuestionPublic, Quiz, RevealInfo,
} from '../src/shared/types';
import type { Store, Profile } from './store';

interface PlayerRt {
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

  openedAt = 0;
  endsAt = 0;
  paused = false;
  remainingMs = 0;
  private pausedAt = 0;
  private judging = false;
  private timer?: NodeJS.Timeout;
  private auxTimer?: NodeJS.Timeout;

  /** chiamata a ogni cambiamento: il server raggruppa gli invii */
  onChange: () => void = () => {};
  /** chiamata quando un giocatore viene rimosso */
  onKick: (playerId: string) => void = () => {};

  constructor(private store: Store, private joinUrl: () => string) {
    const snap = store.loadSnapshot<Snapshot>();
    if (snap?.quiz) this.restore(snap);
  }

  // ---------- gestione partita ----------

  loadQuiz(quiz: Quiz) {
    this.clearTimers();
    this.quiz = structuredClone(quiz);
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
    if (p && p.online !== online) {
      p.online = online;
      this.changed();
      // se esce l'ultimo che doveva ancora rispondere, la domanda si chiude
      const q = this.q;
      if (!online && this.phase === 'question' && q && q.type !== 'buzzer' && !this.paused) {
        const onlineCount = [...this.players.values()].filter((x) => x.online).length;
        const answeredOnline = [...this.answers.keys()].filter((pid) => this.players.get(pid)?.online).length;
        if (onlineCount > 0 && answeredOnline >= onlineCount && !this.auxTimer) {
          this.auxTimer = setTimeout(() => this.closeQuestion(), 250);
        }
      }
    }
  }

  next() {
    switch (this.phase) {
      case 'lobby':
        return this.startQuestion(0);
      case 'intro':
        return this.openQuestion();
      case 'question':
        return this.closeQuestion();
      case 'reveal':
        if (this.store.settings.showLeaderboardEveryQuestion && this.hasNext()) {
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

  private advance() {
    if (this.hasNext()) this.startQuestion(this.qIndex + 1);
    else this.finish();
  }

  hasNext() {
    return !!this.quiz && this.qIndex + 1 < this.quiz.questions.length;
  }

  private get q(): Question | undefined {
    return this.quiz?.questions[this.qIndex];
  }

  private startQuestion(i: number) {
    this.clearTimers();
    this.qIndex = i;
    this.resetQuestionState();
    this.phase = 'intro';
    this.timer = setTimeout(() => this.openQuestion(), this.store.settings.introSeconds * 1000);
    this.changed();
  }

  private openQuestion() {
    const q = this.q;
    if (!q || this.phase !== 'intro') return;
    this.clearTimers();
    this.phase = 'question';
    this.openedAt = Date.now();
    this.endsAt = this.openedAt + q.timeLimit * 1000;
    this.paused = false;
    this.armTimer();
    this.changed();
  }

  private armTimer() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.closeQuestion(), Math.max(0, this.endsAt - Date.now()));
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

  addTime(seconds: number) {
    if (this.phase !== 'question') return;
    if (this.paused) this.remainingMs += seconds * 1000;
    else {
      this.endsAt += seconds * 1000;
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

  answer(playerId: string, qIndex: number, value: string, clientTs: number) {
    const q = this.q;
    if (this.phase !== 'question' || !q || qIndex !== this.qIndex) throw new Error('Domanda chiusa.');
    if (this.paused) throw new Error('Gioco in pausa.');
    if (q.type === 'buzzer') throw new Error('Usa il pulsante.');
    if (!this.players.has(playerId)) throw new Error('Non sei in partita.');
    if (this.answers.has(playerId)) return; // doppione: ignorato
    value = String(value).slice(0, 40);
    if (q.type === 'closest') {
      if (!Number.isFinite(Number(value.replace(',', '.')))) throw new Error('Inserisci un numero.');
    } else {
      const idx = Number(value);
      if (!Number.isInteger(idx) || idx < 0 || idx >= this.optionsOf(q).length) throw new Error('Risposta non valida.');
    }
    this.answers.set(playerId, { value, ms: this.responseMs(clientTs), correct: null, points: 0 });

    if (q.type === 'fastest' && Number(value) === q.correct && !this.auxTimer) {
      this.auxTimer = setTimeout(() => this.closeQuestion(), FASTEST_GRACE_MS);
    }
    // tutti i giocatori collegati hanno risposto: si chiude subito
    const online = [...this.players.values()].filter((p) => p.online).length;
    const answeredOnline = [...this.answers.keys()].filter((pid) => this.players.get(pid)?.online).length;
    if (answeredOnline >= online && online > 0) {
      clearTimeout(this.auxTimer);
      this.auxTimer = setTimeout(() => this.closeQuestion(), 250);
    }
    this.changed();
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
    if (correct) {
      cur.status = 'correct';
      if (p) {
        p.score += q.points;
        p.correctCount++;
      }
      this.answers.set(cur.id, { value: 'buzz', ms: cur.ms, correct: true, points: q.points });
      this.closeQuestion();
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

  closeQuestion() {
    const q = this.q;
    if (this.phase !== 'question' || !q) return;
    this.clearTimers();
    this.paused = false;
    this.judging = false;
    const opts = this.optionsOf(q);
    const distribution = new Array(opts.length).fill(0);
    const winners: RevealInfo['winners'] = [];
    const limitMs = q.timeLimit * 1000;

    if (q.type === 'choice' || q.type === 'truefalse') {
      for (const [id, a] of this.answers) {
        const p = this.players.get(id);
        if (!p) continue;
        const idx = Number(a.value);
        distribution[idx]++;
        a.correct = idx === q.correct;
        if (a.correct) {
          const speed = 1 - 0.5 * Math.min(1, a.ms / limitMs);
          const streakMult = 1 + 0.1 * Math.min(p.streak, 5);
          a.points = Math.round(q.points * speed * streakMult);
          p.score += a.points;
          p.correctCount++;
          p.streak++;
        }
      }
      for (const p of this.players.values()) if (!this.answers.get(p.id)?.correct) p.streak = 0;
    } else if (q.type === 'fastest') {
      const sorted = [...this.answers.entries()].sort((a, b) => a[1].ms - b[1].ms);
      for (const [, a] of sorted) {
        distribution[Number(a.value)]++;
        a.correct = Number(a.value) === q.correct;
      }
      const first = sorted.find(([, a]) => a.correct);
      if (first) {
        const p = this.players.get(first[0]);
        first[1].points = q.points;
        if (p) {
          p.score += q.points;
          p.correctCount++;
          winners.push({ id: p.id, nickname: p.nickname, value: (first[1].ms / 1000).toFixed(2) + ' s', points: q.points });
        }
      }
    } else if (q.type === 'closest') {
      const target = q.numericAnswer ?? 0;
      const ranked = [...this.answers.entries()]
        .map(([id, a]) => ({ id, a, dist: Math.abs(Number(a.value.replace(',', '.')) - target) }))
        .sort((x, y) => x.dist - y.dist || x.a.ms - y.a.ms);
      const shares = [1, 0.6, 0.3];
      ranked.forEach((r, i) => {
        r.a.correct = i < shares.length;
        if (i < shares.length) {
          const p = this.players.get(r.id);
          r.a.points = Math.round(q.points * shares[i]);
          if (p) {
            p.score += r.a.points;
            if (i === 0) p.correctCount++;
            winners.push({ id: p.id, nickname: p.nickname, value: r.a.value, points: r.a.points });
          }
        }
      });
    } else if (q.type === 'buzzer') {
      const w = this.buzzQueue.find((b) => b.status === 'correct');
      const p = w && this.players.get(w.id);
      if (p) winners.push({ id: p.id, nickname: p.nickname, points: q.points });
    }

    this.reveal = {
      correct: q.type === 'closest' || q.type === 'buzzer' ? undefined : q.correct,
      numericAnswer: q.numericAnswer,
      answerText: q.answerText,
      distribution,
      winners,
    };
    this.phase = 'reveal';
    this.computeRanks();
    this.snapshot();
    this.changed();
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
      players: ranked.map((p) => ({ profileId: p.id, nickname: p.nickname, score: p.score, rank: p.rank, correctCount: p.correctCount })),
      synced: false,
    });
    this.store.save('results', true);
    this.store.saveSnapshot(null);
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
    return q.type === 'truefalse' ? ['Vero', 'Falso'] : q.options;
  }

  private resetQuestionState() {
    this.answers.clear();
    this.buzzQueue = [];
    this.lockedOut.clear();
    this.reveal = undefined;
    this.paused = false;
    this.judging = false;
  }

  private clearTimers() {
    clearTimeout(this.timer);
    clearTimeout(this.auxTimer);
    this.timer = undefined;
    this.auxTimer = undefined;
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

  private changed() {
    this.onChange();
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
    // si riparte dalla classifica dell'ultima domanda completata
    this.phase = s.qIndex >= 0 ? 'leaderboard' : 'lobby';
  }

  // ---------- proiezioni dello stato ----------

  private pub(p: PlayerRt): PlayerPublic {
    return { id: p.id, nickname: p.nickname, color: p.color, score: p.score, online: p.online, rank: p.rank, prevRank: p.prevRank, streak: p.streak };
  }

  private questionPublic(): QuestionPublic | undefined {
    const q = this.q;
    if (!q || !this.quiz || this.phase === 'lobby' || this.phase === 'final') return undefined;
    return {
      index: this.qIndex, total: this.quiz.questions.length, type: q.type, text: q.text, image: q.image,
      options: this.optionsOf(q), timeLimit: q.timeLimit, points: q.points,
    };
  }

  hostState(full: boolean): HostState {
    const all = [...this.players.values()];
    const board = all.sort((a, b) => a.rank - b.rank).map((p) => this.pub(p));
    return {
      phase: this.phase,
      quizId: this.quiz?.id,
      quizTitle: this.quiz?.title,
      settings: this.store.settings,
      joinUrl: this.joinUrl(),
      question: this.questionPublic(),
      endsAt: this.phase === 'question' ? this.endsAt : undefined,
      paused: this.paused,
      remainingMs: this.paused ? this.remainingMs : undefined,
      answeredCount: this.answers.size,
      playerCount: all.length,
      onlineCount: all.filter((p) => p.online).length,
      reveal: this.reveal,
      buzzQueue: this.buzzQueue.map((b) => {
        const p = this.players.get(b.id);
        return { id: b.id, nickname: p?.nickname ?? '?', color: p?.color ?? '#888', ms: b.ms, status: b.status };
      }),
      // in sala d'attesa il maxischermo mostra più nomi
      leaderboard: full ? board : board.slice(0, this.phase === 'lobby' ? 80 : 10),
      hasNext: this.hasNext(),
    };
  }

  playerState(id: string): PlayerState | null {
    const p = this.players.get(id);
    if (!p) return null;
    const a = this.answers.get(id);
    const q = this.q;
    const showResult = this.phase === 'reveal' || this.phase === 'leaderboard';
    const buzzIdx = this.buzzQueue.findIndex((b) => b.id === id);
    let answerLabel: string | undefined;
    if (a && q) {
      if (q.type === 'closest') answerLabel = a.value;
      else if (q.type !== 'buzzer') answerLabel = this.optionsOf(q)[Number(a.value)];
    }
    return {
      phase: this.phase,
      settings: this.store.settings,
      me: this.pub(p),
      playerCount: this.players.size,
      question: this.questionPublic(),
      endsAt: this.phase === 'question' ? this.endsAt : undefined,
      paused: this.paused,
      remainingMs: this.paused ? this.remainingMs : undefined,
      answered: !!a || buzzIdx >= 0,
      myAnswer: answerLabel,
      lockedOut: this.lockedOut.has(id),
      buzzPosition: buzzIdx >= 0 ? buzzIdx + 1 : undefined,
      result: showResult ? { correct: a ? a.correct : null, points: a?.points ?? 0, answer: answerLabel } : undefined,
      reveal: showResult ? this.reveal : undefined,
    };
  }
}

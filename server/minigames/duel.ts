// Duello: spara per primo dopo il segnale. Duello casuale a coppie o eliminazione dei più lenti.
import { type MiniCtx, type MiniGame, num, shuffle } from './base';

export class Duel implements MiniGame {
  private round = 1;
  private stage: 'ready' | 'go' = 'ready';
  private goAt = 0;
  private alive = new Set<string>();
  private dueled = new Set<string>();
  private pair: string[] = [];
  private shots = new Map<string, number | null>(); // ms di reazione, null = troppo presto
  private outcome: { winner?: string; loser?: string; eliminated: string[]; early: string[] } = { eliminated: [], early: [] };
  private revealed = false;
  private done = false;

  constructor(private ctx: MiniCtx) {}

  private get mode() { return this.ctx.cfg.mode === 'elimination' ? 'elimination' : 'random'; }

  onOpen() {
    this.alive = new Set(this.ctx.players().filter((p) => p.online).map((p) => p.id));
    this.startRound();
  }

  private startRound() {
    this.shots.clear();
    this.revealed = false;
    this.outcome = { eliminated: [], early: [] };
    if (this.mode === 'random') {
      const pool = shuffle([...this.alive].filter((id) => !this.dueled.has(id)));
      this.pair = (pool.length >= 2 ? pool : shuffle([...this.alive])).slice(0, 2);
    } else this.pair = [...this.alive];
    this.stage = 'ready';
    const delay = 2000 + Math.random() * 3500;
    this.ctx.changed(true);
    this.ctx.setTimer(() => {
      this.stage = 'go';
      this.goAt = this.ctx.now();
      this.ctx.changed(true);
      this.ctx.armLock(Math.max(3, this.ctx.q.timeLimit) * 1000);
    }, delay);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'shoot') return;
    if (this.revealed || this.shots.has(id)) return;
    if (!this.alive.has(id)) throw new Error('Sei fuori dal gioco.');
    if (this.stage === 'ready') this.shots.set(id, null);
    else {
      const real = this.ctx.now() - this.goAt;
      const v = Number(value);
      this.shots.set(id, Math.max(0, Math.min(Number.isFinite(v) ? Math.round(v) : real, real)));
    }
    this.ctx.changed();
    // duello: appena spara uno dei due (in tempo), il duello è deciso
    if (this.mode === 'random' && this.pair.every((p) => this.shots.has(p) || this.stage === 'go' && this.pair.some((x) => this.shots.get(x) != null))) {
      if (this.pair.some((x) => this.shots.get(x) != null) || this.pair.every((p) => this.shots.has(p))) this.ctx.lock();
    }
    if (this.mode === 'elimination' && this.pair.every((p) => this.shots.has(p))) this.ctx.lock();
  }

  onReveal() {
    this.revealed = true;
    const c = this.ctx.cfg;
    const lose = num(c.losePenalty, 100, 0);
    const early = num(c.earlyPenalty, 50, 0);
    const award = (id: string, pts: number, v?: string) => this.ctx.award(id, pts, v);
    for (const [id, ms] of this.shots) {
      if (ms == null || (this.mode === 'random' && !this.pair.includes(id))) {
        this.outcome.early.push(id);
        if (early) award(id, -early, 'troppo presto');
      }
    }
    if (this.mode === 'random') {
      const [a, b] = this.pair;
      const sa = this.shots.get(a);
      const sb = this.shots.get(b);
      let w: string | undefined;
      if (sa === null && sb !== null) w = b;
      else if (sb === null && sa !== null) w = a;
      else if (sa != null && (sb == null || sa <= sb)) w = a;
      else if (sb != null) w = b;
      const l = w === a ? b : w === b ? a : undefined;
      this.outcome.winner = w;
      this.outcome.loser = l;
      if (w) award(w, this.ctx.q.points, this.shots.get(w) != null ? `${this.shots.get(w)} ms` : undefined);
      if (l) {
        if (lose) award(l, -lose, 'colpito');
        this.alive.delete(l);
        this.outcome.eliminated.push(l);
      }
      this.pair.forEach((p) => this.dueled.add(p));
    } else {
      const valid = this.pair.filter((id) => this.shots.get(id) != null).sort((x, y) => this.shots.get(x)! - this.shots.get(y)!);
      const slowCount = Math.floor((valid.length * num(c.percent, 50, 5, 95)) / 100);
      const slow = valid.slice(valid.length - slowCount);
      const out = [...this.pair.filter((id) => !this.shots.has(id) || this.shots.get(id) == null), ...slow];
      // non si eliminano tutti
      const toOut = out.length >= this.alive.size ? out.slice(0, this.alive.size - 1) : out;
      for (const id of toOut) { this.alive.delete(id); this.outcome.eliminated.push(id); if (lose && slow.includes(id)) award(id, -lose, 'troppo lento'); }
      valid.filter((id) => this.alive.has(id)).slice(0, 3).forEach((id) => award(id, this.ctx.q.points, `${this.shots.get(id)} ms`));
    }
    const maxRounds = num(c.rounds, 3, 1, 30);
    this.done = this.round >= maxRounds || this.alive.size <= 1 || (this.mode === 'random' && [...this.alive].filter((id) => !this.dueled.has(id)).length < 2 && this.alive.size < 2);
    if (this.done && this.alive.size === 1) award([...this.alive][0], num(c.survivor, 500, 0), 'ultimo sopravvissuto');
    return {};
  }

  hasMoreRounds() { return !this.done; }

  nextRound() {
    this.round++;
    this.ctx.reopen();
    this.startRound();
  }

  host() {
    const nick = (id?: string) => this.ctx.players().find((p) => p.id === id)?.nickname;
    return {
      mode: this.mode, round: this.round, rounds: num(this.ctx.cfg.rounds, 3, 1, 30), stage: this.stage, alive: this.alive.size,
      pair: this.mode === 'random' ? this.pair.map((id) => nick(id) ?? '?') : undefined,
      shots: this.shots.size, revealed: this.revealed, done: this.done,
      winner: nick(this.outcome.winner), loser: nick(this.outcome.loser),
      eliminated: this.revealed ? this.outcome.eliminated.map((id) => nick(id) ?? '?') : undefined,
      early: this.revealed ? this.outcome.early.map((id) => nick(id) ?? '?') : undefined,
      fastest: this.revealed ? [...this.shots.entries()].filter(([, ms]) => ms != null).sort((a, b) => a[1]! - b[1]!).slice(0, 5).map(([id, ms]) => ({ name: nick(id) ?? '?', ms })) : undefined,
    };
  }

  player(id: string) {
    return {
      mode: this.mode, round: this.round, stage: this.stage, alive: this.alive.has(id), inPair: this.mode === 'elimination' || this.pair.includes(id),
      shot: this.shots.has(id) ? this.shots.get(id) : undefined, hasShot: this.shots.has(id),
    };
  }

  answered(id: string) { return this.shots.has(id); }
  count() { return this.shots.size; }

  result(id: string) {
    if (!this.revealed) return null;
    if (this.outcome.early.includes(id)) return { correct: false, points: 0 };
    if (this.outcome.eliminated.includes(id)) return { correct: false, points: 0 };
    if (this.outcome.winner === id) return { correct: true, points: this.ctx.q.points };
    if (!this.pair.includes(id)) return { correct: null, points: 0 };
    return { correct: true, points: 0 };
  }
}

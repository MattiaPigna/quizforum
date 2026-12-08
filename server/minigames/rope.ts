// Tiro alla Fune: squadra ROSSA contro BLU, ogni pressione tira la fune.
import { type MiniCtx, type MiniGame, num, shuffle } from './base';

const LIMIT: Record<string, number> = { short: 50, normal: 80, long: 120 };
const STRENGTH: Record<string, number> = { low: 0.6, normal: 1, high: 1.6 };
const TICK = 100;

export class Rope implements MiniGame {
  private teams = new Map<string, 'R' | 'B'>();
  private pos = 0; // >0 verso il rosso
  private counts = new Map<string, number>();
  private tickPulls = { R: 0, B: 0 };
  private active = { R: new Set<string>(), B: new Set<string>() };
  private round = 1;
  private winner?: 'R' | 'B' | 'draw';
  private wins = { R: 0, B: 0 };
  private won = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get limit() { return LIMIT[String(this.ctx.cfg.distance)] ?? LIMIT.normal; }

  onOpen() {
    const players = this.ctx.ranked().filter((p) => p.online);
    const split = String(this.ctx.cfg.split ?? 'alternate');
    const list = split === 'random' ? shuffle(players) : players;
    list.forEach((p, i) => this.teams.set(p.id, i % 2 === 0 ? 'R' : 'B'));
    this.startRound();
  }

  private startRound() {
    this.pos = 0;
    this.winner = undefined;
    this.counts.clear();
    this.active = { R: new Set(), B: new Set() };
    const k = STRENGTH[String(this.ctx.cfg.strength)] ?? 1;
    const size = { R: 0, B: 0 };
    for (const t of this.teams.values()) size[t]++;
    this.ctx.setInterval(() => {
      const bal = String(this.ctx.cfg.balance ?? 'member');
      const div = (t: 'R' | 'B') => (bal === 'member' ? Math.max(1, size[t]) : bal === 'active' ? Math.max(1, this.active[t].size) : 1);
      const force = (this.tickPulls.R / div('R') - this.tickPulls.B / div('B')) * (bal === 'none' ? 0.15 : 1.2) * k;
      this.tickPulls = { R: 0, B: 0 };
      this.pos = Math.max(-this.limit, Math.min(this.limit, this.pos + force));
      if (Math.abs(this.pos) >= this.limit) this.ctx.lock();
      this.ctx.changed();
    }, TICK);
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'pull') return;
    const t = this.teams.get(id);
    if (!t) throw new Error('Non sei in una squadra (sei entrato dopo l\'inizio).');
    const total = Math.floor(Number(value) || 0);
    const prev = this.counts.get(id) ?? 0;
    const delta = Math.max(0, Math.min(total - prev, 8));
    this.counts.set(id, Math.max(prev, total));
    if (delta) {
      this.tickPulls[t] += delta;
      this.active[t].add(id);
    }
  }

  onLock() {
    this.winner = this.pos > 2 ? 'R' : this.pos < -2 ? 'B' : 'draw';
  }

  onReveal() {
    this.winner ??= this.pos > 2 ? 'R' : this.pos < -2 ? 'B' : 'draw';
    if (this.winner !== 'draw') {
      this.wins[this.winner]++;
      for (const [id, t] of this.teams) {
        if (t === this.winner) {
          this.won.set(id, (this.won.get(id) ?? 0) + this.ctx.q.points);
          this.ctx.award(id, this.ctx.q.points);
        }
      }
    }
    return {};
  }

  hasMoreRounds() { return this.round < num(this.ctx.cfg.rounds, 1, 1, 5); }

  nextRound() {
    this.round++;
    this.ctx.reopen();
    this.startRound();
  }

  host() {
    const size = { R: 0, B: 0 };
    for (const t of this.teams.values()) size[t]++;
    return { pos: this.pos, limit: this.limit, size, round: this.round, rounds: num(this.ctx.cfg.rounds, 1, 1, 5), winner: this.winner, wins: this.wins };
  }

  player(id: string) {
    return { team: this.teams.get(id), pos: this.pos, limit: this.limit, winner: this.winner, pulls: this.counts.get(id) ?? 0 };
  }

  answered(id: string) { return this.counts.has(id); }
  count() { return this.counts.size; }

  result(id: string) {
    if (!this.winner) return null;
    const t = this.teams.get(id);
    if (!t || this.winner === 'draw') return { correct: null, points: 0 };
    return { correct: t === this.winner, points: t === this.winner ? this.ctx.q.points : 0 };
  }
}

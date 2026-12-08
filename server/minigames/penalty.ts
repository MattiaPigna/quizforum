// Calci di Rigore: si indovina dove finirà il tiro (A-D angoli, E fuori, F parato).
import { type MiniCtx, type MiniGame, num, weighted, Tally } from './base';

export const ZONES = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export class Penalty implements MiniGame {
  private round = 1;
  private picks = new Map<string, number>();
  private outcome?: number;
  private tally = new Tally();
  private roundPts = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get kicks() { return num(this.ctx.cfg.kicks, 3, 1, 10); }

  onOpen() {
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'pick') return;
    if (this.outcome != null) throw new Error('Tiro già effettuato.');
    const z = Number(value);
    if (!Number.isInteger(z) || z < 0 || z > 5) throw new Error('Zona non valida.');
    this.picks.set(id, z);
    this.ctx.changed();
  }

  onReveal() {
    const c = this.ctx.cfg;
    const weights = ZONES.map((z) => num(c['p' + z], 1, 0, 100));
    this.outcome = weighted(weights);
    this.roundPts.clear();
    for (const [id, z] of this.picks) {
      if (z === this.outcome) {
        this.roundPts.set(id, this.ctx.q.points);
        this.tally.add(id, this.ctx.q.points);
        this.ctx.award(id, this.ctx.q.points, `tiro ${this.round}`);
      }
    }
    const distribution = ZONES.map((_, i) => [...this.picks.values()].filter((z) => z === i).length);
    return { distribution };
  }

  hasMoreRounds() { return this.round < this.kicks; }

  nextRound() {
    this.round++;
    this.picks.clear();
    this.outcome = undefined;
    this.ctx.reopen();
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  host() {
    return {
      round: this.round,
      kicks: this.kicks,
      outcome: this.outcome,
      goal: this.outcome != null && this.outcome < 4,
      goalText: String(this.ctx.cfg.goalText || 'Gol!!!'),
      missText: String(this.ctx.cfg.missText || 'Mancato!!!'),
      counts: this.outcome != null ? ZONES.map((_, i) => [...this.picks.values()].filter((z) => z === i).length) : undefined,
    };
  }

  player(id: string) {
    return { round: this.round, kicks: this.kicks, myPick: this.picks.get(id), outcome: this.outcome, total: this.tally.get(id) };
  }

  answered(id: string) { return this.picks.has(id); }
  count() { return this.picks.size; }

  result(id: string) {
    if (this.outcome == null) return null;
    if (!this.picks.has(id)) return { correct: null, points: 0 };
    return { correct: this.picks.get(id) === this.outcome, points: this.roundPts.get(id) ?? 0 };
  }
}

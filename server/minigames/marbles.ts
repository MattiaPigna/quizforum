// Lucky Marbles: la biglia cade tra i pioli in un cestello. Indovina quale e vinci i suoi punti.
import { type MiniCtx, type MiniGame, num, Tally } from './base';

const ROWS = 10;

export class Marbles implements MiniGame {
  private round = 1;
  private picks = new Map<string, number>();
  private path?: number[]; // posizione orizzontale (0..1) a ogni fila
  private basket?: number;
  private tally = new Tally();
  private roundPts = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get points(): number[] {
    const raw = Array.isArray(this.ctx.cfg.baskets) ? this.ctx.cfg.baskets : [];
    const list = raw.map((x: unknown) => Number(x)).filter((x: number) => Number.isFinite(x));
    return (list.length >= 3 ? list : [100, 300, 1000, 300, 100]).slice(0, 7);
  }

  onOpen() { this.ctx.armLock(this.ctx.q.timeLimit * 1000); }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'pick') return;
    if (this.path) throw new Error('La biglia è già caduta.');
    const b = Number(value);
    if (!Number.isInteger(b) || b < 0 || b >= this.points.length) throw new Error('Cestello non valido.');
    this.picks.set(id, b);
    this.ctx.changed();
  }

  onReveal() {
    // percorso: a ogni piolo la biglia rimbalza a destra o a sinistra
    const n = this.points.length;
    let x = 0.5;
    const path = [x];
    const zig = this.ctx.cfg.pattern === 'zigzag';
    for (let r = 0; r < ROWS; r++) {
      const step = (zig ? 0.06 : 0.045) * (Math.random() < 0.5 ? -1 : 1);
      x = Math.max(0.02, Math.min(0.98, x + step + (Math.random() - 0.5) * 0.02));
      path.push(x);
    }
    this.path = path;
    this.basket = Math.min(n - 1, Math.floor(x * n));
    this.roundPts.clear();
    const pts = this.points[this.basket];
    for (const [id, b] of this.picks) {
      if (b === this.basket) {
        this.roundPts.set(id, pts);
        this.tally.add(id, pts);
        this.ctx.award(id, pts, `cestello ${'ABCDEFG'[b]}`);
      }
    }
    return { distribution: this.points.map((_, i) => [...this.picks.values()].filter((b) => b === i).length) };
  }

  hasMoreRounds() { return this.round < num(this.ctx.cfg.rounds, 1, 1, 10); }

  nextRound() {
    this.round++;
    this.picks.clear();
    this.path = undefined;
    this.basket = undefined;
    this.ctx.reopen();
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  host() {
    return { round: this.round, rounds: num(this.ctx.cfg.rounds, 1, 1, 10), points: this.points, path: this.path, basket: this.basket, rows: ROWS, pattern: this.ctx.cfg.pattern ?? 'pyramid' };
  }

  player(id: string) {
    return { round: this.round, points: this.points, myPick: this.picks.get(id), basket: this.basket, total: this.tally.get(id) };
  }

  answered(id: string) { return this.picks.has(id); }
  count() { return this.picks.size; }

  result(id: string) {
    if (this.basket == null) return null;
    if (!this.picks.has(id)) return { correct: null, points: 0 };
    return { correct: this.picks.get(id) === this.basket, points: this.roundPts.get(id) ?? 0 };
  }
}

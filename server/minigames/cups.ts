// Trova la Pallina: la pallina va sotto una coppetta, le coppette si mescolano, si indovina dov'è.
import { type MiniCtx, type MiniGame, num, Tally } from './base';

const SWAP_MS: Record<string, number> = { slow: 750, normal: 480, fast: 300 };

export class Cups implements MiniGame {
  private round = 1;
  private stage: 'show' | 'shuffle' | 'vote' = 'show';
  private stageAt = 0;
  private ball = 0; // posizione iniziale
  private swaps: [number, number][] = [];
  private final = 0;
  private picks = new Map<string, number>();
  private revealed = false;
  private eligible = new Set<string>();
  private tally = new Tally();
  private roundPts = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get n() { return num(this.ctx.cfg.cups, 3, 3, 6); }
  private get swapMs() { return SWAP_MS[String(this.ctx.cfg.speed)] ?? SWAP_MS.normal; }

  onOpen() {
    const who = String(this.ctx.cfg.players ?? 'all');
    const ranked = this.ctx.ranked();
    this.eligible = new Set((who === 'all' ? ranked : ranked.slice(0, Number(who) || ranked.length)).map((p) => p.id));
    this.startRound();
  }

  private startRound() {
    const n = this.n;
    this.ball = Math.floor(Math.random() * n);
    const k = num(this.ctx.cfg.swaps, 10, 3, 40);
    this.swaps = [];
    for (let i = 0; i < k; i++) {
      const a = Math.floor(Math.random() * n);
      let b = Math.floor(Math.random() * (n - 1));
      if (b >= a) b++;
      this.swaps.push([a, b]);
    }
    // segue la pallina negli scambi (le coppette si scambiano di posto)
    let pos = this.ball;
    for (const [a, b] of this.swaps) pos = pos === a ? b : pos === b ? a : pos;
    this.final = pos;
    this.revealed = false;
    this.picks.clear();
    this.stage = 'show';
    this.stageAt = this.ctx.now();
    this.ctx.changed();
    this.ctx.setTimer(() => {
      this.stage = 'shuffle';
      this.stageAt = this.ctx.now();
      this.ctx.changed(true);
      this.ctx.setTimer(() => {
        this.stage = 'vote';
        this.stageAt = this.ctx.now();
        this.ctx.armLock(this.ctx.q.timeLimit * 1000);
        this.ctx.changed(true);
      }, this.swaps.length * this.swapMs + 300);
    }, 2200);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'pick') return;
    if (this.stage !== 'vote' || this.revealed) throw new Error('Aspetta la fine del mescolamento.');
    if (!this.eligible.has(id)) throw new Error('Non partecipi a questo gioco.');
    const c = Number(value);
    if (!Number.isInteger(c) || c < 0 || c >= this.n) throw new Error('Coppetta non valida.');
    this.picks.set(id, c);
    this.ctx.changed();
  }

  onReveal() {
    this.revealed = true;
    this.roundPts.clear();
    const lose = num(this.ctx.cfg.lose, 0, 0);
    const prize = String(this.ctx.cfg.prize ?? '');
    for (const [id, c] of this.picks) {
      if (c === this.final) {
        this.roundPts.set(id, this.ctx.q.points);
        this.tally.add(id, this.ctx.q.points);
        this.ctx.award(id, this.ctx.q.points, prize || undefined);
      } else if (lose) {
        this.roundPts.set(id, -lose);
        this.tally.add(id, -lose);
        this.ctx.award(id, -lose);
      }
    }
    return { distribution: Array.from({ length: this.n }, (_, i) => [...this.picks.values()].filter((x) => x === i).length) };
  }

  hasMoreRounds() { return this.round < num(this.ctx.cfg.rounds, 1, 1, 10); }

  nextRound() {
    this.round++;
    this.ctx.reopen();
    this.startRound();
  }

  host() {
    return {
      round: this.round, rounds: num(this.ctx.cfg.rounds, 1, 1, 10), cups: this.n, stage: this.stage, stageAt: this.stageAt,
      ball: this.ball, swaps: this.swaps, swapMs: this.swapMs,
      final: this.revealed ? this.final : undefined,
      prize: String(this.ctx.cfg.prize ?? ''), eligible: this.eligible.size,
    };
  }

  player(id: string) {
    return {
      round: this.round, cups: this.n, stage: this.stage, myPick: this.picks.get(id), eligible: this.eligible.has(id),
      final: this.revealed ? this.final : undefined, total: this.tally.get(id),
    };
  }

  answered(id: string) { return this.picks.has(id); }
  count() { return this.picks.size; }

  result(id: string) {
    if (!this.revealed) return null;
    if (!this.picks.has(id)) return { correct: null, points: 0 };
    return { correct: this.picks.get(id) === this.final, points: this.roundPts.get(id) ?? 0 };
  }
}

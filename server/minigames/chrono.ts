// Chrono Challenge: conta fino al tempo obiettivo e premi. Vince chi è più preciso.
import { type MiniCtx, type MiniGame, num } from './base';

const COUNTDOWN_MS = 3000;

export class Chrono implements MiniGame {
  private startAt = 0;
  private times = new Map<string, number>(); // ms dalla partenza (negativo = troppo presto)
  private ranking: { id: string; ms: number; diff: number }[] = [];
  private revealed = false;
  private won = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get target() { return num(this.ctx.cfg.target, 10, 3, 120) * 1000; }

  onOpen() {
    this.startAt = this.ctx.now() + COUNTDOWN_MS;
    const extra = num(this.ctx.cfg.extra, 5, 1, 60) * 1000;
    this.ctx.armLock(COUNTDOWN_MS + this.target + extra);
    this.ctx.changed(true);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'stop') return;
    if (this.times.has(id)) throw new Error('Abbiamo già registrato il tuo tempo.');
    const now = this.ctx.now();
    const est = Number(value);
    // tempo dichiarato dal telefono (orologio sincronizzato), entro 1,5 s dall'arrivo
    const eff = Number.isFinite(est) ? Math.min(now, Math.max(est, now - 1500)) : now;
    this.times.set(id, eff - this.startAt);
    this.ctx.changed();
    const online = this.ctx.players().filter((p) => p.online);
    if (online.length && online.every((p) => this.times.has(p.id))) this.ctx.lock();
  }

  onReveal() {
    this.revealed = true;
    this.ranking = [...this.times.entries()]
      .filter(([, ms]) => ms > 0)
      .map(([id, ms]) => ({ id, ms, diff: Math.abs(ms - this.target) }))
      .sort((a, b) => a.diff - b.diff);
    const n = num(this.ctx.cfg.winners, 3, 1, 20);
    const bonus = num(this.ctx.cfg.bonus, 0, 0);
    this.ranking.slice(0, n).forEach((r, i) => {
      // punti decrescenti: 100% al primo, poi a scendere
      const pts = Math.round(this.ctx.q.points * (1 - i / n)) + (i === 0 ? bonus : 0);
      this.won.set(r.id, pts);
      this.ctx.award(r.id, pts, `${(r.ms / 1000).toFixed(2)} s`);
    });
    return {};
  }

  host() {
    const names = (id: string) => this.ctx.players().find((p) => p.id === id)?.nickname ?? '?';
    return {
      startAt: this.startAt, target: this.target, showFor: num(this.ctx.cfg.showFor, 3, 0, 120) * 1000,
      count: this.times.size,
      results: this.revealed ? this.ranking.slice(0, 10).map((r) => ({ name: names(r.id), ms: r.ms, diff: r.diff })) : undefined,
    };
  }

  player(id: string) {
    return {
      startAt: this.startAt, target: this.target, showFor: num(this.ctx.cfg.showFor, 3, 0, 120) * 1000,
      myMs: this.times.get(id), rank: this.revealed ? this.ranking.findIndex((r) => r.id === id) + 1 || undefined : undefined,
    };
  }

  answered(id: string) { return this.times.has(id); }
  count() { return this.times.size; }

  result(id: string) {
    if (!this.revealed) return null;
    if (!this.times.has(id)) return { correct: null, points: 0 };
    return { correct: this.won.has(id), points: this.won.get(id) ?? 0 };
  }
}

// Corsa dei Cavalli: si sceglie il cavallo, poi lo si incoraggia toccando il telefono durante la corsa.
import { type MiniCtx, type MiniGame, num } from './base';

const TRACK = 1000;
const TICK = 100;

export class HorseRace implements MiniGame {
  private stage: 'choose' | 'race' | 'done' = 'choose';
  private picks = new Map<string, number>();
  private horses: { name: string; pos: number; factor: number; place: number }[] = [];
  private cheers: number[] = [];
  private lastCount = new Map<string, number>();
  private finishOrder: number[] = [];
  private won = new Map<string, number>();
  private elapsed = 0;

  constructor(private ctx: MiniCtx) {
    const n = num(ctx.cfg.horses, 6, 4, 6);
    const names: string[] = Array.isArray(ctx.cfg.names) ? ctx.cfg.names : [];
    const spread = ctx.cfg.finish === 'spread' ? 0.25 : 0.08;
    for (let i = 0; i < n; i++) {
      this.horses.push({ name: String(names[i] || `Cavallo ${i + 1}`).slice(0, 20), pos: 0, factor: 1 + (Math.random() * 2 - 1) * spread, place: 0 });
    }
    this.cheers = new Array(n).fill(0);
  }

  onOpen() {
    this.stage = 'choose';
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action === 'pick' && this.stage === 'choose') {
      const h = Number(value);
      if (!Number.isInteger(h) || h < 0 || h >= this.horses.length) throw new Error('Cavallo non valido.');
      this.picks.set(id, h);
      this.ctx.changed();
    } else if (action === 'cheer' && this.stage === 'race') {
      const h = this.picks.get(id);
      if (h == null) return;
      const total = Math.floor(Number(value) || 0);
      const prev = this.lastCount.get(id) ?? 0;
      const delta = Math.max(0, Math.min(total - prev, 8)); // max ~30 tocchi/s
      this.lastCount.set(id, Math.max(prev, total));
      this.cheers[h] += delta;
    } else if (action === 'pick') {
      throw new Error('Le scelte sono chiuse.');
    }
  }

  onReveal() {
    // la corsa parte alla rivelazione
    this.stage = 'race';
    const seconds = num(this.ctx.cfg.raceSeconds, 20, 8, 60);
    const perTick = TRACK / ((seconds * 1000) / TICK);
    const cheerOn = this.ctx.cfg.cheer !== false;
    this.ctx.setInterval(() => {
      this.elapsed += TICK;
      const backers = this.horses.map((_, h) => [...this.picks.values()].filter((x) => x === h).length);
      this.horses.forEach((horse, h) => {
        if (horse.place) return;
        const jitter = 0.75 + Math.random() * 0.5;
        const boost = cheerOn ? Math.min(0.35, this.cheers[h] / (backers[h] * 2 + 2) * 0.12) : 0;
        horse.pos = Math.min(TRACK, horse.pos + perTick * horse.factor * jitter * (1 + boost));
        if (horse.pos >= TRACK) {
          this.finishOrder.push(h);
          horse.place = this.finishOrder.length;
        }
      });
      this.cheers.fill(0);
      if (this.finishOrder.length === this.horses.length || this.elapsed > seconds * 3000) this.finishRace();
      this.ctx.changed();
    }, TICK);
    return { distribution: this.horses.map((_, h) => [...this.picks.values()].filter((x) => x === h).length) };
  }

  private finishRace() {
    if (this.stage !== 'race') return;
    this.ctx.clearTimers();
    // eventuali cavalli non arrivati: in ordine di posizione
    const rest = this.horses.map((h, i) => ({ h, i })).filter((x) => !x.h.place).sort((a, b) => b.h.pos - a.h.pos);
    for (const r of rest) { this.finishOrder.push(r.i); r.h.place = this.finishOrder.length; }
    this.stage = 'done';
    const winner = this.finishOrder[0];
    for (const [id, h] of this.picks) {
      if (h === winner) {
        this.won.set(id, this.ctx.q.points);
        this.ctx.award(id, this.ctx.q.points, this.horses[winner].name);
      }
    }
    this.ctx.finishScoring();
  }

  busy() { return this.stage === 'race'; }

  host() {
    const backers = this.horses.map((_, h) => [...this.picks.values()].filter((x) => x === h).length);
    return {
      stage: this.stage,
      horses: this.horses.map((h, i) => ({ name: h.name, pos: h.pos / TRACK, place: h.place, backers: backers[i] })),
      winner: this.stage === 'done' ? this.finishOrder[0] : undefined,
    };
  }

  player(id: string) {
    return {
      stage: this.stage,
      horses: this.horses.map((h) => h.name),
      myPick: this.picks.get(id),
      winner: this.stage === 'done' ? this.finishOrder[0] : undefined,
      myPlace: this.picks.has(id) ? this.horses[this.picks.get(id)!].place || undefined : undefined,
    };
  }

  answered(id: string) { return this.picks.has(id); }
  count() { return this.picks.size; }

  result(id: string) {
    if (this.stage !== 'done') return null;
    if (!this.picks.has(id)) return { correct: null, points: 0 };
    return { correct: this.picks.get(id) === this.finishOrder[0], points: this.won.get(id) ?? 0 };
  }
}

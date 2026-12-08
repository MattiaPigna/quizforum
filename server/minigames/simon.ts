// Simon: osserva la sequenza di luci e ripetila. Chi sbaglia è eliminato.
import { type MiniCtx, type MiniGame, num, Tally } from './base';

const LIGHT_MS: Record<string, number> = { slow: 900, normal: 650, fast: 420 };

export class Simon implements MiniGame {
  private seq: number[] = [];
  private round = 1;
  private stage: 'show' | 'input' = 'show';
  private stageAt = 0;
  private alive = new Set<string>();
  private inputs = new Map<string, number[]>();
  private revealed = false;
  private eliminatedNow = 0;
  private done = false;
  private tally = new Tally();
  private roundPts = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get lights() { return num(this.ctx.cfg.lights, 4, 2, 6); }
  private get lightMs() { return LIGHT_MS[String(this.ctx.cfg.speed)] ?? LIGHT_MS.normal; }

  onOpen() {
    this.alive = new Set(this.ctx.players().filter((p) => p.online).map((p) => p.id));
    const start = num(this.ctx.cfg.startLen, 3, 1, 10);
    for (let i = 0; i < start; i++) this.seq.push(Math.floor(Math.random() * this.lights));
    this.startRound();
  }

  private startRound() {
    this.inputs.clear();
    this.revealed = false;
    this.stage = 'show';
    this.stageAt = this.ctx.now() + 800;
    this.ctx.changed(true);
    this.ctx.setTimer(() => {
      this.stage = 'input';
      this.stageAt = this.ctx.now();
      this.ctx.armLock(Math.max(this.ctx.q.timeLimit, 5) * 1000 + this.seq.length * 400);
      this.ctx.changed(true);
    }, 800 + this.seq.length * this.lightMs + 600);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'seq') return;
    if (this.stage !== 'input') throw new Error('Aspetta la fine della sequenza.');
    if (!this.alive.has(id)) throw new Error('Sei fuori dal gioco.');
    if (this.inputs.has(id)) return;
    const arr = Array.isArray(value) ? value.map(Number).slice(0, 50) : [];
    this.inputs.set(id, arr);
    this.ctx.changed();
    if ([...this.alive].every((a) => this.inputs.has(a) || !this.ctx.players().find((p) => p.id === a)?.online)) this.ctx.lock();
  }

  onReveal() {
    this.revealed = true;
    this.roundPts.clear();
    const per = num(this.ctx.cfg.perRound, 100, 0);
    const out: string[] = [];
    for (const id of this.alive) {
      const inp = this.inputs.get(id);
      const ok = !!inp && inp.length === this.seq.length && inp.every((v, i) => v === this.seq[i]);
      if (ok) {
        if (per) { this.ctx.award(id, per, `round ${this.round}`); this.tally.add(id, per); this.roundPts.set(id, per); }
      } else out.push(id);
    }
    for (const id of out) this.alive.delete(id);
    this.eliminatedNow = out.length;
    const lastman = this.ctx.cfg.mode === 'lastman';
    const maxRounds = lastman ? 30 : num(this.ctx.cfg.rounds, 5, 1, 20);
    this.done = this.alive.size === 0 || (lastman ? this.alive.size <= 1 : this.round >= maxRounds);
    if (this.done) {
      for (const id of this.alive) { this.ctx.award(id, this.ctx.q.points, 'sopravvissuto'); this.tally.add(id, this.ctx.q.points); }
    }
    return {};
  }

  hasMoreRounds() { return !this.done; }

  nextRound() {
    this.round++;
    this.seq.push(Math.floor(Math.random() * this.lights));
    this.ctx.reopen();
    this.startRound();
  }

  host() {
    return {
      round: this.round, lights: this.lights, letters: this.ctx.cfg.letters !== false, stage: this.stage, stageAt: this.stageAt,
      lightMs: this.lightMs, seq: this.stage === 'show' || this.revealed ? this.seq : undefined, len: this.seq.length,
      alive: this.alive.size, eliminated: this.revealed ? this.eliminatedNow : undefined, done: this.done, received: this.inputs.size,
    };
  }

  player(id: string) {
    return {
      round: this.round, lights: this.lights, letters: this.ctx.cfg.letters !== false, stage: this.stage, len: this.seq.length,
      alive: this.alive.has(id), sent: this.inputs.has(id), total: this.tally.get(id),
    };
  }

  answered(id: string) { return this.inputs.has(id); }
  count() { return this.inputs.size; }

  result(id: string) {
    if (!this.revealed) return null;
    const played = this.inputs.has(id) || this.roundPts.has(id);
    if (!played && !this.alive.has(id)) return { correct: false, points: 0 };
    return { correct: this.alive.has(id), points: this.roundPts.get(id) ?? 0 };
  }
}

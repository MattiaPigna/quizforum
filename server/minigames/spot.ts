// Trova le differenze: due foto quasi uguali; sul telefono si tocca dove sono le differenze.
// Ogni differenza trovata vale una parte dei punti (di più se trovata presto); i tocchi sbagliati sono limitati.
import { type MiniCtx, type MiniGame, num } from './base';

interface Spot { x: number; y: number; a?: number }
interface Found { idx: number; ms: number }

export class SpotDiff implements MiniGame {
  private found = new Map<string, Found[]>();
  private misses = new Map<string, { x: number; y: number }[]>();
  private pts = new Map<string, number>();
  private openedAt = 0;
  private revealed = false;

  constructor(private ctx: MiniCtx) {}

  private get diffs(): Spot[] {
    const d = this.ctx.cfg.diffs;
    return Array.isArray(d) ? d.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : [];
  }
  private get radius() { return num(this.ctx.cfg.radius, 7, 1, 50) / 100; }
  private get maxWrong() { return num(this.ctx.cfg.maxWrong, 5, 1, 50); }
  private get penalty() { return num(this.ctx.cfg.wrongPenalty, 0, 0, 100000); }
  /** altezza/larghezza della foto, per misurare le distanze nella stessa unità */
  private get aspect() { return num(this.diffs[0]?.a, 0.75, 0.1, 10); }

  private done(id: string) {
    const n = this.diffs.length;
    return (this.found.get(id)?.length ?? 0) >= n || (this.misses.get(id)?.length ?? 0) >= this.maxWrong;
  }

  onOpen() {
    this.openedAt = this.ctx.now();
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'tap') return;
    if (this.revealed) throw new Error('Tempo scaduto.');
    if (!this.diffs.length) throw new Error('Il presentatore non ha segnato le differenze.');
    const v = (value ?? {}) as { x?: unknown; y?: unknown };
    const x = Number(v.x), y = Number(v.y);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error('Tocco non valido.');
    const misses = this.misses.get(id) ?? [];
    if (misses.length >= this.maxWrong) throw new Error('Hai finito i tentativi.');
    const found = this.found.get(id) ?? [];
    if (found.length >= this.diffs.length) return;

    // la differenza non ancora trovata più vicina al tocco, se è abbastanza vicina
    let best = -1, bestDist = Infinity;
    this.diffs.forEach((d, i) => {
      if (found.some((f) => f.idx === i)) return;
      const dist = Math.hypot(x - d.x, (y - d.y) * this.aspect);
      if (dist <= this.radius && dist < bestDist) { best = i; bestDist = dist; }
    });
    // tocco ripetuto su una differenza già trovata: non conta come errore
    const again = best < 0 && found.some((f) => Math.hypot(x - this.diffs[f.idx].x, (y - this.diffs[f.idx].y) * this.aspect) <= this.radius);
    if (best >= 0) {
      found.push({ idx: best, ms: this.ctx.now() - this.openedAt });
      this.found.set(id, found);
    } else if (!again) {
      misses.push({ x, y });
      this.misses.set(id, misses);
    }
    this.ctx.changed();

    // hanno finito tutti: si chiude
    const online = this.ctx.players().filter((p) => p.online);
    if (online.length && online.every((p) => this.done(p.id))) this.ctx.setTimer(() => this.ctx.lock(), 600);
  }

  onReveal() {
    this.revealed = true;
    const n = this.diffs.length || 1;
    const limit = Math.max(1, this.ctx.q.timeLimit * 1000);
    const each = this.ctx.q.points / n;
    const ids = new Set([...this.found.keys(), ...this.misses.keys()]);
    const scores: { id: string; p: number; f: number }[] = [];
    for (const id of ids) {
      const f = this.found.get(id) ?? [];
      // chi trova subito prende il 100% della differenza, chi la trova all'ultimo il 50%
      let p = f.reduce((sum, x) => sum + each * (1 - 0.5 * Math.min(1, x.ms / limit)), 0);
      p -= (this.misses.get(id)?.length ?? 0) * this.penalty;
      scores.push({ id, p: Math.round(p), f: f.length });
    }
    scores.sort((a, b) => b.p - a.p);
    for (const s of scores) {
      this.pts.set(s.id, s.p);
      this.ctx.award(s.id, s.p, `${s.f}/${this.diffs.length}`);
    }
    // quante persone hanno trovato ogni differenza
    const distribution = this.diffs.map((_, i) => [...this.found.values()].filter((f) => f.some((x) => x.idx === i)).length);
    return { distribution };
  }

  host() {
    const ranked = this.ctx.players()
      .map((p) => ({ nickname: p.nickname, color: p.color, found: this.found.get(p.id)?.length ?? 0 }))
      .filter((p) => p.found > 0)
      .sort((a, b) => b.found - a.found)
      .slice(0, 8);
    return {
      n: this.diffs.length,
      imageB: String(this.ctx.cfg.imageB || ''),
      radius: this.radius,
      leaders: ranked,
      finished: this.ctx.players().filter((p) => (this.found.get(p.id)?.length ?? 0) >= this.diffs.length && this.diffs.length > 0).length,
      // le posizioni si vedono solo alla rivelazione
      diffs: this.revealed ? this.diffs.map((d, i) => ({ x: d.x, y: d.y, by: [...this.found.values()].filter((f) => f.some((x) => x.idx === i)).length })) : undefined,
    };
  }

  player(id: string) {
    const found = this.found.get(id) ?? [];
    return {
      n: this.diffs.length,
      imageB: String(this.ctx.cfg.imageB || ''),
      radius: this.radius,
      found: found.map((f) => ({ x: this.diffs[f.idx].x, y: this.diffs[f.idx].y })),
      misses: this.misses.get(id) ?? [],
      maxWrong: this.maxWrong,
      revealed: this.revealed,
      all: this.revealed ? this.diffs.map((d) => ({ x: d.x, y: d.y })) : undefined,
      total: this.pts.get(id),
    };
  }

  answered(id: string) { return this.done(id); }
  count() { return this.ctx.players().filter((p) => this.done(p.id)).length; }

  result(id: string) {
    if (!this.revealed) return null;
    if (!this.found.has(id) && !this.misses.has(id)) return { correct: null, points: 0 };
    return { correct: (this.found.get(id)?.length ?? 0) > 0, points: this.pts.get(id) ?? 0 };
  }
}

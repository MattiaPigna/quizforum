// Indovina il luogo: il maxischermo mostra uno screenshot, sul telefono si mette un puntino sulla mappa.
// Più il puntino è vicino al luogo giusto, più punti; oltre la distanza massima niente punti.
import { type MiniCtx, type MiniGame, num } from './base';

interface Pin { x: number; y: number; ms: number }

export class MapPin implements MiniGame {
  private pins = new Map<string, Pin>();
  private dist = new Map<string, number>();
  private pts = new Map<string, number>();
  private openedAt = 0;
  private revealed = false;

  constructor(private ctx: MiniCtx) {}

  private get target(): { x: number; y: number; a?: number } | null {
    const t = this.ctx.cfg.target;
    return t && Number.isFinite(t.x) && Number.isFinite(t.y) ? t : null;
  }
  private get aspect() { return num(this.target?.a, 0.75, 0.1, 10); }
  private get maxDist() { return num(this.ctx.cfg.maxDist, 25, 1, 100) / 100; }
  private get kmWidth() { return num(this.ctx.cfg.kmWidth, 0, 0, 50000); }

  private label(d: number) {
    if (this.kmWidth > 0) {
      const km = d * this.kmWidth;
      return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString('it-IT')} km`;
    }
    return `${Math.round(d * 100)}%`;
  }

  onOpen() {
    this.openedAt = this.ctx.now();
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'pin') return;
    if (this.revealed) throw new Error('Tempo scaduto.');
    const v = (value ?? {}) as { x?: unknown; y?: unknown };
    const x = Number(v.x), y = Number(v.y);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error('Punto non valido.');
    // il puntino si può spostare finché il tempo non scade
    this.pins.set(id, { x, y, ms: this.ctx.now() - this.openedAt });
    this.ctx.changed();
  }

  onReveal() {
    this.revealed = true;
    const t = this.target;
    if (!t) return { distribution: [] };
    const rows = [...this.pins.entries()].map(([id, p]) => ({ id, p, d: Math.hypot(p.x - t.x, (p.y - t.y) * this.aspect) }));
    rows.sort((a, b) => a.d - b.d || a.p.ms - b.p.ms);
    for (const r of rows) {
      this.dist.set(r.id, r.d);
      const points = Math.round(this.ctx.q.points * Math.max(0, 1 - r.d / this.maxDist));
      this.pts.set(r.id, points);
      this.ctx.award(r.id, points, this.label(r.d));
    }
    return { distribution: [] };
  }

  host() {
    const players = new Map(this.ctx.players().map((p) => [p.id, p]));
    return {
      map: String(this.ctx.cfg.map || ''),
      revealed: this.revealed,
      target: this.revealed ? this.target : undefined,
      place: this.revealed ? String(this.ctx.cfg.place || '') : undefined,
      credit: this.revealed ? String(this.ctx.cfg.credit || '') : undefined,
      // durante il gioco si vede solo quanti hanno messo il puntino; i puntini si mostrano alla rivelazione
      pins: this.revealed
        ? [...this.pins.entries()].map(([id, p]) => ({
            x: p.x, y: p.y, nickname: players.get(id)?.nickname ?? '?', color: players.get(id)?.color ?? '#fff',
            dist: this.dist.has(id) ? this.label(this.dist.get(id)!) : '', points: this.pts.get(id) ?? 0,
          }))
        : undefined,
      count: this.pins.size,
    };
  }

  player(id: string) {
    const p = this.pins.get(id);
    return {
      map: String(this.ctx.cfg.map || ''),
      myPin: p ? { x: p.x, y: p.y } : undefined,
      revealed: this.revealed,
      target: this.revealed ? this.target : undefined,
      place: this.revealed ? String(this.ctx.cfg.place || '') : undefined,
      dist: this.dist.has(id) ? this.label(this.dist.get(id)!) : undefined,
      total: this.pts.get(id),
    };
  }

  answered(id: string) { return this.pins.has(id); }
  count() { return this.pins.size; }

  result(id: string) {
    if (!this.revealed) return null;
    if (!this.pins.has(id)) return { correct: null, points: 0 };
    return { correct: (this.pts.get(id) ?? 0) > 0, points: this.pts.get(id) ?? 0 };
  }
}

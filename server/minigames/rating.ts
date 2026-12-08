// Valutazione Performance: il pubblico vota l'esibizione di un giocatore (es. karaoke).
import { type MiniCtx, type MiniGame } from './base';

export class Rating implements MiniGame {
  private stage: 'announce' | 'vote' = 'announce';
  private performer?: string;
  private performerName = '';
  private votes = new Map<string, number>();
  private avg?: number;

  constructor(private ctx: MiniCtx) {}

  private get labels(): string[] {
    const l = Array.isArray(this.ctx.cfg.labels) ? this.ctx.cfg.labels.map(String).filter((x: string) => x.trim()) : [];
    return l.length >= 2 ? l.slice(0, 10) : ['Scarso', 'Sufficiente', 'Discreto', 'Buono', 'Eccellente'];
  }

  onOpen() {
    const name = String(this.ctx.cfg.performer ?? '').trim().toLowerCase();
    const p = name ? this.ctx.players().find((x) => x.nickname.toLowerCase() === name) : undefined;
    this.performer = p?.id;
    this.performerName = p?.nickname ?? String(this.ctx.cfg.performer ?? '');
    this.ctx.changed();
  }

  onHostAction(action: string, value: unknown) {
    if (action !== 'performer') return;
    const p = this.ctx.players().find((x) => x.id === value);
    if (!p) throw new Error('Giocatore non trovato.');
    this.performer = p.id;
    this.performerName = p.nickname;
    this.ctx.changed();
  }

  /** "Avanti" durante l'annuncio apre il voto */
  onNext(phase: string) {
    if (phase !== 'question' || this.stage !== 'announce') return false;
    this.stage = 'vote';
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
    this.ctx.changed(true);
    return true;
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'vote') return;
    if (this.stage !== 'vote') throw new Error('Il voto non è ancora aperto.');
    if (id === this.performer) throw new Error('Non puoi votare la tua esibizione.');
    const v = Number(value);
    if (!Number.isInteger(v) || v < 0 || v >= this.labels.length) throw new Error('Voto non valido.');
    this.votes.set(id, v);
    this.ctx.changed();
  }

  onReveal() {
    const n = this.labels.length;
    const vals = [...this.votes.values()];
    this.avg = vals.length ? vals.reduce((a, b) => a + b + 1, 0) / vals.length : 0; // da 1 a n
    if (this.performer && this.ctx.q.points) {
      const pts = Math.round((this.ctx.q.points * this.avg) / n);
      this.ctx.award(this.performer, pts, `media ${this.avg.toFixed(1)}/${n}`);
    }
    return { distribution: this.labels.map((_, i) => vals.filter((v) => v === i).length) };
  }

  host() {
    return {
      stage: this.stage, performer: this.performerName, labels: this.labels, count: this.votes.size,
      hideCount: !!this.ctx.cfg.hideCount, avg: this.avg,
      counts: this.avg != null ? this.labels.map((_, i) => [...this.votes.values()].filter((v) => v === i).length) : undefined,
    };
  }

  player(id: string) {
    return { stage: this.stage, performer: this.performerName, labels: this.labels, myVote: this.votes.get(id), isPerformer: id === this.performer, avg: this.avg };
  }

  answered(id: string) { return this.votes.has(id); }
  count() { return this.votes.size; }

  result(id: string) {
    if (this.avg == null) return null;
    if (id === this.performer) return { correct: true, points: Math.round((this.ctx.q.points * this.avg) / this.labels.length) };
    return { correct: null, points: 0 };
  }
}

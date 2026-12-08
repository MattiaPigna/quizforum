// Ruota della Fortuna: estrae punti bonus, un premio o un giocatore.
// Si gira con "Avanti" dalla regia; la ferma il giocatore dal telefono oppure si ferma da sola.
import { type MiniCtx, type MiniGame, num } from './base';

export class Wheel implements MiniGame {
  private stage: 'ready' | 'spinning' | 'stopping' | 'done' = 'ready';
  private sections: { label: string; playerId?: string; value?: number }[] = [];
  private spinners: string[] = [];
  private landed?: number;
  private spinAt = 0;
  private stopAt = 0;
  private won = new Map<string, number>();

  constructor(private ctx: MiniCtx) {}

  private get mode() { return String(this.ctx.cfg.mode ?? 'points'); }

  onOpen() {
    const c = this.ctx.cfg;
    const ranked = this.ctx.ranked().filter((p) => p.online);
    if (this.mode === 'player') {
      const n = c.participants === 'all' ? 30 : Number(c.participants) || 10;
      this.sections = ranked.slice(0, Math.min(30, n)).map((p) => ({ label: p.nickname, playerId: p.id }));
      if (this.sections.length < 2) this.sections = [...this.sections, ...this.sections, { label: '—' }];
    } else {
      const raw: string[] = Array.isArray(c.sections) ? c.sections.map(String).filter((x: string) => x.trim()) : [];
      const list = raw.length >= 2 ? raw : ['100', '200', '-100', '500'];
      this.sections = list.slice(0, 24).map((label) => {
        const v = Number(label.replace(',', '.'));
        return this.mode === 'points' && Number.isFinite(v) ? { label: (v > 0 ? '+' : '') + v, value: v } : { label };
      });
    }
    // chi gioca
    const who = String(c.who ?? 'rank1');
    const last = this.ctx.lastScorers().filter((id) => ranked.some((p) => p.id === id));
    if (who === 'all') this.spinners = ranked.map((p) => p.id);
    else if (who === 'last' && last.length) this.spinners = [last[0]];
    else if (who === 'random' && ranked.length) this.spinners = [ranked[Math.floor(Math.random() * ranked.length)].id];
    else this.spinners = ranked.length ? [ranked[0].id] : [];
    this.stage = 'ready';
    this.ctx.changed();
  }

  /** "Avanti" in regia: prima gira la ruota, poi (se ferma) rivela */
  onNext(phase: string) {
    if (phase !== 'question') return false;
    if (this.stage === 'ready') { this.spin(); return true; }
    if (this.stage === 'spinning') { this.stop(); return true; }
    return true; // durante la frenata non si fa nulla
  }

  private spin() {
    this.stage = 'spinning';
    this.spinAt = this.ctx.now();
    const secs = num(this.ctx.cfg.spinSeconds, 8, 3, 30);
    // se nessuno la ferma, si ferma da sola
    const auto = this.ctx.cfg.stopBy === 'auto' ? secs : secs * 2.5;
    this.ctx.setTimer(() => this.stop(), auto * 1000);
    this.ctx.changed(true);
  }

  private stop() {
    if (this.stage !== 'spinning') return;
    this.ctx.clearTimers();
    this.landed = Math.floor(Math.random() * this.sections.length);
    this.stage = 'stopping';
    this.stopAt = this.ctx.now();
    this.ctx.changed(true);
    this.ctx.setTimer(() => this.ctx.reveal(), 4200); // animazione di frenata
  }

  onInput(id: string, action: string) {
    if (action !== 'stop') return;
    if (this.stage !== 'spinning') throw new Error('La ruota non sta girando.');
    if (this.ctx.cfg.stopBy === 'auto' || !this.spinners.includes(id)) throw new Error('Non puoi fermare la ruota.');
    this.stop();
  }

  onReveal() {
    if (this.landed == null) { this.stage = 'spinning'; this.stop(); return; }
    this.stage = 'done';
    const s = this.sections[this.landed];
    if (this.mode === 'player') {
      if (s.playerId) {
        this.won.set(s.playerId, this.ctx.q.points);
        this.ctx.award(s.playerId, this.ctx.q.points, 'estratto');
      }
    } else if (this.mode === 'points') {
      const v = s.value ?? 0;
      for (const id of this.spinners) { this.won.set(id, v); this.ctx.award(id, v, s.label); }
    } else {
      for (const id of this.spinners) {
        this.won.set(id, this.ctx.q.points);
        this.ctx.award(id, this.ctx.q.points, s.label);
      }
    }
    return {};
  }

  busy() { return this.stage === 'stopping'; }

  host() {
    const names = this.spinners.map((id) => this.ctx.players().find((p) => p.id === id)?.nickname ?? '?');
    return {
      stage: this.stage, mode: this.mode, sections: this.sections.map((s) => s.label), result: this.landed,
      spinAt: this.spinAt, stopAt: this.stopAt, spinners: this.spinners.length > 3 ? [`${this.spinners.length} giocatori`] : names,
      stopBy: this.ctx.cfg.stopBy === 'auto' ? 'auto' : 'player',
    };
  }

  player(id: string) {
    return {
      stage: this.stage, isSpinner: this.spinners.includes(id), canStop: this.ctx.cfg.stopBy !== 'auto' && this.spinners.includes(id),
      label: this.landed != null && this.stage === 'done' ? this.sections[this.landed].label : undefined,
      sectionPlayer: this.landed != null && this.stage === 'done' ? this.sections[this.landed].playerId === id : undefined,
    };
  }

  answered() { return false; }
  count() { return 0; }

  result(id: string) {
    if (this.stage !== 'done') return null;
    if (!this.won.has(id)) return { correct: null, points: 0 };
    const v = this.won.get(id)!;
    return { correct: v >= 0, points: v };
  }
}

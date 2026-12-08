// Moduli senza punteggio: Orologio per le pause e Sito Web a schermo intero.
import { type MiniCtx, type MiniGame, num } from './base';

export class Clock implements MiniGame {
  private endsAt = 0;
  constructor(private ctx: MiniCtx) {}
  onOpen() {
    const ms = (num(this.ctx.cfg.minutes, 10, 0, 180) * 60 + num(this.ctx.cfg.seconds, 0, 0, 59)) * 1000;
    this.endsAt = this.ctx.now() + ms;
    this.ctx.setTimer(() => this.ctx.changed(true), ms + 50);
    this.ctx.changed();
  }
  onHostAction(action: string, value: unknown) {
    if (action === 'add') { this.endsAt = Math.max(this.ctx.now(), this.endsAt) + Number(value) * 1000; this.ctx.changed(); }
  }
  /** "Avanti" passa alla diapositiva successiva */
  onNext(phase: string) { if (phase === 'question') { this.ctx.reveal(); return true; } return false; }
  onInput() {}
  onReveal() { return {}; }
  host() { return { endsAt: this.endsAt, message: String(this.ctx.cfg.message ?? ''), endText: String(this.ctx.cfg.endText ?? 'Si riparte!') }; }
  player() { return this.host(); }
  answered() { return false; }
  count() { return 0; }
  result() { return null; }
}

export class Website implements MiniGame {
  constructor(private ctx: MiniCtx) {}
  onOpen() { this.ctx.changed(); }
  onNext(phase: string) { if (phase === 'question') { this.ctx.reveal(); return true; } return false; }
  onInput() {}
  onReveal() { return {}; }
  host() {
    const url = String(this.ctx.cfg.url ?? '');
    return { url: /^https?:\/\//i.test(url) ? url : '', zoom: num(this.ctx.cfg.zoom, 100, 25, 300) };
  }
  player() { return {}; }
  answered() { return false; }
  count() { return 0; }
  result() { return null; }
}

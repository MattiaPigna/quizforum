// Asta Interattiva: il prezzo sale a intervalli, chi preme abbandona. L'ultimo rimasto si aggiudica l'oggetto.
import { type MiniCtx, type MiniGame, num } from './base';

export class Auction implements MiniGame {
  private stage: 'register' | 'running' | 'sold' | 'nobody' = 'register';
  private bidders = new Set<string>();
  private out = new Map<string, number>(); // id -> prezzo al ritiro
  private price = 0;
  private winner?: string;
  private nextTickAt = 0;

  constructor(private ctx: MiniCtx) {}

  private get step() { return num(this.ctx.cfg.step, 5, 1); }
  private get tickMs() { return num(this.ctx.cfg.tick, 2, 1, 10) * 1000; }

  onOpen() {
    this.price = num(this.ctx.cfg.start, 10, 0);
    if (this.ctx.cfg.register === false) {
      for (const p of this.ctx.players()) if (p.online) this.bidders.add(p.id);
      this.stage = 'register'; // si attende comunque "Avanti" per partire
    }
    this.ctx.changed();
  }

  /** "Avanti" in regia: avvia l'asta */
  onNext(phase: string) {
    if (phase !== 'question') return false;
    if (this.stage === 'register') {
      if (this.bidders.size < 2) throw new Error('Servono almeno due offerenti registrati.');
      this.start();
      return true;
    }
    return false; // durante l'asta "Avanti" chiude l'asta al prezzo attuale
  }

  private start() {
    this.stage = 'running';
    this.nextTickAt = this.ctx.now() + this.tickMs;
    this.ctx.setInterval(() => {
      if (this.ctx.now() < this.nextTickAt) return;
      this.price += this.step;
      this.nextTickAt = this.ctx.now() + this.tickMs;
      this.ctx.changed();
    }, 100);
    this.ctx.changed(true);
  }

  private remaining() { return [...this.bidders].filter((id) => !this.out.has(id)); }

  onInput(id: string, action: string) {
    if (action === 'join') {
      if (this.stage !== 'register') throw new Error('L\'asta è già iniziata.');
      this.bidders.add(id);
      this.ctx.changed();
      return;
    }
    if (action !== 'leave') return;
    if (this.stage !== 'running') throw new Error('L\'asta non è in corso.');
    if (!this.bidders.has(id)) throw new Error('Non partecipi a questa asta.');
    if (this.out.has(id)) throw new Error('Hai già abbandonato l\'offerta.');
    const left = this.remaining();
    if (left.length === 1 && left[0] === id) return; // l'ultimo rimasto non può ritirarsi: ha vinto
    this.out.set(id, this.price);
    if (this.remaining().length <= 1) this.ctx.reveal();
    else this.ctx.changed();
  }

  onReveal() {
    this.ctx.clearTimers();
    const left = this.remaining();
    // se si ritirano tutti insieme vince l'ultimo che si è ritirato
    this.winner = left[0] ?? [...this.out.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    this.stage = this.winner ? 'sold' : 'nobody';
    if (this.winner) {
      if (this.ctx.cfg.payPoints) this.ctx.award(this.winner, -this.price, 'pagato');
      if (this.ctx.q.points) this.ctx.award(this.winner, this.ctx.q.points, String(this.ctx.cfg.item ?? ''));
      else this.ctx.award(this.winner, 0);
    }
    return {};
  }

  host() {
    const nick = (id?: string) => this.ctx.players().find((p) => p.id === id)?.nickname;
    return {
      stage: this.stage, price: this.price, currency: String(this.ctx.cfg.currency ?? '€'), item: String(this.ctx.cfg.item ?? ''),
      description: String(this.ctx.cfg.description ?? ''), image: this.ctx.q.image, nextTickAt: this.nextTickAt, tickMs: this.tickMs,
      bidders: [...this.bidders].map((id) => ({ name: nick(id) ?? '?', out: this.out.get(id) })).sort((a, b) => (a.out ?? Infinity) - (b.out ?? Infinity)).reverse(),
      remaining: this.remaining().length, winner: nick(this.winner),
    };
  }

  player(id: string) {
    return {
      stage: this.stage, price: this.price, currency: String(this.ctx.cfg.currency ?? '€'), item: String(this.ctx.cfg.item ?? ''),
      joined: this.bidders.has(id), out: this.out.get(id), remaining: this.remaining().length, won: this.winner === id,
    };
  }

  answered(id: string) { return this.bidders.has(id); }
  count() { return this.stage === 'register' ? this.bidders.size : this.remaining().length; }

  result(id: string) {
    if (this.stage !== 'sold' && this.stage !== 'nobody') return null;
    if (!this.bidders.has(id)) return { correct: null, points: 0 };
    return { correct: this.winner === id, points: this.winner === id ? this.ctx.q.points : 0 };
  }
}

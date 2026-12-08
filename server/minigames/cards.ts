// Card Game: indovina la prossima carta (alta/bassa o rossa/nera). Chi sbaglia è eliminato.
import { type MiniCtx, type MiniGame, num, shuffle } from './base';

export interface Card { rank: number; suit: number } // rank 1..13, suit 0♥ 1♦ 2♣ 3♠

export class CardGame implements MiniGame {
  private deck: Card[] = [];
  private current!: Card;
  private next?: Card;
  private turn = 1;
  private alive = new Set<string>();
  private guesses = new Map<string, number>(); // 0 = bassa/rossa, 1 = alta/nera
  private eliminatedNow = 0;
  private done = false;
  private revealed = false;

  constructor(private ctx: MiniCtx) {}

  private get cards() { return num(this.ctx.cfg.cards, 5, 1, 20); }
  private get mode() { return this.ctx.cfg.mode === 'redblack' ? 'redblack' : 'highlow'; }

  onOpen() {
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) this.deck.push({ rank: r, suit: s });
    this.deck = shuffle(this.deck);
    this.current = this.deck.pop()!;
    this.alive = new Set(this.ctx.players().filter((p) => p.online).map((p) => p.id));
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  onInput(id: string, action: string, value: unknown) {
    if (action !== 'guess') return;
    if (this.revealed) throw new Error('Scelte chiuse.');
    if (!this.alive.has(id)) throw new Error('Sei fuori dal gioco.');
    const g = Number(value);
    if (g !== 0 && g !== 1) throw new Error('Scelta non valida.');
    this.guesses.set(id, g);
    this.ctx.changed();
  }

  onReveal() {
    this.revealed = true;
    this.next = this.deck.pop()!;
    const red = this.next.suit < 2 ? 0 : 1;
    const right = this.mode === 'redblack' ? red : this.next.rank > this.current.rank ? 1 : 0;
    const out: string[] = [];
    for (const id of this.alive) if (this.guesses.get(id) !== right) out.push(id);
    const before = new Set(this.alive);
    for (const id of out) this.alive.delete(id);
    this.eliminatedNow = out.length;
    // se sbagliano tutti: con "fai vincere l'ultimo sopravvissuto" vincono quelli rimasti prima
    if (this.alive.size === 0 && this.ctx.cfg.lastWins !== false) this.alive = before;
    this.done = this.alive.size <= (this.ctx.cfg.lastWins !== false ? 1 : 0) || this.turn >= this.cards || this.alive.size === 0;
    if (this.done) for (const id of this.alive) this.ctx.award(id, this.ctx.q.points, 'sopravvissuto');
    return { distribution: [0, 1].map((g) => [...this.guesses.values()].filter((x) => x === g).length) };
  }

  hasMoreRounds() { return !this.done; }

  nextRound() {
    this.turn++;
    this.current = this.next!;
    this.next = undefined;
    this.guesses.clear();
    this.revealed = false;
    this.ctx.reopen();
    this.ctx.armLock(this.ctx.q.timeLimit * 1000);
  }

  host() {
    return {
      mode: this.mode, turn: this.turn, cards: this.cards, current: this.current, next: this.next,
      alive: this.alive.size, eliminated: this.revealed ? this.eliminatedNow : undefined, done: this.done,
      counts: this.revealed ? [0, 1].map((g) => [...this.guesses.values()].filter((x) => x === g).length) : undefined,
    };
  }

  player(id: string) {
    return { mode: this.mode, turn: this.turn, cards: this.cards, current: this.current, next: this.next, alive: this.alive.has(id), myGuess: this.guesses.get(id) };
  }

  answered(id: string) { return this.guesses.has(id); }
  count() { return this.guesses.size; }

  result(id: string) {
    if (!this.revealed) return null;
    return { correct: this.alive.has(id), points: this.done && this.alive.has(id) ? this.ctx.q.points : 0 };
  }
}

// Interfaccia comune dei Moduli Gioco.
// Ogni modulo riceve un contesto dal motore di gioco e decide da sé fasi, timer, input e punteggi.
import type { Question } from '../../src/shared/types';

export interface PlayerInfo {
  id: string;
  nickname: string;
  color: string;
  score: number;
  rank: number;
  online: boolean;
}

export interface MiniCtx {
  q: Question;
  cfg: Record<string, any>;
  players(): PlayerInfo[];
  /** ordinati per classifica */
  ranked(): PlayerInfo[];
  /** chi ha fatto punti nella diapositiva precedente */
  lastScorers(): string[];
  now(): number;
  changed(urgent?: boolean): void;
  setTimer(fn: () => void, ms: number): void;
  setInterval(fn: () => void, ms: number): void;
  clearTimers(): void;
  /** mostra il countdown e chiude le risposte allo scadere */
  armLock(ms: number): void;
  lock(): void;
  /** rivela subito (es. la ruota si è fermata) */
  reveal(): void;
  /** torna a "risposte aperte" per un nuovo round */
  reopen(): void;
  /** assegna punti e aggiunge il giocatore tra i vincitori mostrati */
  award(id: string, points: number, value?: string): void;
  /** ricalcola classifica e salva (dopo punti assegnati in ritardo) */
  finishScoring(): void;
}

export interface MiniGame {
  onOpen(): void;
  onInput(playerId: string, action: string, value: unknown): void;
  onHostAction?(action: string, value: unknown): void;
  /** il modulo può gestire "Avanti" da solo (true = gestito) */
  onNext?(phase: string): boolean;
  onLock?(): void;
  /** calcola i risultati; ritorna la distribuzione da mostrare */
  onReveal(): { distribution?: number[] } | void;
  hasMoreRounds?(): boolean;
  nextRound?(): void;
  /** animazione in corso: "Avanti" non è permesso */
  busy?(): boolean;
  host(): any;
  player(id: string): any;
  answered(id: string): boolean;
  result(id: string): { correct: boolean | null; points: number } | null;
  /** risposte ricevute (contatore regia/maxischermo) */
  count(): number;
}

export const num = (v: unknown, def: number, min = -Infinity, max = Infinity) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};

export const shuffle = <T>(a: T[]) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

/** sceglie un indice in base ai pesi */
export function weighted(weights: number[]) {
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0) return Math.floor(Math.random() * weights.length);
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** punti accumulati per giocatore in un modulo a più round */
export class Tally {
  private pts = new Map<string, number>();
  add(id: string, p: number) { this.pts.set(id, (this.pts.get(id) ?? 0) + p); }
  get(id: string) { return this.pts.get(id) ?? 0; }
}

// Tipi condivisi tra server (Electron/Node) e client (maxischermo, regia, telefono)

/** Domande */
export type AnswerType = 'choice' | 'truefalse' | 'fastest' | 'buzzer' | 'closest';
/** Minigiochi */
export type GameType = 'tap' | 'reaction' | 'rps' | 'draw';
/** Slide senza gioco */
export type SlideType = 'info' | 'scores';
export type QuestionType = AnswerType | GameType | SlideType;

export const SCORED_TYPES: QuestionType[] = ['choice', 'truefalse', 'fastest', 'buzzer', 'closest', 'tap', 'reaction', 'rps', 'draw'];
export const TIMED_TYPES: QuestionType[] = ['choice', 'truefalse', 'fastest', 'buzzer', 'closest', 'tap', 'reaction', 'rps'];

/** Un elemento della scaletta: domanda, minigioco o slide */
export interface Question {
  id: string;
  type: QuestionType;
  /** domanda / titolo della slide */
  text: string;
  /** info: sottotitolo */
  subtitle?: string;
  image?: string; // URL /media/...
  /** choice / fastest: 2-6 opzioni. truefalse: generate automaticamente */
  options: string[];
  /** indice della risposta giusta (choice, truefalse, fastest) */
  correct: number;
  /** closest: valore esatto */
  numericAnswer?: number;
  /** buzzer: risposta mostrata alla rivelazione */
  answerText?: string;
  timeLimit: number; // secondi
  points: number; // punti base
  /** buzzer: punti tolti per risposta sbagliata */
  penalty?: number;
  /** rps: numero di round */
  rounds?: number;

  // --- proprietà avanzate (pannello proprietà dello Studio) ---
  /** Diapositiva: non viene giocata */
  hidden?: boolean;
  /** Diapositiva: mescola l'ordine delle risposte a ogni partita */
  shuffle?: boolean;
  /** Diapositiva: note per il presentatore (visibili solo in regia) */
  notes?: string;
  /** Tempistica: secondi prima che si aprano le risposte (vuoto = impostazione globale) */
  delay?: number;
  /** Tempistica: nasconde il countdown sul maxischermo */
  hideCountdown?: boolean;
  /** Risposte: il giocatore può cambiare risposta finché sono aperte */
  revisable?: boolean;
  /** Punti: punti a fine tempo (vuoto = bonus velocità globale) */
  pointsLow?: number;
  /** Punti: tolti per risposta sbagliata (scelta multipla / vero-falso / più veloce) */
  wrongPenalty?: number;
  /** Punti: tolti a chi non risponde */
  noAnswerPenalty?: number;
  /** Bonus velocità: punti extra ai primi 3 che rispondono giusto */
  bonus?: [number, number, number];
  /** Riscontro: non mostra la risposta giusta sul maxischermo */
  hideCorrect?: boolean;
  /** Riscontro: i telefoni non mostrano giusto/sbagliato */
  noIndividualFeedback?: boolean;
  /** Flusso: avanza da sola dopo N secondi (slide di testo) */
  autoAdvance?: number;
  /** Design */
  bgColor1?: string;
  bgColor2?: string;
  bgImage?: string;
  layout?: 'auto' | 'list' | 'grid';
}

export interface Quiz {
  id: string;
  title: string;
  questions: Question[];
  createdAt: number;
  updatedAt: number;
}

export interface Theme {
  eventName: string;
  logo?: string;
  background: string;
  surface: string;
  text: string;
  accent: string;
  answerColors: [string, string, string, string, string, string];
  correct: string;
  wrong: string;
  fontDisplay: string;
  fontBody: string;
}

export const DEFAULT_THEME: Theme = {
  eventName: 'ForumQuiz',
  background: '#0b0b1a',
  surface: '#17172e',
  text: '#f4f4ff',
  accent: '#ffcc00',
  answerColors: ['#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#8e4ec6', '#12a594'],
  correct: '#30a46c',
  wrong: '#e5484d',
  fontDisplay: '"Segoe UI Black", "Arial Black", system-ui, sans-serif',
  fontBody: '"Segoe UI", system-ui, sans-serif',
};

export interface Settings {
  // serata
  eventName: string;
  wifiSsid: string;
  wifiPassword: string;
  /** IP o nome da usare nel QR (vuoto = automatico) */
  joinHost: string;
  // svolgimento
  introSeconds: number;
  /** quando tutti hanno risposto le risposte si chiudono (senza rivelare) */
  closeWhenAllAnswered: boolean;
  /** rivela la risposta da sola alla chiusura (altrimenti serve "Rivela" in regia) */
  autoReveal: boolean;
  showLeaderboardEveryQuestion: boolean;
  leaderboardSize: number;
  /** il telefono mostra la risposta scelta dopo l'invio */
  showMyAnswerOnPhone: boolean;
  allowLateJoin: boolean;
  // punteggio
  speedBonus: boolean;
  /** con bonus velocità: % minima dei punti per chi risponde all'ultimo secondo */
  speedBonusMinPct: number;
  streakBonus: boolean;
  /** % in più per ogni risposta giusta consecutiva */
  streakBonusPct: number;
  streakBonusMaxPct: number;
  // valori predefiniti per le nuove domande
  defaultTime: number;
  defaultPoints: number;
}

export const DEFAULT_SETTINGS: Settings = {
  eventName: 'ForumQuiz',
  wifiSsid: '',
  wifiPassword: '',
  joinHost: '',
  introSeconds: 3,
  closeWhenAllAnswered: true,
  autoReveal: false,
  showLeaderboardEveryQuestion: true,
  leaderboardSize: 10,
  showMyAnswerOnPhone: true,
  allowLateJoin: true,
  speedBonus: true,
  speedBonusMinPct: 50,
  streakBonus: true,
  streakBonusPct: 10,
  streakBonusMaxPct: 50,
  defaultTime: 20,
  defaultPoints: 1000,
};

/**
 * intro: presentazione · question: risposte aperte · closed: risposte chiuse, in attesa di "Rivela"
 * reveal: risposta mostrata · leaderboard: classifica
 */
export type Phase = 'idle' | 'lobby' | 'intro' | 'question' | 'closed' | 'reveal' | 'leaderboard' | 'final';

export interface PlayerPublic {
  id: string;
  nickname: string;
  color: string;
  score: number;
  online: boolean;
  rank: number;
  prevRank: number;
  streak: number;
}

/** Domanda senza la soluzione (per telefoni e schermo durante la risposta) */
export interface QuestionPublic {
  index: number;
  total: number;
  type: QuestionType;
  text: string;
  subtitle?: string;
  image?: string;
  options: string[];
  timeLimit: number;
  points: number;
  rounds?: number;
  hideCountdown?: boolean;
  hideCorrect?: boolean;
  noIndividualFeedback?: boolean;
  revisable?: boolean;
  bgColor1?: string;
  bgColor2?: string;
  bgImage?: string;
  layout?: 'auto' | 'list' | 'grid';
}

export interface RevealInfo {
  correct?: number;
  numericAnswer?: number;
  answerText?: string;
  /** quante risposte per opzione */
  distribution: number[];
  /** vincitori in ordine */
  winners: { id: string; nickname: string; value?: string; points: number }[];
}

export interface BuzzEntry {
  id: string;
  nickname: string;
  color: string;
  ms: number; // millisecondi dall'apertura della domanda
  status: 'waiting' | 'current' | 'correct' | 'wrong';
}

export type RpsMove = 'R' | 'P' | 'S';

/** Stato dei minigiochi per maxischermo e regia */
export interface MiniHost {
  tap?: { lanes: { id: string; nickname: string; color: string; count: number }[] };
  reaction?: { go: boolean; responded: number };
  rps?: { round: number; rounds: number; alive: number; house?: RpsMove; counts: [number, number, number]; eliminated: number; done: boolean };
  draw?: { names: string[]; winner?: { id: string; nickname: string; color: string } };
}

/** Stato dei minigiochi per il singolo telefono */
export interface MiniPlayer {
  tapCount?: number;
  reactionGo?: boolean;
  reaction?: { ms: number | null; early: boolean };
  rpsAlive?: boolean;
  rpsRound?: number;
  myMove?: RpsMove;
  house?: RpsMove;
  drawWinner?: boolean;
}

/** Stato inviato al maxischermo e alla regia */
export interface HostState {
  phase: Phase;
  quizId?: string;
  quizTitle?: string;
  settings: Settings;
  joinUrl: string;
  question?: QuestionPublic;
  /** timestamp server di fine risposta (ms) */
  endsAt?: number;
  paused: boolean;
  remainingMs?: number;
  answeredCount: number;
  playerCount: number;
  onlineCount: number;
  reveal?: RevealInfo;
  buzzQueue: BuzzEntry[];
  mini?: MiniHost;
  leaderboard: PlayerPublic[];
  hasNext: boolean;
}

export interface MyResult {
  correct: boolean | null; // null = nessuna risposta / non valutata
  points: number;
  answer?: string;
}

/** Stato inviato al singolo telefono */
export interface PlayerState {
  phase: Phase;
  settings: Settings;
  me: PlayerPublic;
  playerCount: number;
  question?: QuestionPublic;
  endsAt?: number;
  paused: boolean;
  remainingMs?: number;
  answered: boolean;
  myAnswer?: string;
  /** fastest/buzzer: giocatore bloccato dopo errore */
  lockedOut: boolean;
  buzzPosition?: number;
  result?: MyResult;
  reveal?: RevealInfo;
  mini?: MiniPlayer;
}

// ---- Protocollo WebSocket ----

export type HostCommand =
  | { cmd: 'load_quiz'; quizId: string }
  | { cmd: 'next' }
  | { cmd: 'pause' }
  | { cmd: 'resume' }
  | { cmd: 'add_time'; seconds: number }
  | { cmd: 'close_question' }
  | { cmd: 'reveal' }
  | { cmd: 'goto'; index: number }
  | { cmd: 'judge_buzz'; correct: boolean }
  | { cmd: 'adjust_score'; playerId: string; delta: number }
  | { cmd: 'kick'; playerId: string }
  | { cmd: 'end_game' }
  | { cmd: 'reset_game' };

export type ClientMessage =
  | { t: 'ping'; c: number }
  | { t: 'answer'; reqId: number; qIndex: number; value: string; clientTs: number }
  | { t: 'buzz'; reqId: number; qIndex: number; clientTs: number }
  | { t: 'tap'; reqId: number; qIndex: number; count: number }
  | { t: 'react'; reqId: number; qIndex: number; reactionMs: number | null }
  | ({ t: 'cmd'; reqId: number } & HostCommand);

export type ServerMessage =
  | { t: 'pong'; c: number; s: number }
  | { t: 'host_state'; state: HostState }
  | { t: 'player_state'; state: PlayerState }
  | { t: 'ack'; reqId: number; ok: boolean; error?: string }
  | { t: 'kicked'; reason: 'other_device' | 'removed' | 'logged_out' };

export const TYPE_INFO: Record<QuestionType, { label: string; group: 'Domande' | 'Minigiochi' | 'Slide'; help: string }> = {
  choice: { label: 'Scelta multipla', group: 'Domande', help: 'Tutti rispondono; con il bonus velocità chi è più rapido prende più punti.' },
  truefalse: { label: 'Vero o falso', group: 'Domande', help: 'Due risposte: vero o falso.' },
  fastest: { label: 'Fastest finger', group: 'Domande', help: 'Vince solo il primo che risponde correttamente.' },
  buzzer: { label: 'Buzzer', group: 'Domande', help: 'I giocatori premono il pulsante e rispondono a voce; giudichi tu dalla regia.' },
  closest: { label: 'Più vicino vince', group: 'Domande', help: 'I giocatori scrivono un numero; vincono i 3 più vicini.' },
  tap: { label: 'Gara di tap', group: 'Minigiochi', help: 'Tocca il telefono più veloce che puoi: sul maxischermo corrono le corsie. Vincono i primi 3.' },
  reaction: { label: 'Riflessi', group: 'Minigiochi', help: 'Lo schermo diventa verde all\'improvviso: vince chi tocca per primo. Chi tocca prima del verde è squalificato.' },
  rps: { label: 'Sasso carta forbice', group: 'Minigiochi', help: 'Tutti contro il banco, a eliminazione: chi perde esce. I sopravvissuti all\'ultimo round vincono i punti.' },
  draw: { label: 'Estrazione a sorte', group: 'Minigiochi', help: 'Estrae un vincitore a caso tra i giocatori collegati (es. per un premio).' },
  info: { label: 'Slide di testo', group: 'Slide', help: 'Titolo, sottotitolo e immagine: per introdurre un round, una pausa, gli sponsor…' },
  scores: { label: 'Classifica', group: 'Slide', help: 'Mostra la classifica in questo punto della scaletta.' },
};

export const RPS_EMOJI: Record<RpsMove, string> = { R: '✊', P: '✋', S: '✌️' };
export const RPS_LABEL: Record<RpsMove, string> = { R: 'Sasso', P: 'Carta', S: 'Forbice' };

export const PLAYER_COLORS = [
  '#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#8e4ec6', '#12a594',
  '#d6409f', '#0090ff', '#ff801f', '#46a758', '#6e56cf', '#e54666',
];

export function isWeakPin(pin: string): boolean {
  if (!/^\d{6}$/.test(pin)) return true;
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const digits = pin.split('').map(Number);
  const asc = digits.every((d, i) => i === 0 || d === (digits[i - 1] + 1) % 10);
  const desc = digits.every((d, i) => i === 0 || d === (digits[i - 1] + 9) % 10);
  if (asc || desc) return true;
  if (['121212', '123123', '112233', '696969', '101010'].includes(pin)) return true;
  return false;
}

export function validNickname(n: string): boolean {
  return /^[\p{L}\p{N} _.\-]{2,20}$/u.test(n.trim());
}

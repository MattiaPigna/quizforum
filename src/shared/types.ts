// Tipi condivisi tra server (Electron/Node) e client (maxischermo, regia, telefono)

export type QuestionType = 'choice' | 'truefalse' | 'fastest' | 'buzzer' | 'closest';

export interface Question {
  id: string;
  type: QuestionType;
  text: string;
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
  eventName: string;
  wifiSsid: string;
  wifiPassword: string;
  /** IP o nome da usare nel QR (vuoto = automatico) */
  joinHost: string;
  showLeaderboardEveryQuestion: boolean;
  introSeconds: number;
}

export const DEFAULT_SETTINGS: Settings = {
  eventName: 'ForumQuiz',
  wifiSsid: '',
  wifiPassword: '',
  joinHost: '',
  showLeaderboardEveryQuestion: true,
  introSeconds: 3,
};

export type Phase = 'idle' | 'lobby' | 'intro' | 'question' | 'reveal' | 'leaderboard' | 'final';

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
  image?: string;
  options: string[];
  timeLimit: number;
  points: number;
}

export interface RevealInfo {
  correct?: number;
  numericAnswer?: number;
  answerText?: string;
  /** quante risposte per opzione */
  distribution: number[];
  /** closest / fastest / buzzer: vincitori in ordine */
  winners: { id: string; nickname: string; value?: string; points: number }[];
}

export interface BuzzEntry {
  id: string;
  nickname: string;
  color: string;
  ms: number; // millisecondi dall'apertura della domanda
  status: 'waiting' | 'current' | 'correct' | 'wrong';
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
  leaderboard: PlayerPublic[]; // top 10 (show) / tutti (regia)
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
}

// ---- Protocollo WebSocket ----

export type HostCommand =
  | { cmd: 'load_quiz'; quizId: string }
  | { cmd: 'next' }
  | { cmd: 'pause' }
  | { cmd: 'resume' }
  | { cmd: 'add_time'; seconds: number }
  | { cmd: 'close_question' }
  | { cmd: 'judge_buzz'; correct: boolean }
  | { cmd: 'adjust_score'; playerId: string; delta: number }
  | { cmd: 'kick'; playerId: string }
  | { cmd: 'end_game' }
  | { cmd: 'reset_game' };

export type ClientMessage =
  | { t: 'ping'; c: number }
  | { t: 'answer'; reqId: number; qIndex: number; value: string; clientTs: number }
  | { t: 'buzz'; reqId: number; qIndex: number; clientTs: number }
  | ({ t: 'cmd'; reqId: number } & HostCommand);

export type ServerMessage =
  | { t: 'pong'; c: number; s: number }
  | { t: 'host_state'; state: HostState }
  | { t: 'player_state'; state: PlayerState }
  | { t: 'ack'; reqId: number; ok: boolean; error?: string }
  | { t: 'kicked'; reason: 'other_device' | 'removed' | 'logged_out' };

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

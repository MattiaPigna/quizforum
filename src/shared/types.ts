// Tipi condivisi tra server (Electron/Node) e client (maxischermo, regia, telefono)

/** Domande */
export type AnswerType = 'choice' | 'truefalse' | 'fastest' | 'buzzer' | 'closest';
/** Minigiochi */
export type GameType = 'tap' | 'reaction' | 'rps' | 'draw' | PluginType;
/** Moduli Gioco con motore dedicato (server/minigames) */
export type PluginType = 'horse' | 'penalty' | 'cups' | 'wheel' | 'rope' | 'chrono'
  | 'simon' | 'marbles' | 'auction' | 'cards' | 'duel' | 'rating' | 'clock' | 'website' | 'spot' | 'mappin';
export const PLUGIN_TYPES: PluginType[] = ['horse', 'penalty', 'cups', 'wheel', 'rope', 'chrono', 'simon', 'marbles', 'auction', 'cards', 'duel', 'rating', 'clock', 'website', 'spot', 'mappin'];
/** Slide senza gioco */
export type SlideType = 'info' | 'scores';
export type QuestionType = AnswerType | GameType | SlideType;

/**
 * Sfide a foto e notizie: usano il motore di "Vero o falso" o di "Più vicino vince"
 * con scritte, foto e regole proprie.
 */
export type Variant = 'fact' | 'aireal' | 'year' | 'price';
export const VARIANTS: Record<Variant, { base: 'truefalse' | 'closest'; label: string; icon: string; help: string; text: string; labels?: [string, string]; unit?: string; noOver?: boolean }> = {
  fact: { base: 'truefalse', label: 'Fatto o fake?', icon: '📰', text: 'Fatto o fake?', labels: ['Fatto', 'Fake'], help: 'Una notizia o curiosità assurda: è vera (Fatto) o inventata (Fake)?' },
  aireal: { base: 'truefalse', label: 'AI o realtà?', icon: '🤖', text: 'AI o realtà?', labels: ['AI', 'Reale'], help: 'Mostra una foto: è stata generata dall\'intelligenza artificiale o è reale? Carica l\'immagine della domanda.' },
  year: { base: 'closest', label: 'Indovina l\'anno', icon: '📅', text: 'In che anno è stata scattata questa foto?', help: 'Mostra una fotografia: i giocatori scrivono l\'anno, vincono i 3 più vicini.' },
  price: { base: 'closest', label: 'Quanto costa?', icon: '💰', text: 'Quanto costa?', unit: '€', noOver: true, help: 'Mostra un oggetto: i giocatori scrivono il prezzo. Vince chi si avvicina di più senza superarlo.' },
};

/** etichette dei due pulsanti di vero/falso (o delle sue varianti) */
export function tfLabels(q: { variant?: Variant }): [string, string] {
  return (q.variant && VARIANTS[q.variant]?.labels) || ['Vero', 'Falso'];
}

/** nome del tipo da mostrare (tiene conto delle varianti) */
export function typeLabel(q: { type: QuestionType; variant?: Variant }): string {
  return q.variant && VARIANTS[q.variant] ? VARIANTS[q.variant].label : TYPE_INFO[q.type]?.label ?? q.type;
}

/** numero con unità di misura (es. 12,50 €) */
export function withUnit(v: number | string | undefined, unit?: string): string {
  if (v == null || v === '') return '—';
  // senza unità il numero resta com'è (come nelle domande "Più vicino vince" di sempre)
  if (!unit) return String(v);
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n)) return `${v} ${unit}`;
  // i prezzi con i centesimi si scrivono sempre con due cifre: 49,90 €
  const cents = unit === '€' && !Number.isInteger(n);
  return `${n.toLocaleString('it-IT', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })} ${unit}`;
}

/** un punto su un'immagine, in frazioni (0-1) di larghezza e altezza */
export interface ImgPoint { x: number; y: number }

export const SCORED_TYPES: QuestionType[] = ['choice', 'truefalse', 'fastest', 'buzzer', 'closest', 'tap', 'reaction', 'rps', 'draw', 'horse', 'penalty', 'cups', 'wheel', 'rope', 'chrono', 'simon', 'marbles', 'auction', 'cards', 'duel', 'rating', 'spot', 'mappin'];
export const TIMED_TYPES: QuestionType[] = ['choice', 'truefalse', 'fastest', 'buzzer', 'closest', 'tap', 'reaction', 'rps', 'horse', 'penalty', 'cups', 'rope', 'chrono', 'simon', 'marbles', 'cards', 'duel', 'rating', 'spot', 'mappin'];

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
  /** sfida a foto/notizie costruita su vero-falso o più-vicino */
  variant?: Variant;
  /** più vicino: unità mostrata accanto al numero (es. €) */
  unit?: string;
  /** più vicino: chi supera il valore giusto non vince */
  noOver?: boolean;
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
  /** autore e licenza dell'immagine: sul maxischermo solo alla rivelazione */
  credit?: string;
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
  /** configurazione del Modulo Gioco (chiavi definite in MINI_CONFIG) */
  mini?: Record<string, unknown>;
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
  /** accesso dai giga del telefono tramite tunnel internet */
  internetAccess: boolean;
  /** tunnel con dominio personale: indirizzo (es. quiz.miodominio.it) e token del tunnel Cloudflare */
  tunnelHostname: string;
  tunnelToken: string;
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
  // squadre
  teamsEnabled: boolean;
  teamNames: string[];
  /** punteggio di squadra: somma o media dei punti dei membri */
  teamScoring: string;
  // audio (maxischermo)
  soundEnabled: boolean;
  musicEnabled: boolean;
  volume: number;
  // valori predefiniti per le nuove domande
  defaultTime: number;
  defaultPoints: number;
  /** stile grafico del maxischermo e delle diapositive */
  graphicStyle: string;
}

export const GRAPHIC_STYLES: { id: string; label: string }[] = [
  { id: 'classico', label: 'Classico (scuro)' },
  { id: 'forum-natale', label: 'Forum dei Giovani – Natale' },
  { id: 'forum', label: 'Forum dei Giovani (tutto l\'anno)' },
];

export const DEFAULT_SETTINGS: Settings = {
  graphicStyle: 'classico',
  eventName: 'ForumQuiz',
  wifiSsid: '',
  wifiPassword: '',
  joinHost: '',
  internetAccess: false,
  tunnelHostname: '',
  tunnelToken: '',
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
  teamsEnabled: false,
  teamNames: ['Squadra Rossa', 'Squadra Blu', 'Squadra Verde', 'Squadra Gialla'],
  teamScoring: 'avg',
  soundEnabled: true,
  musicEnabled: true,
  volume: 70,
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
  team?: number;
}

export interface TeamPublic {
  index: number;
  name: string;
  score: number;
  members: number;
  rank: number;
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
  variant?: Variant;
  unit?: string;
  noOver?: boolean;
  hideCountdown?: boolean;
  hideCorrect?: boolean;
  noIndividualFeedback?: boolean;
  revisable?: boolean;
  bgColor1?: string;
  bgColor2?: string;
  bgImage?: string;
  layout?: 'auto' | 'list' | 'grid';
  mini?: Record<string, unknown>;
}

export interface RevealInfo {
  correct?: number;
  numericAnswer?: number;
  answerText?: string;
  credit?: string;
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
  draw?: { names: string[]; winner?: { id: string; nickname: string; color: string }; labels?: string[] };
  /** stato del Modulo Gioco (forma decisa dal modulo) */
  plugin?: any;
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
  plugin?: any;
}

/** Stato inviato al maxischermo e alla regia */
export interface HostState {
  phase: Phase;
  /** fine della presentazione della domanda (per il conto alla rovescia delle copertine) */
  introEndsAt?: number;
  quizId?: string;
  quizTitle?: string;
  settings: Settings;
  /** indirizzo da mostrare nel QR (internet se attivo, altrimenti rete locale) */
  joinUrl: string;
  /** indirizzo nella rete Wi-Fi locale */
  lanUrl: string;
  tunnel: { status: 'off' | 'starting' | 'on' | 'error'; url: string; error: string };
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
  /** schermate sovrapposte comandate dalla regia (come il Director di QuizXpress) */
  overlay?: Overlay;
  teams?: TeamPublic[];
  /** la regia può annullare i punti dell'ultima domanda */
  canUndo: boolean;
}

export type GridStatus = 'correct' | 'wrong' | 'none' | 'answered' | 'waiting';
export type Overlay =
  | { kind: 'scores' }
  | { kind: 'grid'; cells: { nickname: string; color: string; status: GridStatus }[]; total: number }
  | { kind: 'lucky'; winner?: { nickname: string; color: string }; names: string[] };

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
  teams?: TeamPublic[];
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
  | { cmd: 'reset_game' }
  | { cmd: 'mini'; action: string; value?: unknown }
  | { cmd: 'overlay'; kind: 'scores' | 'grid' | 'lucky' | null }
  | { cmd: 'undo' };

export type ClientMessage =
  | { t: 'ping'; c: number }
  | { t: 'answer'; reqId: number; qIndex: number; value: string; clientTs: number }
  | { t: 'buzz'; reqId: number; qIndex: number; clientTs: number }
  | { t: 'tap'; reqId: number; qIndex: number; count: number }
  | { t: 'react'; reqId: number; qIndex: number; reactionMs: number | null }
  | { t: 'mini'; reqId: number; qIndex: number; action: string; value?: unknown }
  | { t: 'team'; reqId: number; team: number }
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
  draw: { label: 'Randomizer', group: 'Minigiochi', help: 'Estrae a caso uno o più vincitori tra i giocatori collegati (es. per un premio).' },
  horse: { label: 'Corsa dei Cavalli', group: 'Minigiochi', help: 'Scegli il tuo cavallo vincente, poi incoraggialo toccando il telefono durante la corsa. Chi ha scelto il vincitore vince i punti.' },
  penalty: { label: 'Calci di Rigore', group: 'Minigiochi', help: 'Indovina dove finirà il rigore: in alto o in basso, a sinistra o a destra, fuori o parato.' },
  cups: { label: 'Trova la Pallina', group: 'Minigiochi', help: 'La pallina va sotto una coppetta, le coppette si mescolano: indovina dov\'è.' },
  wheel: { label: 'Ruota della Fortuna', group: 'Minigiochi', help: 'Estrae un premio, un giocatore o punti bonus. Un giocatore può fermare la ruota dal telefono.' },
  rope: { label: 'Tiro alla Fune', group: 'Minigiochi', help: 'Squadra ROSSA contro squadra BLU: ogni pressione tira la fune.' },
  simon: { label: 'Simon', group: 'Minigiochi', help: 'Osserva la sequenza di luci e ripetila sul telefono. Chi sbaglia è eliminato, la sequenza si allunga a ogni round.' },
  marbles: { label: 'Lucky Marbles', group: 'Minigiochi', help: 'Dove cadrà la biglia? Prevedi il cestello e vinci i suoi punti.' },
  auction: { label: 'Asta Interattiva', group: 'Minigiochi', help: 'Il prezzo sale: premi per abbandonare l\'offerta. L\'ultimo rimasto si aggiudica l\'oggetto.' },
  cards: { label: 'Card Game', group: 'Minigiochi', help: 'Indovina la prossima carta: più alta o più bassa, oppure rossa o nera. Chi sbaglia è eliminato.' },
  duel: { label: 'Duello', group: 'Minigiochi', help: 'Spara per primo dopo il "DUELLO!": chi spara troppo presto perde. Duelli a coppie o eliminazione dei più lenti.' },
  rating: { label: 'Valutazione Performance', group: 'Minigiochi', help: 'Il pubblico vota l\'esibizione di un giocatore (es. karaoke): da Scarso a Eccellente.' },
  clock: { label: 'Orologio (pausa)', group: 'Slide', help: 'Conto alla rovescia per le pause, con titolo e messaggio.' },
  website: { label: 'Sito Web', group: 'Slide', help: 'Mostra un sito web a schermo intero; "Avanti" passa alla diapositiva successiva.' },
  spot: { label: 'Trova le differenze', group: 'Minigiochi', help: 'Due foto quasi uguali: i giocatori toccano sul telefono dove vedono le differenze. Ogni differenza trovata vale punti.' },
  mappin: { label: 'Indovina il luogo', group: 'Minigiochi', help: 'Uno screenshot di una mappa o di un luogo: i giocatori mettono un puntino sulla mappa. Più sono vicini, più punti prendono.' },
  chrono: { label: 'Chrono Challenge', group: 'Minigiochi', help: 'Conta fino al tempo obiettivo e premi: vince chi ha l\'orologio biologico più preciso.' },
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

// ---- configurazione dei Moduli Gioco (usata da Studio, server e schermate) ----

export interface MiniField {
  key: string;
  label: string;
  /** image: immagine caricata · spots: punti segnati sull'immagine `of` · pin: un solo punto sull'immagine `of` */
  kind: 'number' | 'toggle' | 'select' | 'text' | 'list' | 'image' | 'spots' | 'pin';
  /** spots / pin: chiave del campo immagine su cui si segnano i punti ('image' = immagine della domanda) */
  of?: string;
  /** chiave non inviata ai telefoni (contiene la soluzione) */
  secret?: boolean;
  def: unknown;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  hint?: string;
}

export const MINI_CONFIG: Partial<Record<QuestionType, MiniField[]>> = {
  rps: [
    { key: 'mode', label: 'Modalità di gioco', kind: 'select', def: 'rounds', options: [{ value: 'rounds', label: 'Round: numero prestabilito di round' }, { value: 'lastman', label: 'Ultimo Uomo: finché ne rimane uno' }] },
    { key: 'perWin', label: 'Punti per ogni risposta esatta', kind: 'number', def: 0, min: 0, max: 100000 },
    { key: 'hideEliminated', label: 'Nascondi giocatori eliminati', kind: 'toggle', def: false },
  ],
  draw: [
    { key: 'count', label: 'Numero elementi da estrarre', kind: 'number', def: 1, min: 1, max: 20 },
    { key: 'source', label: 'Cosa estrarre', kind: 'select', def: 'players', options: [{ value: 'players', label: 'Giocatori' }, { value: 'list', label: 'Elementi di un elenco' }, { value: 'range', label: 'Numeri da un intervallo' }] },
    { key: 'items', label: 'Elenco (uno per riga)', kind: 'list', def: [], hint: 'Solo per "Elementi di un elenco"' },
    { key: 'from', label: 'Intervallo: da', kind: 'number', def: 1, min: -100000, max: 100000 },
    { key: 'to', label: 'Intervallo: a', kind: 'number', def: 100, min: -100000, max: 100000 },
    { key: 'exclude', label: 'Escludi elementi estratti in precedenza', kind: 'toggle', def: true },
  ],
  simon: [
    { key: 'lights', label: 'Numero luci (2-6)', kind: 'number', def: 4, min: 2, max: 6 },
    { key: 'startLen', label: 'Lunghezza sequenza iniziale', kind: 'number', def: 3, min: 1, max: 10 },
    { key: 'mode', label: 'Modalità di gioco', kind: 'select', def: 'rounds', options: [{ value: 'rounds', label: 'Round: numero massimo di round' }, { value: 'lastman', label: 'Ultimo Uomo: finché ne rimane uno' }] },
    { key: 'rounds', label: 'Numero round', kind: 'number', def: 5, min: 1, max: 20 },
    { key: 'speed', label: 'Velocità sequenza', kind: 'select', def: 'normal', options: [{ value: 'slow', label: 'Lento' }, { value: 'normal', label: 'Normale' }, { value: 'fast', label: 'Veloce' }] },
    { key: 'perRound', label: 'Punti per ogni risposta esatta', kind: 'number', def: 100, min: 0, max: 100000 },
    { key: 'letters', label: 'Mostra lettere sulle luci', kind: 'toggle', def: true },
  ],
  marbles: [
    { key: 'baskets', label: 'Punti dei cestelli (A, B, C…)', kind: 'list', def: ['100', '300', '1000', '300', '100'], hint: 'Uno per riga, da 3 a 7 cestelli' },
    { key: 'rounds', label: 'Numero di round', kind: 'number', def: 1, min: 1, max: 10 },
    { key: 'pattern', label: 'Schema dei pioli', kind: 'select', def: 'pyramid', options: [{ value: 'pyramid', label: 'Piramide classica' }, { value: 'zigzag', label: 'Percorso zig-zag' }] },
  ],
  auction: [
    { key: 'item', label: 'Oggetto in vendita', kind: 'text', def: 'Premio misterioso' },
    { key: 'description', label: 'Descrizione', kind: 'text', def: '' },
    { key: 'start', label: 'Inizia offerta a', kind: 'number', def: 10, min: 0, max: 1000000 },
    { key: 'step', label: 'Incremento offerta', kind: 'number', def: 5, min: 1, max: 100000 },
    { key: 'tick', label: 'Incremento timer (s)', kind: 'number', def: 2, min: 1, max: 10 },
    { key: 'currency', label: 'Valuta', kind: 'text', def: '€' },
    { key: 'register', label: 'Gli offerenti devono registrarsi all\'asta', kind: 'toggle', def: true },
    { key: 'payPoints', label: 'Si paga con i punti del quiz', kind: 'toggle', def: false },
  ],
  cards: [
    { key: 'mode', label: 'Modalità di gioco', kind: 'select', def: 'highlow', options: [{ value: 'highlow', label: 'Alta / Bassa' }, { value: 'redblack', label: 'Rossa / Nera' }] },
    { key: 'cards', label: 'Numero carte', kind: 'number', def: 5, min: 1, max: 20 },
    { key: 'lastWins', label: 'Fai vincere l\'ultimo sopravvissuto', kind: 'toggle', def: true, hint: 'Se sbagliano tutti, vincono quelli rimasti al turno prima' },
  ],
  duel: [
    { key: 'mode', label: 'Modalità di gioco', kind: 'select', def: 'random', options: [{ value: 'random', label: 'Duello casuale (a coppie)' }, { value: 'elimination', label: 'Eliminazione (i più lenti escono)' }] },
    { key: 'rounds', label: 'Numero round', kind: 'number', def: 3, min: 1, max: 30 },
    { key: 'percent', label: 'Percentuale di eliminazione', kind: 'number', def: 50, min: 5, max: 95, hint: 'Solo modalità eliminazione' },
    { key: 'losePenalty', label: 'Penalità per il perdente', kind: 'number', def: 100, min: 0, max: 100000 },
    { key: 'earlyPenalty', label: 'Penalità per chi spara quando non deve', kind: 'number', def: 50, min: 0, max: 100000 },
    { key: 'survivor', label: 'Punti all\'ultimo sopravvissuto', kind: 'number', def: 500, min: 0, max: 100000 },
  ],
  rating: [
    { key: 'performer', label: 'Chi si esibisce', kind: 'text', def: '', hint: 'Nome del giocatore (si può scegliere anche dalla regia durante lo show)' },
    { key: 'labels', label: 'Voti', kind: 'list', def: ['Scarso', 'Sufficiente', 'Discreto', 'Buono', 'Eccellente'] },
    { key: 'hideCount', label: 'Nascondi contatore voti', kind: 'toggle', def: false },
  ],
  clock: [
    { key: 'minutes', label: 'Minuti', kind: 'number', def: 10, min: 0, max: 180 },
    { key: 'seconds', label: 'Secondi', kind: 'number', def: 0, min: 0, max: 59 },
    { key: 'message', label: 'Annuncio / messaggio', kind: 'text', def: 'Pausa! Si riprende tra poco' },
    { key: 'endText', label: 'Testo alla scadenza', kind: 'text', def: 'Si riparte!' },
  ],
  website: [
    { key: 'url', label: 'Indirizzo web', kind: 'text', def: 'https://' },
    { key: 'zoom', label: 'Zoom (%)', kind: 'number', def: 100, min: 25, max: 300 },
  ],
  horse: [
    { key: 'horses', label: 'Numero Cavalli (4-6)', kind: 'number', def: 6, min: 4, max: 6 },
    { key: 'names', label: 'Nomi dei cavalli', kind: 'list', def: ['Fulmine', 'Tempesta', 'Saetta', 'Cometa', 'Uragano', 'Furia'], hint: 'Uno per riga' },
    { key: 'raceSeconds', label: 'Durata corsa (s)', kind: 'number', def: 20, min: 8, max: 60 },
    { key: 'finish', label: 'Arrivo', kind: 'select', def: 'close', options: [{ value: 'close', label: 'Arrivo ravvicinato' }, { value: 'spread', label: 'Arrivo distanziato' }] },
    { key: 'cheer', label: 'I tocchi spingono il cavallo', kind: 'toggle', def: true },
  ],
  penalty: [
    { key: 'kicks', label: 'Numero di tiri', kind: 'number', def: 3, min: 1, max: 10 },
    { key: 'pA', label: '% A - In alto a sinistra', kind: 'number', def: 20, min: 0, max: 100 },
    { key: 'pB', label: '% B - In alto a destra', kind: 'number', def: 20, min: 0, max: 100 },
    { key: 'pC', label: '% C - In basso a sinistra', kind: 'number', def: 20, min: 0, max: 100 },
    { key: 'pD', label: '% D - In basso a destra', kind: 'number', def: 20, min: 0, max: 100 },
    { key: 'pE', label: '% E - Tiro fuori', kind: 'number', def: 10, min: 0, max: 100 },
    { key: 'pF', label: '% F - Parato', kind: 'number', def: 10, min: 0, max: 100 },
    { key: 'goalText', label: 'Testo gol', kind: 'text', def: 'Gol!!!' },
    { key: 'missText', label: 'Testo tiro sbagliato', kind: 'text', def: 'Mancato!!!' },
  ],
  cups: [
    { key: 'cups', label: 'Numero coppette', kind: 'number', def: 3, min: 3, max: 6 },
    { key: 'swaps', label: 'Numero scambi', kind: 'number', def: 10, min: 3, max: 40 },
    { key: 'speed', label: 'Velocità', kind: 'select', def: 'normal', options: [{ value: 'slow', label: 'Lenta' }, { value: 'normal', label: 'Normale' }, { value: 'fast', label: 'Veloce' }] },
    { key: 'rounds', label: 'Round', kind: 'number', def: 1, min: 1, max: 10 },
    { key: 'lose', label: 'Punti persi se sbagli', kind: 'number', def: 0, min: 0, max: 100000 },
    { key: 'players', label: 'Partecipanti', kind: 'select', def: 'all', options: [{ value: 'all', label: 'Giocano tutti' }, { value: '5', label: 'Primi 5' }, { value: '10', label: 'Primi 10' }, { value: '20', label: 'Primi 20' }, { value: '30', label: 'Primi 30' }] },
    { key: 'prize', label: 'Premio (facoltativo)', kind: 'text', def: '' },
  ],
  wheel: [
    { key: 'mode', label: 'Cosa estrae la ruota', kind: 'select', def: 'points', options: [{ value: 'points', label: 'Punti bonus' }, { value: 'prize', label: 'Un premio' }, { value: 'player', label: 'Un giocatore' }] },
    { key: 'sections', label: 'Sezioni della ruota', kind: 'list', def: ['100', '200', '500', '-100', '1000', '300', '-200', '50'], hint: 'Una per riga: punti (anche negativi) o premi' },
    { key: 'who', label: 'Chi gioca', kind: 'select', def: 'rank1', options: [{ value: 'rank1', label: 'Il primo in classifica' }, { value: 'last', label: 'Il vincitore dell\'ultima domanda' }, { value: 'random', label: 'Un giocatore a caso' }, { value: 'all', label: 'Tutti i giocatori (stesso risultato)' }] },
    { key: 'stopBy', label: 'Chi ferma la ruota', kind: 'select', def: 'player', options: [{ value: 'player', label: 'Il giocatore dal telefono' }, { value: 'auto', label: 'Si ferma da sola' }] },
    { key: 'spinSeconds', label: 'Tempo di rotazione (s)', kind: 'number', def: 8, min: 3, max: 30 },
    { key: 'participants', label: 'Partecipanti (modalità giocatore)', kind: 'select', def: '10', options: [{ value: 'all', label: 'Tutti (max 30)' }, { value: '5', label: 'Primi 5' }, { value: '10', label: 'Primi 10' }, { value: '20', label: 'Primi 20' }, { value: '30', label: 'Primi 30' }] },
  ],
  rope: [
    { key: 'split', label: 'Divisione squadre', kind: 'select', def: 'alternate', options: [{ value: 'alternate', label: 'Alternate' }, { value: 'random', label: 'Casuale' }, { value: 'rank', label: 'Per classifica (pari/dispari)' }] },
    { key: 'balance', label: 'Bilanciamento squadre', kind: 'select', def: 'member', options: [{ value: 'member', label: 'Per membro (equo)' }, { value: 'active', label: 'Per giocatore attivo' }, { value: 'none', label: 'No (la squadra più numerosa tira di più)' }] },
    { key: 'distance', label: 'Distanza vittoria', kind: 'select', def: 'normal', options: [{ value: 'short', label: 'Breve' }, { value: 'normal', label: 'Normale' }, { value: 'long', label: 'Lunga' }] },
    { key: 'strength', label: 'Forza trazione', kind: 'select', def: 'normal', options: [{ value: 'low', label: 'Bassa' }, { value: 'normal', label: 'Normale' }, { value: 'high', label: 'Alta' }] },
    { key: 'rounds', label: 'Round da giocare', kind: 'number', def: 1, min: 1, max: 5 },
  ],
  spot: [
    { key: 'imageB', label: 'Foto con le differenze', kind: 'image', def: '', hint: 'La foto originale è l\'Immagine della domanda; qui carichi la copia modificata' },
    { key: 'diffs', label: 'Differenze', kind: 'spots', def: [], of: 'imageB', secret: true, hint: 'Clicca sulla foto con le differenze per segnare dove sono' },
    { key: 'radius', label: 'Tolleranza del tocco (%)', kind: 'number', def: 7, min: 2, max: 25, hint: 'Quanto può essere lontano il dito dal punto segnato (in % della larghezza della foto)' },
    { key: 'maxWrong', label: 'Tocchi sbagliati concessi', kind: 'number', def: 5, min: 1, max: 50, hint: 'Dopo questi errori il giocatore non può più toccare' },
    { key: 'wrongPenalty', label: 'Punti tolti per tocco sbagliato', kind: 'number', def: 0, min: 0, max: 100000 },
  ],
  mappin: [
    { key: 'map', label: 'Mappa', kind: 'image', def: '', hint: 'La mappa su cui i giocatori mettono il puntino (Italia, Europa, mondo…). Lo screenshot da indovinare è l\'Immagine della domanda' },
    { key: 'target', label: 'Luogo giusto', kind: 'pin', def: null, of: 'map', secret: true, hint: 'Clicca sulla mappa nel punto giusto' },
    { key: 'place', label: 'Nome del luogo', kind: 'text', def: '', secret: true, hint: 'Mostrato alla rivelazione' },
    { key: 'credit', label: 'Crediti della foto', kind: 'text', def: '', secret: true, hint: 'Autore e licenza della foto, mostrati in piccolo alla rivelazione' },
    { key: 'kmWidth', label: 'Larghezza della mappa in km', kind: 'number', def: 0, min: 0, max: 50000, hint: 'Facoltativo: serve per mostrare le distanze in km (Italia ≈ 1300, Europa ≈ 4500, mondo ≈ 40000)' },
    { key: 'maxDist', label: 'Distanza massima per fare punti (%)', kind: 'number', def: 25, min: 2, max: 100, hint: 'Oltre questa distanza (in % della larghezza della mappa) non si prendono punti' },
  ],
  chrono: [
    { key: 'target', label: 'Tempo obiettivo (s)', kind: 'number', def: 10, min: 3, max: 120 },
    { key: 'extra', label: 'Secondi oltre l\'obiettivo per fermare', kind: 'number', def: 5, min: 1, max: 60 },
    { key: 'showFor', label: 'Cronometro visibile per (s)', kind: 'number', def: 3, min: 0, max: 120, hint: 'Poi sparisce e si conta a mente' },
    { key: 'winners', label: 'Numero vincitori', kind: 'number', def: 3, min: 1, max: 20 },
    { key: 'bonus', label: 'Bonus al più vicino', kind: 'number', def: 0, min: 0, max: 100000 },
  ],
};

export function miniDefaults(t: QuestionType): Record<string, unknown> {
  return Object.fromEntries((MINI_CONFIG[t] ?? []).map((f) => [f.key, Array.isArray(f.def) ? [...f.def] : f.def]));
}

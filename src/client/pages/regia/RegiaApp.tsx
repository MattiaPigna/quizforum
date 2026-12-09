// Regia: il pannello del presentatore.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HostCommand, HostState, PlayerPublic, Question, Quiz, ServerMessage, Settings } from '../../../shared/types';
import { DEFAULT_SETTINGS, GRAPHIC_STYLES, SCORED_TYPES, tfLabels, withUnit } from '../../../shared/types';
import { setLook } from '../../lib/look';
import { useGameSocket } from '../../lib/socket';
import { getHostKey, hostApi, hostUrl } from '../../lib/host';
import { Avatar, Qr, TimerNumber, typeLabel } from '../../components/common';

const PHASE_LABEL: Record<string, string> = {
  idle: 'Nessun quiz caricato',
  lobby: 'Sala d\'attesa',
  intro: 'Presentazione',
  question: 'Risposte aperte',
  closed: 'Risposte chiuse',
  reveal: 'Risposta rivelata',
  leaderboard: 'Classifica',
  final: 'Partita finita',
};

export function RegiaApp() {
  const key = getHostKey();
  const [state, setState] = useState<HostState | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [tab, setTab] = useState<'game' | 'users' | 'settings'>('game');
  const [toast, setToast] = useState('');
  const onMessage = useCallback((m: ServerMessage) => {
    if (m.t === 'host_state') { setState(m.state); setLook(m.state.settings.graphicStyle); }
  }, []);
  const { status, send } = useGameSocket(`role=regia&key=${encodeURIComponent(key)}`, onMessage);

  const loadQuizzes = useCallback(() => hostApi<Quiz[]>('/api/quizzes').then(setQuizzes).catch(() => {}), []);
  useEffect(() => { loadQuizzes(); }, [loadQuizzes]);
  useEffect(() => {
    const onFocus = () => loadQuizzes();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadQuizzes]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };
  const cmd = useCallback(async (c: HostCommand) => {
    const r = await send({ t: 'cmd', ...c } as never);
    if (!r.ok) flash(r.error ?? 'Errore');
  }, [send]);

  // scorciatoie: spazio / freccia destra = avanti, P = pausa, R = rivela
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (!state || tab !== 'game') return;
      if (e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (!['idle', 'final'].includes(state.phase)) cmd({ cmd: 'next' });
      }
      if (e.key.toLowerCase() === 'p' && state.phase === 'question') cmd({ cmd: state.paused ? 'resume' : 'pause' });
      if (e.key.toLowerCase() === 'r' && state.phase === 'closed') cmd({ cmd: 'reveal' });
      const k = e.key.toLowerCase();
      const buzzCur = state.buzzQueue.some((b) => b.status === 'current');
      if (k === 'y' && buzzCur) cmd({ cmd: 'judge_buzz', correct: true });
      if (k === 'n' && buzzCur) cmd({ cmd: 'judge_buzz', correct: false });
      if (k === 's' && !e.ctrlKey) cmd({ cmd: 'overlay', kind: 'scores' });
      if (k === 'a' && !e.ctrlKey) cmd({ cmd: 'overlay', kind: 'grid' });
      if (k === 'l') cmd({ cmd: 'overlay', kind: 'lucky' });
      if (k === 'escape' && state.overlay) cmd({ cmd: 'overlay', kind: null });
      if ((k === '+' || k === '=') && state.phase === 'question') cmd({ cmd: 'add_time', seconds: 5 });
      if (k === '-' && state.phase === 'question') cmd({ cmd: 'add_time', seconds: -5 });
      if (k === 'z' && e.ctrlKey && state.canUndo && confirm('Annullare i punti dell\'ultima domanda?')) cmd({ cmd: 'undo' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, cmd, tab]);

  if (status === 'unauthorized') return <div className="p-10 text-xl">Chiave regia non valida. Apri la regia dal programma ForumQuiz.</div>;
  if (!state) return <div className="p-10 text-muted">Connessione al server…</div>;

  const quiz = quizzes.find((q) => q.id === state.quizId);

  return (
    <div className="flex min-h-full flex-col bg-app">
      <header className="flex flex-wrap items-center gap-3 border-b border-soft px-5 py-3">
        <span className={`h-2.5 w-2.5 rounded-full ${status === 'open' ? 'bg-correct' : 'bg-wrong animate-pulse'}`} />
        <h1 className="font-display text-xl text-accent">ForumQuiz · Regia</h1>
        <nav className="ml-4 flex rounded-xl bg-surface p-1">
          {([['game', '🎮 Partita'], ['users', '👤 Utenti'], ['settings', '⚙ Impostazioni']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-1.5 font-bold ${tab === k ? 'bg-accent' : 'text-muted'}`}>{l}</button>
          ))}
        </nav>
        <div className="ml-auto flex gap-2">
          <button className="btn" onClick={() => window.open(hostUrl('show'), '_blank')}>📺 Maxischermo</button>
          <button className="btn" onClick={() => window.open(hostUrl('editor'), '_blank')}>✏️ Editor quiz</button>
        </div>
      </header>

      {tab === 'game' ? (
        <div className="grid flex-1 gap-5 p-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,1fr)] lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <GamePanel state={state} quizzes={quizzes} quiz={quiz} cmd={cmd} />
            <DirectorPanel state={state} cmd={cmd} />
            <JoinPanel
              state={state}
              cmdSettings={async (patch) => {
                try {
                  await hostApi('/api/settings', { method: 'PUT', body: JSON.stringify({ ...state.settings, ...patch }) });
                } catch (e) {
                  flash(e instanceof Error ? e.message : 'Errore');
                }
              }}
            />
          </div>
          <RunningOrder state={state} quiz={quiz} cmd={cmd} />
          <PlayersPanel state={state} cmd={cmd} flash={flash} />
        </div>
      ) : tab === 'users' ? (
        <UsersPage flash={flash} />
      ) : (
        <SettingsPage initial={state.settings} onSaved={() => flash('Impostazioni salvate: valgono da subito')} />
      )}

      {toast && <div className="anim-up fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-surface px-5 py-3 shadow-2xl">{toast}</div>}
    </div>
  );
}

function Panel({ title, children, right, className = '' }: { title: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-soft bg-surface p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function solutionOf(q?: Question): string {
  if (!q) return '';
  switch (q.type) {
    case 'closest': return withUnit(q.numericAnswer, q.unit) + (q.noOver ? ' (senza superarlo)' : '');
    case 'buzzer': return q.answerText ?? '';
    case 'truefalse': return tfLabels(q)[q.correct === 0 ? 0 : 1];
    case 'spot': return `${(q.mini?.diffs as unknown[] | undefined)?.length ?? 0} differenze`;
    case 'mappin': return String(q.mini?.place || 'il punto segnato sulla mappa');
    case 'choice':
    case 'fastest': return q.options[q.correct] ?? '';
    default: return '';
  }
}

function GamePanel({ state, quizzes, quiz, cmd }: { state: HostState; quizzes: Quiz[]; quiz?: Quiz; cmd: (c: HostCommand) => void }) {
  const [selected, setSelected] = useState('');
  const q = state.question;
  const current = q ? quiz?.questions[q.index] : undefined;
  const canLoad = state.phase === 'idle' || state.phase === 'final' || state.phase === 'lobby';
  const type = q?.type;
  const scored = type ? SCORED_TYPES.includes(type) : false;

  let nextLabel = '';
  switch (state.phase) {
    case 'lobby': nextLabel = '▶ Inizia il quiz'; break;
    case 'intro': nextLabel = type === 'info' ? '▶ Avanti' : type && !['choice', 'truefalse', 'fastest', 'buzzer', 'closest', 'info', 'scores'].includes(type) ? '▶ Avvia il gioco' : '▶ Apri le risposte'; break;
    case 'question':
      if (type === 'wheel') {
        const st = state.mini?.plugin?.stage;
        nextLabel = st === 'ready' ? '🎡 Gira la ruota!' : st === 'spinning' ? '✋ Ferma la ruota' : '…';
      } else if (type === 'auction') {
        nextLabel = state.mini?.plugin?.stage === 'register' ? "🔨 Avvia l'asta" : "⏹ Chiudi l'asta al prezzo attuale";
      } else if (type === 'rating' && state.mini?.plugin?.stage === 'announce') {
        nextLabel = '🗳 Apri il voto';
      } else if (type === 'clock' || type === 'website') {
        nextLabel = '▶ Avanti';
      } else nextLabel = type === 'draw' ? '🎲 Mostra il vincitore' : '⏹ Chiudi le risposte';
      break;
    case 'closed':
      nextLabel = type === 'rps' ? '👁 Rivela la mossa del banco'
        : type === 'horse' ? '🏁 Fai partire la corsa'
        : type === 'penalty' ? '⚽ Tira il rigore'
        : type === 'cups' ? '🥤 Alza le coppette'
        : type === 'simon' ? '✅ Controlla le sequenze'
        : type === 'cards' ? '🃏 Scopri la carta'
        : type === 'marbles' ? '🔮 Lascia cadere la biglia'
        : type === 'duel' ? '💥 Mostra il risultato'
        : type === 'rating' ? '📊 Mostra i voti'
        : '👁 Rivela la risposta';
      break;
    case 'reveal':
      if (type === 'rps' && state.mini?.rps && !state.mini.rps.done) nextLabel = '▶ Prossimo round';
      else if (type === 'horse' && state.mini?.plugin?.stage === 'race') nextLabel = '… corsa in corso';
      else if (type === 'penalty' && state.mini?.plugin && state.mini.plugin.round < state.mini.plugin.kicks) nextLabel = '▶ Prossimo tiro';
      else if ((type === 'cups' || type === 'rope' || type === 'marbles') && state.mini?.plugin && state.mini.plugin.round < state.mini.plugin.rounds) nextLabel = '▶ Prossimo round';
      else if ((type === 'simon' || type === 'duel') && state.mini?.plugin && state.mini.plugin.done === false) nextLabel = '▶ Prossimo round';
      else if (type === 'cards' && state.mini?.plugin && state.mini.plugin.done === false) nextLabel = '▶ Prossima carta';
      else if (state.settings.showLeaderboardEveryQuestion && scored && state.hasNext) nextLabel = '▶ Mostra classifica';
      else nextLabel = state.hasNext ? '▶ Avanti' : '🏆 Classifica finale';
      break;
    case 'leaderboard': nextLabel = state.hasNext ? '▶ Avanti' : '🏆 Classifica finale'; break;
  }

  const buzzCurrent = state.buzzQueue.find((b) => b.status === 'current');
  const solution = solutionOf(current);

  return (
    <Panel title="Partita" right={<span className="rounded-full bg-accent px-3 py-1 text-sm font-bold">{PHASE_LABEL[state.phase]}</span>}>
      {canLoad && (
        <div className="mb-4 flex gap-2">
          <select className="input" value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Scegli un quiz…</option>
            {quizzes.map((qz) => <option key={qz.id} value={qz.id}>{qz.title} ({qz.questions.length} slide)</option>)}
          </select>
          <button
            className="btn btn-accent shrink-0"
            disabled={!selected}
            onClick={() => {
              if (state.phase === 'lobby' && !confirm('Caricare un altro quiz? I punteggi ripartono da zero.')) return;
              cmd({ cmd: 'load_quiz', quizId: selected });
            }}
          >
            Carica
          </button>
        </div>
      )}

      {q && state.phase !== 'lobby' && (
        <div className="mb-4 rounded-xl bg-app p-4">
          <div className="mb-1 flex justify-between text-sm text-muted">
            <span>{q.index + 1}/{q.total} · {typeLabel(q)}</span>
            {state.phase === 'question' && type !== 'draw' && (
              <span className="font-display text-lg">
                <TimerNumber endsAt={state.endsAt} paused={state.paused} remainingMs={state.remainingMs} /> s
              </span>
            )}
          </div>
          <p className="text-lg font-bold">{q.text}</p>
          {solution && <p className="mt-2 text-sm">Risposta giusta: <b className="text-correct">{solution}</b> <span className="text-muted">(la vedi solo tu)</span></p>}
          {(state.phase === 'question' || state.phase === 'closed') && scored && (
            <p className="mt-2 text-sm text-muted">{state.answeredCount} risposte · {state.onlineCount} giocatori online</p>
          )}
        </div>
      )}

      {state.phase === 'question' && type === 'buzzer' && (
        <div className="mb-4 rounded-xl border-2 border-[var(--fq-accent)] p-4">
          {buzzCurrent ? (
            <>
              <p className="mb-3 text-lg">Di turno: <b className="text-accent">{buzzCurrent.nickname}</b> ({(buzzCurrent.ms / 1000).toFixed(2)} s)</p>
              <div className="flex gap-2">
                <button className="btn btn-correct flex-1 py-3 text-lg" onClick={() => cmd({ cmd: 'judge_buzz', correct: true })}>✓ Giusto</button>
                <button className="btn btn-danger flex-1 py-3 text-lg" onClick={() => cmd({ cmd: 'judge_buzz', correct: false })}>✗ Sbagliato</button>
              </div>
            </>
          ) : (
            <p className="text-muted">In attesa che qualcuno prema il pulsante…</p>
          )}
          {state.buzzQueue.filter((b) => b.status === 'waiting').length > 0 && (
            <p className="mt-3 text-sm text-muted">In coda: {state.buzzQueue.filter((b) => b.status === 'waiting').map((b) => b.nickname).join(', ')}</p>
          )}
        </div>
      )}

      {state.phase === 'question' && type === 'rating' && state.mini?.plugin?.stage === 'announce' && (
        <div className="mb-4 rounded-xl border-2 border-[var(--fq-accent)] p-4">
          <p className="mb-2 text-sm">Chi si esibisce? <b className="text-accent">{state.mini.plugin.performer || 'nessuno'}</b></p>
          <select className="input" value="" onChange={(e) => e.target.value && cmd({ cmd: 'mini', action: 'performer', value: e.target.value })}>
            <option value="">Scegli il giocatore…</option>
            {state.leaderboard.map((p) => <option key={p.id} value={p.id}>{p.nickname}</option>)}
          </select>
        </div>
      )}
      {state.phase === 'question' && type === 'clock' && (
        <div className="mb-4 flex gap-2">
          {[-60, 60, 300].map((sec) => <button key={sec} className="btn" onClick={() => cmd({ cmd: 'mini', action: 'add', value: sec })}>{sec > 0 ? '+' : ''}{sec / 60} min</button>)}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {nextLabel && (
          <button className="btn btn-accent flex-1 py-4 text-lg" onClick={() => cmd({ cmd: 'next' })}>
            {nextLabel} <span className="text-xs opacity-60">(spazio)</span>
          </button>
        )}
      </div>

      {state.phase === 'question' && type !== 'draw' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Tempo:</span>
          <button className="btn" onClick={() => cmd({ cmd: state.paused ? 'resume' : 'pause' })}>{state.paused ? '▶ Riprendi' : '⏸ Pausa'}</button>
          {[-10, -5, 5, 10, 30].map((s) => (
            <button key={s} className="btn px-3" onClick={() => cmd({ cmd: 'add_time', seconds: s })}>{s > 0 ? `+${s}` : s} s</button>
          ))}
        </div>
      )}

      {state.phase !== 'idle' && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-soft pt-4">
          {state.phase !== 'final' && state.phase !== 'lobby' && (
            <button className="btn text-sm" onClick={() => confirm('Terminare la partita e mostrare la classifica finale?') && cmd({ cmd: 'end_game' })}>Termina partita</button>
          )}
          <button className="btn text-sm" onClick={() => confirm('Chiudere la partita? Il maxischermo torna alla schermata iniziale.') && cmd({ cmd: 'reset_game' })}>Chiudi partita</button>
        </div>
      )}
    </Panel>
  );
}

/** Comandi rapidi come nel Director di QuizXpress */
function DirectorPanel({ state, cmd }: { state: HostState; cmd: (c: HostCommand) => void }) {
  if (state.phase === 'idle') return null;
  const ov = state.overlay?.kind;
  const btn = (label: string, key: string, active: boolean, onClick: () => void, disabled = false) => (
    <button className={`btn flex-col gap-0 py-2 text-sm ${active ? 'btn-accent' : ''}`} disabled={disabled} onClick={onClick}>
      <span>{label}</span>
      <span className="text-[10px] opacity-60">{key}</span>
    </button>
  );
  return (
    <Panel title="Comandi" right={ov ? <button className="btn text-xs" onClick={() => cmd({ cmd: 'overlay', kind: null })}>Chiudi schermata (Esc)</button> : undefined}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {btn('🏆 Punteggi', 'S', ov === 'scores', () => cmd({ cmd: 'overlay', kind: 'scores' }))}
        {btn('▦ Griglia risposte', 'A', ov === 'grid', () => cmd({ cmd: 'overlay', kind: 'grid' }))}
        {btn('🍀 Lucky winner', 'L', ov === 'lucky', () => cmd({ cmd: 'overlay', kind: 'lucky' }))}
        {btn('↶ Annulla domanda', 'Ctrl+Z', false, () => confirm('Annullare i punti assegnati con l\'ultima domanda?') && cmd({ cmd: 'undo' }), !state.canUndo)}
      </div>
      {ov === 'lucky' && state.overlay?.kind === 'lucky' && state.overlay.winner && (
        <p className="mt-3 text-sm">Estratto: <b className="text-accent">{state.overlay.winner.nickname}</b> <button className="btn ml-2 px-2 py-0.5 text-xs" onClick={() => { cmd({ cmd: 'overlay', kind: null }); setTimeout(() => cmd({ cmd: 'overlay', kind: 'lucky' }), 150); }}>Estrai ancora</button></p>
      )}
      <p className="mt-3 text-xs text-muted">
        Tasti: Spazio avanti · P pausa · R rivela · Y/N giusto/sbagliato (buzzer) · +/− 5 secondi · S punteggi · A griglia · L lucky winner · Ctrl+Z annulla domanda
      </p>
    </Panel>
  );
}

/** Scaletta: tutte le slide del quiz, con la possibilità di saltare a una qualsiasi */
function RunningOrder({ state, quiz, cmd }: { state: HostState; quiz?: Quiz; cmd: (c: HostCommand) => void }) {
  if (!quiz || state.phase === 'idle') {
    return <Panel title="Scaletta"><p className="text-muted">Carica un quiz per vedere la scaletta.</p></Panel>;
  }
  const cur = state.question?.index ?? -1;
  return (
    <Panel title={`Scaletta (${quiz.questions.length})`}>
      <div className="flex max-h-[75vh] flex-col gap-1 overflow-y-auto">
        {quiz.questions.map((q, i) => {
          const active = i === cur && state.phase !== 'lobby' && state.phase !== 'final';
          return (
            <div key={q.id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${active ? 'bg-accent' : i < cur ? 'opacity-50' : ''}`}>
              <span className="w-6 text-right text-xs tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className={`text-[11px] ${active ? '' : 'text-muted'}`}>{typeLabel(q)}</div>
                <div className="truncate text-sm font-bold">{q.text || '—'}</div>
              </div>
              {!active && state.phase !== 'final' && (
                <button
                  className="btn px-2 py-1 text-xs"
                  title="Vai a questa slide"
                  onClick={() => confirm(`Saltare a "${q.text || typeLabel(q)}"?`) && cmd({ cmd: 'goto', index: i })}
                >
                  Vai
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function JoinPanel({ state, cmdSettings }: { state: HostState; cmdSettings: (patch: Partial<Settings>) => void }) {
  const t = state.tunnel;
  const statusText = {
    off: 'Spento: i telefoni devono essere sul Wi-Fi del locale',
    starting: 'Collegamento a internet in corso…',
    on: 'Attivo: funziona anche con i giga del telefono',
    error: t.error || 'Errore',
  }[t.status];
  return (
    <Panel title="Collegamento telefoni">
      <div className="flex items-center gap-4">
        <Qr text={state.joinUrl} size={110} />
        <div className="min-w-0">
          <p className="text-sm text-muted">I giocatori aprono:</p>
          <p className="break-all font-display text-lg text-accent">{state.joinUrl}</p>
          {t.status === 'on' && <p className="mt-1 text-xs text-muted">In Wi-Fi anche: {state.lanUrl}</p>}
          {state.settings.wifiSsid && <p className="mt-1 text-sm text-muted">Wi-Fi: <b>{state.settings.wifiSsid}</b></p>}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-soft p-3">
        <span className={`h-3 w-3 shrink-0 rounded-full ${t.status === 'on' ? 'bg-correct' : t.status === 'off' ? 'bg-white/30' : t.status === 'starting' ? 'animate-pulse bg-accent' : 'bg-wrong'}`} />
        <div className="min-w-0 flex-1">
          <b className="text-sm">Accesso da internet (giga del telefono)</b>
          <p className="text-xs text-muted">{statusText}</p>
        </div>
        <button className={`btn text-sm ${state.settings.internetAccess ? '' : 'btn-accent'}`} onClick={() => cmdSettings({ internetAccess: !state.settings.internetAccess })}>
          {state.settings.internetAccess ? 'Spegni' : 'Accendi'}
        </button>
      </div>
    </Panel>
  );
}

function PlayersPanel({ state, cmd, flash }: { state: HostState; cmd: (c: HostCommand) => void; flash: (m: string) => void }) {
  const [filter, setFilter] = useState('');
  const [dialog, setDialog] = useState<{ player: PlayerPublic; kind: 'points' | 'pin' } | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const list = useMemo(
    () => state.leaderboard.filter((p) => p.nickname.toLowerCase().includes(filter.toLowerCase())),
    [state.leaderboard, filter],
  );

  const openDialog = (player: PlayerPublic, kind: 'points' | 'pin') => {
    setDialog({ player, kind });
    setValue(kind === 'points' ? '100' : '');
    setError('');
  };

  const confirmDialog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dialog) return;
    const p = dialog.player;
    if (dialog.kind === 'points') {
      const n = Number(value);
      if (!Number.isFinite(n) || !value.trim()) return setError('Inserisci un numero.');
      cmd({ cmd: 'adjust_score', playerId: p.id, delta: n });
      setDialog(null);
      return;
    }
    try {
      await hostApi('/api/host/reset-pin', { method: 'POST', body: JSON.stringify({ profileId: p.id, pin: value }) });
      flash(`PIN di ${p.nickname} reimpostato: ora può rientrare con il nuovo PIN.`);
      setDialog(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore');
    }
  };

  return (
    <Panel title={`Giocatori (${state.onlineCount}/${state.playerCount} online)`}>
      <input className="input mb-3" placeholder="Cerca giocatore…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="max-h-[70vh] overflow-y-auto">
        {list.length === 0 && <p className="py-6 text-center text-muted">Nessun giocatore</p>}
        {list.map((p) => (
          <div key={p.id} className="flex items-center gap-3 border-b border-soft py-2 last:border-0">
            <span className="w-7 text-right text-sm text-muted tabular-nums">{p.rank}</span>
            <div className="relative">
              <Avatar name={p.nickname} color={p.color} size={32} />
              <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--fq-surface)] ${p.online ? 'bg-correct' : 'bg-wrong'}`} />
            </div>
            <span className="flex-1 truncate font-bold">{p.nickname}{state.settings.teamsEnabled && p.team != null && <span className="ml-2 text-xs font-normal text-muted">{state.settings.teamNames[p.team]}</span>}</span>
            <span className="w-16 text-right font-display tabular-nums">{p.score}</span>
            <div className="flex gap-1">
              <button className="btn px-2 py-1 text-xs" title="Aggiungi o togli punti" onClick={() => openDialog(p, 'points')}>±</button>
              <button className="btn px-2 py-1 text-xs" title="Reimposta PIN" onClick={() => openDialog(p, 'pin')}>🔑</button>
              <button className="btn px-2 py-1 text-xs" title="Rimuovi dalla partita" onClick={() => confirm(`Rimuovere ${p.nickname} dalla partita?`) && cmd({ cmd: 'kick', playerId: p.id })}>✕</button>
            </div>
          </div>
        ))}
      </div>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDialog(null)}>
          <form className="anim-pop w-full max-w-sm rounded-2xl bg-surface p-6" onClick={(e) => e.stopPropagation()} onSubmit={confirmDialog}>
            <h3 className="mb-2 font-display text-lg">
              {dialog.kind === 'points' ? `Punti a ${dialog.player.nickname}` : `Nuovo PIN per ${dialog.player.nickname}`}
            </h3>
            <p className="mb-4 text-sm text-muted">
              {dialog.kind === 'points'
                ? 'Numero positivo per aggiungere, negativo per togliere.'
                : 'Prima verifica che sia davvero la persona giusta. Il vecchio telefono verrà scollegato.'}
            </p>
            <input
              className="input mb-3 text-center font-display text-2xl"
              autoFocus
              inputMode="numeric"
              value={value}
              onChange={(e) => setValue(dialog.kind === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 6) : e.target.value)}
            />
            {error && <p className="mb-3 text-sm text-wrong">{error}</p>}
            <div className="flex gap-2">
              <button type="button" className="btn flex-1" onClick={() => setDialog(null)}>Annulla</button>
              <button className="btn btn-accent flex-1">Conferma</button>
            </div>
          </form>
        </div>
      )}
    </Panel>
  );
}


/** Tutte le impostazioni, raggruppate. Valgono subito, anche a partita in corso. */
function SettingsPage({ initial, onSaved }: { initial: Settings; onSaved: () => void }) {
  const [s, setS] = useState<Settings>(initial);
  const [ips, setIps] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    hostApi<{ lanIps: string[] }>('/api/host/info').then((i) => setIps(i.lanIps)).catch(() => {});
  }, []);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };
  const save = async () => {
    const saved = await hostApi<Settings>('/api/settings', { method: 'PUT', body: JSON.stringify(s) });
    setS(saved);
    setDirty(false);
    onSaved();
  };

  const text = (k: keyof Settings, label: string, hint?: string, type = 'text') => (
    <Field label={label} hint={hint}>
      <input className="input" type={type} value={String(s[k])} onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );
  const num = (k: keyof Settings, label: string, hint?: string, min = 0, max = 1000, suffix = '') => (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <input className="input" type="number" min={min} max={max} value={Number(s[k])} onChange={(e) => set(k, Number(e.target.value) as never)} />
        {suffix && <span className="text-muted">{suffix}</span>}
      </div>
    </Field>
  );
  const toggle = (k: keyof Settings, label: string, hint?: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-soft p-3">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--fq-accent)]" checked={Boolean(s[k])} onChange={(e) => set(k, e.target.checked as never)} />
      <span>
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
  );

  return (
    <div className="mx-auto w-full max-w-5xl p-5">
      <div className="sticky top-0 z-10 mb-5 flex items-center gap-3 bg-app py-3">
        <h2 className="font-display text-2xl">Impostazioni</h2>
        {dirty && <span className="text-sm text-accent">Modifiche non salvate</span>}
        <button className="btn ml-auto" onClick={() => { setS({ ...DEFAULT_SETTINGS, wifiSsid: s.wifiSsid, wifiPassword: s.wifiPassword, eventName: s.eventName, joinHost: s.joinHost }); setDirty(true); }}>
          Ripristina predefiniti
        </button>
        <button className="btn btn-accent" disabled={!dirty} onClick={save}>Salva</button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="🎉 Serata">
          <div className="grid gap-4">
            {text('eventName', 'Nome della serata', 'Compare sul maxischermo e sui telefoni')}
            <Field label="Stile grafico" hint="Aspetto delle diapositive sul maxischermo e nello Studio">
              <select className="input" value={s.graphicStyle} onChange={(e) => set('graphicStyle', e.target.value as never)}>
                {GRAPHIC_STYLES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {text('wifiSsid', 'Wi-Fi: nome rete', 'Se compilato, il maxischermo mostra il QR del Wi-Fi')}
              {text('wifiPassword', 'Wi-Fi: password')}
            </div>
            <Field label="Indirizzo per i telefoni" hint="L'indirizzo del PC nella rete del router a cui sono collegati i telefoni">
              <select className="input" value={s.joinHost} onChange={(e) => set('joinHost', e.target.value)}>
                <option value="">Automatico</option>
                {ips.map((ip) => <option key={ip} value={ip}>{ip}</option>)}
              </select>
            </Field>
            {toggle('internetAccess', 'Accesso da internet (giga del telefono)', 'Apre un indirizzo pubblico sicuro (https) tramite Cloudflare: i giocatori possono entrare anche senza il Wi-Fi del locale. Serve una connessione internet sul PC.')}
            <details className="rounded-xl border border-soft p-3">
              <summary className="cursor-pointer font-bold">Indirizzo fisso con dominio personale (consigliato)</summary>
              <div className="mt-3 grid gap-3">
                <p className="text-xs text-muted">
                  Senza dominio il programma usa un indirizzo casuale *.trycloudflare.com, che alcuni operatori (es. WindTre) bloccano.
                  Con un dominio tuo l'indirizzo è fisso e non viene bloccato. Passi: 1) compra un dominio e aggiungilo a un account Cloudflare gratuito;
                  2) in Cloudflare Zero Trust → Networks → Tunnels crea un tunnel "cloudflared"; 3) aggiungi un "Public hostname" (es. quiz.tuodominio.it)
                  che punta a http://localhost:8080; 4) copia qui l'indirizzo e il token del tunnel.
                </p>
                {text('tunnelHostname', 'Indirizzo (es. quiz.tuodominio.it)')}
                {text('tunnelToken', 'Token del tunnel', 'Resta solo su questo PC, non viene mai inviato ai telefoni', 'password')}
              </div>
            </details>
            {toggle('allowLateJoin', 'Accetta giocatori a partita iniziata', 'Se spento, dopo l\'inizio del quiz possono rientrare solo i giocatori già in partita')}
          </div>
        </Panel>

        <Panel title="⏱ Svolgimento">
          <div className="grid gap-4">
            {num('introSeconds', 'Presentazione della domanda', 'Secondi in cui la domanda è visibile prima di aprire le risposte', 0, 30, 's')}
            {toggle('closeWhenAllAnswered', 'Chiudi le risposte quando hanno risposto tutti', 'Senza aspettare la fine del tempo. La risposta giusta NON viene mostrata finché non premi "Rivela"')}
            {toggle('autoReveal', 'Rivela la risposta automaticamente', 'Se spento (consigliato) sei tu a premere "Rivela la risposta" in regia')}
            {toggle('showLeaderboardEveryQuestion', 'Classifica dopo ogni domanda')}
            {num('leaderboardSize', 'Giocatori mostrati in classifica', undefined, 3, 30)}
            {toggle('showMyAnswerOnPhone', 'Mostra sul telefono la risposta scelta', 'Dopo l\'invio il giocatore vede cosa ha risposto (non se è giusta)')}
          </div>
        </Panel>

        <Panel title="🏅 Punteggio">
          <div className="grid gap-4">
            {toggle('speedBonus', 'Bonus velocità', 'Chi risponde prima prende più punti (scelta multipla e vero/falso)')}
            {s.speedBonus && num('speedBonusMinPct', 'Punti minimi per chi risponde all\'ultimo secondo', 'In percentuale dei punti della domanda', 0, 100, '%')}
            {toggle('streakBonus', 'Bonus serie', 'Punti extra per risposte giuste consecutive')}
            {s.streakBonus && (
              <div className="grid grid-cols-2 gap-3">
                {num('streakBonusPct', 'Bonus per ogni risposta di fila', undefined, 0, 100, '%')}
                {num('streakBonusMaxPct', 'Bonus massimo', undefined, 0, 500, '%')}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="👥 Squadre">
          <div className="grid gap-4">
            {toggle('teamsEnabled', 'Gioca a squadre', 'Ogni giocatore sceglie la sua squadra (o il tavolo) dal telefono; il maxischermo mostra anche la classifica squadre')}
            {s.teamsEnabled && (
              <>
                <Field label="Nomi delle squadre (uno per riga)">
                  <textarea className="input min-h-28" value={s.teamNames.join('\n')} onChange={(e) => set('teamNames', e.target.value.split('\n') as never)} />
                </Field>
                <Field label="Punteggio di squadra">
                  <select className="input" value={s.teamScoring} onChange={(e) => set('teamScoring', e.target.value as never)}>
                    <option value="avg">Media dei punti dei membri (equo con squadre di dimensioni diverse)</option>
                    <option value="sum">Somma dei punti dei membri</option>
                  </select>
                </Field>
              </>
            )}
          </div>
        </Panel>

        <Panel title="🔊 Audio (maxischermo)">
          <div className="grid gap-4">
            {toggle('soundEnabled', 'Effetti sonori', 'Timer, gong di chiusura, rivelazione, buzzer, fanfara del podio')}
            {toggle('musicEnabled', "Musica d'attesa", "In sala d'attesa e durante le classifiche")}
            {num('volume', 'Volume', undefined, 0, 100, '%')}
          </div>
        </Panel>

        <Panel title="✏️ Valori predefiniti per le nuove domande">
          <div className="grid grid-cols-2 gap-3">
            {num('defaultTime', 'Tempo', undefined, 5, 300, 's')}
            {num('defaultPoints', 'Punti', undefined, 0, 100000)}
          </div>
          <p className="mt-3 text-sm text-muted">Il tempo e i punti di ogni singola domanda si cambiano nell'editor. Durante la partita puoi aggiungere o togliere secondi dalla scheda Partita.</p>
        </Panel>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

// ---------------- gestione utenti ----------------

interface ProfileRow {
  id: string; nickname: string; color: string; createdAt: number; lastSeen?: number; blocked: boolean;
  online: boolean; games: number; wins: number; best: number;
}

function UsersPage({ flash }: { flash: (m: string) => void }) {
  const [rows, setRows] = useState<ProfileRow[] | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'name' | 'recent' | 'games'>('recent');
  const [dlg, setDlg] = useState<{ p: ProfileRow; kind: 'pin' | 'rename' } | null>(null);
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(() => hostApi<ProfileRow[]>('/api/host/profiles').then(setRows).catch((e) => flash(e.message)), [flash]);
  useEffect(() => { load(); const id = window.setInterval(load, 10_000); return () => clearInterval(id); }, [load]);

  const list = useMemo(() => {
    const l = (rows ?? []).filter((p) => p.nickname.toLowerCase().includes(q.toLowerCase()));
    if (sort === 'name') l.sort((a, b) => a.nickname.localeCompare(b.nickname));
    if (sort === 'recent') l.sort((a, b) => (b.lastSeen ?? b.createdAt) - (a.lastSeen ?? a.createdAt));
    if (sort === 'games') l.sort((a, b) => b.games - a.games);
    return l;
  }, [rows, q, sort]);

  const fmt = (t?: number) => (t ? new Date(t).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); flash(ok); load(); } catch (e) { flash(e instanceof Error ? e.message : 'Errore'); }
  };

  const confirmDlg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dlg) return;
    setErr('');
    try {
      if (dlg.kind === 'pin') await hostApi('/api/host/reset-pin', { method: 'POST', body: JSON.stringify({ profileId: dlg.p.id, pin: val }) });
      else await hostApi(`/api/host/profiles/${dlg.p.id}`, { method: 'PATCH', body: JSON.stringify({ nickname: val }) });
      flash(dlg.kind === 'pin' ? `Nuovo PIN impostato per ${dlg.p.nickname}: comunicaglielo` : 'Nickname cambiato');
      setDlg(null);
      load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Errore');
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl">Utenti registrati</h2>
        <span className="text-muted">{rows?.length ?? 0} profili · {rows?.filter((r) => r.online).length ?? 0} collegati ora</span>
        <input className="input ml-auto max-w-xs" placeholder="Cerca nickname…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as never)}>
          <option value="recent">Ultimo accesso</option>
          <option value="name">Nome</option>
          <option value="games">Partite giocate</option>
        </select>
      </div>

      <div className="mb-4 rounded-xl border border-soft bg-surface p-3 text-sm text-muted">
        <b className="text-[var(--fq-text)]">PIN dimenticato?</b> Cerca il giocatore, verifica che sia davvero lui (ad esempio chiedigli nome e quando si è registrato), premi <b>🔑 PIN</b> e imposta un PIN nuovo da comunicargli.
        I telefoni con il vecchio accesso vengono scollegati. Il giocatore conserva punteggi e storico.
      </div>

      <div className="overflow-x-auto rounded-2xl border border-soft bg-surface">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted">
            <tr className="border-b border-soft">
              <th className="p-3">Giocatore</th><th className="p-3">Registrato</th><th className="p-3">Ultimo accesso</th>
              <th className="p-3 text-right">Partite</th><th className="p-3 text-right">Vittorie</th><th className="p-3 text-right">Record</th><th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="border-b border-soft last:border-0" style={{ opacity: p.blocked ? 0.5 : 1 }}>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <span className="relative"><Avatar name={p.nickname} color={p.color} size={30} />{p.online && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--fq-surface)] bg-correct" />}</span>
                    <b>{p.nickname}</b>
                    {p.blocked && <span className="rounded bg-wrong px-1.5 text-xs text-white">bloccato</span>}
                  </div>
                </td>
                <td className="p-3 text-muted">{fmt(p.createdAt)}</td>
                <td className="p-3 text-muted">{p.online ? <span className="text-correct">collegato ora</span> : fmt(p.lastSeen)}</td>
                <td className="p-3 text-right tabular-nums">{p.games}</td>
                <td className="p-3 text-right tabular-nums">{p.wins}</td>
                <td className="p-3 text-right tabular-nums">{p.best}</td>
                <td className="p-3">
                  <div className="flex justify-end gap-1">
                    <button className="btn px-2 py-1 text-xs" onClick={() => { setDlg({ p, kind: 'pin' }); setVal(''); setErr(''); }}>🔑 PIN</button>
                    <button className="btn px-2 py-1 text-xs" onClick={() => { setDlg({ p, kind: 'rename' }); setVal(p.nickname); setErr(''); }}>✏️ Nome</button>
                    <button className="btn px-2 py-1 text-xs" onClick={() => act(() => hostApi(`/api/host/profiles/${p.id}`, { method: 'PATCH', body: JSON.stringify({ blocked: !p.blocked }) }), p.blocked ? 'Profilo sbloccato' : 'Profilo bloccato')}>
                      {p.blocked ? '✅ Sblocca' : '⛔ Blocca'}
                    </button>
                    <button className="btn px-2 py-1 text-xs" onClick={() => confirm(`Eliminare definitivamente il profilo "${p.nickname}"? I risultati delle partite passate restano.`) && act(() => hostApi(`/api/host/profiles/${p.id}`, { method: 'DELETE' }), 'Profilo eliminato')}>🗑</button>
                  </div>
                </td>
              </tr>
            ))}
            {rows && !list.length && <tr><td colSpan={7} className="p-6 text-center text-muted">Nessun utente trovato</td></tr>}
          </tbody>
        </table>
      </div>

      {dlg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDlg(null)}>
          <form className="anim-pop w-full max-w-sm rounded-2xl bg-surface p-6" onClick={(e) => e.stopPropagation()} onSubmit={confirmDlg}>
            <h3 className="mb-2 font-display text-lg">{dlg.kind === 'pin' ? `Nuovo PIN per ${dlg.p.nickname}` : `Cambia nickname di ${dlg.p.nickname}`}</h3>
            <p className="mb-4 text-sm text-muted">{dlg.kind === 'pin' ? '6 cifre, non in sequenza e non tutte uguali. Comunicalo al giocatore: potrà entrare subito.' : 'Il nuovo nickname deve essere libero.'}</p>
            <input
              className={`input mb-3 ${dlg.kind === 'pin' ? 'text-center font-display text-2xl tracking-[0.4em]' : ''}`}
              autoFocus
              inputMode={dlg.kind === 'pin' ? 'numeric' : 'text'}
              maxLength={dlg.kind === 'pin' ? 6 : 20}
              value={val}
              onChange={(e) => setVal(dlg.kind === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 6) : e.target.value)}
            />
            {err && <p className="mb-3 text-sm text-wrong">{err}</p>}
            <div className="flex gap-2">
              <button type="button" className="btn flex-1" onClick={() => setDlg(null)}>Annulla</button>
              <button className="btn btn-accent flex-1">Conferma</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

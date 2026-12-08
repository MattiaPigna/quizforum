// Regia: il pannello del presentatore.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HostCommand, HostState, PlayerPublic, Quiz, ServerMessage, Settings } from '../../../shared/types';
import { useGameSocket } from '../../lib/socket';
import { getHostKey, hostApi, hostUrl } from '../../lib/host';
import { Avatar, Qr, TimerNumber, TYPE_LABEL } from '../../components/common';

const PHASE_LABEL: Record<string, string> = {
  idle: 'Nessun quiz caricato',
  lobby: 'Sala d\'attesa',
  intro: 'Presentazione domanda',
  question: 'Risposte aperte',
  reveal: 'Risposta rivelata',
  leaderboard: 'Classifica',
  final: 'Partita finita',
};

export function RegiaApp() {
  const key = getHostKey();
  const [state, setState] = useState<HostState | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [toast, setToast] = useState('');
  const onMessage = useCallback((m: ServerMessage) => {
    if (m.t === 'host_state') setState(m.state);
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

  // scorciatoie: spazio / freccia destra = avanti, P = pausa
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); if (state && !['idle', 'final'].includes(state.phase)) cmd({ cmd: 'next' }); }
      if (e.key.toLowerCase() === 'p' && state?.phase === 'question') cmd({ cmd: state.paused ? 'resume' : 'pause' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, cmd]);

  if (status === 'unauthorized') return <div className="p-10 text-xl">Chiave regia non valida. Apri la regia dal programma ForumQuiz.</div>;
  if (!state) return <div className="p-10 text-muted">Connessione al server…</div>;

  const quiz = quizzes.find((q) => q.id === state.quizId);
  const currentQ = state.question ? quiz?.questions[state.question.index] : undefined;

  return (
    <div className="flex min-h-full flex-col bg-app">
      <header className="flex flex-wrap items-center gap-3 border-b border-soft px-5 py-3">
        <span className={`h-2.5 w-2.5 rounded-full ${status === 'open' ? 'bg-correct' : 'bg-wrong animate-pulse'}`} />
        <h1 className="font-display text-xl text-accent">ForumQuiz · Regia</h1>
        <span className="text-sm text-muted">{state.quizTitle ?? ''}</span>
        <div className="ml-auto flex gap-2">
          <button className="btn" onClick={() => window.open(hostUrl('show'), '_blank')}>📺 Maxischermo</button>
          <button className="btn" onClick={() => window.open(hostUrl('editor'), '_blank')}>✏️ Editor quiz</button>
        </div>
      </header>

      <div className="grid flex-1 gap-5 p-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <GamePanel state={state} quizzes={quizzes} currentQ={currentQ} cmd={cmd} />
          <SettingsPanel state={state} onSaved={() => flash('Impostazioni salvate')} />
        </div>
        <PlayersPanel state={state} cmd={cmd} flash={flash} />
      </div>

      {toast && <div className="anim-up fixed bottom-5 left-1/2 -translate-x-1/2 rounded-xl bg-surface px-5 py-3 shadow-2xl">{toast}</div>}
    </div>
  );
}

function Panel({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-soft bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function GamePanel({
  state, quizzes, currentQ, cmd,
}: { state: HostState; quizzes: Quiz[]; currentQ?: Quiz['questions'][number]; cmd: (c: HostCommand) => void }) {
  const [selected, setSelected] = useState('');
  const q = state.question;
  const canLoad = state.phase === 'idle' || state.phase === 'final' || state.phase === 'lobby';

  const nextLabel = {
    idle: '',
    lobby: '▶ Inizia il quiz',
    intro: '▶ Apri le risposte',
    question: '⏹ Chiudi la domanda',
    reveal: state.settings.showLeaderboardEveryQuestion && state.hasNext ? '▶ Mostra classifica' : state.hasNext ? '▶ Prossima domanda' : '🏆 Classifica finale',
    leaderboard: state.hasNext ? '▶ Prossima domanda' : '🏆 Classifica finale',
    final: '',
  }[state.phase];

  const current = state.buzzQueue.find((b) => b.status === 'current');

  let solution = '';
  if (currentQ) {
    if (currentQ.type === 'closest') solution = String(currentQ.numericAnswer ?? '');
    else if (currentQ.type === 'buzzer') solution = currentQ.answerText ?? '';
    else if (currentQ.type === 'truefalse') solution = currentQ.correct === 0 ? 'Vero' : 'Falso';
    else solution = currentQ.options[currentQ.correct] ?? '';
  }

  return (
    <Panel title="Partita" right={<span className="rounded-full bg-accent px-3 py-1 text-sm font-bold">{PHASE_LABEL[state.phase]}</span>}>
      {canLoad && (
        <div className="mb-4 flex gap-2">
          <select className="input" value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Scegli un quiz…</option>
            {quizzes.map((qz) => <option key={qz.id} value={qz.id}>{qz.title} ({qz.questions.length} domande)</option>)}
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
            <span>Domanda {q.index + 1}/{q.total} · {TYPE_LABEL[q.type]}</span>
            {state.phase === 'question' && (
              <span>
                <TimerNumber endsAt={state.endsAt} paused={state.paused} remainingMs={state.remainingMs} /> s
              </span>
            )}
          </div>
          <p className="text-lg font-bold">{q.text}</p>
          {solution && <p className="mt-2 text-sm">Risposta giusta: <b className="text-correct">{solution}</b></p>}
          {state.phase === 'question' && (
            <p className="mt-2 text-sm text-muted">{state.answeredCount} risposte su {state.onlineCount} giocatori online</p>
          )}
        </div>
      )}

      {state.phase === 'question' && q?.type === 'buzzer' && (
        <div className="mb-4 rounded-xl border-2 border-accent p-4">
          {current ? (
            <>
              <p className="mb-3 text-lg">Di turno: <b className="text-accent">{current.nickname}</b> ({(current.ms / 1000).toFixed(2)} s)</p>
              <div className="flex gap-2">
                <button className="btn btn-correct flex-1 py-3 text-lg" onClick={() => cmd({ cmd: 'judge_buzz', correct: true })}>✓ Giusto</button>
                <button className="btn btn-danger flex-1 py-3 text-lg" onClick={() => cmd({ cmd: 'judge_buzz', correct: false })}>✗ Sbagliato</button>
              </div>
            </>
          ) : (
            <p className="text-muted">In attesa che qualcuno prema il pulsante…</p>
          )}
          {state.buzzQueue.length > 1 && (
            <p className="mt-3 text-sm text-muted">In coda: {state.buzzQueue.filter((b) => b.status === 'waiting').map((b) => b.nickname).join(', ') || '—'}</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {nextLabel && (
          <button className="btn btn-accent flex-1 py-4 text-lg" onClick={() => cmd({ cmd: 'next' })}>
            {nextLabel} <span className="text-xs opacity-60">(spazio)</span>
          </button>
        )}
        {state.phase === 'question' && (
          <>
            <button className="btn" onClick={() => cmd({ cmd: state.paused ? 'resume' : 'pause' })}>{state.paused ? '▶ Riprendi' : '⏸ Pausa'}</button>
            <button className="btn" onClick={() => cmd({ cmd: 'add_time', seconds: 10 })}>+10 s</button>
          </>
        )}
      </div>

      {state.phase !== 'idle' && (
        <div className="mt-4 flex gap-2 border-t border-soft pt-4">
          {state.phase !== 'final' && state.phase !== 'lobby' && (
            <button className="btn text-sm" onClick={() => confirm('Terminare la partita e mostrare la classifica finale?') && cmd({ cmd: 'end_game' })}>Termina partita</button>
          )}
          <button className="btn text-sm" onClick={() => confirm('Chiudere la partita? Il maxischermo torna alla schermata iniziale.') && cmd({ cmd: 'reset_game' })}>Chiudi partita</button>
        </div>
      )}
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
            <span className="flex-1 truncate font-bold">{p.nickname}</span>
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

function SettingsPanel({ state, onSaved }: { state: HostState; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<Settings>(state.settings);
  const [ips, setIps] = useState<string[]>([]);
  useEffect(() => { if (!open) setS(state.settings); }, [state.settings, open]);
  useEffect(() => {
    if (open) hostApi<{ lanIps: string[] }>('/api/host/info').then((i) => setIps(i.lanIps)).catch(() => {});
  }, [open]);

  const save = async () => {
    await hostApi('/api/settings', { method: 'PUT', body: JSON.stringify(s) });
    onSaved();
  };
  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <label className="block">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      {el}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );

  return (
    <Panel
      title="Collegamento telefoni"
      right={<button className="btn text-sm" onClick={() => setOpen(!open)}>{open ? 'Chiudi' : '⚙ Impostazioni'}</button>}
    >
      <div className="flex items-center gap-4">
        <Qr text={state.joinUrl} size={110} />
        <div>
          <p className="text-sm text-muted">I giocatori aprono:</p>
          <p className="font-display text-xl text-accent">{state.joinUrl}</p>
          {state.settings.wifiSsid && <p className="mt-1 text-sm text-muted">Wi-Fi: <b>{state.settings.wifiSsid}</b></p>}
        </div>
      </div>

      {open && (
        <div className="mt-5 grid gap-4 border-t border-soft pt-5">
          {field('Nome della serata', <input className="input" value={s.eventName} onChange={(e) => setS({ ...s, eventName: e.target.value })} />)}
          <div className="grid grid-cols-2 gap-3">
            {field('Wi-Fi (nome rete)', <input className="input" value={s.wifiSsid} onChange={(e) => setS({ ...s, wifiSsid: e.target.value })} />, 'Se compilato, il maxischermo mostra il QR per collegarsi al Wi-Fi')}
            {field('Wi-Fi (password)', <input className="input" value={s.wifiPassword} onChange={(e) => setS({ ...s, wifiPassword: e.target.value })} />)}
          </div>
          {field(
            'Indirizzo per i telefoni',
            <select className="input" value={s.joinHost} onChange={(e) => setS({ ...s, joinHost: e.target.value })}>
              <option value="">Automatico</option>
              {ips.map((ip) => <option key={ip} value={ip}>{ip}</option>)}
            </select>,
            'Scegli l\'indirizzo della rete del router a cui sono collegati i telefoni',
          )}
          <div className="grid grid-cols-2 gap-3">
            {field('Secondi di presentazione domanda', <input className="input" type="number" min={0} max={15} value={s.introSeconds} onChange={(e) => setS({ ...s, introSeconds: Number(e.target.value) })} />)}
            <label className="flex items-center gap-2 pt-6">
              <input type="checkbox" checked={s.showLeaderboardEveryQuestion} onChange={(e) => setS({ ...s, showLeaderboardEveryQuestion: e.target.checked })} />
              <span>Classifica dopo ogni domanda</span>
            </label>
          </div>
          <button className="btn btn-accent" onClick={save}>Salva impostazioni</button>
        </div>
      )}
    </Panel>
  );
}

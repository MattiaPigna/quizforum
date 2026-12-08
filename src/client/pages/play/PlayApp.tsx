// Pagina del telefono: login personale (nickname + PIN) e pulsantiera.
import { useEffect, useState, useCallback } from 'react';
import type { PlayerState, ServerMessage } from '../../../shared/types';
import { useGameSocket, serverNow } from '../../lib/socket';
import { answerColor, ANSWER_SHAPES } from '../../lib/theme';
import { TimerBar, TYPE_LABEL } from '../../components/common';

interface Me { id: string; nickname: string }

export function PlayApp() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    fetch('/api/me').then(async (r) => setMe(r.ok ? await r.json() : null)).catch(() => setMe(null));
  }, []);

  if (me === undefined) return <Center><p className="text-muted">Caricamento…</p></Center>;
  if (!me) return <AuthScreen onDone={setMe} />;
  return <GameScreen me={me} onLogout={() => setMe(null)} />;
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="stage-bg flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}

// ---------------- login / registrazione ----------------

function AuthScreen({ onDone }: { onDone: (m: Me) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nickname, setNickname] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [eventName, setEventName] = useState('ForumQuiz');

  useEffect(() => {
    fetch('/api/public').then((r) => r.json()).then((d) => setEventName(d.eventName)).catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && pin !== pin2) return setError('I due PIN non coincidono.');
    setBusy(true);
    try {
      const r = await fetch(mode === 'login' ? '/api/login' : '/api/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nickname, pin }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      onDone(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore di rete.');
    } finally {
      setBusy(false);
    }
  };

  const pinInput = (value: string, set: (v: string) => void, label: string) => (
    <label className="block text-left">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      <input
        className="input text-center font-display text-2xl tracking-[0.5em]"
        type="password"
        inputMode="numeric"
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        maxLength={6}
        value={value}
        onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 6))}
        required
      />
    </label>
  );

  return (
    <Center>
      <h1 className="font-display text-4xl text-accent">{eventName}</h1>
      <div className="flex w-full max-w-sm rounded-xl bg-surface p-1">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => { setMode(m); setError(''); }}
            className={`flex-1 rounded-lg py-2 font-bold ${mode === m ? 'bg-accent' : 'text-muted'}`}
          >
            {m === 'login' ? 'Entra' : 'Registrati'}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4">
        <label className="block text-left">
          <span className="mb-1 block text-sm text-muted">Nickname</span>
          <input
            className="input"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            maxLength={20}
            required
          />
        </label>
        {pinInput(pin, setPin, 'PIN personale (6 cifre)')}
        {mode === 'register' && pinInput(pin2, setPin2, 'Ripeti il PIN')}
        {mode === 'register' && (
          <p className="text-left text-xs text-muted">
            Ricorda nickname e PIN: se cambi telefono ti servono per rientrare con il tuo punteggio.
          </p>
        )}
        {error && <p className="rounded-lg bg-wrong/20 p-2 text-sm text-wrong">{error}</p>}
        <button className="btn btn-accent py-4 text-lg" disabled={busy || pin.length !== 6 || !nickname.trim()}>
          {busy ? 'Attendi…' : mode === 'login' ? 'Entra' : 'Crea profilo ed entra'}
        </button>
        {mode === 'login' && <p className="text-xs text-muted">PIN dimenticato? Chiedi al presentatore.</p>}
      </form>
    </Center>
  );
}

// ---------------- partita ----------------

function GameScreen({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [state, setState] = useState<PlayerState | null>(null);
  const [kicked, setKicked] = useState<string | null>(null);
  const [sentFor, setSentFor] = useState<number | null>(null); // risposta inviata in attesa di conferma
  const [error, setError] = useState('');

  const onMessage = useCallback((m: ServerMessage) => {
    if (m.t === 'player_state') setState(m.state);
    if (m.t === 'kicked') setKicked(m.reason);
  }, []);
  const { status, send } = useGameSocket('role=player', onMessage);

  // tiene lo schermo acceso (se il browser lo permette)
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const req = () => (navigator as any).wakeLock?.request('screen').then((l: any) => (lock = l)).catch(() => {});
    req();
    const onVis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); lock?.release(); };
  }, []);

  useEffect(() => {
    if (status === 'unauthorized') onLogout();
  }, [status, onLogout]);

  const logout = async () => {
    await fetch('/api/logout', { method: 'POST' });
    onLogout();
  };

  if (kicked) {
    const msg = {
      other_device: 'Il tuo profilo è stato aperto su un altro dispositivo.',
      removed: 'Il presentatore ti ha rimosso dalla partita.',
      logged_out: 'Sessione terminata: il tuo PIN è stato reimpostato.',
    }[kicked];
    return (
      <Center>
        <p className="text-xl">{msg}</p>
        <button className="btn btn-accent" onClick={() => location.reload()}>Rientra</button>
      </Center>
    );
  }

  const q = state?.question;
  const answer = async (value: string) => {
    if (!state || !q) return;
    navigator.vibrate?.(40);
    setSentFor(q.index);
    setError('');
    const r = await send({ t: 'answer', qIndex: q.index, value, clientTs: serverNow() });
    if (!r.ok) { setSentFor(null); setError(r.error ?? 'Errore'); }
  };
  const buzz = async () => {
    if (!state || !q) return;
    navigator.vibrate?.(80);
    setSentFor(q.index);
    setError('');
    const r = await send({ t: 'buzz', qIndex: q.index, clientTs: serverNow() });
    if (!r.ok) { setSentFor(null); setError(r.error ?? 'Errore'); }
  };

  const answered = !!state?.answered || (q != null && sentFor === q.index);

  return (
    <div className="stage-bg flex min-h-full flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-soft px-4 py-3">
        <div className="flex items-center gap-2 overflow-hidden">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${status === 'open' ? 'bg-correct' : 'bg-wrong animate-pulse'}`} />
          <span className="truncate font-bold">{me.nickname}</span>
        </div>
        <div className="flex items-center gap-3">
          {state && state.phase !== 'idle' && state.phase !== 'lobby' && (
            <span className="text-sm text-muted">{state.me.rank}° posto</span>
          )}
          <span className="font-display text-lg text-accent tabular-nums">{state?.me.score ?? 0}</span>
        </div>
      </header>

      {status !== 'open' && (
        <div className="bg-wrong/90 px-4 py-2 text-center text-sm font-bold">Riconnessione in corso…</div>
      )}

      <main className="flex flex-1 flex-col p-4">
        {!state ? (
          <Center><p className="text-muted">Connessione…</p></Center>
        ) : state.phase === 'idle' || state.phase === 'lobby' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="anim-pop font-display text-3xl">Sei dentro! 🎉</div>
            <p className="text-muted">
              {state.phase === 'idle' ? 'Aspetta che il presentatore avvii il quiz.' : 'Il quiz sta per iniziare. Guarda il maxischermo!'}
            </p>
            <p className="text-sm text-muted">{state.playerCount} giocatori in sala</p>
            <button className="btn mt-8 text-sm" onClick={logout}>Esci</button>
          </div>
        ) : state.phase === 'intro' && q ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="text-muted">Domanda {q.index + 1} di {q.total}</p>
            <div className="anim-pop font-display text-3xl text-accent">{TYPE_LABEL[q.type]}</div>
            <p className="text-lg">Preparati…</p>
          </div>
        ) : state.phase === 'question' && q ? (
          <QuestionPad state={state} answered={answered} onAnswer={answer} onBuzz={buzz} error={error} />
        ) : (state.phase === 'reveal' || state.phase === 'leaderboard') && state.result ? (
          <ResultView state={state} />
        ) : state.phase === 'final' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="text-muted">Classifica finale</p>
            <div className="anim-pop font-display text-7xl text-accent">{state.me.rank}°</div>
            <p className="text-2xl font-bold">{state.me.score} punti</p>
            <p className="mt-6 text-muted">Grazie per aver giocato!</p>
          </div>
        ) : null}
      </main>
    </div>
  );
}

function QuestionPad({
  state, answered, onAnswer, onBuzz, error,
}: { state: PlayerState; answered: boolean; onAnswer: (v: string) => void; onBuzz: () => void; error: string }) {
  const q = state.question!;
  const [num, setNum] = useState('');

  const top = (
    <div className="mb-4">
      <div className="mb-2 flex justify-between text-sm text-muted">
        <span>Domanda {q.index + 1}/{q.total}</span>
        <span>{TYPE_LABEL[q.type]}</span>
      </div>
      <TimerBar endsAt={state.endsAt} paused={state.paused} remainingMs={state.remainingMs} total={q.timeLimit} />
      {state.paused && <p className="mt-2 text-center text-sm text-accent">In pausa</p>}
    </div>
  );
  const err = error && <p className="mt-3 rounded-lg bg-wrong/20 p-2 text-center text-sm text-wrong">{error}</p>;

  if (q.type === 'buzzer') {
    let label = 'PREMI!';
    if (state.lockedOut) label = 'Bloccato';
    else if (answered) label = state.buzzPosition ? `#${state.buzzPosition}` : '…';
    return (
      <div className="flex flex-1 flex-col">
        {top}
        <div className="flex flex-1 flex-col items-center justify-center gap-6">
          <button
            onPointerDown={() => !answered && !state.lockedOut && !state.paused && onBuzz()}
            disabled={answered || state.lockedOut}
            className={`aspect-square w-[78vw] max-w-[22rem] rounded-full font-display text-5xl text-white shadow-2xl transition-transform active:scale-95 ${
              answered || state.lockedOut ? 'opacity-60' : 'pulse'
            }`}
            style={{ background: state.lockedOut ? '#555' : answered ? 'var(--fq-a1)' : 'var(--fq-wrong)' }}
          >
            {label}
          </button>
          <p className="text-center text-muted">
            {state.lockedOut
              ? 'Hai sbagliato: aspetta la prossima domanda.'
              : answered
                ? state.buzzPosition === 1 ? 'Tocca a te! Rispondi a voce.' : 'Sei in coda, aspetta il tuo turno.'
                : 'Premi per prenotarti, poi rispondi a voce.'}
          </p>
        </div>
        {err}
      </div>
    );
  }

  if (answered) {
    return (
      <div className="flex flex-1 flex-col">
        {top}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <div className="anim-pop font-display text-3xl">Risposta inviata ✓</div>
          {state.myAnswer && <p className="text-xl text-accent">{state.myAnswer}</p>}
          <p className="text-muted">Guarda il maxischermo…</p>
        </div>
      </div>
    );
  }

  if (q.type === 'closest') {
    return (
      <div className="flex flex-1 flex-col">
        {top}
        <form
          className="flex flex-1 flex-col justify-center gap-4"
          onSubmit={(e) => { e.preventDefault(); if (num.trim()) onAnswer(num.trim()); }}
        >
          <p className="text-center text-muted">Scrivi un numero: vince chi si avvicina di più</p>
          <input
            className="input text-center font-display text-4xl"
            inputMode="decimal"
            value={num}
            autoFocus
            onChange={(e) => setNum(e.target.value.replace(/[^\d.,-]/g, '').slice(0, 15))}
          />
          <button className="btn btn-accent py-4 text-xl" disabled={!num.trim()}>Invia</button>
          {err}
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      {top}
      <div className={`grid flex-1 gap-3 ${q.options.length > 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {q.options.map((opt, i) => (
          <button
            key={i}
            onPointerDown={() => !state.paused && onAnswer(String(i))}
            className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl p-3 text-white shadow-lg transition-transform active:scale-95"
            style={{ background: answerColor(i) }}
          >
            <span className="text-3xl">{ANSWER_SHAPES[i]}</span>
            <span className="text-lg font-bold leading-tight">{opt}</span>
          </button>
        ))}
      </div>
      {err}
    </div>
  );
}

function ResultView({ state }: { state: PlayerState }) {
  const r = state.result!;
  const q = state.question;
  const bg = r.correct === true ? 'var(--fq-correct)' : r.correct === false ? 'var(--fq-wrong)' : 'var(--fq-surface)';
  const title = r.correct === true ? 'Giusto!' : r.correct === false ? 'Sbagliato' : 'Nessuna risposta';
  let correctLabel = '';
  if (q && state.reveal) {
    if (state.reveal.correct != null) correctLabel = q.options[state.reveal.correct];
    else if (state.reveal.numericAnswer != null) correctLabel = String(state.reveal.numericAnswer);
    else if (state.reveal.answerText) correctLabel = state.reveal.answerText;
  }
  return (
    <div className="anim-pop -m-4 flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-white" style={{ background: bg }}>
      <div className="font-display text-5xl">{title}</div>
      {r.points !== 0 && <div className="font-display text-3xl">{r.points > 0 ? '+' : ''}{r.points}</div>}
      {correctLabel && r.correct !== true && <p className="text-lg opacity-90">Risposta giusta: <b>{correctLabel}</b></p>}
      {state.me.streak > 1 && r.correct && <p className="opacity-90">🔥 {state.me.streak} di fila</p>}
      <p className="mt-6 text-xl">Sei {state.me.rank}° con {state.me.score} punti</p>
    </div>
  );
}

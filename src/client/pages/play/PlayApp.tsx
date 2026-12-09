// Pagina del telefono: login personale (nickname + PIN) e pulsantiera.
import { useEffect, useState, useCallback, useRef } from 'react';
import type { PlayerState, RpsMove, ServerMessage } from '../../../shared/types';
import { RPS_EMOJI, RPS_LABEL, PLUGIN_TYPES, withUnit, type PluginType } from '../../../shared/types';
import { PluginPad, pluginResultTitle } from '../../components/MiniPlugins';
import { useGameSocket, serverNow } from '../../lib/socket';
import { answerColor, ANSWER_SHAPES } from '../../lib/theme';
import { TimerBar, typeLabel } from '../../components/common';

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
  const sendRaw = send;

  return (
    <div className="stage-bg flex min-h-full flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-soft px-4 py-3">
        <div className="flex items-center gap-2 overflow-hidden">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${status === 'open' ? 'bg-correct' : 'bg-wrong animate-pulse'}`} />
          <span className="truncate font-bold">{me.nickname}</span>
          {state?.settings.teamsEnabled && state.me.team != null && <span className="truncate text-xs text-muted">· {state.settings.teamNames[state.me.team]}</span>}
        </div>
        <div className="flex items-center gap-3">
          {state && state.phase !== 'idle' && state.phase !== 'lobby' && (
            <span className="text-sm text-muted">{state.me.rank}° posto</span>
          )}
          <span className="font-display text-lg text-accent tabular-nums">{state?.me.score ?? 0}</span>
        </div>
      </header>

      {status === 'locked' ? (
        <div className="bg-accent px-4 py-2 text-center text-sm font-bold">La partita è già iniziata: il presentatore non accetta nuovi ingressi.</div>
      ) : status !== 'open' && (
        <div className="bg-wrong/90 px-4 py-2 text-center text-sm font-bold">Riconnessione in corso…</div>
      )}

      <main className="flex flex-1 flex-col p-4">
        {!state ? (
          <Center><p className="text-muted">Connessione…</p></Center>
        ) : state.settings.teamsEnabled && state.me.team == null ? (
          <TeamPicker state={state} send={sendRaw} />
        ) : state.phase === 'idle' || state.phase === 'lobby' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="anim-pop font-display text-3xl">Sei dentro! 🎉</div>
            <p className="text-muted">
              {state.phase === 'idle' ? 'Aspetta che il presentatore avvii il quiz.' : 'Il quiz sta per iniziare. Guarda il maxischermo!'}
            </p>
            <p className="text-sm text-muted">{state.playerCount} giocatori in sala</p>
            {state.settings.teamsEnabled && state.me.team != null && (
              <p className="rounded-full bg-surface px-4 py-1">Squadra: <b className="text-accent">{state.settings.teamNames[state.me.team]}</b></p>
            )}
            <button className="btn mt-8 text-sm" onClick={logout}>Esci</button>
          </div>
        ) : state.phase === 'intro' && q?.type === 'info' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="anim-pop font-display text-3xl text-accent">{q.text}</div>
            {q.subtitle && <p className="text-lg">{q.subtitle}</p>}
            <p className="mt-4 text-muted">Guarda il maxischermo</p>
          </div>
        ) : state.phase === 'intro' && q ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="text-muted">{q.index + 1} di {q.total}</p>
            <div className="anim-pop font-display text-3xl text-accent">{typeLabel(q)}</div>
            <p className="text-lg">Preparati…</p>
          </div>
        ) : q && PLUGIN_TYPES.includes(q.type as PluginType) && ['question', 'closed', 'reveal'].includes(state.phase) && !state.result ? (
          <PluginPad state={state} send={sendRaw} />
        ) : state.phase === 'question' && q && q.type === 'tap' ? (
          <TapPad state={state} send={sendRaw} />
        ) : state.phase === 'question' && q && q.type === 'reaction' ? (
          <ReactionPad state={state} send={sendRaw} />
        ) : state.phase === 'question' && q && q.type === 'rps' ? (
          <RpsPad state={state} answered={answered} onAnswer={answer} error={error} />
        ) : state.phase === 'question' && q && q.type === 'draw' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="anim-pop text-7xl">🎲</div>
            <p className="font-display text-2xl">Estrazione in corso…</p>
            <p className="text-muted">Incrocia le dita!</p>
          </div>
        ) : state.phase === 'question' && q ? (
          <QuestionPad state={state} answered={answered} onAnswer={answer} onBuzz={buzz} error={error} />
        ) : state.phase === 'closed' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="anim-pop font-display text-3xl">Risposte chiuse</div>
            {state.myAnswer && <p className="text-xl">Hai risposto: <b className="text-accent">{state.myAnswer}</b></p>}
            {!state.answered && q?.type !== 'tap' && <p className="text-muted">Non hai risposto in tempo.</p>}
            <p className="mt-4 text-muted">Guarda il maxischermo per la risposta…</p>
          </div>
        ) : (state.phase === 'reveal' || state.phase === 'leaderboard') && state.result ? (
          <ResultView state={state} />
        ) : state.phase === 'leaderboard' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="text-muted">Classifica</p>
            <div className="anim-pop font-display text-6xl text-accent">{state.me.rank}°</div>
            <p className="text-xl">{state.me.score} punti</p>
          </div>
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
        <span>{typeLabel(q)}</span>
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

  if (answered && !(q.revisable && q.type !== 'closest')) {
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
          <p className="text-center text-muted">
            {q.variant === 'year' ? 'Scrivi l\'anno' : q.variant === 'price' ? 'Scrivi il prezzo' : 'Scrivi un numero'}: vince chi si avvicina di più
            {q.noOver && <b className="block text-white">senza superarlo!</b>}
          </p>
          <div className="flex items-center gap-2">
            <input
              className="input min-w-0 flex-1 text-center font-display text-4xl"
              inputMode={q.variant === 'year' ? 'numeric' : 'decimal'}
              value={num}
              autoFocus
              onChange={(e) => setNum(e.target.value.replace(/[^\d.,-]/g, '').slice(0, 15))}
            />
            {q.unit && <span className="font-display text-3xl">{q.unit}</span>}
          </div>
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
            style={{
              background: answerColor(i),
              outline: answered && state.myAnswer === opt ? '5px solid #fff' : undefined,
              opacity: answered && state.myAnswer !== opt ? 0.55 : 1,
            }}
          >
            <span className="text-3xl">{ANSWER_SHAPES[i]}</span>
            <span className="text-lg font-bold leading-tight">{opt}</span>
          </button>
        ))}
      </div>
      {answered && q.revisable && <p className="mt-3 text-center text-sm text-muted">Puoi cambiare risposta finché il tempo non scade</p>}
      {err}
    </div>
  );
}

function ResultView({ state }: { state: PlayerState }) {
  const r = state.result!;
  const q = state.question;
  const good = q?.type === 'rps' ? !!state.mini?.rpsAlive : q?.type === 'draw' ? !!state.mini?.drawWinner : r.correct === true;
  const bad = q?.type === 'rps' ? !state.mini?.rpsAlive : q?.type === 'draw' ? false : r.correct === false;
  const bg = good ? 'var(--fq-correct)' : bad ? 'var(--fq-wrong)' : 'var(--fq-surface)';
  const t = q?.type;
  const mini = state.mini;
  let title = r.correct === true ? 'Giusto!' : r.correct === false ? 'Sbagliato' : 'Nessuna risposta';
  if (t === 'tap') title = r.correct ? 'Sul podio!' : `${mini?.tapCount ?? 0} tap`;
  if (t === 'reaction') title = mini?.reaction?.early ? 'Troppo presto!' : mini?.reaction?.ms != null ? `${mini.reaction.ms} ms` : 'Nessun tocco';
  if (t === 'rps') title = mini?.rpsAlive ? (r.points > 0 ? 'Hai vinto!' : 'Sei ancora in gioco!') : 'Eliminato';
  if (t === 'draw') title = mini?.drawWinner ? 'Sei stato estratto! 🎉' : 'Non questa volta';
  if (t === 'closest' && r.correct) title = 'Tra i più vicini!';
  if (t && PLUGIN_TYPES.includes(t as PluginType)) title = pluginResultTitle(t, r.correct);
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
      {q?.type === 'rps' && state.mini?.house && (
        <p className="text-lg opacity-90">Il banco ha giocato {RPS_EMOJI[state.mini.house]} {RPS_LABEL[state.mini.house]}</p>
      )}
      {correctLabel && r.correct !== true && <p className="text-lg opacity-90">Risposta giusta: <b>{correctLabel}</b></p>}
      {state.me.streak > 1 && r.correct && <p className="opacity-90">🔥 {state.me.streak} di fila</p>}
      <p className="mt-6 text-xl">Sei {state.me.rank}° con {state.me.score} punti</p>
    </div>
  );
}

// ---------------- minigiochi ----------------

type SendFn = ReturnType<typeof useGameSocket>['send'];

function MiniHeader({ state }: { state: PlayerState }) {
  const q = state.question!;
  return (
    <div className="mb-4">
      <div className="mb-2 flex justify-between text-sm text-muted">
        <span>{typeLabel(q)}</span>
        {q.type === 'rps' && <span>Round {state.mini?.rpsRound ?? 1}/{q.rounds ?? 3}</span>}
      </div>
      {q.type !== 'reaction' && <TimerBar endsAt={state.endsAt} paused={state.paused} remainingMs={state.remainingMs} total={q.timeLimit} />}
    </div>
  );
}

/** Gara di tap: conta i tocchi in locale e invia il totale ogni 250 ms */
function TapPad({ state, send }: { state: PlayerState; send: SendFn }) {
  const q = state.question!;
  const [count, setCount] = useState(0);
  const countRef = useRef(0);
  const sentRef = useRef(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (countRef.current !== sentRef.current) {
        sentRef.current = countRef.current;
        send({ t: 'tap', qIndex: q.index, count: countRef.current });
      }
    }, 250);
    return () => clearInterval(id);
  }, [q.index, send]);
  const tap = () => {
    if (state.paused) return;
    countRef.current++;
    setCount(countRef.current);
    navigator.vibrate?.(10);
  };
  return (
    <div className="flex flex-1 flex-col">
      <MiniHeader state={state} />
      <button
        onPointerDown={(e) => { e.preventDefault(); tap(); }}
        className="flex flex-1 select-none flex-col items-center justify-center rounded-3xl text-white shadow-2xl active:brightness-125"
        style={{ background: 'var(--fq-a1)', touchAction: 'manipulation' }}
      >
        <span className="font-display text-7xl tabular-nums">{count}</span>
        <span className="mt-2 font-display text-3xl">TAP! TAP! TAP!</span>
      </button>
    </div>
  );
}

/** Riflessi: rosso → verde. Il tempo viene misurato sul telefono dal momento in cui compare il verde */
function ReactionPad({ state, send }: { state: PlayerState; send: SendFn }) {
  const q = state.question!;
  const go = !!state.mini?.reactionGo;
  const res = state.mini?.reaction;
  const [greenAt, setGreenAt] = useState<number | null>(null);
  const [local, setLocal] = useState<{ ms: number | null; early: boolean } | null>(null);
  useEffect(() => { if (go && greenAt == null) setGreenAt(performance.now()); }, [go, greenAt]);
  const result = res ?? local;
  const tap = () => {
    if (result) return;
    const ms = go && greenAt != null ? Math.round(performance.now() - greenAt) : null;
    navigator.vibrate?.(30);
    setLocal({ ms, early: ms == null });
    send({ t: 'react', qIndex: q.index, reactionMs: ms });
  };
  const bg = result ? (result.early ? 'var(--fq-wrong)' : 'var(--fq-surface)') : go ? 'var(--fq-correct)' : '#7a1f24';
  return (
    <div className="flex flex-1 flex-col">
      <MiniHeader state={state} />
      <button
        onPointerDown={(e) => { e.preventDefault(); tap(); }}
        className="flex flex-1 select-none flex-col items-center justify-center rounded-3xl p-6 text-center text-white"
        style={{ background: bg, touchAction: 'manipulation' }}
      >
        {result ? (
          result.early ? (
            <><span className="font-display text-4xl">Troppo presto!</span><span className="mt-2">Squalificato per questo round</span></>
          ) : (
            <><span className="font-display text-6xl tabular-nums">{result.ms} ms</span><span className="mt-2 text-muted">Aspetta la rivelazione…</span></>
          )
        ) : go ? (
          <span className="font-display text-6xl">TOCCA ORA!</span>
        ) : (
          <><span className="font-display text-4xl">Aspetta il verde…</span><span className="mt-2 opacity-80">Se tocchi prima sei squalificato</span></>
        )}
      </button>
    </div>
  );
}

function RpsPad({ state, answered, onAnswer, error }: { state: PlayerState; answered: boolean; onAnswer: (v: string) => void; error: string }) {
  const alive = state.mini?.rpsAlive !== false;
  const mine = state.mini?.myMove;
  if (!alive) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <div className="font-display text-3xl">Sei stato eliminato</div>
        <p className="text-muted">Guarda chi resiste fino alla fine!</p>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col">
      <MiniHeader state={state} />
      {answered ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <div className="text-8xl">{mine ? RPS_EMOJI[mine] : '✓'}</div>
          <p className="font-display text-2xl">{mine ? RPS_LABEL[mine] : 'Mossa inviata'}</p>
          <p className="text-muted">Aspetta la mossa del banco…</p>
        </div>
      ) : (
        <div className="grid flex-1 grid-rows-3 gap-3">
          {(['R', 'P', 'S'] as RpsMove[]).map((m, i) => (
            <button
              key={m}
              onPointerDown={() => !state.paused && onAnswer(m)}
              className="flex items-center justify-center gap-4 rounded-2xl text-white shadow-lg active:scale-95"
              style={{ background: `var(--fq-a${i})` }}
            >
              <span className="text-6xl">{RPS_EMOJI[m]}</span>
              <span className="font-display text-3xl">{RPS_LABEL[m]}</span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="mt-3 rounded-lg bg-wrong/20 p-2 text-center text-sm text-wrong">{error}</p>}
    </div>
  );
}

/** scelta della squadra / del tavolo */
function TeamPicker({ state, send }: { state: PlayerState; send: ReturnType<typeof useGameSocket>['send'] }) {
  const [err, setErr] = useState('');
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center font-display text-2xl">Scegli la tua squadra</p>
      {state.settings.teamNames.map((n, i) => {
        const t = state.teams?.find((x) => x.index === i);
        return (
          <button key={i} className="flex items-center justify-between rounded-2xl p-4 text-lg font-bold text-white active:scale-95" style={{ background: `var(--fq-a${i % 6})` }}
            onClick={async () => { const r = await send({ t: 'team', team: i }); if (!r.ok) setErr(r.error ?? 'Errore'); }}>
            <span>{n}</span><span className="text-sm opacity-80">{t?.members ?? 0} giocatori</span>
          </button>
        );
      })}
      {err && <p className="rounded-lg bg-wrong/20 p-2 text-center text-sm text-wrong">{err}</p>}
    </div>
  );
}

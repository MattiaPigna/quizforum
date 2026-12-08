// Maxischermo (proiettore): quello che vede il pubblico.
import { useCallback, useState } from 'react';
import { useEffect, useRef } from 'react';
import type { HostState, ServerMessage } from '../../../shared/types';
import { RPS_EMOJI, RPS_LABEL } from '../../../shared/types';
import { useGameSocket } from '../../lib/socket';
import { getHostKey } from '../../lib/host';
import { answerColor, ANSWER_SHAPES } from '../../lib/theme';
import { Avatar, Qr, RankDelta, TimerBar, TimerNumber, TYPE_LABEL, wifiQrText } from '../../components/common';

export function ShowApp() {
  const [state, setState] = useState<HostState | null>(null);
  const key = getHostKey();
  const onMessage = useCallback((m: ServerMessage) => {
    if (m.t === 'host_state') setState(m.state);
  }, []);
  const { status } = useGameSocket(`role=show&key=${encodeURIComponent(key)}`, onMessage);

  if (status === 'unauthorized') {
    return <div className="flex h-full items-center justify-center text-2xl">Chiave regia non valida: apri il maxischermo dalla regia.</div>;
  }
  return (
    <div className="stage-bg relative flex h-full flex-col overflow-hidden" onDoubleClick={() => document.documentElement.requestFullscreen?.()}>
      {state ? <ShowStage s={state} /> : <div className="m-auto text-2xl text-muted">Connessione…</div>}
      {status !== 'open' && <div className="absolute right-4 top-4 rounded-lg bg-wrong px-3 py-1 text-sm font-bold">Riconnessione…</div>}
    </div>
  );
}

function ShowStage({ s }: { s: HostState }) {
  switch (s.phase) {
    case 'idle':
      return (
        <div className="m-auto text-center">
          <h1 className="anim-pop font-display text-[9vw] leading-none text-accent">{s.settings.eventName}</h1>
          <p className="mt-6 text-[2vw] text-muted">Si comincia tra poco…</p>
        </div>
      );
    case 'lobby':
      return <Lobby s={s} />;
    case 'intro':
      return s.question?.type === 'info' ? <InfoSlide s={s} /> : <Intro s={s} />;
    case 'question':
    case 'closed':
    case 'reveal': {
      const t = s.question?.type;
      const reveal = s.phase === 'reveal';
      if (t === 'tap') return <TapRace s={s} reveal={reveal} />;
      if (t === 'reaction') return <ReactionView s={s} reveal={reveal} />;
      if (t === 'rps') return <RpsView s={s} reveal={reveal} />;
      if (t === 'draw') return <DrawView s={s} />;
      return <QuestionView s={s} reveal={reveal} />;
    }
    case 'leaderboard':
      return <Leaderboard s={s} />;
    case 'final':
      return <Podium s={s} />;
  }
}

function JoinFooter({ s }: { s: HostState }) {
  return (
    <div className="absolute bottom-3 right-4 text-[1.1vw] text-muted">
      Entra: <b className="text-accent">{s.joinUrl.replace(/^https?:\/\//, '')}</b> · {s.onlineCount} online
    </div>
  );
}

function Lobby({ s }: { s: HostState }) {
  const wifi = s.settings.wifiSsid;
  return (
    <div className="grid h-full grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-[3vw] p-[3vw]">
      <div className="flex flex-col items-center justify-center gap-[2vw] rounded-3xl bg-surface p-[2vw] text-center">
        <h1 className="font-display text-[3.4vw] leading-tight text-accent">{s.settings.eventName}</h1>
        <div className="flex items-start justify-center gap-[2vw]">
          {wifi && (
            <div className="flex flex-col items-center gap-2">
              <span className="text-[1.3vw] font-bold">1. Collegati al Wi-Fi</span>
              <Qr text={wifiQrText(wifi, s.settings.wifiPassword)} size={180} />
              <span className="text-[1.1vw] text-muted">{wifi}</span>
            </div>
          )}
          <div className="flex flex-col items-center gap-2">
            <span className="text-[1.3vw] font-bold">{wifi ? '2. ' : ''}Inquadra per giocare</span>
            <Qr text={s.joinUrl} size={wifi ? 180 : 280} />
            <span className="text-[1.3vw] font-bold text-accent">{s.joinUrl.replace(/^https?:\/\//, '')}</span>
          </div>
        </div>
        <p className="text-[1.2vw] text-muted">Accedi con il tuo nickname e il tuo PIN personale</p>
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="mb-[1.5vw] flex items-baseline justify-between">
          <h2 className="font-display text-[3vw]">Giocatori</h2>
          <span className="font-display text-[4vw] text-accent tabular-nums">{s.playerCount}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-wrap content-start gap-[0.8vw] overflow-hidden">
          {s.leaderboard.map((p) => (
            <div key={p.id} className="anim-pop flex items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-4" style={{ opacity: p.online ? 1 : 0.4 }}>
              <Avatar name={p.nickname} color={p.color} size={36} />
              <span className="text-[1.3vw] font-bold">{p.nickname}</span>
            </div>
          ))}
          {s.playerCount > s.leaderboard.length && (
            <div className="flex items-center rounded-full bg-surface px-4 py-2 text-[1.3vw] text-muted">
              +{s.playerCount - s.leaderboard.length} altri
            </div>
          )}
          {s.playerCount === 0 && <p className="text-[1.6vw] text-muted">In attesa dei primi giocatori…</p>}
        </div>
      </div>
    </div>
  );
}

function Intro({ s }: { s: HostState }) {
  const q = s.question!;
  return (
    <div className="m-auto flex max-w-[80vw] flex-col items-center gap-[2vw] text-center">
      <div className="anim-up text-[2vw] text-muted">{q.index + 1} di {q.total}</div>
      <div className="anim-pop rounded-full bg-accent px-[2vw] py-[0.6vw] font-display text-[2vw]">{TYPE_LABEL[q.type]}</div>
      <h1 className="anim-up font-display text-[4.2vw] leading-tight" style={{ animationDelay: '.15s' }}>{q.text}</h1>
    </div>
  );
}

function QuestionView({ s, reveal = false }: { s: HostState; reveal?: boolean }) {
  const q = s.question!;
  const r = s.reveal;
  const maxDist = Math.max(1, ...(r?.distribution ?? [1]));
  const hasOptions = q.type === 'choice' || q.type === 'truefalse' || q.type === 'fastest';

  return (
    <div className="flex h-full flex-col gap-[1.5vw] p-[2.5vw]">
      <div className="flex items-start gap-[2vw]">
        <div className="flex-1">
          <div className="mb-[0.6vw] text-[1.3vw] text-muted">
            Domanda {q.index + 1}/{q.total} · {TYPE_LABEL[q.type]} · {q.points} punti
          </div>
          <h1 className="font-display text-[3.2vw] leading-tight">{q.text}</h1>
        </div>
        {s.phase === 'closed' && (
          <div className="anim-pop rounded-2xl bg-accent px-[1.5vw] py-[0.8vw] text-center font-display text-[1.8vw]">
            Risposte chiuse
            <div className="text-[1.1vw] opacity-70">{s.answeredCount} risposte</div>
          </div>
        )}
        {s.phase === 'question' && (
          <div className="flex flex-col items-center">
            <div className="flex h-[8vw] w-[8vw] items-center justify-center rounded-full bg-surface">
              <TimerNumber endsAt={s.endsAt} paused={s.paused} remainingMs={s.remainingMs} className="text-[4vw]" />
            </div>
            <div className="mt-2 text-[1.2vw] text-muted tabular-nums">{s.answeredCount}/{s.onlineCount} risposte</div>
          </div>
        )}
      </div>

      {s.phase === 'question' && <TimerBar endsAt={s.endsAt} paused={s.paused} remainingMs={s.remainingMs} total={q.timeLimit} />}

      <div className="flex min-h-0 flex-1 gap-[2vw]">
        {q.image && (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <img src={q.image} className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl" alt="" />
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col justify-center">
          {hasOptions && (
            <div className={`grid gap-[1.2vw] ${q.options.length > 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {q.options.map((opt, i) => {
                const isCorrect = reveal && r?.correct === i;
                const dim = reveal && !isCorrect;
                const count = r?.distribution[i] ?? 0;
                return (
                  <div
                    key={i}
                    className="relative flex items-center gap-[1vw] overflow-hidden rounded-2xl px-[1.5vw] py-[1.4vw] text-white shadow-xl transition-all duration-500"
                    style={{ background: answerColor(i), opacity: dim ? 0.3 : 1, transform: isCorrect ? 'scale(1.03)' : undefined }}
                  >
                    {reveal && (
                      <div className="absolute inset-y-0 left-0 bg-black/20 transition-[width] duration-700" style={{ width: `${(count / maxDist) * 100}%` }} />
                    )}
                    <span className="relative text-[2.4vw]">{ANSWER_SHAPES[i]}</span>
                    <span className="relative flex-1 text-[2.2vw] font-bold leading-tight">{opt}</span>
                    {reveal && <span className="relative font-display text-[2.2vw] tabular-nums">{count}</span>}
                    {isCorrect && <span className="relative text-[2.6vw]">✓</span>}
                  </div>
                );
              })}
            </div>
          )}

          {q.type === 'closest' && !reveal && (
            <p className="text-center text-[2.4vw] text-muted">
              {s.phase === 'closed' ? 'Chi si è avvicinato di più?' : 'Scrivi un numero sul telefono: vince chi si avvicina di più!'}
            </p>
          )}

          {q.type === 'buzzer' && !reveal && <BuzzQueue s={s} />}

          {reveal && r && (q.type === 'closest' || q.type === 'buzzer' || q.type === 'fastest') && (
            <div className="mt-[1.5vw] flex flex-col items-center gap-[1vw] text-center">
              {r.numericAnswer != null && q.type === 'closest' && (
                <div className="anim-pop font-display text-[5vw] text-accent">{r.numericAnswer}</div>
              )}
              {r.answerText && <div className="anim-pop font-display text-[3.5vw] text-accent">{r.answerText}</div>}
              {r.winners.length > 0 ? (
                r.winners.map((w, i) => (
                  <div key={w.id} className="anim-up flex items-center gap-[1vw] rounded-2xl bg-surface px-[2vw] py-[0.8vw] text-[2vw]" style={{ animationDelay: `${0.2 + i * 0.15}s` }}>
                    <span className="font-display">{['🥇', '🥈', '🥉'][i] ?? ''}</span>
                    <b>{w.nickname}</b>
                    {w.value && <span className="text-muted">{w.value}</span>}
                    <span className="font-display text-correct">+{w.points}</span>
                  </div>
                ))
              ) : (
                <p className="text-[2vw] text-muted">Nessun vincitore</p>
              )}
            </div>
          )}
        </div>
      </div>
      <JoinFooter s={s} />
    </div>
  );
}

function BuzzQueue({ s }: { s: HostState }) {
  if (!s.buzzQueue.length) {
    return <p className="pulse mx-auto rounded-full bg-wrong px-[3vw] py-[2vw] font-display text-[3vw] text-white">PREMI IL PULSANTE!</p>;
  }
  return (
    <div className="flex flex-col gap-[0.8vw]">
      {s.buzzQueue.slice(0, 6).map((b, i) => (
        <div
          key={b.id}
          className="anim-pop flex items-center gap-[1vw] rounded-2xl px-[1.5vw] py-[1vw] text-[2vw]"
          style={{
            background: b.status === 'current' ? 'var(--fq-accent)' : b.status === 'wrong' ? 'color-mix(in srgb, var(--fq-wrong) 40%, transparent)' : 'var(--fq-surface)',
            color: b.status === 'current' ? '#111' : undefined,
            textDecoration: b.status === 'wrong' ? 'line-through' : undefined,
          }}
        >
          <span className="font-display">{i + 1}</span>
          <Avatar name={b.nickname} color={b.color} size={44} />
          <b className="flex-1">{b.nickname}</b>
          <span className="tabular-nums opacity-70">{(b.ms / 1000).toFixed(2)} s</span>
        </div>
      ))}
    </div>
  );
}

function Leaderboard({ s }: { s: HostState }) {
  return (
    <div className="mx-auto flex h-full w-full max-w-[70vw] flex-col p-[2.5vw]">
      <h1 className="mb-[2vw] text-center font-display text-[3.5vw] text-accent">Classifica</h1>
      <div className="flex flex-col gap-[0.7vw]">
        {s.leaderboard.slice(0, 10).map((p, i) => (
          <div
            key={p.id}
            className="anim-up flex items-center gap-[1.2vw] rounded-2xl bg-surface px-[1.5vw] py-[0.7vw] text-[1.9vw]"
            style={{ animationDelay: `${i * 0.05}s`, outline: i === 0 ? '2px solid var(--fq-accent)' : undefined }}
          >
            <span className="w-[3vw] font-display tabular-nums">{p.rank}</span>
            <Avatar name={p.nickname} color={p.color} size={44} />
            <b className="flex-1 truncate">{p.nickname}</b>
            {p.streak > 1 && <span className="text-[1.4vw]">🔥{p.streak}</span>}
            <span className="w-[4vw] text-center text-[1.4vw]"><RankDelta rank={p.rank} prevRank={p.prevRank} /></span>
            <span className="w-[8vw] text-right font-display tabular-nums">{p.score}</span>
          </div>
        ))}
      </div>
      <JoinFooter s={s} />
    </div>
  );
}

function Podium({ s }: { s: HostState }) {
  const [first, second, third] = s.leaderboard;
  const step = (p: typeof first | undefined, place: number, height: string, delay: number) => (
    <div className="flex w-[18vw] flex-col items-center justify-end" style={{ animationDelay: `${delay}s` }}>
      {p && (
        <div className="anim-pop mb-[1vw] flex flex-col items-center gap-2 text-center" style={{ animationDelay: `${delay + 0.3}s` }}>
          <Avatar name={p.nickname} color={p.color} size={place === 1 ? 110 : 80} />
          <b className="text-[2vw]">{p.nickname}</b>
          <span className="font-display text-[1.8vw] text-accent">{p.score}</span>
        </div>
      )}
      <div
        className="anim-up flex w-full items-start justify-center rounded-t-2xl pt-[1vw] font-display text-[5vw]"
        style={{ height, background: place === 1 ? 'var(--fq-accent)' : 'var(--fq-surface)', color: place === 1 ? '#111' : undefined, animationDelay: `${delay}s` }}
      >
        {place}
      </div>
    </div>
  );
  return (
    <div className="flex h-full flex-col items-center p-[2.5vw]">
      <h1 className="anim-pop font-display text-[4vw] text-accent">Classifica finale</h1>
      <div className="flex flex-1 items-end gap-[1.5vw]">
        {step(second, 2, '22vh', 0.6)}
        {step(first, 1, '32vh', 1.2)}
        {step(third, 3, '15vh', 0)}
      </div>
    </div>
  );
}

// ---------------- slide e minigiochi ----------------

function InfoSlide({ s }: { s: HostState }) {
  const q = s.question!;
  return (
    <div className="m-auto flex max-w-[85vw] flex-col items-center gap-[2vw] p-[2vw] text-center">
      {q.image && <img src={q.image} className="anim-pop max-h-[45vh] rounded-3xl object-contain shadow-2xl" alt="" />}
      <h1 className="anim-pop font-display text-[6vw] leading-tight text-accent">{q.text}</h1>
      {q.subtitle && <p className="anim-up text-[2.6vw]" style={{ animationDelay: '.2s' }}>{q.subtitle}</p>}
    </div>
  );
}

function MiniTop({ s, extra }: { s: HostState; extra?: React.ReactNode }) {
  const q = s.question!;
  return (
    <div className="flex items-start gap-[2vw]">
      <div className="flex-1">
        <div className="mb-[0.6vw] text-[1.3vw] text-muted">{TYPE_LABEL[q.type]} · {q.points} punti</div>
        <h1 className="font-display text-[3vw] leading-tight">{q.text}</h1>
      </div>
      {extra}
      {s.phase === 'question' && q.type !== 'reaction' && (
        <div className="flex h-[7vw] w-[7vw] items-center justify-center rounded-full bg-surface">
          <TimerNumber endsAt={s.endsAt} paused={s.paused} remainingMs={s.remainingMs} className="text-[3.5vw]" />
        </div>
      )}
      {s.phase === 'closed' && <div className="rounded-2xl bg-accent px-[1.5vw] py-[0.8vw] font-display text-[1.8vw]">Tempo scaduto!</div>}
    </div>
  );
}

function Winners({ s }: { s: HostState }) {
  const w = s.reveal?.winners ?? [];
  if (!w.length) return <p className="text-center text-[2vw] text-muted">Nessun vincitore</p>;
  return (
    <div className="flex flex-col items-center gap-[1vw]">
      {w.slice(0, 10).map((x, i) => (
        <div key={x.id} className="anim-up flex items-center gap-[1vw] rounded-2xl bg-surface px-[2vw] py-[0.8vw] text-[2vw]" style={{ animationDelay: `${0.2 + i * 0.12}s` }}>
          <span className="font-display">{['🥇', '🥈', '🥉'][i] ?? '🏅'}</span>
          <b>{x.nickname}</b>
          {x.value && <span className="text-muted">{x.value}</span>}
          <span className="font-display text-correct">+{x.points}</span>
        </div>
      ))}
    </div>
  );
}

function TapRace({ s, reveal }: { s: HostState; reveal: boolean }) {
  const lanes = s.mini?.tap?.lanes ?? [];
  const max = Math.max(20, ...lanes.map((l) => l.count));
  return (
    <div className="flex h-full flex-col gap-[1.5vw] p-[2.5vw]">
      <MiniTop s={s} />
      {s.phase === 'question' && <TimerBar endsAt={s.endsAt} paused={s.paused} remainingMs={s.remainingMs} total={s.question!.timeLimit} />}
      {reveal ? (
        <div className="flex flex-1 items-center justify-center"><Winners s={s} /></div>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-[0.8vw]">
          {lanes.length === 0 && <p className="pulse mx-auto rounded-full bg-accent px-[3vw] py-[1.5vw] font-display text-[3vw]">TOCCATE IL TELEFONO!</p>}
          {lanes.map((l, i) => (
            <div key={l.id} className="relative h-[5.2vh] overflow-hidden rounded-full bg-surface">
              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out" style={{ width: `${Math.max(6, (l.count / max) * 100)}%`, background: l.color }} />
              <div className="relative flex h-full items-center gap-[1vw] px-[1.2vw] text-[1.6vw] font-bold text-white">
                <span className="font-display">{i + 1}</span>
                <span className="flex-1 truncate">{l.nickname}</span>
                <span className="font-display tabular-nums">{l.count}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <JoinFooter s={s} />
    </div>
  );
}

function ReactionView({ s, reveal }: { s: HostState; reveal: boolean }) {
  const go = !!s.mini?.reaction?.go;
  return (
    <div className="flex h-full flex-col gap-[1.5vw] p-[2.5vw]">
      <MiniTop s={s} />
      <div className="flex flex-1 items-center justify-center">
        {reveal ? (
          <Winners s={s} />
        ) : (
          <div
            className={`flex h-[45vh] w-[45vh] flex-col items-center justify-center rounded-full font-display text-white shadow-2xl transition-colors duration-75 ${go ? 'anim-pop' : ''}`}
            style={{ background: s.phase === 'closed' ? 'var(--fq-surface)' : go ? 'var(--fq-correct)' : '#7a1f24' }}
          >
            <span className="text-[4vw]">{s.phase === 'closed' ? 'Fine!' : go ? 'ORA!' : 'Aspettate…'}</span>
            <span className="text-[1.5vw] opacity-80">{s.mini?.reaction?.responded ?? 0} hanno toccato</span>
          </div>
        )}
      </div>
      <JoinFooter s={s} />
    </div>
  );
}

function RpsView({ s, reveal }: { s: HostState; reveal: boolean }) {
  const r = s.mini?.rps;
  const moves = ['R', 'P', 'S'] as const;
  return (
    <div className="flex h-full flex-col gap-[1.5vw] p-[2.5vw]">
      <MiniTop
        s={s}
        extra={r && <div className="text-right text-[1.6vw]"><div>Round <b>{r.round}/{r.rounds}</b></div><div className="text-muted">{r.alive} in gioco</div></div>}
      />
      {s.phase === 'question' && <TimerBar endsAt={s.endsAt} paused={s.paused} remainingMs={s.remainingMs} total={s.question!.timeLimit} />}
      <div className="flex flex-1 flex-col items-center justify-center gap-[2vw]">
        {reveal && r?.house ? (
          <>
            <div className="text-[1.8vw] text-muted">Il banco gioca…</div>
            <div className="anim-pop text-[11vw] leading-none">{RPS_EMOJI[r.house]}</div>
            <div className="font-display text-[3vw] text-accent">{RPS_LABEL[r.house]}</div>
            <div className="flex gap-[2vw]">
              {moves.map((m, i) => (
                <div key={m} className="rounded-2xl bg-surface px-[2vw] py-[1vw] text-center">
                  <div className="text-[3vw]">{RPS_EMOJI[m]}</div>
                  <div className="font-display text-[2vw] tabular-nums">{r.counts[i]}</div>
                </div>
              ))}
            </div>
            <div className="text-[2vw]">
              {r.eliminated > 0 ? <>Eliminati: <b className="text-wrong">{r.eliminated}</b> · </> : <>Nessun eliminato · </>}
              Rimasti: <b className="text-correct">{r.alive}</b>
            </div>
            {r.done && <Winners s={s} />}
          </>
        ) : (
          <>
            <div className="flex gap-[3vw] text-[8vw]">{moves.map((m) => <span key={m} className="anim-pop">{RPS_EMOJI[m]}</span>)}</div>
            <p className="text-[2.4vw]">{s.phase === 'closed' ? 'Mosse chiuse!' : 'Scegliete sul telefono!'}</p>
            <p className="text-[1.6vw] text-muted">{s.answeredCount}/{r?.alive ?? 0} hanno scelto</p>
          </>
        )}
      </div>
      <JoinFooter s={s} />
    </div>
  );
}

function DrawView({ s }: { s: HostState }) {
  const d = s.mini?.draw;
  const names = d?.names.length ? d.names : ['…'];
  const [i, setI] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (d?.winner) return;
    // i nomi scorrono sempre più lentamente
    let delay = 60;
    const tick = () => {
      setI((x) => x + 1);
      delay = Math.min(400, delay * 1.06);
      timer.current = window.setTimeout(tick, delay);
    };
    tick();
    return () => clearTimeout(timer.current);
  }, [d?.winner]);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[2vw] p-[2.5vw] text-center">
      <div className="text-[2vw] text-muted">{s.question!.text}</div>
      {d?.winner ? (
        <>
          <div className="anim-pop"><Avatar name={d.winner.nickname} color={d.winner.color} size={180} /></div>
          <div className="anim-pop font-display text-[6vw] text-accent">{d.winner.nickname}</div>
          {s.question!.points > 0 && <div className="font-display text-[2.4vw] text-correct">+{s.question!.points} punti</div>}
        </>
      ) : (
        <div className="rounded-3xl bg-surface px-[5vw] py-[3vw] font-display text-[5vw]">{names[i % names.length]}</div>
      )}
    </div>
  );
}

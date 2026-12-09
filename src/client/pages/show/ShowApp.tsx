// Maxischermo (proiettore): quello che vede il pubblico.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostState, ServerMessage } from '../../../shared/types';
import { RPS_EMOJI, RPS_LABEL, withUnit } from '../../../shared/types';
import { SlideCanvas, type SlideData } from '../../components/SlideCanvas';
import { PluginShow } from '../../components/MiniPlugins';
import { PLUGIN_TYPES, type PluginType } from '../../../shared/types';
import { useCountdown } from '../../lib/theme';
import { sfx, startMusic, stopMusic, setVolume, unlockAudio, audioBlocked } from '../../lib/sound';
import { serverNow } from '../../lib/socket';
import { useGameSocket } from '../../lib/socket';
import { getHostKey } from '../../lib/host';
import { answerColor, ANSWER_SHAPES } from '../../lib/theme';
import { setLook, useLook } from '../../lib/look';
import { ForumTopPills } from '../../components/SlideForum';
import { ForumIdle, ForumLobby, ForumGameCover, ForumLeaderboard, ForumPodium, ForumGameFrame, ForumWipe } from './ForumScreens';
import { Avatar, Qr, RankDelta, TimerBar, TimerNumber, typeLabel, wifiQrText } from '../../components/common';

export function ShowApp() {
  const [state, setState] = useState<HostState | null>(null);
  const key = getHostKey();
  const onMessage = useCallback((m: ServerMessage) => {
    if (m.t === 'host_state') setState(m.state);
  }, []);
  const { status } = useGameSocket(`role=show&key=${encodeURIComponent(key)}`, onMessage);
  useShowSounds(state);
  useEffect(() => setLook(state?.settings.graphicStyle), [state?.settings.graphicStyle]);
  const forum = useLook().startsWith('forum');
  const [needClick, setNeedClick] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => setNeedClick(audioBlocked()), 1000);
    return () => clearInterval(id);
  }, []);

  if (status === 'unauthorized') {
    return <div className="flex h-full items-center justify-center text-2xl">Chiave regia non valida: apri il maxischermo dalla regia.</div>;
  }
  return (
    <div className={`${forum ? '' : 'stage-bg '}relative flex h-full flex-col overflow-hidden`} style={forum ? { background: '#fbf8f3' } : undefined} onDoubleClick={() => document.documentElement.requestFullscreen?.()}>
      {state ? (forum ? <ForumStage s={state} /> : <ShowStage s={state} />) : <div className="m-auto text-2xl text-muted">Connessione…</div>}
      {state?.overlay && <OverlayView s={state} />}
      {status !== 'open' && <div className="absolute right-4 top-4 rounded-lg bg-wrong px-3 py-1 text-sm font-bold">Riconnessione…</div>}
      {needClick && state?.settings.soundEnabled && (
        <button className="absolute bottom-4 left-4 rounded-lg bg-accent px-3 py-1 text-sm font-bold" onClick={() => { unlockAudio(); setNeedClick(false); }}>
          🔊 Clicca per attivare l'audio
        </button>
      )}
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
      if (t && PLUGIN_TYPES.includes(t as PluginType)) return <PluginShow s={s} />;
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

/** stile Forum: schermate animate, minigiochi in cornice e tendina a ogni cambio di schermata */
function ForumStage({ s }: { s: HostState }) {
  const screen = ['idle', 'lobby', 'leaderboard', 'final'].includes(s.phase) ? s.phase : `q${s.question?.index ?? 0}`;
  const [wipe, setWipe] = useState<string | null>(null);
  const last = useRef(screen);
  useEffect(() => {
    if (screen === last.current) return;
    last.current = screen;
    setWipe(screen);
    const id = window.setTimeout(() => setWipe(null), 1000);
    return () => clearTimeout(id);
  }, [screen]);
  const t = s.question?.type;
  const isGame = !!t && (PLUGIN_TYPES.includes(t as PluginType) || ['tap', 'reaction', 'rps', 'draw'].includes(t));
  let body: React.ReactNode;
  if (s.phase === 'idle') body = <ForumIdle s={s} />;
  else if (s.phase === 'lobby') body = <ForumLobby s={s} />;
  else if (s.phase === 'leaderboard') body = <ForumLeaderboard s={s} />;
  else if (s.phase === 'final') body = <ForumPodium s={s} />;
  else if (s.phase === 'intro' && isGame) body = <ForumGameCover s={s} />;
  else if (isGame) body = <ForumGameFrame><ShowStage s={s} /></ForumGameFrame>;
  else body = <ShowStage s={s} />;
  return (
    <>
      {body}
      {wipe && <ForumWipe key={wipe} />}
    </>
  );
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
        {s.tunnel?.status === 'on' && <p className="text-[1vw] text-muted">Funziona con il Wi-Fi e con i giga del telefono</p>}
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
  const isAnswer = ['choice', 'truefalse', 'fastest', 'closest', 'buzzer'].includes(q.type);
  if (isAnswer) {
    // la domanda si legge, le risposte arrivano all'apertura
    return <SlideCanvas slide={q as SlideData} hideOptions className="h-full w-full" overlay={<SlideHud s={s} />} body={<span />} />;
  }
  return (
    <div className="m-auto flex max-w-[80vw] flex-col items-center gap-[2vw] text-center">
      <div className="anim-up text-[2vw] text-muted">{q.index + 1} di {q.total}</div>
      <div className="anim-pop rounded-full bg-accent px-[2vw] py-[0.6vw] font-display text-[2vw]">{typeLabel(q)}</div>
      <h1 className="anim-up font-display text-[4.2vw] leading-tight" style={{ animationDelay: '.15s' }}>{q.text}</h1>
    </div>
  );
}

function InfoSlide({ s }: { s: HostState }) {
  return <SlideCanvas slide={s.question! as SlideData} className="h-full w-full" />;
}

/** timer e contatori sovrapposti alla diapositiva (coordinate 1600x900) */
function SlideHud({ s }: { s: HostState }) {
  const q = s.question!;
  const ms = useCountdown(s.endsAt, s.paused, s.remainingMs);
  const total = q.timeLimit * 1000;
  if (useLook().startsWith('forum')) return <ForumHud s={s} ms={ms} total={total} />;
  return (
    <>
      <div className="absolute left-[24px] top-[14px] text-[22px] font-bold text-white/80" style={{ textShadow: '0 2px 4px rgba(0,0,0,.4)' }}>
        {q.index + 1}/{q.total} · {typeLabel(q)} · {q.points} punti
      </div>
      {s.phase === 'question' && !q.hideCountdown && (
        <>
          <div className="absolute right-[24px] top-[14px] flex h-[120px] w-[120px] flex-col items-center justify-center rounded-full bg-black/45 text-white">
            <span className="font-display text-[60px] leading-none tabular-nums" style={{ color: ms < 5000 ? '#ff5a5a' : '#fff' }}>
              {s.paused ? '⏸' : Math.ceil(ms / 1000)}
            </span>
          </div>
          <div className="absolute bottom-0 left-0 h-[10px] bg-[var(--fq-accent)] transition-[width] duration-100 ease-linear" style={{ width: `${Math.max(0, Math.min(100, (ms / total) * 100))}%`, background: ms < 5000 ? '#ff5a5a' : undefined }} />
        </>
      )}
      {(s.phase === 'question' || s.phase === 'closed') && (
        <div className="absolute right-[24px] top-[146px] rounded-full bg-black/45 px-4 py-1 text-[24px] font-bold text-white tabular-nums">
          {s.answeredCount}/{s.onlineCount}
        </div>
      )}
      {s.phase === 'closed' && (
        <div className="anim-pop absolute left-1/2 top-[232px] -translate-x-1/2 rounded-full bg-[var(--fq-accent)] px-8 py-2 font-display text-[34px] text-[#111] shadow-xl">
          Risposte chiuse
        </div>
      )}
      <div className="absolute bottom-[16px] right-[24px] text-[18px] text-white/70">
        Entra: <b>{s.joinUrl.replace(/^https?:\/\//, '')}</b> · {s.onlineCount} online
      </div>
    </>
  );
}

/** contatori in stile Forum: domanda n/totale nella pillola verde, tempo in quella arancione */
function ForumHud({ s, ms, total }: { s: HostState; ms: number; total: number }) {
  const q = s.question!;
  const timing = s.phase === 'question' && !q.hideCountdown;
  const dark = { color: '#03442c' };
  return (
    <>
      <ForumTopPills
        left={<span>Domanda {q.index + 1}/{q.total}</span>}
        right={timing ? <span className="tabular-nums" style={{ color: ms < 5000 ? '#d4141c' : undefined }}>⏱ {s.paused ? '⏸' : Math.ceil(ms / 1000)}</span> : s.phase === 'closed' ? <span style={{ fontSize: 32 }}>Chiuse</span> : <span style={{ fontSize: 34 }}>{q.points} punti</span>}
      />
      <div className="absolute left-[84px] top-[196px] w-[330px] text-center text-[20px] font-bold" style={dark}>{typeLabel(q)} · {q.points} punti</div>
      {(s.phase === 'question' || s.phase === 'closed') && (
        <div className="absolute left-[1194px] top-[196px] w-[316px] text-center text-[22px] font-bold tabular-nums" style={dark}>{s.answeredCount}/{s.onlineCount} hanno risposto</div>
      )}
      {timing && (
        <div className="absolute bottom-0 left-0 h-[10px] transition-[width] duration-100 ease-linear" style={{ width: `${Math.max(0, Math.min(100, (ms / total) * 100))}%`, background: ms < 5000 ? '#d4141c' : '#e75211' }} />
      )}
      <div className="absolute bottom-[16px] right-[24px] rounded-full bg-white/80 px-3 py-0.5 text-[18px]" style={dark}>
        Entra: <b>{s.joinUrl.replace(/^https?:\/\//, '')}</b> · {s.onlineCount} online
      </div>
    </>
  );
}

function QuestionView({ s, reveal = false }: { s: HostState; reveal?: boolean }) {
  const q = s.question!;
  const r = s.reveal;
  let body: React.ReactNode = undefined;
  if (q.type === 'buzzer' && !reveal) body = <div className="w-[900px]" style={{ zoom: 2.2 }}><BuzzQueue s={s} /></div>;
  if (q.type === 'closest' && !reveal) {
    body = (
      <div className="text-center font-display text-[56px] text-white" style={{ textShadow: '0 3px 8px rgba(0,0,0,.4)' }}>
        {s.phase === 'closed' ? 'Chi si è avvicinato di più?' : q.variant === 'year' ? 'Scrivi l\'anno sul telefono!' : q.variant === 'price' ? 'Scrivi il prezzo sul telefono!' : 'Scrivi un numero sul telefono!'}
        {s.phase !== 'closed' && q.noOver && <div className="mt-2 text-[36px] opacity-80">Attenzione: chi supera il valore giusto non vince!</div>}
      </div>
    );
  }
  if (reveal && r && (q.type === 'closest' || q.type === 'buzzer')) {
    body = (
      <div className="flex flex-col items-center gap-4">
        {q.type === 'closest' && r.numericAnswer != null && <div className="anim-pop font-display text-[110px] leading-none text-[var(--fq-accent)]">{q.variant === 'year' ? r.numericAnswer : withUnit(r.numericAnswer, q.unit)}</div>}
        {q.type === 'buzzer' && r.answerText && <div className="anim-pop font-display text-[80px] leading-none text-[var(--fq-accent)]">{r.answerText}</div>}
        <div style={{ zoom: 1.6 }}><Winners s={s} /></div>
      </div>
    );
  }
  const winnersOverlay = reveal && r && r.winners.length > 0 && (q.type === 'fastest' || ((q.type === 'choice' || q.type === 'truefalse') && r.winners.length)) ? (
    <div className="absolute bottom-[40px] left-[60px] flex gap-3">
      {r.winners.slice(0, 3).map((w, i) => (
        <div key={w.id} className="anim-up rounded-2xl bg-black/60 px-5 py-2 text-[28px] text-white" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
          {['🥇', '🥈', '🥉'][i]} <b>{w.nickname}</b> {w.value && <span className="opacity-70">{w.value}</span>} <span className="text-[#4dff5a]">+{w.points}</span>
        </div>
      ))}
    </div>
  ) : null;
  return (
    <SlideCanvas
      slide={q as SlideData}
      className="h-full w-full"
      reveal={reveal && r ? { correct: r.correct, distribution: r.distribution } : undefined}
      body={body}
      overlay={<><SlideHud s={s} />{winnersOverlay}{reveal && r?.credit && <div className="anim-up absolute bottom-[78px] right-[60px] max-w-[45%] rounded-lg bg-black/50 px-3 py-1 text-right text-[18px] text-white/80">{r.credit}</div>}</>}
    />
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

function TeamBoard({ s, big = false }: { s: HostState; big?: boolean }) {
  const teams = [...(s.teams ?? [])].sort((a, b) => a.rank - b.rank);
  const max = Math.max(1, ...teams.map((t) => t.score));
  return (
    <div className="flex flex-col gap-[0.8vw]">
      <h2 className="text-center font-display text-[2.2vw]">Squadre <span className="text-[1.2vw] text-muted">({s.settings.teamScoring === 'sum' ? 'somma' : 'media'} punti)</span></h2>
      {teams.map((t, i) => (
        <div key={t.index} className="anim-up relative overflow-hidden rounded-2xl bg-surface px-[1.2vw] py-[0.8vw]" style={{ animationDelay: `${i * 0.08}s` }}>
          <div className="absolute inset-y-0 left-0 opacity-30 transition-[width] duration-700" style={{ width: `${(t.score / max) * 100}%`, background: `var(--fq-a${t.index % 6})` }} />
          <div className="relative flex items-center gap-[1vw]" style={{ fontSize: big ? '2.2vw' : '1.7vw' }}>
            <span className="w-[2.5vw] font-display">{t.rank}</span>
            <b className="flex-1 truncate">{t.name}</b>
            <span className="text-[0.7em] text-muted">{t.members} gioc.</span>
            <span className="font-display tabular-nums">{t.score}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Leaderboard({ s }: { s: HostState }) {
  if (s.teams) {
    return (
      <div className="grid h-full w-full grid-cols-2 gap-[3vw] p-[2.5vw]">
        <div className="min-h-0"><LeaderboardList s={s} /></div>
        <div className="flex flex-col justify-center"><TeamBoard s={s} /></div>
        <JoinFooter s={s} />
      </div>
    );
  }
  return (
    <div className="mx-auto flex h-full w-full max-w-[70vw] flex-col p-[2.5vw]">
      <LeaderboardList s={s} />
      <JoinFooter s={s} />
    </div>
  );
}

function LeaderboardList({ s }: { s: HostState }) {
  return (
    <div className="flex flex-col">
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
    </div>
  );
}

function Podium({ s }: { s: HostState }) {
  const [first, second, third] = s.leaderboard;
  const bestTeam = s.teams ? [...s.teams].sort((a, b) => a.rank - b.rank)[0] : undefined;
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
      {bestTeam && <div className="anim-up mt-[0.5vw] rounded-full bg-surface px-[2vw] py-[0.4vw] text-[1.8vw]" style={{ animationDelay: '1.8s' }}>🏆 Squadra vincitrice: <b className="text-accent">{bestTeam.name}</b> · {bestTeam.score}</div>}
      <div className="flex flex-1 items-end gap-[1.5vw]">
        {step(second, 2, '22vh', 0.6)}
        {step(first, 1, '32vh', 1.2)}
        {step(third, 3, '15vh', 0)}
      </div>
    </div>
  );
}

// ---------------- slide e minigiochi ----------------

function MiniTop({ s, extra }: { s: HostState; extra?: React.ReactNode }) {
  const q = s.question!;
  return (
    <div className="flex items-start gap-[2vw]">
      <div className="flex-1">
        <div className="mb-[0.6vw] text-[1.3vw] text-muted">{typeLabel(q)} · {q.points} punti</div>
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
      {d?.labels && (d.labels.length > 1 || !d.winner) ? (
        <div className="flex flex-wrap justify-center gap-[1.2vw]">
          {d.labels.map((l, i) => (
            <div key={i} className="anim-pop rounded-3xl bg-surface px-[3vw] py-[1.5vw] font-display text-[4vw] text-accent" style={{ animationDelay: `${i * 0.25}s` }}>{l}</div>
          ))}
        </div>
      ) : d?.winner ? (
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

/** effetti sonori e musica in base a ciò che succede nel gioco */
function useShowSounds(s: HostState | null) {
  const prev = useRef<{ phase?: string; q?: number; buzz: number; players: number; sec?: number }>({ buzz: 0, players: 0 });
  const enabled = !!s?.settings.soundEnabled;
  const music = !!s?.settings.musicEnabled;
  useEffect(() => { if (s) setVolume(s.settings.volume / 100); }, [s?.settings.volume]);

  // eventi di fase
  useEffect(() => {
    if (!s) return;
    const p = prev.current;
    const qIdx = s.question?.index;
    const changed = p.phase !== s.phase || p.q !== qIdx;
    if (changed && enabled) {
      const t = s.question?.type;
      if (s.phase === 'intro') sfx.intro();
      else if (s.phase === 'question' && p.phase === 'intro') sfx.open();
      else if (s.phase === 'closed') sfx.gong();
      else if (s.phase === 'reveal') {
        sfx.reveal();
        if (t && ['choice', 'truefalse', 'fastest', 'closest'].includes(t)) setTimeout(() => sfx.correct(), 900);
      } else if (s.phase === 'leaderboard') sfx.swoosh();
      else if (s.phase === 'final') sfx.fanfare();
    }
    // buzzer premuto
    if (enabled && s.buzzQueue.length > p.buzz) sfx.buzz();
    // nuovo giocatore in sala
    if (enabled && s.phase === 'lobby' && s.playerCount > p.players) sfx.join();
    // musica d'attesa
    const wantMusic = music && (s.phase === 'lobby' || s.phase === 'leaderboard' || s.phase === 'idle');
    if (wantMusic) startMusic();
    else stopMusic();
    prev.current = { ...p, phase: s.phase, q: qIdx, buzz: s.buzzQueue.length, players: s.playerCount };
  }, [s, enabled, music]);

  // tic-tac del timer
  useEffect(() => {
    if (!s || !enabled || s.phase !== 'question' || !s.endsAt || s.paused || s.question?.hideCountdown) return;
    const id = window.setInterval(() => {
      const left = Math.ceil((s.endsAt! - serverNow()) / 1000);
      if (left === prev.current.sec || left <= 0) return;
      prev.current.sec = left;
      if (left <= 5) sfx.tickUrgent();
      else sfx.tick();
    }, 100);
    return () => clearInterval(id);
  }, [s?.phase, s?.endsAt, s?.paused, enabled]);

  useEffect(() => () => stopMusic(), []);
}

/** schermate sovrapposte comandate dalla regia: punteggi, griglia risposte, lucky winner */
function OverlayView({ s }: { s: HostState }) {
  const o = s.overlay!;
  return (
    <div className="anim-pop absolute inset-0 z-40 flex flex-col bg-[var(--fq-bg)]/95 backdrop-blur">
      {o.kind === 'scores' && <Leaderboard s={s} />}
      {o.kind === 'grid' && (
        <div className="flex h-full flex-col p-[2vw]">
          <h1 className="mb-[1.5vw] text-center font-display text-[3vw] text-accent">Le vostre risposte</h1>
          <div className="grid flex-1 content-start gap-[0.6vw]" style={{ gridTemplateColumns: `repeat(${o.cells.length > 60 ? 10 : o.cells.length > 24 ? 8 : 6}, minmax(0,1fr))` }}>
            {o.cells.map((c, i) => {
              const bg = { correct: 'var(--fq-correct)', wrong: 'var(--fq-wrong)', none: 'rgba(255,255,255,.08)', answered: 'var(--fq-a1)', waiting: 'rgba(255,255,255,.08)' }[c.status];
              return (
                <div key={i} className="truncate rounded-lg px-[0.6vw] py-[0.5vw] text-center font-bold text-white" style={{ background: bg, fontSize: o.cells.length > 60 ? '0.9vw' : '1.3vw' }}>
                  {c.status === 'correct' ? '✓ ' : c.status === 'wrong' ? '✗ ' : ''}{c.nickname}
                </div>
              );
            })}
          </div>
          {o.total > o.cells.length && <p className="mt-2 text-center text-muted">+{o.total - o.cells.length} altri</p>}
        </div>
      )}
      {o.kind === 'lucky' && <LuckyView o={o} />}
    </div>
  );
}

function LuckyView({ o }: { o: Extract<NonNullable<HostState['overlay']>, { kind: 'lucky' }> }) {
  const [spinning, setSpinning] = useState(true);
  const [i, setI] = useState(0);
  useEffect(() => {
    setSpinning(true);
    let delay = 50;
    let t: number;
    const tick = () => {
      setI((x) => x + 1);
      delay *= 1.12;
      if (delay > 420) { setSpinning(false); return; }
      t = window.setTimeout(tick, delay);
    };
    t = window.setTimeout(tick, delay);
    return () => clearTimeout(t);
  }, [o.winner?.nickname]);
  const names = o.names.length ? o.names : ['…'];
  return (
    <div className="m-auto flex flex-col items-center gap-[2vw] text-center">
      <div className="font-display text-[3vw] text-accent">🍀 Lucky winner</div>
      {spinning || !o.winner ? (
        <div className="rounded-3xl bg-surface px-[5vw] py-[3vw] font-display text-[5vw]">{names[i % names.length]}</div>
      ) : (
        <>
          <div className="anim-pop"><Avatar name={o.winner.nickname} color={o.winner.color} size={170} /></div>
          <div className="anim-pop font-display text-[6vw]">{o.winner.nickname}</div>
        </>
      )}
    </div>
  );
}

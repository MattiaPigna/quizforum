// Schermate dei Moduli Gioco: maxischermo (PluginShow) e telefono (PluginPad).
import { useEffect, useRef, useState } from 'react';
import type { HostState, PlayerState } from '../../shared/types';
import { TYPE_INFO } from '../../shared/types';
import { serverNow } from '../lib/socket';
import { useCountdown } from '../lib/theme';
import { Avatar } from './common';
import { lazy, Suspense } from 'react';
// il motore 3D si carica solo sul maxischermo, quando serve
const HorseRace3D = lazy(() => import('./three/HorseRace3D').then((x) => ({ default: x.HorseRace3D })));
import {
  SimonShow, MarblesShow, AuctionShow, CardsShow, DuelShow, RatingShow, ClockShow, WebsiteShow,
  SimonPad, MarblesPad, AuctionPad, CardsPad, DuelPad, RatingPad, ClockPad,
} from './MiniPlugins2';

type SendFn = (m: any) => Promise<{ ok: boolean; error?: string }>;

const ZONE_LABELS = ['A · Alto sinistra', 'B · Alto destra', 'C · Basso sinistra', 'D · Basso destra', 'E · Tiro fuori', 'F · Parato'];
const HORSE_COLORS = ['#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#8e4ec6', '#12a594'];
const WHEEL_COLORS = ['#e5484d', '#f5a524', '#30a46c', '#3e63dd', '#8e4ec6', '#d6409f', '#12a594', '#ff801f'];

/** ridisegna a ~30 fps (animazioni guidate dall'orologio del server) */
function useTicker(active: boolean) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => { setT((x) => x + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

// =====================================================================
// MAXISCHERMO
// =====================================================================

export function PluginShow({ s }: { s: HostState }) {
  const q = s.question!;
  const m = s.mini?.plugin ?? {};
  const ms = useCountdown(s.endsAt, s.paused, s.remainingMs);
  const reveal = s.phase === 'reveal';
  const header = (extra?: React.ReactNode) => (
    <div className="flex items-start gap-[2vw] p-[2vw] pb-0">
      <div className="flex-1">
        <div className="text-[1.3vw] text-muted">{TYPE_INFO[q.type].label}{q.points ? ` · ${q.points} punti` : ''}</div>
        <h1 className="font-display text-[2.8vw] leading-tight">{q.text}</h1>
      </div>
      {extra}
      {s.phase === 'question' && s.endsAt && !q.hideCountdown ? (
        <div className="flex h-[6.5vw] w-[6.5vw] items-center justify-center rounded-full bg-surface font-display text-[3.2vw] tabular-nums" style={{ color: ms < 5000 ? 'var(--fq-wrong)' : undefined }}>
          {s.paused ? '⏸' : Math.ceil(ms / 1000)}
        </div>
      ) : null}
      {s.phase === 'closed' && <div className="rounded-2xl bg-accent px-[1.5vw] py-[0.8vw] font-display text-[1.6vw]">Tempo scaduto!</div>}
    </div>
  );
  const winners = reveal && s.reveal?.winners.length ? (
    <div className="flex flex-wrap justify-center gap-[0.8vw]">
      {s.reveal.winners.slice(0, 8).map((w) => (
        <div key={w.id + (w.value ?? '')} className="anim-up rounded-xl bg-surface px-[1.2vw] py-[0.5vw] text-[1.4vw]">
          <b>{w.nickname}</b> {w.value && <span className="text-muted">{w.value}</span>} <span className={w.points >= 0 ? 'text-correct' : 'text-wrong'}>{w.points > 0 ? '+' : ''}{w.points}</span>
        </div>
      ))}
      {s.reveal.winners.length > 8 && <div className="px-2 py-1 text-[1.3vw] text-muted">+{s.reveal.winners.length - 8}</div>}
    </div>
  ) : null;

  switch (q.type) {
    case 'horse': return <HorseShow s={s} m={m} header={header} winners={winners} />;
    case 'penalty': return <PenaltyShow s={s} m={m} header={header} winners={winners} />;
    case 'cups': return <CupsShow s={s} m={m} header={header} winners={winners} />;
    case 'wheel': return <WheelShow m={m} header={header} winners={winners} />;
    case 'rope': return <RopeShow s={s} m={m} header={header} winners={winners} />;
    case 'chrono': return <ChronoShow s={s} m={m} header={header} />;
    case 'simon': return <SimonShow s={s} m={m} header={header} winners={winners} />;
    case 'marbles': return <MarblesShow s={s} m={m} header={header} winners={winners} />;
    case 'auction': return <AuctionShow s={s} m={m} header={header} />;
    case 'cards': return <CardsShow s={s} m={m} header={header} winners={winners} />;
    case 'duel': return <DuelShow s={s} m={m} header={header} winners={winners} />;
    case 'rating': return <RatingShow s={s} m={m} header={header} />;
    case 'clock': return <ClockShow m={m} />;
    case 'website': return <WebsiteShow m={m} />;
    default: return null;
  }
}

type ShowProps = { s: HostState; m: any; header: (extra?: React.ReactNode) => React.ReactNode; winners: React.ReactNode };

function HorseShow({ s, m, header, winners }: ShowProps) {
  const horses: { name: string; pos: number; place: number; backers: number }[] = m.horses ?? [];
  const order = [...horses.map((h, i) => ({ ...h, i }))].sort((a, b) => (a.place || 99) - (b.place || 99) || b.pos - a.pos);
  return (
    <div className="relative h-full overflow-hidden">
      <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center text-[2vw] text-muted">Caricamento pista…</div>}>
        <HorseRace3D horses={horses} stage={m.stage} />
      </Suspense>
      {/* sovrimpressioni */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent pb-[3vw]">
        {header(<div className="text-right text-[1.5vw] text-white drop-shadow">{s.answeredCount} hanno scelto</div>)}
      </div>
      <div className="pointer-events-none absolute left-[1.5vw] top-[9vw] flex w-[21vw] flex-col gap-[0.4vw]">
        {(m.stage === 'choose' ? horses.map((h, i) => ({ ...h, i })) : order).map((h) => (
          <div key={h.i} className="flex items-center gap-[0.6vw] rounded-xl bg-black/55 px-[0.8vw] py-[0.35vw] text-[1.25vw] font-bold text-white backdrop-blur transition-all">
            {m.stage !== 'choose' && <span className="w-[2.2vw] font-display text-accent">{h.place ? h.place + '°' : ''}</span>}
            <span className="flex h-[1.9vw] w-[1.9vw] items-center justify-center rounded-full font-display" style={{ background: HORSE_COLORS[h.i] }}>{h.i + 1}</span>
            <span className="flex-1 truncate">{h.name}</span>
            <span className="text-[1vw] opacity-75">{h.backers} 👥</span>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-[1.5vw] pt-[4vw] text-center">
        {m.stage === 'choose' && <p className="text-[2vw] font-bold text-white drop-shadow">Scegli il tuo cavallo vincente sul telefono!</p>}
        {m.stage === 'race' && <p className="pulse inline-block rounded-full bg-accent px-6 py-1 font-display text-[1.8vw]">Incoraggia il tuo cavallo! Tocca il telefono! 🐎</p>}
        {m.stage === 'done' && (
          <>
            <p className="anim-pop mb-2 font-display text-[3vw] text-accent drop-shadow">🏆 Vince {horses[m.winner]?.name}!</p>
            {winners}
          </>
        )}
      </div>
    </div>
  );
}

function PenaltyShow({ s, m, header, winners }: ShowProps) {
  const reveal = s.phase === 'reveal' && m.outcome != null;
  // posizioni della palla per zona (in % della porta)
  const ballPos = [[22, 25], [78, 25], [22, 72], [78, 72], [108, -18], [50, 55]][m.outcome ?? 5];
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw]">Tiro <b>{m.round}/{m.kicks}</b><div className="text-[1.3vw] text-muted">{s.answeredCount} previsioni</div></div>)}
      <div className="flex flex-1 items-center justify-center">
        <div className="relative h-[42vh] w-[56vw] rounded-t-md border-[1vw] border-b-0 border-white bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.08)_0_12px,transparent_12px_24px)]">
          {['A', 'B', 'C', 'D'].map((z, i) => (
            <div key={z} className="absolute flex h-1/2 w-1/2 items-center justify-center border border-white/15 font-display text-[4vw] text-white/25" style={{ left: i % 2 ? '50%' : 0, top: i < 2 ? 0 : '50%' }}>
              {z}
              {reveal && m.counts && <span className="absolute bottom-2 right-3 text-[1.6vw] text-white/80">{m.counts[i]}</span>}
            </div>
          ))}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[9vh] leading-none" style={{ transform: `translateX(-50%) ${reveal && m.outcome === 5 ? 'scale(1.15)' : ''}` }}>🧤</div>
          <div
            className="absolute text-[6vh] leading-none transition-all duration-700 ease-out"
            style={reveal ? { left: `${ballPos[0]}%`, top: `${ballPos[1]}%`, transform: 'translate(-50%,-50%)' } : { left: '50%', top: '135%', transform: 'translate(-50%,-50%)' }}
          >⚽</div>
          <div className="absolute -right-[9vw] top-0 text-center text-[1.4vw] text-muted">E · fuori{reveal && m.counts && <div className="font-display text-white">{m.counts[4]}</div>}</div>
          <div className="absolute -left-[9vw] top-0 text-center text-[1.4vw] text-muted">F · parato{reveal && m.counts && <div className="font-display text-white">{m.counts[5]}</div>}</div>
        </div>
      </div>
      <div className="min-h-[14vh] p-[1vw] text-center">
        {reveal ? (
          <>
            <div className="anim-pop font-display text-[4vw]" style={{ color: m.goal ? 'var(--fq-correct)' : 'var(--fq-wrong)' }}>{m.goal ? m.goalText : m.missText}</div>
            {winners}
          </>
        ) : (
          <p className="text-[1.8vw]">Dove andrà a finire la palla? Scegli A, B, C, D, E o F sul telefono!</p>
        )}
      </div>
    </div>
  );
}

function CupsShow({ s, m, header, winners }: ShowProps) {
  const n: number = m.cups ?? 3;
  const swaps: [number, number][] = m.swaps ?? [];
  const animating = m.stage === 'shuffle';
  useTicker(animating);
  // posizione (slot) di ogni coppetta, con interpolazione durante lo scambio in corso
  const slotOf = Array.from({ length: n }, (_, i) => i); // coppetta i -> slot
  let moving: { a: number; b: number; t: number } | null = null;
  const doneSwaps = m.stage === 'show' ? 0 : animating ? Math.min(swaps.length, Math.floor((serverNow() - m.stageAt) / m.swapMs)) : swaps.length;
  for (let k = 0; k < doneSwaps; k++) {
    const [a, b] = swaps[k];
    const ca = slotOf.indexOf(a);
    const cb = slotOf.indexOf(b);
    slotOf[ca] = b;
    slotOf[cb] = a;
  }
  if (animating && doneSwaps < swaps.length) {
    const t = ((serverNow() - m.stageAt) % m.swapMs) / m.swapMs;
    moving = { a: swaps[doneSwaps][0], b: swaps[doneSwaps][1], t };
  }
  const ballCup = m.stage === 'show' ? m.ball : null; // all'inizio la pallina è visibile
  const finalSlot = m.final;
  const x = (slot: number) => ((slot + 0.5) / n) * 100;
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw]">Round <b>{m.round}/{m.rounds}</b>{m.prize && <div className="text-[1.3vw] text-accent">🎁 {m.prize}</div>}</div>)}
      <div className="relative mx-[8vw] flex-1">
        <div className="absolute inset-x-0 bottom-[22%] h-[8%] rounded-full bg-black/30 blur-md" />
        {Array.from({ length: n }, (_, cup) => {
          let left = x(slotOf[cup]);
          let lift = 0;
          if (moving) {
            const from = slotOf[cup];
            if (from === moving.a || from === moving.b) {
              const to = from === moving.a ? moving.b : moving.a;
              const e = moving.t < 0.5 ? 2 * moving.t * moving.t : 1 - Math.pow(-2 * moving.t + 2, 2) / 2;
              left = x(from) + (x(to) - x(from)) * e;
              lift = Math.sin(moving.t * Math.PI) * (from === moving.a ? -8 : 8);
            }
          }
          const slot = slotOf[cup];
          const raised = (m.stage === 'show' && slot === m.ball) || (finalSlot != null && slot === finalSlot);
          return (
            <div key={cup} className="absolute bottom-[25%] -translate-x-1/2" style={{ left: `${left}%`, transform: `translate(-50%, ${lift}%)` }}>
              <div className="relative flex flex-col items-center">
                <div className="transition-transform duration-500" style={{ transform: raised ? 'translateY(-60%)' : undefined }}>
                  <div className="h-[22vh] w-[11vw] rounded-t-[40%] rounded-b-md bg-gradient-to-b from-[#ff5a5a] to-[#a3121a] shadow-2xl" style={{ clipPath: 'polygon(15% 0, 85% 0, 100% 100%, 0 100%)' }} />
                </div>
                {(ballCup === slot || (finalSlot != null && finalSlot === slot)) && <div className="absolute bottom-0 h-[5vh] w-[5vh] rounded-full bg-gradient-to-br from-white to-[#ddd] shadow" />}
                {m.stage === 'vote' || s.phase !== 'question' ? <div className="mt-2 font-display text-[3vw]">{slot + 1}</div> : <div className="mt-2 h-[4.5vw]" />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="min-h-[12vh] p-[1vw] text-center">
        {s.phase === 'reveal' ? winners : (
          <p className="text-[2vw]">
            {m.stage === 'show' ? 'La pallina è qui… ora guarda attentamente!' : m.stage === 'shuffle' ? 'Ora guarda attentamente…' : `Sotto quale coppetta si trova la pallina? (${s.answeredCount} risposte)`}
          </p>
        )}
      </div>
    </div>
  );
}

function WheelShow({ m, header, winners }: { m: any; header: ShowProps['header']; winners: React.ReactNode }) {
  const sections: string[] = m.sections ?? [];
  const n = Math.max(1, sections.length);
  const seg = 360 / n;
  const spinning = m.stage === 'spinning' || m.stage === 'stopping';
  useTicker(spinning);
  const SPEED = 0.6; // gradi al ms
  let angle = 0;
  if (m.stage === 'spinning') angle = (serverNow() - m.spinAt) * SPEED;
  if ((m.stage === 'stopping' || m.stage === 'done') && m.result != null) {
    const a0 = (m.stopAt - m.spinAt) * SPEED;
    const target = 360 - (m.result + 0.5) * seg;
    let final = a0 + 1080;
    final += ((target - final) % 360 + 360) % 360;
    const t = m.stage === 'done' ? 1 : Math.min(1, (serverNow() - m.stopAt) / 4000);
    const e = 1 - Math.pow(1 - t, 3);
    angle = a0 + (final - a0) * e;
  }
  const R = 100;
  return (
    <div className="flex h-full flex-col">
      {header()}
      <div className="flex flex-1 items-center justify-center gap-[4vw]">
        <div className="relative h-[66vh] w-[66vh]">
          <div className="absolute left-1/2 top-[-2.5vh] z-10 -translate-x-1/2 text-[6vh] leading-none drop-shadow-lg">🔻</div>
          <svg viewBox="-105 -105 210 210" className="h-full w-full drop-shadow-2xl" style={{ transform: `rotate(${angle}deg)` }}>
            {sections.map((label, i) => {
              const a1 = ((i * seg - 90) * Math.PI) / 180;
              const a2 = (((i + 1) * seg - 90) * Math.PI) / 180;
              const mid = ((i + 0.5) * seg - 90);
              const large = seg > 180 ? 1 : 0;
              return (
                <g key={i}>
                  <path d={`M0 0 L${R * Math.cos(a1)} ${R * Math.sin(a1)} A${R} ${R} 0 ${large} 1 ${R * Math.cos(a2)} ${R * Math.sin(a2)} Z`} fill={WHEEL_COLORS[i % WHEEL_COLORS.length]} stroke="#fff" strokeWidth="0.8" />
                  <text transform={`rotate(${mid}) translate(62 0)`} fill="#fff" fontSize={n > 16 ? 6 : n > 10 ? 8 : 11} fontWeight="800" textAnchor="middle" dominantBaseline="middle">{label.slice(0, 14)}</text>
                </g>
              );
            })}
            <circle r="14" fill="#fff" />
            <circle r="9" fill="var(--fq-accent)" />
          </svg>
        </div>
        <div className="w-[26vw] text-center">
          <div className="mb-2 text-[1.5vw] text-muted">{m.mode === 'player' ? 'Estrazione di un giocatore' : m.mode === 'prize' ? 'Premio per' : 'Punti bonus per'}</div>
          {m.mode !== 'player' && <div className="mb-4 font-display text-[2.4vw]">{(m.spinners ?? []).join(', ') || '—'}</div>}
          {m.stage === 'ready' && <p className="text-[1.8vw]">Pronti a girare la ruota!</p>}
          {m.stage === 'spinning' && <p className="pulse inline-block rounded-full bg-accent px-5 py-1 font-display text-[1.8vw]">{m.stopBy === 'player' ? 'Ferma la ruota dal telefono!' : 'La ruota gira…'}</p>}
          {m.stage === 'done' && m.result != null && (
            <>
              <div className="anim-pop font-display text-[4vw] text-accent">{sections[m.result]}</div>
              {winners}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function RopeShow({ s, m, header, winners }: ShowProps) {
  const pct = 50 - (m.pos / m.limit) * 50; // rosso a sinistra
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw]">Round <b>{m.round}/{m.rounds}</b><div className="text-[1.3vw]"><span style={{ color: '#ff5a5a' }}>{m.wins?.R ?? 0}</span> – <span style={{ color: '#5a8cff' }}>{m.wins?.B ?? 0}</span></div></div>)}
      <div className="flex flex-1 flex-col items-center justify-center gap-[3vh] px-[4vw]">
        <div className="flex w-full justify-between font-display text-[3vw]">
          <span style={{ color: '#ff5a5a' }}>ROSSI · {m.size?.R ?? 0}</span>
          <span style={{ color: '#5a8cff' }}>BLU · {m.size?.B ?? 0}</span>
        </div>
        <div className="relative h-[16vh] w-full">
          <div className="absolute inset-y-0 left-0 w-[12%] rounded-l-2xl bg-[#ff5a5a]/30" />
          <div className="absolute inset-y-0 right-0 w-[12%] rounded-r-2xl bg-[#5a8cff]/30" />
          <div className="absolute left-1/2 top-0 h-full w-[3px] -translate-x-1/2 bg-white/40" />
          <div className="absolute left-0 right-0 top-1/2 h-[2vh] -translate-y-1/2 rounded-full bg-[repeating-linear-gradient(60deg,#c49a5a_0_14px,#9a7038_14px_28px)] shadow-lg" />
          <div className="absolute top-1/2 h-[9vh] w-[2.2vw] -translate-x-1/2 -translate-y-1/2 rounded-md bg-accent shadow-xl transition-[left] duration-100" style={{ left: `${Math.max(12, Math.min(88, 12 + (pct / 100) * 76))}%` }} />
        </div>
        {s.phase === 'question' && <p className="pulse rounded-full bg-accent px-8 py-2 font-display text-[2.4vw]">TIRA! TIRA! TIRA!</p>}
        {(s.phase === 'closed' || s.phase === 'reveal') && m.winner && (
          <div className="anim-pop text-center font-display text-[3.4vw]" style={{ color: m.winner === 'R' ? '#ff5a5a' : m.winner === 'B' ? '#5a8cff' : undefined }}>
            {m.winner === 'draw' ? 'PAREGGIO!' : `La squadra ${m.winner === 'R' ? 'ROSSA' : 'BLU'} vince il Tiro alla Fune!`}
          </div>
        )}
        {s.phase === 'reveal' && winners && <div className="text-[1.4vw] text-muted">{s.reveal?.winners.length} giocatori vincono {s.question!.points} punti</div>}
      </div>
    </div>
  );
}

function ChronoShow({ s, m, header }: Omit<ShowProps, 'winners'>) {
  useTicker(s.phase === 'question');
  const now = serverNow();
  const before = now < m.startAt;
  const elapsed = now - m.startAt;
  const visible = elapsed < m.showFor;
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw] text-muted">{m.count} tempi registrati</div>)}
      <div className="flex flex-1 flex-col items-center justify-center gap-[2vh]">
        {s.phase === 'reveal' && m.results ? (
          <>
            <div className="font-display text-[2.6vw] text-accent">Stop al tempo! Ecco i risultati!</div>
            <div className="flex w-[60vw] flex-col gap-[0.6vh]">
              {m.results.map((r: any, i: number) => (
                <div key={i} className="anim-up flex items-center gap-4 rounded-xl bg-surface px-[1.5vw] py-[0.6vh] text-[1.7vw]" style={{ animationDelay: `${i * 0.08}s` }}>
                  <span className="w-[3vw] font-display">{i + 1}°</span>
                  <b className="flex-1">{r.name}</b>
                  <span className="tabular-nums">{(r.ms / 1000).toFixed(2)} s</span>
                  <span className="w-[9vw] text-right text-muted tabular-nums">±{(r.diff / 1000).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="text-[2.4vw]">Conta fino a <b className="text-accent">{m.target / 1000}</b> secondi e premi il pulsante!</div>
            <div className="flex h-[38vh] w-[38vh] items-center justify-center rounded-full border-[1vh] border-accent bg-surface font-display text-[9vh] tabular-nums">
              {s.phase !== 'question' ? 'STOP' : before ? Math.ceil((m.startAt - now) / 1000) : visible ? (elapsed / 1000).toFixed(1) : '? ? ?'}
            </div>
            <p className="text-[1.6vw] text-muted">{before ? 'Prepara il tuo orologio biologico!' : s.phase === 'question' ? 'Il cronometro corre… premi quando pensi sia il momento!' : 'Tempo scaduto!'}</p>
          </>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// TELEFONO
// =====================================================================

export function PluginPad({ state, send }: { state: PlayerState; send: SendFn }) {
  const q = state.question!;
  const m = state.mini?.plugin ?? {};
  const [error, setError] = useState('');
  const act = async (action: string, value?: unknown) => {
    setError('');
    navigator.vibrate?.(30);
    const r = await send({ t: 'mini', qIndex: q.index, action, value });
    if (!r.ok && r.error) setError(r.error);
  };
  const ms = useCountdown(state.endsAt, state.paused, state.remainingMs);
  const top = (
    <div className="mb-3 flex justify-between text-sm text-muted">
      <span>{TYPE_INFO[q.type].label}</span>
      {state.phase === 'question' && state.endsAt ? <span className="font-display text-lg text-white tabular-nums">{Math.ceil(ms / 1000)}s</span> : null}
    </div>
  );
  const err = error && <p className="mt-3 rounded-lg bg-wrong/20 p-2 text-center text-sm text-wrong">{error}</p>;
  const wait = (t: string, sub?: string) => (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
      <div className="font-display text-2xl">{t}</div>
      {sub && <p className="text-muted">{sub}</p>}
    </div>
  );

  let body: React.ReactNode = null;
  switch (q.type) {
    case 'horse':
      if (m.stage === 'choose') {
        body = (
          <div className="flex flex-1 flex-col gap-2">
            <p className="text-center font-display text-xl">Scegli il tuo cavallo vincente!</p>
            {(m.horses as string[]).map((h, i) => (
              <button key={i} onClick={() => act('pick', i)} className="flex items-center gap-3 rounded-2xl p-3 text-left text-lg font-bold text-white active:scale-95"
                style={{ background: HORSE_COLORS[i], outline: m.myPick === i ? '4px solid #fff' : undefined, opacity: m.myPick != null && m.myPick !== i ? 0.55 : 1 }}>
                <span className="font-display text-2xl">{i + 1}</span>{h}{m.myPick === i && <span className="ml-auto">✓</span>}
              </button>
            ))}
          </div>
        );
      } else if (m.stage === 'race' && m.myPick != null) {
        body = <TapButton label="INCORAGGIA!" sub={`Forza ${m.horses[m.myPick]}! 🐎`} color={HORSE_COLORS[m.myPick]} onCount={(c) => send({ t: 'mini', qIndex: q.index, action: 'cheer', value: c })} />;
      } else if (m.stage === 'race') {
        body = wait('La corsa è partita!', 'Non hai scelto un cavallo: guarda il maxischermo');
      } else {
        body = wait('Scelte chiuse', m.myPick != null ? `Hai scelto ${m.horses[m.myPick]}` : 'Non hai scelto un cavallo');
      }
      break;
    case 'penalty':
      body = state.phase === 'question' ? (
        <div className="flex flex-1 flex-col gap-3">
          <p className="text-center font-display text-xl">Dove andrà a finire la palla? <span className="text-muted">(tiro {m.round}/{m.kicks})</span></p>
          <div className="grid flex-1 grid-cols-2 gap-2">
            {ZONE_LABELS.map((l, i) => (
              <button key={i} onClick={() => act('pick', i)} className="rounded-2xl p-2 text-lg font-bold text-white active:scale-95"
                style={{ background: `var(--fq-a${i})`, outline: m.myPick === i ? '4px solid #fff' : undefined, opacity: m.myPick != null && m.myPick !== i ? 0.55 : 1 }}>
                {l}
              </button>
            ))}
          </div>
        </div>
      ) : wait('Previsioni chiuse', m.myPick != null ? `Hai scelto ${ZONE_LABELS[m.myPick]}` : 'Non hai scelto');
      break;
    case 'cups':
      if (!m.eligible) body = wait('Non partecipi a questo gioco', 'Giocano solo i primi in classifica');
      else if (state.phase === 'question' && m.stage === 'vote') {
        body = (
          <div className="flex flex-1 flex-col gap-3">
            <p className="text-center font-display text-xl">Sotto quale coppetta si trova la pallina?</p>
            <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(3, m.cups)}, 1fr)` }}>
              {Array.from({ length: m.cups }, (_, i) => (
                <button key={i} onClick={() => act('pick', i)} className="flex flex-col items-center justify-center rounded-2xl bg-[#c41d26] font-display text-4xl text-white active:scale-95"
                  style={{ outline: m.myPick === i ? '4px solid #fff' : undefined, opacity: m.myPick != null && m.myPick !== i ? 0.55 : 1 }}>
                  🥤<span>{i + 1}</span>
                </button>
              ))}
            </div>
          </div>
        );
      } else if (state.phase === 'question') body = wait('Guarda attentamente il maxischermo…', 'Segui la pallina!');
      else body = wait('Scelte chiuse', m.myPick != null ? `Hai scelto la coppetta ${m.myPick + 1}` : 'Non hai scelto');
      break;
    case 'wheel':
      if (m.stage === 'spinning' && m.canStop) {
        body = (
          <button onPointerDown={() => act('stop')} className="pulse flex flex-1 flex-col items-center justify-center rounded-3xl bg-wrong font-display text-5xl text-white active:scale-95">
            FERMA LA RUOTA!
          </button>
        );
      } else body = wait(m.isSpinner ? 'Tocca a te!' : 'Ruota della Fortuna', m.stage === 'ready' ? 'Il presentatore sta per girare la ruota' : 'Guarda il maxischermo…');
      break;
    case 'rope':
      if (!m.team) body = wait('Sei entrato dopo la formazione delle squadre', 'Guarda il maxischermo');
      else if (state.phase === 'question') {
        body = (
          <div className="flex flex-1 flex-col gap-3">
            <p className="text-center font-display text-xl" style={{ color: m.team === 'R' ? '#ff5a5a' : '#5a8cff' }}>Stai giocando per la squadra {m.team === 'R' ? 'ROSSA' : 'BLU'}</p>
            <div className="relative h-4 rounded-full bg-surface">
              <div className="absolute top-1/2 h-6 w-3 -translate-y-1/2 rounded bg-accent" style={{ left: `${50 - (m.pos / m.limit) * 50}%` }} />
            </div>
            <TapButton label="TIRA!" color={m.team === 'R' ? '#d92b33' : '#2b5fd9'} onCount={(c) => send({ t: 'mini', qIndex: q.index, action: 'pull', value: c })} />
          </div>
        );
      } else body = wait(m.winner === 'draw' ? 'Pareggio!' : m.winner ? `Vince la squadra ${m.winner === 'R' ? 'ROSSA' : 'BLU'}` : 'Fine!', `Eri nella squadra ${m.team === 'R' ? 'ROSSA' : 'BLU'}`);
      break;
    case 'chrono':
      body = <ChronoPad m={m} phase={state.phase} onStop={() => act('stop', serverNow())} />;
      break;
    case 'simon': body = <SimonPad state={state} m={m} act={act} />; break;
    case 'marbles': body = <MarblesPad state={state} m={m} act={act} />; break;
    case 'auction': body = <AuctionPad m={m} act={act} />; break;
    case 'cards': body = <CardsPad state={state} m={m} act={act} />; break;
    case 'duel': body = <DuelPad state={state} m={m} act={act} />; break;
    case 'rating': body = <RatingPad state={state} m={m} act={act} />; break;
    case 'clock': body = <ClockPad m={m} />; break;
    case 'website':
      body = wait('Guarda il maxischermo', 'Stiamo mostrando un sito web');
      break;
  }

  return (
    <div className="flex flex-1 flex-col">
      {top}
      {body}
      {err}
    </div>
  );
}

/** pulsante da toccare ripetutamente: invia il totale ogni 200 ms */
function TapButton({ label, sub, color, onCount }: { label: string; sub?: string; color: string; onCount: (c: number) => void }) {
  const [count, setCount] = useState(0);
  const ref = useRef(0);
  const sent = useRef(0);
  const cb = useRef(onCount);
  cb.current = onCount;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (ref.current !== sent.current) { sent.current = ref.current; cb.current(ref.current); }
    }, 200);
    return () => clearInterval(id);
  }, []);
  return (
    <button
      onPointerDown={(e) => { e.preventDefault(); ref.current++; setCount(ref.current); navigator.vibrate?.(8); }}
      className="flex flex-1 select-none flex-col items-center justify-center rounded-3xl text-white shadow-2xl active:brightness-125"
      style={{ background: color, touchAction: 'manipulation' }}
    >
      <span className="font-display text-6xl">{label}</span>
      {sub && <span className="mt-2 text-xl">{sub}</span>}
      <span className="mt-3 font-display text-3xl tabular-nums opacity-80">{count}</span>
    </button>
  );
}

function ChronoPad({ m, phase, onStop }: { m: any; phase: string; onStop: () => void }) {
  useTicker(phase === 'question' && m.myMs == null);
  const now = serverNow();
  if (m.myMs != null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <div className="text-5xl">⏲</div>
        <div className="font-display text-2xl">Il tuo tempo è registrato!</div>
        <p className="text-muted">{phase === 'reveal' ? `${(m.myMs / 1000).toFixed(2)} s${m.rank ? ` · ${m.rank}° posto` : ''}` : 'Aspetta i risultati…'}</p>
      </div>
    );
  }
  if (phase !== 'question') return <div className="m-auto font-display text-2xl">Tempo scaduto!</div>;
  const before = now < m.startAt;
  const elapsed = now - m.startAt;
  return (
    <button
      onPointerDown={() => !before && onStop()}
      className="flex flex-1 flex-col items-center justify-center rounded-3xl text-white"
      style={{ background: before ? 'var(--fq-surface)' : 'var(--fq-wrong)' }}
    >
      <span className="text-lg">Conta fino a {m.target / 1000} secondi</span>
      <span className="my-4 font-display text-7xl tabular-nums">
        {before ? Math.ceil((m.startAt - now) / 1000) : elapsed < m.showFor ? (elapsed / 1000).toFixed(1) : '???'}
      </span>
      <span className="font-display text-4xl">{before ? 'Preparati…' : 'STOP!'}</span>
    </button>
  );
}

export function pluginResultTitle(type: string, correct: boolean | null): string {
  if (correct === null) return type === 'wheel' ? 'Ruota della Fortuna' : 'Nessuna giocata';
  const t: Record<string, [string, string]> = {
    horse: ['Il tuo cavallo ha vinto!', 'Il tuo cavallo non ha vinto'],
    penalty: ['Hai indovinato!', 'Peccato!'],
    cups: ['Hai trovato la pallina!', 'La pallina non era lì'],
    wheel: ['Hai vinto!', 'Hai perso punti!'],
    rope: ['La tua squadra ha vinto!', 'La tua squadra ha perso'],
    chrono: ['Orologio perfetto!', 'Non abbastanza preciso'],
    simon: ['Sequenza giusta!', 'Spiacente, sei fuori dal gioco!'],
    marbles: ['Hai indovinato il cestello!', 'Peccato!'],
    auction: ['Aggiudicato a te!', 'Asta persa'],
    cards: ['Hai indovinato!', 'Spiacente, sei fuori dal gioco!'],
    duel: ['Sei ancora in piedi!', 'Sei stato battuto!'],
    rating: ['Ecco il tuo voto!', 'Peccato!'],
  };
  return (t[type] ?? ['Hai vinto!', 'Peccato!'])[correct ? 0 : 1];
}

export { Avatar };

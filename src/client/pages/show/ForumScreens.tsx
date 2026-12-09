// Schermate animate del maxischermo in stile Forum dei Giovani: attesa, lobby, copertina dei giochi,
// classifica, podio, cornice dei minigiochi e tendina di passaggio. Tutto in coordinate 1600x900.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HostState } from '../../../shared/types';
import { TYPE_INFO, RPS_EMOJI } from '../../../shared/types';
import { SlideFrame } from '../../components/SlideCanvas';
import { Avatar, Qr, typeLabel, wifiQrText } from '../../components/common';
import { FORUM, useLook } from '../../lib/look';
import { serverNow } from '../../lib/socket';

const C = FORUM;
const dark: React.CSSProperties = { fontFamily: C.font, color: C.greenText };

export const useXmas = () => useLook() === 'forum-natale';

function bgOf(kind: 'base' | 'classifica' | 'finale', xmas: boolean) {
  if (kind === 'classifica') return '/temi/classifica.jpg';
  if (kind === 'finale') return '/temi/finale.jpg';
  return xmas ? C.bg : C.bgYear;
}

/** neve (Natale) o coriandoli (resto dell'anno) che cadono piano */
export function Particles({ count = 26, confetti }: { count?: number; confetti?: boolean }) {
  const xmas = useXmas();
  const items = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 1600,
      dur: 7 + Math.random() * 8,
      delay: -Math.random() * 15,
      size: 10 + Math.random() * 16,
      sway: (Math.random() - 0.5) * 160,
      color: C.answers[i % 4],
      shape: i % 3,
    })),
    [count],
  );
  const snow = xmas && !confetti;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((p, i) => (
        <span
          key={i}
          className="absolute top-0"
          style={{
            left: p.left,
            animation: `fq-fall ${p.dur}s linear ${p.delay}s infinite`,
            ['--sway' as string]: `${p.sway}px`,
            ['--spin' as string]: snow ? '180deg' : `${p.shape === 0 ? 720 : 360}deg`,
            opacity: snow ? 0.75 : 0.85,
          } as React.CSSProperties}
        >
          {snow ? (
            <span style={{ fontSize: p.size + 6, color: '#8fcbea' }}>❄</span>
          ) : (
            <span className="block" style={{ width: p.shape === 1 ? p.size * 0.5 : p.size * 0.7, height: p.shape === 1 ? p.size * 0.5 : p.size * 0.35, background: p.color, borderRadius: p.shape === 1 ? '50%' : 2 }} />
          )}
        </span>
      ))}
    </div>
  );
}

/** sfondo del Forum a tutto schermo con le particelle */
export function ForumBackdrop({ kind = 'base', children, particles = true, confetti }: { kind?: 'base' | 'classifica' | 'finale'; children: React.ReactNode; particles?: boolean; confetti?: boolean }) {
  const xmas = useXmas();
  return (
    <SlideFrame className="h-full w-full">
      <div className="absolute inset-0 overflow-hidden" style={{ background: `center / cover no-repeat url("${bgOf(kind, xmas)}"), ${C.cream}` }}>
        {particles && <Particles confetti={confetti} count={confetti ? 60 : 26} />}
        {children}
      </div>
    </SlideFrame>
  );
}

/** titolo a pillola verde con il bordo arancione, lettere che entrano una alla volta */
export function TitlePill({ text, top = 196, size = 54, delay = 0 }: { text: string; top?: number; size?: number; delay?: number }) {
  return (
    <div className="absolute left-1/2 -translate-x-1/2" style={{ top }}>
      <div className="fq-pop whitespace-nowrap rounded-full border-[6px] px-12 py-2 text-white shadow-[0_8px_18px_rgba(0,0,0,.15)]"
        style={{ background: C.greenDark, borderColor: '#f65912', fontFamily: C.font, fontSize: size, animationDelay: `${delay}s` }}>
        {[...text].map((ch, i) => (
          <span key={i} className="fq-letter" style={{ animationDelay: `${delay + 0.2 + i * 0.04}s`, whiteSpace: 'pre' }}>{ch}</span>
        ))}
      </div>
    </div>
  );
}

/** numero che sale contando fino al valore */
export function CountUp({ value, ms = 1200, delay = 0 }: { value: number; ms?: number; delay?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + delay * 1000;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / ms));
      setV(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, delay]);
  return <>{v.toLocaleString('it-IT')}</>;
}

// ---------------- attesa ----------------

export function ForumIdle({ s }: { s: HostState }) {
  return (
    <ForumBackdrop>
      <div className="absolute inset-x-0 top-[300px] flex flex-col items-center gap-8 text-center">
        <div className="fq-drop" style={{ ...dark, fontSize: 104, lineHeight: 1 }}>{s.settings.eventName}</div>
        <div className="fq-float rounded-full border-[5px] px-10 py-3" style={{ borderColor: C.orange, background: C.cream, color: C.orange, fontFamily: C.font, fontSize: 40 }}>
          Si comincia tra poco…
        </div>
      </div>
    </ForumBackdrop>
  );
}

// ---------------- lobby ----------------

export function ForumLobby({ s }: { s: HostState }) {
  const wifi = s.settings.wifiSsid;
  const [bump, setBump] = useState(0);
  const prev = useRef(s.playerCount);
  useEffect(() => {
    if (s.playerCount !== prev.current) { prev.current = s.playerCount; setBump((b) => b + 1); }
  }, [s.playerCount]);
  return (
    <ForumBackdrop>
      {/* riquadro con i QR */}
      <div className="fq-rise absolute left-[79px] top-[205px] flex h-[560px] w-[600px] flex-col items-center justify-center gap-5 rounded-[50px] border-[6px] px-8 text-center shadow-[0_10px_30px_rgba(0,0,0,.10)]"
        style={{ borderColor: C.green, background: C.cream }}>
        <div style={{ ...dark, fontSize: 44, lineHeight: 1.05 }}>{s.settings.eventName}</div>
        <div className="flex items-start justify-center gap-6">
          {wifi && (
            <div className="flex flex-col items-center gap-2">
              <span style={{ ...dark, fontSize: 24 }}>1. Collegati al Wi-Fi</span>
              <div className="rounded-2xl bg-white p-2"><Qr text={wifiQrText(wifi, s.settings.wifiPassword)} size={190} /></div>
              <span style={{ fontFamily: C.fontBody, color: C.text, fontSize: 20 }}>{wifi}</span>
            </div>
          )}
          <div className="flex flex-col items-center gap-2">
            <span style={{ ...dark, fontSize: 24 }}>{wifi ? '2. ' : ''}Inquadra per giocare</span>
            <div className="fq-ring rounded-2xl bg-white p-2"><Qr text={s.joinUrl} size={wifi ? 190 : 300} /></div>
          </div>
        </div>
        <div className="rounded-full px-5 py-1" style={{ background: C.greenDark, color: '#fff', fontFamily: C.font, fontSize: 26 }}>{s.joinUrl.replace(/^https?:\/\//, '')}</div>
        <div style={{ fontFamily: C.fontBody, color: C.text, fontSize: 20 }}>Accedi con il tuo nickname e il tuo PIN personale</div>
      </div>

      {/* giocatori */}
      <div className="absolute left-[720px] right-[81px] top-[205px] flex h-[560px] flex-col">
        <div className="mb-4 flex items-center gap-5">
          <span style={{ ...dark, fontSize: 52 }}>Giocatori</span>
          <span key={bump} className="fq-bump flex h-[84px] min-w-[84px] items-center justify-center rounded-full border-[5px] px-4 tabular-nums"
            style={{ borderColor: '#f65912', background: C.greenDark, color: '#fff', fontFamily: C.font, fontSize: 46 }}>
            {s.playerCount}
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-wrap content-start gap-3 overflow-hidden">
          {s.leaderboard.map((p, i) => (
            <div key={p.id} className="fq-pop flex items-center gap-2 rounded-full border-[4px] py-1 pl-1 pr-5 shadow-sm"
              style={{ borderColor: C.answers[i % 4], background: C.cream, opacity: p.online ? 1 : 0.45 }}>
              <Avatar name={p.nickname} color={p.color} size={44} />
              <span style={{ ...dark, color: C.text, fontSize: 26 }}>{p.nickname}</span>
            </div>
          ))}
          {s.playerCount > s.leaderboard.length && (
            <div className="flex items-center rounded-full px-5 py-2" style={{ ...dark, fontSize: 24, background: '#ffffffaa' }}>+{s.playerCount - s.leaderboard.length} altri</div>
          )}
          {s.playerCount === 0 && (
            <div className="fq-float mt-10 w-full text-center" style={{ fontFamily: C.fontBody, color: C.text, fontSize: 34 }}>In attesa dei primi giocatori… 📱</div>
          )}
        </div>
      </div>
    </ForumBackdrop>
  );
}

// ---------------- copertina dei giochi ----------------

const GAME_EMOJI: Record<string, string> = {
  tap: '👆', reaction: '⚡', rps: `${RPS_EMOJI.R}${RPS_EMOJI.P}${RPS_EMOJI.S}`, draw: '🎁', horse: '🐎', penalty: '⚽', cups: '🥤', wheel: '🎡',
  rope: '🪢', chrono: '⏱️', simon: '🧠', marbles: '🔮', auction: '🔨', cards: '🃏', duel: '🤠', rating: '⭐', clock: '⏰',
  website: '🌐', spot: '🔍', mappin: '📍',
};

export function ForumGameCover({ s }: { s: HostState }) {
  const q = s.question!;
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(id);
  }, []);
  const left = s.introEndsAt ? Math.ceil((s.introEndsAt - now) / 1000) : 0;
  const help = TYPE_INFO[q.type]?.help ?? '';
  return (
    <ForumBackdrop>
      <TitlePill text={typeLabel(q)} top={200} size={50} />
      <div className="absolute inset-x-[140px] top-[300px] flex items-center gap-10">
        <div className="fq-drop shrink-0 text-center" style={{ fontSize: 200, lineHeight: 1, animationDelay: '.15s', filter: 'drop-shadow(0 12px 14px rgba(0,0,0,.18))' }}>
          <span className="fq-float inline-block" style={{ animationDelay: '1.1s' }}>{GAME_EMOJI[q.type] ?? '🎮'}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="fq-rise" style={{ ...dark, fontSize: q.text.length > 60 ? 50 : 62, lineHeight: 1.1, animationDelay: '.5s' }}>{q.text}</div>
          {help && (
            <div className="fq-rise rounded-[30px] border-[4px] px-6 py-3" style={{ borderColor: C.blue, background: '#ffffffcc', fontFamily: C.fontBody, color: C.text, fontSize: 30, lineHeight: 1.25, animationDelay: '.8s' }}>
              {help}
            </div>
          )}
          <div className="fq-rise flex items-center gap-3" style={{ animationDelay: '1s' }}>
            <span className="rounded-full px-5 py-1 text-white" style={{ background: C.orange, fontFamily: C.font, fontSize: 28 }}>{q.points} punti</span>
            <span style={{ ...dark, fontSize: 26 }}>Gioco {q.index + 1} di {q.total}</span>
          </div>
        </div>
      </div>
      {/* conto alla rovescia */}
      {left > 0 && left <= 3 && (
        <div key={left} className="absolute bottom-[120px] right-[150px] flex h-[170px] w-[170px] items-center justify-center rounded-full border-[8px] text-white"
          style={{ background: C.greenDark, borderColor: '#f65912', fontFamily: C.font, fontSize: 110, animation: 'fq-count 1s ease both' }}>
          {left}
        </div>
      )}
      {s.introEndsAt && left <= 0 && (
        <div className="fq-pop absolute bottom-[130px] right-[120px] rounded-full border-[8px] px-10 py-3 text-white" style={{ background: C.orange, borderColor: C.cream, fontFamily: C.font, fontSize: 90 }}>VIA!</div>
      )}
    </ForumBackdrop>
  );
}

// ---------------- classifica ----------------

const MEDAL = ['#f2b400', '#b9c2cc', '#d08a4e'];

function RankRow({ i, rank, name, color, score, delta, streak, n, extra }: {
  i: number; rank: number; name: string; color?: string; score: number; delta: number; streak?: number; n: number; extra?: string;
}) {
  // entrano dal basso: prima gli ultimi, il primo per ultimo
  const delay = 0.25 + (n - 1 - i) * 0.18;
  const top3 = rank <= 3;
  return (
    <div className="relative flex items-center gap-4 rounded-full border-[5px] pl-2 pr-6"
      style={{
        height: 58, borderColor: top3 ? MEDAL[rank - 1] : C.answers[i % 4], background: C.cream,
        animation: `fq-rise .6s cubic-bezier(.2, .9, .3, 1) ${delay}s both${rank === 1 ? `, fq-glow 1.6s ease-in-out ${delay + 0.8}s infinite` : ''}`,
      }}>
      <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full text-white" style={{ background: top3 ? MEDAL[rank - 1] : C.greenDark, fontFamily: C.font, fontSize: 24 }}>{rank}</span>
      {color && <Avatar name={name} color={color} size={40} />}
      <b className="min-w-0 flex-1 truncate" style={{ ...dark, color: C.text, fontSize: 30 }}>{name}</b>
      {extra && <span style={{ fontFamily: C.fontBody, color: C.text, fontSize: 18, opacity: 0.7 }}>{extra}</span>}
      {!!streak && streak > 1 && <span style={{ fontSize: 24 }}>🔥{streak}</span>}
      {delta !== 0 && (
        <span className="fq-pop rounded-full px-2 text-white" style={{ background: delta > 0 ? C.green : C.orange, fontFamily: C.font, fontSize: 18, animationDelay: `${delay + 0.6}s` }}>
          {delta > 0 ? `▲${delta}` : `▼${-delta}`}
        </span>
      )}
      <span className="w-[150px] text-right tabular-nums" style={{ ...dark, fontSize: 34 }}><CountUp value={score} delay={delay + 0.2} /></span>
      {rank === 1 && <span className="fq-crown absolute -left-3 -top-8 text-[44px]" style={{ animationDelay: `${delay + 0.5}s` }}>👑</span>}
    </div>
  );
}

export function ForumLeaderboard({ s }: { s: HostState }) {
  const rows = s.leaderboard.slice(0, 10);
  const teams = s.teams ? [...s.teams].sort((a, b) => a.rank - b.rank) : undefined;
  return (
    <ForumBackdrop kind="classifica" confetti particles={false}>
      <TitlePill text="Classifica" top={150} size={50} />
      <div className={`absolute top-[245px] flex gap-8 ${teams ? 'left-[300px] right-[300px]' : 'left-[400px] right-[400px]'}`}>
        <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
          {rows.map((p, i) => (
            <RankRow key={p.id} i={i} n={rows.length} rank={p.rank} name={p.nickname} color={p.color} score={p.score} delta={p.prevRank ? p.prevRank - p.rank : 0} streak={p.streak} />
          ))}
          {!rows.length && <div className="text-center" style={{ ...dark, fontSize: 34 }}>Ancora nessun giocatore</div>}
        </div>
        {teams && (
          <div className="flex w-[420px] flex-col gap-[8px]">
            <div className="text-center" style={{ ...dark, fontSize: 30 }}>Squadre</div>
            {teams.map((t, i) => (
              <RankRow key={t.index} i={i} n={teams.length} rank={t.rank} name={t.name} score={t.score} delta={0} extra={`${t.members} gioc.`} />
            ))}
          </div>
        )}
      </div>
    </ForumBackdrop>
  );
}

// ---------------- podio ----------------

export function ForumPodium({ s }: { s: HostState }) {
  const [first, second, third] = s.leaderboard;
  const bestTeam = s.teams ? [...s.teams].sort((a, b) => a.rank - b.rank)[0] : undefined;
  const col = (p: typeof first | undefined, place: 1 | 2 | 3, height: number, delay: number, color: string) => (
    <div className="flex w-[300px] flex-col items-center justify-end">
      {p && (
        <div className="fq-drop mb-3 flex flex-col items-center gap-1 text-center" style={{ animationDelay: `${delay + 0.7}s` }}>
          {place === 1 && <span className="fq-crown text-[56px] leading-none" style={{ animationDelay: `${delay + 1.4}s` }}>👑</span>}
          <Avatar name={p.nickname} color={p.color} size={place === 1 ? 100 : 80} />
          <b className="max-w-[300px] truncate" style={{ ...dark, color: C.text, fontSize: place === 1 ? 42 : 34 }}>{p.nickname}</b>
          <span className="rounded-full px-4 text-white tabular-nums" style={{ background: color, fontFamily: C.font, fontSize: 30 }}><CountUp value={p.score} delay={delay + 0.9} /></span>
        </div>
      )}
      <div className="fq-grow flex w-full items-start justify-center rounded-t-[30px] border-[6px] border-b-0 pt-3 text-white shadow-[0_-6px_18px_rgba(0,0,0,.10)]"
        style={{ height, background: color, borderColor: C.cream, fontFamily: C.font, fontSize: 80, lineHeight: 1, animationDelay: `${delay}s` }}>
        {place}
      </div>
    </div>
  );
  return (
    <ForumBackdrop kind="finale" confetti>
      <TitlePill text="Classifica finale" top={150} size={50} />
      {bestTeam && (
        <div className="fq-pop absolute left-1/2 top-[250px] -translate-x-1/2 whitespace-nowrap rounded-full border-[4px] px-8 py-1" style={{ borderColor: C.orange, background: C.cream, ...dark, fontSize: 28, animationDelay: '3s' }}>
          🏆 Squadra vincitrice: {bestTeam.name} · {bestTeam.score}
        </div>
      )}
      <div className="absolute bottom-[96px] left-1/2 flex -translate-x-1/2 items-end gap-6">
        {col(second, 2, 160, 0.8, C.green)}
        {col(first, 1, 220, 1.6, C.orange)}
        {col(third, 3, 130, 0, C.blue)}
      </div>
    </ForumBackdrop>
  );
}

// ---------------- minigiochi e passaggi ----------------

/** i minigiochi restano nel loro schermo scuro, dentro una cornice con lo sfondo del Forum */
export function ForumGameFrame({ children }: { children: React.ReactNode }) {
  const xmas = useXmas();
  return (
    <div className="absolute inset-0" style={{ background: `center / cover no-repeat url("${xmas ? C.bg : C.bgYear}"), ${C.cream}` }}>
      <div className="stage-bg absolute inset-[1.2vw] flex flex-col overflow-hidden rounded-[2vw] border-[0.35vw] shadow-[0_1vw_2vw_rgba(0,0,0,.25)]" style={{ borderColor: C.green }}>
        {children}
      </div>
    </div>
  );
}

/** tendina con le onde colorate che attraversa lo schermo quando si cambia schermata */
export function ForumWipe() {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {[C.orange, C.green, C.yellow, C.blue].map((c, i) => (
        <div key={i} className="absolute w-[140%]"
          style={{ left: '-20%', top: `${i * 25}%`, height: '26%', background: c, animation: `fq-wipe .9s cubic-bezier(.6, 0, .3, 1) ${i * 0.06}s both` }} />
      ))}
    </div>
  );
}

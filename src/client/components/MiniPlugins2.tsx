// Schermate dei Moduli Gioco (seconda parte): Simon, Lucky Marbles, Asta, Card Game, Duello,
// Valutazione Performance, Orologio, Sito Web.
import { useEffect, useRef, useState } from 'react';
import type { HostState, PlayerState } from '../../shared/types';
import { serverNow } from '../lib/socket';

const LIGHT_COLORS = ['#e5484d', '#30a46c', '#3e63dd', '#f5a524', '#8e4ec6', '#12a594'];
const LETTERS = 'ABCDEFG';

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

type Header = (extra?: React.ReactNode) => React.ReactNode;
type ShowProps = { s: HostState; m: any; header: Header; winners: React.ReactNode };

// ---------------- carte ----------------

const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT = ['♥', '♦', '♣', '♠'];

export function PlayingCard({ card, size = 1, hidden }: { card?: { rank: number; suit: number }; size?: number; hidden?: boolean }) {
  const w = 12 * size;
  if (!card || hidden) {
    return <div className="rounded-[1vw] border-4 border-white bg-[repeating-linear-gradient(45deg,#2b4fa8_0_10px,#1d3a85_10px_20px)] shadow-2xl" style={{ width: `${w}vw`, height: `${w * 1.45}vw` }} />;
  }
  const red = card.suit < 2;
  return (
    <div className="anim-pop relative rounded-[1vw] bg-white shadow-2xl" style={{ width: `${w}vw`, height: `${w * 1.45}vw`, color: red ? '#d11' : '#111' }}>
      <div className="absolute left-[8%] top-[4%] text-center font-display leading-none" style={{ fontSize: `${2.6 * size}vw` }}>{RANK[card.rank]}<div>{SUIT[card.suit]}</div></div>
      <div className="absolute inset-0 flex items-center justify-center" style={{ fontSize: `${6 * size}vw` }}>{SUIT[card.suit]}</div>
    </div>
  );
}

// =====================================================================
// MAXISCHERMO
// =====================================================================

export function SimonShow({ s, m, header, winners }: ShowProps) {
  const showing = m.stage === 'show' && s.phase === 'question';
  useTicker(showing);
  let lit = -1;
  if (showing && m.seq) {
    const t = serverNow() - m.stageAt;
    const i = Math.floor(t / m.lightMs);
    if (t >= 0 && i < m.seq.length && t % m.lightMs < m.lightMs * 0.7) lit = m.seq[i];
  }
  const reveal = s.phase === 'reveal';
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw]">Round <b>{m.round}</b> · sequenza di {m.len}<div className="text-[1.3vw] text-muted">{m.alive} in gioco</div></div>)}
      <div className="flex flex-1 items-center justify-center gap-[2vw]">
        {Array.from({ length: m.lights }, (_, i) => (
          <div
            key={i}
            className="flex items-center justify-center rounded-full font-display text-white transition-all duration-100"
            style={{
              width: '13vw', height: '13vw', fontSize: '5vw', background: LIGHT_COLORS[i],
              opacity: lit === i ? 1 : 0.28, transform: lit === i ? 'scale(1.12)' : undefined,
              boxShadow: lit === i ? `0 0 5vw ${LIGHT_COLORS[i]}` : undefined,
            }}
          >
            {m.letters ? LETTERS[i] : ''}
          </div>
        ))}
      </div>
      <div className="min-h-[16vh] p-[1vw] text-center text-[2vw]">
        {showing && 'Osserva attentamente e ricorda la sequenza!'}
        {m.stage === 'input' && s.phase === 'question' && `Inserisci la sequenza sul telefono! (${m.received}/${m.alive})`}
        {s.phase === 'closed' && 'Le vostre risposte saranno controllate…'}
        {reveal && (
          <>
            <div className="mb-2 font-display text-[2.6vw] tracking-[0.3em] text-accent">{(m.seq ?? []).map((x: number) => LETTERS[x]).join(' ')}</div>
            <div>Eliminati: <b className="text-wrong">{m.eliminated}</b> · In gioco: <b className="text-correct">{m.alive}</b></div>
            {m.done && (m.alive === 0 ? <div className="font-display text-[2.6vw] text-wrong">Tutti eliminati! GAME OVER!</div> : winners)}
          </>
        )}
      </div>
    </div>
  );
}

export function MarblesShow({ s, m, header, winners }: ShowProps) {
  const points: number[] = m.points ?? [];
  const n = points.length;
  const rows: number = m.rows ?? 10;
  const [startAt, setStartAt] = useState<number | null>(null);
  useEffect(() => { setStartAt(m.path ? performance.now() : null); }, [m.path ? m.path.join() : '']);
  useTicker(startAt != null);
  const DURATION = 4500;
  let ball: { x: number; y: number } | null = null;
  if (m.path && startAt != null) {
    const t = Math.min(1, (performance.now() - startAt) / DURATION);
    const f = t * (m.path.length - 1);
    const i = Math.min(m.path.length - 2, Math.floor(f));
    const k = f - i;
    const x = m.path[i] + (m.path[i + 1] - m.path[i]) * k;
    const bounce = Math.sin(k * Math.PI) * 0.015;
    ball = { x, y: (f / (m.path.length - 1)) * 0.78 + 0.04 - bounce };
  }
  const landed = startAt != null && performance.now() - startAt >= DURATION;
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw]">Round <b>{m.round}/{m.rounds}</b><div className="text-[1.3vw] text-muted">{s.answeredCount} previsioni</div></div>)}
      <div className="relative mx-auto my-[1vh] aspect-[4/3] h-[68vh] rounded-3xl bg-gradient-to-b from-[#1d2b6b] to-[#0e1640] shadow-2xl">
        {Array.from({ length: rows }, (_, r) =>
          Array.from({ length: r + 3 }, (_, c) => {
            const y = 0.08 + (r / rows) * 0.72;
            const x = 0.5 + (c - (r + 2) / 2) * (0.8 / (rows + 2));
            const zig = m.pattern === 'zigzag' && r % 2 ? 0.02 : 0;
            return <div key={`${r}-${c}`} className="absolute h-[1.1vh] w-[1.1vh] -translate-x-1/2 rounded-full bg-white/70" style={{ left: `${(x + zig) * 100}%`, top: `${y * 100}%` }} />;
          }),
        )}
        <div className="absolute inset-x-0 bottom-0 flex h-[16%]">
          {points.map((p, i) => (
            <div
              key={i}
              className="flex flex-1 flex-col items-center justify-center border-x border-white/20 text-white transition-colors"
              style={{ background: landed && m.basket === i ? 'var(--fq-accent)' : 'rgba(255,255,255,.06)', color: landed && m.basket === i ? '#111' : undefined }}
            >
              <span className="font-display text-[2vw]">{LETTERS[i]}</span>
              <span className="text-[1.2vw]">{p}</span>
            </div>
          ))}
        </div>
        {ball && <div className="absolute h-[3.4vh] w-[3.4vh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-white to-[#9ad] shadow-lg" style={{ left: `${ball.x * 100}%`, top: `${ball.y * 100}%` }} />}
      </div>
      <div className="min-h-[10vh] p-[0.6vw] text-center text-[1.8vw]">
        {s.phase === 'reveal' ? (landed ? <><b className="text-accent">Cestello {LETTERS[m.basket]}!</b> {winners}</> : 'Vediamo dove va la biglia…') : 'Dove cadrà la biglia? Prevedi e vinci!'}
      </div>
      <span className="hidden">{n}</span>
    </div>
  );
}

export function AuctionShow({ s, m, header }: Omit<ShowProps, 'winners'>) {
  useTicker(m.stage === 'running');
  const progress = m.stage === 'running' ? Math.max(0, Math.min(1, 1 - (m.nextTickAt - serverNow()) / m.tickMs)) : 0;
  return (
    <div className="flex h-full flex-col">
      {header()}
      <div className="grid flex-1 grid-cols-[1.2fr_1fr] gap-[2vw] p-[2vw] pt-[1vw]">
        <div className="flex flex-col items-center justify-center gap-[1.5vh] rounded-3xl bg-surface p-[2vw] text-center">
          {m.image && <img src={m.image} className="max-h-[30vh] rounded-2xl object-contain" alt="" />}
          <div className="font-display text-[3vw] text-accent">{m.item}</div>
          {m.description && <div className="text-[1.5vw] text-muted">{m.description}</div>}
          <div className="font-display text-[7vw] leading-none tabular-nums">{m.currency} {m.price}</div>
          {m.stage === 'running' && <div className="h-[1.2vh] w-3/4 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} /></div>}
          <div className="text-[1.8vw]">
            {m.stage === 'register' && 'Registrati all\'asta dal telefono!'}
            {m.stage === 'running' && 'Il prezzo sale… premi per abbandonare l\'offerta!'}
            {m.stage === 'sold' && <span className="anim-pop font-display text-[2.6vw] text-correct">Aggiudicato a {m.winner} per {m.currency} {m.price}!</span>}
            {m.stage === 'nobody' && 'Nessun offerente.'}
          </div>
        </div>
        <div className="flex min-h-0 flex-col rounded-3xl bg-surface p-[1.5vw]">
          <div className="mb-2 flex justify-between text-[1.5vw]"><b>Offerenti</b><span className="text-muted">{m.remaining} in gara</span></div>
          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden">
            {(m.bidders ?? []).slice(0, 14).map((b: any, i: number) => (
              <div key={i} className="flex justify-between rounded-lg px-3 py-1 text-[1.4vw]" style={{ opacity: b.out != null ? 0.45 : 1, background: b.out == null ? 'rgba(48,164,108,.18)' : undefined }}>
                <span>{b.name}</span>
                <span className="tabular-nums">{b.out != null ? `ritirato a ${m.currency} ${b.out}` : 'in gara'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="hidden">{s.phase}</div>
    </div>
  );
}

export function CardsShow({ s, m, header, winners }: ShowProps) {
  const reveal = s.phase === 'reveal';
  const labels = m.mode === 'redblack' ? ['ROSSA', 'NERA'] : ['PIÙ BASSA o UGUALE', 'PIÙ ALTA'];
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.6vw]">Carta <b>{m.turn}/{m.cards}</b><div className="text-[1.3vw] text-muted">{m.alive} in gioco</div></div>)}
      <div className="flex flex-1 items-center justify-center gap-[5vw]">
        <div className="text-center"><PlayingCard card={m.current} /><div className="mt-2 text-[1.4vw] text-muted">Carta attuale</div></div>
        <div className="font-display text-[5vw] text-muted">→</div>
        <div className="text-center"><PlayingCard card={m.next} hidden={!reveal} /><div className="mt-2 text-[1.4vw] text-muted">Prossima carta</div></div>
      </div>
      <div className="min-h-[16vh] p-[1vw] text-center text-[1.9vw]">
        {!reveal ? (
          <>La prossima carta sarà… <b className="text-accent">{labels[0]}</b> o <b className="text-accent">{labels[1]}</b>?</>
        ) : (
          <>
            <div>{labels[0]}: <b>{m.counts?.[0]}</b> · {labels[1]}: <b>{m.counts?.[1]}</b> · Eliminati: <b className="text-wrong">{m.eliminated}</b></div>
            {m.done && winners}
          </>
        )}
      </div>
    </div>
  );
}

export function DuelShow({ s, m, header, winners }: ShowProps) {
  const reveal = s.phase === 'reveal';
  const go = m.stage === 'go' && s.phase === 'question';
  return (
    <div className="flex h-full flex-col" style={{ background: go ? 'radial-gradient(circle, rgba(255,80,40,.35), transparent 70%)' : undefined }}>
      {header(<div className="text-right text-[1.6vw]">Round <b>{m.round}/{m.rounds}</b><div className="text-[1.3vw] text-muted">{m.alive} in vita</div></div>)}
      <div className="flex flex-1 flex-col items-center justify-center gap-[2vh] text-center">
        {m.mode === 'random' && m.pair && (
          <div className="flex items-center gap-[3vw] font-display text-[4vw]">
            <span>🤠 {m.pair[0]}</span><span className="text-[3vw] text-accent">VS</span><span>{m.pair[1]} 🤠</span>
          </div>
        )}
        {m.mode === 'elimination' && !reveal && <div className="font-display text-[3vw]">Tutti contro tutti: i più lenti sono eliminati!</div>}
        {!reveal && (
          <div className={`font-display ${go ? 'anim-pop text-[11vw] text-[#ff5a3a]' : 'text-[5vw] text-muted'}`}>
            {go ? (m.mode === 'random' ? 'DUELLO!' : 'SPARA!') : s.phase === 'closed' ? 'BANG!' : 'Preparati…'}
          </div>
        )}
        {reveal && (
          <div className="flex flex-col items-center gap-[1.5vh]">
            {m.mode === 'random' ? (
              m.winner ? (
                <>
                  <div className="anim-pop font-display text-[6vw] text-accent">BANG!</div>
                  <div className="text-[2.4vw]"><b className="text-correct">{m.winner}</b> colpisce <b className="text-wrong">{m.loser ?? '—'}</b></div>
                </>
              ) : <div className="font-display text-[3vw]">Nessuno ha sparato in tempo</div>
            ) : (
              <>
                <div className="font-display text-[2.4vw] text-accent">I più veloci</div>
                {(m.fastest ?? []).map((f: any, i: number) => <div key={i} className="text-[1.8vw]">{i + 1}. <b>{f.name}</b> · {f.ms} ms</div>)}
                <div className="text-[1.8vw]">Eliminati: <b className="text-wrong">{m.eliminated?.length ?? 0}</b></div>
              </>
            )}
            {m.early?.length > 0 && <div className="text-[1.5vw] text-muted">Troppo presto: {m.early.slice(0, 6).join(', ')}{m.early.length > 6 ? '…' : ''}</div>}
            {m.done && winners}
          </div>
        )}
      </div>
    </div>
  );
}

export function RatingShow({ s, m, header }: Omit<ShowProps, 'winners'>) {
  const reveal = s.phase === 'reveal' && m.avg != null;
  const max = Math.max(1, ...(m.counts ?? [1]));
  return (
    <div className="flex h-full flex-col">
      {header(!m.hideCount && m.stage === 'vote' ? <div className="text-right text-[1.6vw] text-muted">{m.count} voti</div> : undefined)}
      <div className="flex flex-1 flex-col items-center justify-center gap-[2vh] text-center">
        <div className="text-[2vw] text-muted">{m.stage === 'announce' ? 'Stiamo guardando la performance di' : reveal ? 'Ecco i risultati per' : 'Giudica l\'esibizione di'}</div>
        <div className="font-display text-[6vw] text-accent">{m.performer || '…'} 🎤</div>
        {m.stage === 'vote' && !reveal && <div className="text-[2vw]">Vota sul telefono: {(m.labels ?? []).join(' · ')}</div>}
        {reveal && (
          <>
            <div className="anim-pop font-display text-[5vw]">{m.avg.toFixed(1)} / {m.labels.length}</div>
            <div className="flex h-[22vh] items-end gap-[1.5vw]">
              {m.labels.map((l: string, i: number) => (
                <div key={i} className="flex w-[9vw] flex-col items-center gap-1">
                  <span className="font-display text-[1.6vw]">{m.counts[i]}</span>
                  <div className="w-full rounded-t-lg transition-all duration-700" style={{ height: `${(m.counts[i] / max) * 16}vh`, background: `var(--fq-a${i % 6})` }} />
                  <span className="text-[1.1vw]">{l}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function ClockShow({ m }: { m: any }) {
  useTicker(true);
  const left = Math.max(0, m.endsAt - serverNow());
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[3vh] text-center">
      <div className="text-[3vw]">{m.message}</div>
      <div className="font-display text-[16vw] leading-none tabular-nums text-accent">
        {left > 0 ? `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : m.endText}
      </div>
    </div>
  );
}

export function WebsiteShow({ m }: { m: any }) {
  if (!m.url) return <div className="m-auto text-[2vw] text-muted">Nessun indirizzo web impostato.</div>;
  const z = (m.zoom ?? 100) / 100;
  return (
    <div className="h-full w-full overflow-hidden bg-white">
      <iframe title="sito" src={m.url} className="border-0" style={{ width: `${100 / z}%`, height: `${100 / z}%`, transform: `scale(${z})`, transformOrigin: '0 0' }} />
    </div>
  );
}

// =====================================================================
// TELEFONO
// =====================================================================

type Act = (action: string, value?: unknown) => void;
const wait = (t: string, sub?: string) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
    <div className="font-display text-2xl">{t}</div>
    {sub && <p className="text-muted">{sub}</p>}
  </div>
);

export function SimonPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  const [seq, setSeq] = useState<number[]>([]);
  useEffect(() => setSeq([]), [m.round]);
  if (!m.alive) return wait('Spiacente, sei fuori dal gioco!', 'Guarda chi resiste fino alla fine');
  if (state.phase !== 'question') return wait('Le vostre risposte saranno controllate…');
  if (m.stage === 'show') return wait('Osserva attentamente il maxischermo!', 'Ricorda la sequenza di luci');
  if (m.sent) return wait('Sequenza inviata ✓', 'Aspetta la verifica…');
  const press = (i: number) => {
    const next = [...seq, i];
    navigator.vibrate?.(15);
    setSeq(next);
    if (next.length >= m.len) act('seq', next);
  };
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center font-display text-xl">Inserisci la sequenza! ({seq.length}/{m.len})</p>
      <div className="grid flex-1 grid-cols-2 gap-3">
        {Array.from({ length: m.lights }, (_, i) => (
          <button key={i} onPointerDown={() => press(i)} className="rounded-3xl font-display text-5xl text-white active:brightness-150" style={{ background: LIGHT_COLORS[i] }}>
            {m.letters ? LETTERS[i] : ''}
          </button>
        ))}
      </div>
      {seq.length > 0 && <button className="btn" onClick={() => setSeq([])}>Ricomincia</button>}
    </div>
  );
}

export function MarblesPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  if (state.phase !== 'question') return wait('Previsioni chiuse', m.myPick != null ? `Hai scelto il cestello ${LETTERS[m.myPick]}` : 'Non hai scelto');
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center font-display text-xl">Dove cadrà la biglia?</p>
      <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(4, m.points.length)}, 1fr)` }}>
        {m.points.map((p: number, i: number) => (
          <button key={i} onClick={() => act('pick', i)} className="flex flex-col items-center justify-center rounded-2xl text-white active:scale-95"
            style={{ background: `var(--fq-a${i % 6})`, outline: m.myPick === i ? '4px solid #fff' : undefined, opacity: m.myPick != null && m.myPick !== i ? 0.55 : 1 }}>
            <span className="font-display text-4xl">{LETTERS[i]}</span><span className="text-lg">{p} punti</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AuctionPad({ m, act }: { m: any; act: Act }) {
  const price = <div className="font-display text-5xl tabular-nums">{m.currency} {m.price}</div>;
  if (m.stage === 'register') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="text-muted">Oggetto in vendita</div>
        <div className="font-display text-3xl text-accent">{m.item}</div>
        {price}
        {m.joined ? <p className="text-lg">Sei registrato all'asta ✓</p> : <button className="btn btn-accent px-8 py-5 text-xl" onClick={() => act('join')}>Partecipo all'asta</button>}
      </div>
    );
  }
  if (m.stage === 'running') {
    if (!m.joined) return wait('Asta in corso', `${m.item}: ${m.currency} ${m.price}`);
    if (m.out != null) return wait('Hai abbandonato l\'offerta', `a ${m.currency} ${m.out}`);
    return (
      <div className="flex flex-1 flex-col gap-3 text-center">
        <div className="text-muted">{m.item} · {m.remaining} in gara</div>
        {price}
        <button onPointerDown={() => act('leave')} className="flex flex-1 flex-col items-center justify-center rounded-3xl bg-wrong font-display text-4xl text-white active:scale-95">
          ABBANDONA<span className="mt-2 text-base font-normal">Premi per uscire dall'asta</span>
        </button>
      </div>
    );
  }
  return wait(m.won ? 'Aggiudicato a te! 🎉' : 'Asta conclusa', `${m.item} · ${m.currency} ${m.price}`);
}

export function CardsPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  if (!m.alive) return wait('Spiacente, sei fuori dal gioco!');
  const labels = m.mode === 'redblack' ? ['ROSSA', 'NERA'] : ['PIÙ BASSA o UGUALE', 'PIÙ ALTA'];
  const colors = m.mode === 'redblack' ? ['#d11', '#222'] : ['#3e63dd', '#e5484d'];
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex justify-center"><PlayingCard card={m.current} size={2.2} /></div>
      <p className="text-center font-display text-lg">La prossima carta sarà…</p>
      <div className="grid flex-1 grid-cols-2 gap-3">
        {labels.map((l, i) => (
          <button key={i} disabled={state.phase !== 'question'} onClick={() => act('guess', i)} className="rounded-2xl p-3 font-display text-2xl text-white active:scale-95 disabled:opacity-50"
            style={{ background: colors[i], outline: m.myGuess === i ? '4px solid #fff' : undefined, opacity: m.myGuess != null && m.myGuess !== i ? 0.5 : 1 }}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DuelPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  const greenAt = useRef<number | null>(null);
  useEffect(() => { greenAt.current = m.stage === 'go' ? performance.now() : null; }, [m.stage, m.round]);
  if (!m.alive) return wait('Colpito. Battuto. Fuori dai giochi.');
  if (!m.inPair) return wait('Non tocca a te: guarda il duello!', 'Se spari ora perdi punti');
  if (state.phase !== 'question') return wait(m.shot === null ? 'Troppo presto!' : m.hasShot ? `BANG! ${m.shot} ms` : 'Tempo scaduto');
  if (m.hasShot) return wait(m.shot === null ? 'Troppo presto!' : `BANG! ${m.shot} ms`, 'Aspetta il risultato…');
  const go = m.stage === 'go';
  return (
    <button
      onPointerDown={(e) => { e.preventDefault(); navigator.vibrate?.(40); act('shoot', go && greenAt.current != null ? Math.round(performance.now() - greenAt.current) : null); }}
      className="flex flex-1 flex-col items-center justify-center rounded-3xl font-display text-white"
      style={{ background: go ? '#d93a1f' : '#3a2a1a', touchAction: 'manipulation' }}
    >
      <span className="text-6xl">{go ? 'SPARA!' : '🤠'}</span>
      <span className="mt-3 text-xl">{go ? 'ORA!' : 'Aspetta il segnale… non sparare prima!'}</span>
    </button>
  );
}

export function RatingPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  if (m.isPerformer) return wait('Tocca a te! 🎤', 'Il pubblico ti sta giudicando');
  if (m.stage === 'announce') return wait(`Guarda l'esibizione di ${m.performer}`, 'Tra poco potrai votare');
  if (state.phase !== 'question') return wait('Voto chiuso', m.myVote != null ? `Hai votato: ${m.labels[m.myVote]}` : undefined);
  return (
    <div className="flex flex-1 flex-col gap-2">
      <p className="text-center font-display text-xl">Giudica l'esibizione di {m.performer}</p>
      {m.labels.map((l: string, i: number) => (
        <button key={i} onClick={() => act('vote', i)} className="flex-1 rounded-2xl text-xl font-bold text-white active:scale-95"
          style={{ background: `var(--fq-a${i % 6})`, outline: m.myVote === i ? '4px solid #fff' : undefined, opacity: m.myVote != null && m.myVote !== i ? 0.55 : 1 }}>
          {'★'.repeat(i + 1)} {l}
        </button>
      ))}
    </div>
  );
}

export function ClockPad({ m }: { m: any }) {
  useTicker(true);
  const left = Math.max(0, m.endsAt - serverNow());
  return wait(m.message || 'Pausa', left > 0 ? `Si riprende tra ${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}` : m.endText);
}

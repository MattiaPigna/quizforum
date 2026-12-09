// Schermate dei Moduli Gioco (terza parte): Trova le differenze, Indovina il luogo.
// Le posizioni sono sempre frazioni (0-1) di larghezza e altezza dell'immagine.
import { useEffect, useRef, useState } from 'react';
import type { HostState, PlayerState } from '../../shared/types';

type Header = (extra?: React.ReactNode) => React.ReactNode;
type ShowProps = { s: HostState; m: any; header: Header; winners: React.ReactNode };
type Act = (action: string, value?: unknown) => void;
type Pt = { x: number; y: number };

const wait = (t: string, sub?: string) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
    <div className="font-display text-2xl">{t}</div>
    {sub && <p className="text-muted">{sub}</p>}
  </div>
);

const missing = (what: string) => (
  <div className="flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed border-white/30 p-4 text-center text-muted">
    Manca {what}: caricala nello Studio
  </div>
);

/**
 * Immagine con segni sopra (cerchi, puntini). L'immagine mantiene le proporzioni dentro il riquadro
 * e i segni sono posizionati in percentuale, quindi cadono sempre nel punto giusto.
 */
export function MarkedImage({ src, className = '', imgClass = '', children, onTap }: {
  src: string; className?: string; imgClass?: string; children?: React.ReactNode; onTap?: (p: Pt) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // la foto occupa il massimo spazio possibile senza deformarsi
  let size: React.CSSProperties = { visibility: 'hidden' };
  if (ratio && box.w && box.h) {
    const w = Math.min(box.w, box.h * ratio);
    size = { width: w, height: w / ratio };
  } else if (ratio && box.w) size = { width: box.w, height: box.w / ratio };
  return (
    <div ref={outer} className={`flex items-center justify-center overflow-hidden ${className}`}>
      <div
        ref={ref}
        className="relative shrink-0 select-none"
        style={{ touchAction: 'manipulation', ...size }}
        onPointerDown={onTap ? (e) => {
          const r = ref.current!.getBoundingClientRect();
          onTap({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
        } : undefined}
      >
        <img
          src={src}
          alt=""
          draggable={false}
          className={`block h-full w-full ${imgClass}`}
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
        />
        {children}
      </div>
    </div>
  );
}

/** cerchio centrato su un punto; r = raggio in frazione della larghezza */
export function Ring({ p, r, color, label, thick = 4 }: { p: Pt; r: number; color: string; label?: React.ReactNode; thick?: number }) {
  return (
    <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
      style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${r * 200}%`, aspectRatio: '1', border: `${thick}px solid ${color}`, boxShadow: '0 0 0 2px rgba(0,0,0,.45)' }}>
      {label != null && <span className="absolute -right-2 -top-2 rounded-full bg-black/75 px-1.5 text-xs font-bold text-white">{label}</span>}
    </div>
  );
}

/** puntino (o bandierina) su un punto */
export function Dot({ p, color, size = 18, label, star }: { p: Pt; color: string; size?: number; label?: string; star?: boolean }) {
  return (
    <div className="pointer-events-none absolute" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
      {star ? (
        <div className="-translate-x-1/2 -translate-y-1/2 text-center leading-none drop-shadow-[0_2px_3px_rgba(0,0,0,.8)]" style={{ fontSize: size * 2 }}>⭐</div>
      ) : (
        <div className="-translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,.7)]" style={{ width: size, height: size, background: color }} />
      )}
      {label && <div className="absolute left-1/2 top-[calc(50%+10px)] -translate-x-1/2 whitespace-nowrap rounded bg-black/70 px-1.5 text-[0.8em] font-bold text-white">{label}</div>}
    </div>
  );
}

// =====================================================================
// TROVA LE DIFFERENZE
// =====================================================================

export function SpotShow({ s, m, header, winners }: ShowProps) {
  const q = s.question!;
  const reveal = s.phase === 'reveal';
  const diffs: (Pt & { by: number })[] = m.diffs ?? [];
  const marks = reveal ? diffs.map((d, i) => <Ring key={i} p={d} r={m.radius} color="#ffcc00" thick={5} label={d.by} />) : null;
  return (
    <div className="flex h-full flex-col">
      {header(<div className="text-right text-[1.5vw] text-muted">{m.n} differenze<br />{s.phase === 'question' && `${m.finished ?? 0} le hanno trovate tutte`}</div>)}
      <div className="flex min-h-0 flex-1 gap-[1.5vw] px-[2vw] pt-[1vw]">
        {[{ src: q.image, title: 'Originale' }, { src: m.imageB, title: 'Trova le differenze' }].map((x, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col">
            <div className="mb-[0.4vw] text-center text-[1.3vw] font-bold text-muted">{x.title}</div>
            {x.src ? <MarkedImage src={x.src} className="min-h-0 flex-1" imgClass="rounded-xl shadow-2xl">{marks}</MarkedImage> : missing('una foto')}
          </div>
        ))}
      </div>
      <div className="flex min-h-[6vw] flex-wrap items-center justify-center gap-[0.8vw] p-[1vw]">
        {reveal ? winners : (m.leaders ?? []).map((l: any) => (
          <div key={l.nickname} className="flex items-center gap-[0.5vw] rounded-xl bg-surface px-[1vw] py-[0.4vw] text-[1.3vw]">
            <span className="h-[1vw] w-[1vw] rounded-full" style={{ background: l.color }} /><b>{l.nickname}</b><span className="text-accent">{l.found}/{m.n}</span>
          </div>
        ))}
        {!reveal && !(m.leaders ?? []).length && <p className="text-[1.6vw] text-muted">Tocca sul telefono dove vedi le differenze!</p>}
      </div>
    </div>
  );
}

export function SpotPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  const q = state.question!;
  const found: Pt[] = m.found ?? [];
  const misses: Pt[] = m.misses ?? [];
  const all: Pt[] | undefined = m.all;
  const out = misses.length >= m.maxWrong;
  const complete = m.n > 0 && found.length >= m.n;
  const playing = state.phase === 'question' && !out && !complete;
  if (!m.imageB) return wait('Guarda il maxischermo', 'Manca la foto con le differenze');
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex justify-between text-sm">
        <span>Trovate <b className="text-accent">{found.length}/{m.n}</b></span>
        <span className={misses.length ? 'text-wrong' : 'text-muted'}>Errori {misses.length}/{m.maxWrong}</span>
      </div>
      {q.image && <MarkedImage src={q.image} className="h-[22vh]" imgClass="rounded-lg opacity-90" />}
      <p className="text-center text-sm text-muted">
        {state.phase === 'reveal' ? 'Ecco tutte le differenze' : complete ? 'Le hai trovate tutte! 🎉' : out ? 'Hai finito i tentativi' : state.phase === 'question' ? 'Tocca qui sotto dove vedi una differenza' : 'Tempo scaduto!'}
      </p>
      <MarkedImage src={m.imageB} className="min-h-0 flex-1" imgClass="rounded-lg" onTap={playing ? (p) => act('tap', p) : undefined}>
        {(all ?? []).map((p, i) => <Ring key={'a' + i} p={p} r={m.radius} color="#ffcc00" thick={3} />)}
        {found.map((p, i) => <Ring key={'f' + i} p={p} r={m.radius} color="#30d158" thick={3} />)}
        {misses.map((p, i) => (
          <div key={'m' + i} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-xl font-bold text-wrong drop-shadow" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>✕</div>
        ))}
      </MarkedImage>
    </div>
  );
}

// =====================================================================
// INDOVINA IL LUOGO
// =====================================================================

export function MapShow({ s, m, header }: Omit<ShowProps, 'winners'>) {
  const q = s.question!;
  const reveal = s.phase === 'reveal';
  if (!reveal) {
    return (
      <div className="flex h-full flex-col">
        {header(<div className="text-right text-[1.5vw] text-muted">{m.count} hanno messo il puntino</div>)}
        <div className="min-h-0 flex-1 p-[1.5vw]">
          {q.image ? <MarkedImage src={q.image} className="h-full" imgClass="rounded-2xl shadow-2xl" /> : (
            // senza screenshot: si cerca sulla mappa il luogo scritto nella domanda
            <div className="flex h-full flex-col items-center justify-center gap-[2vw] text-center">
              <div className="text-[9vw] leading-none">📍</div>
              <div className="font-display text-[4.5vw] leading-tight">{q.text}</div>
            </div>
          )}
        </div>
        <p className="pb-[1vw] text-center text-[1.6vw] text-muted">Dove si trova? Metti il puntino sulla mappa del tuo telefono!</p>
      </div>
    );
  }
  const pins: { x: number; y: number; nickname: string; color: string; dist: string; points: number }[] = m.pins ?? [];
  const best = [...pins].sort((a, b) => b.points - a.points);
  return (
    <div className="flex h-full flex-col">
      {header(m.place ? <div className="anim-pop rounded-2xl bg-accent px-[1.5vw] py-[0.6vw] font-display text-[2vw] text-black">📍 {m.place}</div> : undefined)}
      <div className="flex min-h-0 flex-1 gap-[1.5vw] p-[1.5vw]">
        <div className="min-w-0 flex-[3]">
          {m.map ? (
            <MarkedImage src={m.map} className="h-full" imgClass="rounded-2xl shadow-2xl">
              {pins.map((p, i) => <Dot key={i} p={p} color={p.color} size={14} label={pins.length <= 15 ? p.nickname : undefined} />)}
              {m.target && <Dot p={m.target} color="#ffcc00" size={22} star />}
            </MarkedImage>
          ) : missing('la mappa')}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-[0.5vw] overflow-hidden">
          {best.slice(0, 10).map((p, i) => (
            <div key={i} className="anim-up flex items-center gap-[0.6vw] rounded-xl bg-surface px-[0.8vw] py-[0.4vw] text-[1.25vw]" style={{ animationDelay: `${i * 80}ms` }}>
              <span className="w-[1.8vw] font-display text-accent">{i + 1}°</span>
              <span className="h-[1vw] w-[1vw] shrink-0 rounded-full" style={{ background: p.color }} />
              <b className="flex-1 truncate">{p.nickname}</b>
              <span className="text-muted">{p.dist}</span>
              <span className={p.points > 0 ? 'text-correct' : 'text-muted'}>+{p.points}</span>
            </div>
          ))}
          {!best.length && <p className="text-[1.4vw] text-muted">Nessuno ha messo il puntino.</p>}
          {q.image && (
            <div className="mt-auto">
              <img src={q.image} alt="" className="max-h-[11vw] w-full rounded-xl object-cover opacity-90" />
              {m.credit && <p className="mt-[0.3vw] text-[0.85vw] leading-tight text-muted">{m.credit}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function MapPad({ state, m, act }: { state: PlayerState; m: any; act: Act }) {
  if (!m.map) return wait('Guarda il maxischermo', 'Manca la mappa');
  const playing = state.phase === 'question';
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-center font-display text-lg">
        {state.phase === 'reveal' ? (m.place ? `📍 ${m.place}` : 'Ecco il luogo giusto') : playing ? 'Tocca la mappa dove pensi che sia' : 'Tempo scaduto!'}
      </p>
      {playing && <p className="text-center text-xs text-muted">{m.myPin ? 'Puntino messo ✓ · puoi ancora spostarlo' : 'Guarda lo screenshot sul maxischermo'}</p>}
      {state.phase === 'reveal' && m.dist && <p className="text-center text-sm">Eri a <b className="text-accent">{m.dist}</b></p>}
      <MarkedImage src={m.map} className="min-h-0 flex-1" imgClass="rounded-lg" onTap={playing ? (p) => act('pin', p) : undefined}>
        {m.myPin && <Dot p={m.myPin} color={state.me.color} size={18} label="Tu" />}
        {m.target && <Dot p={m.target} color="#ffcc00" size={18} star />}
      </MarkedImage>
    </div>
  );
}

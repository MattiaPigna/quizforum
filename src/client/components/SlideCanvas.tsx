// La diapositiva 16:9 disegnata su una base fissa 1600x900 e scalata al contenitore.
// La stessa identica diapositiva viene usata nello Studio (modificabile) e sul maxischermo.
import { useEffect, useRef, useState } from 'react';
import type { QuestionType } from '../../shared/types';
import { RPS_EMOJI, tfLabels, typeLabel, withUnit, VARIANTS, type Variant } from '../../shared/types';
import { answerColor } from '../lib/theme';
import { useLook } from '../lib/look';
import { SlideForum } from './SlideForum';

export const SLIDE_W = 1600;
export const SLIDE_H = 900;
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export interface SlideData {
  type: QuestionType;
  text: string;
  subtitle?: string;
  image?: string;
  options: string[];
  correct?: number;
  numericAnswer?: number;
  answerText?: string;
  variant?: Variant;
  unit?: string;
  noOver?: boolean;
  bgColor1?: string;
  bgColor2?: string;
  bgImage?: string;
  layout?: 'auto' | 'list' | 'grid';
}

export interface SlideCanvasProps {
  slide: SlideData;
  /** Studio: testi modificabili direttamente sulla diapositiva */
  editable?: boolean;
  onEdit?: (patch: Partial<SlideData> & { optionIndex?: number; optionText?: string }) => void;
  onPickImage?: () => void;
  /** Studio: mostra il ✓ sulla risposta giusta */
  showCorrectMark?: boolean;
  /** maxischermo dopo la rivelazione */
  reveal?: { correct?: number; distribution?: number[] };
  /** elementi sovrapposti (timer, contatori...) in coordinate 1600x900 */
  overlay?: React.ReactNode;
  /** contenuto al posto delle risposte (buzzer, minigiochi...) */
  body?: React.ReactNode;
  className?: string;
  /** presentazione della domanda: le risposte non sono ancora visibili */
  hideOptions?: boolean;
}

/** Contenitore che mantiene 16:9 e scala la base 1600x900 */
export function SlideFrame({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setScale(Math.min(r.width / SLIDE_W, r.height / SLIDE_H));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={`relative flex items-center justify-center overflow-hidden ${className}`}>
      <div style={{ width: SLIDE_W * scale, height: SLIDE_H * scale }} className="relative shrink-0">
        <div style={{ width: SLIDE_W, height: SLIDE_H, transform: `scale(${scale})`, transformOrigin: '0 0' }} className="absolute left-0 top-0">
          {children}
        </div>
      </div>
    </div>
  );
}

export function slideBackground(s: Pick<SlideData, 'bgColor1' | 'bgColor2' | 'bgImage'>) {
  const c1 = s.bgColor1 || '#1b2a8f';
  const c2 = s.bgColor2 || '#2a1fd6';
  const grad = `linear-gradient(160deg, ${c1}, ${c2})`;
  return s.bgImage ? `center / cover no-repeat url("${s.bgImage}"), ${grad}` : grad;
}

const GAME_ICON: Partial<Record<QuestionType, string>> = {
  spot: '🔍', mappin: '📍', tap: '👆', reaction: '⚡', rps: `${RPS_EMOJI.R}${RPS_EMOJI.P}${RPS_EMOJI.S}`, draw: '🎲', buzzer: '🔴', scores: '🏆',
};

export function SlideCanvas(props: SlideCanvasProps) {
  // stile grafico scelto nelle impostazioni
  if (useLook().startsWith('forum')) return <SlideForum {...props} />;
  return <SlideClassic {...props} />;
}

function SlideClassic({ slide, editable, onEdit, onPickImage, showCorrectMark, reveal, overlay, body, className, hideOptions }: SlideCanvasProps) {
  const s = slide;
  const hasOptions = s.type === 'choice' || s.type === 'fastest' || s.type === 'truefalse';
  const options = s.type === 'truefalse' ? tfLabels(s) : s.options;
  const showPicture = !!s.image || (editable && s.type !== 'scores');
  const layout = s.layout && s.layout !== 'auto' ? s.layout : showPicture ? 'list' : options.length > 2 ? 'grid' : 'list';
  const maxDist = Math.max(1, ...(reveal?.distribution ?? [1]));

  const textStyle: React.CSSProperties = {
    fontFamily: 'var(--fq-font-display)', color: '#fff', textShadow: '0 3px 10px rgba(0,0,0,.35)',
  };

  const editableText = (value: string, onChange: (v: string) => void, style: React.CSSProperties, placeholder: string, multiline = false) =>
    editable ? (
      multiline ? (
        <textarea
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="slide-edit w-full resize-none bg-transparent text-center outline-none placeholder:text-white/50"
          style={{ ...style, height: '100%' }}
        />
      ) : (
        <input
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="slide-edit w-full bg-transparent text-center outline-none placeholder:text-white/50"
          style={style}
        />
      )
    ) : (
      <div style={style}>{value}</div>
    );

  // ---- slide di testo ----
  if (s.type === 'info' || s.type === 'scores') {
    return (
      <SlideFrame className={className}>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 p-16 text-center" style={{ background: slideBackground(s) }}>
          {s.type === 'info' && showPicture && (
            <PictureBox image={s.image} editable={editable} onPick={onPickImage} className="h-[380px] w-[680px]" />
          )}
          {s.type === 'scores' && <div className="text-[140px]">🏆</div>}
          <div className="w-full" style={{ height: 150 }}>
            {editableText(s.text, (v) => onEdit?.({ text: v }), { ...textStyle, fontSize: 110, lineHeight: 1.1 }, 'Titolo', true)}
          </div>
          {s.type === 'info' && (
            <div className="w-full">
              {editableText(s.subtitle ?? '', (v) => onEdit?.({ subtitle: v }), { ...textStyle, fontSize: 56, fontFamily: 'var(--fq-font-body)' }, editable ? 'Sottotitolo (facoltativo)' : '')}
            </div>
          )}
        </div>
        {overlay}
      </SlideFrame>
    );
  }

  return (
    <SlideFrame className={className}>
      <div className="absolute inset-0" style={{ background: slideBackground(s) }}>
        {/* domanda */}
        <div className="absolute left-[60px] right-[60px] top-[40px] flex h-[190px] items-center justify-center">
          {editableText(s.text, (v) => onEdit?.({ text: v }), { ...textStyle, fontSize: s.text.length > 90 ? 50 : 64, lineHeight: 1.12 }, 'Inserisci qui la tua domanda', true)}
        </div>

        {/* immagine */}
        {showPicture && (
          <PictureBox
            image={s.image}
            editable={editable}
            onPick={onPickImage}
            className={hasOptions ? 'absolute left-[60px] top-[260px] h-[580px] w-[640px]' : 'absolute left-1/2 top-[260px] h-[420px] w-[740px] -translate-x-1/2'}
          />
        )}

        {/* risposte */}
        {hasOptions && (
          <div
            className={`absolute bottom-[50px] top-[260px] grid gap-[22px] ${showPicture ? 'left-[740px] right-[60px]' : 'left-[60px] right-[60px]'}`}
            style={{
              gridTemplateColumns: layout === 'grid' ? '1fr 1fr' : '1fr',
              gridAutoRows: '1fr',
            }}
          >
            {options.map((opt, i) => {
              const isCorrect = reveal?.correct === i;
              const dim = reveal && reveal.correct != null && !isCorrect;
              const count = reveal?.distribution?.[i];
              return (
                <div
                  key={i}
                  className="relative flex items-center overflow-hidden rounded-[26px] shadow-[0_8px_20px_rgba(0,0,0,.3)] transition-all duration-500"
                  style={{
                    background: answerColor(i),
                    opacity: hideOptions ? 0 : dim ? 0.3 : 1,
                    transform: hideOptions ? 'translateX(60px)' : isCorrect ? 'scale(1.03)' : undefined,
                    transitionDelay: hideOptions ? '0s' : `${i * 0.12}s`,
                  }}
                >
                  {count != null && (
                    <div className="absolute inset-y-0 left-0 bg-black/20 transition-[width] duration-700" style={{ width: `${(count / maxDist) * 100}%` }} />
                  )}
                  <button
                    type="button"
                    disabled={!editable || s.type === 'truefalse' && !editable}
                    onClick={() => editable && onEdit?.({ correct: i })}
                    title={editable ? 'Imposta come risposta corretta' : undefined}
                    className="relative ml-[22px] shrink-0 text-left"
                    style={{ ...textStyle, fontSize: 62, width: 64, cursor: editable ? 'pointer' : 'default' }}
                  >
                    {LETTERS[i]}
                  </button>
                  <div className="relative min-w-0 flex-1 px-4">
                    {editable && s.type !== 'truefalse'
                      ? editableText(opt, (v) => onEdit?.({ optionIndex: i, optionText: v }), { ...textStyle, fontSize: 52 }, `Risposta ${LETTERS[i]}`)
                      : <div className="truncate text-center" style={{ ...textStyle, fontSize: opt.length > 28 ? 40 : 54 }}>{opt}</div>}
                  </div>
                  {count != null && <span className="relative mr-6 tabular-nums" style={{ ...textStyle, fontSize: 52 }}>{count}</span>}
                  {((showCorrectMark && s.correct === i) || isCorrect) && (
                    <span className="relative mr-6 text-[80px] leading-none text-[#4dff5a] drop-shadow-[0_3px_3px_rgba(0,0,0,.5)]">✓</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* altri tipi: corpo personalizzato o icona del gioco */}
        {!hasOptions && (
          <div className={`absolute left-[60px] right-[60px] flex items-center justify-center ${showPicture ? 'bottom-[40px] top-[700px]' : 'bottom-[50px] top-[260px]'}`}>
            {body ?? (
              <div className="text-center" style={textStyle}>
                <div style={{ fontSize: showPicture ? 70 : 170 }}>{(s.variant && VARIANTS[s.variant]?.icon) || GAME_ICON[s.type] || '🔢'}</div>
                {!showPicture && <div style={{ fontSize: 48, fontFamily: 'var(--fq-font-body)', opacity: 0.85 }}>{typeLabel(s)}</div>}
                {editable && s.type === 'closest' && <div style={{ fontSize: 44, marginTop: 10 }}>Risposta esatta: {withUnit(s.numericAnswer, s.unit)}{s.noOver ? ' (senza superarlo)' : ''}</div>}
                {editable && s.type === 'buzzer' && <div style={{ fontSize: 44, marginTop: 10 }}>Risposta: {s.answerText || '—'}</div>}
              </div>
            )}
          </div>
        )}
        {overlay}
      </div>
    </SlideFrame>
  );
}

function PictureBox({ image, editable, onPick, className }: { image?: string; editable?: boolean; onPick?: () => void; className: string }) {
  if (!image) {
    return (
      <button
        type="button"
        onClick={onPick}
        className={`${className} flex flex-col items-center justify-center rounded-[26px] border-4 border-dashed border-white/40 text-white/70 hover:border-white/80 hover:text-white`}
        style={{ fontSize: 40 }}
      >
        <span style={{ fontSize: 110 }}>🖼️</span>
        Clicca per inserire un'immagine
      </button>
    );
  }
  return (
    <div className={`${className} flex items-center justify-center`}>
      <img
        src={image}
        alt=""
        onClick={editable ? onPick : undefined}
        className={`max-h-full max-w-full rounded-[22px] object-contain shadow-[0_10px_30px_rgba(0,0,0,.35)] ${editable ? 'cursor-pointer' : ''}`}
      />
    </div>
  );
}

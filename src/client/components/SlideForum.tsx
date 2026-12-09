// Diapositiva in stile "Forum dei Giovani – Natale": stesse funzioni di SlideCanvas, grafica dei template
// (sfondo crema con decorazioni, riquadro della domanda con la neve, risposte a pillola con la linguetta colorata).
import type { QuestionType } from '../../shared/types';
import { RPS_EMOJI, tfLabels, typeLabel, withUnit, VARIANTS } from '../../shared/types';
import { FORUM, useLook } from '../lib/look';
import { SlideFrame, type SlideCanvasProps } from './SlideCanvas';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const GAME_ICON: Partial<Record<QuestionType, string>> = {
  spot: '🔍', mappin: '📍', tap: '👆', reaction: '⚡', rps: `${RPS_EMOJI.R}${RPS_EMOJI.P}${RPS_EMOJI.S}`, draw: '🎲', buzzer: '🔴', scores: '🏆',
};

/** sfondo: quello della diapositiva se impostato, altrimenti quello del Forum */
function background(s: SlideCanvasProps['slide'], xmas: boolean) {
  if (s.bgImage) return `center / cover no-repeat url("${s.bgImage}")`;
  if (s.bgColor1) return `linear-gradient(160deg, ${s.bgColor1}, ${s.bgColor2 || s.bgColor1})`;
  return `center / cover no-repeat url("${xmas ? FORUM.bg : FORUM.bgYear}"), ${FORUM.cream}`;
}

/** cumulo di neve sull'angolo del riquadro della domanda */
function Snow() {
  return (
    <svg className="pointer-events-none absolute -top-[34px] right-[10px]" width="300" height="96" viewBox="0 0 300 96">
      <defs>
        <filter id="neve-ombra" x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#7aa6c2" floodOpacity="0.45" />
        </filter>
      </defs>
      <path
        filter="url(#neve-ombra)"
        fill="#ffffff"
        d="M6 44 C 30 20, 70 14, 100 24 C 130 6, 180 4, 210 18 C 240 6, 282 12, 294 40 L 294 60 C 288 70, 280 70, 276 62 C 272 84, 258 88, 252 70 C 246 58, 236 58, 228 62 L 60 62 C 40 60, 14 60, 6 52 Z"
      />
    </svg>
  );
}

/** pillole in alto (contatore a sinistra, tempo a destra): il contenuto arriva dal maxischermo */
export function ForumTopPills({ left, right }: { left?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <>
      <div className="absolute left-[84px] top-[105px] flex h-[86px] w-[330px] items-center justify-center rounded-full border-[5px] border-[#f65912] text-white shadow-[0_6px_14px_rgba(0,0,0,.15)]" style={{ background: FORUM.greenDark, fontFamily: FORUM.font, fontSize: 38 }}>
        {left}
      </div>
      <div className="absolute left-[1194px] top-[105px] flex h-[86px] w-[316px] items-center justify-center rounded-full border-[5px] border-[#f65912] shadow-[0_6px_14px_rgba(0,0,0,.12)]" style={{ background: FORUM.cream, color: FORUM.orange, fontFamily: FORUM.font, fontSize: 44 }}>
        {right}
      </div>
    </>
  );
}

export function SlideForum({ slide, editable, onEdit, onPickImage, showCorrectMark, reveal, overlay, body, className, hideOptions }: SlideCanvasProps) {
  const s = slide;
  const xmas = useLook() === 'forum-natale';
  const hasOptions = s.type === 'choice' || s.type === 'fastest' || s.type === 'truefalse';
  const options = s.type === 'truefalse' ? tfLabels(s) : s.options;
  const showPicture = !!s.image || (editable && s.type !== 'scores');
  const maxDist = Math.max(1, ...(reveal?.distribution ?? [1]));
  const tf = s.type === 'truefalse';
  const dark: React.CSSProperties = { fontFamily: FORUM.font, color: FORUM.greenText };

  const editableText = (value: string, onChange: (v: string) => void, style: React.CSSProperties, placeholder: string, multiline = false) =>
    editable ? (
      multiline ? (
        <textarea value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
          className="slide-edit w-full resize-none bg-transparent text-center outline-none placeholder:text-[#03442c]/40" style={{ ...style, height: '100%' }} />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
          className="slide-edit w-full bg-transparent text-center outline-none placeholder:text-[#03442c]/40" style={style} />
      )
    ) : (
      <div style={{ textAlign: 'center', ...style }}>{value}</div>
    );

  const questionSize = (box: number) => {
    const n = s.text.length;
    const base = n > 110 ? 44 : n > 70 ? 54 : 66;
    return box < 160 ? Math.min(base, n > 70 ? 40 : 52) : base;
  };

  // ---- slide di testo e classifica ----
  if (s.type === 'info' || s.type === 'scores') {
    return (
      <SlideFrame className={className}>
        <div className="absolute inset-0" style={{ background: background(s, xmas) }}>
          <div className="absolute left-[79px] right-[81px] top-[245px] bottom-[150px] flex flex-col items-center justify-center gap-6 rounded-[60px] border-[6px] px-14 text-center shadow-[0_10px_30px_rgba(0,0,0,.10)]" style={{ borderColor: FORUM.green, background: `${FORUM.cream}f2` }}>
            {xmas && <Snow />}
            {s.type === 'info' && showPicture && (
              <Picture image={s.image} editable={editable} onPick={onPickImage} className="h-[220px] w-[420px]" />
            )}
            {s.type === 'scores' && <div className="text-[110px] leading-none">🏆</div>}
            <div className="w-full" style={{ height: 120 }}>
              {editableText(s.text, (v) => onEdit?.({ text: v }), { ...dark, fontSize: s.text.length > 40 ? 64 : 88, lineHeight: 1.08 }, 'Titolo', true)}
            </div>
            {s.type === 'info' && (
              <div className="w-full">
                {editableText(s.subtitle ?? '', (v) => onEdit?.({ subtitle: v }), { fontFamily: FORUM.fontBody, color: FORUM.text, fontSize: (s.subtitle ?? '').length > 120 ? 28 : 40 }, editable ? 'Sottotitolo (facoltativo)' : '')}
              </div>
            )}
          </div>
        </div>
        {overlay}
      </SlideFrame>
    );
  }

  // posizioni prese dal template (base 1600x900)
  const withPic = showPicture;
  const qBox = withPic ? { top: 238, height: 132 } : tf ? { top: 270, height: 256 } : { top: 270, height: 229 };
  const area = withPic
    ? { left: 812, right: 81, top: 392, bottom: 168 }
    : tf ? { left: 91, right: 96, top: 570, bottom: 169 } : { left: 75, right: 82, top: 522, bottom: 178 };
  const cols = withPic ? 1 : tf ? 2 : options.length > 1 ? 2 : 1;
  const tfIcon = (i: number) => (s.variant === 'aireal' ? ['🤖', '📷'][i] : ['✓', '✗'][i]);
  const tfColor = (i: number) => (s.variant === 'aireal' ? [FORUM.blue, FORUM.yellow][i] : [FORUM.green, FORUM.orange][i]);
  const tfText = (i: number) => (s.variant === 'aireal' ? FORUM.greenText : [FORUM.greenText, FORUM.orangeText][i]);

  return (
    <SlideFrame className={className}>
      <div className="absolute inset-0" style={{ background: background(s, xmas) }}>
        {/* domanda */}
        <div className="absolute left-[79px] right-[81px] flex items-center justify-center rounded-[60px] border-[6px] px-16 shadow-[0_10px_30px_rgba(0,0,0,.10)]" style={{ top: qBox.top, height: qBox.height, borderColor: FORUM.green, background: FORUM.cream }}>
          {!withPic && xmas && <Snow />}
          {!withPic && tf && <span className="pointer-events-none absolute left-[60px] text-[150px] leading-none" style={{ ...dark, color: '#0e825330' }}>?</span>}
          {!withPic && tf && <span className="pointer-events-none absolute right-[60px] text-[150px] leading-none" style={{ ...dark, color: '#0e825330' }}>?</span>}
          <div className="flex h-full w-full items-center justify-center py-3" style={{ padding: !withPic && tf ? '0 110px' : undefined }}>
            {editableText(s.text, (v) => onEdit?.({ text: v }), { ...dark, fontSize: questionSize(qBox.height), lineHeight: 1.12 }, 'Inserisci qui la tua domanda', true)}
          </div>
        </div>

        {/* immagine */}
        {withPic && (
          <Picture image={s.image} editable={editable} onPick={onPickImage}
            className={hasOptions ? 'absolute left-[79px] top-[392px] h-[340px] w-[700px]' : 'absolute left-1/2 top-[392px] h-[340px] w-[760px] -translate-x-1/2'} />
        )}

        {/* risposte */}
        {hasOptions && (
          <div className="absolute grid gap-x-[37px] gap-y-[14px]" style={{ ...area, gridTemplateColumns: `repeat(${cols}, 1fr)`, gridAutoRows: '1fr' }}>
            {options.map((opt, i) => {
              const color = tf ? tfColor(i) : FORUM.answers[i % 6];
              const isCorrect = reveal?.correct === i;
              const dim = reveal && reveal.correct != null && !isCorrect;
              const count = reveal?.distribution?.[i];
              const big = tf && !withPic;
              const tab = big ? 230 : 150;
              return (
                <div key={i}
                  className="relative flex items-center overflow-hidden rounded-full border-[5px] shadow-[0_8px_18px_rgba(0,0,0,.12)] transition-all duration-500"
                  style={{
                    borderColor: color, background: FORUM.cream,
                    opacity: hideOptions ? 0 : dim ? 0.35 : 1,
                    transform: hideOptions ? 'translateY(30px)' : isCorrect ? 'scale(1.04)' : undefined,
                    transitionDelay: hideOptions ? '0s' : `${i * 0.12}s`,
                  }}>
                  {count != null && <div className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${(count / maxDist) * 100}%`, background: `${color}22` }} />}
                  {/* linguetta colorata con il taglio obliquo */}
                  <button type="button" disabled={!editable} onClick={() => editable && onEdit?.({ correct: i })} title={editable ? 'Imposta come risposta corretta' : undefined}
                    className="absolute inset-y-0 left-0 flex items-center justify-center text-white"
                    style={{ width: tab, background: color, clipPath: 'polygon(0 0, 100% 0, 72% 100%, 0 100%)', cursor: editable ? 'pointer' : 'default' }}>
                    <span className="-ml-[24%]" style={{ fontFamily: FORUM.font, fontSize: big ? 80 : 48, lineHeight: 1 }}>
                      {tf ? (
                        <span className="flex items-center justify-center rounded-full border-[6px] border-white" style={{ width: big ? 110 : 70, height: big ? 110 : 70, fontSize: big ? 62 : 38 }}>{tfIcon(i)}</span>
                      ) : LETTERS[i]}
                    </span>
                  </button>
                  <div className="relative min-w-0 flex-1 text-center" style={{ paddingLeft: tab * 0.8, paddingRight: 24 }}>
                    {editable && !tf
                      ? editableText(opt, (v) => onEdit?.({ optionIndex: i, optionText: v }), { ...dark, fontSize: 40, color: FORUM.text }, `Risposta ${LETTERS[i]}`)
                      : <div className="truncate" style={{ ...dark, color: tf ? tfText(i) : FORUM.text, fontSize: big ? 96 : tf ? 60 : opt.length > 28 ? 32 : 42 }}>{opt}</div>}
                  </div>
                  {count != null && <span className="relative mr-7 tabular-nums" style={{ ...dark, fontSize: 40 }}>{count}</span>}
                  {((showCorrectMark && s.correct === i) || isCorrect) && (
                    <span className="relative mr-5 flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full text-[40px] leading-none text-white shadow-md" style={{ background: FORUM.green }}>✓</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* altri tipi: il contenuto del gioco va in un riquadro verde, leggibile sullo sfondo chiaro */}
        {!hasOptions && (
          <div className={`absolute left-[79px] right-[81px] flex items-center justify-center ${withPic ? 'bottom-[150px] top-[742px]' : 'bottom-[150px] top-[522px]'}`}>
            {body ? (
              <div className="flex max-h-full items-center justify-center rounded-[40px] px-10 py-4" style={{ background: `${FORUM.greenDark}ee` }}>{body}</div>
            ) : (
              <div className="text-center" style={dark}>
                <div style={{ fontSize: withPic ? 60 : 110, lineHeight: 1 }}>{(s.variant && VARIANTS[s.variant]?.icon) || GAME_ICON[s.type] || '🔢'}</div>
                {!withPic && <div style={{ fontSize: 40, fontFamily: FORUM.fontBody }}>{typeLabel(s)}</div>}
                {editable && s.type === 'closest' && <div style={{ fontSize: 34, marginTop: 6 }}>Risposta esatta: {withUnit(s.numericAnswer, s.unit)}{s.noOver ? ' (senza superarlo)' : ''}</div>}
                {editable && s.type === 'buzzer' && <div style={{ fontSize: 34, marginTop: 6 }}>Risposta: {s.answerText || '—'}</div>}
              </div>
            )}
          </div>
        )}
        {overlay ?? (editable ? <ForumTopPills left="Domanda" right="⏱" /> : null)}
      </div>
    </SlideFrame>
  );
}

function Picture({ image, editable, onPick, className }: { image?: string; editable?: boolean; onPick?: () => void; className: string }) {
  if (!image) {
    return (
      <button type="button" onClick={onPick}
        className={`${className} flex flex-col items-center justify-center rounded-[40px] border-4 border-dashed text-[32px]`}
        style={{ borderColor: '#0e825366', color: '#0e8253aa', fontFamily: FORUM.fontBody }}>
        <span style={{ fontSize: 80 }}>🖼️</span>
        Clicca per inserire un'immagine
      </button>
    );
  }
  return (
    <div className={`${className} flex items-center justify-center`}>
      <img src={image} alt="" onClick={editable ? onPick : undefined}
        className={`max-h-full max-w-full rounded-[30px] border-[6px] object-contain shadow-[0_10px_24px_rgba(0,0,0,.18)] ${editable ? 'cursor-pointer' : ''}`}
        style={{ borderColor: FORUM.cream }} />
    </div>
  );
}

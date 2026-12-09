// ForumQuiz Studio: si crea il quiz come una presentazione.
// Struttura: ribbon in alto · miniature a sinistra · diapositiva al centro · proprietà a destra.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Question, QuestionType, Quiz, Settings } from '../../../shared/types';
import { DEFAULT_SETTINGS, TIMED_TYPES, TYPE_INFO, PLUGIN_TYPES, MINI_CONFIG, VARIANTS, miniDefaults, tfLabels, typeLabel, type PluginType, type MiniField, type Variant, type ImgPoint } from '../../../shared/types';
import { hostApi, getHostKey, hostUrl } from '../../lib/host';
import { SlideCanvas, type SlideData } from '../../components/SlideCanvas';
import { MarkedImage, Ring, Dot } from '../../components/MiniPlugins3';
import { readSheet, rowsToQuestions, templateCsv } from '../../lib/sheet';
import { ITALIA_MAP } from '../../../shared/italia';
import { setLook } from '../../lib/look';

const uid = () => Math.random().toString(36).slice(2, 10);
let defaults = { time: DEFAULT_SETTINGS.defaultTime, points: DEFAULT_SETTINGS.defaultPoints };

const ANSWER_TYPES: QuestionType[] = ['choice', 'truefalse', 'fastest'];
const SCORED_ANSWER: QuestionType[] = ['choice', 'truefalse'];

const TYPE_ICON: Record<QuestionType, string> = {
  choice: '🔤', truefalse: '✔️', fastest: '⚡', buzzer: '🔴', closest: '🎯',
  tap: '👆', reaction: '⏱️', rps: '✊', draw: '🎲', info: '🪧', scores: '🏆',
  horse: '🐎', penalty: '⚽', cups: '🥤', wheel: '🎡', rope: '🪢', chrono: '⏲️',
  simon: '🚦', marbles: '🔮', auction: '🔨', cards: '🃏', duel: '🤠', rating: '🎤', clock: '⏰', website: '🌐', spot: '🔍', mappin: '📍',
};

function newQuestion(type: QuestionType = 'choice'): Question {
  const base: Question = { id: uid(), type, text: '', options: [], correct: 0, timeLimit: defaults.time, points: defaults.points };
  switch (type) {
    case 'choice':
    case 'fastest':
      return { ...base, options: ['', '', '', ''], points: type === 'fastest' ? Math.round(defaults.points * 1.5) : defaults.points };
    case 'buzzer':
      return { ...base, timeLimit: 30, penalty: Math.round(defaults.points / 4), answerText: '' };
    case 'closest':
      return { ...base, numericAnswer: 0 };
    case 'tap':
      return { ...base, text: 'Gara di tap: tocca più veloce che puoi!', timeLimit: 10 };
    case 'reaction':
      return { ...base, text: 'Riflessi: tocca appena diventa verde!', timeLimit: 5 };
    case 'draw':
      return { ...base, text: 'Estrazione a sorte', timeLimit: 6, points: 0, mini: miniDefaults('draw') };
    case 'horse':
      return { ...base, text: 'Scegli il tuo cavallo vincente!', timeLimit: 20, mini: miniDefaults('horse') };
    case 'penalty':
      return { ...base, text: 'Dove andrà a finire la palla?', timeLimit: 15, mini: miniDefaults('penalty') };
    case 'cups':
      return { ...base, text: 'Sotto quale coppetta si trova la pallina?', timeLimit: 10, mini: miniDefaults('cups') };
    case 'wheel':
      return { ...base, text: 'Ruota della Fortuna', timeLimit: 0, points: 0, mini: miniDefaults('wheel') };
    case 'rope':
      return { ...base, text: 'Tiro alla Fune: ROSSI contro BLU!', timeLimit: 30, mini: miniDefaults('rope') };
    case 'chrono':
      return { ...base, text: 'Chrono Challenge: conta e premi al momento giusto!', timeLimit: 0, mini: miniDefaults('chrono') };
    case 'simon':
      return { ...base, text: 'Simon: ricorda la sequenza!', timeLimit: 15, points: 500, mini: miniDefaults('simon') };
    case 'marbles':
      return { ...base, text: 'Dove cadrà la biglia?', timeLimit: 15, points: 0, mini: miniDefaults('marbles') };
    case 'auction':
      return { ...base, text: 'Asta Interattiva', timeLimit: 0, points: 0, mini: miniDefaults('auction') };
    case 'cards':
      return { ...base, text: 'Indovina la prossima carta!', timeLimit: 10, points: 1000, mini: miniDefaults('cards') };
    case 'duel':
      return { ...base, text: 'Duello! Chi spara per primo?', timeLimit: 5, points: 300, mini: miniDefaults('duel') };
    case 'rating':
      return { ...base, text: "Valuta l'esibizione", timeLimit: 20, points: 500, mini: miniDefaults('rating') };
    case 'clock':
      return { ...base, text: 'Pausa', timeLimit: 0, points: 0, mini: miniDefaults('clock') };
    case 'website':
      return { ...base, text: 'Sito web', timeLimit: 0, points: 0, mini: miniDefaults('website') };
    case 'rps':
      return { ...base, text: 'Sasso carta forbice contro il banco', timeLimit: 10, rounds: 3, mini: miniDefaults('rps') };
    case 'info':
      return { ...base, text: '', subtitle: '', timeLimit: 0, points: 0 };
    case 'scores':
      return { ...base, text: 'Classifica', timeLimit: 0, points: 0 };
    case 'spot':
      return { ...base, text: 'Trova le differenze!', timeLimit: 60, mini: miniDefaults('spot') };
    case 'mappin':
      return { ...base, text: 'Dove si trova questo posto?', timeLimit: 30, mini: miniDefaults('mappin') };
    default:
      return base;
  }
}

/** sfida a foto/notizie: una domanda vero-falso o più-vicino con scritte e regole proprie */
function newVariant(v: Variant): Question {
  const info = VARIANTS[v];
  const q = newQuestion(info.base);
  return applyVariant(q, v, true);
}

function applyVariant(s: Question, v: Variant, fresh = false): Question {
  const info = VARIANTS[v];
  const prev = s.variant;
  s.type = info.base;
  s.variant = v;
  s.mini = undefined;
  if (fresh || !s.text || (prev && s.text === VARIANTS[prev].text)) s.text = info.text;
  if (info.base === 'truefalse') { s.correct = Math.min(s.correct, 1); s.options = []; }
  if (info.base === 'closest') {
    s.numericAnswer ??= 0;
    s.unit = info.unit;
    s.noOver = info.noOver;
  }
  if (!s.timeLimit) s.timeLimit = defaults.time;
  return s;
}

async function uploadImage(file: File): Promise<string> {
  const r = await hostApi<{ url: string }>('/api/media', { method: 'POST', body: file, headers: { 'content-type': file.type } });
  return r.url;
}

function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/gif';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

// =====================================================================
// Pagina principale: elenco quiz (backstage "File") oppure Studio aperto
// =====================================================================

export function EditorApp() {
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const [open, setOpen] = useState<Quiz | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => hostApi<Quiz[]>('/api/quizzes').then(setQuizzes).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
    hostApi<Settings>('/api/settings').then((st) => { defaults = { time: st.defaultTime, points: st.defaultPoints }; setLook(st.graphicStyle); }).catch(() => {});
  }, [load]);

  if (!getHostKey() || error) return <div className="p-10 text-xl">{error || 'Apri lo Studio dalla regia.'}</div>;
  if (open) return <Studio initial={open} onClose={() => { setOpen(null); load(); }} />;

  const create = () => {
    const now = Date.now();
    setOpen({ id: 'q_' + uid(), title: 'Nuovo quiz', questions: [newQuestion('choice')], createdAt: now, updatedAt: now });
  };

  return (
    <div className="flex h-full bg-[#f3f3f3] text-[#222]">
      <aside className="flex w-56 flex-col gap-1 bg-[#2b579a] p-3 text-white">
        <div className="mb-4 px-2 font-display text-xl">ForumQuiz Studio</div>
        <button className="rounded px-3 py-2 text-left hover:bg-white/15" onClick={create}>📄 Nuovo quiz</button>
        <button className="rounded bg-white/20 px-3 py-2 text-left">📂 Apri</button>
        <button className="rounded px-3 py-2 text-left hover:bg-white/15" onClick={() => window.open(hostUrl('regia'), '_blank')}>🎬 Regia</button>
      </aside>
      <main className="flex-1 overflow-y-auto p-8">
        <h1 className="mb-6 text-3xl font-light">Apri un quiz</h1>
        {!quizzes ? (
          <p className="text-[#666]">Caricamento…</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <button onClick={create} className="flex aspect-video flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#bbb] bg-white text-[#666] hover:border-[#2b579a] hover:text-[#2b579a]">
              <span className="text-5xl">+</span>Nuovo quiz
            </button>
            {[...quizzes].sort((a, b) => b.updatedAt - a.updatedAt).map((q) => (
              <QuizCard key={q.id} quiz={q} onOpen={() => setOpen(structuredClone(q))} onChanged={load} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function QuizCard({ quiz, onOpen, onChanged }: { quiz: Quiz; onOpen: () => void; onChanged: () => void }) {
  const first = quiz.questions[0];
  const duplicate = async () => {
    const copy = { ...structuredClone(quiz), id: 'q_' + uid(), title: quiz.title + ' (copia)' };
    await hostApi(`/api/quizzes/${copy.id}`, { method: 'PUT', body: JSON.stringify(copy) });
    onChanged();
  };
  const remove = async () => {
    if (!confirm(`Eliminare "${quiz.title}"?`)) return;
    await hostApi(`/api/quizzes/${quiz.id}`, { method: 'DELETE' });
    onChanged();
  };
  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/10">
      <button className="block w-full" onClick={onOpen}>
        {first ? <SlideCanvas slide={first as SlideData} className="aspect-video w-full" /> : <div className="aspect-video bg-[#ddd]" />}
      </button>
      <div className="flex items-center gap-2 p-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{quiz.title}</div>
          <div className="text-xs text-[#777]">{quiz.questions.length} diapositive · {new Date(quiz.updatedAt).toLocaleDateString('it-IT')}</div>
        </div>
        <button className="rounded px-2 py-1 text-sm hover:bg-black/5" onClick={duplicate} title="Duplica">⧉</button>
        <button className="rounded px-2 py-1 text-sm hover:bg-black/5" onClick={remove} title="Elimina">🗑</button>
      </div>
    </div>
  );
}

// =====================================================================
// Studio
// =====================================================================

type Tab = 'home' | 'insert' | 'question' | 'design' | 'show';

function Studio({ initial, onClose }: { initial: Quiz; onClose: () => void }) {
  const [quiz, setQuiz] = useState(initial);
  const [sel, setSel] = useState(0);
  const [tab, setTab] = useState<Tab>('home');
  const [saved, setSaved] = useState(true);
  const [status, setStatus] = useState('');
  const undo = useRef<Quiz[]>([]);
  const redo = useRef<Quiz[]>([]);
  const lastPush = useRef(0);

  const q = quiz.questions[sel] as Question | undefined;

  /** ogni modifica passa da qui: storico per annulla/ripeti */
  const update = useCallback((fn: (draft: Quiz) => void) => {
    setQuiz((prev) => {
      const now = Date.now();
      // le modifiche ravvicinate (scrittura) diventano un solo passo di annulla
      if (now - lastPush.current > 800) {
        undo.current.push(prev);
        if (undo.current.length > 100) undo.current.shift();
      }
      lastPush.current = now;
      redo.current = [];
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setSaved(false);
  }, []);
  const updateSlide = useCallback((fn: (s: Question) => void) => update((d) => { if (d.questions[sel]) fn(d.questions[sel]); }), [update, sel]);

  const doUndo = () => {
    const prev = undo.current.pop();
    if (!prev) return;
    redo.current.push(quiz);
    setQuiz(prev);
    setSel((s) => Math.min(s, prev.questions.length - 1));
    setSaved(false);
  };
  const doRedo = () => {
    const next = redo.current.pop();
    if (!next) return;
    undo.current.push(quiz);
    setQuiz(next);
    setSaved(false);
  };

  const save = useCallback(async () => {
    try {
      await hostApi(`/api/quizzes/${quiz.id}`, { method: 'PUT', body: JSON.stringify(quiz) });
      setSaved(true);
      setStatus('Salvato');
      window.setTimeout(() => setStatus(''), 2000);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Errore di salvataggio');
    }
  }, [quiz]);

  const addSlide = (type: QuestionType, variant?: Variant) => {
    const at = sel + 1;
    update((d) => { d.questions.splice(at, 0, variant ? newVariant(variant) : newQuestion(type)); });
    setSel(at);
  };
  const duplicateSlide = () => {
    if (!q) return;
    update((d) => { d.questions.splice(sel + 1, 0, { ...structuredClone(d.questions[sel]), id: uid() }); });
    setSel(sel + 1);
  };
  const deleteSlide = () => {
    if (!q || !confirm('Eliminare la diapositiva?')) return;
    update((d) => { d.questions.splice(sel, 1); });
    setSel(Math.max(0, sel - 1));
  };
  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= quiz.questions.length || from === to) return;
    update((d) => { const [it] = d.questions.splice(from, 1); d.questions.splice(to, 0, it); });
    setSel(to);
  };

  const setImage = async (field: 'image' | 'bgImage') => {
    const f = await pickFile();
    if (!f) return;
    try {
      const url = await uploadImage(f);
      updateSlide((s) => { s[field] = url; });
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Errore upload');
    }
  };

  const importExcel = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.csv,text/csv';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const rows = await readSheet(f);
        const { questions, skipped } = rowsToQuestions(rows, defaults);
        if (!questions.length) {
          alert('Nessuna domanda trovata.' + (skipped.length ? '\n\n' + skipped.slice(0, 10).join('\n') : ''));
          return;
        }
        const at = quiz.questions.length ? sel + 1 : 0;
        update((d) => { d.questions.splice(at, 0, ...questions); });
        setSel(at);
        setStatus(`Importate ${questions.length} diapositive`);
        if (skipped.length) alert(`Importate ${questions.length} diapositive. Righe saltate:\n\n` + skipped.slice(0, 15).join('\n'));
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Errore di lettura del file');
      }
    };
    input.click();
  };

  const downloadTemplate = () => {
    const blob = new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ForumQuiz-modello-domande.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // scorciatoie da tastiera
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = !!(e.target as HTMLElement).closest('input, textarea, select');
      if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); doUndo(); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'y' && !inField) { e.preventDefault(); doRedo(); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'd' && !inField) { e.preventDefault(); duplicateSlide(); }
      else if (!inField && (e.key === 'ArrowDown' || e.key === 'PageDown')) setSel((s) => Math.min(quiz.questions.length - 1, s + 1));
      else if (!inField && (e.key === 'ArrowUp' || e.key === 'PageUp')) setSel((s) => Math.max(0, s - 1));
      else if (!inField && e.key === 'Delete') deleteSlide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => { if (!saved) e.preventDefault(); };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, [saved]);

  const close = () => {
    if (!saved && !confirm('Ci sono modifiche non salvate. Chiudere comunque?')) return;
    onClose();
  };

  const onCanvasEdit = (patch: Partial<SlideData> & { optionIndex?: number; optionText?: string }) => {
    updateSlide((s) => {
      if (patch.optionIndex != null) s.options[patch.optionIndex] = patch.optionText ?? '';
      if (patch.text != null) s.text = patch.text;
      if (patch.subtitle != null) s.subtitle = patch.subtitle;
      if (patch.correct != null) s.correct = patch.correct;
    });
  };

  return (
    <div className="studio flex h-full flex-col bg-[#e9e9e9] text-[#222]">
      {/* barra del titolo */}
      <div className="flex h-9 items-center gap-1 bg-[#2b579a] px-2 text-white">
        <QuickBtn title="Salva (Ctrl+S)" onClick={save}>💾</QuickBtn>
        <QuickBtn title="Annulla (Ctrl+Z)" onClick={doUndo} disabled={!undo.current.length}>↶</QuickBtn>
        <QuickBtn title="Ripeti (Ctrl+Y)" onClick={doRedo} disabled={!redo.current.length}>↷</QuickBtn>
        <input
          className="mx-3 w-80 rounded bg-white/15 px-2 py-0.5 text-sm outline-none focus:bg-white focus:text-black"
          value={quiz.title}
          onChange={(e) => update((d) => { d.title = e.target.value; })}
        />
        <span className="text-xs opacity-80">{status || (saved ? '' : '● modifiche non salvate')}</span>
        <span className="ml-auto text-xs opacity-80">ForumQuiz Studio</span>
      </div>

      {/* ribbon */}
      <div className="border-b border-[#c8c8c8] bg-white">
        <div className="flex items-end gap-0.5 px-2 pt-1 text-sm">
          <button className="rounded-t bg-[#2b579a] px-4 py-1 text-white hover:bg-[#3a68ad]" onClick={close}>File</button>
          {([['home', 'Home'], ['insert', 'Inserisci'], ['question', 'Domanda'], ['design', 'Design'], ['show', 'Quiz Show']] as const).map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-t px-4 py-1 ${tab === k ? 'border border-b-0 border-[#c8c8c8] bg-[#f8f8f8] text-[#2b579a]' : 'hover:bg-[#eef3fa]'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex h-[92px] items-stretch gap-0 overflow-x-auto border-t border-[#c8c8c8] bg-[#f8f8f8] px-1 py-1">
          {tab === 'home' && (
            <>
              <Group label="Diapositive">
                <Big icon="➕" label="Nuova" onClick={() => setTab('insert')} />
                <Small icon="⧉" label="Duplica" onClick={duplicateSlide} disabled={!q} />
                <Small icon="🗑" label="Elimina" onClick={deleteSlide} disabled={!q} />
                <Small icon={q?.hidden ? '👁' : '🙈'} label={q?.hidden ? 'Mostra' : 'Nascondi'} onClick={() => updateSlide((s) => { s.hidden = !s.hidden; })} disabled={!q} />
              </Group>
              <Group label="Ordine">
                <Small icon="⬆" label="Sposta su" onClick={() => moveSlide(sel, sel - 1)} disabled={sel === 0} />
                <Small icon="⬇" label="Sposta giù" onClick={() => moveSlide(sel, sel + 1)} disabled={sel >= quiz.questions.length - 1} />
              </Group>
              <Group label="Modifica">
                <Small icon="↶" label="Annulla" onClick={doUndo} disabled={!undo.current.length} />
                <Small icon="↷" label="Ripeti" onClick={doRedo} disabled={!redo.current.length} />
              </Group>
              <Group label="Immagine">
                <Big icon="🖼️" label={q?.image ? 'Cambia immagine' : 'Immagine'} onClick={() => setImage('image')} disabled={!q} />
                {q?.image && <Small icon="✕" label="Rimuovi" onClick={() => updateSlide((s) => { delete s.image; })} />}
              </Group>
              <Group label="Strumenti">
                <BulkTimeTool onApply={(time, points) => update((d) => {
                  for (const x of d.questions) {
                    if (time != null && ['choice', 'truefalse', 'fastest', 'closest', 'buzzer'].includes(x.type)) x.timeLimit = time;
                    if (points != null && ['choice', 'truefalse', 'closest'].includes(x.type)) x.points = points;
                  }
                })} />
              </Group>
              <Group label="Excel">
                <Big icon="📥" label="Importa da Excel" title="Aggiunge le domande da un file .xlsx o .csv" onClick={importExcel} />
                <Big icon="📄" label="Scarica modello" title="Modello da compilare con Excel" onClick={downloadTemplate} />
              </Group>
              <Group label="File">
                <Big icon="💾" label="Salva" onClick={save} />
              </Group>
            </>
          )}

          {tab === 'insert' && (['Domande', 'Minigiochi', 'Slide'] as const).map((g) => (
            <Group key={g} label={g === 'Slide' ? 'Tabelloni' : g === 'Minigiochi' ? 'Moduli Gioco' : 'Diapositive Quiz'}>
              {(Object.keys(TYPE_INFO) as QuestionType[]).filter((t) => TYPE_INFO[t].group === g).map((t) => (
                <Big key={t} icon={TYPE_ICON[t]} label={TYPE_INFO[t].label} title={TYPE_INFO[t].help} onClick={() => addSlide(t)} />
              ))}
            </Group>
          ))}
          {tab === 'insert' && (
            <Group label="Sfide a foto e notizie">
              {(Object.keys(VARIANTS) as Variant[]).map((v) => (
                <Big key={v} icon={VARIANTS[v].icon} label={VARIANTS[v].label} title={VARIANTS[v].help} onClick={() => addSlide(VARIANTS[v].base, v)} />
              ))}
            </Group>
          )}

          {tab === 'question' && q && (
            <>
              <Group label="Tipologia Domanda">
                {(['choice', 'truefalse', 'fastest', 'buzzer', 'closest'] as QuestionType[]).map((t) => (
                  <Big key={t} icon={TYPE_ICON[t]} label={TYPE_INFO[t].label} active={q.type === t && !q.variant} onClick={() => updateSlide((s) => changeType(s, t))} />
                ))}
              </Group>
              <Group label="Sfide a foto e notizie">
                {(Object.keys(VARIANTS) as Variant[]).map((v) => (
                  <Big key={v} icon={VARIANTS[v].icon} label={VARIANTS[v].label} title={VARIANTS[v].help} active={q.variant === v} onClick={() => updateSlide((s) => changeType(s, `v:${v}`))} />
                ))}
              </Group>
              {(q.type === 'choice' || q.type === 'fastest') && (
                <Group label="Risposte">
                  <Small icon="➕" label="Aggiungi risposta" onClick={() => updateSlide((s) => { if (s.options.length < 6) s.options.push(''); })} disabled={q.options.length >= 6} />
                  <Small icon="➖" label="Rimuovi ultima" onClick={() => updateSlide((s) => { if (s.options.length > 2) { s.options.pop(); if (s.correct >= s.options.length) s.correct = 0; } })} disabled={q.options.length <= 2} />
                  <Small icon="🔀" label={q.shuffle ? 'Mescola: sì' : 'Mescola: no'} active={!!q.shuffle} onClick={() => updateSlide((s) => { s.shuffle = !s.shuffle; })} />
                </Group>
              )}
              {TIMED_TYPES.includes(q.type) && (
                <Group label="Tempistica">
                  <div className="flex flex-col items-center justify-center px-2">
                    <div className="flex items-center gap-1">
                      <button className="rounded px-2 hover:bg-black/10" onClick={() => updateSlide((s) => { s.timeLimit = Math.max(3, s.timeLimit - 5); })}>−</button>
                      <span className="w-14 text-center text-lg font-bold tabular-nums">{q.timeLimit}s</span>
                      <button className="rounded px-2 hover:bg-black/10" onClick={() => updateSlide((s) => { s.timeLimit = Math.min(300, s.timeLimit + 5); })}>+</button>
                    </div>
                    <span className="text-[11px] text-[#555]">Tempo Risposta</span>
                  </div>
                </Group>
              )}
              <Group label="Punti">
                <div className="flex flex-col items-center justify-center px-2">
                  <input type="number" step={100} className="w-24 rounded border border-[#bbb] px-2 py-0.5 text-center" value={q.points} onChange={(e) => updateSlide((s) => { s.points = Math.max(0, Number(e.target.value) || 0); })} />
                  <span className="text-[11px] text-[#555]">Punti</span>
                </div>
              </Group>
            </>
          )}
          {tab === 'question' && !q && <p className="p-4 text-sm text-[#666]">Seleziona una diapositiva.</p>}

          {tab === 'design' && q && (
            <>
              <Group label="Sfondo">
                {BG_PRESETS.map(([a, b], i) => (
                  <button
                    key={i}
                    title="Applica sfondo"
                    onClick={() => updateSlide((s) => { s.bgColor1 = a; s.bgColor2 = b; })}
                    className={`mx-0.5 h-[60px] w-[84px] rounded border-2 ${q.bgColor1 === a && q.bgColor2 === b ? 'border-[#2b579a]' : 'border-transparent'}`}
                    style={{ background: `linear-gradient(160deg, ${a}, ${b})` }}
                  />
                ))}
              </Group>
              <Group label="Colori">
                <ColorPick label="Sopra" value={q.bgColor1 ?? '#1b2a8f'} onChange={(v) => updateSlide((s) => { s.bgColor1 = v; })} />
                <ColorPick label="Sotto" value={q.bgColor2 ?? '#2a1fd6'} onChange={(v) => updateSlide((s) => { s.bgColor2 = v; })} />
              </Group>
              <Group label="Immagine Sfondo">
                <Small icon="🖼️" label="Seleziona…" onClick={() => setImage('bgImage')} />
                <Small icon="✕" label="Elimina sfondo" onClick={() => updateSlide((s) => { delete s.bgImage; })} disabled={!q.bgImage} />
              </Group>
              <Group label="Layout Risposte">
                {([['auto', 'Automatico'], ['list', 'Lista'], ['grid', 'Griglia']] as const).map(([k, l]) => (
                  <Small key={k} icon={k === 'grid' ? '▦' : k === 'list' ? '☰' : '✨'} label={l} active={(q.layout ?? 'auto') === k} onClick={() => updateSlide((s) => { s.layout = k; })} />
                ))}
              </Group>
              <Group label="Applica">
                <Big icon="📋" label="Sfondo a tutte" onClick={() => update((d) => { for (const x of d.questions) { x.bgColor1 = q.bgColor1; x.bgColor2 = q.bgColor2; x.bgImage = q.bgImage; } })} />
              </Group>
            </>
          )}

          {tab === 'show' && (
            <>
              <Group label="Avvia">
                <Big icon="🎬" label="Apri Regia" onClick={() => window.open(hostUrl('regia'), '_blank')} />
                <Big icon="📺" label="Maxischermo" onClick={() => window.open(hostUrl('show'), '_blank')} />
              </Group>
              <Group label="Configura">
                <Big icon="⚙️" label="Impostazioni" title="Le impostazioni globali sono nella Regia, scheda Impostazioni" onClick={() => window.open(hostUrl('regia') + '#settings', '_blank')} />
              </Group>
            </>
          )}
        </div>
      </div>

      {/* corpo: miniature · diapositiva · proprietà */}
      <div className="flex min-h-0 flex-1">
        <Thumbnails quiz={quiz} sel={sel} onSelect={setSel} onAdd={() => setTab('insert')} onMove={moveSlide} />

        <main className="flex min-w-0 flex-1 flex-col p-5">
          {q ? (
            <>
              <SlideCanvas
                slide={q as SlideData}
                editable
                showCorrectMark
                onEdit={onCanvasEdit}
                onPickImage={() => setImage('image')}
                className="min-h-0 flex-1 drop-shadow-[0_4px_12px_rgba(0,0,0,.25)]"
              />
              <div className="mt-2 text-center text-xs text-[#666]">
                {q.hidden && <b className="mr-2 text-[#c00]">DIAPOSITIVA NASCOSTA ·</b>}
                {q.variant ? VARIANTS[q.variant].help : TYPE_INFO[q.type].help}
                {ANSWER_TYPES.includes(q.type) && ' · Clicca sulla lettera per scegliere la risposta corretta.'}
              </div>
            </>
          ) : (
            <div className="m-auto text-center text-[#666]">
              <p className="mb-3">Il quiz è vuoto.</p>
              <button className="rounded bg-[#2b579a] px-4 py-2 text-white" onClick={() => setTab('insert')}>Inserisci una diapositiva</button>
            </div>
          )}
        </main>

        {q && <PropertyPanel q={q} index={sel} onChange={updateSlide} onImage={setImage} />}
      </div>

      {/* barra di stato */}
      <div className="flex h-6 items-center bg-[#2b579a] px-3 text-xs text-white">
        <span>Diapositiva {quiz.questions.length ? sel + 1 : 0} di {quiz.questions.length}</span>
        <span className="ml-auto opacity-80">Ctrl+S salva · Ctrl+Z annulla · Ctrl+D duplica · Canc elimina · ↑↓ naviga</span>
      </div>
    </div>
  );
}

const BG_PRESETS: [string, string][] = [
  ['#1b2a8f', '#2a1fd6'], ['#5b0f8a', '#b0127a'], ['#0c5a3a', '#13a36b'], ['#8a1010', '#e0491a'],
  ['#0b0b1a', '#2a2a55'], ['#0b4f8a', '#11a3d6'], ['#4a3200', '#c98a00'],
];

/** t: un tipo, oppure "v:fact" ecc. per le sfide a foto e notizie */
function changeType(s: Question, t: QuestionType | `v:${Variant}`) {
  if (t.startsWith('v:')) { applyVariant(s, t.slice(2) as Variant); return; }
  t = t as QuestionType;
  if (s.variant) {
    // si torna al tipo normale: via le scritte e le regole della sfida
    if (s.text === VARIANTS[s.variant].text) s.text = '';
    s.variant = undefined;
    s.unit = undefined;
    s.noOver = undefined;
  }
  const fresh = newQuestion(t);
  s.type = t;
  if ((t === 'choice' || t === 'fastest') && s.options.length < 2) s.options = fresh.options;
  if (t === 'truefalse') s.correct = Math.min(s.correct, 1);
  if (t === 'closest') s.numericAnswer ??= 0;
  if (t === 'buzzer') { s.penalty ??= fresh.penalty; s.answerText ??= ''; }
  if (t === 'rps') s.rounds ??= 3;
  if (MINI_CONFIG[t]) {
    s.mini = { ...miniDefaults(t as PluginType), ...(s.type === t ? s.mini : {}) };
    if (!s.text) s.text = fresh.text;
    s.timeLimit = fresh.timeLimit || s.timeLimit;
  }
  if (!TIMED_TYPES.includes(t)) s.timeLimit = fresh.timeLimit;
}

// ---------------- ribbon ----------------

function QuickBtn({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} className="rounded px-2 text-base hover:bg-white/20 disabled:opacity-40">{children}</button>;
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col border-r border-[#d6d6d6] px-1">
      <div className="flex flex-1 items-center gap-0.5">{children}</div>
      <div className="text-center text-[11px] text-[#555]">{label}</div>
    </div>
  );
}

function Big({ icon, label, onClick, disabled, active, title }: { icon: string; label: string; onClick: () => void; disabled?: boolean; active?: boolean; title?: string }) {
  return (
    <button
      title={title ?? label}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-[64px] w-[76px] flex-col items-center justify-center gap-0.5 rounded px-1 text-center text-[11px] leading-tight hover:bg-[#dce8f7] disabled:opacity-40 ${active ? 'bg-[#cfe0f5] ring-1 ring-[#2b579a]' : ''}`}
    >
      <span className="text-[24px] leading-none">{icon}</span>
      <span className="line-clamp-2">{label}</span>
    </button>
  );
}

function Small({ icon, label, onClick, disabled, active }: { icon: string; label: string; onClick: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex h-[20px] items-center gap-1.5 whitespace-nowrap rounded px-1.5 text-[12px] hover:bg-[#dce8f7] disabled:opacity-40 ${active ? 'bg-[#cfe0f5]' : ''}`}
      style={{ height: 'auto', minHeight: 20 }}
    >
      <span className="w-4 text-center">{icon}</span>{label}
    </button>
  );
}

function ColorPick({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col items-center gap-1 px-2 text-[11px]">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-[#bbb]" />
      {label}
    </label>
  );
}

function BulkTimeTool({ onApply }: { onApply: (time: number | null, points: number | null) => void }) {
  const [time, setTime] = useState('');
  const [points, setPoints] = useState('');
  return (
    <div className="flex flex-col gap-1 px-1 text-[12px]">
      <div className="flex items-center gap-1">
        <input className="w-16 rounded border border-[#bbb] px-1" placeholder="secondi" type="number" value={time} onChange={(e) => setTime(e.target.value)} />
        <input className="w-20 rounded border border-[#bbb] px-1" placeholder="punti" type="number" value={points} onChange={(e) => setPoints(e.target.value)} />
      </div>
      <button
        className="rounded bg-[#dce8f7] px-2 hover:bg-[#cfe0f5] disabled:opacity-40"
        disabled={!time && !points}
        onClick={() => {
          onApply(time ? Math.max(3, Math.min(300, Number(time))) : null, points ? Math.max(0, Number(points)) : null);
          setTime('');
          setPoints('');
        }}
      >
        Applica a tutte le domande
      </button>
    </div>
  );
}

// ---------------- miniature ----------------

function Thumbnails({ quiz, sel, onSelect, onAdd, onMove }: {
  quiz: Quiz; sel: number; onSelect: (i: number) => void; onAdd: () => void; onMove: (from: number, to: number) => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const selRef = useRef<HTMLDivElement>(null);
  useEffect(() => { selRef.current?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  let qNum = 0;
  return (
    <aside className="flex w-[210px] shrink-0 flex-col gap-2 overflow-y-auto border-r border-[#c8c8c8] bg-[#f3f3f3] p-2">
      {quiz.questions.map((x, i) => {
        const isQ = !['info', 'scores'].includes(x.type);
        if (isQ) qNum++;
        return (
          <div
            key={x.id}
            ref={i === sel ? selRef : undefined}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (drag != null) onMove(drag, i); setDrag(null); }}
            onClick={() => onSelect(i)}
            className="flex cursor-pointer gap-1"
          >
            <div className="w-6 shrink-0 pt-1 text-right text-xs leading-tight text-[#444]">
              <div className="font-bold">{i + 1}</div>
              {isQ && <div className="text-[10px] text-[#777]">Q{qNum}</div>}
            </div>
            <div className={`relative min-w-0 flex-1 rounded-sm ${i === sel ? 'ring-[3px] ring-[#2b579a]' : 'ring-1 ring-black/15 hover:ring-[#7da2d6]'}`} style={{ opacity: x.hidden ? 0.45 : 1 }}>
              <SlideCanvas slide={x as SlideData} className="pointer-events-none aspect-video w-full" />
              <span className="absolute bottom-0.5 left-0.5 rounded bg-black/55 px-1 text-[9px] text-white">{typeLabel(x)}</span>
              {x.hidden && <span className="absolute right-0.5 top-0.5 rounded bg-[#c00] px-1 text-[9px] text-white">nascosta</span>}
            </div>
          </div>
        );
      })}
      <button onClick={onAdd} className="mx-auto mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#2e9e3e] text-2xl text-white shadow hover:bg-[#33b045]" title="Nuova diapositiva">+</button>
    </aside>
  );
}

// ---------------- pannello proprietà ----------------

type PropKind = 'number' | 'toggle' | 'select' | 'text' | 'textarea' | 'optional-number' | 'image' | 'custom';
interface PropDef {
  section: string;
  label: string;
  kind: PropKind;
  get: (q: Question) => unknown;
  set: (q: Question, v: any) => void;
  when?: (q: Question) => boolean;
  options?: (q: Question) => { value: string; label: string }[];
  placeholder?: string;
  suffix?: string;
  hint?: string;
  /** kind 'custom': disegna il controllo */
  render?: (q: Question, onChange: (fn: (s: Question) => void) => void) => React.ReactNode;
}

const is = (...t: QuestionType[]) => (q: Question) => t.includes(q.type);

const PROPS: PropDef[] = [
  // Diapositiva
  {
    section: 'Diapositiva', label: 'Tipo', kind: 'select', get: (q) => (q.variant ? `v:${q.variant}` : q.type), set: (q, v) => changeType(q, v),
    options: () => [
      ...(Object.keys(TYPE_INFO) as QuestionType[]).map((t) => ({ value: t, label: `${TYPE_INFO[t].group} · ${TYPE_INFO[t].label}` })),
      ...(Object.keys(VARIANTS) as Variant[]).map((v) => ({ value: `v:${v}`, label: `Sfide a foto · ${VARIANTS[v].label}` })),
    ],
  },
  { section: 'Diapositiva', label: 'Modalità Mescola', kind: 'toggle', get: (q) => !!q.shuffle, set: (q, v) => { q.shuffle = v; }, when: is('choice', 'fastest'), hint: 'Ordine delle risposte casuale a ogni partita' },
  { section: 'Diapositiva', label: 'Diapositiva nascosta', kind: 'toggle', get: (q) => !!q.hidden, set: (q, v) => { q.hidden = v; }, hint: 'Non viene giocata durante lo show' },
  { section: 'Diapositiva', label: 'Note', kind: 'textarea', get: (q) => q.notes ?? '', set: (q, v) => { q.notes = v; }, hint: 'Visibili solo al presentatore in regia' },
  // Testo
  { section: 'Testo', label: 'Sottotitolo', kind: 'text', get: (q) => q.subtitle ?? '', set: (q, v) => { q.subtitle = v; }, when: is('info') },
  // Tempistica
  { section: 'Tempistica', label: 'Tempo Risposta', kind: 'number', suffix: 's', get: (q) => q.timeLimit, set: (q, v) => { q.timeLimit = Math.max(3, Math.min(300, v || 3)); }, when: (q) => TIMED_TYPES.includes(q.type) },
  { section: 'Tempistica', label: 'Ritardo Risposte', kind: 'optional-number', suffix: 's', placeholder: 'globale', get: (q) => q.delay, set: (q, v) => { q.delay = v; }, when: (q) => !['info', 'scores'].includes(q.type), hint: 'Secondi in cui si legge la domanda prima che si aprano le risposte' },
  { section: 'Tempistica', label: 'Nascondi il Countdown', kind: 'toggle', get: (q) => !!q.hideCountdown, set: (q, v) => { q.hideCountdown = v; }, when: (q) => TIMED_TYPES.includes(q.type) },
  { section: 'Tempistica', label: 'Tempo Auto Avanzamento', kind: 'optional-number', suffix: 's', placeholder: 'manuale', get: (q) => q.autoAdvance, set: (q, v) => { q.autoAdvance = v; }, when: is('info') },
  // Risposte
  { section: 'Risposte', label: 'Risposta Corretta', kind: 'select', get: (q) => String(q.correct), set: (q, v) => { q.correct = Number(v); }, when: is('choice', 'fastest', 'truefalse'), options: (q) => (q.type === 'truefalse' ? tfLabels(q) : q.options).map((o, i) => ({ value: String(i), label: `${'ABCDEF'[i]} · ${o || '(vuota)'}` })) },
  { section: 'Risposte', label: 'Risposta esatta (numero)', kind: 'number', get: (q) => q.numericAnswer ?? 0, set: (q, v) => { q.numericAnswer = v; }, when: is('closest') },
  { section: 'Risposte', label: 'Unità di misura', kind: 'text', get: (q) => q.unit ?? '', set: (q, v) => { q.unit = String(v).slice(0, 12) || undefined; }, when: is('closest'), hint: 'Mostrata accanto al numero, es. € o km' },
  { section: 'Risposte', label: 'Foto a caso', kind: 'custom', when: (q) => q.variant === 'year', get: () => '', set: () => {}, hint: 'Pesca da Wikimedia Commons una foto scattata in Italia con l\'anno certo (dal 1900 a oggi) e imposta da solo l\'anno giusto (serve internet solo adesso)',
    render: (x, onChange) => <RandomYearButton q={x} onPick={(r) => onChange((s) => { s.image = r.image; s.numericAnswer = r.year; s.text = 'In che anno è stata scattata questa foto?'; s.credit = r.credit; s.notes = r.note; })} /> },
  { section: 'Risposte', label: 'Immagine a caso', kind: 'custom', when: (q) => q.variant === 'aireal', get: () => '', set: () => {}, hint: 'Pesca da Wikimedia Commons un\'immagine AI o una foto vera (serve internet solo adesso) e imposta da solo la risposta giusta',
    render: (x, onChange) => <RandomAiButton q={x} onPick={(r) => onChange((s) => { s.image = r.image; s.correct = r.ai ? 0 : 1; s.credit = r.credit; s.notes = r.note; })} /> },
  { section: 'Risposte', label: 'Crediti immagine', kind: 'text', when: (q) => !!q.image && (q.type === 'truefalse' || q.type === 'choice'), get: (q) => q.credit ?? '', set: (q, v) => { q.credit = String(v) || undefined; }, hint: 'Autore e licenza: compaiono in piccolo sul maxischermo solo alla rivelazione' },
  { section: 'Risposte', label: 'Senza superarlo', kind: 'toggle', get: (q) => !!q.noOver, set: (q, v) => { q.noOver = v || undefined; }, when: is('closest'), hint: 'Vince chi si avvicina di più senza superare il valore giusto (come "Il prezzo è giusto")' },
  { section: 'Risposte', label: 'Risposta (per il presentatore)', kind: 'text', get: (q) => q.answerText ?? '', set: (q, v) => { q.answerText = v; }, when: is('buzzer') },
  { section: 'Risposte', label: 'Risposta Rivedibile', kind: 'toggle', get: (q) => !!q.revisable, set: (q, v) => { q.revisable = v; }, when: is('choice', 'truefalse', 'closest'), hint: 'Il giocatore può cambiare risposta finché il tempo non scade' },
  { section: 'Risposte', label: 'Numero Round', kind: 'number', get: (q) => q.rounds ?? 3, set: (q, v) => { q.rounds = Math.max(1, Math.min(10, v || 1)); }, when: is('rps') },
  // Punti
  { section: 'Punti', label: 'Punti a inizio tempo', kind: 'number', get: (q) => q.points, set: (q, v) => { q.points = Math.max(0, v || 0); }, when: (q) => !['info', 'scores'].includes(q.type) },
  { section: 'Punti', label: 'Punti a fine tempo', kind: 'optional-number', placeholder: 'globale', get: (q) => q.pointsLow, set: (q, v) => { q.pointsLow = v; }, when: is(...SCORED_ANSWER), hint: 'Punti a chi risponde giusto all\'ultimo secondo' },
  { section: 'Punti', label: 'Punti Risposta Errata', kind: 'optional-number', placeholder: '0', get: (q) => q.wrongPenalty, set: (q, v) => { q.wrongPenalty = v; }, when: is('choice', 'truefalse', 'fastest'), hint: 'Punti tolti a chi sbaglia' },
  { section: 'Punti', label: 'Punti Nessuna Risposta', kind: 'optional-number', placeholder: '0', get: (q) => q.noAnswerPenalty, set: (q, v) => { q.noAnswerPenalty = v; }, when: is(...SCORED_ANSWER), hint: 'Punti tolti a chi non risponde' },
  { section: 'Punti', label: 'Penalità buzzer', kind: 'number', get: (q) => q.penalty ?? 0, set: (q, v) => { q.penalty = Math.max(0, v || 0); }, when: is('buzzer') },
  // Bonus velocità
  ...[0, 1, 2].map((i): PropDef => ({
    section: 'Bonus Velocità', label: `Punti Bonus ${i + 1}°`, kind: 'optional-number', placeholder: '0',
    get: (q) => q.bonus?.[i] || undefined,
    set: (q, v) => { const b = q.bonus ?? [0, 0, 0]; b[i] = v ?? 0; q.bonus = b.some((x) => x) ? b : undefined; },
    when: is(...SCORED_ANSWER),
    hint: i === 0 ? 'Punti extra ai primi tre che rispondono correttamente' : undefined,
  })),
  // Riscontro
  { section: 'Riscontro', label: 'Mostra Risposta Corretta', kind: 'toggle', get: (q) => !q.hideCorrect, set: (q, v) => { q.hideCorrect = !v; }, when: is('choice', 'fastest', 'truefalse') },
  { section: 'Riscontro', label: 'Nessun Feedback Individuale', kind: 'toggle', get: (q) => !!q.noIndividualFeedback, set: (q, v) => { q.noIndividualFeedback = v; }, when: (q) => !['info', 'scores'].includes(q.type), hint: 'I telefoni non mostrano giusto/sbagliato' },
  // Sfondo
  { section: 'Sfondo', label: 'Immagine', kind: 'image', get: (q) => q.image, set: (q, v) => { q.image = v; } },
  { section: 'Sfondo', label: 'Immagine Sfondo', kind: 'image', get: (q) => q.bgImage, set: (q, v) => { q.bgImage = v; } },
];

function PropertyPanel({ q, index, onChange, onImage }: { q: Question; index: number; onChange: (fn: (s: Question) => void) => void; onImage: (f: 'image' | 'bgImage') => void }) {
  const [search, setSearch] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const all = useMemo(() => [...PROPS, ...miniProps(q)], [q]);
  const visible = useMemo(
    () => all.filter((p) => (!p.when || p.when(q)) && (!search || p.label.toLowerCase().includes(search.toLowerCase()) || p.section.toLowerCase().includes(search.toLowerCase()))),
    [q, search, all],
  );
  const sections = [...new Set(visible.map((p) => p.section))];

  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-[#c8c8c8] bg-white">
      <div className="flex items-center gap-3 border-b border-[#e3e3e3] p-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e6eef9] text-lg">{TYPE_ICON[q.type]}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <b>{TYPE_INFO[q.type].group === 'Domande' ? 'Domanda' : TYPE_INFO[q.type].group === 'Minigiochi' ? 'Modulo Gioco' : 'Tabellone'}</b>
            <span className="rounded bg-[#e6eef9] px-1.5 text-[11px] text-[#2b579a]">{typeLabel(q)}</span>
          </div>
          <div className="truncate text-xs text-[#777]">{q.text || '—'} · n. {index + 1}</div>
        </div>
      </div>
      <div className="p-2">
        <input className="w-full rounded border border-[#ccc] px-2 py-1 text-sm outline-none focus:border-[#2b579a]" placeholder="🔍 Cerca proprietà" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="flex-1 overflow-y-auto pb-6">
        {sections.map((sec) => (
          <div key={sec}>
            <button
              className="flex w-full items-center gap-1 border-t border-[#eee] px-3 py-2 text-left text-sm font-bold text-[#333] hover:bg-[#f5f8fc]"
              onClick={() => setClosed((c) => ({ ...c, [sec]: !c[sec] }))}
            >
              <span className="w-3 text-[10px]">{closed[sec] ? '▶' : '▼'}</span>{sec}
            </button>
            {!closed[sec] && visible.filter((p) => p.section === sec).map((p) => (
              <PropRow key={p.label} p={p} q={q} onChange={onChange} onImage={onImage} />
            ))}
          </div>
        ))}
        {!sections.length && <p className="p-4 text-sm text-[#777]">Nessuna proprietà trovata.</p>}
      </div>
    </aside>
  );
}

function PropRow({ p, q, onChange, onImage }: { p: PropDef; q: Question; onChange: (fn: (s: Question) => void) => void; onImage: (f: 'image' | 'bgImage') => void }) {
  const v = p.get(q);
  const set = (val: unknown) => onChange((s) => p.set(s, val));
  let control: React.ReactNode = null;
  const inputCls = 'w-full rounded border border-[#ccc] px-2 py-1 text-sm outline-none focus:border-[#2b579a]';
  switch (p.kind) {
    case 'toggle':
      control = (
        <button onClick={() => set(!v)} className={`relative h-5 w-9 rounded-full transition-colors ${v ? 'bg-[#2b6fd6]' : 'bg-[#bbb]'}`}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${v ? 'left-[18px]' : 'left-0.5'}`} />
        </button>
      );
      break;
    case 'number':
      control = (
        <div className="flex items-center gap-1">
          <input type="number" className={inputCls} value={Number(v)} onChange={(e) => set(Number(e.target.value))} />
          {p.suffix && <span className="text-xs text-[#777]">{p.suffix}</span>}
        </div>
      );
      break;
    case 'optional-number':
      control = (
        <div className="flex items-center gap-1">
          <input
            type="number"
            className={inputCls}
            placeholder={p.placeholder}
            value={v == null ? '' : Number(v)}
            onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))}
          />
          {p.suffix && <span className="text-xs text-[#777]">{p.suffix}</span>}
        </div>
      );
      break;
    case 'text':
      control = <input className={inputCls} value={String(v ?? '')} onChange={(e) => set(e.target.value)} />;
      break;
    case 'textarea':
      control = <textarea className={`${inputCls} min-h-16`} value={String(v ?? '')} onChange={(e) => set(e.target.value)} />;
      break;
    case 'select':
      control = (
        <select className={inputCls} value={String(v)} onChange={(e) => set(e.target.value)}>
          {p.options?.(q).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
      break;
    case 'image': {
      const field = p.label === 'Immagine' ? 'image' : 'bgImage';
      control = (
        <div className="flex items-center gap-1">
          {v ? <img src={String(v)} className="h-8 w-12 rounded object-cover" alt="" /> : <span className="text-xs text-[#999]">nessuna</span>}
          <button className="ml-auto rounded border border-[#ccc] px-2 py-0.5 text-xs hover:bg-[#eef3fa]" onClick={() => onImage(field)}>Sfoglia…</button>
          {!!v && <button className="rounded border border-[#ccc] px-2 py-0.5 text-xs hover:bg-[#fdecec]" onClick={() => set(undefined)}>✕</button>}
        </div>
      );
      break;
    }
  }
  if (p.kind === 'custom') control = p.render!(q, onChange);
  const wide = p.kind === 'textarea' || p.kind === 'image' || p.kind === 'custom';
  return (
    <div className={`px-3 py-1.5 ${wide ? '' : 'flex items-center gap-2'}`} title={p.hint}>
      <span className={`text-[13px] text-[#333] ${wide ? 'mb-1 block' : 'w-[140px] shrink-0'}`}>{p.label}</span>
      <div className={wide ? '' : 'flex min-w-0 flex-1 justify-end'}>{control}</div>
      {p.hint && wide && <span className="mt-0.5 block text-[11px] text-[#888]">{p.hint}</span>}
    </div>
  );
}

/** proprietà del Modulo Gioco generate dallo schema MINI_CONFIG */
function miniProps(q: Question): PropDef[] {
  const fields = MINI_CONFIG[q.type];
  if (!fields) return [];
  const extra: PropDef[] = q.type === 'mappin' ? [{
    section: 'Modulo Gioco', label: 'Luogo a caso in Italia', kind: 'custom', hint: 'Pesca una foto vera di un posto italiano da Wikimedia Commons (serve internet solo adesso) e segna da solo il punto giusto sulla mappa dell\'Italia',
    get: () => '', set: () => {},
    render: (x, onChange) => <RandomPlaceButton q={x} onPick={(r) => onChange((s) => { s.image = r.image; s.mini = { ...(s.mini ?? {}), map: r.map, kmWidth: r.kmWidth, target: r.target, place: r.place, credit: r.credit }; })} />,
  }] : [];
  return [...extra, ...fields.map((f: MiniField): PropDef => {
    const get = (x: Question) => (x.mini ?? {})[f.key] ?? f.def;
    const set = (x: Question, v: unknown) => { x.mini = { ...(x.mini ?? {}), [f.key]: v }; };
    switch (f.kind) {
      case 'number':
        return { section: 'Modulo Gioco', label: f.label, kind: 'number', hint: f.hint, get, set: (x, v) => set(x, Math.max(f.min ?? -1e9, Math.min(f.max ?? 1e9, Number(v) || 0))) };
      case 'toggle':
        return { section: 'Modulo Gioco', label: f.label, kind: 'toggle', hint: f.hint, get: (x) => !!get(x), set };
      case 'select':
        return { section: 'Modulo Gioco', label: f.label, kind: 'select', hint: f.hint, get: (x) => String(get(x)), set, options: () => f.options ?? [] };
      case 'list':
        return { section: 'Modulo Gioco', label: f.label, kind: 'textarea', hint: f.hint, get: (x) => (get(x) as string[]).join('\n'), set: (x, v) => set(x, String(v).split('\n')) };
      case 'image':
        return {
          section: 'Modulo Gioco', label: f.label, kind: 'custom', hint: f.hint, get, set,
          render: (x, onChange) => <MiniImageField value={String(get(x) || '')} onSet={(url) => onChange((s) => set(s, url))} />,
        };
      case 'spots':
      case 'pin': {
        const srcOf = (x: Question) => (f.of === 'image' || !f.of ? x.image : String((x.mini ?? {})[f.of] || '')) || '';
        return {
          section: 'Modulo Gioco', label: f.label, kind: 'custom', hint: f.hint, get, set,
          render: (x, onChange) => (
            <PointsField
              src={srcOf(x)}
              single={f.kind === 'pin'}
              value={f.kind === 'pin' ? (get(x) ? [get(x) as ImgPoint] : []) : ((get(x) as ImgPoint[]) ?? [])}
              radius={f.kind === 'spots' ? Number((x.mini ?? {}).radius ?? 7) / 100 : 0.012}
              onSet={(pts) => onChange((s) => set(s, f.kind === 'pin' ? pts[0] ?? null : pts))}
            />
          ),
        };
      }
      default:
        return { section: 'Modulo Gioco', label: f.label, kind: 'text', hint: f.hint, get: (x) => String(get(x) ?? ''), set };
    }
    })];
}

// ---------------- immagini e punti dei Moduli Gioco ----------------

/** AI o realtà?: pesca un'immagine a caso (AI o vera) */
/** Indovina l'anno: pesca una foto datata scattata in Italia e imposta l'anno giusto */
function RandomYearButton({ q, onPick }: { q: Question; onPick: (r: { image: string; year: number; credit: string; note: string }) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { onPick(await hostApi('/api/random-yearphoto', { method: 'POST' })); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Errore'); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <button disabled={busy} className="w-full rounded border border-[#2b579a] bg-[#eef3fa] px-2 py-1 text-xs font-bold text-[#2b579a] hover:bg-[#dde8f6] disabled:opacity-60" onClick={go}>
        {busy ? '⏳ Cerco una foto…' : q.image ? '🎲 Cambia foto a caso' : '🎲 Foto d\'epoca a caso'}
      </button>
      {err && <span className="mt-1 block text-[11px] text-[#c00]">{err}</span>}
    </div>
  );
}

function RandomAiButton({ q, onPick }: { q: Question; onPick: (r: { image: string; ai: boolean; credit: string; note: string }) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { onPick(await hostApi('/api/random-aireal', { method: 'POST' })); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Errore'); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <button disabled={busy} className="w-full rounded border border-[#2b579a] bg-[#eef3fa] px-2 py-1 text-xs font-bold text-[#2b579a] hover:bg-[#dde8f6] disabled:opacity-60" onClick={go}>
        {busy ? '⏳ Cerco un\'immagine…' : q.image ? '🎲 Cambia immagine a caso' : '🎲 Immagine a caso'}
      </button>
      {err && <span className="mt-1 block text-[11px] text-[#c00]">{err}</span>}
    </div>
  );
}

interface RandomPlace { image: string; map: string; kmWidth: number; target: ImgPoint & { a: number }; place: string; credit: string }

/** Indovina il luogo: pesca una foto a caso in Italia e prepara mappa, punto giusto, nome e crediti */
function RandomPlaceButton({ q, onPick }: { q: Question; onPick: (r: RandomPlace) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    const map = String((q.mini ?? {}).map || '');
    if (map && map !== ITALIA_MAP && !confirm('Questa domanda usa una mappa tua: il luogo a caso la sostituisce con la mappa dell\'Italia. Continuare?')) return;
    setBusy(true); setErr('');
    try { onPick(await hostApi<RandomPlace>('/api/random-place', { method: 'POST' })); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Errore'); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <button disabled={busy} className="w-full rounded border border-[#2b579a] bg-[#eef3fa] px-2 py-1 text-xs font-bold text-[#2b579a] hover:bg-[#dde8f6] disabled:opacity-60" onClick={go}>
        {busy ? '⏳ Cerco un posto…' : q.image ? '🎲 Cambia luogo a caso' : '🎲 Luogo a caso'}
      </button>
      {err && <span className="mt-1 block text-[11px] text-[#c00]">{err}</span>}
    </div>
  );
}

function MiniImageField({ value, onSet }: { value: string; onSet: (url: string) => void }) {
  const browse = async () => {
    const f = await pickFile();
    if (!f) return;
    try { onSet(await uploadImage(f)); } catch (e) { alert(e instanceof Error ? e.message : 'Errore upload'); }
  };
  return (
    <div className="flex items-center gap-1">
      {value ? <img src={value} className="h-8 w-12 rounded object-cover" alt="" /> : <span className="text-xs text-[#999]">nessuna</span>}
      <button className="ml-auto rounded border border-[#ccc] px-2 py-0.5 text-xs hover:bg-[#eef3fa]" onClick={browse}>Sfoglia…</button>
      {!!value && <button className="rounded border border-[#ccc] px-2 py-0.5 text-xs hover:bg-[#fdecec]" onClick={() => onSet('')}>✕</button>}
    </div>
  );
}

/** riepilogo dei punti segnati + pulsante che apre la foto grande per segnarli */
function PointsField({ src, single, value, radius, onSet }: { src: string; single: boolean; value: ImgPoint[]; radius: number; onSet: (pts: ImgPoint[]) => void }) {
  const [open, setOpen] = useState(false);
  if (!src) return <span className="text-xs text-[#c00]">Prima carica la foto qui sopra</span>;
  return (
    <div className="flex items-center gap-2">
      <span className={`text-xs ${value.length ? 'text-[#2e7d32]' : 'text-[#c00]'}`}>
        {single ? (value.length ? 'Punto segnato ✓' : 'Nessun punto segnato') : `${value.length} ${value.length === 1 ? 'differenza segnata' : 'differenze segnate'}`}
      </span>
      <button className="ml-auto rounded border border-[#2b579a] bg-[#eef3fa] px-2 py-0.5 text-xs font-bold text-[#2b579a] hover:bg-[#dde8f6]" onClick={() => setOpen(true)}>
        {single ? '📍 Segna sulla mappa…' : '🔍 Segna sulla foto…'}
      </button>
      {open && <MarkerDialog src={src} single={single} initial={value} radius={radius} onClose={() => setOpen(false)} onSave={(p) => { onSet(p); setOpen(false); }} />}
    </div>
  );
}

function MarkerDialog({ src, single, initial, radius, onClose, onSave }: {
  src: string; single: boolean; initial: ImgPoint[]; radius: number; onClose: () => void; onSave: (p: ImgPoint[]) => void;
}) {
  const [pts, setPts] = useState<ImgPoint[]>(initial);
  const [aspect, setAspect] = useState(0.75);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setAspect(img.naturalHeight / Math.max(1, img.naturalWidth));
    img.src = src;
  }, [src]);
  const tap = (p: { x: number; y: number }) => {
    const pt = { x: +p.x.toFixed(4), y: +p.y.toFixed(4), a: +aspect.toFixed(4) };
    if (single) return setPts([pt]);
    // clic su un cerchio già segnato: lo toglie
    const hit = pts.findIndex((d) => Math.hypot(d.x - p.x, (d.y - p.y) * aspect) <= Math.max(radius, 0.02));
    if (hit >= 0) setPts(pts.filter((_, i) => i !== hit));
    else setPts([...pts, pt]);
  };
  // l'altezza della foto rispetto alla larghezza va salvata su ogni punto (serve al server per le distanze)
  const save = () => onSave(pts.map((d) => ({ ...d, a: +aspect.toFixed(4) })));
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#101018]/95 p-6" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="mb-3 flex items-center gap-3 text-white">
        <b className="text-lg">{single ? 'Clicca sulla mappa nel punto giusto' : 'Clicca sulla foto dove sono le differenze'}</b>
        <span className="text-sm opacity-80">{single ? 'Un nuovo clic sposta il punto.' : `Clicca su un cerchio per toglierlo · ${pts.length} segnate`}</span>
        <div className="ml-auto flex gap-2">
          {!single && <button className="rounded bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25" onClick={() => setPts([])}>Cancella tutto</button>}
          <button className="rounded bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25" onClick={onClose}>Annulla</button>
          <button className="rounded bg-[#2e9e3e] px-4 py-1.5 text-sm font-bold hover:bg-[#33b045]" onClick={save}>Fatto</button>
        </div>
      </div>
      <MarkedImage src={src} className="min-h-0 flex-1 cursor-crosshair" onTap={tap}>
        {single
          ? pts[0] && <Dot p={pts[0]} color="#e5484d" size={22} star />
          : pts.map((d, i) => <Ring key={i} p={d} r={radius} color="#ffcc00" thick={3} label={i + 1} />)}
      </MarkedImage>
    </div>
  );
}

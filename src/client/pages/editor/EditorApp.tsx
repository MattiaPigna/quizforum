// Editor dei quiz.
import { useEffect, useState } from 'react';
import type { Question, QuestionType, Quiz } from '../../../shared/types';
import { hostApi, getHostKey } from '../../lib/host';
import { answerColor, ANSWER_SHAPES } from '../../lib/theme';
import { TYPE_LABEL } from '../../components/common';

const uid = () => Math.random().toString(36).slice(2, 10);

function newQuestion(type: QuestionType = 'choice'): Question {
  return {
    id: uid(),
    type,
    text: '',
    options: type === 'choice' || type === 'fastest' ? ['', '', '', ''] : [],
    correct: 0,
    timeLimit: type === 'buzzer' ? 30 : 20,
    points: type === 'fastest' ? 1500 : 1000,
    ...(type === 'buzzer' ? { penalty: 250, answerText: '' } : {}),
    ...(type === 'closest' ? { numericAnswer: 0 } : {}),
  };
}

export function EditorApp() {
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const [editing, setEditing] = useState<Quiz | null>(null);
  const [error, setError] = useState('');

  const load = () => hostApi<Quiz[]>('/api/quizzes').then(setQuizzes).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (!getHostKey() || error) return <div className="p-10 text-xl">{error || 'Apri l\'editor dalla regia.'}</div>;
  if (editing) return <QuizEditor initial={editing} onClose={() => { setEditing(null); load(); }} />;

  const create = () => {
    const now = Date.now();
    setEditing({ id: 'q_' + uid(), title: 'Nuovo quiz', questions: [newQuestion()], createdAt: now, updatedAt: now });
  };
  const duplicate = async (q: Quiz) => {
    const copy = { ...structuredClone(q), id: 'q_' + uid(), title: q.title + ' (copia)' };
    await hostApi(`/api/quizzes/${copy.id}`, { method: 'PUT', body: JSON.stringify(copy) });
    load();
  };
  const remove = async (q: Quiz) => {
    if (!confirm(`Eliminare "${q.title}"?`)) return;
    await hostApi(`/api/quizzes/${q.id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-3xl text-accent">I tuoi quiz</h1>
        <button className="btn btn-accent" onClick={create}>+ Nuovo quiz</button>
      </div>
      {!quizzes ? (
        <p className="text-muted">Caricamento…</p>
      ) : (
        <div className="grid gap-3">
          {quizzes.sort((a, b) => b.updatedAt - a.updatedAt).map((q) => (
            <div key={q.id} className="flex items-center gap-3 rounded-2xl border border-soft bg-surface p-4">
              <div className="flex-1">
                <p className="text-lg font-bold">{q.title}</p>
                <p className="text-sm text-muted">
                  {q.questions.length} domande · modificato {new Date(q.updatedAt).toLocaleString('it-IT')}
                </p>
              </div>
              <button className="btn" onClick={() => setEditing(structuredClone(q))}>Modifica</button>
              <button className="btn" onClick={() => duplicate(q)}>Duplica</button>
              <button className="btn" onClick={() => remove(q)}>Elimina</button>
            </div>
          ))}
          {quizzes.length === 0 && <p className="text-muted">Nessun quiz. Creane uno!</p>}
        </div>
      )}
    </div>
  );
}

function QuizEditor({ initial, onClose }: { initial: Quiz; onClose: () => void }) {
  const [quiz, setQuiz] = useState(initial);
  const [sel, setSel] = useState(0);
  const [saved, setSaved] = useState(true);
  const [msg, setMsg] = useState('');

  const update = (fn: (q: Quiz) => void) => {
    setQuiz((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setSaved(false);
  };

  const problems = validate(quiz);

  const save = async () => {
    try {
      await hostApi(`/api/quizzes/${quiz.id}`, { method: 'PUT', body: JSON.stringify(quiz) });
      setSaved(true);
      setMsg('Salvato ✓');
      window.setTimeout(() => setMsg(''), 2000);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Errore');
    }
  };

  const close = () => {
    if (!saved && !confirm('Ci sono modifiche non salvate. Uscire comunque?')) return;
    onClose();
  };

  const q = quiz.questions[sel];

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-soft px-5 py-3">
        <button className="btn" onClick={close}>← Quiz</button>
        <input
          className="input max-w-md font-bold"
          value={quiz.title}
          onChange={(e) => update((x) => { x.title = e.target.value; })}
        />
        <span className="text-sm text-muted">{msg || (saved ? '' : 'Modifiche non salvate')}</span>
        <button className="btn btn-accent ml-auto" onClick={save}>Salva</button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-72 shrink-0 flex-col gap-2 overflow-y-auto border-r border-soft p-3">
          {quiz.questions.map((qq, i) => (
            <button
              key={qq.id}
              onClick={() => setSel(i)}
              className={`rounded-xl border p-3 text-left ${i === sel ? 'border-[var(--fq-accent)] bg-surface' : 'border-soft'}`}
            >
              <div className="flex justify-between text-xs text-muted">
                <span>{i + 1}. {TYPE_LABEL[qq.type]}</span>
                {problems[i] && <span className="text-wrong">⚠</span>}
              </div>
              <div className="mt-1 line-clamp-2 text-sm font-bold">{qq.text || <i className="text-muted">Senza testo</i>}</div>
            </button>
          ))}
          <AddQuestion onAdd={(t) => { update((x) => { x.questions.push(newQuestion(t)); }); setSel(quiz.questions.length); }} />
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto p-6">
          {q ? (
            <QuestionForm
              key={q.id}
              q={q}
              index={sel}
              total={quiz.questions.length}
              problem={problems[sel]}
              onChange={(fn) => update((x) => fn(x.questions[sel]))}
              onMove={(d) => {
                const to = sel + d;
                if (to < 0 || to >= quiz.questions.length) return;
                update((x) => { const [it] = x.questions.splice(sel, 1); x.questions.splice(to, 0, it); });
                setSel(to);
              }}
              onDelete={() => {
                if (!confirm('Eliminare questa domanda?')) return;
                update((x) => { x.questions.splice(sel, 1); });
                setSel(Math.max(0, sel - 1));
              }}
              onDuplicate={() => {
                update((x) => { x.questions.splice(sel + 1, 0, { ...structuredClone(x.questions[sel]), id: uid() }); });
                setSel(sel + 1);
              }}
            />
          ) : (
            <p className="text-muted">Aggiungi una domanda dalla colonna a sinistra.</p>
          )}
        </main>
      </div>
    </div>
  );
}

function AddQuestion({ onAdd }: { onAdd: (t: QuestionType) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn btn-accent" onClick={() => setOpen(true)}>+ Domanda</button>;
  return (
    <div className="grid gap-1 rounded-xl border border-soft p-2">
      {(Object.keys(TYPE_LABEL) as QuestionType[]).map((t) => (
        <button key={t} className="btn justify-start text-sm" onClick={() => { onAdd(t); setOpen(false); }}>{TYPE_LABEL[t]}</button>
      ))}
    </div>
  );
}

function validate(quiz: Quiz): Record<number, string> {
  const out: Record<number, string> = {};
  quiz.questions.forEach((q, i) => {
    if (!q.text.trim()) out[i] = 'Manca il testo della domanda.';
    else if ((q.type === 'choice' || q.type === 'fastest') && q.options.some((o) => !o.trim())) out[i] = 'Compila tutte le risposte.';
    else if ((q.type === 'choice' || q.type === 'fastest') && q.correct >= q.options.length) out[i] = 'Scegli la risposta giusta.';
    else if (q.type === 'closest' && !Number.isFinite(q.numericAnswer)) out[i] = 'Inserisci il numero esatto.';
  });
  return out;
}

function QuestionForm({
  q, index, total, problem, onChange, onMove, onDelete, onDuplicate,
}: {
  q: Question; index: number; total: number; problem?: string;
  onChange: (fn: (q: Question) => void) => void;
  onMove: (d: number) => void; onDelete: () => void; onDuplicate: () => void;
}) {
  const [uploading, setUploading] = useState(false);

  const uploadImage = async (file: File) => {
    setUploading(true);
    try {
      const r = await hostApi<{ url: string }>('/api/media', { method: 'POST', body: file, headers: { 'content-type': file.type } });
      onChange((x) => { x.image = r.url; });
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Errore upload');
    } finally {
      setUploading(false);
    }
  };

  const setType = (t: QuestionType) => onChange((x) => {
    const fresh = newQuestion(t);
    x.type = t;
    if ((t === 'choice' || t === 'fastest') && x.options.length < 2) x.options = fresh.options;
    if (t === 'truefalse') x.correct = Math.min(x.correct, 1);
    if (t === 'closest' && x.numericAnswer == null) x.numericAnswer = 0;
    if (t === 'buzzer') { x.penalty ??= 250; x.answerText ??= ''; }
  });

  const num = (label: string, value: number | undefined, set: (n: number) => void, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      <input className="input" type="number" value={value ?? ''} onChange={(e) => set(Number(e.target.value))} {...props} />
    </label>
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-xl">Domanda {index + 1}</h2>
        <button className="btn text-sm" disabled={index === 0} onClick={() => onMove(-1)}>↑</button>
        <button className="btn text-sm" disabled={index === total - 1} onClick={() => onMove(1)}>↓</button>
        <button className="btn text-sm" onClick={onDuplicate}>Duplica</button>
        <button className="btn text-sm" onClick={onDelete}>Elimina</button>
      </div>
      {problem && <p className="rounded-lg bg-wrong/20 p-2 text-sm text-wrong">⚠ {problem}</p>}

      <label className="block">
        <span className="mb-1 block text-sm text-muted">Tipo</span>
        <select className="input" value={q.type} onChange={(e) => setType(e.target.value as QuestionType)}>
          {(Object.keys(TYPE_LABEL) as QuestionType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        <span className="mt-1 block text-xs text-muted">
          {{
            choice: 'Tutti rispondono; più sei veloce, più punti prendi.',
            truefalse: 'Vero o falso; più sei veloce, più punti prendi.',
            fastest: 'Vince solo il primo che risponde correttamente.',
            buzzer: 'I giocatori premono il pulsante e rispondono a voce; giudichi tu dalla regia.',
            closest: 'I giocatori scrivono un numero; vincono i 3 più vicini.',
          }[q.type]}
        </span>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm text-muted">Testo della domanda</span>
        <textarea className="input min-h-24 text-lg" value={q.text} onChange={(e) => onChange((x) => { x.text = e.target.value; })} />
      </label>

      <div>
        <span className="mb-1 block text-sm text-muted">Immagine (facoltativa)</span>
        <div className="flex items-center gap-3">
          {q.image && <img src={q.image} className="h-24 rounded-lg object-cover" alt="" />}
          <label className="btn cursor-pointer">
            {uploading ? 'Caricamento…' : q.image ? 'Cambia' : 'Carica immagine'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0])} />
          </label>
          {q.image && <button className="btn" onClick={() => onChange((x) => { delete x.image; })}>Rimuovi</button>}
        </div>
      </div>

      {(q.type === 'choice' || q.type === 'fastest') && (
        <div>
          <span className="mb-1 block text-sm text-muted">Risposte (seleziona quella giusta)</span>
          <div className="grid gap-2">
            {q.options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: answerColor(i) }}>{ANSWER_SHAPES[i]}</span>
                <input className="input" value={opt} placeholder={`Risposta ${i + 1}`} onChange={(e) => onChange((x) => { x.options[i] = e.target.value; })} />
                <label className={`btn shrink-0 ${q.correct === i ? 'btn-correct' : ''}`}>
                  <input type="radio" hidden checked={q.correct === i} onChange={() => onChange((x) => { x.correct = i; })} />
                  {q.correct === i ? '✓ Giusta' : 'Giusta?'}
                </label>
                <button
                  className="btn shrink-0"
                  disabled={q.options.length <= 2}
                  onClick={() => onChange((x) => {
                    x.options.splice(i, 1);
                    if (x.correct >= x.options.length) x.correct = 0;
                    else if (x.correct > i) x.correct--;
                  })}
                >✕</button>
              </div>
            ))}
          </div>
          {q.options.length < 6 && (
            <button className="btn mt-2 text-sm" onClick={() => onChange((x) => { x.options.push(''); })}>+ Risposta</button>
          )}
        </div>
      )}

      {q.type === 'truefalse' && (
        <div className="flex gap-2">
          {['Vero', 'Falso'].map((l, i) => (
            <button key={l} className={`btn flex-1 py-4 text-lg ${q.correct === i ? 'btn-correct' : ''}`} onClick={() => onChange((x) => { x.correct = i; })}>
              {q.correct === i ? '✓ ' : ''}{l}
            </button>
          ))}
        </div>
      )}

      {q.type === 'closest' && num('Risposta esatta (numero)', q.numericAnswer, (n) => onChange((x) => { x.numericAnswer = n; }), { step: 'any' })}

      {q.type === 'buzzer' && (
        <label className="block">
          <span className="mb-1 block text-sm text-muted">Risposta giusta (la vedi in regia e compare sul maxischermo)</span>
          <input className="input" value={q.answerText ?? ''} onChange={(e) => onChange((x) => { x.answerText = e.target.value; })} />
        </label>
      )}

      <div className="grid grid-cols-3 gap-3">
        {num('Tempo (secondi)', q.timeLimit, (n) => onChange((x) => { x.timeLimit = Math.max(5, Math.min(300, n || 5)); }), { min: 5, max: 300 })}
        {num('Punti', q.points, (n) => onChange((x) => { x.points = Math.max(0, n || 0); }), { min: 0, step: 100 })}
        {q.type === 'buzzer' && num('Penalità se sbaglia', q.penalty, (n) => onChange((x) => { x.penalty = Math.max(0, n || 0); }), { min: 0, step: 50 })}
      </div>
    </div>
  );
}

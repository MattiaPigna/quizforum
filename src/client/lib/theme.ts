import { useEffect, useState } from 'react';
import { DEFAULT_THEME, type Theme } from '../../shared/types';
import { serverNow } from './socket';

/** Applica il tema come variabili CSS: cambiando il tema cambia tutta la grafica */
export function applyTheme(t: Theme = DEFAULT_THEME) {
  const r = document.documentElement.style;
  r.setProperty('--fq-bg', t.background);
  r.setProperty('--fq-surface', t.surface);
  r.setProperty('--fq-text', t.text);
  r.setProperty('--fq-accent', t.accent);
  r.setProperty('--fq-correct', t.correct);
  r.setProperty('--fq-wrong', t.wrong);
  r.setProperty('--fq-font-display', t.fontDisplay);
  r.setProperty('--fq-font-body', t.fontBody);
  t.answerColors.forEach((c, i) => r.setProperty(`--fq-a${i}`, c));
}

export const answerColor = (i: number) => `var(--fq-a${i % 6})`;
export const ANSWER_SHAPES = ['▲', '◆', '●', '■', '★', '⬢'];

/** secondi rimanenti, aggiornati 10 volte al secondo */
export function useCountdown(endsAt?: number, paused?: boolean, remainingMs?: number) {
  const calc = () => {
    if (paused && remainingMs != null) return remainingMs;
    if (!endsAt) return 0;
    return Math.max(0, endsAt - serverNow());
  };
  const [ms, setMs] = useState(calc);
  useEffect(() => {
    setMs(calc());
    if (!endsAt || paused) return;
    const id = window.setInterval(() => setMs(calc()), 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, paused, remainingMs]);
  return ms;
}

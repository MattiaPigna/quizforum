// Stile grafico scelto nelle impostazioni (classico o Forum dei Giovani – Natale).
// Le pagine lo impostano appena conoscono le impostazioni; le diapositive lo leggono con useLook().
import { useSyncExternalStore } from 'react';

let current = 'classico';
const subs = new Set<() => void>();

export function setLook(v: string | undefined) {
  const next = v || 'classico';
  if (next === current) return;
  current = next;
  subs.forEach((f) => f());
}

export function useLook() {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => current,
  );
}

/** colori presi dal template del Forum dei Giovani */
export const FORUM = {
  bg: '/temi/forum-natale.jpg',
  bgYear: '/temi/forum.jpg',
  cream: '#fbf8f3',
  green: '#0e8253',
  greenDark: '#0d6f40',
  greenText: '#03442c',
  orange: '#e75211',
  orangeText: '#b8330a',
  blue: '#1caadd',
  yellow: '#fcad0b',
  text: '#1f3b2d',
  /** A arancione, B verde, C azzurro, D giallo (come nel template) */
  answers: ['#e75211', '#0e8253', '#1caadd', '#fcad0b', '#8e4ec6', '#12a594'],
  font: '"Segoe UI Black", "Arial Black", system-ui, sans-serif',
  fontBody: '"Segoe UI Semibold", "Segoe UI", system-ui, sans-serif',
};

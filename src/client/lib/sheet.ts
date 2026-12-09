// Lettura di fogli Excel (.xlsx) e CSV senza librerie esterne, e conversione in diapositive.
import type { Question, QuestionType, Variant } from '../../shared/types';
import { VARIANTS, tfLabels } from '../../shared/types';

// ---------------- XLSX (zip + XML) ----------------

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** estrae i file di uno zip leggendo la directory centrale */
async function unzip(buf: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('File Excel non valido.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    const lNameLen = dv.getUint16(local + 26, true);
    const lExtraLen = dv.getUint16(local + 28, true);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = u8.subarray(start, start + csize);
    if (/^xl\/(sharedStrings|worksheets\/sheet1|workbook)\.xml$/.test(name)) {
      out.set(name, method === 0 ? raw : await inflateRaw(raw));
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function colIndex(ref: string) {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf);
  const dec = new TextDecoder();
  const parser = new DOMParser();
  const shared: string[] = [];
  const ss = files.get('xl/sharedStrings.xml');
  if (ss) {
    const doc = parser.parseFromString(dec.decode(ss), 'application/xml');
    for (const si of Array.from(doc.getElementsByTagName('si'))) {
      shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent ?? '').join(''));
    }
  }
  const sheet = files.get('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error('Il file Excel non contiene un foglio leggibile.');
  const doc = parser.parseFromString(dec.decode(sheet), 'application/xml');
  const rows: string[][] = [];
  for (const row of Array.from(doc.getElementsByTagName('row'))) {
    const r: string[] = [];
    for (const c of Array.from(row.getElementsByTagName('c'))) {
      const idx = colIndex(c.getAttribute('r') ?? 'A1');
      const type = c.getAttribute('t');
      let v = '';
      if (type === 's') v = shared[Number(c.getElementsByTagName('v')[0]?.textContent ?? 0)] ?? '';
      else if (type === 'inlineStr') v = Array.from(c.getElementsByTagName('t')).map((t) => t.textContent ?? '').join('');
      else v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      r[idx] = v;
    }
    rows.push(Array.from(r, (x) => x ?? ''));
  }
  return rows;
}

// ---------------- CSV ----------------

function readCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const first = text.split('\n')[0] ?? '';
  const sep = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ';' : first.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export async function readSheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) return readXlsx(await file.arrayBuffer());
  if (/\.xls$/i.test(file.name)) throw new Error('Il vecchio formato .xls non è supportato: salva il file come .xlsx o .csv.');
  return readCsv(await file.text());
}

// ---------------- conversione in diapositive ----------------

const HEADERS = ['Tipo', 'Domanda', 'Risposta A', 'Risposta B', 'Risposta C', 'Risposta D', 'Risposta E', 'Risposta F', 'Corretta', 'Tempo', 'Punti'];

/** sfide a foto e notizie scritte nella colonna Tipo */
function variantOf(raw: string): Variant | undefined {
  const t = raw.trim().toLowerCase();
  if (/fatto|fake/.test(t)) return 'fact';
  if (/^ai\b|intelligenza|realt/.test(t)) return 'aireal';
  if (/anno/.test(t)) return 'year';
  if (/prezzo|costa/.test(t)) return 'price';
  return undefined;
}

function typeOf(raw: string): QuestionType {
  const v = variantOf(raw);
  if (v) return VARIANTS[v].base;
  const t = raw.trim().toLowerCase();
  if (/vero|falso|^vf$|v\/f/.test(t)) return 'truefalse';
  if (/veloce|fastest|dito/.test(t)) return 'fastest';
  if (/buzz/.test(t)) return 'buzzer';
  if (/numer|vicino|nearest|stima/.test(t)) return 'closest';
  if (/slide|testo|titolo|info/.test(t)) return 'info';
  if (/classifica/.test(t)) return 'scores';
  return 'choice';
}

export interface ImportResult { questions: Question[]; skipped: string[] }

export function rowsToQuestions(rows: string[][], defaults: { time: number; points: number }): ImportResult {
  const uid = () => Math.random().toString(36).slice(2, 10);
  const out: Question[] = [];
  const skipped: string[] = [];
  // salta l'intestazione se c'è
  const start = rows[0] && /tipo|domanda/i.test(rows[0].join(' ')) ? 1 : 0;
  rows.slice(start).forEach((r, i) => {
    const line = i + start + 1;
    const cells = r.map((c) => (c ?? '').toString().trim());
    if (!cells.some(Boolean)) return;
    const [tipo, testo, ...rest] = cells;
    const opts = rest.slice(0, 6);
    const corretta = rest[6] ?? '';
    const time = Number(rest[7]) || defaults.time;
    const points = rest[8] !== undefined && rest[8] !== '' && Number.isFinite(Number(rest[8])) ? Number(rest[8]) : defaults.points;
    const type = typeOf(tipo || 'scelta');
    const variant = variantOf(tipo || '');
    if (!testo && type !== 'scores') { skipped.push(`riga ${line}: manca la domanda`); return; }
    const base: Question = { id: uid(), type, text: testo, options: [], correct: 0, timeLimit: time, points };
    if (variant) Object.assign(base, { variant, unit: VARIANTS[variant].unit, noOver: VARIANTS[variant].noOver });
    if (type === 'choice' || type === 'fastest') {
      const options = opts.filter(Boolean);
      if (options.length < 2) { skipped.push(`riga ${line}: servono almeno 2 risposte`); return; }
      let correct = -1;
      const c = corretta.toUpperCase();
      if (/^[A-F]$/.test(c)) correct = c.charCodeAt(0) - 65;
      else if (/^[1-6]$/.test(c)) correct = Number(c) - 1;
      else correct = options.findIndex((o) => o.toLowerCase() === corretta.toLowerCase());
      if (correct < 0 || correct >= options.length) { skipped.push(`riga ${line}: risposta corretta non riconosciuta ("${corretta}")`); return; }
      out.push({ ...base, options, correct });
    } else if (type === 'truefalse') {
      const c = (corretta || opts[0] || '').toLowerCase();
      const second = tfLabels(base)[1].toLowerCase();
      out.push({ ...base, correct: c === second || (!variant && /^(f|falso|false|no|b)$/.test(c)) || (!!variant && /^(b|2)$/.test(c)) ? 1 : 0 });
    } else if (type === 'closest') {
      const n = Number((corretta || opts[0] || '').replace(',', '.'));
      if (!Number.isFinite(n)) { skipped.push(`riga ${line}: risposta numerica mancante`); return; }
      out.push({ ...base, numericAnswer: n });
    } else if (type === 'buzzer') {
      out.push({ ...base, answerText: corretta || opts[0] || '', penalty: Math.round(points / 4), timeLimit: Number(rest[7]) || 30 });
    } else if (type === 'info') {
      out.push({ ...base, subtitle: opts[0] ?? '', timeLimit: 0, points: 0 });
    } else {
      out.push({ ...base, text: testo || 'Classifica', timeLimit: 0, points: 0 });
    }
  });
  return { questions: out, skipped };
}

/** modello CSV (si apre con Excel) */
export function templateCsv(): string {
  const rows = [
    HEADERS,
    ['Scelta multipla', "Qual è la capitale d'Italia?", 'Milano', 'Roma', 'Napoli', 'Torino', '', '', 'B', '20', '1000'],
    ['Vero o falso', 'Il Po è il fiume più lungo d\'Italia', '', '', '', '', '', '', 'Vero', '15', '1000'],
    ['Più veloce', 'Quanti giorni ha una settimana?', '5', '6', '7', '8', '', '', 'C', '15', '1500'],
    ['Numero', 'In che anno è caduto il muro di Berlino?', '', '', '', '', '', '', '1989', '20', '1000'],
    ['Buzzer', 'Chi ha scritto la Divina Commedia?', '', '', '', '', '', '', 'Dante Alighieri', '30', '1000'],
    ['Fatto o fake', 'In Scozia l\'unicorno è l\'animale nazionale', '', '', '', '', '', '', 'Fatto', '15', '1000'],
    ['AI o realtà', 'Questa foto è vera? (aggiungi l\'immagine nello Studio)', '', '', '', '', '', '', 'AI', '15', '1000'],
    ['Indovina l\'anno', 'In che anno è stata scattata questa foto?', '', '', '', '', '', '', '1969', '20', '1000'],
    ['Quanto costa', 'Quanto costa questo oggetto?', '', '', '', '', '', '', '49.90', '20', '1000'],
    ['Slide', 'Round 2: musica', 'Preparatevi!', '', '', '', '', '', '', '', ''],
  ];
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return '﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
}

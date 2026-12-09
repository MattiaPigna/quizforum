// "Immagine a caso" per AI o realtà?: pesca da Wikimedia Commons un'immagine generata dall'AI che sembra una foto,
// oppure una foto vera di qualità, la salva tra le immagini del programma (senza metadati) e dice qual è la risposta.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const UA = { 'User-Agent': 'ForumQuiz/1.0 (quiz per serate)' };
const API = 'https://commons.wikimedia.org/w/api.php?format=json&';

// categorie di immagini AI fatte per sembrare fotografie
const AI_CATS = ['Category:AI-generated photographs', 'Category:Generative photography'];
// temi per le foto vere: soggetti simili a quelli che l'AI ama generare
const THEMES = ['lake', 'beach', 'mountain', 'village', 'castle', 'cat', 'dog', 'horse', 'bird', 'sunset', 'forest', 'waterfall', 'street', 'harbour', 'church', 'bridge', 'flowers', 'food', 'car', 'desert', 'snow', 'island', 'garden', 'villa'];
// fogli di confronto, collage, testi: non vanno bene per il gioco
const BAD = /\b(seed|seeds|comparison|confronto|grid|collage|prompt|variations|sheet|diagram|chart|logo|map|text|poster|cover|screenshot|meme|nude|nsfw|erotic)\b/i;
const LICENSE = /^(cc[ -]by|cc0|public domain|pd)/i;

const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function api(params: Record<string, string>) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(API + new URLSearchParams(params), { headers: UA, signal: AbortSignal.timeout(15000) });
    const t = await r.text();
    try { return JSON.parse(t); } catch { await nap(3000); } // Wikimedia chiede di rallentare: si riprova
  }
  throw new Error('Wikimedia è occupato, riprova tra poco.');
}

const text = (html?: string) =>
  String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** Toglie i metadati: EXIF/commenti dai JPEG, testi (spesso il prompt dell'AI) dai PNG. */
export function stripMeta(buf: Buffer): Buffer {
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    const parts: Buffer[] = [buf.subarray(0, 2)];
    let i = 2;
    while (i + 4 <= buf.length && buf[i] === 0xff) {
      const marker = buf[i + 1];
      if (marker === 0xda) break;
      const len = buf.readUInt16BE(i + 2);
      if (marker !== 0xe1 && marker !== 0xfe) parts.push(buf.subarray(i, i + 2 + len));
      i += 2 + len;
    }
    parts.push(buf.subarray(i));
    return Buffer.concat(parts);
  }
  if (buf.subarray(1, 4).toString('latin1') === 'PNG') {
    const parts: Buffer[] = [buf.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= buf.length) {
      const len = buf.readUInt32BE(i);
      const type = buf.subarray(i + 4, i + 8).toString('latin1');
      const end = i + 12 + len;
      if (!['tEXt', 'iTXt', 'zTXt', 'eXIf'].includes(type)) parts.push(buf.subarray(i, end));
      i = end;
      if (type === 'IEND') break;
    }
    return Buffer.concat(parts);
  }
  return buf;
}

interface Pick { title: string; thumb: string; mime: string; artist: string; license: string }

function usable(p: any): Pick | null {
  const ii = p.imageinfo?.[0];
  if (!ii || !/image\/(jpeg|png|webp)/.test(ii.mime)) return null;
  if (ii.width < 700) return null;
  const r = ii.width / Math.max(1, ii.height);
  if (r < 0.65 || r > 2.2) return null;
  if (BAD.test(String(p.title).replace(/[_.-]/g, ' '))) return null;
  const license = text(ii.extmetadata?.LicenseShortName?.value);
  if (!LICENSE.test(license)) return null;
  return { title: p.title, thumb: String(ii.thumburl || ii.url).split('?')[0], mime: ii.thumbmime || ii.mime, artist: text(ii.extmetadata?.Artist?.value).replace(/^(author|autore):\s*/i, '').slice(0, 70) || 'autore sconosciuto', license };
}

const INFO = { prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: '1280', iiextmetadatafilter: 'Artist|LicenseShortName' };

let aiPool: string[] | null = null;
async function randomAi(): Promise<Pick> {
  if (!aiPool) {
    const titles: string[] = [];
    for (const c of AI_CATS) {
      const j = await api({ action: 'query', list: 'categorymembers', cmtitle: c, cmtype: 'file', cmlimit: '500' });
      titles.push(...(j.query?.categorymembers ?? []).map((m: any) => m.title));
    }
    aiPool = titles.filter((t) => !BAD.test(t.replace(/[_.-]/g, ' ')));
  }
  if (!aiPool.length) throw new Error('Nessuna immagine AI trovata.');
  for (let tries = 0; tries < 4; tries++) {
    const batch = Array.from({ length: 10 }, () => aiPool![Math.floor(Math.random() * aiPool!.length)]);
    const j = await api({ action: 'query', titles: [...new Set(batch)].join('|'), ...INFO });
    const ok = Object.values<any>(j.query?.pages ?? {}).map(usable).filter(Boolean) as Pick[];
    if (ok.length) return ok[Math.floor(Math.random() * ok.length)];
  }
  throw new Error('Nessuna immagine AI adatta trovata, riprova.');
}

async function randomReal(): Promise<Pick> {
  for (let tries = 0; tries < 4; tries++) {
    const theme = THEMES[Math.floor(Math.random() * THEMES.length)];
    const j = await api({
      action: 'query', generator: 'search', gsrsearch: `${theme} incategory:Quality_images filetype:bitmap`, gsrnamespace: '6',
      gsrlimit: '20', gsroffset: String(Math.floor(Math.random() * 200)), ...INFO,
    });
    const ok = Object.values<any>(j.query?.pages ?? {}).map(usable).filter(Boolean) as Pick[];
    if (ok.length) return ok[Math.floor(Math.random() * ok.length)];
  }
  throw new Error('Nessuna foto adatta trovata, riprova.');
}

export interface RandomAiReal { image: string; ai: boolean; credit: string; note: string }

export async function randomAiReal(mediaDir: string): Promise<RandomAiReal> {
  const ai = Math.random() < 0.5;
  let pick: Pick;
  try {
    pick = ai ? await randomAi() : await randomReal();
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    throw new Error(/riprova/.test(msg) ? msg : 'Non riesco a collegarmi a Wikimedia: serve internet per pescare un\'immagine.');
  }
  const r = await fetch(pick.thumb, { headers: UA, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) throw new Error('Non riesco a scaricare l\'immagine, riprova.');
  const buf = stripMeta(Buffer.from(await r.arrayBuffer()));
  const ext = /png/.test(pick.mime) ? 'png' : /webp/.test(pick.mime) ? 'webp' : 'jpg';
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.' + ext;
  fs.writeFileSync(path.join(mediaDir, name), buf);
  const credit = `${ai ? 'Immagine AI' : 'Foto'}: ${pick.artist} · ${pick.license} · Wikimedia Commons`;
  return { image: '/media/' + name, ai, credit, note: `${ai ? 'AI' : 'REALE'} · ${pick.title.replace(/^File:/, '')} · ${credit}` };
}

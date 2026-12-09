// "Foto a caso" per Indovina l'anno: pesca da Wikimedia Commons una fotografia scattata in una grande città
// del mondo (Italia compresa) con l'anno certo (dalle categorie "London in 1962", "1962 in France"…), la salva senza metadati e dice l'anno.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { stripMeta } from './aireal';

const UA = { 'User-Agent': 'ForumQuiz/1.0 (quiz per serate)' };
const API = 'https://commons.wikimedia.org/w/api.php?format=json&';
// [nome su Commons, nome in italiano, paese su Commons, paese in italiano]
const ITALY: [string, string, string, string][] = [
  ['Rome', 'Roma', 'Italy', 'Italia'], ['Milan', 'Milano', 'Italy', 'Italia'], ['Naples', 'Napoli', 'Italy', 'Italia'], ['Turin', 'Torino', 'Italy', 'Italia'],
  ['Venice', 'Venezia', 'Italy', 'Italia'], ['Florence', 'Firenze', 'Italy', 'Italia'], ['Bologna', 'Bologna', 'Italy', 'Italia'], ['Genoa', 'Genova', 'Italy', 'Italia'], ['Palermo', 'Palermo', 'Italy', 'Italia'],
];
const WORLD: [string, string, string, string][] = [
  ['London', 'Londra', 'the United Kingdom', 'Regno Unito'], ['Paris', 'Parigi', 'France', 'Francia'], ['New York City', 'New York', 'the United States', 'Stati Uniti'],
  ['Berlin', 'Berlino', 'Germany', 'Germania'], ['Amsterdam', 'Amsterdam', 'the Netherlands', 'Paesi Bassi'], ['Madrid', 'Madrid', 'Spain', 'Spagna'],
  ['Barcelona', 'Barcellona', 'Spain', 'Spagna'], ['Vienna', 'Vienna', 'Austria', 'Austria'], ['Prague', 'Praga', 'the Czech Republic', 'Repubblica Ceca'],
  ['Moscow', 'Mosca', 'Russia', 'Russia'], ['Tokyo', 'Tokyo', 'Japan', 'Giappone'], ['Los Angeles', 'Los Angeles', 'the United States', 'Stati Uniti'],
  ['Chicago', 'Chicago', 'the United States', 'Stati Uniti'], ['Stockholm', 'Stoccolma', 'Sweden', 'Svezia'], ['Brussels', 'Bruxelles', 'Belgium', 'Belgio'],
  ['Lisbon', 'Lisbona', 'Portugal', 'Portogallo'], ['Athens', 'Atene', 'Greece', 'Grecia'], ['Istanbul', 'Istanbul', 'Turkey', 'Turchia'],
  ['Sydney', 'Sydney', 'Australia', 'Australia'], ['Rio de Janeiro', 'Rio de Janeiro', 'Brazil', 'Brasile'], ['Buenos Aires', 'Buenos Aires', 'Argentina', 'Argentina'],
  ['Helsinki', 'Helsinki', 'Finland', 'Finlandia'], ['Copenhagen', 'Copenaghen', 'Denmark', 'Danimarca'], ['Warsaw', 'Varsavia', 'Poland', 'Polonia'],
];
// documenti, oggetti e disegni: non sono foto da datare
const BAD = /\b(coins?|monet[ae]|stamps?|francoboll\w*|maps?|mapp[ae]|logo|posters?|manifest[oi]|covers?|copertin[ae]|documents?|document[oi]|tickets?|bigliett[oi]|signature|firma|paintings?|dipint[oi]|drawings?|disegn[oi]|plans?|piant[ae]|scan|newspapers?|giornal[ei]|postcards?|cartolin[ae]|banconot[ae]|banknotes?|diploma|lettera|letter|menu|flags?|bandier[ae]|emblem|stemma|coat of arms|tesser[ae]|cards?|libretto|brochure|opuscol[oi]|flyers?|volantin[oi]|books?|libr[oi]|pages?|pagin[ae]|calendar\w*|certificat\w*|attestat\w*|ricevut[ae]|receipts?|labels?|etichett[ae]|advert\w*|pubblicit\w*|magazine|rivist[ae]|nude|nsfw)\b/i;
// niente nudo o violenza: è una serata per ragazzi
const BAD_DESC = /nud[eoi]|naked|topless|dénud|nackt|seno nudo|cadaver|corpse|morti|dead bod|impiccat|execution|esecuzione|massacr|strage/i;
// parole comuni dell'italiano: la didascalia si mostra solo se è in italiano
const ITALIAN = /\b(il|lo|la|gli|le|di|del|della|dei|nel|nella|con|per|una|uno|e|sul|alla|al)\b/gi;
// foto già pescate in questa sessione: non si ripetono
const used = new Set<string>();
const LICENSE = /^(cc[ -]by|cc0|public domain|pd)/i;

const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function api(params: Record<string, string>) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(API + new URLSearchParams(params), { headers: UA, signal: AbortSignal.timeout(15000) });
    const t = await r.text();
    try { return JSON.parse(t); } catch { await nap(2500 * (i + 1)); } // Wikimedia chiede di rallentare
  }
  throw new Error('Wikimedia è occupato, riprova tra poco.');
}
const text = (html?: string) =>
  String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** un anno a caso, con ogni decennio dal 1900 a oggi ugualmente probabile */
function randomYear() {
  const last = new Date().getFullYear() - 1;
  const decades = Math.floor((last - 1900) / 10) + 1;
  const d = 1900 + Math.floor(Math.random() * decades) * 10;
  return Math.min(last, d + Math.floor(Math.random() * 10));
}

interface Pick { title: string; thumb: string; artist: string; license: string; caption: string }

function usable(p: any, year: number): Pick | null {
  const ii = p.imageinfo?.[0];
  if (p.ns !== 6 || !ii || ii.mime !== 'image/jpeg' || ii.width < 800) return null;
  const r = ii.width / Math.max(1, ii.height);
  if (r < 0.7 || r > 2.2) return null;
  if (BAD.test(String(p.title).replace(/[_.-]/g, ' ')) || used.has(p.title)) return null;
  const m = ii.extmetadata ?? {};
  if (BAD_DESC.test(String(p.title) + ' ' + text(m.ImageDescription?.value) + ' ' + text(m.Categories?.value))) return null;
  // la descrizione dice che è un documento, una cartolina, una pagina…
  if (BAD.test(text(m.ImageDescription?.value).replace(/[_.-]/g, ' '))) return null;
  if (!LICENSE.test(text(m.LicenseShortName?.value))) return null;
  // la data dello scatto deve dire proprio quell'anno, senza "circa", "?" o decenni
  const date = text(m.DateTimeOriginal?.value);
  if (!date.includes(String(year)) || /circa|\bca\.|\?|\d{3}0s|before|after|prima|dopo|between|tra il/i.test(date)) return null;
  if ((date.match(/\b(1[89]\d\d|20\d\d)\b/g) ?? []).some((y: string) => y !== String(year))) return null;
  if (BAD.test(text(m.Categories?.value).replace(/[_|]/g, ' ').replace(/\b(\d{4}) in [A-Z]\w+/g, ''))) return null;
  const desc = text(m.ImageDescription?.value);
  const italian = (desc.match(ITALIAN) ?? []).length >= 2 && !/[^\u0000-\u024f\u2000-\u206f]/.test(desc) && !/archivi|archive|documentaristic|didascali|bundesarchiv/i.test(desc);
  const caption = (italian ? desc : '').replace(/\s*\(?\b(1[89]\d\d|20\d\d)\b\)?/g, '').replace(/[\s,.;:-]+(nel|nell'anno|del|dell'anno|in|di|anno|circa)?[\s,.;:-]*$/i, '').slice(0, 110);
  return {
    title: p.title,
    thumb: String(ii.thumburl || ii.url).split('?')[0],
    artist: (/unknown|sconosciut/i.test(text(m.Artist?.value)) ? '' : text(m.Artist?.value).replace(/^(author|autore):\s*/i, '').slice(0, 60)) || 'autore sconosciuto',
    license: text(m.LicenseShortName?.value),
    caption,
  };
}

const INFO = { prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: '1280', iiextmetadatafilter: 'Artist|LicenseShortName|DateTimeOriginal|ImageDescription|Categories', iiextmetadatalanguage: 'it' };

async function fromCategory(cat: string, year: number): Promise<Pick[]> {
  const j = await api({ action: 'query', generator: 'categorymembers', gcmtitle: 'Category:' + cat, gcmtype: 'file', gcmlimit: '100', gcmsort: 'timestamp', gcmstart: new Date(Date.UTC(2005 + Math.floor(Math.random() * 18), 0)).toISOString(), ...INFO });
  let ok = Object.values<any>(j.query?.pages ?? {}).map((p) => usable(p, year)).filter(Boolean) as Pick[];
  if (!ok.length) {
    const k = await api({ action: 'query', generator: 'categorymembers', gcmtitle: 'Category:' + cat, gcmtype: 'file', gcmlimit: '100', ...INFO });
    ok = Object.values<any>(k.query?.pages ?? {}).map((p) => usable(p, year)).filter(Boolean) as Pick[];
  }
  return ok;
}

export interface RandomYearPhoto { image: string; year: number; credit: string; note: string }

export async function randomYearPhoto(mediaDir: string): Promise<RandomYearPhoto> {
  let pick: Pick | null = null;
  let year = 0;
  let place = '';
  try {
    for (let tries = 0; tries < 6 && !pick; tries++) {
      year = randomYear();
      // un terzo delle volte una città italiana, le altre una grande città del mondo
      const list = Math.random() < 0.35 ? ITALY : WORLD;
      const [city, cityIt, country, countryIt] = list[Math.floor(Math.random() * list.length)];
      for (const [cat, label] of [[`${city} in ${year}`, countryIt === 'Italia' ? cityIt : `${cityIt} (${countryIt})`], [`${year} in ${country}`, countryIt]]) {
        const ok = await fromCategory(cat, year);
        if (ok.length) { pick = ok[Math.floor(Math.random() * ok.length)]; place = label; break; }
        await nap(800);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    throw new Error(/riprova/.test(msg) ? msg : 'Non riesco a collegarmi a Wikimedia: serve internet per pescare una foto.');
  }
  if (!pick) throw new Error('Nessuna foto datata trovata, riprova.');
  used.add(pick.title);
  const r = await fetch(pick.thumb, { headers: UA, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) throw new Error('Non riesco a scaricare la foto, riprova.');
  const buf = stripMeta(Buffer.from(await r.arrayBuffer()));
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.jpg';
  fs.writeFileSync(path.join(mediaDir, name), buf);
  const credit = `${pick.caption || place} · Foto: ${pick.artist} · ${pick.license} · Wikimedia Commons`;
  return { image: '/media/' + name, year, credit, note: `${year} · ${pick.title.replace(/^File:/, '')}` };
}

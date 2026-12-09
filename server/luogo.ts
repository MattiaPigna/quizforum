// "Luogo a caso" per Indovina il luogo: pesca una foto libera con coordinate GPS da Wikimedia Commons
// in un punto casuale dell'Italia, la salva tra le immagini del programma e trova il comune più vicino.
// Serve internet solo mentre si prepara il quiz: la foto resta salvata e la serata funziona anche offline.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import terra from './geo/italia-terra.json';
import { ITALIA_BOX, ITALIA_KM, ITALIA_MAP, italiaPoint } from '../src/shared/italia';

const UA = { 'User-Agent': 'ForumQuiz/1.0 (quiz per serate)' };
const polys = terra as number[][][];

// niente mappe, stemmi, interni, quadri, oggetti: servono foto di posti all'aperto
const BAD = /\b(map|mappa|carta|stemma|coat|arms|logo|flag|bandiera|diagram|schema|plan|pianta|interno|interni|interior|inside|museo|museum|document|scan|book|libro|ritratto|portrait|painting|dipinto|affresco|fresco|altar|altare|statue|statua|detail|dettaglio|lapide|plaque|targa|insegna|sign|menu|food|cibo|pizza|organ|organo|crypt|cripta|ceiling|soffitto|window|vetrata|tomb|tomba|grave|sarcofago|reliquiario|manuscript|codice|coin|moneta|stamp|francobollo|car|auto|train|treno|locomotive|bus|aircraft|aereo|ship|nave|insect|bird|flower|fiore|mushroom|fungo|cat|dog|people|persone|concert|concerto|rosone|rose|balloon|mongolfiera|iss\d+\w*|satellite|space|spazio|night|notte|aerial|panorama from space)\b/i;
// foto scattate dallo spazio (NASA, Stazione spaziale): non sono "posti" da riconoscere
const BAD_AUTHOR = /nasa|remote sensing|space center|esa\b|iss crew/i;
const LICENSE = /^(cc[ -]by|cc0|public domain|pd)/i;

function inItaly(lon: number, lat: number) {
  let inside = false;
  for (const ring of polys) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

async function getJson(url: string | URL, ms = 10000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json() as Promise<any>;
}

const text = (html?: string) =>
  String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** Toglie dal JPEG i blocchi EXIF/XMP (APP1), che spesso contengono la posizione GPS e il nome del posto. */
function stripExif(buf: Buffer) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const parts: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length && buf[i] === 0xff) {
    const marker = buf[i + 1];
    if (marker === 0xda) break; // inizio dell'immagine vera e propria
    const len = buf.readUInt16BE(i + 2);
    if (marker !== 0xe1 && marker !== 0xfe) parts.push(buf.subarray(i, i + 2 + len)); // salta APP1 e commenti
    i += 2 + len;
  }
  parts.push(buf.subarray(i));
  return Buffer.concat(parts);
}

interface Candidate { title: string; lat: number; lon: number; thumb: string; artist: string; license: string }

async function photosNear(lat: number, lon: number): Promise<Candidate[]> {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  const params: Record<string, string> = {
    action: 'query', format: 'json', generator: 'geosearch', ggscoord: `${lat}|${lon}`, ggsradius: '10000', ggsnamespace: '6',
    ggslimit: '50', prop: 'imageinfo|coordinates', iiprop: 'url|extmetadata|size|mime', iiurlwidth: '1280',
    iiextmetadatafilter: 'Artist|LicenseShortName',
  };
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const j = await getJson(u);
  const out: Candidate[] = [];
  for (const p of Object.values<any>(j.query?.pages ?? {})) {
    const ii = p.imageinfo?.[0], c = p.coordinates?.[0];
    if (!ii || !c || ii.mime !== 'image/jpeg') continue;
    if (ii.width < 1000 || ii.width < ii.height * 1.2) continue; // foto grandi e orizzontali
    if (BAD.test(String(p.title).replace(/[_.-]/g, ' '))) continue;
    const license = text(ii.extmetadata?.LicenseShortName?.value);
    if (!LICENSE.test(license)) continue;
    if (BAD_AUTHOR.test(text(ii.extmetadata?.Artist?.value))) continue;
    if (!inItaly(c.lon, c.lat)) continue;
    out.push({ title: p.title, lat: c.lat, lon: c.lon, thumb: String(ii.thumburl || ii.url).split('?')[0], artist: text(ii.extmetadata?.Artist?.value).replace(/^(author|autore):\s*/i, '').slice(0, 80) || 'autore sconosciuto', license });
  }
  return out;
}

/** Comune più vicino e regione, da Wikidata. */
async function placeName(lat: number, lon: number) {
  const q = `SELECT ?itemLabel ?regLabel ?dist WHERE {
    SERVICE wikibase:around { ?item wdt:P625 ?loc . bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral .
      bd:serviceParam wikibase:radius "25" . bd:serviceParam wikibase:distance ?dist . }
    ?item wdt:P31 wd:Q747074 .
    OPTIONAL { ?item wdt:P131+ ?reg . ?reg wdt:P31/wdt:P279* wd:Q16110 . }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "it" . }
  } ORDER BY ?dist LIMIT 1`;
  // Wikidata a volte è lento: due tentativi, poi si lascia il nome vuoto (si può scrivere a mano)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const j = await getJson('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), 20000);
      const b = j.results?.bindings?.[0];
      if (!b) return '';
      const name = b.itemLabel?.value as string, reg = b.regLabel?.value as string | undefined;
      return reg ? `${name} (${reg})` : name;
    } catch { /* riprova */ }
  }
  return '';
}

export interface RandomPlace {
  image: string; map: string; kmWidth: number; target: { x: number; y: number; a: number };
  place: string; credit: string; lat: number; lon: number;
}

export async function randomPlace(mediaDir: string): Promise<RandomPlace> {
  const { LON0, LON1, LAT0, LAT1 } = ITALIA_BOX;
  let pick: Candidate | undefined;
  try {
    for (let tries = 0; tries < 40 && !pick; tries++) {
      const lon = LON0 + Math.random() * (LON1 - LON0), lat = LAT0 + Math.random() * (LAT1 - LAT0);
      if (!inItaly(lon, lat)) continue;
      const found = await photosNear(lat, lon);
      if (found.length) pick = found[Math.floor(Math.random() * found.length)];
    }
  } catch {
    throw new Error('Non riesco a collegarmi a Wikimedia: serve internet per pescare un luogo a caso.');
  }
  if (!pick) throw new Error('Nessuna foto adatta trovata, riprova.');

  const r = await fetch(pick.thumb, { headers: UA, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) throw new Error('Non riesco a scaricare la foto, riprova.');
  const buf = stripExif(Buffer.from(await r.arrayBuffer()));
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.jpg';
  fs.writeFileSync(path.join(mediaDir, name), buf);

  return {
    image: '/media/' + name,
    map: ITALIA_MAP,
    kmWidth: ITALIA_KM,
    target: italiaPoint(pick.lon, pick.lat),
    place: await placeName(pick.lat, pick.lon),
    credit: `Foto: ${pick.artist} · ${pick.license} · Wikimedia Commons`,
    lat: pick.lat,
    lon: pick.lon,
  };
}

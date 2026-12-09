// Mappa dell'Italia inclusa nel programma (public/mappe/italia.png, confini Natural Earth).
// Proiezione equirettangolare con i gradi di longitudine accorciati alla latitudine media.
export const ITALIA_MAP = '/mappe/italia.png';
export const ITALIA_KM = 1087; // larghezza della mappa in km
const LON0 = 6.0, LON1 = 19.0, LAT0 = 35.2, LAT1 = 47.4;
const K = Math.cos(((LAT0 + LAT1) / 2) * Math.PI / 180);
export const ITALIA_BOX = { LON0, LON1, LAT0, LAT1 };
const ASPECT = 1124 / 900; // altezza / larghezza dell'immagine

/** Coordinate GPS → punto sulla mappa (frazioni 0..1, con il rapporto altezza/larghezza). */
export function italiaPoint(lon: number, lat: number) {
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return { x: r(((lon - LON0) * K) / ((LON1 - LON0) * K)), y: r((LAT1 - lat) / (LAT1 - LAT0)), a: r(ASPECT) };
}

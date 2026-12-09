import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useCountdown } from '../lib/theme';
import { TYPE_INFO } from '../../shared/types';
export { typeLabel } from '../../shared/types';

export function Qr({ text, size = 240 }: { text: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!text) return;
    QRCode.toDataURL(text, { margin: 1, width: size * 2, color: { dark: '#000000', light: '#ffffff' } }).then(setSrc);
  }, [text, size]);
  if (!src) return <div style={{ width: size, height: size }} className="rounded-xl bg-white/10" />;
  return <img src={src} width={size} height={size} className="rounded-xl bg-white p-2" alt="QR code" />;
}

/** Stringa standard per il QR del Wi-Fi (supportata da iPhone e Android) */
export function wifiQrText(ssid: string, password: string) {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  return password ? `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;` : `WIFI:T:nopass;S:${esc(ssid)};;`;
}

export function TimerBar({ endsAt, paused, remainingMs, total }: { endsAt?: number; paused: boolean; remainingMs?: number; total: number }) {
  const ms = useCountdown(endsAt, paused, remainingMs);
  const pct = Math.max(0, Math.min(100, (ms / (total * 1000)) * 100));
  const low = ms < 5000;
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full transition-[width] duration-100 ease-linear"
        style={{ width: `${pct}%`, background: low ? 'var(--fq-wrong)' : 'var(--fq-accent)' }}
      />
    </div>
  );
}

export function TimerNumber({ endsAt, paused, remainingMs, className = '' }: { endsAt?: number; paused: boolean; remainingMs?: number; className?: string }) {
  const ms = useCountdown(endsAt, paused, remainingMs);
  return (
    <span className={`font-display tabular-nums ${ms < 5000 ? 'text-wrong' : ''} ${className}`}>
      {paused ? '⏸' : Math.ceil(ms / 1000)}
    </span>
  );
}

export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-display text-white"
      style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

export function RankDelta({ rank, prevRank }: { rank: number; prevRank: number }) {
  const d = prevRank - rank;
  if (!d) return <span className="text-muted">–</span>;
  return <span className={d > 0 ? 'text-correct' : 'text-wrong'}>{d > 0 ? `▲${d}` : `▼${-d}`}</span>;
}

export const TYPE_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(TYPE_INFO).map(([k, v]) => [k, v.label]),
);

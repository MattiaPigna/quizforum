// Suoni sintetizzati (nessun file audio): musica d'attesa, timer, gong, rivelazione, buzzer, fanfara.
// Suonano sul maxischermo.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicTimer: number | undefined;
let volume = 0.7;

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.35;
    musicGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function audioBlocked() {
  return !!ctx && ctx.state === 'suspended';
}

export function unlockAudio() {
  ac();
}

export function setVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = volume;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.3, dest?: AudioNode, slideTo?: number) {
  const c = ac();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(dest ?? master!);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(start: number, dur: number, gain = 0.2, filter = 1200) {
  const c = ac();
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filter;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master!);
  src.start(start);
}

const N = (semi: number) => 440 * Math.pow(2, (semi - 9) / 12); // 0 = Do centrale circa

export const sfx = {
  tick() { const t = ac().currentTime; tone(1500, t, 0.05, 'square', 0.06); },
  tickUrgent() { const t = ac().currentTime; tone(1900, t, 0.08, 'square', 0.12); tone(950, t + 0.09, 0.06, 'square', 0.08); },
  intro() { const t = ac().currentTime; noise(t, 0.6, 0.15, 800); tone(N(12), t, 0.25, 'triangle', 0.2, undefined, N(24)); },
  open() { const t = ac().currentTime; [0, 4, 7, 12].forEach((s, i) => tone(N(12 + s), t + i * 0.07, 0.2, 'triangle', 0.18)); },
  gong() { const t = ac().currentTime; tone(110, t, 1.6, 'sine', 0.45); tone(220, t, 1.2, 'sine', 0.2); tone(330, t, 0.8, 'triangle', 0.1); },
  reveal() {
    const t = ac().currentTime;
    for (let i = 0; i < 10; i++) noise(t + i * 0.05, 0.05, 0.08 + i * 0.01, 300); // rullo
    [0, 4, 7, 12, 16].forEach((s, i) => tone(N(12 + s), t + 0.55 + i * 0.06, 0.6, 'triangle', 0.18));
  },
  correct() { const t = ac().currentTime; tone(N(19), t, 0.18, 'sine', 0.3); tone(N(24), t + 0.12, 0.35, 'sine', 0.3); },
  wrong() { const t = ac().currentTime; tone(160, t, 0.45, 'sawtooth', 0.18, undefined, 90); },
  buzz() { const t = ac().currentTime; tone(220, t, 0.35, 'sawtooth', 0.25); tone(233, t, 0.35, 'square', 0.12); },
  swoosh() { const t = ac().currentTime; noise(t, 0.4, 0.18, 2500); },
  join() { const t = ac().currentTime; tone(N(24), t, 0.08, 'sine', 0.12); tone(N(31), t + 0.06, 0.1, 'sine', 0.1); },
  fanfare() {
    const t = ac().currentTime;
    const seq: [number, number, number][] = [[7, 0, 0.15], [7, 0.15, 0.15], [7, 0.3, 0.15], [12, 0.45, 0.6], [4, 1.1, 0.25], [7, 1.35, 0.25], [12, 1.6, 0.9]];
    for (const [s, at, d] of seq) { tone(N(12 + s), t + at, d, 'sawtooth', 0.12); tone(N(s), t + at, d, 'triangle', 0.15); }
    for (let i = 0; i < 12; i++) noise(t + 1.6 + i * 0.04, 0.05, 0.05, 6000);
  },
};

/** musica d'attesa in loop (arpeggio morbido) */
export function startMusic() {
  if (musicTimer) return;
  const chords = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]];
  let bar = 0;
  const playBar = () => {
    const c = ac();
    const t = c.currentTime + 0.05;
    const ch = chords[bar % chords.length];
    tone(N(ch[0] - 12), t, 1.9, 'sine', 0.22, musicGain!);
    for (let i = 0; i < 8; i++) tone(N(ch[i % 4] + (i >= 4 ? 12 : 0)), t + i * 0.25, 0.3, 'triangle', 0.09, musicGain!);
    bar++;
  };
  playBar();
  musicTimer = window.setInterval(playBar, 2000);
}

export function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = undefined;
}

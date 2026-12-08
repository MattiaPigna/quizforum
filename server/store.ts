// Archivio locale su file JSON (nessun database da installare).
// Scritture atomiche: si scrive su .tmp e poi si rinomina, così un crash non corrompe i dati.
import fs from 'node:fs';
import path from 'node:path';
import type { Quiz, Settings } from '../src/shared/types';
import { DEFAULT_SETTINGS } from '../src/shared/types';

export interface Profile {
  id: string;
  nickname: string;
  nicknameKey: string; // minuscolo, per unicità
  pinHash: string; // scrypt
  pinSalt: string;
  color: string;
  createdAt: number;
  synced: boolean; // caricato su Supabase (fase successiva)
  lastSeen?: number;
  /** bloccato dalla regia: non può entrare */
  blocked?: boolean;
}

export interface Session {
  token: string;
  profileId: string;
  expiresAt: number;
}

export interface GameResult {
  id: string;
  quizId: string;
  quizTitle: string;
  startedAt: number;
  endedAt: number;
  players: { profileId: string; nickname: string; score: number; rank: number; correctCount: number; team?: string }[];
  synced: boolean;
}

interface Collections {
  profiles: Profile[];
  sessions: Session[];
  quizzes: Quiz[];
  results: GameResult[];
  settings: Settings;
}

export class Store {
  readonly dir: string;
  readonly mediaDir: string;
  private data: Collections;
  private timers = new Map<keyof Collections, NodeJS.Timeout>();

  constructor(dir: string) {
    this.dir = dir;
    this.mediaDir = path.join(dir, 'media');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.data = {
      profiles: this.load('profiles', []),
      sessions: this.load('sessions', []),
      quizzes: this.load('quizzes', []),
      results: this.load('results', []),
      settings: { ...DEFAULT_SETTINGS, ...this.load('settings', {}) },
    };
    // elimina sessioni scadute all'avvio
    const now = Date.now();
    this.data.sessions = this.data.sessions.filter((s) => s.expiresAt > now);
  }

  private file(name: string) {
    return path.join(this.dir, `${name}.json`);
  }

  private load<T>(name: string, fallback: T): T {
    try {
      return JSON.parse(fs.readFileSync(this.file(name), 'utf8')) as T;
    } catch {
      return fallback;
    }
  }

  /** salva con un piccolo ritardo per raggruppare tante scritture ravvicinate */
  save(name: keyof Collections, immediate = false) {
    const write = () => {
      this.timers.delete(name);
      const tmp = this.file(name) + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data[name], null, 1));
      fs.renameSync(tmp, this.file(name));
    };
    if (immediate) {
      clearTimeout(this.timers.get(name));
      write();
      return;
    }
    if (!this.timers.has(name)) this.timers.set(name, setTimeout(write, 300));
  }

  flush() {
    for (const name of [...this.timers.keys()]) this.save(name, true);
  }

  get profiles() { return this.data.profiles; }
  get sessions() { return this.data.sessions; }
  set sessions(v: Session[]) { this.data.sessions = v; }
  get quizzes() { return this.data.quizzes; }
  set quizzes(v: Quiz[]) { this.data.quizzes = v; }
  get results() { return this.data.results; }
  get settings() { return this.data.settings; }
  set settings(v: Settings) { this.data.settings = v; }

  /**
   * Copia di sicurezza di quiz, profili, risultati e impostazioni in data/backup/AAAA-MM-GG_HH-MM.
   * Si tengono le ultime 40 copie.
   */
  backup(reason = '') {
    try {
      this.flush();
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, '0');
      const name = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}${reason ? '_' + reason : ''}`;
      const root = path.join(this.dir, 'backup');
      const dest = path.join(root, name);
      fs.mkdirSync(dest, { recursive: true });
      for (const f of ['profiles', 'quizzes', 'results', 'settings']) {
        const src = this.file(f);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, `${f}.json`));
      }
      const all = fs.readdirSync(root).sort();
      for (const old of all.slice(0, Math.max(0, all.length - 40))) fs.rmSync(path.join(root, old), { recursive: true, force: true });
    } catch (e) {
      console.error('Backup non riuscito:', e);
    }
  }

  /** stato della partita in corso, per riprenderla dopo un riavvio */
  saveSnapshot(snapshot: unknown) {
    const f = this.file('current-game');
    if (snapshot == null) {
      fs.rmSync(f, { force: true });
      return;
    }
    fs.writeFileSync(f + '.tmp', JSON.stringify(snapshot));
    fs.renameSync(f + '.tmp', f);
  }

  loadSnapshot<T>(): T | null {
    return this.load<T | null>('current-game', null);
  }
}

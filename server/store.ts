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
  players: { profileId: string; nickname: string; score: number; rank: number; correctCount: number }[];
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

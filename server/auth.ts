// Account giocatore: nickname + PIN personale a 6 cifre.
// Il PIN non viene mai salvato in chiaro (scrypt + salt). Limite di tentativi contro i tentativi a forza bruta.
import crypto from 'node:crypto';
import type { Store, Profile } from './store';
import { isWeakPin, validNickname, PLAYER_COLORS } from '../src/shared/types';

const SESSION_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60_000;

export class AuthError extends Error {}

// scrypt asincrono: non blocca il server mentre tante persone si registrano insieme
function hashPin(pin: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(pin, salt, 32, (err, key) => (err ? reject(err) : resolve(key.toString('hex')))),
  );
}

export class Auth {
  private fails = new Map<string, { count: number; lockedUntil: number }>();

  constructor(private store: Store) {}

  private key(nickname: string) {
    return nickname.trim().toLowerCase();
  }

  private checkLock(key: string) {
    const f = this.fails.get(key);
    if (f && f.lockedUntil > Date.now()) {
      const min = Math.ceil((f.lockedUntil - Date.now()) / 60_000);
      throw new AuthError(`Troppi tentativi. Riprova tra ${min} minut${min === 1 ? 'o' : 'i'}.`);
    }
  }

  private registerFail(key: string) {
    const f = this.fails.get(key) ?? { count: 0, lockedUntil: 0 };
    f.count++;
    if (f.count >= MAX_FAILS) {
      f.lockedUntil = Date.now() + LOCK_MS;
      f.count = 0;
    }
    this.fails.set(key, f);
  }

  async register(nickname: string, pin: string): Promise<Profile> {
    nickname = nickname.trim().replace(/\s+/g, ' ');
    if (!validNickname(nickname)) throw new AuthError('Nickname non valido (2-20 caratteri: lettere, numeri, spazio, _ . -).');
    if (!/^\d{6}$/.test(pin)) throw new AuthError('Il PIN deve avere 6 cifre.');
    if (isWeakPin(pin)) throw new AuthError('PIN troppo facile: evita cifre uguali o in sequenza.');
    const key = this.key(nickname);
    if (this.store.profiles.some((p) => p.nicknameKey === key)) throw new AuthError('Nickname già in uso.');
    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = await hashPin(pin, salt);
    // ricontrolla dopo l'attesa: due registrazioni simultanee con lo stesso nickname
    if (this.store.profiles.some((p) => p.nicknameKey === key)) throw new AuthError('Nickname già in uso.');
    const profile: Profile = {
      id: 'p_' + crypto.randomBytes(8).toString('hex'),
      nickname,
      nicknameKey: key,
      pinSalt: salt,
      pinHash,
      color: PLAYER_COLORS[this.store.profiles.length % PLAYER_COLORS.length],
      createdAt: Date.now(),
      synced: false,
    };
    this.store.profiles.push(profile);
    this.store.save('profiles');
    return profile;
  }

  async login(nickname: string, pin: string): Promise<Profile> {
    const key = this.key(nickname);
    this.checkLock(key);
    const profile = this.store.profiles.find((p) => p.nicknameKey === key);
    // calcola l'hash anche se il profilo non esiste, così i tempi non rivelano i nickname registrati
    const hash = await hashPin(pin, profile?.pinSalt ?? 'nessun-profilo');
    const ok = !!profile && crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(profile.pinHash, 'hex'));
    if (!ok || !profile) {
      this.registerFail(key);
      throw new AuthError('Nickname o PIN errati.');
    }
    if (profile.blocked) throw new AuthError('Questo profilo è stato bloccato. Rivolgiti al presentatore.');
    this.fails.delete(key);
    return profile;
  }

  /** Nuova sessione. Le sessioni precedenti dello stesso profilo vengono invalidate:
   *  un telefono perso non può più rientrare. */
  createSession(profileId: string): string {
    const token = crypto.randomBytes(32).toString('base64url');
    this.store.sessions = this.store.sessions.filter((s) => s.profileId !== profileId && s.expiresAt > Date.now());
    this.store.sessions.push({ token, profileId, expiresAt: Date.now() + SESSION_HOURS * 3600_000 });
    this.store.save('sessions');
    return token;
  }

  profileFromToken(token: string | undefined): Profile | null {
    if (!token) return null;
    const s = this.store.sessions.find((x) => x.token === token && x.expiresAt > Date.now());
    if (!s) return null;
    return this.store.profiles.find((p) => p.id === s.profileId) ?? null;
  }

  logout(token: string) {
    this.store.sessions = this.store.sessions.filter((s) => s.token !== token);
    this.store.save('sessions');
  }

  /** Reset PIN dalla regia: invalida tutte le sessioni del profilo */
  async resetPin(profileId: string, newPin: string) {
    if (isWeakPin(newPin)) throw new AuthError('PIN non valido o troppo facile (6 cifre).');
    const p = this.store.profiles.find((x) => x.id === profileId);
    if (!p) throw new AuthError('Profilo non trovato.');
    p.pinSalt = crypto.randomBytes(16).toString('hex');
    p.pinHash = await hashPin(newPin, p.pinSalt);
    this.store.sessions = this.store.sessions.filter((s) => s.profileId !== profileId);
    this.fails.delete(p.nicknameKey);
    this.store.save('profiles');
    this.store.save('sessions');
  }

  static cookieHeader(token: string, maxAgeSec = SESSION_HOURS * 3600) {
    // HttpOnly: JavaScript non può leggerlo. Niente "Secure" perché in rete locale si usa http.
    return `fq_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
  }

  static tokenFromCookie(cookie: string | undefined): string | undefined {
    if (!cookie) return undefined;
    const m = /(?:^|;\s*)fq_session=([^;]+)/.exec(cookie);
    return m?.[1];
  }
}

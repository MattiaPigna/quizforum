// Accesso da internet (giga del telefono) tramite tunnel Cloudflare gratuito (trycloudflare.com).
// Il PC resta dietro al router: cloudflared apre una connessione in uscita e riceve un indirizzo https pubblico.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export type TunnelStatus = 'off' | 'starting' | 'on' | 'error';

export class Tunnel {
  status: TunnelStatus = 'off';
  url = '';
  error = '';
  private proc?: ChildProcess;
  private wanted = false;
  private retries = 0;
  private retryTimer?: NodeJS.Timeout;

  constructor(
    private port: number,
    private onChange: () => void,
    private named: () => { hostname: string; token: string } = () => ({ hostname: '', token: '' }),
  ) {}

  static findBinary(): string | null {
    const candidates = [
      path.join(path.dirname(process.execPath), 'cloudflared.exe'),
      path.join(process.cwd(), 'cloudflared.exe'),
      path.join(process.cwd(), 'native', 'bin', 'cloudflared.exe'),
    ];
    return candidates.find((c) => fs.existsSync(c)) ?? null;
  }

  private set(status: TunnelStatus, extra: Partial<Pick<Tunnel, 'url' | 'error'>> = {}) {
    this.status = status;
    if (extra.url !== undefined) this.url = extra.url;
    if (extra.error !== undefined) this.error = extra.error;
    this.onChange();
  }

  start() {
    this.wanted = true;
    if (this.proc) return;
    const bin = Tunnel.findBinary();
    if (!bin) return this.set('error', { error: 'cloudflared.exe non trovato nella cartella del programma.' });
    this.set('starting', { url: '', error: '' });
    const { hostname, token } = this.named();
    const personal = !!(hostname && token);
    // tunnel personale (dominio tuo, indirizzo fisso) oppure tunnel rapido con indirizzo casuale
    const args = personal
      ? ['tunnel', '--no-autoupdate', '--url', `http://localhost:${this.port}`, 'run', '--token', token]
      : ['tunnel', '--no-autoupdate', '--url', `http://localhost:${this.port}`];
    const p = spawn(bin, args, { windowsHide: true });
    this.proc = p;
    let found = personal ? 'https://' + hostname.replace(/^https?:\/\//, '').replace(/\/.*$/, '') : '';
    const onData = (buf: Buffer) => {
      const text = buf.toString();
      const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(text);
      if (m && !found) found = m[0];
      // il tunnel è pronto quando la prima connessione è registrata
      if (found && this.status !== 'on' && /Registered tunnel connection|connection[^\n]*registered/i.test(text)) {
        this.retries = 0;
        this.set('on', { url: found });
      }
    };
    p.stdout?.on('data', onData);
    p.stderr?.on('data', onData);
    // se il messaggio di registrazione non arriva, dopo un po' si usa comunque l'indirizzo trovato
    setTimeout(() => { if (found && this.status === 'starting' && this.proc === p) this.set('on', { url: found }); }, 8000);
    p.on('exit', (code) => {
      if (this.proc !== p) return;
      this.proc = undefined;
      if (!this.wanted) return this.set('off', { url: '' });
      // caduto: riprova (internet assente, rete instabile...)
      this.retries++;
      this.set('error', { url: '', error: `Tunnel interrotto (codice ${code}). Nuovo tentativo…` });
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.wanted && this.start(), Math.min(30_000, 3000 * this.retries));
    });
    p.on('error', (e) => this.set('error', { error: e.message }));
  }

  stop() {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    const p = this.proc;
    this.proc = undefined;
    try { p?.kill(); } catch { /* già chiuso */ }
    this.set('off', { url: '', error: '' });
  }
}

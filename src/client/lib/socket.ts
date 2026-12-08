// Connessione WebSocket con:
// - riconnessione automatica (1s, 2s, 4s... max 8s)
// - sincronizzazione dell'orologio col server (per il fastest finger equo)
// - conferma (ack) dei messaggi e reinvio se la rete cade
import { useEffect, useRef, useState, useCallback } from 'react';
import type { ClientMessage, ServerMessage } from '../../shared/types';

type Outgoing = ClientMessage extends infer M ? (M extends { reqId: number } ? Omit<M, 'reqId'> : never) : never;

let clockOffset = 0; // serverTime - localTime
export const serverNow = () => Date.now() + clockOffset;

export type ConnStatus = 'connecting' | 'open' | 'closed' | 'kicked' | 'unauthorized' | 'locked';

interface Pending {
  msg: ClientMessage;
  sentAt: number;
  resolve: (r: { ok: boolean; error?: string }) => void;
}

export function useGameSocket(
  params: string,
  onMessage: (m: ServerMessage) => void,
  enabled = true,
) {
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const wsRef = useRef<WebSocket | null>(null);
  const reqId = useRef(0);
  const pending = useRef(new Map<number, Pending>());
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let attempt = 0;
    let retryTimer: number | undefined;
    let syncTimer: number | undefined;
    let resendTimer: number | undefined;
    let best = { rtt: Infinity, offset: 0 };

    const syncClock = (ws: WebSocket) => {
      best = { rtt: Infinity, offset: clockOffset };
      let n = 0;
      const tick = () => {
        if (ws.readyState !== WebSocket.OPEN || n++ >= 6) return;
        ws.send(JSON.stringify({ t: 'ping', c: Date.now() }));
        window.setTimeout(tick, 150);
      };
      tick();
    };

    const connect = () => {
      setStatus('connecting');
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws?${params}`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setStatus('open');
        syncClock(ws);
        syncTimer = window.setInterval(() => syncClock(ws), 30_000);
        // reinvia ciò che non è stato confermato
        for (const p of pending.current.values()) ws.send(JSON.stringify(p.msg));
      };

      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data) as ServerMessage;
        if (m.t === 'pong') {
          const now = Date.now();
          const rtt = now - m.c;
          if (rtt < best.rtt) {
            best = { rtt, offset: m.s - (m.c + rtt / 2) };
            clockOffset = best.offset;
          }
          return;
        }
        if (m.t === 'ack') {
          const p = pending.current.get(m.reqId);
          if (p) {
            pending.current.delete(m.reqId);
            p.resolve({ ok: m.ok, error: m.error });
          }
          return;
        }
        if (m.t === 'kicked') {
          stopped = true;
          setStatus('kicked');
        }
        handler.current(m);
      };

      ws.onclose = (ev) => {
        clearInterval(syncTimer);
        if (wsRef.current === ws) wsRef.current = null;
        if (stopped) return;
        if (ev.code === 4004) {
          // partita iniziata e ingresso in ritardo non consentito: riprova ogni 10 s
          setStatus('locked');
          retryTimer = window.setTimeout(connect, 10_000);
          return;
        }
        if (ev.code === 4001 || ev.code === 4003) {
          setStatus('unauthorized');
          return;
        }
        setStatus('closed');
        const delay = Math.min(8000, 1000 * 2 ** attempt++);
        retryTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    // reinvio se un messaggio resta senza conferma per 2 secondi
    resendTimer = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      for (const p of pending.current.values()) {
        if (Date.now() - p.sentAt > 2000) {
          p.sentAt = Date.now();
          ws.send(JSON.stringify(p.msg));
        }
      }
    }, 1000);

    // il telefono torna dallo standby: riconnetti subito
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !wsRef.current && !stopped) {
        clearTimeout(retryTimer);
        attempt = 0;
        connect();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(syncTimer);
      clearInterval(resendTimer);
      document.removeEventListener('visibilitychange', onVisible);
      wsRef.current?.close();
    };
  }, [params, enabled]);

  const send = useCallback((msg: Outgoing): Promise<{ ok: boolean; error?: string }> => {
    const id = ++reqId.current;
    const full = { ...msg, reqId: id } as ClientMessage;
    return new Promise((resolve) => {
      pending.current.set(id, { msg: full, sentAt: Date.now(), resolve });
      const ws = wsRef.current;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(full));
      // dopo 15 secondi senza risposta si rinuncia
      window.setTimeout(() => {
        if (pending.current.delete(id)) resolve({ ok: false, error: 'Connessione assente.' });
      }, 15_000);
    });
  }, []);

  return { status, send };
}

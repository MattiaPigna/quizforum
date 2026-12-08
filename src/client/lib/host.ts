// Chiave della regia: arriva nell'URL (?key=...) e resta solo per questa scheda.
export function getHostKey(): string {
  const fromUrl = new URLSearchParams(location.search).get('key');
  if (fromUrl) {
    try { sessionStorage.setItem('fq_host_key', fromUrl); } catch { /* ignore */ }
    return fromUrl;
  }
  try { return sessionStorage.getItem('fq_host_key') ?? ''; } catch { return ''; }
}

export async function hostApi<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('x-host-key', getHostKey());
  if (init.body && typeof init.body === 'string') headers.set('content-type', 'application/json');
  const r = await fetch(path, { ...init, headers });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? `Errore ${r.status}`);
  return json as T;
}

export function hostUrl(page: string) {
  return `/${page}?key=${encodeURIComponent(getHostKey())}`;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from './client';
import { useAuth } from './auth';

export interface Loaded<T> {
  data?: T;
  error?: string;
  loading: boolean;
  reload: () => Promise<void>;
}

/** Reads one API path, again every `every` ms, and when asked. Waits until sign-in is known. */
export function useApi<T>(path: string | undefined, every = 30_000): Loaded<T> {
  const auth = useAuth();
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const reload = useCallback(async () => {
    if (!path || !auth.authenticated) return;
    try {
      const data = await api<T>('GET', path);
      if (alive.current) setState({ data, loading: false });
    } catch (e) {
      if (alive.current) setState((s) => ({ ...s, loading: false, error: e instanceof ApiError ? e.message : 'Could not load this.' }));
    }
  }, [path, auth.authenticated]);
  useEffect(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    void reload();
    if (!every) return;
    const t = setInterval(() => void reload(), every);
    return () => clearInterval(t);
  }, [reload, every]);
  return { ...state, reload };
}

/** A protected image (artwork, a proof photo) as an object URL, fetched with the sign-in token. */
export function useProtectedImage(path: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!path) return;
    let revoked = false;
    let made: string | undefined;
    void (async () => {
      const { getToken } = await import('./auth');
      const { API_URL } = await import('./config');
      const t = await getToken();
      const r = await fetch(`${API_URL}/api/v1${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
      if (!r.ok || revoked) return;
      const ct = r.headers.get('content-type') ?? '';
      if (!ct.startsWith('image/')) return; // a PDF is not shown as a picture
      made = URL.createObjectURL(await r.blob());
      setUrl(made);
    })().catch(() => {});
    return () => {
      revoked = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);
  return url;
}

import { getToken } from './auth';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}

type Opts = { auth?: boolean; form?: FormData };

/** One call to the API. Errors carry the words the server chose, which are written to be shown. */
export async function api<T = unknown>(method: string, path: string, body?: unknown, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.auth !== false) {
    const t = await getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  let payload: BodyInit | undefined;
  if (opts.form) payload = opts.form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, { method, headers, body: payload });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'NETWORK');
  }
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json().catch(() => undefined) : undefined;
  if (!res.ok) throw new ApiError((data as { error?: string } | undefined)?.error ?? 'Something went wrong. Try again.', res.status, (data as { code?: string } | undefined)?.code ?? 'ERROR');
  return data as T;
}

export const get = <T>(path: string, opts?: Opts) => api<T>('GET', path, undefined, opts);
export const post = <T>(path: string, body?: unknown, opts?: Opts) => api<T>('POST', path, body ?? {}, opts);
export const put = <T>(path: string, body?: unknown) => api<T>('PUT', path, body ?? {});
export const del = <T>(path: string) => api<T>('DELETE', path);
export const patch = <T>(path: string, body?: unknown) => api<T>('PATCH', path, body ?? {});
export const upload = <T>(path: string, form: FormData) => api<T>('POST', path, undefined, { form });

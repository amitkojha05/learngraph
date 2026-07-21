export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('lg_token');
}
export function setToken(t: string) { localStorage.setItem('lg_token', t); }
export function clearToken() { localStorage.removeItem('lg_token'); }

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers as any) };
  if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...opts, headers });
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth')) {
    clearToken();
    window.location.href = '/login';
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join('; ') : data.message || res.statusText;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export function masteryColor(score: number | null | undefined) {
  if (score == null) return '#8B93AC';
  if (score >= 0.8) return '#4ED6B8';
  if (score < 0.5) return '#F0647E';
  return '#F2A65A';
}
export function masteryLabel(score: number | null | undefined) {
  if (score == null) return 'not started';
  if (score >= 0.8) return 'mastered';
  if (score < 0.5) return 'weak';
  return 'learning';
}

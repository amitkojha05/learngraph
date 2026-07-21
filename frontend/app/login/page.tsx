'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, setToken } from '@/lib/api';
import { ErrorNote } from '@/components/bits';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const body = mode === 'login' ? { email, password } : { email, password, name };
      const res = await api<{ token: string }>(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(body) });
      setToken(res.token);
      router.replace('/dashboard');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="font-display font-bold text-2xl tracking-tight mb-1">
          Learn<span className="text-accent">Graph</span>
        </div>
        <p className="text-sm text-mut mb-6">
          Upload material, get a knowledge graph, and let the event stream adapt your study plan.
        </p>
        <div className="card">
          <div className="flex gap-2 mb-4">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`btn flex-1 ${mode === m ? 'border-accent text-body' : 'text-mut'}`}
              >
                {m === 'login' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3">
            {mode === 'register' && (
              <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            )}
            <input className="input" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input
              className="input" placeholder="Password (min 6 chars)" type="password" value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <button className="btn-primary" onClick={submit} disabled={busy}>
              {busy ? 'Working…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
            <ErrorNote error={error} />
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { ErrorNote } from '@/components/bits';
import { api } from '@/lib/api';

interface Msg { role: 'user' | 'tutor'; text: string; trace?: any[]; concepts?: string[]; excerpts?: any[] }

export default function Tutor() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openTrace, setOpenTrace] = useState<number | null>(null);

  async function ask() {
    const question = input.trim();
    if (question.length < 3 || busy) return;
    setInput(''); setError(null); setBusy(true);
    setMessages((m) => [...m, { role: 'user', text: question }]);
    try {
      const res = await api('/tutor/ask', { method: 'POST', body: JSON.stringify({ question }) });
      setMessages((m) => [...m, { role: 'tutor', text: res.answer, trace: res.trace, concepts: res.concepts, excerpts: res.excerpts }]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <div className="eyebrow">Graph-aware tutor</div>
      <h1 className="text-2xl font-bold mt-1 mb-2">Ask about your material</h1>
      <p className="text-sm text-mut mb-6">
        Answers are grounded in your Neo4j graph, vector-retrieved excerpts, and your live mastery — not generic knowledge.
      </p>

      <div className="flex flex-col gap-4 max-w-2xl">
        {messages.map((m, i) => (
          <div key={i} className={`card ${m.role === 'user' ? 'border-accent/40' : ''}`}>
            <div className="eyebrow">{m.role === 'user' ? 'You' : 'Tutor'}</div>
            <p className="text-sm mt-2 whitespace-pre-wrap">{m.text}</p>
            {m.role === 'tutor' && (
              <>
                {m.concepts && m.concepts.length > 0 && (
                  <div className="flex gap-2 flex-wrap mt-3">
                    {m.concepts.map((c) => (
                      <span key={c} className="badge text-accent" style={{ borderColor: '#8B7CFF55' }}>{c}</span>
                    ))}
                  </div>
                )}
                {m.trace && (
                  <button className="font-mono text-[11px] text-mut mt-3 hover:text-body" onClick={() => setOpenTrace(openTrace === i ? null : i)}>
                    {openTrace === i ? '▾ hide' : '▸ show'} reasoning trace ({m.trace.length} nodes)
                  </button>
                )}
                {openTrace === i && m.trace && (
                  <ol className="mt-2 flex flex-col gap-1">
                    {m.trace.map((t, j) => (
                      <li key={j} className="font-mono text-[11px] text-mut">
                        <span className="text-accent">{t.node}</span> — {t.detail}
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </div>
        ))}
        {messages.length === 0 && (
          <div className="card">
            <p className="text-sm text-mut">
              Try: “What should I learn before Dynamic Programming?” or “Why am I struggling with Recursion?”
            </p>
          </div>
        )}
        <div className="card">
          <div className="flex gap-2">
            <input className="input" placeholder="Ask the tutor…" value={input}
              onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} />
            <button className="btn-primary shrink-0" onClick={ask} disabled={busy || input.trim().length < 3}>
              {busy ? 'Thinking…' : 'Ask'}
            </button>
          </div>
          <ErrorNote error={error} />
        </div>
      </div>
    </Shell>
  );
}

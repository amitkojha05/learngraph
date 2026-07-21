'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Shell from '@/components/Shell';
import { ErrorNote, MasteryBadge } from '@/components/bits';
import { api } from '@/lib/api';

function PathInner() {
  const params = useSearchParams();
  const [concepts, setConcepts] = useState<string[]>([]);
  const [target, setTarget] = useState(params.get('target') || '');
  const [plan, setPlan] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/graph/concepts').then(setConcepts).catch(() => undefined); }, []);

  async function build(t?: string) {
    const goal = t || target;
    if (!goal) return;
    setBusy(true); setError(null); setPlan(null);
    try { setPlan(await api(`/path?target=${encodeURIComponent(goal)}`)); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  useEffect(() => { if (params.get('target')) build(params.get('target')!); /* eslint-disable-next-line */ }, []);

  return (
    <Shell>
      <div className="eyebrow">Learning path planner</div>
      <h1 className="text-2xl font-bold mt-1 mb-6">Prerequisite-first roadmaps</h1>

      <div className="card max-w-xl">
        <div className="flex gap-2">
          <input className="input" list="concepts" placeholder="Target concept, e.g. Dynamic Programming"
            value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && build()} />
          <datalist id="concepts">{concepts.map((c) => <option key={c} value={c} />)}</datalist>
          <button className="btn-primary shrink-0" onClick={() => build()} disabled={busy || !target}>Plan</button>
        </div>
        <ErrorNote error={error} />
      </div>

      {plan && (
        <div className="card mt-6">
          <div className="eyebrow">Prerequisite chain → {plan.target}</div>
          {plan.nextUp && (
            <p className="text-sm text-mut mt-2">
              Next up for you: <span className="text-body font-medium">{plan.nextUp}</span>
            </p>
          )}
          <ol className="mt-4 flex flex-col">
            {plan.steps.map((s: any) => (
              <li key={s.concept} className="flex gap-4 py-3 border-t border-line first:border-t-0">
                <span className="font-mono text-xs text-mut w-8 pt-1">{String(s.step).padStart(2, '0')}</span>
                <div className="flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className={`font-medium ${s.concept === plan.nextUp ? 'text-accent' : ''}`}>{s.concept}</span>
                    <MasteryBadge score={s.score} />
                  </div>
                  {s.summary && <p className="text-sm text-mut mt-1">{s.summary}</p>}
                  {s.prereqs.length > 0 && (
                    <p className="font-mono text-[11px] text-mut mt-1">requires: {s.prereqs.join(', ')}</p>
                  )}
                </div>
                <Link href={`/quiz?concept=${encodeURIComponent(s.concept)}`} className="btn h-fit">Quiz</Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Shell>
  );
}

export default function PathPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ink" />}>
      <PathInner />
    </Suspense>
  );
}

'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { StatCard } from '@/components/bits';
import { api } from '@/lib/api';

export default function Analytics() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api('/analytics/overview').then(setData).catch((e) => setError(e.message)); }, []);

  const maxBlocks = Math.max(1, ...(data?.bottlenecks || []).map((b: any) => b.blocks));
  const eventEntries = Object.entries(data?.events || {}).filter(([k]) => k !== 'total');

  return (
    <Shell>
      <div className="eyebrow">Graph analytics</div>
      <h1 className="text-2xl font-bold mt-1 mb-6">Where learning gets stuck</h1>
      {error && <p className="text-sm text-rose">{error}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Documents" value={data.totals.documents} />
            <StatCard label="Questions" value={data.totals.questions} />
            <StatCard label="Attempts" value={data.totals.attempts} />
            <StatCard label="Accuracy" value={`${Math.round((data.totals.accuracy || 0) * 100)}%`} />
          </div>

          <div className="grid md:grid-cols-2 gap-4 mt-6">
            <div className="card">
              <div className="eyebrow">Learning bottlenecks</div>
              <p className="text-xs text-mut mt-1">Concepts blocking the most downstream topics (Neo4j traversal).</p>
              {data.bottlenecks.length ? (
                <ul className="mt-4 flex flex-col gap-3">
                  {data.bottlenecks.map((b: any) => (
                    <li key={b.name} className="text-sm">
                      <div className="flex justify-between mb-1">
                        <span>{b.name}</span>
                        <span className="font-mono text-xs text-mut">blocks {b.blocks}</span>
                      </div>
                      <div className="h-1.5 rounded bg-ink overflow-hidden">
                        <div className="h-full bg-accent" style={{ width: `${(b.blocks / maxBlocks) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-mut mt-3">{data.graphOnline ? 'No prerequisite edges yet.' : 'Neo4j offline.'}</p>
              )}
            </div>

            <div className="card">
              <div className="eyebrow">Failure-prone prerequisites</div>
              <p className="text-xs text-mut mt-1">Low mastery despite repeated attempts.</p>
              {data.struggles.length ? (
                <ul className="mt-4 flex flex-col gap-2">
                  {data.struggles.map((s: any) => (
                    <li key={s.concept} className="flex justify-between text-sm">
                      <span>{s.concept}</span>
                      <span className="font-mono text-xs text-rose">
                        {Math.round(s.accuracy * 100)}% over {s.attempts} tries
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-mut mt-3">No struggle patterns detected yet.</p>
              )}
            </div>
          </div>

          <div className="card mt-6">
            <div className="eyebrow">Event stream · {data.eventsDriver}</div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2 mt-3">
              {eventEntries.map(([k, v]) => (
                <div key={k} className="flex justify-between text-sm border-b border-line py-1.5">
                  <span className="font-mono text-[11px] text-mut">{k}</span>
                  <span className="font-mono text-xs">{v as number}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-mut mt-3">
              {(data.events?.total ?? 0)} total events consumed by the mastery engine · AI provider: <span className="font-mono">{data.aiProvider}</span>
            </p>
          </div>
        </>
      )}
    </Shell>
  );
}

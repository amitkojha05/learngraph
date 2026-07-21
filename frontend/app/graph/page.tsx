'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation } from 'd3-force';
import Shell from '@/components/Shell';
import { Empty, MasteryBadge } from '@/components/bits';
import { api, masteryColor } from '@/lib/api';

const W = 860;
const H = 560;

export default function GraphPage() {
  const [data, setData] = useState<{ nodes: any[]; links: any[] } | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const simRef = useRef<any>(null);

  useEffect(() => {
    api('/graph').then(setData).catch((e) => setError(e.message));
    api('/mastery')
      .then((m) => {
        const map: Record<string, number> = {};
        for (const c of m.concepts || []) map[c.concept] = c.score;
        setScores(map);
      })
      .catch(() => undefined);
  }, []);

  const sim = useMemo(() => {
    if (!data) return null;
    const nodes = data.nodes.map((n) => ({ ...n, id: n.name }));
    const links = data.links.map((l) => ({ source: l.from, target: l.to }));
    return { nodes, links };
  }, [data]);

  useEffect(() => {
    if (!sim) return;
    simRef.current?.stop();
    const s = forceSimulation(sim.nodes as any)
      .force('link', forceLink(sim.links as any).id((d: any) => d.id).distance(110))
      .force('charge', forceManyBody().strength(-320))
      .force('center', forceCenter(W / 2, H / 2))
      .force('collide', forceCollide(34))
      .on('tick', () => setTick((t) => t + 1));
    simRef.current = s;
    return () => { s.stop(); };
  }, [sim]);

  return (
    <Shell>
      <div className="eyebrow">Knowledge graph</div>
      <h1 className="text-2xl font-bold mt-1 mb-2">Concepts &amp; prerequisites</h1>
      <p className="text-sm text-mut mb-4">
        Edges point from a concept to what it <span className="font-mono">requires</span>. Node color = your mastery.
      </p>

      {error && <Empty title={error} />}
      {data && data.nodes.length === 0 && (
        <Empty title="Graph is empty — ingest some content first." action={<Link href="/upload" className="btn-primary">Add content</Link>} />
      )}

      {sim && sim.nodes.length > 0 && (
        <div className="flex gap-4 flex-col lg:flex-row">
          <div className="card p-2 overflow-hidden flex-1">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[560px]">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#3A4462" />
                </marker>
              </defs>
              {sim.links.map((l: any, i: number) => (
                <line
                  key={i}
                  className="edge"
                  x1={l.source.x} y1={l.source.y} x2={l.target.x} y2={l.target.y}
                  stroke="#3A4462" strokeWidth={1.5} markerEnd="url(#arrow)"
                />
              ))}
              {sim.nodes.map((n: any) => (
                <g key={n.id} transform={`translate(${n.x || 0},${n.y || 0})`} onClick={() => setSelected(n)} style={{ cursor: 'pointer' }}>
                  <circle
                    r={16}
                    fill="#161B2C"
                    stroke={masteryColor(n.id in scores ? scores[n.id] : null)}
                    strokeWidth={selected?.id === n.id ? 4 : 2.5}
                  />
                  <text y={30} textAnchor="middle" fill="#E8EAF3" fontSize={11} className="font-sans select-none">
                    {n.id.length > 22 ? n.id.slice(0, 20) + '…' : n.id}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="card lg:w-72 shrink-0 h-fit">
            <div className="eyebrow">Selected concept</div>
            {selected ? (
              <>
                <h2 className="text-lg font-bold mt-2">{selected.id}</h2>
                <div className="mt-2"><MasteryBadge score={selected.id in scores ? scores[selected.id] : null} /></div>
                <p className="text-sm text-mut mt-3">{selected.summary || 'No summary extracted.'}</p>
                <div className="flex flex-col gap-2 mt-4">
                  <Link className="btn-primary" href={`/quiz?concept=${encodeURIComponent(selected.id)}`}>Quiz this concept</Link>
                  <Link className="btn" href={`/path?target=${encodeURIComponent(selected.id)}`}>Plan path to here</Link>
                </div>
              </>
            ) : (
              <p className="text-sm text-mut mt-2">Click a node to inspect it.</p>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

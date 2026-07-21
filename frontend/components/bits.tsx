'use client';
import { masteryColor, masteryLabel } from '@/lib/api';

export function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card">
      <div className="eyebrow">{label}</div>
      <div className="font-display text-3xl mt-2">{value}</div>
      {hint && <div className="text-xs text-mut mt-1">{hint}</div>}
    </div>
  );
}

export function MasteryBadge({ score }: { score: number | null | undefined }) {
  const c = masteryColor(score);
  return (
    <span className="badge" style={{ color: c, borderColor: `${c}55` }}>
      {score == null ? '—' : `${Math.round(score * 100)}%`} {masteryLabel(score)}
    </span>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="text-sm text-rose border border-rose/30 bg-rose/10 rounded-xl px-3 py-2 mt-3">{error}</div>;
}

export function Empty({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="card text-center py-10">
      <p className="text-mut">{title}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

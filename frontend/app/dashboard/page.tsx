'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { Empty, MasteryBadge, StatCard } from '@/components/bits';
import { api } from '@/lib/api';

export default function Dashboard() {
  const [mastery, setMastery] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);

  useEffect(() => {
    api('/events/SessionStarted', { method: 'POST' }).catch(() => undefined);
    api('/mastery').then(setMastery).catch(() => undefined);
    api('/analytics/overview').then(setOverview).catch(() => undefined);
  }, []);

  const weak = mastery?.concepts?.filter((c: any) => c.status === 'weak' && c.attempts > 0).slice(0, 5) || [];
  const due = mastery?.dueReviews || 0;
  const hasContent = (overview?.totals?.documents || 0) > 0;

  return (
    <Shell>
      <div className="eyebrow">Overview</div>
      <h1 className="text-2xl font-bold mt-1 mb-6">Your learning state</h1>

      {!hasContent && overview && (
        <Empty
          title="No content yet — upload notes or load the bundled DSA sample to build your first knowledge graph."
          action={<Link href="/upload" className="btn-primary">Add content</Link>}
        />
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
        <StatCard label="Mastered" value={mastery?.mastered ?? '—'} hint="score ≥ 80%" />
        <StatCard label="Weak concepts" value={mastery?.weak ?? '—'} hint="score < 50%" />
        <StatCard label="Due reviews" value={due} hint="SM-2 schedule" />
        <StatCard label="Streak" value={`${overview?.streak ?? 0}d`} hint="days with correct answers" />
      </div>

      <div className="grid md:grid-cols-2 gap-4 mt-6">
        <div className="card">
          <div className="eyebrow">Next best action</div>
          {due > 0 ? (
            <>
              <p className="mt-2 text-sm text-mut">
                {due} concept{due > 1 ? 's are' : ' is'} due for spaced-repetition review.
              </p>
              <Link href="/quiz" className="btn-primary mt-4">Start review session</Link>
            </>
          ) : weak.length ? (
            <>
              <p className="mt-2 text-sm text-mut">Your weakest concept is “{weak[0].concept}”. Drill it before it blocks downstream topics.</p>
              <Link href={`/quiz?concept=${encodeURIComponent(weak[0].concept)}`} className="btn-primary mt-4">
                Quiz {weak[0].concept}
              </Link>
            </>
          ) : hasContent ? (
            <>
              <p className="mt-2 text-sm text-mut">Nothing due. Generate fresh questions or plan a path to a bigger target.</p>
              <div className="flex gap-2 mt-4">
                <Link href="/quiz" className="btn-primary">Take a quiz</Link>
                <Link href="/path" className="btn">Plan a path</Link>
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-mut">Add content to unlock quizzes, paths, and the tutor.</p>
          )}
        </div>

        <div className="card">
          <div className="eyebrow">Weak concepts</div>
          {weak.length ? (
            <ul className="mt-3 flex flex-col gap-2">
              {weak.map((c: any) => (
                <li key={c.concept} className="flex items-center justify-between gap-2 text-sm">
                  <Link className="hover:text-accent" href={`/quiz?concept=${encodeURIComponent(c.concept)}`}>
                    {c.concept}
                  </Link>
                  <MasteryBadge score={c.score} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-mut">No weak spots detected yet — answer some questions and the mastery engine will find them.</p>
          )}
        </div>
      </div>

      {overview && (
        <div className="card mt-6">
          <div className="eyebrow">Event stream</div>
          <p className="mt-2 text-sm text-mut">
            {overview.events?.total ?? 0} events processed via <span className="font-mono text-body">{overview.eventsDriver}</span> ·
            AI provider <span className="font-mono text-body">{overview.aiProvider}</span> ·
            graph {overview.graphOnline ? 'online' : 'offline'}
          </p>
        </div>
      )}
    </Shell>
  );
}

'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Shell from '@/components/Shell';
import { ErrorNote } from '@/components/bits';
import { api } from '@/lib/api';

function QuizInner() {
  const params = useSearchParams();
  const [concepts, setConcepts] = useState<string[]>([]);
  const [concept, setConcept] = useState(params.get('concept') || '');
  const [difficulty, setDifficulty] = useState('medium');
  const [questions, setQuestions] = useState<any[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [session, setSession] = useState({ answered: 0, correct: 0 });
  const [sessionInfo, setSessionInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const startedAt = useRef(Date.now());

  useEffect(() => { api('/graph/concepts').then(setConcepts).catch(() => undefined); }, []);

  function begin(qs: any[], info: string) {
    setQuestions(qs); setIdx(0); setPicked(null); setResult(null);
    setSession({ answered: 0, correct: 0 }); setSessionInfo(info);
    startedAt.current = Date.now();
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  const generate = () =>
    run(async () => {
      if (!concept) throw new Error('Pick a concept first');
      const qs = await api('/quiz/generate', { method: 'POST', body: JSON.stringify({ concept, difficulty, count: 3 }) });
      begin(qs, `Fresh ${difficulty} questions on ${concept}`);
    });

  const adaptive = () =>
    run(async () => {
      const res = await api('/quiz/next');
      if (!res.questions.length) throw new Error('No content yet — upload material or load the sample first');
      begin(res.questions, `Adaptive pick: ${res.concept} (${res.reason})`);
    });

  const submit = () =>
    run(async () => {
      if (picked == null) return;
      const q = questions[idx];
      const r = await api('/quiz/answer', {
        method: 'POST',
        body: JSON.stringify({ questionId: q.id, answerIndex: picked, timeMs: Date.now() - startedAt.current }),
      });
      setResult(r);
      setSession((s) => ({ answered: s.answered + 1, correct: s.correct + (r.correct ? 1 : 0) }));
    });

  function next() {
    setPicked(null); setResult(null); startedAt.current = Date.now();
    setIdx((i) => i + 1);
  }

  const q = questions[idx];
  const done = questions.length > 0 && idx >= questions.length;

  return (
    <Shell>
      <div className="eyebrow">Adaptive quiz</div>
      <h1 className="text-2xl font-bold mt-1 mb-6">Test what the graph says you need</h1>

      {!questions.length && (
        <div className="card max-w-xl">
          <div className="eyebrow">Start a session</div>
          <div className="flex flex-col gap-3 mt-3">
            <input className="input" list="concepts" placeholder="Concept (from your graph)" value={concept} onChange={(e) => setConcept(e.target.value)} />
            <datalist id="concepts">{concepts.map((c) => <option key={c} value={c} />)}</datalist>
            <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {['easy', 'medium', 'hard', 'application', 'interview'].map((d) => <option key={d}>{d}</option>)}
            </select>
            <div className="flex gap-2">
              <button className="btn-primary" onClick={generate} disabled={busy}>Generate &amp; start</button>
              <button className="btn" onClick={adaptive} disabled={busy}>Let the engine pick</button>
            </div>
          </div>
          <ErrorNote error={error} />
        </div>
      )}

      {q && !done && (
        <div className="card max-w-xl">
          <div className="flex items-center justify-between">
            <div className="eyebrow">{sessionInfo}</div>
            <div className="font-mono text-xs text-mut">{idx + 1} / {questions.length}</div>
          </div>
          <p className="mt-4 font-medium">{q.prompt}</p>
          <div className="flex flex-col gap-2 mt-4">
            {q.options.map((o: string, i: number) => {
              let border = 'border-line';
              if (result) {
                if (i === result.correctIndex) border = 'border-teal';
                else if (i === picked) border = 'border-rose';
              } else if (i === picked) border = 'border-accent';
              return (
                <button key={i} disabled={!!result} onClick={() => setPicked(i)}
                  className={`text-left rounded-xl border ${border} bg-ink px-4 py-3 text-sm transition-colors hover:border-accent/60 disabled:hover:border-inherit`}>
                  {o}
                </button>
              );
            })}
          </div>
          {!result ? (
            <button className="btn-primary mt-4" onClick={submit} disabled={picked == null || busy}>Check answer</button>
          ) : (
            <div className="mt-4">
              <p className={`text-sm font-medium ${result.correct ? 'text-teal' : 'text-rose'}`}>
                {result.correct ? 'Correct — mastery event published.' : 'Not quite — scheduled for a 10-minute retry.'}
              </p>
              {result.explanation && <p className="text-sm text-mut mt-2">{result.explanation}</p>}
              <button className="btn mt-4" onClick={next}>{idx + 1 < questions.length ? 'Next question' : 'Finish'}</button>
            </div>
          )}
          <ErrorNote error={error} />
        </div>
      )}

      {done && (
        <div className="card max-w-xl">
          <div className="eyebrow">Session complete</div>
          <p className="font-display text-3xl mt-2">{session.correct} / {session.answered}</p>
          <p className="text-sm text-mut mt-2">
            Every answer was published as a <span className="font-mono">QuestionAnswered</span> event — the mastery
            engine has already updated your scores and SM-2 review schedule.
          </p>
          <div className="flex gap-2 mt-4">
            <button className="btn-primary" onClick={adaptive} disabled={busy}>Next adaptive set</button>
            <button className="btn" onClick={() => setQuestions([])}>Change concept</button>
          </div>
        </div>
      )}
    </Shell>
  );
}

export default function QuizPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ink" />}>
      <QuizInner />
    </Suspense>
  );
}

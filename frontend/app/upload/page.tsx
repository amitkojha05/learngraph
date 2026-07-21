'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Shell from '@/components/Shell';
import { ErrorNote } from '@/components/bits';
import { api, API_URL, getToken } from '@/lib/api';

export default function Upload() {
  const [docs, setDocs] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => api('/content').then(setDocs).catch(() => undefined), []);
  useEffect(() => { refresh(); }, [refresh]);

  // Poll while any document is still processing
  useEffect(() => {
    if (!docs.some((d) => d.status === 'processing')) return;
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [docs, refresh]);

  async function run(fn: () => Promise<any>) {
    setBusy(true);
    setError(null);
    try { await fn(); await refresh(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  const submitText = () =>
    run(async () => {
      await api('/content/text', { method: 'POST', body: JSON.stringify({ title: title || 'Pasted notes', text }) });
      setTitle(''); setText('');
    });

  const loadSample = () => run(() => api('/content/sample', { method: 'POST' }));

  const uploadFile = () =>
    run(async () => {
      const file = fileRef.current?.files?.[0];
      if (!file) throw new Error('Choose a .pdf, .md, or .txt file first');
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/content/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body: fd,
      });
      if (!res.ok) throw new Error((await res.json()).message || 'Upload failed');
      if (fileRef.current) fileRef.current.value = '';
    });

  return (
    <Shell>
      <div className="eyebrow">Content ingestion</div>
      <h1 className="text-2xl font-bold mt-1 mb-6">Feed the graph</h1>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <div className="eyebrow">Paste notes or markdown</div>
          <input className="input mt-3" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea
            className="input mt-2 h-40 resize-y"
            placeholder="Paste lecture notes, markdown, or an article. Headings become concepts."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn-primary mt-3" onClick={submitText} disabled={busy || text.length < 20}>
            Extract concepts
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <div className="card">
            <div className="eyebrow">Upload a file</div>
            <input ref={fileRef} type="file" accept=".pdf,.md,.txt,.markdown" className="mt-3 text-sm text-mut file:btn file:mr-3" />
            <button className="btn mt-3" onClick={uploadFile} disabled={busy}>Upload &amp; extract</button>
          </div>
          <div className="card">
            <div className="eyebrow">No material handy?</div>
            <p className="text-sm text-mut mt-2">Load the bundled “DSA Foundations” guide — 10 concepts from Arrays to System Design with a full prerequisite chain.</p>
            <button className="btn mt-3" onClick={loadSample} disabled={busy}>Load sample content</button>
          </div>
        </div>
      </div>
      <ErrorNote error={error} />

      <div className="card mt-6">
        <div className="eyebrow">Documents</div>
        {docs.length === 0 && <p className="text-sm text-mut mt-2">Nothing ingested yet.</p>}
        <ul className="mt-3 flex flex-col divide-y divide-line">
          {docs.map((d) => (
            <li key={d.id} className="py-3 flex items-center justify-between gap-3 text-sm">
              <div>
                <div>{d.title}</div>
                <div className="text-xs text-mut font-mono mt-0.5">
                  {d.sourceType} · {d.conceptCount} concepts · {d.chunkCount} chunks
                </div>
              </div>
              <span
                className="badge"
                style={{
                  color: d.status === 'ready' ? '#4ED6B8' : d.status === 'failed' ? '#F0647E' : '#F2A65A',
                  borderColor: '#262D42',
                }}
              >
                {d.status}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}

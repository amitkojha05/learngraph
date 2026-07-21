'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearToken, getToken } from '@/lib/api';

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/upload', label: 'Content' },
  { href: '/graph', label: 'Graph' },
  { href: '/quiz', label: 'Quiz' },
  { href: '/path', label: 'Path' },
  { href: '/tutor', label: 'Tutor' },
  { href: '/analytics', label: 'Analytics' },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) router.replace('/login');
    else setReady(true);
  }, [router]);

  if (!ready) return <div className="min-h-screen bg-ink" />;

  return (
    <div className="min-h-screen flex">
      <aside className="w-52 shrink-0 border-r border-line px-4 py-6 flex flex-col gap-6 sticky top-0 h-screen">
        <Link href="/dashboard" className="font-display font-bold text-lg tracking-tight">
          Learn<span className="text-accent">Graph</span>
        </Link>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-lg px-3 py-2 text-sm transition-colors ${
                pathname.startsWith(n.href) ? 'bg-panel text-body border border-line' : 'text-mut hover:text-body'
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <button
          className="btn mt-auto text-mut"
          onClick={() => { clearToken(); router.replace('/login'); }}
        >
          Sign out
        </button>
      </aside>
      <main className="flex-1 px-6 py-8 max-w-5xl mx-auto w-full">{children}</main>
    </div>
  );
}

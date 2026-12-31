'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Card, Empty, Page, SearchBox, useMe } from '@/components/ui';
import { HELP } from '@/lib/help';
export default function HelpPage() {
  const { can } = useMe(), [q, setQ] = useState(''), words = q.toLowerCase().split(/\s+/).filter(Boolean), list = HELP.filter((h) => can(h.perm) && words.every((w) => `${h.q} ${h.group} ${h.steps.join(' ')}`.toLowerCase().includes(w))), groups = [...new Set(list.map((h) => h.group))];
  return <Page title="How do I…?" intro="Short steps for everyday jobs. Each one has a button that takes you to the right page."><div className="mb-4"><SearchBox value={q} onChange={setQ} placeholder="Search, for example coupon" /></div>
    {!list.length && <div className="card"><Empty title="Nothing matches">Try one word, such as price, order or banner.</Empty></div>}
    <div className="grid items-start gap-4 lg:grid-cols-2">{groups.map((g) => <Card key={g} title={g} pad={false}><ul className="border-t border-line">{list.filter((h) => h.group === g).map((h) => <li key={h.q} className="border-b border-line last:border-0"><details className="group" open={words.length > 0 && list.length < 4}><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-2.5 font-semibold hover:bg-page">{h.q}<ChevronRight size={18} className="shrink-0 text-mute transition group-open:rotate-90" /></summary><div className="px-5 pb-5"><ol className="mb-4 list-decimal space-y-1.5 pl-5">{h.steps.map((s) => <li key={s}>{s}</li>)}</ol><Link href={h.href} className="btn-primary">{h.go}</Link></div></details></li>)}</ul></Card>)}</div></Page>;
}

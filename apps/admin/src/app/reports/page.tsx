'use client';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Load, Page } from '@/components/ui';
export default function Reports() { return <Page title="Reports" intro="Open a report to choose dates, see totals, print it or download it."><Load path="/reports">{(d) => <ul className="card grid sm:grid-cols-2">{d.reports.map((r: any) => <li key={r.key} className="border-b border-line sm:odd:border-r"><Link href={`/reports/${r.key}`} className="flex h-full items-center justify-between gap-3 px-5 py-4 hover:bg-page"><span><span className="block font-semibold">{r.title}</span><span className="text-mute">{r.description}</span></span><ChevronRight size={18} className="shrink-0 text-mute" /></Link></li>)}</ul>}</Load></Page>; }

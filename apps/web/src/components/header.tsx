'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Heart, Menu, Search, ShoppingCart, Truck, User, X } from 'lucide-react';
import useSWR from 'swr';
import type { Cat } from '@/lib/types';
import { cx, inr } from '@/lib/format';
import { useStore } from './store';
import { Pic, Sheet } from './ui';

export function Logo({ className }: { className?: string }) { const { store } = useStore().config; return <Link href="/" aria-label={`${store.name} home`} className={cx('shrink-0', className)}>{store.logo ? <img src={store.logo} alt={store.name} className="h-9 w-auto max-w-[180px] object-contain" /> : <span className="display text-[25px] font-light uppercase tracking-[.14em] text-white sm:text-[27px]">{store.name}</span>}</Link>; }

function Announcements() {
  const { announcements: a } = useStore().config, [i, setI] = useState(0), [stop, setStop] = useState(false);
  useEffect(() => { if (a.length < 2 || stop) return; const t = setInterval(() => setI((x) => (x + 1) % a.length), 5000); return () => clearInterval(t); }, [a.length, stop]);
  if (!a.length) return null; const x = a[i % a.length]!, b = 'grid size-9 place-items-center'; const go = (d: number) => { setStop(true); setI((v) => (v + d + a.length) % a.length); };
  return <div role="region" aria-label="Announcements" className="flex items-center justify-center gap-2 bg-primary text-sm font-semibold text-white">{a.length > 1 && <button type="button" className={b} aria-label="Previous announcement" onClick={() => go(-1)}><ChevronLeft size={16} /></button>}<p className="min-w-0 truncate py-2 text-center sm:min-w-[380px]">{x.link ? <Link href={x.link} className="hover:underline">{x.text}</Link> : x.text}</p>{a.length > 1 && <button type="button" className={b} aria-label="Next announcement" onClick={() => go(1)}><ChevronRight size={16} /></button>}</div>;
}

function SearchBox({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const [q, setQ] = useState(''), [term, setTerm] = useState(''), [open, setOpen] = useState(false), router = useRouter(), box = useRef<HTMLFormElement>(null);
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 220); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, []);
  const { data, isLoading } = useSWR<{ products: { id: string; name: string; slug: string; image?: string; minPrice: number }[]; categories: { name: string; slug: string }[]; brands: { name: string; slug: string }[] }>(term.length > 1 ? `/search/suggest?q=${encodeURIComponent(term)}` : null, { keepPreviousData: true });
  const go = (href: string) => { setOpen(false); onDone?.(); router.push(href); };
  const none = data && !data.products.length && !data.categories.length && !data.brands.length;
  return <form ref={box} role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(`/shop?q=${encodeURIComponent(q.trim())}`); }} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
    <Search size={18} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
    <input type="search" autoFocus={autoFocus} aria-label="Search products" placeholder="Search products" value={q} maxLength={60} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} className="h-11 w-full rounded-full border-2 border-transparent bg-white pl-10 pr-4 text-base text-ink outline-none placeholder:font-semibold placeholder:text-ink/75 focus:border-primary" />
    {open && term.length > 1 && <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-white p-3 text-ink shadow-xl">{isLoading && !data ? <div className="skeleton h-24" /> : none ? <p className="p-3 text-mute">Nothing matches “{term}”. Check the spelling or try a shorter word.</p> : data && <>
      {(data.categories.length > 0 || data.brands.length > 0) && <div className="mb-2 flex flex-wrap gap-2 p-1">{[...data.categories.map((c) => ({ n: c.name, h: `/category/${c.slug}` })), ...data.brands.map((b) => ({ n: b.name, h: `/shop?brand=${b.slug}` }))].map((x) => <button type="button" key={x.h} onClick={() => go(x.h)} className="rounded-full bg-blush px-4 py-2 text-sm font-medium hover:bg-petal">{x.n}</button>)}</div>}
      <ul>{data.products.map((p) => <li key={p.id}><button type="button" onClick={() => go(`/product/${p.slug}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-blush"><span className="relative size-12 shrink-0 overflow-hidden rounded-lg"><Pic src={p.image} sizes="48px" className="object-cover" /></span><span className="min-w-0 flex-1 truncate text-[15px]">{p.name}</span><span className="text-sm font-semibold">{inr(p.minPrice)}</span></button></li>)}</ul>
      <button type="submit" className="mt-1 w-full rounded-xl p-3 text-left text-sm font-semibold text-primary hover:bg-blush">See all results for “{term}”</button></>}</div>}
  </form>;
}

function Mega({ c, close }: { c: Cat; close: () => void }) {
  const kids = c.children.filter((k) => k.showInMenu);
  return <div className="absolute inset-x-0 top-full border-t border-line bg-white text-ink shadow-xl"><div className="wrap grid grid-cols-[1fr_auto] gap-10 py-8" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) close(); }}>
    <div className="grid grid-cols-3 content-start gap-x-8 gap-y-6 xl:grid-cols-4">{kids.map((k) => <div key={k.id}><Link href={`/category/${k.slug}`} className="font-semibold hover:text-primary">{k.name}</Link><ul className="mt-2 space-y-1.5">{k.children.filter((x) => x.showInMenu).map((x) => <li key={x.id}><Link href={`/category/${x.slug}`} className="text-[15px] text-mute hover:text-ink">{x.name}</Link></li>)}</ul></div>)}
      <div className="col-span-full flex flex-wrap gap-5 border-t border-line pt-4"><Link href={`/category/${c.slug}`} className="link">All {c.name.toLowerCase()}</Link>{c.promoLinks.map((l) => <Link key={l.link} href={l.link} className="link">{l.label}</Link>)}</div></div>
    <div className="flex gap-4">{c.featuredProducts.map((p) => <Link key={p.id} href={`/product/${p.slug}`} className="w-44 text-sm"><span className="relative block aspect-square overflow-hidden rounded-xl"><Pic src={p.images[0]?.url} alt="" sizes="176px" className="object-cover" /></span><span className="mt-2 block font-medium">{p.name}</span></Link>)}{!c.featuredProducts.length && (c.banner || c.image) && <Link href={`/category/${c.slug}`} aria-label={`Shop ${c.name}`} className="relative block h-44 w-80 overflow-hidden rounded-xl"><Pic src={c.banner || c.image} alt="" sizes="320px" className="object-cover" /></Link>}</div>
  </div></div>;
}

export function Header() {
  const { config, cart, me, wish, setDrawer } = useStore(), [menu, setMenu] = useState(false), [open, setOpen] = useState<string | null>(null), path = usePathname(), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { setMenu(false); setOpen(null); }, [path]);
  const cats = config.categories.filter((c) => c.showInMenu), icon = 'relative grid size-11 place-items-center rounded-full hover:bg-white/15';
  const hover = (id: string | null) => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(id), id ? 90 : 160); };
  const Dot = ({ n }: { n: number }) => n > 0 ? <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-white">{n}</span> : null;
  if (path.startsWith('/checkout')) return <header className="bg-black text-white"><div className="wrap flex h-16 items-center justify-between"><Logo /><Link href="/cart" className="text-[15px] font-semibold underline underline-offset-4">Back to cart</Link></div></header>;
  return <><Announcements /><header className="sticky top-0 z-40 bg-black text-white" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(null); }} onMouseLeave={() => hover(null)}>
    <div className="wrap flex min-h-15 items-center gap-1 xl:gap-3 xl:!px-6 2xl:gap-5"><button type="button" className={cx(icon, '-ml-2 xl:hidden')} aria-label="Open menu" onClick={() => setMenu(true)}><Menu size={25} /></button><Logo className="mr-auto xl:mr-0" />
      <nav aria-label="Main" className="hidden min-w-0 xl:block"><ul className="flex flex-wrap">{cats.map((c) => <li key={c.id} onMouseEnter={() => hover(c.children.length ? c.id : null)} className="flex items-center"><Link href={`/category/${c.slug}`} className={cx('whitespace-nowrap py-3 pl-2 text-[13px] uppercase tracking-wide hover:text-[#ff7fb2]', open === c.id && 'text-[#ff7fb2]')}>{c.name}</Link>{c.children.length > 0 && <button type="button" aria-expanded={open === c.id} aria-label={`${c.name} menu`} className="grid h-9 w-5 place-items-center" onClick={() => setOpen(open === c.id ? null : c.id)}><ChevronDown size={12} className={cx('transition', open === c.id && 'rotate-180')} /></button>}{open === c.id && <Mega c={c} close={() => setOpen(null)} />}</li>)}{config.navigation.promoLinks.map((l) => <li key={l.link} onMouseEnter={() => hover(null)}><Link href={l.link} className="block whitespace-nowrap px-2 py-3 text-[13px] font-bold uppercase tracking-wide text-[#ff7fb2] hover:underline">{l.label}</Link></li>)}</ul></nav>
      <div className="ml-auto hidden max-w-[300px] flex-1 basis-[170px] sm:block"><SearchBox /></div>
      <div className="flex shrink-0 items-center"><Link href={me ? '/account' : '/login'} className={cx(icon, 'max-sm:hidden')} aria-label={me ? 'My account' : 'Sign in'}><User size={21} strokeWidth={1.7} /></Link><Link href="/track" className={cx(icon, 'max-lg:hidden xl:max-[1339px]:hidden')} aria-label="Track an order"><Truck size={22} strokeWidth={1.6} /></Link><Link href="/wishlist" className={icon} aria-label={`Wishlist, ${wish.length} saved`}><Heart size={21} strokeWidth={1.7} /><Dot n={wish.length} /></Link><button type="button" className={icon} aria-label={`Cart, ${cart?.count ?? 0} items`} onClick={() => setDrawer(true)}><ShoppingCart size={21} strokeWidth={1.7} /><Dot n={cart?.count ?? 0} /></button></div></div>
    <div className="wrap pb-3 sm:hidden"><SearchBox /></div>
  </header>
  <Sheet open={menu} onClose={() => setMenu(false)} side="left" title="Menu"><nav aria-label="Mobile" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMenu(false); }}><ul className="divide-y divide-line">{cats.map((c) => <li key={c.id}>{c.children.length ? <details className="group"><summary className="flex min-h-13 list-none items-center justify-between py-3 text-lg font-medium">{c.name}<ChevronDown size={18} className="transition group-open:rotate-180" /></summary><ul className="pb-3 pl-3"><li><Link className="block py-2.5" href={`/category/${c.slug}`}>All {c.name.toLowerCase()}</Link></li>{c.children.filter((k) => k.showInMenu).map((k) => <li key={k.id}><Link className="block py-2.5 text-mute" href={`/category/${k.slug}`}>{k.name}</Link></li>)}</ul></details> : <Link className="block py-3.5 text-lg font-medium" href={`/category/${c.slug}`}>{c.name}</Link>}</li>)}{config.navigation.promoLinks.map((l) => <li key={l.link}><Link className="block py-3.5 text-lg font-semibold text-accent" href={l.link}>{l.label}</Link></li>)}</ul>
    <ul className="mt-6 space-y-1 rounded-xl bg-blush p-3">{[[me ? 'My account' : 'Sign in or register', me ? '/account' : '/login'], ['Track an order', '/track'], ['Blog', '/blog'], ['Find a store', '/stores'], ['Help', '/faq'], ['Contact us', '/contact']].map(([n, h]) => <li key={h}><Link href={h!} className="block px-2 py-2.5">{n}</Link></li>)}</ul></nav></Sheet></>;
}
export { X };

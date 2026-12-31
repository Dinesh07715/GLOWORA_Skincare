'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import useSWR, { SWRConfig, mutate as globalMutate } from 'swr';
import { Bell, Boxes, CircleHelp, ExternalLink, FileText, Home, LogOut, Megaphone, Menu, Package, Settings, ShoppingCart, Tag, TrendingUp, UserRound, Users, X } from 'lucide-react';
import { api, post } from '@/lib/api';
import { cx, dayTime } from '@/lib/format';
import { STORE } from '@/lib/store';
import { Acts } from './act';
import { Failed, type Me, MeCtx, Modal, Toasts } from './ui';

type Item = [label: string, href: string, perm: string];
export const NAV: { title: string; icon: any; items: Item[] }[] = [
  { title: 'Home', icon: Home, items: [['Home', '/', 'dashboard:read']] },
  { title: 'Orders', icon: ShoppingCart, items: [['All orders', '/orders', 'orders:read'], ['Shipments', '/shipments', 'shipping:read'], ['Returns', '/returns', 'refunds:read'], ['Refunds', '/refunds', 'refunds:read'], ['Payments', '/payments', 'payments:read']] },
  { title: 'Products', icon: Package, items: [['All products', '/products', 'products:read'], ['Categories', '/categories', 'categories:read'], ['Collections', '/collections', 'categories:read'], ['Brands', '/brands', 'categories:read'], ['Media library', '/media', 'products:write']] },
  { title: 'Stock', icon: Boxes, items: [['Stock levels', '/inventory', 'inventory:read'], ['Stock history', '/inventory/history', 'inventory:read'], ['Waiting customers', '/inventory/waiting', 'inventory:read']] },
  { title: 'Customers', icon: Users, items: [['All customers', '/customers', 'customers:read'], ['Reviews', '/reviews', 'reviews:read'], ['Support requests', '/support', 'support:read'], ['Wallet', '/wallet', 'wallet:read']] },
  { title: 'Offers', icon: Tag, items: [['Coupons and offers', '/promotions', 'coupons:read'], ['Cashback', '/wallet/cashback', 'wallet:read']] },
  { title: 'Marketing', icon: Megaphone, items: [['Campaigns', '/campaigns', 'marketing:read'], ['Customer groups', '/segments', 'marketing:read'], ['Newsletter', '/newsletter', 'marketing:read']] },
  { title: 'Website', icon: FileText, items: [['Homepage', '/homepage', 'content:read'], ['Banners', '/banners', 'content:read'], ['Menus and notices', '/website', 'content:read'], ['Pages', '/pages', 'content:read'], ['Blog', '/blog', 'content:read'], ['FAQs', '/faqs', 'content:read'], ['Stores', '/stores', 'content:read'], ['Job openings', '/vacancies', 'content:read']] },
  { title: 'Reports', icon: TrendingUp, items: [['Reports', '/reports', 'reports:read']] },
  { title: 'Settings', icon: Settings, items: [['Store settings', '/settings', 'settings:read'], ['Delivery charges', '/delivery', 'shipping:read'], ['Messages', '/messages', 'notifications:read'], ['Connected services', '/integrations', 'settings:read'], ['Staff and roles', '/staff', 'staff:read'], ['Activity log', '/logs', 'logs:read']] },
];
const OPEN = ['/login', '/forgot-password', '/reset-password'];
const best = (path: string) => NAV.flatMap((g) => g.items).map(([, h]) => h).filter((h) => (h === '/' ? path === '/' : path === h || path.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];

function Side({ me, close }: { me: Me; close?: () => void }) {
  const path = usePathname(), here = best(path), groups = NAV.map((g) => ({ ...g, items: g.items.filter(([, , p]) => me.permissions.includes(p)) })).filter((g) => g.items.length), at = groups.find((g) => g.items.some(([, h]) => h === here))?.title, [open, setOpen] = useState<string | undefined>(at); useEffect(() => setOpen(at), [at]);
  return <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-3">{groups.map(({ title, icon: I, items }) => items.length === 1 ? <Link key={title} href={items[0]![1]} onClick={close} aria-current={items[0]![1] === here ? 'page' : undefined} className={cx('mb-0.5 flex min-h-10 items-center gap-3 rounded-lg px-3 font-semibold', items[0]![1] === here ? 'bg-tint text-primary' : 'hover:bg-page')}><I size={19} />{title === 'Home' ? title : items[0]![0]}</Link>
    : <div key={title} className="mb-0.5"><button type="button" aria-expanded={open === title} onClick={() => setOpen(open === title ? undefined : title)} className={cx('flex min-h-10 w-full items-center gap-3 rounded-lg px-3 font-semibold hover:bg-page', at === title && 'text-primary')}><I size={19} />{title}</button>{open === title && <ul className="mb-1.5">{items.map(([l, h]) => <li key={h}><Link href={h} onClick={close} aria-current={h === here ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-lg pr-3 pl-[43px]', h === here ? 'bg-tint font-semibold text-primary' : 'text-[#4c4147] hover:bg-page')}>{l}</Link></li>)}</ul>}</div>)}</nav>;
}
function Alerts() {
  const { data, mutate } = useSWR('/alerts', { refreshInterval: 60_000 }), [open, setOpen] = useState(false), unread = data?.unread ?? 0;
  return <><button type="button" aria-label={unread ? `Alerts, ${unread} new` : 'Alerts'} onClick={() => setOpen(true)} className="relative grid size-10 place-items-center rounded-lg hover:bg-page"><Bell size={20} />{unread > 0 && <span className="absolute top-1 right-1 min-w-[18px] rounded-full bg-bad px-1 text-center text-[11px] leading-[18px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}</button>
    {open && <Modal side title="Alerts" onClose={() => { setOpen(false); if (unread) void post('/alerts/read').then(() => mutate()); }}>{!data?.alerts.length ? <p className="py-10 text-center text-mute">Nothing needs your attention.</p> : <ul className="-mx-5 -mt-4">{data.alerts.map((a: any) => { const body = <><span className="flex items-start gap-2 font-semibold">{!a.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" />}{a.title}</span><span className="block text-[#4c4147]">{a.message}</span><span className="text-sm text-mute">{dayTime(a.createdAt)}</span></>; return <li key={a._id} className="border-b border-line">{a.link ? <Link href={a.link} onClick={() => { setOpen(false); void post('/alerts/read').then(() => mutate()); }} className="block px-5 py-3 hover:bg-page">{body}</Link> : <div className="px-5 py-3">{body}</div>}</li>; })}</ul>}</Modal>}</>;
}
export const signOut = async () => { await post('/auth/logout').catch(() => {}); await globalMutate(() => true, undefined, { revalidate: false }); location.href = '/login'; };
function Frame({ me, children }: { me: Me; children: ReactNode }) {
  const [menu, setMenu] = useState(false), store = STORE;
  const side = (close?: () => void) => <><Link href="/" onClick={close} className="flex h-16 shrink-0 items-center gap-2.5 border-b border-line px-6 text-xl font-bold text-primary">Glowora <span className="text-sm font-semibold text-mute">Dashboard</span></Link><Side me={me} close={close} /><div className="border-t border-line p-3"><Link href="/help" onClick={close} className="flex min-h-10 items-center gap-3 rounded-lg px-3 font-semibold hover:bg-page"><CircleHelp size={18} />How do I…?</Link><a href={store} target="_blank" rel="noreferrer" className="flex min-h-10 items-center gap-3 rounded-lg px-3 font-semibold hover:bg-page"><ExternalLink size={18} />View website</a></div></>;
  return <div className="lg:flex"><a href="#main" className="btn-primary fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">Skip to content</a><aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-white lg:flex">{side()}</aside>
    <div className="min-w-0 flex-1"><div className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-white px-4 lg:px-8"><button type="button" aria-label="Open menu" onClick={() => setMenu(true)} className="grid size-10 place-items-center rounded-lg hover:bg-page lg:hidden"><Menu size={22} /></button><span className="text-lg font-bold text-primary lg:hidden">Glowora</span><span className="ml-auto" /><Alerts /><Link href="/account" className="flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-page"><UserRound size={20} /><span className="hidden text-left leading-tight sm:block"><span className="block font-semibold">{me.name}</span><span className="block text-[13px] text-mute">{me.role.name}</span></span></Link><button type="button" aria-label="Sign out" title="Sign out" onClick={() => void signOut()} className="grid size-10 place-items-center rounded-lg hover:bg-page"><LogOut size={19} /></button></div><main id="main" className="px-4 py-6 lg:px-8">{children}</main></div>
    {menu && <Drawer close={() => setMenu(false)}>{side(() => setMenu(false))}</Drawer>}</div>;
}
function Drawer({ children, close }: { children: ReactNode; close: () => void }) { useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [close]); return <div role="dialog" aria-modal aria-label="Menu" className="fixed inset-0 z-40 lg:hidden"><button aria-label="Close menu" tabIndex={-1} onClick={close} className="absolute inset-0 bg-ink/45" /><div className="relative flex h-full w-72 flex-col bg-white"><button type="button" aria-label="Close menu" onClick={close} className="absolute top-3 right-3 grid size-10 place-items-center rounded-lg hover:bg-page"><X size={20} /></button>{children}</div></div>; }
function Gate({ children }: { children: ReactNode }) {
  const path = usePathname(), router = useRouter(), pub = OPEN.includes(path), { data, error, mutate } = useSWR<{ admin: Me | null }>('/auth/me'), me = data?.admin;
  useEffect(() => { const f = () => void mutate({ admin: null }, false); addEventListener('gw-signed-out', f); return () => removeEventListener('gw-signed-out', f); }, [mutate]);
  useEffect(() => { if (!data) return; if (!me && !pub) router.replace(`/login${path !== '/' ? `?next=${encodeURIComponent(path + location.search)}` : ''}`); else if (me?.mustChangePassword && path !== '/account') router.replace('/account'); }, [data, me, pub, path, router]);
  if (pub) return <>{children}</>;
  if (error && !data) return <div className="grid min-h-dvh place-items-center"><Failed error={error} retry={() => void mutate()} /></div>;
  if (!me) return <div className="grid min-h-dvh place-items-center text-mute" role="status">Opening the dashboard</div>;
  const need = NAV.flatMap((g) => g.items).find(([, h]) => h === best(path))?.[2], ok = !need || me.permissions.includes(need), first = NAV.flatMap((g) => g.items).find(([, , p]) => me.permissions.includes(p));
  return <MeCtx.Provider value={me}><Frame me={me}>{ok ? children : <div className="card px-6 py-14 text-center"><p className="text-lg font-semibold">Your role does not include this page</p><p className="mt-1 text-mute">Ask an administrator if you need it.</p>{first && <Link href={first[1]} className="btn-primary mt-4">Go to {first[0].toLowerCase()}</Link>}</div>}</Frame></MeCtx.Provider>;
}
export function Shell({ children }: { children: ReactNode }) { return <SWRConfig value={{ fetcher: (k: string) => api(k), revalidateOnFocus: false, shouldRetryOnError: false }}><Toasts><Acts><Suspense><Gate>{children}</Gate></Suspense></Acts></Toasts></SWRConfig>; }

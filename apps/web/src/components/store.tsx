'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import useSWR, { SWRConfig } from 'swr';
import { api, errText, get, guestWish } from '@/lib/api';
import type { Config, Customer, Quote } from '@/lib/types';
import { track } from '@/lib/analytics';

interface Toast { id: number; text: string; tone: 'ok' | 'bad' }
interface Store {
  config: Config; me: Customer | null | undefined; setMe: (c: Customer | null) => Promise<void>; cart: Quote | undefined; setCart: (q: Quote) => void; refreshCart: () => void; add: (variantId: string, qty?: number, open?: boolean) => Promise<boolean>;
  wish: string[]; toggleWish: (id: string, name?: string) => Promise<void>; refreshWish: () => void; drawer: boolean; setDrawer: (v: boolean) => void; toast: (text: string, tone?: Toast['tone']) => void;
}
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);

function Inner({ config, children }: { config: Config; children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]), [drawer, setDrawer] = useState(false), [guest, setGuest] = useState<string[]>([]), n = useRef(0);
  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => { const id = ++n.current; setToasts((t) => [...t.slice(-2), { id, text, tone }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500); }, []);
  const { data: auth, mutate: mutAuth } = useSWR<{ customer: Customer | null }>('/auth/me'), me = auth?.customer === undefined ? undefined : auth.customer;
  const { data: cart, mutate: mutCart } = useSWR<Quote>('/cart');
  const { data: saved, mutate: mutWish } = useSWR<{ ids: string[] }>(me ? '/wishlist' : null);
  useEffect(() => setGuest(guestWish.read()), []);
  const setCart = useCallback((q: Quote) => void mutCart(q, { revalidate: false }), [mutCart]), refreshCart = useCallback(() => void mutCart(), [mutCart]), refreshWish = useCallback(() => void mutWish(), [mutWish]);
  const setMe = useCallback(async (c: Customer | null) => {
    await mutAuth({ customer: c }, { revalidate: false }); void mutCart();
    // Hearts saved before signing in move to the account.
    const g = guestWish.read(); if (c && g.length) { await api('/wishlist', { body: { productIds: g } }).then(() => { guestWish.write([]); setGuest([]); }).catch(() => {}); } if (c) void mutWish(); else void mutWish({ ids: [] }, { revalidate: false });
  }, [mutAuth, mutCart, mutWish]);
  const add = useCallback(async (variantId: string, qty = 1, open = true) => {
    try { const q = await api<Quote>('/cart/items', { body: { variantId, qty } }); setCart(q); const l = q.lines.find((x) => x.variantId === variantId); if (l) track('add_to_cart', { value: (l.unitPrice * qty) / 100, items: [{ item_id: l.sku, item_name: l.name, price: l.unitPrice / 100, quantity: qty }] }); if (open) setDrawer(true); return true; }
    catch (e) { toast(errText(e), 'bad'); return false; }
  }, [setCart, toast]);
  const wish = me ? (saved?.ids ?? []) : guest;
  const toggleWish = useCallback(async (id: string, name = 'Product') => {
    const has = wish.includes(id);
    if (!me) { const next = has ? wish.filter((x) => x !== id) : [...wish, id].slice(-100); guestWish.write(next); setGuest(next); }
    else try { const w = await (has ? api(`/wishlist/${id}`, { method: 'DELETE' }) : api('/wishlist', { body: { productIds: [id] } })); void mutWish(w, { revalidate: false }); } catch (e) { return toast(errText(e), 'bad'); }
    toast(has ? `${name} removed from your wishlist` : `${name} saved to your wishlist`);
  }, [wish, me, mutWish, toast]);
  const value = useMemo<Store>(() => ({ config, me, setMe, cart, setCart, refreshCart, add, wish, toggleWish, refreshWish, drawer, setDrawer, toast }), [config, me, setMe, cart, setCart, refreshCart, add, wish, toggleWish, refreshWish, drawer, toast]);
  return <Ctx.Provider value={value}>{children}
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 sm:bottom-6">{toasts.map((t) => <div key={t.id} className={`animate-in pointer-events-auto rounded-full px-5 py-3 text-sm font-medium text-white shadow-lg ${t.tone === 'bad' ? 'bg-bad' : 'bg-ink'}`}>{t.text}</div>)}</div>
  </Ctx.Provider>;
}
export function StoreProvider(p: { config: Config; children: ReactNode }) {
  return <SWRConfig value={{ fetcher: get, revalidateOnFocus: false, shouldRetryOnError: false }}><Inner {...p} /></SWRConfig>;
}

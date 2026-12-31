'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ChevronRight, Loader2, Minus, Plus, Star, X } from 'lucide-react';
import { cx, inr } from '@/lib/format';

/** Uploaded pictures are resized for each screen; pictures pasted from other sites are shown as they are. */
export function Pic({ src, alt = '', sizes = '50vw', className, priority, fill = true, width, height, quality }: { src?: string | null; alt?: string; sizes?: string; className?: string; priority?: boolean; fill?: boolean; width?: number; height?: number; quality?: 75 | 85 }) {
  if (!src) return <span aria-hidden className={cx(fill && 'absolute inset-0', 'block bg-blush', className)} />;
  const own = src.startsWith('/media/') || src.startsWith('https://res.cloudinary.com/');
  return <Image src={src} alt={alt} unoptimized={!own} className={className} sizes={sizes} quality={quality} {...(priority ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {})} {...(fill ? { fill: true } : { width: width ?? 200, height: height ?? 200 })} />;
}
export function Stars({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  return <span role="img" aria-label={`${value} out of 5 stars`} className={cx('inline-flex', className)}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} strokeWidth={1.5} className={i <= Math.round(value) ? 'fill-accent text-accent' : 'text-ink/30'} />)}</span>;
}
export function Price({ price, mrp, max, big, first }: { price: number; mrp?: number; max?: number; big?: boolean; first?: boolean }) {
  const off = mrp && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
  return <p className={cx('flex flex-wrap items-baseline gap-x-2', first && 'justify-center', big ? 'text-2xl' : 'text-[15px]')}><span className={cx('font-bold', first && off > 0 && 'order-1')}>{max && max > price && !big ? 'From ' : ''}{inr(price)}</span>{off > 0 && <><s className={cx('text-mute', first && 'order-0', big ? 'text-base' : 'text-[13px]')}><span className="sr-only">MRP </span>{inr(mrp!)}</s><span className={cx('font-bold text-good', first && 'order-2', big ? 'text-base' : 'text-[13px]')}>{off}% off</span></>}</p>;
}
export const Spinner = ({ size = 18 }: { size?: number }) => <Loader2 size={size} className="animate-spin" aria-hidden />;
export function Button({ busy, tone = 'primary', className, children, ...p }: ComponentProps<'button'> & { busy?: boolean; tone?: 'primary' | 'line' | 'soft' }) {
  return <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy} className={cx({ primary: 'btn-primary', line: 'btn-line', soft: 'btn-soft' }[tone], className)}>{busy && <Spinner />}{children}</button>;
}
export function Field({ label, error, hint, className, as, children, ...p }: Omit<ComponentProps<'input'>, 'ref'> & { label: string; error?: string; hint?: string; as?: 'textarea' | 'select'; rows?: number; children?: ReactNode }) {
  const id = useId(), d = error ? `${id}e` : hint ? `${id}h` : undefined, T = (as ?? 'input') as any;
  return <div className={className}><label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}{!p.required && !p.readOnly && as !== 'select' && <span className="font-normal text-mute"> (optional)</span>}</label>
    <T id={id} {...p} aria-invalid={!!error} aria-describedby={d} className="field">{children}</T>
    {error ? <p id={`${id}e`} className="mt-1 text-sm text-bad">{error}</p> : hint && <p id={`${id}h`} className="mt-1 text-sm text-mute">{hint}</p>}</div>;
}
export function Check({ label, className, ...p }: ComponentProps<'input'> & { label: ReactNode }) { return <label className={cx('flex cursor-pointer items-start gap-3 text-[15px]', className)}><input type="checkbox" {...p} className="mt-0.5 size-5 shrink-0 accent-primary" /><span>{label}</span></label>; }
export function Qty({ value, max, onChange, disabled, label = 'Quantity' }: { value: number; max: number; onChange: (n: number) => void; disabled?: boolean; label?: string }) {
  const b = 'grid size-11 place-items-center disabled:opacity-30';
  return <div role="group" aria-label={label} className="inline-flex items-center rounded-full border border-ink/25 bg-white"><button type="button" className={b} aria-label="One less" disabled={disabled || value <= 1} onClick={() => onChange(value - 1)}><Minus size={16} /></button><span aria-live="polite" className="w-7 text-center font-semibold tabular-nums">{value}</span><button type="button" className={b} aria-label="One more" disabled={disabled || value >= max} onClick={() => onChange(value + 1)}><Plus size={16} /></button></div>;
}
/** Built on the browser's own dialog, which traps focus and closes on Escape. */
export function Sheet({ open, onClose, title, children, side = 'right', footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; side?: 'right' | 'left' | 'center'; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (open && !d.open) { d.showModal(); document.body.style.overflow = 'hidden'; } if (!open && d.open) d.close(); return () => { if (open) document.body.style.overflow = ''; }; }, [open]);
  return <dialog ref={ref} aria-labelledby={id} onClose={onClose} onCancel={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} className={cx('m-0 max-h-none max-w-none bg-white text-ink backdrop:bg-ink/50', side === 'center' ? 'fixed inset-x-0 bottom-0 top-auto max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl sm:inset-0 sm:m-auto sm:h-fit sm:w-[min(560px,92vw)] sm:rounded-2xl' : cx('fixed inset-y-0 h-dvh w-[min(430px,92vw)]', side === 'right' ? 'open:animate-slide left-auto right-0' : 'open:animate-slide-left left-0 right-auto'))}>
    {open && <div className={cx('flex flex-col', side !== 'center' && 'h-full')}><div className="flex items-center justify-between border-b border-line px-5 py-3"><h2 id={id} className="text-xl">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-blush"><X size={20} /></button></div><div className="flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>{footer && <div className="border-t border-line p-5">{footer}</div>}</div>}
  </dialog>;
}
export function Crumbs({ items }: { items: { name: string; href?: string }[] }) { return <nav aria-label="Breadcrumb" className="py-4 text-sm text-mute"><ol className="flex flex-wrap items-center gap-1"><li><Link href="/" className="hover:text-ink">Home</Link></li>{items.map((i, k) => <li key={k} className="flex items-center gap-1"><ChevronRight size={13} aria-hidden />{i.href ? <Link href={i.href} className="hover:text-ink">{i.name}</Link> : <span aria-current="page" className="text-ink">{i.name}</span>}</li>)}</ol></nav>; }
export function Empty({ title, text, action, href, page }: { page?: boolean; title: string; text?: string; action?: string; href?: string }) { return <div className="flex flex-col items-center rounded-2xl bg-blush px-6 py-14 text-center">{page ? <h1 className="text-3xl">{title}</h1> : <h2 className="text-2xl">{title}</h2>}{text && <p className="mt-2 max-w-md text-mute">{text}</p>}{action && href && <Link href={href} className="btn-primary mt-6">{action}</Link>}</div>; }
export const Problem = ({ text, retry }: { text: string; retry?: () => void }) => <div role="alert" className="rounded-xl border border-bad/30 bg-bad/5 p-4 text-[15px] text-bad">{text}{retry && <button type="button" onClick={retry} className="ml-3 font-semibold underline">Try again</button>}</div>;
export function Loading({ rows = 3 }: { rows?: number }) { return <div role="status" aria-label="Loading" className="space-y-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-20" />)}</div>; }
export function Countdown({ to, onEnd }: { to: string; onEnd?: () => void }) {
  const [left, setLeft] = useState<number | null>(null), done = useRef(false);
  useEffect(() => { const t = () => { const l = Math.max(0, +new Date(to) - Date.now()); setLeft(l); if (!l && !done.current) { done.current = true; onEnd?.(); } }; t(); const i = setInterval(t, 1000); return () => clearInterval(i); }, [to, onEnd]);
  if (left == null) return null; const s = Math.floor(left / 1000), d = Math.floor(s / 86400), p = (n: number) => String(n).padStart(2, '0');
  return <span className="tabular-nums">{d > 0 && `${d}d `}{p(Math.floor((s % 86400) / 3600))}:{p(Math.floor((s % 3600) / 60))}:{p(s % 60)}</span>;
}
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) { return pages > 1 ? <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-4"><Button tone="line" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button><span className="text-sm">Page {page} of {pages}</span><Button tone="line" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button></nav> : null; }

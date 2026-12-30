'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, errText } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useStore } from './store';
import { Button, Check, Field, Loading, Problem } from './ui';

/** Only paths on this site are followed after signing in. */
const safe = (n: string | null) => (n && /^\/(?![/\\])/.test(n) ? n : '/account');
export const Panel = ({ title, text, children }: { title: string; text?: string; children: ReactNode }) => <div className="wrap max-w-[520px] py-12"><h1 className="text-4xl sm:text-5xl">{title}</h1>{text && <p className="mt-2 text-mute">{text}</p>}<div className="mt-7">{children}</div></div>;
export function useForm<T extends Record<string, any>>(init: T) {
  const [v, set] = useState(init), [errs, setErrs] = useState<Record<string, string>>({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const f = (k: keyof T & string) => ({ value: v[k] as string, error: errs[k], onChange: (e: any) => set((x) => ({ ...x, [k]: e.target.value })) });
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); setErrs({}); try { await fn(); } catch (e) { setErr(errText(e)); if (e instanceof ApiError && e.details) setErrs(e.details); } setBusy(false); };
  return { v, set, f, err, setErr, busy, run };
}
const Google = () => useStore().config.features.google ? <><a href="/api/store/auth/google" className="btn-line w-full">Continue with Google</a><p className="my-5 text-center text-sm text-mute">or use your email</p></> : null;
export function LoginForm() {
  const sp = useSearchParams(), router = useRouter(), { me, setMe } = useStore(), { v, f, err, setErr, busy, run } = useForm({ email: '', password: '' }), next = safe(sp.get('next'));
  useEffect(() => { if (sp.get('error') === 'google') setErr('Google sign-in did not finish. Try again or use your email.'); }, [sp, setErr]); useEffect(() => { if (me) router.replace(next); }, [me, next, router]);
  return <Panel title="Sign in"><Google /><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { const r = await api('/auth/login', { body: v }); await setMe(r.customer); track('login'); }); }}>{err && <Problem text={err} />}<Field label="Email" type="email" required autoComplete="email" {...f('email')} /><Field label="Password" type="password" required autoComplete="current-password" {...f('password')} /><Link href="/forgot-password" className="link inline-block text-[15px]">Forgot password?</Link><Button type="submit" busy={busy} className="w-full">Sign in</Button></form><p className="mt-6">New here? <Link href={`/register${sp.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="link">Create an account</Link></p></Panel>;
}
export function RegisterForm() {
  const sp = useSearchParams(), router = useRouter(), { me, setMe, config } = useStore(), { v, set, f, err, busy, run } = useForm({ name: '', email: '', phone: '', password: '', referralCode: sp.get('ref') ?? '', marketing: false }), [sent, setSent] = useState(false), next = safe(sp.get('next'));
  useEffect(() => { if (me) router.replace(next); }, [me, next, router]);
  if (sent) return <Panel title="Check your email" text={`We sent a link to ${v.email}. Open it to finish creating your account.`}><Link className="btn-primary" href="/login">Go to sign in</Link></Panel>;
  return <Panel title="Create an account"><Google /><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { const { referralCode, ...b } = v, r = await api('/auth/register', { body: { ...b, ...(referralCode ? { referralCode } : {}) } }); track('sign_up'); if (r.customer) await setMe(r.customer); else setSent(true); }); }}>{err && <Problem text={err} />}<Field label="Full name" required autoComplete="name" maxLength={80} {...f('name')} /><Field label="Email" type="email" required autoComplete="email" {...f('email')} /><Field label="Mobile number" type="tel" autoComplete="tel" {...f('phone')} /><Field label="Password" type="password" required autoComplete="new-password" minLength={8} hint="At least 8 characters, with a letter and a number" {...f('password')} />{config.features.referral && <Field label="Referral code" maxLength={12} {...f('referralCode')} />}<Check label="Send me new shades and offers by email and SMS" checked={v.marketing} onChange={(e) => set({ ...v, marketing: e.target.checked })} /><p className="text-sm text-mute">By creating an account you agree to our <Link href="/pages/terms-and-conditions" className="underline">terms</Link> and <Link href="/pages/privacy-policy" className="underline">privacy policy</Link>.</p><Button type="submit" busy={busy} className="w-full">Create account</Button></form><p className="mt-6">Already have one? <Link href="/login" className="link">Sign in</Link></p></Panel>;
}
export function ForgotForm() {
  const { v, f, err, busy, run } = useForm({ email: '' }), [ok, setOk] = useState('');
  return <Panel title="Reset your password" text={ok ? undefined : 'We will email you a link to choose a new one.'}>{ok ? <p role="status" className="rounded-xl bg-blush p-4">{ok}. It works for one hour.</p> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => setOk((await api('/auth/forgot-password', { body: v })).message)); }}>{err && <Problem text={err} />}<Field label="Email" type="email" required autoComplete="email" {...f('email')} /><Button type="submit" busy={busy} className="w-full">Send link</Button></form>}</Panel>;
}
export function ResetForm() {
  const sp = useSearchParams(), { v, f, err, busy, run } = useForm({ password: '' }), [ok, setOk] = useState(false), token = sp.get('token') ?? '';
  if (!token) return <Panel title="This link is not complete" text="Ask for a new one and open it from the email."><Link className="btn-primary" href="/forgot-password">Get a new link</Link></Panel>;
  return <Panel title={ok ? 'Password changed' : 'Choose a new password'}>{ok ? <Link className="btn-primary" href="/login">Sign in</Link> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api('/auth/reset-password', { body: { token, ...v } }); setOk(true); }); }}>{err && <Problem text={err} />}<Field label="New password" type="password" required autoComplete="new-password" minLength={8} hint="At least 8 characters, with a letter and a number" {...f('password')} /><Button type="submit" busy={busy} className="w-full">Save password</Button></form>}</Panel>;
}
export function VerifyEmail() {
  const sp = useSearchParams(), { setMe } = useStore(), [s, set] = useState<{ ok?: boolean; err?: string }>({}), once = useRef(false);
  useEffect(() => { if (once.current) return; once.current = true; api('/auth/verify-email', { body: { token: sp.get('token') ?? '' } }).then(async () => { set({ ok: true }); const r = await api('/auth/me'); await setMe(r.customer); }, (e) => set({ err: errText(e) })); }, [sp, setMe]);
  return <Panel title={s.ok ? 'Email confirmed' : 'Confirming your email'}>{s.err ? <Problem text={`${s.err}. You can ask for a new link from your profile.`} /> : s.ok ? <Link className="btn-primary" href="/account">Go to my account</Link> : <Loading rows={1} />}</Panel>;
}
export function Unsubscribe() {
  const sp = useSearchParams(), email = sp.get('email') ?? '', { err, busy, run } = useForm({}), [ok, setOk] = useState(false);
  return <Panel title={ok ? 'You are unsubscribed' : 'Unsubscribe'} text={ok ? 'You will still get messages about orders you place.' : `Stop marketing emails to ${email}?`}>{err && <Problem text={err} />}{!ok && <Button className="mt-4" busy={busy} onClick={() => void run(async () => { await api('/unsubscribe', { body: { email, token: sp.get('token') ?? '' } }); setOk(true); })}>Unsubscribe</Button>}</Panel>;
}

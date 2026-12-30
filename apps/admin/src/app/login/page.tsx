'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AuthBox } from '@/components/auth-box';
import { post } from '@/lib/api';
export default function Login() {
  const [mfa, setMfa] = useState(false), next = useSearchParams().get('next') ?? '/';
  // Only paths on this site: "//other.site" and full addresses are ignored.
  const enter = () => { window.location.href = /^\/(?![/\\])/.test(next) ? next : '/'; };
  return mfa ? <AuthBox key="code" title="Enter your code" intro="Open your authenticator app and type the 6-digit code. You can also use a recovery code." action="Continue" fields={[{ k: 'code', label: 'Code', auto: 'one-time-code' }]} run={async (v) => { await post('/auth/login/verify', { code: v.code ?? '' }); enter(); }}><button type="button" className="link" onClick={() => setMfa(false)}>Start again</button></AuthBox>
    : <AuthBox key="password" title="Sign in" action="Sign in" fields={[{ k: 'email', label: 'Email', type: 'email', auto: 'username' }, { k: 'password', label: 'Password', type: 'password', auto: 'current-password' }]} run={async (v) => { const r = await post('/auth/login', { email: v.email ?? '', password: v.password ?? '' }); if (r.mfa) setMfa(true); else enter(); }}><Link href="/forgot-password" className="link">Forgot your password?</Link></AuthBox>;
}

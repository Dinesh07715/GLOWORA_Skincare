'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AuthBox } from '@/components/auth-box';
import { ApiError, post } from '@/lib/api';
export default function Reset() { const token = useSearchParams().get('token') ?? '', [done, setDone] = useState(false); return <AuthBox title={done ? 'Password saved' : 'Choose a password'} intro={done ? 'You can sign in with it now.' : token ? 'Use at least 10 characters with a letter and a number.' : 'This link is not complete. Open it again from the email, or ask for a new one.'} action="Save password" fields={done || !token ? [] : [{ k: 'password', label: 'New password', type: 'password' }, { k: 'again', label: 'Type it again', type: 'password' }]} run={async (v) => { if (v.password !== v.again) throw new ApiError(400, 'mismatch', 'The two passwords are not the same', { again: 'Does not match' }); await post('/auth/reset-password', { token, password: v.password ?? '' }); setDone(true); }}><Link href={token || done ? '/login' : '/forgot-password'} className="link">{token || done ? 'Go to sign in' : 'Get a new link'}</Link></AuthBox>; }

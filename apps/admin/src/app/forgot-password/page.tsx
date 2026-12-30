'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AuthBox } from '@/components/auth-box';
import { post } from '@/lib/api';
export default function Forgot() { const [done, setDone] = useState(''); return <AuthBox title="Reset your password" intro={done || 'Enter your staff email and we will send a link that works for 30 minutes.'} action="Send link" fields={done ? [] : [{ k: 'email', label: 'Email', type: 'email', auto: 'username' }]} run={async (v) => setDone((await post('/auth/forgot-password', { email: v.email ?? '' })).message)}><Link href="/login" className="link">Back to sign in</Link></AuthBox>; }

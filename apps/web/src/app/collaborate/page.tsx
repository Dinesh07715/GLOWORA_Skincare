import { Suspense } from 'react';
import { EnquiryForm } from '@/components/enquiry';
import { meta } from '@/lib/server';
export const metadata = meta({ title: 'Influencer collaboration', description: 'Create with us', path: '/collaborate' });
export default function Collaborate() { return <div className="wrap max-w-4xl py-10"><h1 className="text-4xl sm:text-5xl">Create with us</h1><p className="mb-8 mt-3 max-w-xl text-lg text-mute">Tell us who you are and what you make. We read every message.</p><Suspense><EnquiryForm type="influencer" subject="Influencer collaboration" extra={[{ key: 'handle', label: 'Main profile link', type: 'url', required: true }, { key: 'followers', label: 'Followers' }, { key: 'city', label: 'City' }]} message="Your idea" button="Send" /></Suspense></div>; }
